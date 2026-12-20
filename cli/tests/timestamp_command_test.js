// OpenTimestamps CLI tests: protocol parsing and attestation semantics.
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const OpenTimestamps = require("../../vendor/opentimestamps.min.js");
const vendorCalendarGetTimestamp =
  OpenTimestamps.Calendar.RemoteCalendar.prototype.getTimestamp;
const {
  runTimestamp,
  upgradeOts,
  otsParse,
  getAttestationState,
} = require("../commands/timestamp");

function makeProof(fileBytes, kind) {
  const hash = crypto.createHash("sha256").update(fileBytes).digest();
  const detached = OpenTimestamps.DetachedTimestampFile.fromHash(
    new OpenTimestamps.Ops.OpSHA256(),
    new Uint8Array(hash),
  );
  if (kind === "pending" || kind === "both") {
    detached.timestamp.attestations.push(
      new OpenTimestamps.Notary.PendingAttestation(
        "https://a.pool.opentimestamps.org",
      ),
    );
  }
  if (kind === "bitcoin" || kind === "both") {
    detached.timestamp.attestations.push(
      new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840000),
    );
  }
  return Buffer.from(detached.serializeToBytes());
}

function makeDuplicateOperationProof(fileBytes) {
  const detached = OpenTimestamps.DetachedTimestampFile.fromBytes(
    new OpenTimestamps.Ops.OpSHA256(),
    fileBytes,
  );
  const firstOperation = new OpenTimestamps.Ops.OpAppend([0x01]);
  const secondOperation = new OpenTimestamps.Ops.OpAppend([0x01]);
  const firstChild = new OpenTimestamps.Timestamp(
    firstOperation.call(detached.timestamp.msg),
  );
  const secondChild = new OpenTimestamps.Timestamp(
    secondOperation.call(detached.timestamp.msg),
  );
  firstChild.attestations.push(
    new OpenTimestamps.Notary.PendingAttestation(
      "https://a.pool.opentimestamps.org",
    ),
  );
  secondChild.attestations.push(
    new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840000),
  );
  detached.timestamp.ops.set(firstOperation, firstChild);
  detached.timestamp.ops.set(secondOperation, secondChild);
  return Buffer.from(detached.serializeToBytes());
}

function makeDeepProof(fileBytes, depth) {
  const detached = OpenTimestamps.DetachedTimestampFile.fromBytes(
    new OpenTimestamps.Ops.OpSHA256(),
    fileBytes,
  );
  let current = detached.timestamp;
  for (let index = 0; index < depth; index++) {
    const operation = new OpenTimestamps.Ops.OpAppend([0x01]);
    const child = new OpenTimestamps.Timestamp(operation.call(current.msg));
    current.ops.set(operation, child);
    current = child;
  }
  current.attestations.push(
    new OpenTimestamps.Notary.PendingAttestation(
      "https://a.pool.opentimestamps.org",
    ),
  );
  return Buffer.from(detached.serializeToBytes());
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "redosan-ots-test-"));
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

async function quietly(fn) {
  const oldLog = console.log;
  const oldError = console.error;
  const oldExitCode = process.exitCode;
  console.log = () => {};
  console.error = () => {};
  process.exitCode = undefined;
  try {
    const value = await fn();
    return { value, exitCode: process.exitCode };
  } finally {
    console.log = oldLog;
    console.error = oldError;
    process.exitCode = oldExitCode;
  }
}

describe("OpenTimestamps vendor transport", () => {
  it("uses fetch without the obsolete request package and maps HTTP 404", async () => {
    const originalFetch = globalThis.fetch;
    let observed = null;
    globalThis.fetch = async function (url, options) {
      observed = { url: String(url), options: options };
      return new Response("calendar commitment not found", { status: 404 });
    };
    const calendar = new OpenTimestamps.Calendar.RemoteCalendar(
      "https://calendar.example",
    );
    calendar.timeout = 1000;
    try {
      await assert.rejects(
        vendorCalendarGetTimestamp.call(calendar, new Uint8Array([1])),
        (error) => error.name === "CommitmentNotFoundError",
      );
      assert.ok(observed);
      assert.equal(observed.options.redirect, "error");
      assert.match(observed.url, /^https:\/\/calendar\.example\/timestamp\//);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("OpenTimestamps CLI — protocol parser", () => {
  it("parses a valid pending proof and exposes its attestation", () => {
    const file = Buffer.from("pending fixture");
    const proof = makeProof(file, "pending");
    const parsed = otsParse(proof);
    assert.equal(parsed.hash.length, 32);
    assert.equal(parsed.tag, 0x08);
    assert.ok(
      parsed.attestations[0] instanceof
        OpenTimestamps.Notary.PendingAttestation,
    );
  });

  it("preserves multiple attestations attached to the same message", () => {
    const file = Buffer.from("multiple attestations");
    const detached = OpenTimestamps.DetachedTimestampFile.fromBytes(
      new OpenTimestamps.Ops.OpSHA256(),
      file,
    );
    detached.timestamp.attestations.push(
      new OpenTimestamps.Notary.PendingAttestation(
        "https://a.pool.opentimestamps.org",
      ),
      new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840000),
    );
    const parsed = otsParse(detached.serializeToBytes());
    assert.equal(parsed.attestations.length, 2);
    assert.ok(
      parsed.attestations.some(
        (attestation) =>
          attestation instanceof OpenTimestamps.Notary.PendingAttestation,
      ),
    );
    assert.ok(
      parsed.attestations.some(
        (attestation) =>
          attestation instanceof
          OpenTimestamps.Notary.BitcoinBlockHeaderAttestation,
      ),
    );
  });

  it("rejects duplicate operations in a timestamp fork", () => {
    const proof = makeDuplicateOperationProof(
      Buffer.from("duplicate fork fixture"),
    );
    assert.throws(() => otsParse(proof), /repeated operation/);
  });

  it("rejects an overlong varuint during proof deserialization", () => {
    const proof = makeProof(Buffer.from("overlong varuint fixture"), "pending");
    const malformed = Buffer.alloc(proof.length + 8);
    proof.copy(malformed, 0, 0, 31);
    Buffer.from([
      0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80,
    ]).copy(malformed, 31);
    proof.copy(malformed, 40, 32);
    assert.throws(() => otsParse(malformed));

    const unsafeInteger = Buffer.alloc(proof.length + 7);
    proof.copy(unsafeInteger, 0, 0, 31);
    Buffer.from([
      0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x10,
    ]).copy(
      unsafeInteger,
      31,
    );
    proof.copy(unsafeInteger, 39, 32);
    assert.throws(() => otsParse(unsafeInteger), /safe integer range/);
  });

  it("rejects timestamp trees deeper than 256 nodes", () => {
    const proof = makeDeepProof(Buffer.from("deep timestamp tree fixture"), 256);
    assert.throws(() => otsParse(proof), /256-node recursion limit/);
  });

  it("rejects a Bitcoin block height outside the 32-bit protocol range", async () => {
    const attestation = new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(
      0x100000000,
    );
    await assert.rejects(
      () =>
        OpenTimestamps.verifyAttestation(
          attestation,
          new Array(32).fill(0),
        ),
      /invalid block height/,
    );
  });

  it("rejects the former header-plus-hash pseudo-proof", () => {
    const header = Buffer.from([
      0x00, 0x4f, 0x70, 0x65, 0x6e, 0x54, 0x69, 0x6d, 0x65, 0x73, 0x74,
      0x61, 0x6d, 0x70, 0x73, 0x00, 0x00, 0x50, 0x72, 0x6f, 0x6f, 0x66,
      0x00, 0xbf, 0x89, 0xe2, 0xe8, 0x84, 0xe8, 0x92, 0x94,
    ]);
    const bare = Buffer.concat([header, Buffer.from([1, 0x08]), Buffer.alloc(32)]);
    assert.throws(() => otsParse(bare));
  });

  it("loads the bundled client and classifies PendingAttestation as unverified", () => {
    const proof = makeProof(Buffer.from("client compatibility"), "pending");
    const parsed = otsParse(proof);
    assert.equal(
      getAttestationState(parsed.attestations),
      "pending_calendar_attestation",
    );
    assert.equal(typeof OpenTimestamps.verifyAttestation, "function");
  });
});

describe("OpenTimestamps CLI — create", () => {
  it("writes a round-trippable pending proof when a calendar accepts the commitment", async () =>
    withTempDir(async (dir) => {
      const filePath = path.join(dir, "sample.bin");
      const outputPath = path.join(dir, "sample.bin.ots");
      fs.writeFileSync(filePath, Buffer.from("timestamp me"));
      const originalStamp = OpenTimestamps.stamp;
      OpenTimestamps.stamp = async (detached) => {
        detached.timestamp.attestations.push(
          new OpenTimestamps.Notary.PendingAttestation(
            "https://a.pool.opentimestamps.org",
          ),
        );
      };
      try {
        const { value: result } = await quietly(() =>
          runTimestamp("create", filePath, { output: outputPath }),
        );
        assert.equal(result.status, "pending_calendar_attestation");
        assert.ok(fs.existsSync(outputPath));
        assert.ok(otsParse(fs.readFileSync(outputPath)).attestations.length > 0);
      } finally {
        OpenTimestamps.stamp = originalStamp;
      }
    }));

  it("refuses to overwrite an existing proof unless force is explicit", async () =>
    withTempDir(async (dir) => {
      const filePath = path.join(dir, "existing.bin");
      const outputPath = path.join(dir, "existing.bin.ots");
      fs.writeFileSync(filePath, Buffer.from("timestamp me safely"));
      fs.writeFileSync(outputPath, Buffer.from("preserve existing proof"));
      const originalStamp = OpenTimestamps.stamp;
      OpenTimestamps.stamp = async (detached) => {
        detached.timestamp.attestations.push(
          new OpenTimestamps.Notary.PendingAttestation(
            "https://a.pool.opentimestamps.org",
          ),
        );
      };
      try {
        const first = await quietly(() =>
          runTimestamp("create", filePath, { output: outputPath }),
        );
        assert.equal(first.value.status, "error");
        assert.equal(
          fs.readFileSync(outputPath, "utf8"),
          "preserve existing proof",
        );
        const second = await quietly(() =>
          runTimestamp("create", filePath, {
            output: outputPath,
            force: true,
          }),
        );
        assert.equal(second.value.status, "pending_calendar_attestation");
        assert.notEqual(
          fs.readFileSync(outputPath, "utf8"),
          "preserve existing proof",
        );
        assert.ok(otsParse(fs.readFileSync(outputPath)).attestations.length > 0);
      } finally {
        OpenTimestamps.stamp = originalStamp;
      }
    }));

  it("does not write a pseudo-proof when no calendar returns an attestation", async () =>
    withTempDir(async (dir) => {
      const filePath = path.join(dir, "offline.bin");
      const outputPath = path.join(dir, "offline.bin.ots");
      fs.writeFileSync(filePath, Buffer.from("no calendar"));
      const originalStamp = OpenTimestamps.stamp;
      OpenTimestamps.stamp = async () => {};
      try {
        const { value: result } = await quietly(() =>
          runTimestamp("create", filePath, { output: outputPath }),
        );
        assert.equal(result.status, "error");
        assert.equal(fs.existsSync(outputPath), false);
      } finally {
        OpenTimestamps.stamp = originalStamp;
      }
    }));
});

describe("OpenTimestamps CLI — verify", () => {
  it("reports pending calendar evidence without calling it verified", async () =>
    withTempDir(async (dir) => {
      const filePath = path.join(dir, "pending.bin");
      const proofPath = path.join(dir, "pending.bin.ots");
      const bytes = Buffer.from("pending verification");
      fs.writeFileSync(filePath, bytes);
      fs.writeFileSync(proofPath, makeProof(bytes, "pending"));
      const originalUpgrade = OpenTimestamps.upgrade;
      let upgradeCalls = 0;
      OpenTimestamps.upgrade = async () => {
        upgradeCalls++;
        return false;
      };
      try {
        const { value: result, exitCode } = await quietly(() =>
          runTimestamp("verify", filePath, { output: proofPath }),
        );
        assert.equal(result.status, "pending_calendar_attestation");
        assert.equal(upgradeCalls, 1);
        assert.equal(exitCode, 2);
      } finally {
        OpenTimestamps.upgrade = originalUpgrade;
      }
    }));

  it("reports success only after a Bitcoin block-header attestation is verified", async () =>
    withTempDir(async (dir) => {
      const filePath = path.join(dir, "anchored.bin");
      const proofPath = path.join(dir, "anchored.bin.ots");
      const bytes = Buffer.from("block anchored");
      fs.writeFileSync(filePath, bytes);
      fs.writeFileSync(proofPath, makeProof(bytes, "bitcoin"));
      const originalUpgrade = OpenTimestamps.upgrade;
      const originalVerifyAttestation = OpenTimestamps.verifyAttestation;
      let upgradeCalls = 0;
      OpenTimestamps.upgrade = async () => {
        upgradeCalls++;
        return false;
      };
      OpenTimestamps.verifyAttestation = async () => ({
        chain: "bitcoin",
        height: 840000,
        attestedTime: 1710000000,
      });
      try {
        const { value: result, exitCode } = await quietly(() =>
          runTimestamp("verify", filePath, { output: proofPath }),
        );
        assert.equal(result.status, "verified_blockchain_attestation");
        assert.equal(result.bitcoin.timestamp, 1710000000);
        assert.equal(result.bitcoin.attestedTime, 1710000000);
        assert.equal(upgradeCalls, 0);
        assert.equal(exitCode, 0);
      } finally {
        OpenTimestamps.upgrade = originalUpgrade;
        OpenTimestamps.verifyAttestation = originalVerifyAttestation;
      }
    }));

  it(
    "verifies a Bitcoin attestation when a Pending attestation shares its message",
    async () =>
      withTempDir(async (dir) => {
        const filePath = path.join(dir, "co-located.bin");
        const proofPath = path.join(dir, "co-located.bin.ots");
        const bytes = Buffer.from("co-located CLI attestations");
        fs.writeFileSync(filePath, bytes);
        fs.writeFileSync(proofPath, makeProof(bytes, "both"));
        const originalUpgrade = OpenTimestamps.upgrade;
        const originalVerifyAttestation = OpenTimestamps.verifyAttestation;
        let upgradeCalls = 0;
        const verifiedEntries = [];
        OpenTimestamps.upgrade = async () => {
          upgradeCalls++;
          return false;
        };
        OpenTimestamps.verifyAttestation = async (attestation, msg) => {
          verifiedEntries.push({ attestation, msg });
          return {
            chain: "bitcoin",
            height: 840000,
            attestedTime: 1710000000,
          };
        };
        try {
          const { value: result } = await quietly(() =>
            runTimestamp("verify", filePath, { output: proofPath }),
          );
          assert.equal(result.status, "verified_blockchain_attestation");
          assert.equal(upgradeCalls, 0);
          assert.equal(verifiedEntries.length, 1);
          assert.ok(
            verifiedEntries[0].attestation instanceof
              OpenTimestamps.Notary.BitcoinBlockHeaderAttestation,
          );
          assert.equal(verifiedEntries[0].msg.length, 32);
        } finally {
          OpenTimestamps.upgrade = originalUpgrade;
          OpenTimestamps.verifyAttestation = originalVerifyAttestation;
        }
      }),
  );

  it("rejects a proof whose committed hash does not match the file", async () =>
    withTempDir(async (dir) => {
      const filePath = path.join(dir, "changed.bin");
      const proofPath = path.join(dir, "changed.bin.ots");
      fs.writeFileSync(filePath, Buffer.from("current content"));
      fs.writeFileSync(proofPath, makeProof(Buffer.from("older content"), "pending"));
      const originalVerifyAttestation = OpenTimestamps.verifyAttestation;
      let called = false;
      OpenTimestamps.verifyAttestation = async () => {
        called = true;
        return {};
      };
      try {
        const { value: result, exitCode } = await quietly(() =>
          runTimestamp("verify", filePath, { output: proofPath }),
        );
        assert.equal(result.status, "error");
        assert.equal(exitCode, 1);
        assert.equal(called, false);
      } finally {
        OpenTimestamps.verifyAttestation = originalVerifyAttestation;
      }
    }));
});

describe("OpenTimestamps CLI — upgrade", () => {
  it("upgrades the embedded timestamp tree and returns a valid serialized proof", async () => {
    const proof = makeProof(Buffer.from("upgrade fixture"), "pending");
    const originalUpgrade = OpenTimestamps.upgrade;
    OpenTimestamps.upgrade = async (detached) => {
      detached.timestamp.attestations.push(
        new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840001),
      );
      return true;
    };
    try {
      const result = await upgradeOts(proof);
      assert.equal(result.changed, true);
      const reparsed = otsParse(result.bytes);
      assert.ok(
        reparsed.attestations.some(
          (attestation) =>
            attestation instanceof
            OpenTimestamps.Notary.BitcoinBlockHeaderAttestation,
        ),
      );
    } finally {
      OpenTimestamps.upgrade = originalUpgrade;
    }
  });
});


function makeBitcoinHeader(merkleRoot, timestamp) {
  const header = Buffer.alloc(80);
  header.writeInt32LE(4, 0);
  merkleRoot.copy(header, 36);
  header.writeUInt32LE(timestamp, 68);
  header.writeUInt32LE(0x1d00ffff, 72);
  header.writeUInt32LE(0x10203040, 76);
  return header;
}

function bitcoinBlockHash(header) {
  const first = crypto.createHash("sha256").update(header).digest();
  return crypto
    .createHash("sha256")
    .update(first)
    .digest()
    .reverse()
    .toString("hex");
}

async function withHttpsResponses(responses, callback) {
  const https = require("node:https");
  const EventEmitter = require("node:events");
  const requested = [];
  const originalRequest = https.request;
  https.request = (url, options, responseCallback) => {
    requested.push(url.href);
    const req = new EventEmitter();
    req.write = () => {};
    req.end = () => {
      const res = new EventEmitter();
      res.statusCode = 200;
      res.headers = {};
      responseCallback(res);
      process.nextTick(() => {
        res.emit("data", responses.shift());
        res.emit("end");
      });
    };
    req.destroy = (error) => {
      if (error) process.nextTick(() => req.emit("error", error));
    };
    return req;
  };
  try {
    return await callback(requested);
  } finally {
    https.request = originalRequest;
  }
}

describe("OpenTimestamps CLI — native HTTPS adapters", () => {
  it("uses native HTTPS to deserialize a calendar submit response", async () => {
    const https = require("node:https");
    const EventEmitter = require("node:events");
    const digest = Buffer.alloc(32, 0x37);
    const detached = OpenTimestamps.DetachedTimestampFile.fromHash(
      new OpenTimestamps.Ops.OpSHA256(),
      new Uint8Array(digest),
    );
    detached.timestamp.attestations.push(
      new OpenTimestamps.Notary.PendingAttestation(
        "https://a.pool.opentimestamps.org",
      ),
    );
    const serialized = Buffer.from(detached.serializeToBytes());
    const responseBytes = serialized.subarray(65);
    const originalRequest = https.request;
    let requestedUrl;
    https.request = (url, options, callback) => {
      requestedUrl = url.href;
      const req = new EventEmitter();
      req.write = () => {};
      req.end = () => {
        const res = new EventEmitter();
        res.statusCode = 200;
        res.headers = {};
        callback(res);
        process.nextTick(() => {
          res.emit("data", responseBytes);
          res.emit("end");
        });
      };
      req.destroy = (error) => {
        if (error) process.nextTick(() => req.emit("error", error));
      };
      return req;
    };
    try {
      const remote = new OpenTimestamps.Calendar.RemoteCalendar(
        "https://a.pool.opentimestamps.org",
      );
      const timestamp = await remote.submit(Array.from(digest));
      assert.equal(requestedUrl, "https://a.pool.opentimestamps.org/digest");
      assert.equal(timestamp.msg.length, 32);
      assert.equal(timestamp.attestations.length, 1);
    } finally {
      https.request = originalRequest;
    }
  });

  it("verifies a Bitcoin attestation against a hash-checked raw 80-byte header", async () => {
    const digest = Buffer.from(
      Array.from({ length: 32 }, (_, index) => (index * 7 + 3) & 0xff),
    );
    const header = makeBitcoinHeader(digest, 1710000000);
    const blockHash = bitcoinBlockHash(header);
    const responses = [
      Buffer.from(blockHash),
      Buffer.from(header.toString("hex")),
    ];
    await withHttpsResponses(responses, async (requested) => {
      const attestation =
        new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840000);
      const result = await OpenTimestamps.verifyAttestation(
        attestation,
        Array.from(digest),
        { timeout: 100 },
      );
      assert.equal(result.chain, "bitcoin");
      assert.equal(result.height, 840000);
      assert.equal(result.attestedTime, 1710000000);
      assert.equal(
        requested[0],
        "https://blockstream.info/api/block-height/840000",
      );
      assert.equal(
        requested[1],
        "https://blockstream.info/api/block/" + blockHash + "/header",
      );
    });
  });

  it("rejects a block header whose Merkle root does not match the attested message", async () => {
    const digest = Buffer.from(
      Array.from({ length: 32 }, (_, index) => (index * 13 + 5) & 0xff),
    );
    const unrelatedMerkleRoot = Buffer.alloc(32, 0xa5);
    const header = makeBitcoinHeader(unrelatedMerkleRoot, 1710000000);
    const blockHash = bitcoinBlockHash(header);
    await withHttpsResponses(
      [Buffer.from(blockHash), Buffer.from(header.toString("hex"))],
      async () => {
        const attestation =
          new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840000);
        await assert.rejects(
          OpenTimestamps.verifyAttestation(
            attestation,
            Array.from(digest),
            { timeout: 100 },
          ),
          /Digest does not match merkleroot/,
        );
      },
    );
  });

  it("rejects a raw block header that does not hash to the indexed block ID", async () => {
    const digest = Buffer.from(
      Array.from({ length: 32 }, (_, index) => (index * 11 + 9) & 0xff),
    );
    const indexedHeader = makeBitcoinHeader(digest, 1710000000);
    const alteredHeader = Buffer.from(indexedHeader);
    alteredHeader[4] ^= 0x01;
    const blockHash = bitcoinBlockHash(indexedHeader);
    await withHttpsResponses(
      [Buffer.from(blockHash), Buffer.from(alteredHeader.toString("hex"))],
      async () => {
        const attestation =
          new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840000);
        await assert.rejects(
          OpenTimestamps.verifyAttestation(
            attestation,
            Array.from(digest),
            { timeout: 100 },
          ),
          /Bitcoin block header hash does not match the indexed block hash/,
        );
      },
    );
  });
});
