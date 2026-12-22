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
// ── Face Registry: storage, CRUD, matching ──

/**
 * IndexedDB-backed store (default for browser)
 * @param dbName
 */
function IDBStore(dbName) {
  this._dbName = dbName || "FaceRegistry";
  this._db = null;
}

/**
 * @param {IDBRequest} request
 * @returns {Promise}
 */
function _idb(request) {
  return new Promise(function (resolve, reject) {
    request.onsuccess = function () {
      resolve(request.result);
    };
    request.onerror = function () {
      reject(request.error);
    };
  });
}

/**
 * Resolve only after an IndexedDB transaction commits; request success alone
 * does not mean the enclosing transaction has committed.
 * @param {IDBTransaction} tx
 * @returns {Promise<void>}
 */
function _idbTransaction(tx) {
  return new Promise(function (resolve, reject) {
    tx.oncomplete = function () {
      resolve();
    };
    tx.onerror = function () {
      reject(tx.error || new Error("IndexedDB transaction failed"));
    };
    tx.onabort = function () {
      reject(tx.error || new Error("IndexedDB transaction aborted"));
    };
  });
}

function _idbWrite(tx, request) {
  return new Promise(function (resolve, reject) {
    var result;
    request.onsuccess = function () {
      result = request.result;
    };
    request.onerror = function () {
      reject(request.error || new Error("IndexedDB write request failed"));
    };
    tx.oncomplete = function () {
      resolve(result);
    };
    tx.onerror = function () {
      reject(tx.error || new Error("IndexedDB write transaction failed"));
    };
    tx.onabort = function () {
      reject(tx.error || new Error("IndexedDB write transaction aborted"));
    };
  });
}

/**
 * @returns {Promise<void>}
 */
IDBStore.prototype.open = async function () {
  if (this._db) return;
  var req = indexedDB.open(this._dbName, 2);
  req.onupgradeneeded = function (e) {
    var db, store;
    db = e.target.result;
    if (!db.objectStoreNames.contains("faces")) {
      store = db.createObjectStore("faces", {
        keyPath: "id",
        autoIncrement: true,
      });
      store.createIndex("label", "label", { unique: false });
      store.createIndex("created", "created", { unique: false });
    }
    if (!db.objectStoreNames.contains("meta")) {
      db.createObjectStore("meta", { keyPath: "key" });
    }
  };
  this._db = await _idb(req);
};

/**
 * @param {object} entry
 * @returns {Promise<number>}
 */
IDBStore.prototype.add = async function (entry) {
  var tx = this._db.transaction("faces", "readwrite");
  return _idbWrite(tx, tx.objectStore("faces").add(entry));
};

/**
 * @param {number} id
 * @returns {Promise<object|null>}
 */
IDBStore.prototype.get = async function (id) {
  var tx = this._db.transaction("faces", "readonly");
  var result = await _idb(tx.objectStore("faces").get(id));
  return result || null;
};

/**
 * @returns {Promise<Array>}
 */
IDBStore.prototype.getAll = async function () {
  var tx = this._db.transaction("faces", "readonly");
  return _idb(tx.objectStore("faces").getAll());
};

/**
 * @param {string} indexName
 * @param {string} value
 * @returns {Promise<Array>}
 */
IDBStore.prototype.findByIndex = async function (indexName, value) {
  var tx = this._db.transaction("faces", "readonly");
  var index = tx.objectStore("faces").index(indexName);
  var results = [];
  var request = index.openCursor(IDBKeyRange.only(value));
  var cursor = await _idb(request);
  while (cursor) {
    results.push(cursor.value);
    cursor.continue();
    cursor = await _idb(request);
  }
  return results;
};

/**
 * @param {object} entry
 * @returns {Promise<void>}
 */
IDBStore.prototype.put = async function (entry) {
  var tx = this._db.transaction("faces", "readwrite");
  await _idbWrite(tx, tx.objectStore("faces").put(entry));
};

/**
 * @param {number} id
 * @returns {Promise<void>}
 */
IDBStore.prototype.remove = async function (id) {
  var tx = this._db.transaction("faces", "readwrite");
  await _idbWrite(tx, tx.objectStore("faces").delete(id));
};

/**
 * @returns {Promise<number>}
 */
IDBStore.prototype.count = async function () {
  var tx = this._db.transaction("faces", "readonly");
  return _idb(tx.objectStore("faces").count());
};

/**
 * @returns {Promise<void>}
 */
IDBStore.prototype.addMany = async function (entries) {
  var tx = this._db.transaction("faces", "readwrite");
  var store = tx.objectStore("faces");
  entries.forEach(function (entry) {
    store.add(entry);
  });
  await _idbTransaction(tx);
};

/**
 * Replace all face rows in one transaction.
 * @param {Array<object>} entries
 * @returns {Promise<void>}
 */
IDBStore.prototype.replaceAll = async function (entries) {
  var tx = this._db.transaction("faces", "readwrite");
  var store = tx.objectStore("faces");
  store.clear();
  entries.forEach(function (entry) {
    store.add(entry);
  });
  await _idbTransaction(tx);
};

/**
 * Replace face rows and persist the passkey record in one transaction.
 * @param {Array<object>} entries
 * @param {string} key
 * @param {*} value
 * @returns {Promise<void>}
 */
IDBStore.prototype.replaceAllAndMeta = async function (entries, key, value) {
  var tx = this._db.transaction(["faces", "meta"], "readwrite");
  var store = tx.objectStore("faces");
  store.clear();
  entries.forEach(function (entry) {
    store.add(entry);
  });
  tx.objectStore("meta").put({ key: key, value: value });
  await _idbTransaction(tx);
};

IDBStore.prototype.clear = async function () {
  var tx = this._db.transaction(["faces", "meta"], "readwrite");
  tx.objectStore("faces").clear();
  tx.objectStore("meta").clear();
  await _idbTransaction(tx);
};

/**
 * @param {string} key
 * @param {*} value
 * @returns {Promise<void>}
 */
IDBStore.prototype.putMeta = async function (key, value) {
  var tx = this._db.transaction("meta", "readwrite");
  await _idbWrite(
    tx,
    tx.objectStore("meta").put({ key: key, value: value }),
  );
};

/**
 * @param {string} key
 * @returns {Promise<*>}
 */
IDBStore.prototype.getMeta = async function (key) {
  var tx = this._db.transaction("meta", "readonly");
  var row = await _idb(tx.objectStore("meta").get(key));
  return row ? row.value : null;
};

IDBStore.prototype.getAllMeta = async function () {
  var tx = this._db.transaction("meta", "readonly");
  return _idb(tx.objectStore("meta").getAll());
};

/**
 * @param {string} key
 * @returns {Promise<void>}
 */
IDBStore.prototype.removeMeta = async function (key) {
  var tx = this._db.transaction("meta", "readwrite");
  await _idbWrite(tx, tx.objectStore("meta").delete(key));
};

// ─────────────────────────────────────

/**
 * Face registry with pluggable storage
 * @param {object} [options]
 * @param {object} [options.store] Custom store (defaults to IDBStore)
 * @param {string} [options.dbName] Database name (used with default IDBStore)
 */
function FaceRegistry(options) {
  options = options || {};
  this._store = options.store || new IDBStore(options.dbName);
  this._opened = false;
}

/**
 * Retention window for registry entries (biometric templates). Aligned with
 * the BIPA retention cap (740 ILCS 14/15: destroy within 3 years of the last
 * interaction) and GDPR Art 5(1)(e) storage limitation. Entries are purged
 * automatically when open() runs; the UI discloses this policy and allows
 * deletion at any time.
 */
FaceRegistry.RETENTION_MS = 3 * 365 * 24 * 60 * 60 * 1000;

/**
 * @returns {Promise<void>}
 */
FaceRegistry.prototype.open = async function () {
  if (this._opened) return;
  await this._store.open();
  this._opened = true;
  this._lastPurgedCount = await this._purgeExpired();
};

/**
 * Delete every entry whose last update (fallback: creation) is older than
 * FaceRegistry.RETENTION_MS. Idempotent; never throws.
 * @returns {Promise<number>} number of purged entries
 */
FaceRegistry.prototype._purgeExpired = async function () {
  var all, now, cutoff, i, e, t, removed;
  try {
    all = await this._store.getAll();
  } catch (e) {
    return 0;
  }
  now = Date.now();
  cutoff = now - FaceRegistry.RETENTION_MS;
  removed = 0;
  for (i = 0; i < all.length; i++) {
    e = all[i];
    if (!e || e.id === undefined) continue;
    t =
      e.updated instanceof Date
        ? e.updated.getTime()
        : e.created instanceof Date
          ? e.created.getTime()
          : now;
    /* c8 ignore next 1 -- both fallbacks yield a finite timestamp */
    if (isNaN(t)) t = now;
    if (t < cutoff) {
      try {
        await this._store.remove(e.id);
        removed++;
      } catch (err) {
        // keep going — one failing entry must not block the purge
      }
    }
  }
  return removed;
};

/**
 * Run the retention purge on demand (also runs automatically on open()).
 * @returns {Promise<number>} number of purged entries
 */
FaceRegistry.prototype.purgeExpired = async function () {
  if (!this._opened) {
    await this.open();
    return this._lastPurgedCount || 0;
  }
  return this._purgeExpired();
};

/**
 * @param {string} label
 * @param {Float32Array} descriptor
 * @param {object} [metadata]
 * @returns {Promise<number>}
 */
FaceRegistry.prototype.addFace = async function (label, descriptor, metadata) {
  var meta, sealed;
  await this.open();
  meta = metadata || {};
  sealed = await this._sealFace({
    label: String(label),
    descriptor: descriptor,
    metadata: meta,
    embeddingVersion: meta.embeddingVersion || "human-hse",
    did: "",
    created: new Date(),
    updated: new Date(),
  });
  return this._store.add(sealed);
};

/**
 * @param {number} id
 * @returns {Promise<object|null>}
 */
FaceRegistry.prototype.getFace = async function (id) {
  await this.open();
  return this._unsealEntry(await this._store.get(id));
};

/**
 * @param {string} label
 * @returns {Promise<Array>}
 */
FaceRegistry.prototype.findByLabel = async function (label) {
  await this.open();
  return this._store.findByIndex("label", String(label));
};

/**
 * @returns {Promise<Array>}
 */
FaceRegistry.prototype.getAllFaces = async function () {
  var all, i, out;
  await this.open();
  all = await this._store.getAll();
  out = [];
  for (i = 0; i < all.length; i++) {
    out.push(await this._unsealEntry(all[i]));
  }
  return out;
};

/**
 * @param {number} id
 * @param {object} data
 * @returns {Promise<boolean>}
 */
FaceRegistry.prototype.updateFace = async function (id, data) {
  await this.open();
  var existing = await this._store.get(id);
  if (!existing) return false;
  // Unseal first so descriptor/metadata edits persist through re-encryption.
  var base = await this._unsealEntry(existing);
  for (var key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key) && key !== "id") {
      base[key] = data[key];
    }
  }
  base.updated = new Date();
  await this._store.put(await this._sealFace(base));
  return true;
};

/**
 * @param {number} id
 * @returns {Promise<boolean>}
 */
FaceRegistry.prototype.deleteFace = async function (id) {
  await this.open();
  var existing = await this._store.get(id);
  if (!existing) return false;
  await this._store.remove(id);
  return true;
};

/**
 * @param {Float32Array} descriptor
 * @param {number} [threshold]
 * @param {string} [embeddingVersion] Only compare entries with this embedding version
 * @returns {Promise<{match: object|null, distance: number}>}
 */
FaceRegistry.prototype.findMatch = async function (
  descriptor,
  threshold,
  embeddingVersion,
) {
  if (
    typeof FaceEngine === "undefined" ||
    typeof FaceEngine.compareDescriptors !== "function"
  ) {
    throw new TypeError("FaceEngine must be loaded to use findMatch");
  }
  if (threshold === undefined) threshold = 0.6;
  var all = await this.getAllFaces();
  // getAllFaces() already unseals; locked entries carry no descriptor.
  all = all.filter(function (entry) {
    return entry && entry.descriptor;
  });
  return FaceEngine.matchInRegistry(
    descriptor,
    all,
    threshold,
    embeddingVersion,
  );
};

/**
 * @returns {Promise<number>}
 */
FaceRegistry.prototype.getSize = async function () {
  await this.open();
  return this._store.count();
};

/**
 * @returns {Promise<void>}
 */
FaceRegistry.prototype.clear = async function () {
  try {
    await this.open();
    await this._store.clear();
    if ((await this._store.count()) !== 0) {
      throw new Error("Face registry erase postcondition failed");
    }
    if (typeof this._store.getAllMeta === "function") {
      if ((await this._store.getAllMeta()).length !== 0) {
        throw new Error("Face registry metadata erase postcondition failed");
      }
    } else if (await this._store.getMeta("passkey")) {
      throw new Error("Face registry metadata erase postcondition failed");
    }
  } finally {
    this._vaultKey = null;
  }
};

// ── Automatic PRF-based encryption (AES-GCM, key derived from WebAuthn PRF) ──
// The vault key is a non-extractable AES-GCM CryptoKey derived from the
// passkey's PRF output (HKDF-SHA256). It is set for the session after the
// passkey step-up and used to transparently seal descriptors at rest — no
// passphrase required (automatic). This replaces the old manual lock/unlock
// flow. Falls back to plaintext storage when no vault key is available
// (documented degradation, e.g. WebAuthn/PRF unavailable). Aligns with
// ISO/IEC 24745:2022 (confidentiality) and NIST SP 800-63B (biometric
// template protection SHALL be implemented).

FaceRegistry.prototype.setVaultKey = function (key) {
  this._vaultKey = key || null;
};

FaceRegistry.prototype.getVaultKey = function () {
  return this._vaultKey || null;
};

FaceRegistry.prototype.hasVaultKey = function () {
  return !!this._vaultKey;
};

/**
 * Seal face fields into a stored entry. With a vault key, the sensitive
 * payload (descriptor + metadata) is AES-GCM encrypted; the label stays
 * plaintext so lists remain browsable. Without a vault key, returns the
 * fields unchanged (plaintext fallback).
 * @param {object} fields
 * @returns {Promise<object>}
 */
FaceRegistry.prototype._sealFace = async function (fields) {
  var payload, env;
  if (!this._vaultKey) return fields;
  if (
    typeof FaceWebauthn === "undefined" ||
    typeof FaceWebauthn.encryptJSON !== "function"
  ) {
    throw new TypeError("FaceWebauthn encryption is required when a vault key is set");
  }
  payload = {
    label: fields.label,
    descriptor: _descriptorToArray(fields.descriptor),
    metadata: fields.metadata || null,
    embeddingVersion: fields.embeddingVersion || null,
    did: fields.did || "",
  };
  env = await FaceWebauthn.encryptJSON(this._vaultKey, payload);
  var out = {
    label: fields.label,
    created: fields.created,
    updated: fields.updated,
    encrypted: {
      alg: "AES-GCM",
      version: 1,
      kdf: { name: "PRF" },
      iv: env.iv,
      cipher: env.ct,
    },
  };
  if (fields.id !== undefined) out.id = fields.id;
  return out;
};

/**
 * Unseal a stored entry for use. PRF-encrypted entries are decrypted when the
 * session vault key is present; otherwise the entry is returned locked
 * (label only, no descriptor). PBKDF2-locked entries (manual) are always
 * returned locked here (decryption requires the passphrase).
 * @param {object} entry
 * @returns {Promise<object>}
 */
FaceRegistry.prototype._unsealEntry = async function (entry) {
  var payload;
  if (!entry || !entry.encrypted) return entry;
  if (entry.encrypted.kdf && entry.encrypted.kdf.name === "PRF") {
    if (!this._vaultKey) {
      return {
        id: entry.id,
        label: entry.label,
        created: entry.created,
        updated: entry.updated,
        encrypted: entry.encrypted,
        locked: true,
      };
    }
    try {
      payload = await FaceWebauthn.decryptJSON(this._vaultKey, {
        iv: entry.encrypted.iv,
        ct: entry.encrypted.cipher,
      });
    } catch (e) {
      return {
        id: entry.id,
        label: entry.label,
        created: entry.created,
        updated: entry.updated,
        encrypted: entry.encrypted,
        locked: true,
      };
    }
    return {
      id: entry.id,
      label: payload.label !== undefined ? payload.label : entry.label,
      descriptor: new Float32Array(payload.descriptor || []),
      metadata: payload.metadata || null,
      embeddingVersion: payload.embeddingVersion || null,
      did: payload.did || "",
      created: entry.created,
      updated: entry.updated,
    };
  }
  // PBKDF2 (manual lock) — locked without the passphrase.
  return {
    id: entry.id,
    label: entry.label,
    created: entry.created,
    updated: entry.updated,
    encrypted: entry.encrypted,
    locked: true,
  };
};

/**
 * Encrypt every plaintext entry in place with the current vault key. Returns
 * the number of entries sealed. No-op (0) when no vault key is set.
 * @returns {Promise<number>}
 */
FaceRegistry.prototype.sealAllPlaintext = async function () {
  var all, staged, i, e, sealed, n;
  if (!this._vaultKey) return 0;
  await this.open();
  all = await this._store.getAll();
  staged = [];
  n = 0;
  for (i = 0; i < all.length; i++) {
    e = all[i];
    if (e.encrypted) {
      staged.push(e);
      continue;
    }
    if (e.descriptor === undefined && e.label === undefined) {
      staged.push(e);
      continue;
    }
    sealed = await this._sealFace({
      id: e.id,
      label: e.label,
      descriptor: e.descriptor,
      metadata: e.metadata,
      embeddingVersion: e.embeddingVersion,
      did: e.did,
      created: e.created,
      updated: e.updated,
    });
    staged.push(sealed);
    n++;
  }
  await this._store.replaceAll(staged);
  return n;
};

/**
 * Confirm that every row is encrypted and that PRF ciphertext is decryptable
 * with the current session key. PBKDF2 rows remain encrypted until unlocked.
 * @returns {Promise<boolean>}
 */
FaceRegistry.prototype.verifyVaultProtection = async function () {
  var all, i, entry, payload;
  await this.open();
  if (!this._vaultKey) return false;
  if (
    typeof FaceWebauthn === "undefined" ||
    typeof FaceWebauthn.decryptJSON !== "function"
  ) {
    return false;
  }
  all = await this._store.getAll();
  for (i = 0; i < all.length; i++) {
    entry = all[i];
    if (!entry.encrypted) return false;
    if (entry.encrypted.kdf && entry.encrypted.kdf.name === "PRF") {
      payload = await FaceWebauthn.decryptJSON(this._vaultKey, {
        iv: entry.encrypted.iv,
        ct: entry.encrypted.cipher,
      });
      if (!payload || typeof payload !== "object") return false;
    } else if (
      entry.encrypted.kdf &&
      entry.encrypted.kdf.name !== "PBKDF2"
    ) {
      return false;
    } else {
      _validateBackupEnvelope(entry.encrypted);
    }
  }
  return true;
};

/**
 * Atomically bind a new PRF vault key to all stored templates and its passkey
 * metadata. Existing PRF rows are authenticated with the proposed key before
 * any mutation; a different key therefore cannot orphan the current registry.
 * @param {CryptoKey} key
 * @param {object} passkey
 * @returns {Promise<number>} number of plaintext rows encrypted
 */
FaceRegistry.prototype.activateVaultKey = async function (key, passkey) {
  var all, staged, oldKey, i, entry, payload, sealed, count;
  if (!key || !passkey || typeof passkey !== "object") {
    throw new TypeError("A vault key and passkey record are required");
  }
  if (
    typeof FaceWebauthn === "undefined" ||
    typeof FaceWebauthn.encryptJSON !== "function" ||
    typeof FaceWebauthn.decryptJSON !== "function"
  ) {
    throw new TypeError("FaceWebauthn PRF encryption is unavailable");
  }
  await this.open();
  all = await this._store.getAll();
  oldKey = this._vaultKey;
  this._vaultKey = key;
  staged = [];
  count = 0;
  try {
    for (i = 0; i < all.length; i++) {
      entry = all[i];
      if (entry.encrypted) {
        if (entry.encrypted.kdf && entry.encrypted.kdf.name === "PRF") {
          // Preflight existing records before replacing the credential metadata.
          payload = await FaceWebauthn.decryptJSON(key, {
            iv: entry.encrypted.iv,
            ct: entry.encrypted.cipher,
          });
          if (!payload || typeof payload !== "object") {
            throw new Error("Existing PRF template could not be authenticated");
          }
          staged.push(entry);
        } else if (
          !entry.encrypted.kdf ||
          entry.encrypted.kdf.name === "PBKDF2"
        ) {
          _validateBackupEnvelope(entry.encrypted);
          staged.push(entry);
        } else {
          throw new Error("Unsupported encrypted record blocks passkey rotation");
        }
        continue;
      }
      sealed = await this._sealFace({
        id: entry.id,
        label: entry.label,
        descriptor: entry.descriptor,
        metadata: entry.metadata,
        embeddingVersion: entry.embeddingVersion,
        did: entry.did,
        created: entry.created,
        updated: entry.updated,
      });
      payload = await FaceWebauthn.decryptJSON(key, {
        iv: sealed.encrypted.iv,
        ct: sealed.encrypted.cipher,
      });
      if (!payload || typeof payload !== "object") {
        throw new Error("Newly encrypted template could not be authenticated");
      }
      staged.push(sealed);
      count++;
    }
    if (typeof this._store.replaceAllAndMeta !== "function") {
      throw new TypeError("Storage does not support atomic passkey activation");
    }
    await this._store.replaceAllAndMeta(staged, "passkey", passkey);
    this._vaultKey = key;
    return count;
  } catch (error) {
    this._vaultKey = oldKey || null;
    throw error;
  }
};

/**
 * Store a registry-level metadata value (e.g. the WebAuthn passkey reference).
 * @param {string} key
 * @param {*} value
 * @returns {Promise<void>}
 */
FaceRegistry.prototype.setMeta = async function (key, value) {
  await this.open();
  await this._store.putMeta(key, value);
};

/**
 * @param {string} key
 * @returns {Promise<*>}
 */
FaceRegistry.prototype.getMeta = async function (key) {
  await this.open();
  return this._store.getMeta(key);
};

/**
 * @param {string} key
 * @returns {Promise<void>}
 */
FaceRegistry.prototype.removeMeta = async function (key) {
  await this.open();
  await this._store.removeMeta(key);
};

// ── Privacy: encryption (AES-GCM + PBKDF2 via FaceCrypto) ──

/**
 * @param {object|Float32Array} d
 * @returns {Array}
 */
function _descriptorToArray(d) {
  if (!d) return [];
  if (d.__f32 && Array.isArray(d.data)) return d.data;
  if (Array.isArray(d)) return d;
  if (typeof d.length === "number") return Array.from(d);
  return [];
}

/**
 * Encrypt all plaintext entries in place (migration path: plaintext → cipher).
 * One session key is derived for the whole lock operation; every entry gets a
 * fresh IV. The label stays plaintext so the list stays browsable.
 * @param {string} passphrase
 * @returns {Promise<number>} number of entries encrypted
 */
FaceRegistry.prototype.lock = async function (passphrase) {
  var all, staged, i, e, envelope, locked, salt, key, iv, count;
  await this.open();
  if (
    typeof FaceCrypto === "undefined" ||
    typeof FaceCrypto.deriveKey !== "function"
  ) {
    throw new TypeError("FaceCrypto must be loaded to lock the registry");
  }
  all = await this._store.getAll();
  salt = FaceCrypto.generateSalt(16);
  key = await FaceCrypto.deriveKey(passphrase, salt);
  staged = [];
  count = 0;
  for (i = 0; i < all.length; i++) {
    e = all[i];
    if (e.encrypted) {
      staged.push(e);
      continue;
    }
    iv = FaceCrypto.generateSalt(12);
    envelope = await FaceCrypto.encryptWithKey(key, iv, {
      label: e.label,
      descriptor: _descriptorToArray(e.descriptor),
      metadata: e.metadata || null,
      embeddingVersion: e.embeddingVersion || null,
      did: e.did || "",
    });
    locked = {
      id: e.id,
      label: e.label,
      created: e.created,
      updated: new Date(),
      encrypted: {
        alg: "AES-GCM",
        version: 1,
        kdf: {
          name: "PBKDF2",
          hash: "SHA-256",
          iterations: FaceCrypto.KDF_ITERATIONS,
        },
        salt: FaceCrypto.bytesToBase64(salt),
        iv: envelope.iv,
        cipher: envelope.cipher,
      },
    };
    staged.push(locked);
    count++;
  }
  await this._store.replaceAll(staged);
  return count;
};

/**
 * Decrypt all encrypted entries in place. Wrong passphrase or tampered data
 * throws (AES-GCM authentication failure) — nothing is modified then.
 * @param {string} passphrase
 * @returns {Promise<number>} number of entries decrypted
 */
FaceRegistry.prototype.unlock = async function (passphrase) {
  var all, staged, i, e, plain, count;
  await this.open();
  if (
    typeof FaceCrypto === "undefined" ||
    typeof FaceCrypto.decryptJSON !== "function"
  ) {
    throw new TypeError("FaceCrypto must be loaded to unlock the registry");
  }
  all = await this._store.getAll();
  staged = [];
  count = 0;
  for (i = 0; i < all.length; i++) {
    e = all[i];
    if (!e.encrypted) {
      staged.push(e);
      continue;
    }
    if (e.encrypted.kdf && e.encrypted.kdf.name === "PRF") {
      staged.push(e);
      continue;
    }
    if (e.encrypted.kdf && e.encrypted.kdf.name !== "PBKDF2") {
      throw new Error("Unsupported encrypted record format");
    }
    plain = await FaceCrypto.decryptJSON(passphrase, e.encrypted);
    staged.push({
      id: e.id,
      label: plain.label !== undefined ? plain.label : e.label,
      descriptor: new Float32Array(plain.descriptor || []),
      metadata: plain.metadata || null,
      embeddingVersion: plain.embeddingVersion || null,
      did: plain.did || "",
      created: e.created,
      updated: new Date(),
    });
    count++;
  }
  await this._store.replaceAll(staged);
  return count;
};

/**
 * @returns {Promise<boolean>} true when any entry is encrypted
 */
FaceRegistry.prototype.isLocked = async function () {
  var all, self;
  await this.open();
  all = await this._store.getAll();
  self = this;
  return all.some(function (e) {
    // PRF-encrypted entries are considered unlocked when the session vault
    // key is available; only un-decryptable entries count as locked.
    return (
      !!e.encrypted &&
      !(e.encrypted.kdf && e.encrypted.kdf.name === "PRF" && self._vaultKey)
    );
  });
};

// ── Backup / restore ──

FaceRegistry.MAX_BACKUP_BYTES = 10 * 1024 * 1024;
FaceRegistry.MAX_BACKUP_ENTRIES = 5000;
FaceRegistry.MAX_DESCRIPTOR_DIMENSIONS = 4096;
FaceRegistry.MAX_METADATA_BYTES = 16 * 1024;
FaceRegistry.MAX_ENCRYPTED_BYTES = 2 * 1024 * 1024;

function _backupByteLength(value) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(value).byteLength;
  }
  return value.length * 2;
}

function _backupDate(value, fieldName) {
  var date;
  if (value === undefined || value === null || value === "") return new Date();
  date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new TypeError("Invalid backup " + fieldName + " timestamp");
  }
  return date;
}

function _backupPayload(payload, fallbackLabel) {
  var label, descriptor, metadata, embeddingVersion, did, i, value, json;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("Invalid backup face payload");
  }
  label = payload.label === undefined ? fallbackLabel : payload.label;
  if (typeof label !== "string" || label.length > 256) {
    throw new RangeError("Backup face label exceeds supported limits");
  }
  descriptor = payload.descriptor === undefined ? [] : payload.descriptor;
  if (
    !Array.isArray(descriptor) &&
    !(descriptor instanceof Float32Array)
  ) {
    throw new TypeError("Backup descriptor must be a numeric array");
  }
  if (descriptor.length > FaceRegistry.MAX_DESCRIPTOR_DIMENSIONS) {
    throw new RangeError("Backup descriptor exceeds the dimension limit");
  }
  for (i = 0; i < descriptor.length; i++) {
    value = descriptor[i];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      Math.abs(value) > 3.402823466e38
    ) {
      throw new TypeError("Backup descriptor contains a non-finite or out-of-range value");
    }
  }
  metadata = payload.metadata === undefined ? null : payload.metadata;
  if (metadata !== null) {
    json = JSON.stringify(metadata);
    if (
      json === undefined ||
      _backupByteLength(json) > FaceRegistry.MAX_METADATA_BYTES
    ) {
      throw new RangeError("Backup metadata exceeds the size limit");
    }
    metadata = JSON.parse(json);
  }
  embeddingVersion =
    payload.embeddingVersion === undefined || payload.embeddingVersion === null
      ? null
      : payload.embeddingVersion;
  if (
    embeddingVersion !== null &&
    (typeof embeddingVersion !== "string" || embeddingVersion.length > 128)
  ) {
    throw new RangeError("Backup embedding version is invalid");
  }
  did = payload.did === undefined || payload.did === null ? "" : payload.did;
  if (typeof did !== "string" || did.length > 2048) {
    throw new RangeError("Backup DID exceeds supported limits");
  }
  return {
    label: label,
    descriptor: Array.from(descriptor),
    metadata: metadata,
    embeddingVersion: embeddingVersion,
    did: did,
  };
}

function _backupBase64ToBytes(value) {
  var normalized;
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9+/_-]*={0,2}$/.test(value) ||
    value.length % 4 === 1 ||
    (value.indexOf("=") !== -1 && value.length % 4 !== 0)
  ) {
    throw new TypeError("Invalid base64 backup field");
  }
  normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  normalized += "=".repeat((4 - (normalized.length % 4)) % 4);
  return FaceCrypto.base64ToBytes(normalized);
}

function _validateBackupEnvelope(envelope) {
  var iv, cipher, salt, kdf;
  if (
    !envelope ||
    typeof envelope !== "object" ||
    envelope.alg !== "AES-GCM" ||
    envelope.version !== 1 ||
    typeof envelope.iv !== "string" ||
    typeof envelope.cipher !== "string" ||
    envelope.cipher.length >
      Math.ceil((FaceRegistry.MAX_ENCRYPTED_BYTES * 4) / 3) + 4
  ) {
    throw new TypeError("Invalid encrypted backup entry");
  }
  iv = _backupBase64ToBytes(envelope.iv);
  cipher = _backupBase64ToBytes(envelope.cipher);
  if (
    iv.length !== 12 ||
    cipher.length < 16 ||
    cipher.length > FaceRegistry.MAX_ENCRYPTED_BYTES
  ) {
    throw new RangeError("Encrypted backup fields exceed supported limits");
  }
  kdf = envelope.kdf;
  if (kdf && kdf.name === "PRF") return "PRF";
  if (kdf && (kdf.name !== "PBKDF2" || kdf.hash !== "SHA-256")) {
    throw new TypeError("Unsupported encrypted backup format");
  }
  if (
    kdf &&
    kdf.iterations !== undefined &&
    (!Number.isSafeInteger(kdf.iterations) ||
      kdf.iterations < FaceCrypto.MIN_KDF_ITERATIONS ||
      kdf.iterations > FaceCrypto.MAX_KDF_ITERATIONS)
  ) {
    throw new RangeError("Backup PBKDF2 iteration count is outside supported limits");
  }
  if (typeof envelope.salt !== "string") {
    throw new TypeError("Invalid encrypted backup salt");
  }
  salt = _backupBase64ToBytes(envelope.salt);
  if (salt.length < 16 || salt.length > 64) {
    throw new RangeError("Encrypted backup salt length is outside supported limits");
  }
  return "PBKDF2";
}

function _validateBackupDocument(backup) {
  var serialized;
  if (
    !backup ||
    backup.type !== "redoSan.faceRegistryBackup" ||
    backup.version !== 1 ||
    !Array.isArray(backup.entries)
  ) {
    throw new TypeError("Invalid backup file");
  }
  if (backup.entries.length > FaceRegistry.MAX_BACKUP_ENTRIES) {
    throw new RangeError("Backup exceeds the 5000-entry limit");
  }
  serialized = JSON.stringify(backup);
  if (
    typeof serialized !== "string" ||
    _backupByteLength(serialized) > FaceRegistry.MAX_BACKUP_BYTES
  ) {
    throw new RangeError("Backup exceeds the 10 MB maximum file size");
  }
}

/**
 * Export the registry as a portable JSON object. With a passphrase every
 * entry is encrypted individually; without one, entries are exported as-is
 * (only allowed when nothing is locked).
 * @param {string|null} [passphrase]
 * @returns {Promise<object>}
 */
FaceRegistry.prototype.exportBackup = async function (passphrase, options) {
  var all, i, e, out, salt, key, iv, envelope, payload, serialized;
  options = options || {};
  if (!passphrase && options.allowPlaintext !== true) {
    throw new Error("Plaintext backup export requires explicit confirmation");
  }
  await this.open();
  all = await this._store.getAll();
  out = {
    type: "redoSan.faceRegistryBackup",
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: [],
  };
  salt = passphrase ? FaceCrypto.generateSalt(16) : null;
  key = passphrase ? await FaceCrypto.deriveKey(passphrase, salt) : null;
  for (i = 0; i < all.length; i++) {
    e = all[i];
    if (key) {
      if (e.encrypted) {
        if (e.encrypted.kdf && e.encrypted.kdf.name === "PRF") {
          if (!this._vaultKey) {
            throw new Error(
              "Registry is locked — export requires the passkey session",
            );
          }
          payload = await FaceWebauthn.decryptJSON(this._vaultKey, {
            iv: e.encrypted.iv,
            ct: e.encrypted.cipher,
          });
        } else if (
          !e.encrypted.kdf ||
          e.encrypted.kdf.name === "PBKDF2"
        ) {
          payload = await FaceCrypto.decryptJSON(passphrase, e.encrypted);
        } else {
          throw new Error("Unsupported encryption on entry");
        }
      } else {
        payload = {
          label: e.label,
          descriptor: _descriptorToArray(e.descriptor),
          metadata: e.metadata || null,
          embeddingVersion: e.embeddingVersion || null,
          did: e.did || "",
        };
      }
      payload = _backupPayload(payload, e.label || "Imported");
      iv = FaceCrypto.generateSalt(12);
      envelope = await FaceCrypto.encryptWithKey(key, iv, payload);
      out.entries.push({
        id: e.id,
        created: e.created,
        updated: e.updated,
        encrypted: {
          alg: "AES-GCM",
          version: 1,
          kdf: {
            name: "PBKDF2",
            hash: "SHA-256",
            iterations: FaceCrypto.KDF_ITERATIONS,
          },
          salt: FaceCrypto.bytesToBase64(salt),
          iv: envelope.iv,
          cipher: envelope.cipher,
        },
      });
    } else if (e.encrypted) {
      if (e.encrypted.kdf && e.encrypted.kdf.name === "PRF") {
        if (this._vaultKey) {
          payload = await FaceWebauthn.decryptJSON(this._vaultKey, {
            iv: e.encrypted.iv,
            ct: e.encrypted.cipher,
          });
          payload = _backupPayload(payload, e.label || "Imported");
          out.entries.push({
            label: payload.label,
            descriptor: payload.descriptor,
            metadata: payload.metadata,
            embeddingVersion: payload.embeddingVersion,
            did: payload.did,
            created: e.created,
            updated: e.updated,
          });
        } else {
          out.entries.push({
            label: e.label,
            created: e.created,
            updated: e.updated,
            encrypted: e.encrypted,
          });
        }
      } else {
        throw new Error("Registry is locked — export requires a passphrase");
      }
    } else {
      payload = _backupPayload({
        label: e.label,
        descriptor: _descriptorToArray(e.descriptor),
        metadata: e.metadata || null,
        embeddingVersion: e.embeddingVersion || null,
        did: e.did || "",
      }, "Imported");
      out.entries.push({
        label: payload.label,
        descriptor: payload.descriptor,
        metadata: payload.metadata,
        embeddingVersion: payload.embeddingVersion,
        did: payload.did,
        created: e.created,
        updated: e.updated,
      });
    }
  }
  serialized = JSON.stringify(out);
  if (_backupByteLength(serialized) > FaceRegistry.MAX_BACKUP_BYTES) {
    throw new RangeError("Backup exceeds the 10 MB maximum file size");
  }
  return out;
};

/**
 * Import a backup only after every entry has been validated and decrypted.
 * The final merge or replacement is committed as one storage transaction.
 * PBKDF2 envelopes remain encrypted at rest until explicit unlock.
 * @param {object} backup
 * @param {string|null} [passphrase]
 * @param {string} [mode]
 * @returns {Promise<number>} number of entries imported
 */
FaceRegistry.prototype.importBackup = async function (
  backup,
  passphrase,
  mode,
) {
  var i, e, kind, plain, payload, staged, created, updated, count, sealed;
  await this.open();
  _validateBackupDocument(backup);
  if (mode === undefined || mode === null) mode = "merge";
  if (mode !== "replace" && mode !== "merge") {
    throw new TypeError("Unsupported backup import mode");
  }
  if (backup.entries.some(function (entry) {
    return !entry || typeof entry !== "object" || Array.isArray(entry);
  })) {
    throw new TypeError("Invalid backup entry");
  }
  staged = [];
  count = 0;
  for (i = 0; i < backup.entries.length; i++) {
    e = backup.entries[i];
    created = _backupDate(e.created, "created");
    updated = _backupDate(e.updated, "updated");
    if (e.encrypted) {
      if (typeof FaceCrypto === "undefined") {
        throw new TypeError("FaceCrypto must be loaded to import encrypted backups");
      }
      kind = _validateBackupEnvelope(e.encrypted);
      if (kind === "PRF") {
        if (this._vaultKey) {
          plain = await FaceWebauthn.decryptJSON(this._vaultKey, {
            iv: e.encrypted.iv,
            ct: e.encrypted.cipher,
          });
          payload = _backupPayload(plain, e.label || "Imported");
          sealed = await this._sealFace({
            label: payload.label,
            descriptor: new Float32Array(payload.descriptor),
            metadata: payload.metadata,
            embeddingVersion: payload.embeddingVersion,
            did: payload.did,
            created: created,
            updated: updated,
          });
          staged.push(sealed);
        } else {
          if (
            e.label !== undefined &&
            (typeof e.label !== "string" || e.label.length > 256)
          ) {
            throw new RangeError("Backup face label exceeds supported limits");
          }
          staged.push({
            label: e.label || "Imported",
            created: created,
            updated: updated,
            encrypted: e.encrypted,
          });
        }
      } else {
        if (!passphrase) {
          throw new Error("Backup is encrypted — import requires a passphrase");
        }
        plain = await FaceCrypto.decryptJSON(passphrase, e.encrypted);
        payload = _backupPayload(plain, e.label || "Imported");
        staged.push({
          label: payload.label,
          created: created,
          updated: updated,
          encrypted: e.encrypted,
        });
      }
    } else {
      payload = _backupPayload(e, "Imported");
      staged.push({
        label: payload.label,
        descriptor: new Float32Array(payload.descriptor),
        metadata: payload.metadata,
        embeddingVersion: payload.embeddingVersion,
        did: payload.did,
        created: created,
        updated: updated,
      });
    }
    count++;
  }
  if (mode === "replace") {
    await this._store.replaceAll(staged);
  } else {
    await this._store.addMany(staged);
  }
  return count;
};

/* c8 ignore start */
if (typeof window !== "undefined") {
  window.FaceRegistry = FaceRegistry;
  window.IDBStore = IDBStore;
}
/* c8 ignore stop */
