// ── CLI: Timestamp Command ──
// OpenTimestamps serialization, calendar upgrades, and attestation verification.

const path = require("node:path");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { readFileBytes, getFileInfo, fmtSize } = require("../utils");
const OpenTimestamps = require("../../vendor/opentimestamps.min.js");

const VERIFY_TIMEOUT_MS = 15_000;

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

function getAttestations(detached) {
  return Array.from(detached.timestamp.allAttestations().values());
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
  if (attestations.length === 0) {
    throw new Error(
      "No OpenTimestamps calendar returned a valid commitment. No .ots proof was written; retry later.",
    );
  }

  const proofBytes = Buffer.from(detached.serializeToBytes());
  const parsed = otsParse(proofBytes);
  const outputPath = opts.output
    ? path.resolve(opts.output)
    : absPath + ".ots";

  fs.writeFileSync(outputPath, proofBytes);

  const hasBitcoinAttestation = attestations.some(
    (attestation) =>
      attestation instanceof
      OpenTimestamps.Notary.BitcoinBlockHeaderAttestation,
  );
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

  const pending = parsed.attestations.some(
    (attestation) =>
      attestation instanceof OpenTimestamps.Notary.PendingAttestation,
  );
  const unknown = parsed.attestations.some(
    (attestation) =>
      attestation instanceof OpenTimestamps.Notary.UnknownAttestation,
  );
  const bitcoin = parsed.attestations.some(
    (attestation) =>
      attestation instanceof
      OpenTimestamps.Notary.BitcoinBlockHeaderAttestation,
  );
  const litecoin = parsed.attestations.some(
    (attestation) =>
      attestation instanceof
      OpenTimestamps.Notary.LitecoinBlockHeaderAttestation,
  );

  if (unknown || (litecoin && !bitcoin)) {
    console.log(
      "\nNOT VERIFIED: the proof contains an attestation type this client cannot validate.",
    );
    process.exitCode = 2;
    return { status: "unsupported_attestation" };
  }

  if (!bitcoin) {
    const status = pending
      ? "pending_calendar_attestation"
      : "hash_matches_only";
    console.log(
      pending
        ? "\nPENDING: file hash matches, but the proof has no verified Bitcoin block-header attestation yet."
        : "\nHASH MATCH ONLY: file bytes match the commitment, but no timestamp attestation was found.",
    );
    console.log("A matching hash alone does not prove when the file existed.");
    process.exitCode = 2;
    return { status, hash: fileHash.toString("hex") };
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
      "\nNOT VERIFIED: the attestation could not be validated: " +
        error.message,
    );
    console.error(
      "This may be a network/backend failure or an invalid block-header proof; no positive result is claimed.",
    );
    process.exitCode = 2;
    return { status: "verification_unavailable", error: error.message };
  }

  if (!verification || !verification.bitcoin) {
    console.log(
      "\nNOT VERIFIED: no Bitcoin block-header attestation was successfully validated.",
    );
    process.exitCode = 2;
    return { status: "attestation_not_verified" };
  }

  const block = verification.bitcoin;
  console.log("\n✓ Bitcoin block-header attestation verified");
  console.log("Block height: " + block.height);
  console.log(
    "Attested time: " + new Date(block.timestamp * 1000).toISOString(),
  );
  console.log(
    "Verification backend: local Bitcoin Core when configured; otherwise an Esplora light-client block-header lookup.",
  );
  console.log(
    "A remote explorer supplies the header; this is not an independent full-node consensus check.",
  );
  process.exitCode = 0;
  return { status: "verified_blockchain_attestation", bitcoin: block };
}

module.exports = { runTimestamp, upgradeOts, otsParse, runCreate, runVerify };
