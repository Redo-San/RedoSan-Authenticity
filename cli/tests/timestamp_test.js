const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

globalThis.window = globalThis;
globalThis.location = {
  protocol: "file:",
  href: "file:///test/",
  hostname: "localhost",
  origin: "null",
};
globalThis.__ = (key, fallback) => fallback || key;
globalThis.OpenTimestamps = require("../../vendor/opentimestamps.min.js");

const src = fs.readFileSync(
  path.join(__dirname, "../../Timestamp/timestamp.js"),
  "utf8",
);
vm.runInThisContext(src, {
  filename: path.resolve(__dirname, "../../Timestamp/timestamp.js"),
});

function makeProof(fileBytes, kind) {
  const client = globalThis.OpenTimestamps;
  const hash = new Uint8Array(
    require("node:crypto").createHash("sha256").update(fileBytes).digest(),
  );
  const detached = client.DetachedTimestampFile.fromHash(
    new client.Ops.OpSHA256(),
    hash,
  );
  if (kind === "pending" || kind === "both") {
    detached.timestamp.attestations.push(
      new client.Notary.PendingAttestation(
        "https://a.pool.opentimestamps.org",
      ),
    );
  }
  if (kind === "bitcoin" || kind === "both") {
    detached.timestamp.attestations.push(
      new client.Notary.BitcoinBlockHeaderAttestation(840000),
    );
  }
  return new Uint8Array(detached.serializeToBytes());
}

function makeDuplicateOperationProof(fileBytes) {
  const client = globalThis.OpenTimestamps;
  const detached = client.DetachedTimestampFile.fromBytes(
    new client.Ops.OpSHA256(),
    fileBytes,
  );
  const firstOperation = new client.Ops.OpAppend([0x01]);
  const secondOperation = new client.Ops.OpAppend([0x01]);
  const firstChild = new client.Timestamp(
    firstOperation.call(detached.timestamp.msg),
  );
  const secondChild = new client.Timestamp(
    secondOperation.call(detached.timestamp.msg),
  );
  firstChild.attestations.push(
    new client.Notary.PendingAttestation(
      "https://a.pool.opentimestamps.org",
    ),
  );
  secondChild.attestations.push(
    new client.Notary.BitcoinBlockHeaderAttestation(840000),
  );
  detached.timestamp.ops.set(firstOperation, firstChild);
  detached.timestamp.ops.set(secondOperation, secondChild);
  return new Uint8Array(detached.serializeToBytes());
}

function makeDeepProof(fileBytes, depth) {
  const client = globalThis.OpenTimestamps;
  const detached = client.DetachedTimestampFile.fromBytes(
    new client.Ops.OpSHA256(),
    fileBytes,
  );
  let current = detached.timestamp;
  for (let index = 0; index < depth; index++) {
    const operation = new client.Ops.OpAppend([0x01]);
    const child = new client.Timestamp(operation.call(current.msg));
    current.ops.set(operation, child);
    current = child;
  }
  current.attestations.push(
    new client.Notary.PendingAttestation(
      "https://a.pool.opentimestamps.org",
    ),
  );
  return new Uint8Array(detached.serializeToBytes());
}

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
  const crypto = require("node:crypto");
  const first = crypto.createHash("sha256").update(header).digest();
  return crypto
    .createHash("sha256")
    .update(first)
    .digest()
    .reverse()
    .toString("hex");
}

async function withEsploraResponses(responses, callback) {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    const body = responses.shift();
    if (body === undefined) throw new Error("Unexpected Esplora request");
    return new Response(body, { status: 200 });
  };
  try {
    return await callback(requests);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe("Timestamp — OpenTimestamps protocol parsing", () => {
  it("parses a valid pending proof using the bundled protocol client", () => {
    const bytes = new TextEncoder().encode("browser pending proof");
    const parsed = otsParse(makeProof(bytes, "pending"));
    assert.equal(parsed.hash.length, 32);
    assert.ok(
      parsed.attestations[0] instanceof
        OpenTimestamps.Notary.PendingAttestation,
    );
  });

  it("preserves multiple attestations attached to the same message", () => {
    const client = globalThis.OpenTimestamps;
    const bytes = new TextEncoder().encode("multiple attestations");
    const detached = client.DetachedTimestampFile.fromBytes(
      new client.Ops.OpSHA256(),
      bytes,
    );
    detached.timestamp.attestations.push(
      new client.Notary.PendingAttestation(
        "https://a.pool.opentimestamps.org",
      ),
      new client.Notary.BitcoinBlockHeaderAttestation(840000),
    );
    const parsed = otsParse(detached.serializeToBytes());
    assert.equal(parsed.attestations.length, 2);
    assert.ok(
      parsed.attestations.some(
        (attestation) =>
          attestation instanceof client.Notary.PendingAttestation,
      ),
    );
    assert.ok(
      parsed.attestations.some(
        (attestation) =>
          attestation instanceof client.Notary.BitcoinBlockHeaderAttestation,
      ),
    );
  });

  it("rejects duplicate operations in a timestamp fork", () => {
    const fileBytes = new TextEncoder().encode("duplicate fork fixture");
    const proof = makeDuplicateOperationProof(fileBytes);
    assert.throws(() => otsParse(proof), /repeated operation/);
  });

  it("rejects an overlong varuint during proof deserialization", () => {
    const proof = makeProof(
      new TextEncoder().encode("overlong varuint fixture"),
      "pending",
    );
    const malformed = new Uint8Array(proof.length + 8);
    malformed.set(proof.slice(0, 31), 0);
    malformed.set(
      [0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80],
      31,
    );
    malformed.set(proof.slice(32), 40);
    assert.throws(() => otsParse(malformed));

    const unsafeInteger = new Uint8Array(proof.length + 7);
    unsafeInteger.set(proof.slice(0, 31), 0);
    unsafeInteger.set(
      [0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x10],
      31,
    );
    unsafeInteger.set(proof.slice(32), 39);
    assert.throws(() => otsParse(unsafeInteger), /safe integer range/);
  });

  it("rejects timestamp trees deeper than 256 nodes", () => {
    const fileBytes = new TextEncoder().encode("deep timestamp tree fixture");
    const proof = makeDeepProof(fileBytes, 256);
    assert.throws(() => otsParse(proof), /256-node recursion limit/);
  });

  it("rejects a Bitcoin block height outside the 32-bit protocol range", async () => {
    const client = globalThis.OpenTimestamps;
    const attestation = new client.Notary.BitcoinBlockHeaderAttestation(
      0x100000000,
    );
    await assert.rejects(
      () =>
        verifyOtsBitcoinHeader({
          attestation,
          msg: new Array(32).fill(0),
        }),
      /invalid block height/,
    );
  });

  it("rejects a bare header-and-hash prefix as an invalid OTS proof", () => {
    const header = new Uint8Array([
      0x00, 0x4f, 0x70, 0x65, 0x6e, 0x54, 0x69, 0x6d, 0x65, 0x73, 0x74,
      0x61, 0x6d, 0x70, 0x73, 0x00, 0x00, 0x50, 0x72, 0x6f, 0x6f, 0x66,
      0x00, 0xbf, 0x89, 0xe2, 0xe8, 0x84, 0xe8, 0x92, 0x94,
    ]);
    const bare = new Uint8Array(65);
    bare.set(header);
    bare[31] = 1;
    bare[32] = 0x08;
    assert.throws(() => otsParse(bare));
  });
});

describe("Timestamp — proof creation and upgrade", () => {
  it("creates a valid pending proof only after a calendar attestation is added", async () => {
    const client = globalThis.OpenTimestamps;
    const originalStamp = client.stamp;
    client.stamp = async (detached) => {
      detached.timestamp.attestations.push(
        new client.Notary.PendingAttestation(
          "https://a.pool.opentimestamps.org",
        ),
      );
    };
    try {
      const bytes = new TextEncoder().encode("timestamp fixture");
      const file = { arrayBuffer: async () => bytes.buffer };
      const created = await otsCreateForFile(file);
      assert.equal(created.hasBitcoinAttestation, false);
      assert.equal(created.pending, true);
      assert.ok(otsParse(created.otsBytes).attestations.length > 0);
    } finally {
      client.stamp = originalStamp;
    }
  });

  it("does not create a proof when no calendar returns an attestation", async () => {
    const client = globalThis.OpenTimestamps;
    const originalStamp = client.stamp;
    client.stamp = async () => {};
    try {
      const bytes = new TextEncoder().encode("offline fixture");
      const file = { arrayBuffer: async () => bytes.buffer };
      await assert.rejects(
        () => otsCreateForFile(file),
        /No supported pending-calendar or Bitcoin block-header attestation was returned/,
      );
    } finally {
      client.stamp = originalStamp;
    }
  });

  it("upgrades an embedded pending attestation using the protocol client", async () => {
    const client = globalThis.OpenTimestamps;
    const originalUpgrade = client.upgrade;
    let upgradeCalls = 0;
    client.upgrade = async (detached) => {
      upgradeCalls++;
      detached.timestamp.attestations.push(
        new client.Notary.BitcoinBlockHeaderAttestation(840001),
      );
      return true;
    };
    try {
      const bytes = new TextEncoder().encode("upgrade fixture");
      const result = await upgradeOts(makeProof(bytes, "pending"));
      assert.equal(upgradeCalls, 1);
      assert.equal(result.changed, true);
      assert.ok(
        result.attestations.some(
          (attestation) =>
            attestation instanceof
            client.Notary.BitcoinBlockHeaderAttestation,
        ),
      );
    } finally {
      client.upgrade = originalUpgrade;
    }
  });

  it("provides supported upgrade instructions without raw-hash posting", () => {
    const instructions = getOtsUpgradeCommand("song.mp3");
    const websiteLine = instructions
      .split("\n")
      .find((line) => line.includes("Go to "));
    const websiteMatch = websiteLine && websiteLine.match(/https:\/\/[^\s]+/);
    assert.ok(websiteMatch, "instructions must include a website URL");
    const websiteUrl = new URL(websiteMatch[0]);
    assert.equal(websiteUrl.protocol, "https:");
    assert.equal(websiteUrl.hostname, "opentimestamps.org");
    assert.equal(websiteUrl.username, "");
    assert.equal(websiteUrl.password, "");
    assert.equal(websiteUrl.port, "");
    assert.ok(instructions.includes('ots upgrade "song.mp3.ots"'));
    assert.ok(!instructions.includes("Invoke-WebRequest"));
    for (const hostileUrl of [
      "https://opentimestamps.org.attacker.example/",
      "https://attacker.example/opentimestamps.org",
      "https://evil-opentimestamps.org/",
    ]) {
      assert.notEqual(new URL(hostileUrl).hostname, "opentimestamps.org");
    }
  });
});

describe("Timestamp — attestation verification", () => {
  it("returns pending, not verified, for a matching pending proof", async () => {
    const client = globalThis.OpenTimestamps;
    const originalUpgrade = client.upgrade;
    let upgradeCalls = 0;
    client.upgrade = async () => {
      upgradeCalls++;
      return false;
    };
    try {
      const bytes = new TextEncoder().encode("pending verify fixture");
      const result = await otsVerifyForFile(bytes, makeProof(bytes, "pending"));
      assert.equal(result.status, "pending_calendar_attestation");
      assert.equal(upgradeCalls, 1);
    } finally {
      client.upgrade = originalUpgrade;
    }
  });

  it("returns verified only after a hash-checked Bitcoin block header", async () => {
    const client = globalThis.OpenTimestamps;
    const originalUpgrade = client.upgrade;
    let upgradeCalls = 0;
    client.upgrade = async () => {
      upgradeCalls++;
      return false;
    };
    try {
      const bytes = new TextEncoder().encode("bitcoin verify fixture");
      const digest = require("node:crypto")
        .createHash("sha256")
        .update(bytes)
        .digest();
      const header = makeBitcoinHeader(digest, 1710000000);
      const blockHash = bitcoinBlockHash(header);
      await withEsploraResponses(
        [blockHash, header.toString("hex")],
        async (requests) => {
          const result = await otsVerifyForFile(
            bytes,
            makeProof(bytes, "bitcoin"),
          );
          assert.equal(result.status, "verified_blockchain_attestation");
          assert.equal(result.bitcoin.height, 840000);
          assert.equal(result.bitcoin.timestamp, 1710000000);
          assert.equal(upgradeCalls, 0);
          assert.equal(
            requests[0].url,
            "https://blockstream.info/api/block-height/840000",
          );
          assert.equal(
            requests[1].url,
            "https://blockstream.info/api/block/" + blockHash + "/header",
          );
          assert.equal(requests[0].options.redirect, "error");
          assert.equal(requests[1].options.redirect, "error");
        },
      );
    } finally {
      client.upgrade = originalUpgrade;
    }
  });

  it(
    "verifies a Bitcoin attestation when a Pending attestation shares its message",
    async () => {
      const client = globalThis.OpenTimestamps;
      const originalUpgrade = client.upgrade;
      let upgradeCalls = 0;
      client.upgrade = async () => {
        upgradeCalls++;
        return false;
      };
      try {
        const bytes = new TextEncoder().encode("co-located browser attestations");
        const digest = require("node:crypto")
          .createHash("sha256")
          .update(bytes)
          .digest();
        const header = makeBitcoinHeader(digest, 1710000000);
        const blockHash = bitcoinBlockHash(header);
        await withEsploraResponses(
          [blockHash, header.toString("hex")],
          async (requests) => {
            const result = await otsVerifyForFile(
              bytes,
              makeProof(bytes, "both"),
            );
            assert.equal(result.status, "verified_blockchain_attestation");
            assert.equal(upgradeCalls, 0);
            assert.equal(requests.length, 2);
            assert.equal(
              requests[1].url,
              "https://blockstream.info/api/block/" + blockHash + "/header",
            );
          },
        );
      } finally {
        client.upgrade = originalUpgrade;
      }
    },
  );

  it("rejects a hash-valid block header with the wrong Merkle root", async () => {
    const client = globalThis.OpenTimestamps;
    const originalUpgrade = client.upgrade;
    client.upgrade = async () => false;
    try {
      const bytes = new TextEncoder().encode("wrong merkle root fixture");
      const digest = require("node:crypto")
        .createHash("sha256")
        .update(bytes)
        .digest();
      const unrelatedMerkleRoot = Buffer.alloc(32, 0xa5);
      const header = makeBitcoinHeader(unrelatedMerkleRoot, 1710000000);
      const blockHash = bitcoinBlockHash(header);
      await withEsploraResponses(
        [blockHash, header.toString("hex")],
        async () => {
          const result = await otsVerifyForFile(
            bytes,
            makeProof(bytes, "bitcoin"),
          );
          assert.equal(result.status, "verification_unavailable");
          assert.match(result.error, /Digest does not match merkleroot/);
        },
      );
    } finally {
      client.upgrade = originalUpgrade;
    }
  });

  it("rejects a Bitcoin header whose raw bytes do not match the indexed block hash", async () => {
    const client = globalThis.OpenTimestamps;
    const originalUpgrade = client.upgrade;
    client.upgrade = async () => false;
    try {
      const bytes = new TextEncoder().encode("tampered raw header fixture");
      const digest = require("node:crypto")
        .createHash("sha256")
        .update(bytes)
        .digest();
      const validHeader = makeBitcoinHeader(digest, 1710000000);
      const alteredHeader = Buffer.from(validHeader);
      alteredHeader[4] ^= 0x01;
      const blockHash = bitcoinBlockHash(validHeader);
      await withEsploraResponses(
        [blockHash, alteredHeader.toString("hex")],
        async () => {
          const result = await otsVerifyForFile(
            bytes,
            makeProof(bytes, "bitcoin"),
          );
          assert.equal(result.status, "verification_unavailable");
          assert.match(
            result.error,
            /Bitcoin block header hash does not match the indexed block hash/,
          );
        },
      );
    } finally {
      client.upgrade = originalUpgrade;
    }
  });

  it("reports a hash mismatch without making any Esplora request", async () => {
    let called = false;
    await withEsploraResponses([], async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async () => {
        called = true;
        throw new Error("unexpected network request");
      };
      try {
        const bytes = new TextEncoder().encode("actual file");
        const proof = makeProof(
          new TextEncoder().encode("different file"),
          "pending",
        );
        const result = await otsVerifyForFile(bytes, proof);
        assert.equal(result.status, "hash_mismatch");
        assert.equal(called, false);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
