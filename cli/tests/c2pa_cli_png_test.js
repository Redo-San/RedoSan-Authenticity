const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..", "..");
const CLI = path.join(ROOT, "cli", "index.js");
const FIXTURE = path.join(__dirname, "fixtures", "testimg_64x64.png");
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function runCli(args) {
  return execFileSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function runCliResult(args) {
  return spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function crc32(buf) {
  let crc = 0xff_ff_ff_ff;
  for (const byte of buf) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xed_b8_83_20 : 0);
    }
  }
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

function pngChunks(buf) {
  assert.ok(buf.subarray(0, 8).equals(PNG_SIGNATURE), "PNG signature");
  const chunks = [];
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const crcOffset = offset + 8 + length;
    assert.ok(crcOffset + 4 <= buf.length, "chunk payload fits");
    const expected = buf.readUInt32BE(crcOffset);
    const actual = crc32(buf.subarray(offset + 4, crcOffset));
    chunks.push({ type, offset, length, crcValid: expected === actual });
    offset = crcOffset + 4;
    if (type === "IEND") break;
  }
  return chunks;
}

function insertChunk(base, type, payload) {
  const idat = pngChunks(base).find((chunk) => chunk.type === "IDAT");
  assert.ok(idat, "base PNG has IDAT");
  const typeBytes = Buffer.from(type, "ascii");
  const chunk = Buffer.alloc(12 + payload.length);
  chunk.writeUInt32BE(payload.length, 0);
  typeBytes.copy(chunk, 4);
  payload.copy(chunk, 8);
  chunk.writeUInt32BE(
    crc32(Buffer.concat([typeBytes, payload])),
    8 + payload.length,
  );
  return Buffer.concat([
    base.subarray(0, idat.offset),
    chunk,
    base.subarray(idat.offset),
  ]);
}

describe("c2pa CLI — safe capability boundary", () => {
  let directory;
  let basePng;

  before(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "redosan-c2pa-inspect-"));
    basePng = fs.readFileSync(FIXTURE);
  });

  after(() => {
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it("refuses to sign with the retired proprietary serializer", () => {
    const file = path.join(directory, "unsigned.png");
    fs.writeFileSync(file, basePng);
    const before = fs.readFileSync(file);
    const result = runCliResult(["c2pa", "sign", file]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /signing and verification are disabled/i);
    assert.deepEqual(fs.readFileSync(file), before);
  });

  it(
    "refuses to report proprietary signature checks as C2PA verification",
    () => {
    const file = path.join(directory, "legacy.png");
    const payload = Buffer.from(JSON.stringify({
      version: 1,
      claim_generator: "RedoSan Authenticity CLI v1.0",
      signature_info: { issuer: "test" },
      credentials: { signing_key_algorithm: "ES256" },
    }));
    fs.writeFileSync(file, insertChunk(basePng, "caBX", payload));
    const result = runCliResult(["c2pa", "verify", file]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /signing and verification are disabled/i);
    assert.doesNotMatch(result.stdout, /VALID|VERIFIED/);
  });

  it(
    "extracts caBX payload bytes but explicitly does not validate C2PA",
    () => {
    const file = path.join(directory, "payload.png");
    const payload = Buffer.from([0x6a, 0x75, 0x6d, 0x62, 0x00, 0x01, 0x02]);
    fs.writeFileSync(file, insertChunk(basePng, "caBX", payload));
    const output = path.join(directory, "payload-report.json");
    const stdout = runCli(["c2pa", "read", file, "--output", output]);
    const report = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.match(stdout, /C2PA signature\/trust validation: NOT PERFORMED/);
    assert.equal(report.inspection.c2paValidation, "NOT_PERFORMED");
    assert.equal(report.inspection.c2paConformance, "NOT_ESTABLISHED");
    assert.equal(report.payloadKind, "unparsed-binary");
    assert.equal(report.container.marker, "PNG caBX chunk");
    assert.equal(report.container.chunkTypeValid, true);
    assert.equal(report.container.crcValid, true);
    assert.equal(report.payload.byteLength, payload.length);
  });

  it("identifies the old JSON envelope as proprietary rather than C2PA", () => {
    const file = path.join(directory, "legacy-json.png");
    const payload = Buffer.from(JSON.stringify({
      version: 1,
      claim_generator: "RedoSan Authenticity CLI v1.0",
      signature_info: { issuer: "test" },
      credentials: { signing_key_algorithm: "ES256" },
    }));
    fs.writeFileSync(file, insertChunk(basePng, "caBX", payload));
    const output = path.join(directory, "legacy-report.json");
    const stdout = runCli(["c2pa", "read", file, "--output", output]);
    const report = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.match(stdout, /not a C2PA Manifest Store/i);
    assert.equal(report.payloadKind, "legacy-redosan-proprietary-json");
  });

  it("inspects old non-legal c2pa PNG chunk names as legacy markers", () => {
    const file = path.join(directory, "old-chunk.png");
    const payload = Buffer.from('{"version":1,"claim_generator":"legacy"}');
    fs.writeFileSync(file, insertChunk(basePng, "c2pa", payload));
    const output = path.join(directory, "old-chunk-report.json");
    runCli(["c2pa", "read", file, "--output", output]);
    const report = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.equal(report.container.chunkType, "c2pa");
    assert.equal(report.container.chunkTypeValid, false);
    assert.equal(report.payloadKind, "unrecognized-json");
  });

  it("does not mistake PNG CRC bytes for JSON payload bytes", () => {
    let payload = null;
    for (let n = 0; n < 5000 && !payload; n++) {
      const candidate = Buffer.from(JSON.stringify({
        version: 1,
        claim_generator: "crc-brace",
        pad: String(n),
      }));
      const crc = crc32(
        Buffer.concat([Buffer.from("caBX", "ascii"), candidate]),
      );
      for (let shift = 0; shift < 32; shift += 8) {
        if (((crc >>> shift) & 0xff) === 0x7d) payload = candidate;
      }
    }
    assert.ok(payload);
    const file = path.join(directory, "crc-brace.png");
    fs.writeFileSync(file, insertChunk(basePng, "caBX", payload));
    const output = path.join(directory, "crc-brace-report.json");
    runCli(["c2pa", "read", file, "--output", output]);
    const report = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.equal(report.payload.value.claim_generator, "crc-brace");
  });

  it("prefers caBX over the legacy c2pa chunk when both are present", () => {
    const legacy = insertChunk(
      basePng,
      "c2pa",
      Buffer.from('{"version":1,"claim_generator":"legacy"}'),
    );
    const mixed = insertChunk(legacy, "caBX", Buffer.from('{"version":2}'));
    const file = path.join(directory, "mixed.png");
    fs.writeFileSync(file, mixed);
    const output = path.join(directory, "mixed-report.json");
    runCli(["c2pa", "read", file, "--output", output]);
    const report = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.equal(report.container.chunkType, "caBX");
    assert.equal(report.payload.value.version, 2);
  });
});
