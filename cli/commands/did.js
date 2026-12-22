const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const readline = require("node:readline");
const { writeFileAtomic } = require("../utils");

const IDENTITY_FORMAT = "redosan-did-identity";
const IDENTITY_VERSION = 1;
const SCRYPT_OPTIONS = Object.freeze({ N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const MAX_IDENTITY_BYTES = 64 * 1024;

function base58Encode(input) {
  const bytes = Buffer.from(input);
  if (bytes.length === 0) return "";
  let value = BigInt("0x" + bytes.toString("hex"));
  let encoded = "";
  while (value > 0n) {
    const remainder = Number(value % 58n);
    value /= 58n;
    encoded = BASE58_ALPHABET[remainder] + encoded;
  }
  let leadingZeroes = 0;
  while (leadingZeroes < bytes.length && bytes[leadingZeroes] === 0) leadingZeroes++;
  return "1".repeat(leadingZeroes) + encoded;
}

/**
 * Encode an Ed25519 or P-256 public key as a conformant did:key identifier.
 * @param {string} algorithm Supported key algorithm.
 * @param {string|Buffer|object} publicKey Public key accepted by Node crypto.
 * @returns {string} did:key identifier.
 */
function deriveDidKey(algorithm, publicKey) {
  if (algorithm !== "ED25519" && algorithm !== "P-256") {
    throw new TypeError("did:key supports only Ed25519 and P-256 in this CLI");
  }
  const key = publicKey?.type === "public" ? publicKey : crypto.createPublicKey(publicKey);
  const jwk = key.export({ format: "jwk" });
  let multicodec;
  let rawPublicKey;
  if (algorithm === "ED25519") {
    if (jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || !jwk.x) {
      throw new TypeError("Public key does not match Ed25519");
    }
    multicodec = Buffer.from([0xed, 0x01]);
    rawPublicKey = Buffer.from(jwk.x, "base64url");
    if (rawPublicKey.length !== 32) throw new TypeError("Ed25519 public key must be exactly 32 bytes");
  } else if (algorithm === "P-256") {
    if (jwk.kty !== "EC" || jwk.crv !== "P-256" || !jwk.x || !jwk.y) {
      throw new TypeError("Public key does not match P-256");
    }
    const x = Buffer.from(jwk.x, "base64url");
    const y = Buffer.from(jwk.y, "base64url");
    if (x.length !== 32 || y.length !== 32) throw new TypeError("P-256 coordinates must each be exactly 32 bytes");
    multicodec = Buffer.from([0x80, 0x24]);
    rawPublicKey = Buffer.concat([Buffer.from([(y[y.length - 1] & 1) === 0 ? 0x02 : 0x03]), x]);
  }
  return "did:key:z" + base58Encode(Buffer.concat([multicodec, rawPublicKey]));
}

function validatePassphrase(passphrase, options) {
  const minimumLength = options?.minimumLength ?? 12;
  if (typeof passphrase !== "string" || passphrase.length < minimumLength || !/\S/.test(passphrase)) {
    throw new Error("DID passphrase must contain at least " + minimumLength + " characters");
  }
}

function deriveEncryptionKey(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, 32, SCRYPT_OPTIONS);
}

/**
 * Bind identity metadata to the encrypted private-key envelope.
 * @param {object|undefined} identity Identity metadata.
 * @returns {Buffer} Authenticated additional data.
 */
function identityMetadataAad(identity) {
  if (!identity) return Buffer.alloc(0);
  return Buffer.from(JSON.stringify({
    format: identity.format,
    version: identity.version,
    did: identity.did,
    algorithm: identity.algorithm,
    publicKey: identity.publicKey,
  }), "utf8");
}

/**
 * Encrypt a PKCS#8 private key using scrypt and AES-256-GCM.
 * @param {string} privateKeyPem Private key in PKCS#8 PEM form.
 * @param {string} passphrase User passphrase.
 * @returns {object} Versioned authenticated-encryption envelope.
 */
function encryptPrivateKey(privateKeyPem, passphrase, identity) {
  validatePassphrase(passphrase);
  const salt = crypto.randomBytes(16);
  const nonce = crypto.randomBytes(12);
  const key = deriveEncryptionKey(passphrase, salt);
  try {
    const cipher = crypto.createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(identityMetadataAad(identity));
    const ciphertext = Buffer.concat([cipher.update(privateKeyPem, "utf8"), cipher.final()]);
    return {
      cipher: "aes-256-gcm",
      kdf: "scrypt",
      kdfParams: { N: SCRYPT_OPTIONS.N, r: SCRYPT_OPTIONS.r, p: SCRYPT_OPTIONS.p },
      salt: salt.toString("base64"),
      nonce: nonce.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"),
      ciphertext: ciphertext.toString("base64"),
    };
  } finally {
    key.fill(0);
  }
}

function decodeBase64Field(value, expectedLength, label) {
  if (typeof value !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new TypeError("Malformed DID identity " + label);
  }
  const decoded = Buffer.from(value, "base64");
  if (decoded.length === 0 || (expectedLength !== null && decoded.length !== expectedLength) || decoded.toString("base64") !== value) {
    throw new TypeError("Malformed DID identity " + label);
  }
  return decoded;
}

/**
 * Decrypt a private key; file-provided KDF parameters are never trusted.
 * @param {object} encrypted Encrypted private-key envelope.
 * @param {string} passphrase User passphrase.
 * @returns {string} PKCS#8 PEM private key.
 */
function decryptPrivateKey(encrypted, passphrase, identity) {
  validatePassphrase(passphrase, { minimumLength: 1 });
  if (!encrypted || encrypted.cipher !== "aes-256-gcm" || encrypted.kdf !== "scrypt" ||
      encrypted.kdfParams?.N !== SCRYPT_OPTIONS.N || encrypted.kdfParams?.r !== SCRYPT_OPTIONS.r ||
      encrypted.kdfParams?.p !== SCRYPT_OPTIONS.p) {
    throw new TypeError("Unsupported or malformed encrypted DID key envelope");
  }
  const salt = decodeBase64Field(encrypted.salt, 16, "salt");
  const nonce = decodeBase64Field(encrypted.nonce, 12, "nonce");
  const tag = decodeBase64Field(encrypted.tag, 16, "authentication tag");
  const ciphertext = decodeBase64Field(encrypted.ciphertext, null, "ciphertext");
  const key = deriveEncryptionKey(passphrase, salt);
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAAD(identityMetadataAad(identity));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Unable to decrypt DID private key: incorrect passphrase or damaged identity file");
  } finally {
    key.fill(0);
  }
}

/**
 * Read a secret without echoing typed characters to the terminal.
 * @param {string} prompt Prompt text.
 * @returns {Promise<string>} Secret entered by the user.
 */
function readSecret(prompt) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== "function") {
    return Promise.reject(new Error("A terminal is required; use --passphrase-stdin for non-interactive use"));
  }
  return new Promise((resolve, reject) => {
    let secret = "";
    const previousRawMode = Boolean(input.isRaw);
    const cleanup = () => {
      input.removeListener("keypress", onKeypress);
      input.setRawMode(previousRawMode);
      input.pause();
      process.stdout.write("\n");
    };
    const onKeypress = (character, key) => {
      if (key?.ctrl && key.name === "c") {
        cleanup();
        reject(new Error("DID passphrase entry cancelled"));
      } else if (key?.name === "return" || key?.name === "enter") {
        cleanup();
        resolve(secret);
      } else if (key?.name === "backspace") {
        secret = Array.from(secret).slice(0, -1).join("");
      } else if (character && !key?.ctrl && !key?.meta && character >= " ") {
        secret += character;
      }
    };
    process.stdout.write(prompt);
    readline.emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    input.on("keypress", onKeypress);
  });
}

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
    const outPath = options.output ? path.resolve(options.output) : path.resolve("did-identity.json");
    writeFileAtomic(outPath, JSON.stringify(output, null, 2), { force: options.force === true });
    console.log("DID generated: " + did);
    console.log("Encrypted identity saved to: " + outPath);
    console.log("The private key is encrypted with your passphrase; keep a secure backup.");
  } else if (action === "sign") {
    if (!file) throw new Error("File argument required for sign mode");
    const absPath = path.resolve(file);
    if (!fs.statSync(absPath).isFile()) throw new Error("Input path is not a regular file");
    const identityPaths = options.identity
      ? [path.resolve(options.identity)]
      : [
          path.resolve("did-identity.json"),
          path.resolve(process.env.HOME || process.env.USERPROFILE || ".", ".redosan", "did-identity.json"),
        ];
    let identity;
    for (const candidate of identityPaths) {
      try {
        identity = loadIdentity(candidate);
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
    const outPath = options.output ? path.resolve(options.output) : path.resolve(absPath + ".sig.json");
    writeFileAtomic(outPath, JSON.stringify(sigOutput, null, 2), { force: options.force === true });
    console.log("File signed with " + identity.did);
    console.log("Signature saved to: " + outPath);
  } else {
    throw new Error("Unknown DID action. Use: generate or sign.");
  }
}

module.exports = { runDid, deriveDidKey, encryptPrivateKey, decryptPrivateKey, loadIdentity };
