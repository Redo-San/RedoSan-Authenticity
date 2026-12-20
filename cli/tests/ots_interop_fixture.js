"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const OpenTimestamps = require("../../vendor/opentimestamps.min.js");

function writeFixture(directory) {
  fs.mkdirSync(directory, { recursive: true });
  const fileBytes = Buffer.from(
    "RedoSan OpenTimestamps Python interoperability fixture\n",
    "utf8",
  );
  const digest = crypto.createHash("sha256").update(fileBytes).digest();
  const detached = OpenTimestamps.DetachedTimestampFile.fromBytes(
    new OpenTimestamps.Ops.OpSHA256(),
    fileBytes,
  );
  detached.timestamp.attestations.push(
    new OpenTimestamps.Notary.PendingAttestation(
      "https://a.pool.opentimestamps.org",
    ),
    new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840000),
  );

  const header = Buffer.alloc(80);
  header.writeInt32LE(4, 0);
  digest.copy(header, 36);
  header.writeUInt32LE(1700000000, 68);
  header.writeUInt32LE(0x1d00ffff, 72);
  header.writeUInt32LE(0x10203040, 76);

  fs.writeFileSync(path.join(directory, "fixture.bin"), fileBytes);
  fs.writeFileSync(
    path.join(directory, "fixture.bin.ots"),
    Buffer.from(detached.serializeToBytes()),
  );
  fs.writeFileSync(path.join(directory, "synthetic-header.bin"), header);

  const duplicate = OpenTimestamps.DetachedTimestampFile.fromBytes(
    new OpenTimestamps.Ops.OpSHA256(),
    fileBytes,
  );
  const firstOperation = new OpenTimestamps.Ops.OpAppend([0x01]);
  const secondOperation = new OpenTimestamps.Ops.OpAppend([0x01]);
  const firstChild = new OpenTimestamps.Timestamp(
    firstOperation.call(duplicate.timestamp.msg),
  );
  const secondChild = new OpenTimestamps.Timestamp(
    secondOperation.call(duplicate.timestamp.msg),
  );
  firstChild.attestations.push(
    new OpenTimestamps.Notary.PendingAttestation(
      "https://a.pool.opentimestamps.org",
    ),
  );
  secondChild.attestations.push(
    new OpenTimestamps.Notary.BitcoinBlockHeaderAttestation(840000),
  );
  duplicate.timestamp.ops.set(firstOperation, firstChild);
  duplicate.timestamp.ops.set(secondOperation, secondChild);
  fs.writeFileSync(
    path.join(directory, "duplicate-operations.ots"),
    Buffer.from(duplicate.serializeToBytes()),
  );
}

const outputDirectory = path.resolve(process.argv[2] || "");
if (!process.argv[2]) {
  throw new Error("Output directory argument is required");
}
writeFixture(outputDirectory);
process.stdout.write("OpenTimestamps interoperability fixtures created.\n");
