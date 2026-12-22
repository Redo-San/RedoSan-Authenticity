const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { resolveOutputPath } = require("../utils");

/**
 * Read passphrase from a hidden prompt or explicitly selected stdin.
 * @param {object} options CLI options or an internal test passphrase.
 * @param {boolean} confirm Whether to confirm a new passphrase.
 * @returns {Promise<string>} Passphrase.
 */
async function getPassphrase(options, confirm) {
  if (typeof options.passphrase === "string") {
    validatePassphrase(options.passphrase);
    return options.passphrase;
  }
  if (options.passphraseStdin) {
    const lines = fs.readFileSync(0, "utf8").split(/\r?\n/);
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    const expected = confirm ? 2 : 1;
    if (lines.length !== expected) {
      throw new Error(confirm ? "Passphrase stdin must contain exactly two lines (passphrase and confirmation)" : "Passphrase stdin must contain exactly one line");
    }
    validatePassphrase(lines[0]);
    if (confirm && lines[0] !== lines[1]) throw new Error("DID passphrases do not match");
    return lines[0];
  }
  const first = await readSecret(confirm ? "New DID passphrase: " : "DID passphrase: ");
  validatePassphrase(first);
  if (confirm) {
    const second = await readSecret("Confirm DID passphrase: ");
    if (first !== second) throw new Error("DID passphrases do not match");
  }
  return first;
}

/**
 * Load and validate a bounded DID identity file.
 * @param {string} filePath Identity path.
 * @returns {object} Parsed identity envelope.
 */
function loadIdentity(filePath) {
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_IDENTITY_BYTES) {
    throw new Error("DID identity file is not a regular file or exceeds the size limit");
  }
  const identity = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (identity?.format !== IDENTITY_FORMAT || identity?.version !== IDENTITY_VERSION ||
      typeof identity.did !== "string" || !identity.did.startsWith("did:key:z") ||
      typeof identity.publicKey !== "string" || typeof identity.algorithm !== "string" ||
      !identity.encryptedPrivateKey) {
    if (identity && typeof identity.privateKey === "string") {
      throw new Error("This legacy DID file stores an unencrypted private key. Export or regenerate it into the encrypted identity format before signing.");
    }
    throw new Error("Unsupported or malformed DID identity file");
  }
  return identity;
}

/**
 * Generate an encrypted identity or sign a file using one.
 * @param {string} action Command action.
 * @param {string} file File to sign in sign mode.
 * @param {object} opts CLI options.
 */
async function runDid(action, file, opts) {
  const options = opts || {};
  if (action === "generate") {
    const algo = (options.algo || "Ed25519").toUpperCase();
    if (algo !== "ED25519" && algo !== "P-256") throw new Error("Unsupported algorithm. Use Ed25519 or P-256.");
    const passphrase = await getPassphrase(options, true);
    const keyPair = algo === "ED25519"
      ? crypto.generateKeyPairSync("ed25519", {
          publicKeyEncoding: { type: "spki", format: "pem" },
          privateKeyEncoding: { type: "pkcs8", format: "pem" },
        })
      : crypto.generateKeyPairSync("ec", {
          namedCurve: "P-256",
          publicKeyEncoding: { type: "spki", format: "pem" },
          privateKeyEncoding: { type: "pkcs8", format: "pem" },
        });
    const did = deriveDidKey(algo, keyPair.publicKey);
    const identityMetadata = {
      format: IDENTITY_FORMAT,
      version: IDENTITY_VERSION,
      did,
      algorithm: algo === "ED25519" ? "Ed25519" : "P-256",
      publicKey: keyPair.publicKey,
    };
    const output = {
      ...identityMetadata,
      encryptedPrivateKey: encryptPrivateKey(keyPair.privateKey, passphrase, identityMetadata),
      created: new Date().toISOString(),
    };
    const outPath = opts.output
      ? resolveOutputPath(opts.output)
      : path.resolve("did-identity.json");
    // outPath was validated by resolveOutputPath before writing.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
    console.log(`DID generated: ${did}`);
    console.log(`Saved to: ${outPath}`);
    console.log("⚠️  Keep your private key secure!");
  } else if (action === "sign") {
    if (!file) throw new Error("File argument required for sign mode");
    const absPath = path.resolve(file);
    // The signed file is an explicitly selected CLI input.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    if (!fs.existsSync(absPath)) {
      console.error("File not found:", absPath);
      process.exit(1);
    }

    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const data = fs.readFileSync(absPath);
    const hash = crypto.createHash("sha256").update(data).digest();

    let didIdentity = null;
    const didPaths = [
      "./did-identity.json",
      path.join(
        process.env.HOME || process.env.USERPROFILE || ".",
        ".redosan",
        "did-identity.json",
      ),
    ];
    for (const p of didPaths) {
      try {
        // The identity paths are fixed CLI-managed locations.
        // eslint-disable-next-line security/detect-non-literal-fs-filename
        didIdentity = JSON.parse(fs.readFileSync(path.resolve(p), "utf-8"));
        break;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    if (!identity) throw new Error('No encrypted DID identity found. Generate one with "redosan did generate".');
    const passphrase = await getPassphrase(options, false);
    const privateKey = decryptPrivateKey(identity.encryptedPrivateKey, passphrase, identity);
    if (deriveDidKey(identity.algorithm.toUpperCase(), identity.publicKey) !== identity.did) {
      throw new Error("DID identity public key does not match its DID identifier");
    }
    const data = fs.readFileSync(absPath);
    const signature = identity.algorithm === "Ed25519"
      ? crypto.sign(null, data, privateKey)
      : crypto.sign("sha256", data, privateKey);
    const sigOutput = {
      version: 1,
      file: path.basename(absPath),
      fileHash: crypto.createHash("sha256").update(data).digest("hex"),
      did: identity.did,
      algorithm: identity.algorithm,
      signature: signature.toString("base64"),
      signed: new Date().toISOString(),
    };
    const outPath = opts.output
      ? resolveOutputPath(opts.output)
      : path.resolve(absPath + ".sig.json");
    // outPath was validated by resolveOutputPath before writing.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    fs.writeFileSync(outPath, JSON.stringify(sigOutput, null, 2));
    console.log(`File signed with ${didIdentity.did}`);
    console.log(`Signature saved to: ${outPath}`);
  }
}

module.exports = { runDid, deriveDidKey, encryptPrivateKey, decryptPrivateKey, loadIdentity };
