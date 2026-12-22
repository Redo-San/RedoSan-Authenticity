// CLI C2PA payload inspection only. This command does not create or validate
// C2PA Manifest Stores; standards-based operations require the official SDK.

const path = require("node:path");
const crypto = require("node:crypto");
const fs = require("node:fs");
const {
  readFileBytes,
  getFileInfo,
  validateFile,
  resolveOutputPath,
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
async function runC2pa(action, filePath, opts) {
  try {
    const absPath = path.resolve(filePath);
    // CLI source files are explicitly selected by the user.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    if (!fs.existsSync(absPath)) {
      console.error("File not found");
      process.exit(1);
    }
    const allowDangerous =
      opts.allowDangerous || process.argv.includes("--allow-dangerous");
    try {
      validateFile(absPath, { allowDangerous });
    } catch (error) {
      console.error(`Validation failed: ${error.message}`);
      if (error.message.includes("Blocked dangerous file type"))
        console.error("Use --allow-dangerous to bypass");
      process.exit(1);
    }

    switch (action) {
      case "sign": {
        await doSign(absPath, opts);
        break;
      }
      case "read": {
        await doRead(absPath, opts);
        break;
      }
      case "verify": {
        await doVerify(absPath, opts);
        break;
      }
      default: {
        console.error("Unknown action. Use: sign, read, verify");
        process.exit(1);
      }
    }
  }
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

/**
 *
 * @param absPath
 * @param opts
 */
async function doSign(absPath, opts) {
  const data = readFileBytes(absPath);
  const info = getFileInfo(absPath);
  const fileHash = crypto
    .createHash("sha256")
    .update(Buffer.from(data))
    .digest("hex");
  const assertions = [];

  if (opts.claim)
    assertions.push({ label: "c2pa.claimed", data: { value: opts.claim } });
  if (opts.title)
    assertions.push({ label: "c2pa.title", data: { value: opts.title } });
  if (opts.author)
    assertions.push({ label: "c2pa.author", data: { value: opts.author } });
  assertions.push({
    label: "c2pa.created",
    data: { value: new Date().toISOString() },
  });

  const manifest = genC2PAManifest(fileHash, info.name, info.type, assertions);
  const manifestJson = JSON.stringify(manifest, null, 2);
  const signature = signWithECKey(Buffer.from(manifestJson));
  manifest.signature = {
    algorithm: "ES256",
    value: signature.toString("base64"),
  };

  const signedManifest = JSON.stringify(manifest, null, 2);
  const manifestBuf = Buffer.from(signedManifest, "utf-8");

  // Determine output image path
  const output = opts.output ? resolveOutputPath(opts.output) : absPath;

  // Embed C2PA manifest into image
  const ext = path.extname(absPath).toLowerCase();
  let outputData;

  if (ext === ".jpg" || ext === ".jpeg") {
    outputData = embedC2PAJPEG(data, manifestBuf);
  } else if (ext === ".png") {
    outputData = embedC2PAPNG(data, manifestBuf);
  } else {
    // For unsupported formats, just save the JSON manifest separately
    const jsonOut = output.replace(/\.\w+$/, "") + ".c2pa.json";
    // Derived from the validated output path.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    fs.writeFileSync(jsonOut, signedManifest);
    console.log(`C2PA manifest signed (not embedded — ${ext} not supported)`);
    console.log(`Manifest: ${jsonOut}`);
    console.log(`File: ${info.name}`);
    console.log(`SHA-256: ${fileHash}`);
    console.log(`Signature: ${signature.length} bytes (ES256)`);
    return;
  }

  // output was validated by resolveOutputPath before writing.
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  fs.writeFileSync(output, outputData);

  console.log(`C2PA manifest embedded`);
  console.log(`File: ${output}`);
  console.log(`SHA-256: ${fileHash}`);
  console.log(`Signature: ${signature.length} bytes (ES256)`);
}

// ── JPEG: embed C2PA as APP11 (0xFFEB) segment before SOS ──
/**
 *
 * @param jpegBuf
 * @param manifestBuf
 */
function embedC2PAJPEG(jpegBuf, manifestBuf) {
  // Find SOS marker (0xFFDA) — insert APP11 before it
  const sosIdx = findJPEGMarker(jpegBuf, 0xda);
  if (sosIdx < 0) throw new Error("JPEG SOS marker not found");

  // Build C2PA payload: 'c2pa\x00' + 4-byte big-endian length + manifest
  const c2paHeader = Buffer.concat([
    Buffer.from("c2pa\u0000", "utf-8"),
    Buffer.alloc(4),
    manifestBuf,
  ]);
  c2paHeader.writeUInt32BE(manifestBuf.length, 5); // 4-byte length after 'c2pa\0'

  // Build APP11 segment: FF EB + 2-byte big-endian segment length (including length field) + payload
  const segLen = c2paHeader.length + 2; // +2 for the length field itself
  const app11 = Buffer.alloc(2 + segLen);
  app11[0] = 0xff;
  app11[1] = 0xeb;
  app11.writeUInt16BE(segLen, 2);
  c2paHeader.copy(app11, 4);

  // Insert before SOS
  return Buffer.concat([
    jpegBuf.slice(0, sosIdx),
    app11,
    jpegBuf.slice(sosIdx),
  ]);
}

/**
 * Find a JPEG marker.
 * @param {Buffer} buf JPEG bytes to scan.
 * @param {number} marker Second marker byte, e.g. `0xda` for SOS.
 * @returns {number} Offset of the `0xFF` byte, or `-1` when absent.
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

  if (opts.output) {
    const outputPath = resolveOutputPath(opts.output);
    // outputPath was validated by resolveOutputPath above.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    fs.writeFileSync(
      outputPath,
      JSON.stringify(
        {
          file: info.name,
          hash: fileHash,
          container: c2paData
            ? {
                chunk_type: c2paData.chunkType || null,
                standard: c2paData.standard ?? null,
              }
            : null,
          c2pa: c2paData ? parseC2PAFromBuffer(c2paData.data) : null,
        },
        null,
        2,
      ),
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
