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
function getOtsClient() {
  var client =
    typeof OpenTimestamps === "undefined" ? null : OpenTimestamps;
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
      return client;
    }
    throw new Error("OpenTimestamps secure utility API is unavailable");
  }
  throw new Error("OpenTimestamps protocol client is not loaded");
}

function collectOtsAttestations(timestamp, attestations) {
  timestamp.attestations.forEach(function (attestation) {
    attestations.push(attestation);
  });
  timestamp.ops.forEach(function (childTimestamp) {
    collectOtsAttestations(childTimestamp, attestations);
  });
}

function otsAttestations(detached) {
  var attestations = [];
  collectOtsAttestations(detached.timestamp, attestations);
  return attestations;
}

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
  if (hasUnknown || (hasLitecoin && !hasBitcoin)) {
    return "unsupported_attestation";
  }
  if (hasBitcoin) return "bitcoin_block_header_attestation";
  if (hasPending) return "pending_calendar_attestation";
  return "hash_matches_only";
}

/**
 * Deserialize and validate the complete OTS serialization.
 * @param {Uint8Array|ArrayBuffer|number[]} bytes
 */
function otsParse(bytes) {
  var client = getOtsClient();
  var data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  var detached = client.DetachedTimestampFile.deserialize(data);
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
 * @param {Uint8Array|ArrayBuffer|number[]} bytes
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
 * Verify both the file commitment and the OpenTimestamps attestations.
 * A hash match without a verified Bitcoin block-header attestation is not a
 * successful timestamp verification.
 * @param {ArrayBuffer|Uint8Array} fileBytes
 * @param {Uint8Array|ArrayBuffer} otsBytes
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
  var matches = fileHash.length === parsed.hash.length;
  for (var i = 0; matches && i < fileHash.length; i++) {
    if (fileHash[i] !== parsed.hash[i]) matches = false;
  }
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

  var original = client.DetachedTimestampFile.fromBytes(
    parsed.detached.fileHashOp,
    fileData,
  );
  var verification;
  try {
    verification = await client.verify(parsed.detached, original, {
      timeout: 15_000,
    });
  } catch (error) {
    return {
      status: "verification_unavailable",
      fileHash: fileHex,
      proofHash: proofHex,
      error: error.message,
    };
  }

  var finalState = otsAttestationState(
    otsAttestations(parsed.detached),
    client,
  );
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
 * @param fileName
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
 * @param {File} file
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
    complete: status === "bitcoin_block_header_attestation",
    pending: status === "pending_calendar_attestation",
  };
}

/* c8 ignore start */
/**
 *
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
    var complete = created.complete;

    var blob = new Blob([otsBytes], { type: "application/octet-stream" });
    downloadBlob(blob, file.name + ".ots", "ts-download");

    if (complete) {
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
/* c8 ignore stop */

/* c8 ignore start */
/**
 *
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
          "\n\nVerification used an Esplora light-client block-header lookup. A remote explorer is not an independent full-node consensus check.";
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
