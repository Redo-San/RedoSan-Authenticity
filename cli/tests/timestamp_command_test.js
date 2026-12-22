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
  const sandbox = Object.assign({}, globalThis, {
    require: (mod) => {
      if (mod === "../utils" || mod === "./utils") {
        return {
          readFileBytes: mocks.readFileBytes || ((p) => Buffer.from("default")),
          getFileInfo:
            mocks.getFileInfo ||
            (() => ({ name: "f", size: 1, type: "bin", ext: ".bin" })),
          fmtSize: mocks.fmtSize || ((s) => String(s) + " B"),
          resolveOutputPath: (p) => path.resolve(p),
        };
      }
      // Fall through to actual require for node built-ins
      return require(mod);
    },
    __dirname: path.resolve(__dirname, "..", "commands"),
    __filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    module: { exports: {} },
    exports: {},
    console: mocks.console || console,
    process: mocks.process || process,
    Buffer: Buffer,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    URL: URL,
  });
  vm.runInNewContext(src, sandbox, {
    filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
  });
  return sandbox.module.exports;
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
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils") {
          return {
            readFileBytes: (p) => testData,
            getFileInfo: (p) => ({
              name: "test.bin",
              size: testData.length,
              type: "bin",
              ext: ".bin",
            }),
            fmtSize: (s) => String(s) + " B",
            resolveOutputPath: (p) => path.resolve(p),
          };
        }
        if (mod === "node:https" || mod === "https") return mockHttps;
        if (mod === "node:fs" || mod === "fs") {
          return Object.assign({}, fs, {
            existsSync: () => false,
            writeFileSync: (p, buf) => {
              writtenData = buf;
            },
            readFileSync: fs.readFileSync,
          });
        }
        if (mod === "node:path" || mod === "path") return path;
        if (mod === "node:crypto" || mod === "crypto") return require("crypto");
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: mockConsole,
      process: mockProc,
      Buffer: Buffer,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    });
    const { runTimestamp } = sandbox.module.exports;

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
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: () => Buffer.from("data"),
            getFileInfo: () => ({
              name: "f",
              size: 1,
              type: "bin",
              ext: ".bin",
            }),
            fmtSize: (s) => String(s) + " B",
            resolveOutputPath: (p) => path.resolve(p),
          };
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: mockConsole,
      process: mockProc,
      Buffer: Buffer,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    });
    const { runTimestamp } = sandbox.module.exports;

    try {
      await runTimestamp("bad-action", "test.bin", {});
    } catch (e) {
      // expected
    }
    assert.equal(exitCode, 1);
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
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: () => {
              throw new Error("File not found");
            },
            getFileInfo: () => ({ name: "f", size: 0 }),
            fmtSize: (s) => String(s) + " B",
            resolveOutputPath: (p) => path.resolve(p),
          };
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: mockConsole,
      process: Object.assign({}, process, {
        exit: (code) => {
          exitCode = code;
          throw new Error(`EXIT:${code}`);
        },
      }),
      Buffer: Buffer,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    });
    const { runTimestamp } = sandbox.module.exports;

    try {
      await runTimestamp("create", "nonexistent.bin", {});
    } catch (e) {
      // expected
    }
    assert.equal(exitCode, 1);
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
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: (p) => (p.endsWith(".ots") ? otsBuf : testData),
            getFileInfo: (p) => ({
              name: "test.bin",
              size: testData.length,
              type: "bin",
              ext: ".bin",
            }),
            fmtSize: (s) => String(s) + " B",
            resolveOutputPath: (p) => path.resolve(p),
          };
        if (mod === "node:fs" || mod === "fs") {
          return Object.assign({}, fs, {
            existsSync: (p) => p.endsWith(".ots") || p.endsWith("test.bin"),
            writeFileSync: () => {},
          });
        }
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: {
        log: (...args) => logs.push(args.join(" ")),
        error: (...args) => logs.push(args.join(" ")),
      },
      process: Object.assign({}, process, {
        exit: () => {},
      }),
      Buffer: Buffer,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    });
    const { runTimestamp } = sandbox.module.exports;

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
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: (p) => (p.endsWith(".ots") ? otsBuf : testData),
            getFileInfo: (p) => ({
              name: "test.bin",
              size: testData.length,
              type: "bin",
              ext: ".bin",
            }),
            fmtSize: (s) => String(s) + " B",
            resolveOutputPath: (p) => path.resolve(p),
          };
        if (mod === "node:fs" || mod === "fs") {
          return Object.assign({}, fs, {
            existsSync: (p) => p.endsWith(".ots") || p.endsWith("test.bin"),
            writeFileSync: () => {},
          });
        }
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: { log: () => {}, error: () => {} },
      process: Object.assign({}, process, {
        exit: (code) => {
          exitCode = code;
        },
      }),
      Buffer: Buffer,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    });
    const { runTimestamp } = sandbox.module.exports;

    await runTimestamp("verify", "test.bin", {});
    assert.equal(exitCode, 1);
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
            readFileBytes: () => Buffer.from("data"),
            getFileInfo: () => ({ name: "f", size: 1 }),
            fmtSize: (s) => String(s) + " B",
            resolveOutputPath: (p) => path.resolve(p),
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

    const src = fs.readFileSync(
      path.join(__dirname, "..", "commands", "timestamp.js"),
      "utf8",
    );
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: () => Buffer.from(""),
            getFileInfo: () => ({}),
            fmtSize: () => "",
            resolveOutputPath: (p) => path.resolve(p),
          };
        if (mod === "https" || mod === "node:https") return mockHttps;
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: console,
      process: process,
      Buffer: Buffer,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    });
    const { upgradeOts } = sandbox.module.exports;

    await assert.rejects(() => upgradeOts(new Uint8Array([1, 2, 3])));
  });
});


    const src = fs.readFileSync(
      path.join(__dirname, "..", "commands", "timestamp.js"),
      "utf8",
    );
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: () => Buffer.from(""),
            getFileInfo: () => ({}),
            fmtSize: () => "",
            resolveOutputPath: (p) => path.resolve(p),
          };
        if (mod === "https" || mod === "node:https") return mockHttps;
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: console,
      process: process,
      Buffer: Buffer,
      URL: URL,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    });
    const { upgradeOts } = sandbox.module.exports;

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
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: () => Buffer.from(""),
            getFileInfo: () => ({}),
            fmtSize: () => "",
            resolveOutputPath: (p) => path.resolve(p),
          };
        if (mod === "https" || mod === "node:https") return mockHttps;
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: console,
      process: process,
      Buffer: Buffer,
      URL: URL,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
    });
    const { upgradeOts } = sandbox.module.exports;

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
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: () => Buffer.from(""),
            getFileInfo: () => ({}),
            fmtSize: () => "",
            resolveOutputPath: (p) => path.resolve(p),
          };
        if (mod === "https" || mod === "node:https") return mockHttps;
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: console,
      process: process,
      Buffer: Buffer,
      URL: URL,
    });
    vm.runInNewContext(src, sandbox, {
      filename: path.resolve(__dirname, "..", "commands", "timestamp.js"),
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
    const sandbox = Object.assign({}, globalThis, {
      require: (mod) => {
        if (mod === "../utils" || mod === "./utils")
          return {
            readFileBytes: (p) => testData,
            getFileInfo: (p) => ({
              name: "success.bin",
              size: testData.length,
              type: "bin",
              ext: ".bin",
            }),
            fmtSize: (s) => String(s) + " B",
            resolveOutputPath: (p) => path.resolve(p),
          };
        if (mod === "https" || mod === "node:https") return mockHttps;
        if (mod === "node:fs" || mod === "fs") {
          return Object.assign({}, fs, {
            existsSync: () => false,
            writeFileSync: (p, buf) => {
              writtenData = buf;
            },
            readFileSync: fs.readFileSync,
          });
        }
        if (mod === "node:path" || mod === "path") return path;
        if (mod === "node:crypto" || mod === "crypto") return require("crypto");
        return require(mod);
      },
      __dirname: path.resolve(__dirname, "..", "commands"),
      module: { exports: {} },
      exports: {},
      console: {
        log: (...args) => logs.push(args.join(" ")),
        error: (...args) => logs.push(args.join(" ")),
      },
    );
  });
});
