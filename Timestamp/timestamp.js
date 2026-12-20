/* c8 ignore start */
(function () {
  if (
    globalThis.window !== undefined &&
    globalThis.location &&
    globalThis.location.protocol !== "file:" &&
    !/^https?:\/\/(.*\.)?(redo-san\.github\.io|localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(
      globalThis.location.href,
    )
  )
    throw new Error(
      "RedoSan Authenticity: This script is protected by GPL license.",
    );
})();
/* c8 ignore stop */
// ── OpenTimestamps (.ots) client (100% browser, no server required) ──

// The timestamp section loads the bundled OpenTimestamps client before this
// module. Never treat a matching file hash as proof of a timestamp.
/**
 * Return the bundled OpenTimestamps client after enforcing secure randomness.
 * @returns {object} Configured protocol client.
 * @throws {Error} If the client or Web Crypto secure-random API is unavailable.
 */
function getOtsClient() {
  var client = globalThis.OpenTimestamps || null;
  if (
    client &&
    client.DetachedTimestampFile &&
    client.Ops &&
    client.Notary
  ) {
    if (client.Utils) {
      client.Utils.randBytes = function (length) {
        if (
          typeof crypto === "undefined" ||
          typeof crypto.getRandomValues !== "function"
        ) {
          throw new Error(
            "Cryptographically secure randomness (crypto.getRandomValues) is required",
          );
        }
        var bytes = new Uint8Array(length);
        crypto.getRandomValues(bytes);
        return Array.from(bytes);
      };
      client.Utils.randString = function (length) {
        var bytes = client.Utils.randBytes(Math.ceil(length / 2));
        return bytes
          .map(function (byte) {
            return byte.toString(16).padStart(2, "0");
          })
          .join("")
          .slice(0, length);
      };
      if (client.Calendar && client.Calendar.RemoteCalendar) {
        client.Calendar.RemoteCalendar.prototype.timeout = 15_000;
      }
  var streamDeserialization = client.Context && client.Context.StreamDeserialization;
  if (!streamDeserialization || !streamDeserialization.prototype) {
    throw new Error("OpenTimestamps bounded deserialization API is unavailable");
  }
  var contextPrototype = streamDeserialization.prototype;
  if (!contextPrototype.__redoSanStrictVaruint) {
    contextPrototype.readVaruint = function () {
      var value = 0n;
      for (var index = 0; index < 9; index++) {
        var byte = this.read(1)[0];
        value |= BigInt(byte & 0x7f) << BigInt(index * 7);
        if ((byte & 0x80) === 0) {
          if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
            throw new client.Context.DeserializationError(
              "OpenTimestamps varuint exceeds JavaScript safe integer range",
            );
          }
          return Number(value);
        }
      }
      throw new client.Context.DeserializationError(
        "OpenTimestamps varuint exceeds the 63-bit encoding limit",
      );
    };
    contextPrototype.__redoSanStrictVaruint = true;
  }
  if (!client.Timestamp || typeof client.Timestamp.deserialize !== "function") {
    throw new Error("OpenTimestamps timestamp parser API is unavailable");
  }
  if (!client.Timestamp.__redoSanDepthLimit) {
    var originalTimestampDeserialize = client.Timestamp.deserialize;
    var timestampDeserializeDepth = 0;
    client.Timestamp.deserialize = function (ctx, initialMsg) {
      timestampDeserializeDepth++;
      if (timestampDeserializeDepth > 256) {
        timestampDeserializeDepth--;
        throw new client.Context.RecursionLimitError(
          "OpenTimestamps timestamp tree exceeds the 256-node recursion limit",
        );
      }
      try {
        return originalTimestampDeserialize.call(this, ctx, initialMsg);
      } finally {
        timestampDeserializeDepth--;
      }
    };
    client.Timestamp.__redoSanDepthLimit = true;
  }
      return client;
    }
    throw new Error("OpenTimestamps secure utility API is unavailable");
  }
  throw new Error("OpenTimestamps protocol client is not loaded");
}

/**
 * Recursively collect attestation objects from every timestamp-tree node.
 * @param {object} timestamp - Timestamp node to inspect.
 * @param {Array<object>} attestations - Destination array for attestation objects.
 * @returns {void}
 */
function collectOtsAttestations(timestamp, attestations) {
  timestamp.attestations.forEach(function (attestation) {
    attestations.push(attestation);
  });
  timestamp.ops.forEach(function (childTimestamp) {
    collectOtsAttestations(childTimestamp, attestations);
  });
}

/**
 * Return every attestation attached to the detached timestamp tree.
 * @param {object} detached - Parsed detached timestamp file.
 * @returns {Array<object>} All serialized attestations.
 */
function otsAttestations(detached) {
  var attestations = [];
  collectOtsAttestations(detached.timestamp, attestations);
  return attestations;
}

/**
 * Classify proof state without treating hash equality as timestamp evidence.
 * @param {Array<object>} attestations - Attestations from the complete tree.
 * @param {object} client - Bundled OpenTimestamps client.
 * @returns {string} Machine-readable attestation state.
 */
function otsAttestationState(attestations, client) {
  var notary = client.Notary;
  var hasBitcoin = attestations.some(function (item) {
    return item instanceof notary.BitcoinBlockHeaderAttestation;
  });
  var hasPending = attestations.some(function (item) {
    return item instanceof notary.PendingAttestation;
  });
  var hasUnknown = attestations.some(function (item) {
    return item instanceof notary.UnknownAttestation;
  });
  var hasLitecoin = attestations.some(function (item) {
    return item instanceof notary.LitecoinBlockHeaderAttestation;
  });
  if (hasUnknown || hasLitecoin) {
    return "unsupported_attestation";
  }
  if (hasBitcoin) return "bitcoin_block_header_attestation";
  if (hasPending) return "pending_calendar_attestation";
  return "hash_matches_only";
}

/**
 * Reject semantically duplicate operations in each timestamp-tree fork.
 * @param {object} timestamp - Timestamp node to inspect.
 * @returns {void}
 */
function assertStrictOtsTimestampTree(timestamp) {
  var seenOperations = new Set();
  timestamp.ops.forEach(function (childTimestamp, operation) {
    var operationKey = operation.toString();
    if (seenOperations.has(operationKey)) {
      throw new Error("Invalid OpenTimestamps proof: repeated operation in timestamp fork");
    }
    seenOperations.add(operationKey);
    assertStrictOtsTimestampTree(childTimestamp);
  });
}

/**
 * Deserialize and validate the complete OTS serialization and timestamp tree.
 * @param {Uint8Array|ArrayBuffer|number[]} bytes - Serialized OpenTimestamps proof.
 * @returns {{hash: Uint8Array, tag: number, detached: object, attestations: Array<object>}} Parsed proof and commitment digest.
 */
/**
 * Deserialize and validate the complete OTS serialization and timestamp tree.
 * @param {Uint8Array|ArrayBuffer|number[]} bytes - Serialized OpenTimestamps proof.
 * @returns {{hash: Uint8Array, tag: number, detached: object, attestations: Array<object>}} Parsed proof and commitment digest.
 */
function otsParse(bytes) {
  var client = getOtsClient();
  var data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  var detached = client.DetachedTimestampFile.deserialize(data);
  assertStrictOtsTimestampTree(detached.timestamp);
  if (detached.fileHashOp._HASHLIB_NAME() !== "sha256") {
    throw new Error("Unsupported OTS file hash: only SHA-256 is supported");
  }
  return {
    hash: new Uint8Array(detached.fileDigest()),
    tag: 0x08,
    detached: detached,
    attestations: otsAttestations(detached),
  };
}

/**
 * Upgrade a proof through the calendar URI(s) embedded in its attestations.
 * @param {Uint8Array|ArrayBuffer|number[]} bytes - Existing serialized proof.
 * @returns {Promise<{otsBytes: Uint8Array, changed: boolean, attestations: Array<object>, status: string}>} Serialized upgraded proof and resulting attestation state. Serialized upgraded proof and resulting attestation state.
 */
async function upgradeOts(bytes) {
  var client = getOtsClient();
  var parsed = otsParse(bytes);
  var changed = await client.upgrade(parsed.detached);
  var otsBytes = new Uint8Array(parsed.detached.serializeToBytes());
  var attestations = otsAttestations(parsed.detached);
  return {
    otsBytes: otsBytes,
    changed: !!changed,
    attestations: attestations,
    status: otsAttestationState(attestations, client),
  };
}

/**
 * Preserve the message associated with each attestation. The upstream
 * allAttestations() Map is keyed by message and can overwrite co-located
 * Pending and Bitcoin attestations.
 * @param {object} timestamp - Timestamp node to inspect.
 * @param {Array<{attestation: object, msg: Array<number>}>} entries - Destination entries.
 * @returns {void}
 */
function collectOtsAttestationEntries(timestamp, entries) {
  timestamp.attestations.forEach(function (attestation) {
    entries.push({ attestation: attestation, msg: timestamp.msg });
  });
  timestamp.ops.forEach(function (childTimestamp) {
    collectOtsAttestationEntries(childTimestamp, entries);
  });
}

/**
 * Return every attestation paired with the exact message committed by its node.
 * @param {object} detached - Parsed detached timestamp file.
 * @returns {Array<{attestation: object, msg: Array<number>}>} Attestation/message pairs.
 */
function otsAttestationEntries(detached) {
  var entries = [];
  collectOtsAttestationEntries(detached.timestamp, entries);
  return entries;
}

/**
 * Fetch a bounded HTTPS text response from the fixed Blockstream Esplora API.
 * @param {string} url - Fixed Esplora endpoint URL.
 * @param {number} maxBytes - Maximum response body size.
 * @returns {Promise<Uint8Array>} Response bytes.
 */
async function fetchOtsEsploraBytes(url, maxBytes) {
  var controller = new AbortController();
  var timeoutId = setTimeout(function () {
    controller.abort();
  }, 15_000);
  try {
    var response = await fetch(url, {
      method: "GET",
      headers: { Accept: "text/plain" },
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error("Esplora HTTP " + response.status);
    }
    if (!response.body || typeof response.body.getReader !== "function") {
      throw new Error(
        "Streaming response support is required for bounded Esplora reads",
      );
    }
    var contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new Error("Esplora response exceeded its size limit");
    }
    var reader = response.body.getReader();
    var chunks = [];
    var size = 0;
    while (true) {
      var result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error("Esplora response exceeded its size limit");
      }
      chunks.push(result.value);
    }
    var bytes = new Uint8Array(size);
    var offset = 0;
    chunks.forEach(function (chunk) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    });
    return bytes;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Verify one Bitcoin attestation against a hash-checked 80-byte block header.
 * @param {object} entry - Attestation and the exact message at its tree node.
 * @returns {Promise<{attestedTime: number, chain: string, height: number}>} Verified block evidence.
 */
async function verifyOtsBitcoinHeader(entry) {
  if (
    !Number.isSafeInteger(entry.attestation.height) ||
    entry.attestation.height < 0 ||
    entry.attestation.height > 0xff_ff_ff_ff
  ) {
    throw new Error("Bitcoin attestation has an invalid block height");
  }
  var baseUrl = "https://blockstream.info/api";
  var hashBytes = await fetchOtsEsploraBytes(
    baseUrl + "/block-height/" + entry.attestation.height,
    128,
  );
  var blockHash = new TextDecoder().decode(hashBytes).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(blockHash)) {
    throw new Error("Esplora returned an invalid block hash");
  }
  var headerResponse = await fetchOtsEsploraBytes(
    baseUrl + "/block/" + blockHash + "/header",
    256,
  );
  var headerHex = new TextDecoder().decode(headerResponse).trim();
  if (!/^[0-9a-f]{160}$/i.test(headerHex)) {
    throw new Error("Esplora returned an invalid 80-byte Bitcoin header");
  }
  var header = Uint8Array.from(headerHex.match(/.{2}/g), function (byte) {
    return Number.parseInt(byte, 16);
  });
  var firstHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", header),
  );
  var secondHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", firstHash),
  );
  var computedBlockHash = Array.from(secondHash)
    .toReversed()
    .map(function (byte) {
      return byte.toString(16).padStart(2, "0");
    })
    .join("");
  if (computedBlockHash !== blockHash) {
    throw new Error(
      "Bitcoin block header hash does not match the indexed block hash",
    );
  }
  // Preserve the raw header's internal byte order. The reference Python
  // verifier compares the OTS message directly with hashMerkleRoot bytes.
  var merkleRoot = Array.from(header.slice(36, 68))
    .map(function (byte) {
      return byte.toString(16).padStart(2, "0");
    })
    .join("");
  var blockTime = new DataView(
    header.buffer,
    header.byteOffset,
    header.byteLength,
  ).getUint32(68, true);
  if (blockTime <= 0) {
    throw new Error("Bitcoin block header contains an invalid timestamp");
  }
  var attestedTime = entry.attestation.verifyAgainstBlockheader(
    entry.msg,
    { merkleroot: merkleRoot, time: blockTime },
  );
  return {
    attestedTime: attestedTime,
    chain: "bitcoin",
    height: entry.attestation.height,
  };
}

/**
 * Verify each Bitcoin attestation against its own timestamp-tree message.
 * @param {object} detached - Parsed detached timestamp file.
 * @param {object} client - Bundled OpenTimestamps client.
 * @returns {Promise<{bitcoin?: {timestamp: number, attestedTime: number, height: number}}>} Verified Bitcoin block evidence, or an empty result.
 */
async function verifyOtsAttestationEntries(detached, client) {
  var notary = client.Notary;
  var entries = otsAttestationEntries(detached).filter(function (entry) {
    return entry.attestation instanceof notary.BitcoinBlockHeaderAttestation;
  });
  var outcomes = await Promise.all(
    entries.map(async function (entry) {
      try {
        return {
          result: await verifyOtsBitcoinHeader(entry),
        };
      } catch (error) {
        return { error: error };
      }
    }),
  );
  var verified = outcomes
    .filter(function (outcome) {
      var result = outcome.result;
      return (
        result &&
        result.chain === "bitcoin" &&
        Number.isSafeInteger(result.attestedTime) &&
        result.attestedTime > 0 &&
        Number.isSafeInteger(result.height) &&
        result.height >= 0
      );
    })
    .map(function (outcome) {
      return outcome.result;
    });
  if (verified.length === 0) {
    var failed = outcomes.find(function (outcome) {
      return outcome.error;
    });
    if (failed) throw failed.error;
    return {};
  }
  var best = verified.reduce(function (current, candidate) {
    return candidate.attestedTime < current.attestedTime ? candidate : current;
  });
  return {
    bitcoin: {
      timestamp: best.attestedTime,
      attestedTime: best.attestedTime,
      height: best.height,
    },
  };
}

/**
 * Verify both the file commitment and the OpenTimestamps attestations.
 * A hash match without a verified Bitcoin block-header attestation is not a
 * successful timestamp verification.
 * @param {ArrayBuffer|Uint8Array} fileBytes - Exact bytes of the original asset.
 * @param {Uint8Array|ArrayBuffer} otsBytes - Serialized detached timestamp proof.
 * @returns {Promise<object>} Explicit hash/proof/attestation verification state.
 */
async function otsVerifyForFile(fileBytes, otsBytes) {
  var client = getOtsClient();
  var fileData =
    fileBytes instanceof Uint8Array ? fileBytes : new Uint8Array(fileBytes);
  var fileHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", fileData),
  );
  var fileHex = Array.from(fileHash)
    .map(function (b) {
      return b.toString(16).padStart(2, "0");
    })
    .join("");
  var parsed;
  try {
    parsed = otsParse(otsBytes);
  } catch (error) {
    return { status: "invalid_proof", fileHash: fileHex, error: error.message };
  }
  var proofHex = Array.from(parsed.hash)
    .map(function (b) {
      return b.toString(16).padStart(2, "0");
    })
    .join("");
  // Compare canonical digest encodings; avoid dynamic property access on typed arrays.
  var matches = fileHex === proofHex;
  if (!matches) {
    return {
      status: "hash_mismatch",
      fileHash: fileHex,
      proofHash: proofHex,
    };
  }

  var initialState = otsAttestationState(parsed.attestations, client);
  if (initialState === "unsupported_attestation") {
    return {
      status: "unsupported_attestation",
      fileHash: fileHex,
      proofHash: proofHex,
    };
  }
  if (initialState === "hash_matches_only") {
    return {
      status: "hash_matches_only",
      fileHash: fileHex,
      proofHash: proofHex,
    };
  }

  var finalState = initialState;
  var verification = {};
  try {
    // Upgrade only Pending-only proofs. A Bitcoin attestation already present
    // in the tree is checked directly and must not be hidden by a Map keyed
    // only by message bytes in the legacy upstream verifier.
    if (initialState === "pending_calendar_attestation") {
      var upgraded = await upgradeOts(otsBytes);
      parsed = otsParse(upgraded.otsBytes);
      finalState = otsAttestationState(parsed.attestations, client);
    }
    if (finalState === "bitcoin_block_header_attestation") {
      verification = await verifyOtsAttestationEntries(parsed.detached, client);
    }
  } catch (error) {
    return {
      status: "verification_unavailable",
      fileHash: fileHex,
      proofHash: proofHex,
      error: error.message,
    };
  }
  if (finalState === "unsupported_attestation") {
    return {
      status: "unsupported_attestation",
      fileHash: fileHex,
      proofHash: proofHex,
    };
  }
  if (
    finalState === "bitcoin_block_header_attestation" &&
    verification &&
    verification.bitcoin
  ) {
    return {
      status: "verified_blockchain_attestation",
      fileHash: fileHex,
      proofHash: proofHex,
      bitcoin: verification.bitcoin,
    };
  }
  if (finalState === "pending_calendar_attestation") {
    return {
      status: "pending_calendar_attestation",
      fileHash: fileHex,
      proofHash: proofHex,
    };
  }
  return {
    status:
      finalState === "bitcoin_block_header_attestation"
        ? "attestation_not_verified"
        : "hash_matches_only",
    fileHash: fileHex,
    proofHash: proofHex,
  };
}

/**
 * @param {string} fileName - Original asset filename used to name the .ots file.
 * @returns {string} Safe manual upgrade instructions using the official website and CLI.
 */
function getOtsUpgradeCommand(fileName) {
  var safeName = String(fileName).replaceAll('"', '`"');
  return [
    "# " + __("ts.option1_title", "Option 1 — OpenTimestamps website:"),
    "#   " + __("ts.option1_step1", "1. Go to https://opentimestamps.org"),
    "#   " +
      __(
        "ts.option1_step2",
        '2. Drag & drop "{name}.ots" onto the page',
      ).replace("{name}", fileName),
    "#   " +
      __(
        "ts.option1_step3",
        '3. Click "Stamp" to request a blockchain attestation',
      ),
    "",
    "# " + __("ts.option2_title", "Option 2 — Official CLI:"),
    '#   ots upgrade "' + safeName + '.ots"',
  ].join("\n");
}

/**
 * Creates a standard OpenTimestamps proof using the bundled protocol client.
 * @param {{arrayBuffer: function(): Promise<ArrayBuffer>, name?: string}} file - Browser file-like input.
 * @returns {Promise<{otsBytes: Uint8Array, hex: string, hasBitcoinAttestation: boolean, pending: boolean, status: string}>} Created proof and its attestation state.
 */
async function otsCreateForFile(file) {
  var client = getOtsClient();
  var buf = await file.arrayBuffer();
  var fileBytes = new Uint8Array(buf);
  var hashBytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", fileBytes),
  );
  var hex = Array.from(hashBytes)
    .map(function (b) {
      return b.toString(16).padStart(2, "0");
    })
    .join("");
  var detached = client.DetachedTimestampFile.fromBytes(
    new client.Ops.OpSHA256(),
    fileBytes,
  );

  await client.stamp(detached, {
    calendars: client.Calendar.DEFAULT_AGGREGATORS,
    m: 1,
  });

  var attestations = otsAttestations(detached);
  var status = otsAttestationState(attestations, client);
  if (
    status === "unsupported_attestation" ||
    status === "hash_matches_only"
  ) {
    throw new Error(
      "No supported pending-calendar or Bitcoin block-header attestation was returned. No .ots proof was created.",
    );
  }

  var otsBytes = new Uint8Array(detached.serializeToBytes());
  otsParse(otsBytes);
  return {
    otsBytes: otsBytes,
    hex: hex,
    hasBitcoinAttestation: status === "bitcoin_block_header_attestation",
    pending: status === "pending_calendar_attestation",
    status:
      status === "bitcoin_block_header_attestation"
        ? "proof_created_with_block_attestation"
        : "pending_calendar_attestation",
  };
}

/* c8 ignore start */
/**
 * Handle browser proof creation and present Pending versus Bitcoin-attested status.
 * @returns {Promise<void>} Resolves after proof creation status and download controls are updated.
 */
async function handleOtsCreate() {
  var btn = document.querySelector("#ts-create-btn");
  var fileInput = document.querySelector("#ts-create-file");
  var output = document.querySelector("#ts-output");
  var resultDiv = document.querySelector("#ts-result");
  var dlContainer = document.querySelector("#ts-download");

  var file = fileInput.files[0];
  if (!file) {
    setText("ts-output", __("shared.select_file", "Please select a file"));
    resultDiv.style.display = "block";
    return;
  }

  // Validate file before processing
  if (
    typeof validateFileInput === "function" &&
    !(await validateFileInput(fileInput))
  ) {
    setText(
      "ts-output",
      __("shared.invalid_file", "Invalid or dangerous file"),
    );
    resultDiv.style.display = "block";
    btn.disabled = false;
    return;
  }
  file = fileInput.files[0];

  btn.disabled = true;
  spinner("ts-spinner", true);
  output.innerHTML = "";
  dlContainer.innerHTML = "";
  resultDiv.style.display = "none";

  try {
    var created = await otsCreateForFile(file);
    var otsBytes = created.otsBytes;
    var hex = created.hex;
    var hasBitcoinAttestation = created.hasBitcoinAttestation;

    var blob = new Blob([otsBytes], { type: "application/octet-stream" });
    downloadBlob(blob, file.name + ".ots", "ts-download");

    if (hasBitcoinAttestation) {
      setText(
        "ts-output",
        "✓ OpenTimestamps proof created with a Bitcoin block-header attestation.\n\nSHA-256: " +
          hex +
          "\nSize: " +
          otsBytes.length +
          " bytes\n\nUse the Verify tab to validate the block-header attestation. A created proof is not reported as verified until that validation succeeds.",
      );
    } else {
      var cmd = getOtsUpgradeCommand(file.name);
      setText(
        "ts-output",
        "✓ OpenTimestamps calendar accepted the commitment. The proof is PENDING a blockchain attestation; it is not yet a verified timestamp.\n\nSHA-256: " +
          hex +
          "\nSize: " +
          otsBytes.length +
          " bytes\n\nTo request an upgrade later:\n\n" +
          cmd,
      );
    }

    var dlBtn = document.querySelector("#ts-create-dl-btn");
    if (dlBtn) dlBtn.style.display = "";
  } catch (error) {
    setText("ts-output", __("shared.error_prefix", "Error: ") + error.message);
  }
  resultDiv.style.display = "block";
  btn.disabled = false;
  spinner("ts-spinner", false);
}
if (globalThis.window) {
  globalThis.window.handleOtsCreate = handleOtsCreate;
  globalThis.window.handleOtsVerify = handleOtsVerify;
}
/* c8 ignore stop */

/* c8 ignore start */
/**
 * Handle browser proof verification and display the exact verification state.
 * @returns {Promise<void>} Resolves after verification status is displayed.
 */
async function handleOtsVerify() {
  var btn = document.querySelector("#ts-verify-btn");
  var fileInput = document.querySelector("#ts-verify-file");
  var otsInput = document.querySelector("#ts-ots-proof");
  var output = document.querySelector("#ts-output");
  var resultDiv = document.querySelector("#ts-result");

  var file = fileInput.files[0];
  var otsFile = otsInput.files[0];
  if (!file || !otsFile) {
    setText(
      "ts-output",
      __("ts.select_both", "Please select both the original file and its .ots proof"),
    );
    resultDiv.style.display = "block";
    return;
  }

  btn.disabled = true;
  spinner("ts-spinner", true);
  output.innerHTML = "";
  resultDiv.style.display = "none";

  try {
    var buffers = await Promise.all([file.arrayBuffer(), otsFile.arrayBuffer()]);
    var result = await otsVerifyForFile(
      new Uint8Array(buffers[0]),
      new Uint8Array(buffers[1]),
    );
    var message;
    switch (result.status) {
      case "verified_blockchain_attestation": {
        message =
          "✓ Bitcoin block-header attestation VERIFIED.\n\nBlock height: " +
          result.bitcoin.height +
          "\nAttested time: " +
          new Date(result.bitcoin.attestedTime * 1000).toISOString() +
          "\n\nFile SHA-256: " +
          result.fileHash +
          "\n.ots SHA-256: " +
          result.proofHash +
          "\n\nVerification used a SHA-256d-checked raw 80-byte header from Esplora. Its height-to-active-chain index is trusted; this is not independent full-node consensus validation.";
        break;
      }
      case "pending_calendar_attestation": {
        message =
          "PENDING: The file hash matches the proof, but no Bitcoin block-header attestation has been verified. This is not a verified blockchain timestamp.\n\nFile SHA-256: " +
          result.fileHash +
          "\n.ots SHA-256: " +
          result.proofHash;
        break;
      }
      case "hash_mismatch": {
        message =
          "✗ HASH MISMATCH: the file bytes do not match the .ots commitment.\n\nFile SHA-256: " +
          result.fileHash +
          "\n.ots SHA-256: " +
          result.proofHash;
        break;
      }
      case "hash_matches_only": {
        message =
          "HASH MATCH ONLY: the file bytes match the commitment, but no timestamp attestation was found. A matching hash alone does not prove when the file existed.";
        break;
      }
      case "unsupported_attestation": {
        message =
          "NOT VERIFIED: the proof contains an attestation type this client cannot validate.";
        break;
      }
      case "attestation_not_verified": {
        message =
          "NOT VERIFIED: the proof contains a Bitcoin block-header attestation, but it was not successfully validated.";
        break;
      }
      default: {
        message =
          "NOT VERIFIED: " +
          (result.error || "the proof could not be parsed or validated.");
      }
    }
    setText("ts-output", message);
  } catch (error) {
    setText(
      "ts-output",
      __("shared.error_prefix", "Error: ") + error.message,
    );
  } finally {
    resultDiv.style.display = "block";
    btn.disabled = false;
    spinner("ts-spinner", false);
  }
}
/* c8 ignore stop */
