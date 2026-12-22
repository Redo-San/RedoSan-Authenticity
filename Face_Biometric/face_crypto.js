/* c8 ignore start */
(function () {
  if (
    typeof window !== "undefined" &&
    window.location &&
    window.location.protocol !== "file:" &&
    !/^https?:\/\/(.*\.)?(redo-san\.github\.io|localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(
      window.location.href,
    )
  )
    throw new Error(
      "RedoSan Authenticity: This script is protected by GPL license.",
    );
})();
/* c8 ignore stop */
// ── Face Crypto: WebCrypto AES-GCM + PBKDF2 + SHA-256 ──

/**
 * @typedef {Object} FaceCryptoEnvelope
 * @property {string} alg  - "AES-GCM"
 * @property {number} version - envelope version (1)
 * @property {{name:string, hash:string, iterations:number}} kdf - KDF parameters
 * @property {string} salt - base64
 * @property {string} iv - base64
 * @property {string} cipher - base64 ciphertext (GCM tag appended)
 */

var FaceCrypto = {
  KDF_ITERATIONS: 310000,
  MIN_KDF_ITERATIONS: 10000,
  MAX_KDF_ITERATIONS: 1000000,
  MAX_CIPHER_BYTES: 2 * 1024 * 1024,
  VERSION: 1,
};

/**
 * @param {Uint8Array} bytes
 * @returns {string}
 */
FaceCrypto.bytesToBase64 = function (bytes) {
  var out, i, chunk, binary;
  out = "";
  for (i = 0; i < bytes.length; i += 0x8000) {
    chunk = bytes.subarray(i, i + 0x8000);
    binary = String.fromCharCode.apply(null, chunk);
    if (typeof btoa === "function") {
      out += btoa(binary);
    } else {
      out += Buffer.from(binary, "binary").toString("base64");
    }
  }
  return out;
};

/**
 * @param {string} b64
 * @returns {Uint8Array}
 */
FaceCrypto.base64ToBytes = function (b64) {
  var binary, out, i;
  if (typeof atob === "function") {
    binary = atob(b64);
    out = new Uint8Array(binary.length);
    for (i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
};

/**
 * @param {Uint8Array} bytes
 * @returns {string}
 */
FaceCrypto.bytesToHex = function (bytes) {
  var out, i, h;
  out = "";
  for (i = 0; i < bytes.length; i++) {
    h = bytes[i].toString(16);
    if (h.length < 2) h = "0" + h;
    out += h;
  }
  return out;
};

/**
 * @param {number} [n]
 * @returns {Uint8Array}
 */
FaceCrypto.generateSalt = function (n) {
  var bytes;
  n = n || 16;
  bytes = new Uint8Array(n);
  if (
    typeof crypto === "undefined" ||
    typeof crypto.getRandomValues !== "function"
  ) {
    throw new Error(
      "Cryptographically secure randomness (crypto.getRandomValues) is required",
    );
  }
  crypto.getRandomValues(bytes);
  return bytes;
};

/**
 * Derive an AES-GCM 256 key from a passphrase via PBKDF2-SHA-256.
 * @param {string} passphrase
 * @param {Uint8Array} salt
 * @param {number} [iterations]
 * @returns {Promise<CryptoKey>}
 */
FaceCrypto.deriveKey = async function (passphrase, salt, iterations) {
  var material, key;
  if (!crypto || !crypto.subtle) {
    throw new Error("WebCrypto (crypto.subtle) is not available");
  }
  if (iterations === undefined) iterations = FaceCrypto.KDF_ITERATIONS;
  if (
    !Number.isSafeInteger(iterations) ||
    iterations < FaceCrypto.MIN_KDF_ITERATIONS ||
    iterations > FaceCrypto.MAX_KDF_ITERATIONS
  ) {
    throw new RangeError("PBKDF2 iteration count is outside supported limits");
  }
  if (
    !(salt instanceof Uint8Array) ||
    salt.length < 16 ||
    salt.length > 64
  ) {
    throw new RangeError("PBKDF2 salt length is outside supported limits");
  }
  material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(passphrase)),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: salt,
      iterations: iterations,
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return key;
};

/**
 * @param {CryptoKey} key
 * @param {Uint8Array} iv
 * @param {object} obj
 * @returns {Promise<{iv:string, cipher:string}>}
 */
FaceCrypto.encryptWithKey = async function (key, iv, obj) {
  var data, cipher, serialized;
  if (!(iv instanceof Uint8Array) || iv.length !== 12) {
    throw new RangeError("AES-GCM IV must contain exactly 12 bytes");
  }
  serialized = JSON.stringify(obj);
  data = new TextEncoder().encode(serialized);
  if (data.byteLength > FaceCrypto.MAX_CIPHER_BYTES - 16) {
    throw new RangeError("Encrypted payload exceeds the size limit");
  }
  cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, data);
  return {
    iv: FaceCrypto.bytesToBase64(iv),
    cipher: FaceCrypto.bytesToBase64(new Uint8Array(cipher)),
  };
};

/**
 * @param {CryptoKey} key
 * @param {{iv:string, cipher:string}} envelope
 * @returns {Promise<object>}
 */
FaceCrypto.decryptWithKey = async function (key, envelope) {
  var plain, text;
  plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: FaceCrypto.base64ToBytes(envelope.iv) },
    key,
    FaceCrypto.base64ToBytes(envelope.cipher),
  );
  text = new TextDecoder().decode(plain);
  return JSON.parse(text);
};

/**
 * Encrypt a JSON object into a portable envelope (fresh salt + IV).
 * @param {string} passphrase
 * @param {object} obj
 * @param {number} [iterations]
 * @returns {Promise<FaceCryptoEnvelope>}
 */
FaceCrypto.encryptJSON = async function (passphrase, obj, iterations) {
  var salt, iv, key, enc;
  if (iterations === undefined) iterations = FaceCrypto.KDF_ITERATIONS;
  salt = FaceCrypto.generateSalt(16);
  iv = FaceCrypto.generateSalt(12);
  key = await FaceCrypto.deriveKey(passphrase, salt, iterations);
  enc = await FaceCrypto.encryptWithKey(key, iv, obj);
  return {
    alg: "AES-GCM",
    version: FaceCrypto.VERSION,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: iterations },
    salt: FaceCrypto.bytesToBase64(salt),
    iv: enc.iv,
    cipher: enc.cipher,
  };
};

/**
 * Decrypt an envelope produced by encryptJSON.
 * @param {string} passphrase
 * @param {FaceCryptoEnvelope} envelope
 * @returns {Promise<object>}
 */
FaceCrypto.decryptJSON = async function (passphrase, envelope) {
  var key, salt, iv, cipher, iterations;
  var base64Pattern =
    /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  if (
    !envelope ||
    typeof envelope !== "object" ||
    envelope.alg !== "AES-GCM" ||
    envelope.version !== FaceCrypto.VERSION ||
    typeof envelope.salt !== "string" ||
    typeof envelope.iv !== "string" ||
    typeof envelope.cipher !== "string" ||
    !base64Pattern.test(envelope.salt) ||
    !base64Pattern.test(envelope.iv) ||
    !base64Pattern.test(envelope.cipher) ||
    envelope.cipher.length >
      Math.ceil((FaceCrypto.MAX_CIPHER_BYTES * 4) / 3) + 4
  ) {
    throw new TypeError("Invalid encrypted record");
  }
  if (
    envelope.kdf &&
    (envelope.kdf.name !== "PBKDF2" || envelope.kdf.hash !== "SHA-256")
  ) {
    throw new TypeError("Unsupported encrypted record KDF");
  }
  iterations =
    envelope.kdf && envelope.kdf.iterations !== undefined
      ? envelope.kdf.iterations
      : FaceCrypto.KDF_ITERATIONS;
  salt = FaceCrypto.base64ToBytes(envelope.salt);
  iv = FaceCrypto.base64ToBytes(envelope.iv);
  cipher = FaceCrypto.base64ToBytes(envelope.cipher);
  if (
    salt.length < 16 ||
    salt.length > 64 ||
    iv.length !== 12 ||
    cipher.length < 16 ||
    cipher.length > FaceCrypto.MAX_CIPHER_BYTES
  ) {
    throw new RangeError("Encrypted record fields are outside supported limits");
  }
  key = await FaceCrypto.deriveKey(passphrase, salt, iterations);
  return FaceCrypto.decryptWithKey(key, envelope);
};

/**
 * SHA-256 hex digest over raw bytes or a string.
 * @param {Uint8Array|Float32Array|ArrayBuffer|string|number[]} data
 * @returns {Promise<string>}
 */
FaceCrypto.sha256Hex = async function (data) {
  var bytes, digest;
  if (!crypto || !crypto.subtle) {
    throw new Error("WebCrypto (crypto.subtle) is not available");
  }
  if (typeof data === "string") {
    bytes = new TextEncoder().encode(data);
  } else if (data instanceof ArrayBuffer) {
    bytes = new Uint8Array(data);
  } else if (
    data &&
    typeof data.byteLength === "number" &&
    typeof data.buffer !== "undefined"
  ) {
    bytes = new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength);
  } else if (data && typeof data.length === "number") {
    bytes = new Uint8Array(data.length);
    for (var i = 0; i < data.length; i++) bytes[i] = data[i] & 0xff;
  } else {
    throw new TypeError("Unsupported data type for SHA-256");
  }
  digest = await crypto.subtle.digest("SHA-256", bytes);
  return FaceCrypto.bytesToHex(new Uint8Array(digest));
};

/* c8 ignore start */
if (typeof window !== "undefined") {
  window.FaceCrypto = FaceCrypto;
}
/* c8 ignore stop */
