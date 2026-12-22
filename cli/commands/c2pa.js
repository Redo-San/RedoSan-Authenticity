// CLI C2PA payload inspection only. This command does not create or validate
// C2PA Manifest Stores; standards-based operations require the official SDK.

const path = require("node:path");
const crypto = require("node:crypto");
const fs = require("node:fs");
const {
  readFileBytes,
  getFileInfo,
  validateFile,
  writeFileAtomic,
} = require("../utils");

const DISABLED_C2PA_ACTION_MESSAGE = [
  "CLI C2PA signing and verification are disabled: the former implementation",
  "embedded a proprietary JSON signature envelope, not a standards-compliant",
  "C2PA Manifest Store. Use the browser C2PA interface only for its explicitly",
  "labeled test/demo signer; production CLI support requires the official",
  "C2PA Node SDK.",
].join(" ");

/**
 * Locate C2PA-associated container markers and extract the enclosed bytes.
 * This does not establish that the payload is a valid C2PA Manifest Store.
 * @param {string} filePath File to inspect.
 * @returns {object|null} Container marker and extracted payload.
 */
function findC2PAInFile(filePath) {
  const data = readFileBytes(filePath);
  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".jpg" || ext === ".jpeg") {
    for (let i = 0; i < data.length - 16; i++) {
      if (data[i] !== 0xff || data[i + 1] !== 0xeb) continue;
      const segmentLength = data.readUInt16BE(i + 2);
      const segmentEnd = i + 2 + segmentLength;
      if (segmentLength < 11 || segmentEnd > data.length) continue;
      if (data.toString("ascii", i + 4, i + 9) !== "c2pa\u0000") continue;
      const payloadLength = data.readUInt32BE(i + 9);
      const payloadStart = i + 13;
      const payloadEnd = payloadStart + payloadLength;
      if (payloadLength > 0 && payloadEnd <= segmentEnd) {
        return {
          offset: i,
          length: segmentLength + 2,
          data: data.subarray(payloadStart, payloadEnd),
          marker: "JPEG APP11 c2pa",
          chunkType: null,
          chunkTypeValid: null,
          crcValid: null,
        };
      }
    }
  } else if (ext === ".png") {
    // caBX is the C2PA-associated PNG chunk name. Older CLI builds also wrote
    // a non-legal "c2pa" chunk; inspect it only as a legacy container marker.
    for (const chunkType of ["caBX", "c2pa"]) {
      const offset = findPNGChunk(data, chunkType);
      if (offset < 0) continue;
      const chunkLength = data.readUInt32BE(offset);
      const payloadStart = offset + 8;
      const payloadEnd = payloadStart + chunkLength;
      const crcOffset = payloadEnd;
      if (chunkLength <= 0 || crcOffset + 4 > data.length) continue;
      const expectedCrc = data.readUInt32BE(crcOffset);
      const actualCrc = crc32(data.subarray(offset + 4, payloadEnd));
      return {
        offset,
        length: chunkLength + 12,
        data: data.subarray(payloadStart, payloadEnd),
        marker: "PNG " + chunkType + " chunk",
        chunkType,
        chunkTypeValid: /^[A-Za-z]{4}$/.test(chunkType),
        crcValid: expectedCrc === actualCrc,
      };
    }
  }
  return null;
}

/**
 * Find a PNG chunk by its four-byte type.
 * @param {Buffer} data PNG datastream.
 * @param {string} name Chunk type.
 * @returns {number} Chunk offset, or -1.
 */
function findPNGChunk(data, name) {
  const nameBytes = Buffer.from(name, "ascii");
  let offset = 8;
  while (offset <= data.length - 12) {
    const chunkLength = data.readUInt32BE(offset);
    if (offset + 12 + chunkLength > data.length) return -1;
    if (data.subarray(offset + 4, offset + 8).equals(nameBytes)) return offset;
    offset += 12 + chunkLength;
  }
  return -1;
}

/**
 * Calculate the PNG CRC-32 for the chunk type and payload.
 * @param {Buffer} data Bytes to checksum.
 * @returns {number} Unsigned CRC-32.
 */
function crc32(data) {
  let crc = 0xff_ff_ff_ff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xed_b8_83_20 : 0);
    }
  }
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

/**
 * Parse JSON only when the entire payload is JSON; otherwise summarize bytes.
 * @param {Buffer} payload Extracted payload bytes.
 * @returns {object} JSON value or a bounded binary summary.
 */
function parseEmbeddedPayload(payload) {
  try {
    return { kind: "json", value: JSON.parse(payload.toString("utf8")) };
  } catch {
    return {
      kind: "binary",
      byteLength: payload.length,
      previewHex: payload.subarray(0, 32).toString("hex"),
    };
  }
}

/**
 * Identify the proprietary JSON envelope emitted by the retired CLI writer.
 * @param {object} parsed Parsed payload.
 * @returns {boolean} Whether this is the legacy RedoSan JSON envelope.
 */
function isLegacyRedoSanEnvelope(parsed) {
  const value = parsed?.kind === "json" ? parsed.value : null;
  return Boolean(
    value &&
      typeof value === "object" &&
      value.version === 1 &&
      typeof value.claim_generator === "string" &&
      value.signature_info &&
      value.credentials,
  );
}

/**
 * Inspect embedded payload markers without claiming C2PA conformance.
 * @param {string} absolutePath Absolute input path.
 * @param {object} options CLI output options.
 */
async function doRead(absolutePath, options) {
  const info = getFileInfo(absolutePath);
  const bytes = readFileBytes(absolutePath);
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const container = findC2PAInFile(absolutePath);

  console.log("Embedded payload inspection: " + info.name);
  console.log("SHA-256: " + sha256);
  console.log("C2PA signature/trust validation: NOT PERFORMED");
  console.log("─".repeat(60));

  let parsed = null;
  let payloadKind = "none";
  if (container) {
    parsed = parseEmbeddedPayload(container.data);
    const isLegacy = isLegacyRedoSanEnvelope(parsed);
    payloadKind = isLegacy
      ? "legacy-redosan-proprietary-json"
      : parsed.kind === "json"
        ? "unrecognized-json"
        : "unparsed-binary";
    console.log("Embedded payload found: " + container.marker);
    if (container.chunkType) {
      console.log("PNG chunk type is legal: " + container.chunkTypeValid);
      console.log("PNG chunk CRC is valid: " + container.crcValid);
    }
    if (isLegacy) {
      console.log(
        "Legacy RedoSan proprietary JSON envelope detected. It is not a C2PA " +
          "Manifest Store; its signature and trust chain are not validated.",
      );
    } else {
      console.log(
        "Payload bytes were extracted only. This CLI does not parse or validate " +
          "official C2PA/JUMBF manifests.",
      );
    }
    console.log(JSON.stringify(parsed, null, 2));
  } else {
    console.log("No supported C2PA-associated container marker found.");
  }

  if (options.output) {
    const report = {
      reportVersion: 1,
      file: { name: info.name, sha256 },
      inspection: {
        performed: "container-marker-and-payload-extraction-only",
        c2paValidation: "NOT_PERFORMED",
        c2paConformance: "NOT_ESTABLISHED",
      },
      container: container
        ? {
            marker: container.marker,
            offset: container.offset,
            length: container.length,
            chunkType: container.chunkType,
            chunkTypeValid: container.chunkTypeValid,
            crcValid: container.crcValid,
          }
        : null,
      payloadKind,
      payload: parsed,
    };
    writeFileAtomic(
      path.resolve(options.output),
      JSON.stringify(report, null, 2),
      { force: options.force === true },
    );
    console.log("Results saved to: " + options.output);
  }
}

/**
 * CLI entry point. Only non-validating payload inspection is supported.
 * @param {string} action Requested action.
 * @param {string} filePath Input file.
 * @param {object} options CLI options.
 */
async function runC2pa(action, filePath, options) {
  try {
    if (action === "sign" || action === "verify") {
      throw new Error(DISABLED_C2PA_ACTION_MESSAGE);
    }
    if (action !== "read") {
      throw new Error(
        "Unknown action. Only read (payload inspection) is supported.",
      );
    }
    if (!filePath) throw new Error("File path is required");
    const absolutePath = path.resolve(filePath);
    if (!fs.existsSync(absolutePath)) throw new Error("File not found");
    validateFile(absolutePath, {
      allowDangerous:
        options?.allowDangerous || process.argv.includes("--allow-dangerous"),
    });
    await doRead(absolutePath, options || {});
  } catch (error) {
    console.error("Error: " + error.message);
    process.exitCode = 1;
  }
}

module.exports = { runC2pa };
