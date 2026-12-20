// ── CLI: Timestamp Command ──
// OpenTimestamps serialization, calendar upgrades, and attestation verification.

const path = require("node:path");
const crypto = require("node:crypto");
const fs = require("node:fs");
const https = require("node:https");
const {
  readFileBytes,
  getFileInfo,
  fmtSize,
  writeFileAtomic,
} = require("../utils");
const OpenTimestamps = require("../../vendor/opentimestamps.min.js");

if (!OpenTimestamps.Utils) {
  throw new Error("Bundled OpenTimestamps utility API is unavailable");
}
OpenTimestamps.Utils.randBytes = (length) =>
  Array.from(crypto.randomBytes(length));
OpenTimestamps.Utils.randString = (length) =>
  crypto
    .randomBytes(Math.ceil(length / 2))
    .toString("hex")
    .slice(0, length);


const VERIFY_TIMEOUT_MS = 15_000;
const MAX_OTS_RESPONSE_BYTES = 10_000;
const MAX_EXPLORER_RESPONSE_BYTES = 32_768;

function requestHttps(url, method, body, headers, timeout, maxBytes, redirects) {
  const target = url instanceof URL ? url : new URL(url);
  const redirectCount = redirects || 0;
  if (target.protocol !== "https:") {
    return Promise.reject(new Error("Only HTTPS OTS endpoints are permitted"));
  }
  if (redirectCount > 3) {
    return Promise.reject(new Error("Too many HTTPS redirects"));
  }
  const requestHeaders = Object.assign({}, headers || {});
  if (body && body.length) requestHeaders["Content-Length"] = body.length;
  return new Promise((resolve, reject) => {
    const req = https.request(
      target,
      {
        method,
        headers: requestHeaders,
        timeout: timeout || VERIFY_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          const redirected = new URL(res.headers.location, target);
          if (
            redirected.protocol !== "https:" ||
            redirected.origin !== target.origin
          ) {
            reject(new Error("Refusing non-HTTPS or cross-origin redirect"));
            return;
          }
          requestHttps(
            redirected,
            method,
            body,
            headers,
            timeout,
            maxBytes,
            redirectCount + 1,
          )
            .then(resolve)
            .catch(reject);
          return;
        }
        const chunks = [];
        let size = 0;
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > maxBytes) {
            req.destroy(new Error("HTTPS response exceeded size limit"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          const response = Buffer.concat(chunks);
          if (status >= 200 && status < 300) {
            resolve(response);
          } else {
            reject(
              new Error(
                "HTTPS " +
                  status +
                  ": " +
                  response.toString("utf8").slice(0, 200),
              ),
            );
          }
        });
      },
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("HTTPS request timeout")));
    if (body && body.length) req.write(Buffer.from(body));
    req.end();
  });
}

if (OpenTimestamps.Calendar && OpenTimestamps.Calendar.RemoteCalendar) {
  const remote = OpenTimestamps.Calendar.RemoteCalendar.prototype;
  remote.submit = function (digest) {
    return requestHttps(
      new URL("/digest", this.url),
      "POST",
      Buffer.from(digest),
      this.headers,
      VERIFY_TIMEOUT_MS,
      MAX_OTS_RESPONSE_BYTES,
    ).then((body) => {
      const context = new OpenTimestamps.Context.StreamDeserialization(body);
      const timestamp = OpenTimestamps.Timestamp.deserialize(
        context,
        Array.from(digest),
      );
      context.assertEof();
      return timestamp;
    });
  };
  remote.getTimestamp = function (commitment) {
    const digestHex = OpenTimestamps.Utils.bytesToHex(commitment);
    return requestHttps(
      new URL("/timestamp/" + digestHex, this.url),
      "GET",
      null,
      this.headers,
      VERIFY_TIMEOUT_MS,
      MAX_OTS_RESPONSE_BYTES,
    ).then((body) => {
      const context = new OpenTimestamps.Context.StreamDeserialization(body);
      const timestamp = OpenTimestamps.Timestamp.deserialize(
        context,
        Array.from(commitment),
      );
      context.assertEof();
      return timestamp;
    });
  };
}

OpenTimestamps.verifyAttestation = function (attestation, msg, options) {
  const notary = OpenTimestamps.Notary;
  const opts = options || {};
  if (attestation instanceof notary.PendingAttestation) {
    return Promise.reject(new Error("PendingAttestation"));
  }
  if (attestation instanceof notary.UnknownAttestation) {
    return Promise.reject(new Error("UnknownAttestation"));
  }
  if (attestation instanceof notary.LitecoinBlockHeaderAttestation) {
    return Promise.reject(
      new Error("Litecoin attestation verification is unsupported"),
    );
  }
  if (!(attestation instanceof notary.BitcoinBlockHeaderAttestation)) {
    return Promise.reject(new Error("Unsupported OpenTimestamps attestation"));
  }

  const base = new URL(
    (opts.esplora && opts.esplora.url) || "https://blockstream.info/api",
  );
  if (base.protocol !== "https:") {
    return Promise.reject(new Error("Esplora endpoint must use HTTPS"));
  }
  const apiBase = base.href.replace(/\/+$/, "");
  const timeout = opts.timeout || VERIFY_TIMEOUT_MS;
  return requestHttps(
    apiBase + "/block-height/" + attestation.height,
    "GET",
    null,
    { Accept: "text/plain" },
    timeout,
    4096,
  )
    .then((body) => {
      const hash = body.toString("utf8").trim();
      if (!/^[0-9a-f]{64}$/i.test(hash)) {
        throw new Error("Esplora returned an invalid block hash");
      }
      return requestHttps(
        apiBase + "/block/" + hash,
        "GET",
        null,
        { Accept: "application/json" },
        timeout,
        MAX_EXPLORER_RESPONSE_BYTES,
      ).then((blockBytes) => ({ hash, blockBytes }));
    })
    .then(({ hash, blockBytes }) => {
      const block = JSON.parse(blockBytes.toString("utf8"));
      if (
        !block ||
        block.id !== hash ||
        block.height !== attestation.height ||
        !/^[0-9a-f]{64}$/i.test(block.merkle_root || "") ||
        !Number.isSafeInteger(block.timestamp)
      ) {
        throw new Error("Esplora returned an invalid or mismatched block header response");
      }
      const attestedTime = attestation.verifyAgainstBlockheader(
        msg.toReversed(),
        { merkleroot: block.merkle_root, time: block.timestamp },
      );
      return {
        attestedTime,
        chain: "bitcoin",
        height: attestation.height,
      };
    });
};

// The upstream client reads this.timeout from RemoteCalendar instances. Its
// constructor does not assign a default, so set a bounded timeout on the class.
if (
  OpenTimestamps.Calendar &&
  OpenTimestamps.Calendar.RemoteCalendar &&
  OpenTimestamps.Calendar.RemoteCalendar.prototype
) {
  OpenTimestamps.Calendar.RemoteCalendar.prototype.timeout =
    VERIFY_TIMEOUT_MS;
}

function collectAttestations(timestamp, attestations) {
  timestamp.attestations.forEach((attestation) => {
    attestations.push(attestation);
  });
  timestamp.ops.forEach((childTimestamp) => {
    collectAttestations(childTimestamp, attestations);
  });
}

function getAttestations(detached) {
  const attestations = [];
  collectAttestations(detached.timestamp, attestations);
  return attestations;
}

function getAttestationState(attestations) {
  const notary = OpenTimestamps.Notary;
  const hasBitcoin = attestations.some(
    (item) => item instanceof notary.BitcoinBlockHeaderAttestation,
  );
  const hasPending = attestations.some(
    (item) => item instanceof notary.PendingAttestation,
  );
  const hasUnknown = attestations.some(
    (item) => item instanceof notary.UnknownAttestation,
  );
  const hasLitecoin = attestations.some(
    (item) => item instanceof notary.LitecoinBlockHeaderAttestation,
  );
  if (hasUnknown || (hasLitecoin && !hasBitcoin)) {
    return "unsupported_attestation";
  }
  if (hasBitcoin) return "bitcoin_block_header_attestation";
  if (hasPending) return "pending_calendar_attestation";
  return "hash_matches_only";
}

/**
 * Deserialize a complete OpenTimestamps proof using the protocol client.
 * A header + hash prefix is not a valid proof and is rejected by the parser.
 * @param {Uint8Array|ArrayBuffer|Buffer|number[]} bytes
 */
function otsParse(bytes) {
  const data =
    bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const detached = OpenTimestamps.DetachedTimestampFile.deserialize(data);
  const tag = detached.fileHashOp._HASHLIB_NAME();
  if (tag !== "sha256") {
    throw new Error(
      "Unsupported OTS file hash: only SHA-256 proofs are supported",
    );
  }
  return {
    hash: new Uint8Array(detached.fileDigest()),
    tag: 0x08,
    detached,
    attestations: getAttestations(detached),
  };
}

/**
 * Upgrade an existing OTS proof through the calendar URI(s) embedded in it.
 * Returns the fully serialized proof, not a raw digest or calendar fragment.
 * @param {Uint8Array|ArrayBuffer|Buffer|number[]} bytes
 */
async function upgradeOts(bytes) {
  const parsed = otsParse(bytes);
  const changed = await OpenTimestamps.upgrade(parsed.detached, {
    timeout: VERIFY_TIMEOUT_MS,
  });
  const upgradedBytes = Buffer.from(parsed.detached.serializeToBytes());
  const upgraded = otsParse(upgradedBytes);
  return {
    bytes: new Uint8Array(upgradedBytes),
    changed: !!changed,
    attestations: upgraded.attestations,
    status: getAttestationState(upgraded.attestations),
  };
}

/**
 * @param {string} action
 * @param {string} filePath
 * @param {object} opts
 */
async function runTimestamp(action, filePath, opts) {
  try {
    if (action === "create") return await runCreate(filePath, opts || {});
    if (action === "verify") return await runVerify(filePath, opts || {});
    throw new Error("Unknown action: " + action + ". Available: create, verify");
  } catch (error) {
    console.error("Error: " + error.message);
    process.exitCode = 1;
    return { status: "error", error: error.message };
  }
}

/**
 * @param {string} filePath
 * @param {object} opts
 */
async function runCreate(filePath, opts) {
  const absPath = path.resolve(filePath);
  const data = readFileBytes(absPath);
  const info = getFileInfo(absPath);
  const fileBytes = new Uint8Array(data);
  const hash = crypto.createHash("sha256").update(Buffer.from(fileBytes)).digest();

  console.log("Creating OpenTimestamps proof...");
  const detached = OpenTimestamps.DetachedTimestampFile.fromBytes(
    new OpenTimestamps.Ops.OpSHA256(),
    fileBytes,
  );

  await OpenTimestamps.stamp(detached, {
    calendars: OpenTimestamps.Calendar.DEFAULT_AGGREGATORS,
    m: 1,
  });

  const attestations = getAttestations(detached);
  const attestationState = getAttestationState(attestations);
  if (
    attestationState === "unsupported_attestation" ||
    attestationState === "hash_matches_only"
  ) {
    throw new Error(
      "No supported pending-calendar or Bitcoin block-header attestation was returned. No .ots proof was written.",
    );
  }

  const proofBytes = Buffer.from(detached.serializeToBytes());
  const parsed = otsParse(proofBytes);
  const outputPath = opts.output
    ? path.resolve(opts.output)
    : absPath + ".ots";

  writeFileAtomic(outputPath, proofBytes, { force: opts.force === true });

  const hasBitcoinAttestation =
    attestationState === "bitcoin_block_header_attestation";
  console.log("\n✓ OpenTimestamps proof created");
  console.log("File: " + info.name);
  console.log("SHA-256: " + hash.toString("hex"));
  console.log("Size: " + fmtSize(info.size));
  console.log("Proof: " + outputPath + " (" + proofBytes.length + " bytes)");
  if (hasBitcoinAttestation) {
    console.log(
      "The proof contains a Bitcoin block-header attestation. Run verify to validate it.",
    );
  } else {
    console.log(
      "Status: PENDING calendar/blockchain attestation. This is not yet a verified blockchain timestamp.",
    );
  }

  return {
    status: hasBitcoinAttestation
      ? "proof_created_with_block_attestation"
      : "pending_calendar_attestation",
    outputPath,
    hash: parsed.hash,
    attestations: parsed.attestations,
  };
}

/**
 * @param {string} filePath
 * @param {object} opts
 */
async function runVerify(filePath, opts) {
  const absPath = path.resolve(filePath);
  const data = new Uint8Array(readFileBytes(absPath));
  const info = getFileInfo(absPath);
  const otsPath = opts.output ? path.resolve(opts.output) : absPath + ".ots";

  if (!fs.existsSync(otsPath)) {
    throw new Error(
      "Proof file not found: " +
        otsPath +
        ". Use -o/--output to specify the .ots proof file.",
    );
  }

  const parsed = otsParse(readFileBytes(otsPath));
  const fileHash = crypto
    .createHash("sha256")
    .update(Buffer.from(data))
    .digest();
  const proofHash = Buffer.from(parsed.hash);

  console.log("Verification: " + info.name);
  console.log("Proof: " + otsPath);
  console.log("─".repeat(60));
  console.log("File SHA-256:  " + fileHash.toString("hex"));
  console.log(".ots SHA-256:  " + proofHash.toString("hex"));
  console.log("─".repeat(60));

  if (!crypto.timingSafeEqual(fileHash, proofHash)) {
    throw new Error("HASH MISMATCH: file bytes do not match the OTS commitment.");
  }

  const initialState = getAttestationState(parsed.attestations);
  if (initialState === "unsupported_attestation") {
    console.log(
      String.raw`\nNOT VERIFIED: the proof contains an attestation type this CLI cannot validate.`,
    );
    process.exitCode = 2;
    return { status: "unsupported_attestation" };
  }
  if (initialState === "hash_matches_only") {
    console.log(
      String.raw`\nHASH MATCH ONLY: file bytes match the commitment, but no timestamp attestation was found.`,
    );
    console.log("A matching hash alone does not prove when the file existed.");
    process.exitCode = 2;
    return { status: "hash_matches_only" };
  }

  const original = OpenTimestamps.DetachedTimestampFile.fromBytes(
    parsed.detached.fileHashOp,
    data,
  );
  let verification;
  try {
    verification = await OpenTimestamps.verify(
      parsed.detached,
      original,
      { timeout: VERIFY_TIMEOUT_MS },
    );
  } catch (error) {
    console.error(
      String.raw`\nNOT VERIFIED: the attestation could not be validated: ` +
        error.message,
    );
    console.error(
      "This may be a network/backend failure or an invalid block-header proof; no positive result is claimed.",
    );
    process.exitCode = 2;
    return { status: "verification_unavailable", error: error.message };
  }

  const finalState = getAttestationState(getAttestations(parsed.detached));
  if (finalState === "unsupported_attestation") {
    console.log(
      String.raw`\nNOT VERIFIED: the upgraded proof contains an unsupported attestation type.`,
    );
    process.exitCode = 2;
    return { status: "unsupported_attestation" };
  }
  if (
    finalState !== "bitcoin_block_header_attestation" ||
    !verification ||
    !verification.bitcoin
  ) {
    const status =
      finalState === "pending_calendar_attestation"
        ? "pending_calendar_attestation"
        : "attestation_not_verified";
    console.log(
      status === "pending_calendar_attestation"
        ? String.raw`\nPENDING: file hash matches, but no Bitcoin block-header attestation has been verified.`
        : String.raw`\nNOT VERIFIED: no Bitcoin block-header attestation was successfully validated.`,
    );
    process.exitCode = 2;
    return { status };
  }

  const block = verification.bitcoin;
  console.log(String.raw`\n✓ Bitcoin block-header attestation verified`);
  console.log("Block height: " + block.height);
  console.log(
    "Attested time: " + new Date(block.attestedTime * 1000).toISOString(),
  );
  console.log(
    "Verification backend: Blockstream Esplora light-client block-header lookup.",
  );
  console.log(
    "A remote explorer supplies the block header; this is not an independent full-node consensus check.",
  );
  process.exitCode = 0;
  return { status: "verified_blockchain_attestation", bitcoin: block };
}

module.exports = { runTimestamp, upgradeOts, otsParse, runCreate, runVerify, getAttestationState };
