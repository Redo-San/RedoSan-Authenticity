const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { runDid, deriveDidKey, encryptPrivateKey, decryptPrivateKey, loadIdentity } = require("../commands/did");

const PASSPHRASE = "correct horse battery staple";

function decodeBase58(value) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let number = 0n;
  for (const character of value) {
    const digit = alphabet.indexOf(character);
    assert.notEqual(digit, -1);
    number = number * 58n + BigInt(digit);
  }
  let hex = number === 0n ? "" : number.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  const body = hex ? Buffer.from(hex, "hex") : Buffer.alloc(0);
  const leading = value.match(/^1*/)?.[0].length || 0;
  return Buffer.concat([Buffer.alloc(leading), body]);
}

describe("DID CLI identity security", () => {
  it("creates standards-conformant Ed25519 did:key identifiers", () => {
    const pair = crypto.generateKeyPairSync("ed25519");
    const bytes = decodeBase58(deriveDidKey("ED25519", pair.publicKey).slice("did:key:z".length));
    assert.deepEqual([...bytes.subarray(0, 2)], [0xed, 0x01]);
    assert.equal(bytes.length, 34);
  });

  it("creates standards-conformant compressed P-256 did:key identifiers", () => {
    const pair = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
    const bytes = decodeBase58(deriveDidKey("P-256", pair.publicKey).slice("did:key:z".length));
    assert.deepEqual([...bytes.subarray(0, 2)], [0x80, 0x24]);
    assert.equal(bytes.length, 35);
    assert.ok(bytes[2] === 0x02 || bytes[2] === 0x03);
  });

  it("rejects unsupported algorithms rather than emitting invalid DIDs", () => {
    const pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    assert.throws(() => deriveDidKey("RSA-2048", pair.publicKey), /only Ed25519 and P-256/);
  });

  it("encrypts/decrypts PKCS#8 keys and authenticates ciphertext", () => {
    const pair = crypto.generateKeyPairSync("ed25519", {
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    const envelope = encryptPrivateKey(pair.privateKey, PASSPHRASE);
    assert.equal(envelope.cipher, "aes-256-gcm");
    assert.equal(envelope.kdf, "scrypt");
    assert.equal(decryptPrivateKey(envelope, PASSPHRASE), pair.privateKey);
    assert.throws(() => decryptPrivateKey(envelope, "wrong passphrase"), /Unable to decrypt/);
    assert.throws(() => decryptPrivateKey({ ...envelope, tag: Buffer.alloc(16).toString("base64") }, PASSPHRASE), /Unable to decrypt/);
  });


  it("authenticates DID metadata as well as the encrypted private key", () => {
    const pair = crypto.generateKeyPairSync("ed25519", {
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    const metadata = {
      format: "redosan-did-identity",
      version: 1,
      did: deriveDidKey("ED25519", pair.publicKey),
      algorithm: "Ed25519",
      publicKey: pair.publicKey,
    };
    const envelope = encryptPrivateKey(pair.privateKey, PASSPHRASE, metadata);
    assert.equal(decryptPrivateKey(envelope, PASSPHRASE, metadata), pair.privateKey);
    assert.throws(
      () => decryptPrivateKey(envelope, PASSPHRASE, { ...metadata, did: "did:key:zattacker" }),
      /Unable to decrypt/,
    );
  });

  it("rejects attacker-controlled KDF parameters", () => {
    const pair = crypto.generateKeyPairSync("ed25519", {
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
      publicKeyEncoding: { type: "spki", format: "pem" },
    });
    const envelope = encryptPrivateKey(pair.privateKey, PASSPHRASE);
    envelope.kdfParams.N = 2 ** 30;
    assert.throws(() => decryptPrivateKey(envelope, PASSPHRASE), /Unsupported or malformed/);
  });

  it("writes encrypted identity without plaintext key and signs a verifiable message", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "redosan-did-"));
    const previousCwd = process.cwd();
    const identityPath = path.join(directory, "did-identity.json");
    const inputPath = path.join(directory, "asset.bin");
    const signaturePath = path.join(directory, "asset.sig.json");
    try {
      process.chdir(directory);
      await runDid("generate", null, { algo: "Ed25519", output: identityPath, passphrase: PASSPHRASE });
      const identityText = fs.readFileSync(identityPath, "utf8");
      const identity = JSON.parse(identityText);
      assert.equal(identity.format, "redosan-did-identity");
      assert.equal(Object.hasOwn(identity, "privateKey"), false);
      assert.equal(identityText.includes("BEGIN PRIVATE KEY"), false);
      assert.equal(loadIdentity(identityPath).did, identity.did);
      if (process.platform !== "win32") assert.equal(fs.statSync(identityPath).mode & 0o777, 0o600);

      fs.writeFileSync(inputPath, Buffer.from("asset contents"));
      await runDid("sign", inputPath, { identity: identityPath, output: signaturePath, passphrase: PASSPHRASE });
      const signed = JSON.parse(fs.readFileSync(signaturePath, "utf8"));
      const valid = crypto.verify(null, fs.readFileSync(inputPath), identity.publicKey, Buffer.from(signed.signature, "base64"));
      assert.equal(valid, true);
      assert.equal(signed.did, identity.did);
    } finally {
      process.chdir(previousCwd);
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it("rejects legacy plaintext identity files", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "redosan-did-legacy-"));
    const filePath = path.join(directory, "legacy.json");
    try {
      fs.writeFileSync(filePath, JSON.stringify({ did: "did:key:zlegacy", algorithm: "Ed25519", publicKey: "public", privateKey: "plaintext" }));
      assert.throws(() => loadIdentity(filePath), /legacy DID file stores an unencrypted private key/);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it("refuses short passphrases", () => {
    assert.throws(() => encryptPrivateKey("key", "short"), /at least 12 characters/);
  });
});
