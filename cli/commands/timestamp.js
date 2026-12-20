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
const otsStreamDeserialization = OpenTimestamps.Context?.StreamDeserialization;
if (!otsStreamDeserialization?.prototype) {
  throw new Error("OpenTimestamps bounded deserialization API is unavailable");
}
if (!otsStreamDeserialization.prototype.__redoSanStrictVaruint) {
  otsStreamDeserialization.prototype.readVaruint = function () {
    let value = 0n;
    for (let index = 0; index < 9; index++) {
      const byte = this.read(1)[0];
      value |= BigInt(byte & 0x7f) << BigInt(index * 7);
      if ((byte & 0x80) === 0) {
        if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
          throw new OpenTimestamps.Context.DeserializationError(
            "OpenTimestamps varuint exceeds JavaScript safe integer range",
          );
        }
        return Number(value);
      }
    }
    throw new OpenTimestamps.Context.DeserializationError(
      "OpenTimestamps varuint exceeds the 63-bit encoding limit",
    );
  };
  otsStreamDeserialization.prototype.__redoSanStrictVaruint = true;
}
if (!OpenTimestamps.Timestamp || typeof OpenTimestamps.Timestamp.deserialize !== "function") {
  throw new Error("OpenTimestamps timestamp parser API is unavailable");
}
if (!OpenTimestamps.Timestamp.__redoSanDepthLimit) {
  const originalTimestampDeserialize = OpenTimestamps.Timestamp.deserialize;
  let timestampDeserializeDepth = 0;
  OpenTimestamps.Timestamp.deserialize = function (ctx, initialMsg) {
    timestampDeserializeDepth++;
    if (timestampDeserializeDepth > 256) {
      timestampDeserializeDepth--;
      throw new OpenTimestamps.Context.RecursionLimitError(
        "OpenTimestamps timestamp tree exceeds the 256-node recursion limit",
      );
    }
    try {
      return originalTimestampDeserialize.call(this, ctx, initialMsg);
    } finally {
      timestampDeserializeDepth--;
    }
  };
  OpenTimestamps.Timestamp.__redoSanDepthLimit = true;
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

/**
 * Perform a bounded HTTPS request with same-origin-only redirect handling.
 * @param {URL|string} url - Absolute request URL.
 * @param {string} method - HTTP method.
 * @param {Buffer|Uint8Array|null} body - Optional request body.
 * @param {Record<string, string>} headers - Request headers.
 * @param {number} timeout - Request timeout in milliseconds.
 * @param {number} maxBytes - Maximum accepted response size.
 * @param {number} [redirects] - Redirects already followed; defaults to zero.
 * @returns {Promise<Buffer>} Complete response body.
 */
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
  if (
    !Number.isSafeInteger(attestation.height) ||
    attestation.height < 0 ||
    attestation.height > 0xff_ff_ff_ff
  ) {
    return Promise.reject(
      new Error("Bitcoin attestation has an invalid block height"),
    );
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
      const hash = body.toString("utf8").trim().toLowerCase();
      if (!/^[0-9a-f]{64}$/.test(hash)) {
        throw new Error("Esplora returned an invalid block hash");
      }
      return requestHttps(
        apiBase + "/block/" + hash + "/header",
        "GET",
        null,
        { Accept: "text/plain" },
        timeout,
        4096,
      ).then((headerBytes) => ({ hash, headerBytes }));
    })
    .then(({ hash, headerBytes }) => {
      const headerHex = headerBytes.toString("utf8").trim();
      if (!/^[0-9a-f]{160}$/i.test(headerHex)) {
        throw new Error(
          "Esplora returned an invalid 80-byte Bitcoin header",
        );
      }
      const header = Buffer.from(headerHex, "hex");
      const firstHash = crypto.createHash("sha256").update(header).digest();
      const blockHash = Buffer.from(
        crypto
          .createHash("sha256")
          .update(firstHash)
          .digest()
          .toReversed(),
      ).toString("hex");
      if (
        !crypto.timingSafeEqual(
          Buffer.from(blockHash, "hex"),
          Buffer.from(hash, "hex"),
        )
      ) {
        throw new Error(
          "Bitcoin block header hash does not match the indexed block hash",
        );
      }
      // Keep the raw header's internal byte order. The reference Python
      // verifier compares the OTS message directly with hashMerkleRoot bytes.
      const merkleRoot = header.subarray(36, 68).toString("hex");
      const blockTime = header.readUInt32LE(68);
      if (blockTime <= 0) {
        throw new Error("Bitcoin block header contains an invalid timestamp");
      }
      const attestedTime = attestation.verifyAgainstBlockheader(
        msg,
        { merkleroot: merkleRoot, time: blockTime },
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

/**
 * Recursively collect attestation objects from every timestamp-tree node.
 * @param {object} timestamp - Timestamp node to inspect.
 * @param {Array<object>} attestations - Destination array.
 * @returns {void}
 */
function collectAttestations(timestamp, attestations) {
  timestamp.attestations.forEach((attestation) => {
    attestations.push(attestation);
  });
  timestamp.ops.forEach((childTimestamp) => {
    collectAttestations(childTimestamp, attestations);
  });
}

/**
 * Return all attestation objects contained in a detached proof.
 * @param {object} detached - Parsed detached timestamp file.
 * @returns {Array<object>} Attestation objects.
 */
function getAttestations(detached) {
  const attestations = [];
  collectAttestations(detached.timestamp, attestations);
  return attestations;
}

/**
 * Preserve the exact message associated with each attestation node.
 * The bundled client's allAttestations() Map is lossy when multiple
 * attestations share a message, so verification must use these pairs.
 * @param {object} timestamp - Timestamp node to inspect.
 * @param {Array<{attestation: object, msg: Array<number>}>} entries - Destination entries.
 * @returns {void}
 */
function collectAttestationEntries(timestamp, entries) {
  timestamp.attestations.forEach((attestation) => {
    entries.push({ attestation, msg: timestamp.msg });
  });
  timestamp.ops.forEach((childTimestamp) => {
    collectAttestationEntries(childTimestamp, entries);
  });
}

/**
 * Return each attestation together with the message committed by its node.
 * @param {object} detached - Parsed detached timestamp file.
 * @returns {Array<{attestation: object, msg: Array<number>}>} Attestation/message pairs.
 */
function getAttestationEntries(detached) {
  const entries = [];
  collectAttestationEntries(detached.timestamp, entries);
  return entries;
}

/**
 * Verify each Bitcoin block-header attestation against its own message.
 * @param {object} detached - Parsed detached timestamp file.
 * @param {object} options - Bounded Esplora verification options.
 * @returns {Promise<{bitcoin?: {timestamp: number, attestedTime: number, height: number}}>} Verified Bitcoin block evidence, or an empty result.
 */
async function verifyTimestampEntries(detached, options) {
  const notary = OpenTimestamps.Notary;
  const entries = getAttestationEntries(detached).filter(
    (entry) =>
      entry.attestation instanceof notary.BitcoinBlockHeaderAttestation,
  );
  const outcomes = await Promise.all(
    entries.map(async (entry) => {
      try {
        return {
          result: await OpenTimestamps.verifyAttestation(
            entry.attestation,
            entry.msg,
            options,
          ),
        };
      } catch (error) {
        return { error };
      }
    }),
  );
  const verified = outcomes
    .filter((outcome) => {
      const result = outcome.result;
      return (
        result &&
        result.chain === "bitcoin" &&
        Number.isSafeInteger(result.attestedTime) &&
        result.attestedTime > 0 &&
        Number.isSafeInteger(result.height) &&
        result.height >= 0
      );
    })
    .map((outcome) => outcome.result);
  if (verified.length === 0) {
    const failed = outcomes.find((outcome) => outcome.error);
    if (failed) throw failed.error;
    return {};
  }
  const best = verified.reduce((current, candidate) =>
    candidate.attestedTime < current.attestedTime ? candidate : current,
  );
  return {
    bitcoin: {
      timestamp: best.attestedTime,
      attestedTime: best.attestedTime,
      height: best.height,
    },
  };
}

/**
 * Classify a proof without treating hash equality as timestamp evidence.
 * @param {Array<object>} attestations - Parsed OTS attestation objects.
 * @returns {string} Machine-readable proof state.
 */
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
  if (hasUnknown || hasLitecoin) {
    return "unsupported_attestation";
  }
  if (hasBitcoin) return "bitcoin_block_header_attestation";
  if (hasPending) return "pending_calendar_attestation";
  return "hash_matches_only";
}

/**
 * Reject semantically duplicate operations in each timestamp-tree fork.
 * @param {object} timestamp - Timestamp node to inspect.
 * @returns {void}
 */
function assertStrictOtsTimestampTree(timestamp) {
  const seenOperations = new Set();
  timestamp.ops.forEach((childTimestamp, operation) => {
    const operationKey = operation.toString();
    if (seenOperations.has(operationKey)) {
      throw new Error(
        "Invalid OpenTimestamps proof: repeated operation in timestamp fork",
      );
    }
    seenOperations.add(operationKey);
    assertStrictOtsTimestampTree(childTimestamp);
  });
}

/**
 * Deserialize and validate the complete OTS serialization and timestamp tree.
 * @param {Uint8Array|ArrayBuffer|Buffer|number[]} bytes - Serialized proof.
 * @returns {{hash: Uint8Array, tag: number, detached: object, attestations: Array<object>}} Parsed proof and commitment digest.
 */
/**
 * Deserialize a complete OpenTimestamps proof using the protocol client.
 * A header + hash prefix is not a valid proof and is rejected by the parser.
 * @param {Uint8Array|ArrayBuffer|Buffer|number[]} bytes - Serialized proof.
 * @returns {{hash: Uint8Array, tag: number, detached: object, attestations: Array<object>}} Parsed proof and commitment digest.
 */
function otsParse(bytes) {
  const data =
    bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const detached = OpenTimestamps.DetachedTimestampFile.deserialize(data);
  assertStrictOtsTimestampTree(detached.timestamp);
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
 * @param {Uint8Array|ArrayBuffer|Buffer|number[]} bytes - Existing serialized proof.
 * @returns {Promise<{bytes: Uint8Array, changed: boolean, attestations: Array<object>, status: string}>} Serialized upgraded proof and resulting attestation state.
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
 * @param {string} action - Supported command action: create or verify.
 * @param {string} filePath - Original asset path.
 * @param {object} opts - Command options, including output and force.
 * @returns {Promise<object>} Command result with a machine-readable status.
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
 * @param {string} filePath - Original asset path to timestamp.
 * @param {object} opts - Output path and explicit overwrite policy.
 * @returns {Promise<object>} Created proof result.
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
 * @param {string} filePath - Original asset path to verify.
 * @param {object} opts - Optional proof path.
 * @returns {Promise<object>} Verification result with an explicit proof state.
 */
async function runVerify(filePath, opts) {
  const absPath = path.resolve(filePath);
  const data = new Uint8Array(readFileBytes(absPath));
  const info = getFileInfo(absPath);
  const otsPath = opts.output ? path.resolve(opts.output) : absPath + ".ots";

  try {
    await fs.promises.access(otsPath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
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

  let finalState = initialState;
  try {
    // A Bitcoin attestation already present in the tree is verified directly.
    // Only Pending-only proofs need a calendar upgrade.
    if (initialState === "pending_calendar_attestation") {
      await OpenTimestamps.upgrade(parsed.detached, {
        timeout: VERIFY_TIMEOUT_MS,
      });
    }
    finalState = getAttestationState(getAttestations(parsed.detached));
  } catch (error) {
    console.error(
      String.raw`\nNOT VERIFIED: the proof could not be upgraded: ` +
        error.message,
    );
    process.exitCode = 2;
    return { status: "verification_unavailable", error: error.message };
  }
  if (finalState === "unsupported_attestation") {
    console.log(
      String.raw`\nNOT VERIFIED: the upgraded proof contains an unsupported attestation type.`,
    );
    process.exitCode = 2;
    return { status: "unsupported_attestation" };
  }
  if (finalState === "pending_calendar_attestation") {
    console.log(
      String.raw`\nPENDING: file hash matches, but no Bitcoin block-header attestation has been verified.`,
    );
    process.exitCode = 2;
    return { status: "pending_calendar_attestation" };
  }
  if (finalState !== "bitcoin_block_header_attestation") {
    console.log(
      String.raw`\nNOT VERIFIED: no supported Bitcoin block-header attestation was found.`,
    );
    process.exitCode = 2;
    return { status: "attestation_not_verified" };
  }

  let verification;
  try {
    verification = await verifyTimestampEntries(parsed.detached, {
      timeout: VERIFY_TIMEOUT_MS,
    });
  } catch (error) {
    console.error(
      String.raw`\nNOT VERIFIED: the block-header attestation could not be validated: ` +
        error.message,
    );
    console.error(
      "This may be a network/backend failure or an invalid block-header proof; no positive result is claimed.",
    );
    process.exitCode = 2;
    return { status: "verification_unavailable", error: error.message };
  }
  if (!verification || !verification.bitcoin) {
    process.exitCode = 2;
    return { status: "attestation_not_verified" };
  }

  const block = verification.bitcoin;
  const attestedTime = Number.isSafeInteger(block.timestamp)
    ? block.timestamp
    : block.attestedTime;
  if (
    !Number.isSafeInteger(attestedTime) ||
    attestedTime <= 0 ||
    !Number.isSafeInteger(block.height) ||
    block.height < 0
  ) {
    process.exitCode = 2;
    return { status: "attestation_not_verified" };
  }
  console.log(String.raw`\n✓ Bitcoin block-header attestation verified`);
  console.log("Block height: " + block.height);
  console.log(
    "Attested time: " + new Date(attestedTime * 1000).toISOString(),
  );
  console.log(
    "Verification backend: Blockstream Esplora raw header, SHA-256d checked against the indexed block ID.",
  );
  console.log(
    "A remote explorer supplies the height-to-active-chain block-ID mapping; this is not full-node consensus validation.",
  );
  process.exitCode = 0;
  return {
    status: "verified_blockchain_attestation",
    bitcoin: Object.assign({}, block, {
      timestamp: attestedTime,
      attestedTime,
    }),
  };
}

module.exports = {
  runTimestamp,
  upgradeOts,
  otsParse,
  runCreate,
  runVerify,
  getAttestationState,
};
