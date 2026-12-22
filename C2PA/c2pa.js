/* c8 ignore start */ (function () {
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
})(); /* c8 ignore stop */

var createC2pa = null;

const WASM_SRC =
  "https://cdn.jsdelivr.net/npm/@contentauth/c2pa-web@0.8.1/dist/resources/c2pa_bg.wasm";
// Identical to the `sha256` pin for vendor/c2pa/c2pa_bg.wasm in
// scripts/fetch-desktop-assets.mjs — re-pin both together.
const EXPECTED_WASM_HASH =
  "640d8e02f9d6d8e2c919f3795126d049c4800ce2e71611322ae352a9e075c9ea";

// A C2PA read is not considered verified unless content integrity and signer trust are checked.
const C2PA_READER_SETTINGS = Object.freeze({
  verify: Object.freeze({ verifyTrust: true, verifyAfterReading: true }),
});

/**
 * Create a C2PA reader with the required integrity and signer-trust checks.
 * @param {object} c2pa Initialized C2PA SDK instance.
 * @param {File} file Asset to inspect.
 * @param {string} timeoutMessage Operation timeout message.
 * @returns {Promise<object>} Validating C2PA reader.
 */
async function createVerifiedC2paReader(c2pa, file, timeoutMessage) {
  return withTimeout(
    c2pa.reader.fromBlob(
      file.type || "image/jpeg",
      file,
      C2PA_READER_SETTINGS,
    ),
    15_000,
    timeoutMessage,
  );
}

var C2PA_PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgfNJBsaRLSeHizv0m
GL+gcn78QmtfLSm+n+qG9veC2W2hRANCAAQPaL6RkAkYkKU4+IryBSYxJM3h77sF
iMrbvbI8fG7w2Bbl9otNG/cch3DAw5rGAPV7NWkyl3QGuV/wt0MrAPDo
-----END PRIVATE KEY-----`;

var C2PA_CERTS = `-----BEGIN CERTIFICATE-----
MIIChzCCAi6gAwIBAgIUcCTmJHYF8dZfG0d1UdT6/LXtkeYwCgYIKoZIzj0EAwIw
gYwxCzAJBgNVBAYTAlVTMQswCQYDVQQIDAJDQTESMBAGA1UEBwwJU29tZXdoZXJl
MScwJQYDVQQKDB5DMlBBIFRlc3QgSW50ZXJtZWRpYXRlIFJvb3QgQ0ExGTAXBgNV
BAsMEEZPUiBURVNUSU5HX09OTFkxGDAWBgNVBAMMD0ludGVybWVkaXRlIENBMCAe
Fw0yMjA2MTAxODQ2NDBaFw0zMDA4MjYxODQ2NDBaMIGAMQswCQYDVQQGEwJVUzEL
MAkGA1UECAwCQ0ExEjAQBgNVBAcMCVNvbWV3aGVyZTEfMB0GA1UECgwWQzJQQSBU
ZXN0IFNpZ25pbmcgQ2VydDEZMBcGA1UECwwQRk9SIFRFU1RJTkdfT05MWTEUMBIG
A1UEAwwLQzJQQSBTaWduZXIwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAAQPaL6R
kAkYkKU4+IryBSYxJM3h77sFiMrbvbI8fG7w2Bbl9otNG/cch3DAw5rGAPV7NWky
l3QGuV/wt0MrAPDoo3gwdjAMBgNVHRMBAf8EAjAAMBYGA1UdJQEB/wQMMAoGCCsG
AQUFBwMEMA4GA1UdDwEB/wQEAwIGwDAdBgNVHQ4EFgQUFznP0y83joiNOCedQkxT
tAMyNcowHwYDVR0jBBgwFoAUDnyNcma/osnlAJTvtW6A4rYOL2swCgYIKoZIzj0E
AwIDRwAwRAIgOY/2szXjslg/MyJFZ2y7OH8giPYTsvS7UPRP9GI9NgICIDQPMKrE
LQUJEtipZ0TqvI/4mieoyRCeIiQtyuS0LACz
-----END CERTIFICATE-----
-----BEGIN CERTIFICATE-----
MIICajCCAg+gAwIBAgIUfXDXHH+6GtA2QEBX2IvJ2YnGMnUwCgYIKoZIzj0EAwIw
dzELMAkGA1UEBhMCVVMxCzAJBgNVBAgMAkNBMRIwEAYDVQQHDAlTb21ld2hlcmUx
GjAYBgNVBAoMEUMyUEEgVGVzdCBSb290IENBMRkwFwYDVQQLDBBGT1IgVEVTVElO
R19PTkxZMRAwDgYDVQQDDAdSb290IENBMB4XDTIyMDYxMDE4NDY0MFoXDTMwMDgy
NzE4NDY0MFowgYwxCzAJBgNVBAYTAlVTMQswCQYDVQQIDAJDQTESMBAGA1UEBwwJ
U29tZXdoZXJlMScwJQYDVQQKDB5DMlBBIFRlc3QgSW50ZXJtZWRpYXRlIFJvb3Qg
Q0ExGTAXBgNVBAsMEEZPUiBURVNUSU5HX09OTFkxGDAWBgNVBAMMD0ludGVybWVk
aWF0ZSBDQTBZMBMGByqGSM49AgEGCCqGSM49AwEHA0IABHllI4O7a0EkpTYAWfPM
D6Rnfk9iqhEmCQKMOR6J47Rvh2GGjUw4CS+aLT89ySukPTnzGsMQ4jK9d3V4Aq4Q
LsOjYzBhMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgGGMB0GA1UdDgQW
BBQOfI1yZr+iyeUAlO+1boDitg4vazAfBgNVHSMEGDAWgBRembiG4Xgb2VcVWnUA
UrYpDsuojDAKBggqhkjOPQQDAgNJADBGAiEAtdZ3+05CzFo90fWeZ4woeJcNQC4B
84Ill3YeZVvR8ZECIQDVRdha1xEDKuNTAManY0zthSosfXcvLnZui1A/y/DYeg==
-----END CERTIFICATE-----`;

var c2paInstance = null;
var verifiedWasmUrl = null;

/**
 *
 * @param buf
 */
async function sha256Hex(buf) {
  var h = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(h))
    .map(function (b) {
      return b.toString(16).padStart(2, "0");
    })
    .join("");
}

/* c8 ignore start */
/**
 * Resolve the engine module: vendored copy first (offline Tauri builds),
 * CDN +esm fallback when vendor/c2pa/index.js was not fetched. The resolved
 * engine (including a CDN fallback) is cached for the session and the local
 * path is not retried afterwards.
 * @returns {Promise<(options: {wasmSrc: string}) => Promise<object>>} engine
 * factory invoked as `engine({ wasmSrc })` to boot the C2PA engine
 */
async function loadC2paEngine() {
  if (createC2pa) return createC2pa;
  var mod;
  try {
    // fetched into vendor/ by `npm run assets:desktop` (offline Tauri builds)

    mod = await import("../vendor/c2pa/index.js");
  } catch (error) {
    // Never fail silently: in strict-CSP Tauri builds the CDN import below
    // will be blocked and this warn marks the broken vendor/ state first.
    console.warn(
      "[c2pa] vendored engine unavailable (run `npm run assets:desktop`), " +
        "falling back to CDN:",
      error,
    );
    mod =
      await import("https://cdn.jsdelivr.net/npm/@contentauth/c2pa-web@0.8.1/+esm");
  }
  // First-wins cache: whichever candidate (vendored or CDN) resolves first is
  // cached for the session; the other path is not retried (documented above).
  createC2pa = mod.createC2pa || mod.default || null;
  if (!createC2pa) {
    throw new Error("C2PA engine module did not export createC2pa");
  }
  return createC2pa;
}

/**
 * Fetch the C2PA WASM from local vendor first (standalone builds), fall back
 * to the CDN, and verify its pinned SHA-256 before caching it as a blob URL.
 * @returns {Promise<string>} object URL of the integrity-verified WASM module
 */
async function ensureVerifiedWasm() {
  if (!verifiedWasmUrl) {
    var prefix =
      typeof document !== "undefined" &&
      document.documentElement &&
      document.documentElement.dataset.standalone
        ? "../../../"
        : "";
    var candidates = [prefix + "vendor/c2pa/c2pa_bg.wasm", WASM_SRC];
    var wasmBuf = null;
    var lastErr = null;
    for (var candidate of candidates) {
      try {
        var wasmTimeout = new Promise(function (_, reject) {
          setTimeout(function () {
            reject(new Error("C2PA WASM download timed out"));
          }, 30_000);
        });
        var wasmResp = await Promise.race([fetch(candidate), wasmTimeout]);
        if (!wasmResp.ok) continue;
        var buf = await wasmResp.arrayBuffer();
        var wasmHash = await sha256Hex(buf);
        if (wasmHash !== EXPECTED_WASM_HASH) {
          throw new Error(
            "C2PA WASM integrity check failed — possible supply-chain attack",
          );
        }
        wasmBuf = buf;
        break;
      } catch (error) {
        lastErr = error;
        if (
          error &&
          error.message &&
          error.message.includes("integrity check failed")
        ) {
          throw error;
        }
      }
    }
    if (!wasmBuf) {
      throw lastErr || new Error("C2PA WASM download failed");
    }
    var wasmBlob = new Blob([wasmBuf], { type: "application/wasm" });
    verifiedWasmUrl = URL.createObjectURL(wasmBlob);
  }
  return verifiedWasmUrl;
}

/**
 *
 */
async function getC2pa() {
  if (!c2paInstance) {
    const verified = await ensureVerifiedWasm();
    const engineTimeout = new Promise(function (_, reject) {
      setTimeout(function () {
        reject(new Error("C2PA engine timed out initializing"));
      }, 20_000);
    });
    const engine = await loadC2paEngine();
    c2paInstance = await Promise.race([
      engine({ wasmSrc: verified }),
      engineTimeout,
    ]);
  }
  return c2paInstance;
}
/* c8 ignore stop */

/**
 *
 * @param promise
 * @param ms
 * @param msg
 */
function withTimeout(promise, ms, msg) {
  return Promise.race([
    promise,
    new Promise(function (_, reject) {
      setTimeout(function () {
        reject(new Error(msg || "Operation timed out"));
      }, ms);
    }),
  ]);
}

/**
 *
 * @param s
 */
function escHtml(s) {
  if (s == null) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 *
 * @param url
 */
function safeUrl(url) {
  if (!url) return "";
  return url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:")
    ? url
    : "";
}

/**
 *
 * @param d
 */
function formatDate(d) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString();
  } catch {
    return d;
  }
}

/**
 *
 * @param pem
 */
function parsePem(pem) {
  const b64 = pem
    .replace(/-----BEGIN [\w\s]+-----/g, "")
    .replace(/-----END [\w\s]+-----/g, "")
    .replace(/\s/g, "");
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return bytes.buffer;
}

/**
 *
 * @param pem
 */
function splitCerts(pem) {
  const certs = [];
  const regex = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
  let match = regex.exec(pem);
  while (match !== null) {
    const b64 = match[0]
      .replace(/-----BEGIN [\w\s]+-----/g, "")
      .replace(/-----END [\w\s]+-----/g, "")
      .replace(/\s/g, "");
    certs.push(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    match = regex.exec(pem);
  }
  return certs;
}

/**
 *
 */
async function createBrowserSigner() {
  const privateKeyBuffer = parsePem(C2PA_PRIVATE_KEY);
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    privateKeyBuffer,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  // Use only the signer cert (first PEM). Dropping the intermediate CA
  // because we don't have the Root CA to complete the chain. The reader
  // will handle the untrusted cert gracefully (verifyTrust:false fallback).
  var allCerts = [splitCerts(C2PA_CERTS)[0]];

  // Must be large enough for signing overhead
  const RESERVE_SIZE = 5000;

  return {
    alg: "es256",
    reserveSize: async () => RESERVE_SIZE,
    // The WASM builder constructs the COSE Sign1 structure internally.
    // This function should return ONLY the raw ECDSA signature bytes.
    sign: async (data) => {
      const sig = await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        privateKey,
        data,
      );
      return new Uint8Array(sig);
    },
    // Provide the certificate chain for the x5chain COSE header
    certs: async () => {
      return allCerts;
    },
  };
}

/**
 *
 * @param builder
 * @param file
 * @param rel
 */
async function addIngredientFromFile(builder, file, rel) {
  const buf = await file.arrayBuffer();
  const blob = new Blob([buf]);
  await builder.addIngredientFromBlob(
    { title: file.name, relationship: rel || "parentOf" },
    file.type || "image/jpeg",
    blob,
  );
}

/**
 *
 * @param action
 */
function getActionLabel(action) {
  var labels = {
    "c2pa.created": __("c2pa.action_created", "📄 Created"),
    "c2pa.edited": __("c2pa.action_edited", "✏️ Edited"),
    "c2pa.captured": __("c2pa.action_captured", "📸 Captured"),
    "c2pa.opened": __("c2pa.action_opened", "📂 Opened"),
    "c2pa.converted": __("c2pa.action_converted", "🔄 Converted"),
    "c2pa.opt_out": __("c2pa.action_opt_out", "🚫 Do Not Train"),
  };
  return labels[action] || action;
}

/**
 *
 * @param manifest
 */
function getActionsHtml(manifest) {
  const assertions = manifest.assertions || [];
  const actions = assertions.filter(
    (a) => a.label === "c2pa.actions" || a.label === "c2pa.actions.v2",
  );
  if (!actions.length)
    return (
      '<p class="c2pa-empty">' +
      __("c2pa.no_actions", "No actions recorded") +
      "</p>"
    );
  let html = "";
  for (const a of actions) {
    const data = a.data;
    const items = Array.isArray(data) ? data : data.actions || [data];
    html += `<div class="c2pa-section"><strong>${escHtml(
      items.length,
    )} entries from ${escHtml(a.label)}</strong></div>`;
    items.forEach((act, i) => {
      html += `
      <div class="c2pa-action-item">
        <span class="c2pa-action-number">${i + 1}</span>
        <div class="c2pa-action-content">
          <span class="c2pa-action-badge">${escHtml(
            getActionLabel(act.action || "unknown"),
          )}</span>
          ${
            act.digitalSourceType
              ? `<span class="c2pa-action-src">${escHtml(
                  act.digitalSourceType.split("/").pop(),
                )}</span>`
              : ""
          }
          ${
            act.description
              ? `<div class="c2pa-action-desc">${escHtml(
                  act.description,
                )}</div>`
              : ""
          }
          ${
            act.softwareAgent
              ? `<span class="c2pa-action-agent">${escHtml(
                  act.softwareAgent,
                )}</span>`
              : ""
          }
          ${
            act.when
              ? `<span class="c2pa-action-when">${formatDate(act.when)}</span>`
              : ""
          }
          ${
            act.actor?.name
              ? `<span class="c2pa-action-actor">by ${escHtml(
                  act.actor.name,
                )}</span>`
              : ""
          }
          ${
            act.actor?.identifier
              ? `<span class="c2pa-action-id">${escHtml(
                  act.actor.identifier,
                )}</span>`
              : ""
          }
          ${
            act.reason
              ? `<span class="c2pa-action-reason">📝 ${escHtml(
                  act.reason,
                )}</span>`
              : ""
          }
          ${
            act.parameters
              ? `<div class="c2pa-action-params"><pre>${escHtml(
                  JSON.stringify(act.parameters, null, 2),
                )}</pre></div>`
              : ""
          }
        </div>
      </div>`;
    });
  }
  return html;
}

/**
 *
 * @param manifest
 */
function getAssertionsHtml(manifest) {
  const assertions = (manifest.assertions || []).filter(
    (a) => a.label !== "c2pa.actions" && a.label !== "c2pa.thumbnail",
  );
  if (!assertions.length)
    return (
      '<p class="c2pa-empty">' +
      __("c2pa.no_assertions", "No additional assertions") +
      "</p>"
    );
  return assertions
    .map((a) => {
      const dataStr =
        typeof a.data === "object"
          ? JSON.stringify(a.data, null, 2)
          : String(a.data);
      return `
      <div class="c2pa-assertion-item">
        <strong>${escHtml(a.label)}</strong>
        ${
          a.kind
            ? `<span class="badge badge-muted">${escHtml(a.kind)}</span>`
            : ""
        }
        <pre>${escHtml(dataStr)}</pre>
      </div>
    `;
    })
    .join("");
}

/**
 *
 * @param manifest
 */
function getIngredientsHtml(manifest) {
  const ingredients = manifest.ingredients || [];
  if (!ingredients.length)
    return (
      '<p class="c2pa-empty">' +
      __("c2pa.no_ingredients", "No ingredients") +
      "</p>"
    );
  return ingredients
    .map(
      (ing) => `
    <div class="c2pa-ingredient-item">
      <strong>${escHtml(
        ing.title || ing.instance_id || __("c2pa.unnamed", "Unnamed"),
      )}</strong>
      ${
        ing.format
          ? `<span class="badge badge-muted">${escHtml(ing.format)}</span>`
          : ""
      }
      ${
        ing.relationship
          ? `<span class="badge badge-muted">${escHtml(
              ing.relationship,
            )}</span>`
          : ""
      }
      ${
        ing.document_id
          ? `<br><span class="c2pa-meta">Document ID: ${escHtml(
              ing.document_id,
            )}</span>`
          : ""
      }
      ${
        ing.instance_id
          ? `<br><span class="c2pa-meta">Instance ID: ${escHtml(
              ing.instance_id,
            )}</span>`
          : ""
      }
    </div>
  `,
    )
    .join("");
}

/**
 *
 * @param manifest
 */
function getSignatureInfoHtml(manifest) {
  const sig = manifest.signature_info;
  if (!sig)
    return (
      '<p class="c2pa-empty">' +
      __("c2pa.no_signature", "No signature info") +
      "</p>"
    );
  return `
    <div class="c2pa-sig-info">
      ${
        sig.issuer
          ? `<p><strong>Issuer:</strong> ${escHtml(sig.issuer)}</p>`
          : ""
      }
      ${
        sig.cert_serial_number
          ? `<p><strong>Serial:</strong> ${escHtml(sig.cert_serial_number)}</p>`
          : ""
      }
      ${
        sig.time
          ? `<p><strong>Signed:</strong> ${formatDate(sig.time)}</p>`
          : ""
      }
    </div>
  `;
}

/**
 *
 * @param manifestStore
 */
function getValidationHtml(manifestStore) {
  const state = manifestStore.validation_state;
  const status = manifestStore.validation_status || [];
  const results = manifestStore.validation_results;

  const normalizedState = state === "ok" ? "Valid" : state;
  const stateLabel =
    normalizedState === "Valid"
      ? __("c2pa.valid", "Valid")
      : normalizedState === "Trusted"
        ? __("c2pa.trusted", "Trusted")
        : normalizedState || __("c2pa.unknown", "Unknown");
  const badgeClass =
    normalizedState === "Trusted"
      ? "badge-success"
      : normalizedState === "Invalid" || normalizedState === "warning"
        ? "badge-warning"
        : "badge-muted";
  const stateExplanation =
    normalizedState === "Valid"
      ? __(
          "c2pa.valid_untrusted",
          "Cryptographic integrity checks passed, but the signer certificate was not established as trusted.",
        )
      : normalizedState === "Trusted"
        ? __(
            "c2pa.trusted_desc",
            "Cryptographic integrity checks passed and the signer certificate chains to a trusted authority.",
          )
        : normalizedState === "Invalid"
          ? __("c2pa.invalid_desc", "The manifest failed validation.")
          : "";

  let html = `<span class="badge ${badgeClass}">${escHtml(stateLabel)}</span>`;
  if (stateExplanation) {
    html += `<p class="c2pa-validation-explanation">${escHtml(
      stateExplanation,
    )}</p>`;
  }

  // Validation results (structured format with success/warning/failure)
  const vr = results || {};
  const am = vr.activeManifest;
  if (am) {
    for (const [cat, items] of Object.entries(am)) {
      if (!items || !items.length) continue;
      html += `<div class="c2pa-validation-category"><strong>${escHtml(
        cat,
      )}</strong> (${items.length})</div>`;
      html += '<ul class="c2pa-validation-list">';
      for (const item of items) {
        const code = item.code || item;
        const explanation = item.explanation || "";
        html += `<li><code>${escHtml(code)}</code>${
          explanation ? ` — ${escHtml(explanation)}` : ""
        }</li>`;
      }
      html += "</ul>";
    }
  }

  // Legacy validation_status format
  if (!am && status.length) {
    html +=
      '<ul class="c2pa-validation-list">' +
      status
        .map((s) => {
          const code = typeof s === "string" ? s : s.code || JSON.stringify(s);
          const explanation = s.explanation || "";
          return `<li><code>${escHtml(code)}</code>${
            explanation ? ` — ${escHtml(explanation)}` : ""
          }</li>`;
        })
        .join("") +
      "</ul>";
  }

  return html;
}

/* c8 ignore start */
window.handleC2paRead = async function () {
  const file = document.getElementById("c2pa-read-file").files[0];
  if (!file) {
    alert(__("shared.select_file", "Please select a file"));
    return;
  }

  const output = document.getElementById("c2pa-read-output");
  const spinner = document.getElementById("c2pa-read-spinner");
  const resultDiv = document.getElementById("c2pa-read-result");
  output.innerHTML = "";
  spinner.style.display = "block";
  resultDiv.style.display = "none";
  var dlBtn = document.getElementById("c2pa-read-dl-btn");
  if (dlBtn) dlBtn.style.display = "none";

  try {
    const c2pa = await getC2pa();
    let reader, manifestStore;

    try {
      reader = await createVerifiedC2paReader(c2pa, file, "Reader timed out");
      if (reader) {
        manifestStore = await withTimeout(
          reader.manifestStore(),
          15_000,
          "Manifest read timed out",
        );
        await reader.free();
      }
    } catch (error) {
      if (reader) {
        try {
          await reader.free();
        } catch {}
      }
      if (error.message && error.message.includes("CoseInvalidCert")) {
        output.innerHTML =
          '<div class="c2pa-error"><strong>C2PA Read Error</strong><p>This file was signed with an older version of this tool that produced an invalid certificate structure. Try signing the image again with the latest version of this tool.</p><p class="c2pa-error-detail">' +
          escHtml(error.message) +
          "</p></div>";
        spinner.style.display = "none";
        resultDiv.style.display = "block";
        return;
      }
      throw error;
    }

    if (!reader) {
      output.innerHTML =
        '<div class="c2pa-no-data"><strong>' +
        __("c2pa.no_data_found", "No C2PA data found") +
        "</strong><p>" +
        __(
          "c2pa.no_data_desc",
          "This file does not contain any C2PA provenance metadata.",
        ) +
        "</p></div>";
      spinner.style.display = "none";
      resultDiv.style.display = "block";
      return;
    }

    if (
      !manifestStore ||
      !manifestStore.manifests ||
      !Object.keys(manifestStore.manifests).length
    ) {
      output.innerHTML =
        '<div class="c2pa-no-data"><strong>' +
        __("c2pa.no_manifests_title", "No C2PA manifests") +
        "</strong><p>" +
        __(
          "c2pa.no_manifests_desc",
          "The file has C2PA data but no readable manifests.",
        ) +
        "</p></div>";
      spinner.style.display = "none";
      resultDiv.style.display = "block";
      return;
    }

    const activeLabel =
      manifestStore.active_manifest || Object.keys(manifestStore.manifests)[0];
    const manifest = manifestStore.manifests[activeLabel];

    let html = "";


    html += `<div class="c2pa-section"><h3>Validation</h3>${getValidationHtml(
      manifestStore,
    )}</div>`;
    const vr = manifestStore.validation_results || {};
    const am = vr.activeManifest;
    if (am) {
      const total =
        (am.success?.length || 0) +
        (am.informational?.length || 0) +
        (am.failure?.length || 0);
      if (total > 0) {
        html += `<div class="c2pa-validation-summary">${total} checks · ${
          am.success?.length || 0
        } passed`;
        if (am.failure?.length) html += `, ${am.failure.length} failed`;
        if (am.informational?.length)
          html += `, ${am.informational.length} info`;
        html += "</div>";
      }
    }
    if (vr.ingredientDeltas && vr.ingredientDeltas.length) {
      html += '<div class="c2pa-section"><h3>Ingredient Validation</h3>';
      for (const delta of vr.ingredientDeltas) {
        if (delta.validationDeltas) {
          for (const [cat, items] of Object.entries(delta.validationDeltas)) {
            if (!items || !items.length) continue;
            html += `<div class="c2pa-validation-category"><strong>${escHtml(
              cat,
            )}</strong> (${items.length})</div>`;
            html += '<ul class="c2pa-validation-list">';
            for (const item of items) {
              html += `<li><code>${escHtml(item.code || "")}</code>${
                item.explanation ? ` — ${escHtml(item.explanation)}` : ""
              }</li>`;
            }
            html += "</ul>";
          }
        }
      }
      html += "</div>";
    }

    html += `<div class="c2pa-section"><h3>Active Manifest</h3><code>${escHtml(
      activeLabel,
    )}</code></div>`;

    html += '<div class="c2pa-section"><h3>Details</h3>';
    html += `<table class="c2pa-details-table">
      <tr><td>${__("c2pa.title_label", "Title")}</td><td>${escHtml(
        manifest.title || "—",
      )}</td></tr>
      <tr><td>${__("c2pa.format_label", "Format")}</td><td>${escHtml(
        manifest.format || "—",
      )}</td></tr>
      <tr><td>${__(
        "c2pa.claim_generator",
        "Claim Generator",
      )}</td><td>${escHtml(manifest.claim_generator || "—")}</td></tr>
      <tr><td>${__("c2pa.instance_id", "Instance ID")}</td><td><code>${escHtml(
        manifest.instance_id || "—",
      )}</code></td></tr>
      <tr><td>${__("c2pa.claim_version", "Claim Version")}</td><td>${
        manifest.claim_version == null ? "—" : manifest.claim_version
      }</td></tr>
    </table>`;
    html += "</div>";

    if (manifest.claim_generator_info && manifest.claim_generator_info.length) {
      html += '<div class="c2pa-section"><h3>Generator Info</h3>';
      html += manifest.claim_generator_info
        .map(
          (info) =>
            `<div class="c2pa-gen-info">${
              info.name ? `<strong>${escHtml(info.name)}</strong>` : ""
            }${info.version ? ` v${escHtml(info.version)}` : ""}${
              info.icon_url
                ? `<br><img src="${escHtml(
                    safeUrl(info.icon_url),
                  )}" style="max-height:24px">`
                : ""
            }</div>`,
        )
        .join("");
      html += "</div>";
    }

    html += `<div class="c2pa-section"><h3>Actions</h3>${getActionsHtml(
      manifest,
    )}</div>`;

    html += `<div class="c2pa-section"><h3>Assertions</h3>${getAssertionsHtml(
      manifest,
    )}</div>`;

    html += `<div class="c2pa-section"><h3>Ingredients (${
      (manifest.ingredients || []).length
    })</h3>${getIngredientsHtml(manifest)}</div>`;

    html += `<div class="c2pa-section"><h3>Signature</h3>${getSignatureInfoHtml(
      manifest,
    )}</div>`;

    const manifestCount = Object.keys(manifestStore.manifests).length;
    if (manifestCount > 1) {
      html += `<div class="c2pa-section"><h3>All Manifests (${manifestCount})</h3><ul class="c2pa-manifest-list">`;
      for (const [label, m] of Object.entries(manifestStore.manifests)) {
        html += `<li>${label === activeLabel ? "<strong>" : ""}${escHtml(
          label,
        )}: ${escHtml(m.title || __("c2pa.untitled", "Untitled"))} ${
          m.claim_generator ? `— ${escHtml(m.claim_generator)}` : ""
        }${label === activeLabel ? " (active)</strong>" : ""}</li>`;
      }
      html += "</ul></div>";
    }

    output.innerHTML = html;

    const dlBtn = document.getElementById("c2pa-read-dl-btn");
    if (dlBtn) dlBtn.style.display = "";

    window._c2paReadResult = {
      manifestStore: manifestStore,
      activeLabel: activeLabel,
      manifest: manifest,
      file: file.name,
    };

    spinner.style.display = "none";
    resultDiv.style.display = "block";
  } catch (error) {
    output.innerHTML = `<div class="c2pa-error"><strong>${__(
      "c2pa.error_label",
      "Error:",
    )}</strong> ${escHtml(error.message)}</div>`;
    spinner.style.display = "none";
    resultDiv.style.display = "block";
  }
};
/* c8 ignore stop */

const C2PA_FORM_CONFIG = {
  create: { action: "c2pa.created", title: "Title", author: "Creator" },
  edit: {
    action: "c2pa.edited",
    title: "Title",
    author: "Editor",
    ingredients: true,
  },
  ai: { action: "c2pa.created", title: "Title", author: "Prompt Author" },
  capture: { action: "c2pa.captured", title: "Title", author: "Photographer" },
  composite: {
    action: "c2pa.created",
    title: "Title",
    author: "Creator",
    ingredients: true,
  },
};

/* c8 ignore start */
/**
 *
 */
function getCheckedFormTypes() {
  const types = [];
  document
    .querySelectorAll("#c2pa-write-types .c2pa-type-card[data-form-type]")
    .forEach((card) => {
      const cb = card.querySelector('input[type="checkbox"]');
      if (cb && cb.checked) {
        types.push({
          formType: card.dataset.formType,
          src: card.dataset.c2paSrc || "",
          value: cb.value,
        });
      }
    });
  return types;
}

/**
 *
 */
function getSocialLinks() {
  const links = [];
  document.querySelectorAll(".c2pa-link").forEach((input) => {
    const val = input.value.trim();
    if (val) links.push({ platform: input.dataset.platform, url: val });
  });
  return links;
}

window.updateC2paWriteForm = function () {
  // Fields are shown/hidden by CSS based on :has(input:checked)
  // This function is kept for future extensibility
};

window.handleC2paWrite = async function () {
  const fileInput = document.getElementById("c2pa-write-file");
  const output = document.getElementById("c2pa-write-output");
  const spinner = document.getElementById("c2pa-write-spinner");
  const resultDiv = document.getElementById("c2pa-write-result");

  const file = fileInput.files[0];
  if (!file) {
    alert(__("c2pa.select_image", "Please select an image"));
    return;
  }

  const checkedTypes = getCheckedFormTypes();
  const dnt = document.getElementById("c2pa-write-dnt").checked;
  if (!dnt && checkedTypes.length === 0) {
    alert(
      __("c2pa.select_content_type", "Please select at least one content type"),
    );
    return;
  }

  const socialLinks = getSocialLinks();
  const formattedLinks = socialLinks
    .map((l) => l.platform + ": " + l.url)
    .join(" | ");

  output.innerHTML = "";
  spinner.style.display = "block";
  resultDiv.style.display = "none";

  try {
    const c2pa = await getC2pa();
    const signer = await createBrowserSigner();
    const builder = await c2pa.builder.new();

    const baseActorName = checkedTypes.length
      ? document
          .querySelector('.c2pa-field[data-field="author"]')
          ?.value?.trim() || "RedoSan"
      : "RedoSan";
    const actorName = formattedLinks
      ? baseActorName + " (" + formattedLinks + ")"
      : baseActorName;

    const addedActions = new Set();
    for (const { formType, src } of checkedTypes) {
      const cfg = C2PA_FORM_CONFIG[formType];
      if (!cfg) continue;

      const card = document.querySelector(
        '.c2pa-type-card[data-form-type="' + formType + '"]',
      );
      const titleVal =
        card?.querySelector('.c2pa-field[data-field="title"]')?.value?.trim() ||
        "";
      const authorVal =
        card
          ?.querySelector('.c2pa-field[data-field="author"]')
          ?.value?.trim() || "";

      const action = {
        action: cfg.action,
        actor: {
          name: authorVal || baseActorName,
          identifier: socialLinks.length ? socialLinks[0].url : undefined,
        },
      };
      if (titleVal) action.parameter = titleVal;
      if (src) action.digitalSourceType = src;
      const key = cfg.action + (src || "");
      if (!addedActions.has(key)) {
        await builder.addAction(action);
        addedActions.add(key);
      }
    }

    if (dnt) {
      const dntKey = "c2pa.opt_out";
      if (!addedActions.has(dntKey)) {
        await builder.addAction({
          action: dntKey,
          actor: { name: baseActorName },
          reason:
            "The creator has requested that this image not be used for AI training purposes.",
        });
        addedActions.add(dntKey);
      }
    }

    for (const { formType } of checkedTypes) {
      const cfg = C2PA_FORM_CONFIG[formType];
      if (!cfg || !cfg.ingredients) continue;
      const card = document.querySelector(
        '.c2pa-type-card[data-form-type="' + formType + '"]',
      );
      const ingInput = card?.querySelector(".c2pa-field-ingredient");
      if (ingInput?.files?.length) {
        for (const ingFile of ingInput.files) {
          await addIngredientFromFile(builder, ingFile, "parentOf");
        }
      }
    }

    const mimeType = file.type || "image/jpeg";
    const signedBytes = await builder.sign(signer, mimeType, file);
    await builder.free();

    const signedBlob = new Blob([signedBytes], {
      type: file.type || "image/jpeg",
    });
    const url = URL.createObjectURL(signedBlob);
    const origName = file.name.replace(/\.[^.]+$/, "");
    const fileName =
      origName +
      "_c2pa_signed" +
      (file.name.includes(".")
        ? file.name.substring(file.name.lastIndexOf("."))
        : ".jpg");

    output.innerHTML = `
      <div class="c2pa-success">
        <strong>${__("c2pa.success_title", "Success!")}</strong>
        <p>${__(
          "c2pa.success_message",
          "Image signed with C2PA provenance metadata.",
        )}</p>
        <a href="${url}" download="${escHtml(fileName)}" class="btn">${__(
          "c2pa.download_signed",
          "Download Signed Image",
        )}</a>
      </div>
    `;
    spinner.style.display = "none";
    resultDiv.style.display = "block";
    if (window._c2paSignedUrl) URL.revokeObjectURL(window._c2paSignedUrl);
    window._c2paSignedUrl = url;
    return { ok: true, url: url };
  } catch (error) {
    console.warn("C2PA write error:", error);
    output.innerHTML = `<div class="c2pa-error"><strong>${__(
      "c2pa.error_label",
      "Error:",
    )}</strong> ${escHtml(error.message)}<br><small>${__(
      "c2pa.check_console",
      "Check console for details.",
    )}</small></div>`;
    spinner.style.display = "none";
    resultDiv.style.display = "block";
    return { ok: false, error: error.message };
  }
};
/* c8 ignore stop */

// ── C2PA Download functions ──

/* c8 ignore start */
window.showC2paDownloadModal = function () {
  setDownloadHandler(window.downloadC2pa);
  document.getElementById("dl-modal-title").textContent = __(
    "c2pa.download_report",
    "Download C2PA Report",
  );
  showDownloadModal();
};
/* c8 ignore stop */

window.downloadC2pa = async function (format) {
  closeDownloadModal();
  var r = window._c2paReadResult;
  if (!r) return;
  var name = (r.file || "c2pa_report").replace(/\.[^.]+$/, "");
  if (format === "pdf") {
    const blob = await c2paToPDF(r);
    downloadBlobSimple(blob, name + ".c2pa.pdf");
    return;
  }
  if (format === "doc") {
    const blob = await c2paToDOCX(r);
    downloadBlobSimple(blob, name + ".c2pa.docx");
    return;
  }
  var content, ext, mime;
  switch (format) {
    case "json": {
      content = JSON.stringify(r.manifestStore, null, 2);
      ext = "json";
      mime = "application/json";
      break;
    }
    case "csv": {
      content = c2paToCSV(r);
      ext = "csv";
      mime = "text/csv";
      break;
    }
    case "txt": {
      content = c2paToTXT(r);
      ext = "txt";
      mime = "text/plain";
      break;
    }
    case "xml": {
      content = c2paToXML(r);
      ext = "xml";
      mime = "application/xml";
      break;
    }
    case "html": {
      content = c2paToHTML(r);
      ext = "html";
      mime = "text/html";
      break;
    }
  }
  if (content == null) return;
  var blob = new Blob([content], { type: mime });
  downloadBlobSimple(blob, name + ".c2pa." + ext);
};

/**
 *
 * @param r
 */
async function c2paToPDF(r) {
  await ensureLib("jspdf");
  var doc = new jspdf.jsPDF();
  var y = 20;
  doc.setFontSize(16);
  doc.setTextColor(108, 92, 231);
  doc.text("RedoSan Authenticity - C2PA Report", 14, y);
  y += 10;
  doc.setFontSize(10);
  doc.setTextColor(50, 50, 50);
  doc.text("File: " + r.file, 14, y);
  y += 6;
  doc.text("Active Manifest: " + r.activeLabel, 14, y);
  y += 8;
  var m = r.manifest;
  if (m.title) {
    doc.text("Title: " + m.title, 14, y);
    y += 6;
  }
  if (m.format) {
    doc.text("Format: " + m.format, 14, y);
    y += 6;
  }
  if (m.claim_generator) {
    doc.text("Generator: " + m.claim_generator, 14, y);
    y += 6;
  }
  if (m.instance_id) {
    doc.text("Instance ID: " + m.instance_id, 14, y);
    y += 6;
  }
  y += 4;
  var state = r.manifestStore.validation_state;
  doc.text("Validation: " + (state || "unknown"), 14, y);
  y += 8;
  if (m.claim_generator_info && m.claim_generator_info.length) {
    m.claim_generator_info.forEach(function (info) {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.text(
        "Generator: " + (info.name || "") + " " + (info.version || ""),
        14,
        y,
      );
      y += 6;
    });
  }
  var actions = (m.assertions || []).filter(function (a) {
    return a.label === "c2pa.actions";
  });
  if (actions.length) {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(12);
    doc.setTextColor(108, 92, 231);
    doc.text("Actions", 14, y);
    y += 7;
    doc.setFontSize(9);
    doc.setTextColor(50, 50, 50);
    actions.forEach(function (a) {
      const items = Array.isArray(a.data)
        ? a.data
        : a.data && a.data.actions
          ? a.data.actions
          : [a.data];
      items.forEach(function (act) {
        if (y > 275) {
          doc.addPage();
          y = 20;
        }
        doc.text(
          (act.action || "unknown") + (act.when ? " (" + act.when + ")" : ""),
          18,
          y,
        );
        y += 5;
      });
    });
    y += 3;
  }
  if (m.signature_info) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(12);
    doc.setTextColor(108, 92, 231);
    doc.text("Signature", 14, y);
    y += 7;
    doc.setFontSize(9);
    doc.setTextColor(50, 50, 50);
    if (m.signature_info.issuer) {
      doc.text("Issuer: " + m.signature_info.issuer, 18, y);
      y += 5;
    }
    if (m.signature_info.time) {
      doc.text("Signed: " + m.signature_info.time, 18, y);
      y += 5;
    }
  }
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text("Generated by RedoSan Authenticity", 14, 285);
  return doc.output("blob");
}

/**
 *
 * @param r
 */
async function c2paToDOCX(r) {
  await ensureLib("docx");
  var docx = window.docx;
  var children = [];
  children.push(
    new docx.Paragraph({
      children: [
        new docx.TextRun({
          text: "RedoSan Authenticity - C2PA Report",
          bold: true,
          size: 28,
          color: "6C5CE7",
        }),
      ],
      spacing: { after: 200 },
    }),
  );
  var m = r.manifest;
  var infoRows = [
    ["File", r.file],
    ["Active Manifest", r.activeLabel],
  ];
  if (m.title) infoRows.push(["Title", m.title]);
  if (m.format) infoRows.push(["Format", m.format]);
  if (m.claim_generator) infoRows.push(["Generator", m.claim_generator]);
  if (m.instance_id) infoRows.push(["Instance ID", m.instance_id]);
  infoRows.push(["Validation", r.manifestStore.validation_state || "unknown"]);
  children.push(createDocxTable(docx, infoRows));
  children.push(new docx.Paragraph({ spacing: { before: 200, after: 100 } }));
  if (m.claim_generator_info && m.claim_generator_info.length) {
    children.push(
      new docx.Paragraph({
        children: [
          new docx.TextRun({
            text: "Generator Info",
            bold: true,
            size: 22,
            color: "6C5CE7",
          }),
        ],
        spacing: { before: 200, after: 100 },
      }),
    );
    const genRows = m.claim_generator_info.map(function (info) {
      return [(info.name || "") + " " + (info.version || ""), ""];
    });
    children.push(createDocxTable(docx, genRows));
  }
  var actions = (m.assertions || []).filter(function (a) {
    return a.label === "c2pa.actions";
  });
  if (actions.length) {
    children.push(
      new docx.Paragraph({
        children: [
          new docx.TextRun({
            text: "Actions",
            bold: true,
            size: 22,
            color: "6C5CE7",
          }),
        ],
        spacing: { before: 200, after: 100 },
      }),
    );
    const actRows = [];
    actions.forEach(function (a) {
      const items = Array.isArray(a.data)
        ? a.data
        : a.data && a.data.actions
          ? a.data.actions
          : [a.data];
      items.forEach(function (act) {
        actRows.push([act.action || "unknown", act.when || ""]);
      });
    });
    children.push(createDocxTable(docx, actRows));
  }
  if (m.signature_info) {
    children.push(
      new docx.Paragraph({
        children: [
          new docx.TextRun({
            text: "Signature",
            bold: true,
            size: 22,
            color: "6C5CE7",
          }),
        ],
        spacing: { before: 200, after: 100 },
      }),
    );
    const sigRows = [];
    if (m.signature_info.issuer)
      sigRows.push(["Issuer", m.signature_info.issuer]);
    if (m.signature_info.time) sigRows.push(["Signed", m.signature_info.time]);
    if (sigRows.length) children.push(createDocxTable(docx, sigRows));
  }
  var d = new docx.Document({ sections: [{ children: children }] });
  return docx.Packer.toBlob(d);
}

/**
 *
 * @param r
 */
function c2paToCSV(r) {
  var rows = [["Key", "Value"]];
  rows.push(["File", r.file]);
  rows.push(["Active Manifest", r.activeLabel]);
  var m = r.manifest;
  if (m.title) rows.push(["Title", m.title]);
  if (m.format) rows.push(["Format", m.format]);
  if (m.claim_generator) rows.push(["Claim Generator", m.claim_generator]);
  if (m.instance_id) rows.push(["Instance ID", m.instance_id]);
  rows.push(["Validation", r.manifestStore.validation_state || "unknown"]);
  if (m.signature_info) {
    if (m.signature_info.issuer)
      rows.push(["Signature Issuer", m.signature_info.issuer]);
    if (m.signature_info.time)
      rows.push(["Signature Time", m.signature_info.time]);
  }
  var actions = (m.assertions || []).filter(function (a) {
    return a.label === "c2pa.actions";
  });
  actions.forEach(function (a) {
    const items = Array.isArray(a.data)
      ? a.data
      : a.data && a.data.actions
        ? a.data.actions
        : [a.data];
    items.forEach(function (act) {
      rows.push(["Action", act.action || "unknown"]);
    });
  });
  return rows
    .map(function (row) {
      return row
        .map(function (cell) {
          return (
            '"' +
            String(cell)
              .replace(/^[=+\-@\t\r]/, "'$&")
              .replace(/"/g, '""') +
            '"'
          );
        })
        .join(",");
    })
    .join("\n");
}

/**
 *
 * @param r
 */
function c2paToTXT(r) {
  var lines = [];
  lines.push("=== RedoSan Authenticity - C2PA Report ===");
  lines.push("");
  lines.push("File: " + r.file);
  lines.push("Active Manifest: " + r.activeLabel);
  var m = r.manifest;
  if (m.title) lines.push("Title: " + m.title);
  if (m.format) lines.push("Format: " + m.format);
  if (m.claim_generator) lines.push("Claim Generator: " + m.claim_generator);
  if (m.instance_id) lines.push("Instance ID: " + m.instance_id);
  lines.push("Validation: " + (r.manifestStore.validation_state || "unknown"));
  lines.push("");
  if (m.claim_generator_info && m.claim_generator_info.length) {
    lines.push("--- Generator Info ---");
    m.claim_generator_info.forEach(function (info) {
      lines.push((info.name || "") + " " + (info.version || ""));
    });
    lines.push("");
  }
  var actions = (m.assertions || []).filter(function (a) {
    return a.label === "c2pa.actions";
  });
  if (actions.length) {
    lines.push("--- Actions ---");
    actions.forEach(function (a) {
      const items = Array.isArray(a.data)
        ? a.data
        : a.data && a.data.actions
          ? a.data.actions
          : [a.data];
      items.forEach(function (act) {
        lines.push(
          "  " +
            (act.action || "unknown") +
            (act.when ? " (" + act.when + ")" : ""),
        );
      });
    });
    lines.push("");
  }
  if (m.signature_info) {
    lines.push("--- Signature ---");
    if (m.signature_info.issuer)
      lines.push("Issuer: " + m.signature_info.issuer);
    if (m.signature_info.time) lines.push("Signed: " + m.signature_info.time);
    lines.push("");
  }
  if (m.ingredients && m.ingredients.length) {
    lines.push("--- Ingredients ---");
    m.ingredients.forEach(function (ing) {
      lines.push(
        "  " +
          (ing.title || ing.instance_id || "Unnamed") +
          (ing.relationship ? " (" + ing.relationship + ")" : ""),
      );
    });
    lines.push("");
  }
  lines.push("Generated by RedoSan Authenticity");
  return lines.join("\n");
}

/**
 *
 * @param r
 */
function c2paToXML(r) {
  var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<c2pa_report>\n';
  xml += "  <file>" + escXml(r.file) + "</file>\n";
  xml += "  <active_manifest>" + escXml(r.activeLabel) + "</active_manifest>\n";
  xml +=
    "  <validation_state>" +
    escXml(r.manifestStore.validation_state || "unknown") +
    "</validation_state>\n";
  var m = r.manifest;
  if (m.title) xml += "  <title>" + escXml(m.title) + "</title>\n";
  if (m.format) xml += "  <format>" + escXml(m.format) + "</format>\n";
  if (m.claim_generator)
    xml +=
      "  <claim_generator>" +
      escXml(m.claim_generator) +
      "</claim_generator>\n";
  if (m.instance_id)
    xml += "  <instance_id>" + escXml(m.instance_id) + "</instance_id>\n";
  if (m.claim_generator_info && m.claim_generator_info.length) {
    xml += "  <generator_info>\n";
    m.claim_generator_info.forEach(function (info) {
      xml +=
        '    <generator name="' +
        escXml(info.name || "") +
        '" version="' +
        escXml(info.version || "") +
        '"/>\n';
    });
    xml += "  </generator_info>\n";
  }
  var actions = (m.assertions || []).filter(function (a) {
    return a.label === "c2pa.actions";
  });
  if (actions.length) {
    xml += "  <actions>\n";
    actions.forEach(function (a) {
      const items = Array.isArray(a.data)
        ? a.data
        : a.data && a.data.actions
          ? a.data.actions
          : [a.data];
      items.forEach(function (act) {
        xml += '    <action name="' + escXml(act.action || "unknown") + '"';
        if (act.when) xml += ' when="' + escXml(act.when) + '"';
        if (act.digitalSourceType)
          xml += ' digitalSourceType="' + escXml(act.digitalSourceType) + '"';
        xml += "/>\n";
      });
    });
    xml += "  </actions>\n";
  }
  if (m.signature_info) {
    xml += "  <signature>\n";
    if (m.signature_info.issuer)
      xml += "    <issuer>" + escXml(m.signature_info.issuer) + "</issuer>\n";
    if (m.signature_info.time)
      xml += "    <time>" + escXml(m.signature_info.time) + "</time>\n";
    xml += "  </signature>\n";
  }
  if (m.ingredients && m.ingredients.length) {
    xml += "  <ingredients>\n";
    m.ingredients.forEach(function (ing) {
      xml +=
        '    <ingredient title="' +
        escXml(ing.title || "") +
        '" relationship="' +
        escXml(ing.relationship || "") +
        '"/>\n';
    });
    xml += "  </ingredients>\n";
  }
  xml += "</c2pa_report>";
  return xml;
}

/**
 *
 * @param r
 */
function c2paToHTML(r) {
  var m = r.manifest;
  var h =
    '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>C2PA Report - ' +
    escHtml(r.file) +
    "</title>";
  h +=
    "<style>body{font-family:-apple-system,sans-serif;max-width:800px;margin:40px auto;padding:0 20px;color:#222}";
  h +=
    "h1{font-size:1.5rem;border-bottom:2px solid #6C5CE7;padding-bottom:8px}";
  h += "table{width:100%;border-collapse:collapse;margin:12px 0}";
  h +=
    "td,th{padding:6px 12px;border:1px solid #ddd;text-align:left;font-size:0.85rem}";
  h += "td:first-child{font-weight:600;width:180px;background:#f5f5f5}";
  h += "code{font-size:0.75rem;word-break:break-all}";
  h +=
    ".section{margin-top:20px;font-weight:700;font-size:0.9rem;color:#6C5CE7}";
  h +=
    ".footer{margin-top:30px;font-size:0.75rem;color:#888;border-top:1px solid #ddd;padding-top:8px}</style></head><body>";
  h += "<h1>RedoSan Authenticity - C2PA Report</h1>";
  h += "<table>";
  h += "<tr><td>File</td><td>" + escHtml(r.file) + "</td></tr>";
  h +=
    "<tr><td>Active Manifest</td><td><code>" +
    escHtml(r.activeLabel) +
    "</code></td></tr>";
  if (m.title) h += "<tr><td>Title</td><td>" + escHtml(m.title) + "</td></tr>";
  if (m.format)
    h += "<tr><td>Format</td><td>" + escHtml(m.format) + "</td></tr>";
  if (m.claim_generator)
    h +=
      "<tr><td>Claim Generator</td><td>" +
      escHtml(m.claim_generator) +
      "</td></tr>";
  if (m.instance_id)
    h +=
      "<tr><td>Instance ID</td><td><code>" +
      escHtml(m.instance_id) +
      "</code></td></tr>";
  h +=
    "<tr><td>Validation</td><td>" +
    escHtml(r.manifestStore.validation_state || "unknown") +
    "</td></tr>";
  h += "</table>";
  if (m.claim_generator_info && m.claim_generator_info.length) {
    h += '<div class="section">Generator Info</div><table>';
    m.claim_generator_info.forEach(function (info) {
      h +=
        "<tr><td>" +
        escHtml(info.name || "") +
        "</td><td>v" +
        escHtml(info.version || "") +
        "</td></tr>";
    });
    h += "</table>";
  }
  var actions = (m.assertions || []).filter(function (a) {
    return a.label === "c2pa.actions";
  });
  if (actions.length) {
    h += '<div class="section">Actions</div><table>';
    actions.forEach(function (a) {
      const items = Array.isArray(a.data)
        ? a.data
        : a.data && a.data.actions
          ? a.data.actions
          : [a.data];
      items.forEach(function (act) {
        h +=
          "<tr><td>" +
          escHtml(act.action || "unknown") +
          "</td><td>" +
          (act.when ? escHtml(act.when) : "") +
          "</td></tr>";
      });
    });
    h += "</table>";
  }
  if (m.signature_info) {
    h += '<div class="section">Signature</div><table>';
    if (m.signature_info.issuer)
      h +=
        "<tr><td>Issuer</td><td>" +
        escHtml(m.signature_info.issuer) +
        "</td></tr>";
    if (m.signature_info.time)
      h +=
        "<tr><td>Signed</td><td>" +
        escHtml(m.signature_info.time) +
        "</td></tr>";
    h += "</table>";
  }
  if (m.ingredients && m.ingredients.length) {
    h += '<div class="section">Ingredients</div><table>';
    m.ingredients.forEach(function (ing) {
      h +=
        "<tr><td>" +
        escHtml(ing.title || ing.instance_id || "Unnamed") +
        "</td><td>" +
        escHtml(ing.relationship || "") +
        "</td></tr>";
    });
    h += "</table>";
  }
  h +=
    '<div class="footer">Generated by RedoSan Authenticity</div></body></html>';
  return h;
}

/* c8 ignore start */
window.handleC2paVerify = async function () {
  const fileInput = document.getElementById("c2pa-verify-file");
  const output = document.getElementById("c2pa-verify-output");
  const spinner = document.getElementById("c2pa-verify-spinner");
  const resultDiv = document.getElementById("c2pa-verify-result");

  const file = fileInput.files[0];
  if (!file) {
    alert(__("shared.select_file", "Please select a file"));
    return;
  }

  output.innerHTML = "";
  spinner.style.display = "block";
  resultDiv.style.display = "none";

  try {
    const c2pa = await getC2pa();
    const reader = await createVerifiedC2paReader(
      c2pa,
      file,
      "Reader timed out — file may be too large",
    );

    if (!reader) {
      output.innerHTML =
        '<div class="c2pa-no-data"><strong>' +
        __("c2pa.no_data_found", "No C2PA data found") +
        "</strong><p>" +
        __(
          "c2pa.no_data_desc_alt",
          "This file has no C2PA provenance metadata.",
        ) +
        "</p></div>";
      spinner.style.display = "none";
      resultDiv.style.display = "block";
      return;
    }

    const manifestStore = await withTimeout(
      reader.manifestStore(),
      15_000,
      "Manifest read timed out",
    );
    await reader.free();

    if (!manifestStore || !manifestStore.manifests) {
      output.innerHTML =
        '<div class="c2pa-no-data"><strong>' +
        __("c2pa.no_manifests", "No manifests found") +
        "</strong></div>";
      spinner.style.display = "none";
      resultDiv.style.display = "block";
      return;
    }

    const state = manifestStore.validation_state;
    const statusList = manifestStore.validation_status || [];
    const results = manifestStore.validation_results;
    const activeLabel =
      manifestStore.active_manifest || Object.keys(manifestStore.manifests)[0];
    const manifest = manifestStore.manifests[activeLabel];

    const stateLabel =
      state === "ok"
        ? __("c2pa.verified", "Verified")
        : state === "Trusted"
          ? __("c2pa.trusted", "Trusted")
          : state || __("c2pa.unknown", "Unknown");
    const isGood = state === "ok" || state === "Trusted";

    let html = `<div class="c2pa-verify-result ${
      isGood ? "c2pa-verified" : "c2pa-unverified"
    }">`;

    html += isGood
      ? '<div class="c2pa-verify-icon">✓</div><strong>' +
        escHtml(stateLabel) +
        "</strong>"
      : '<div class="c2pa-verify-icon c2pa-verify-icon-warn">!</div><strong>' +
        escHtml(stateLabel) +
        "</strong>";

    const am = results?.activeManifest;
    if (am) {
      const total =
        (am.success?.length || 0) +
        (am.informational?.length || 0) +
        (am.failure?.length || 0);
      html += `<div class="c2pa-validation-summary">${total} checks · ${
        am.success?.length || 0
      } passed`;
      if (am.failure?.length) html += `, ${am.failure.length} failed`;
      if (am.informational?.length) html += `, ${am.informational.length} info`;
      html += "</div>";

      for (const [cat, items] of Object.entries(am)) {
        if (!items || !items.length) continue;
        html += `<div class="c2pa-validation-category"><strong>${escHtml(
          cat,
        )}</strong></div>`;
        html += '<ul class="c2pa-validation-list">';
        for (const item of items) {
          html += `<li><code>${escHtml(item.code || "")}</code>${
            item.explanation ? ` — ${escHtml(item.explanation)}` : ""
          }</li>`;
        }
        html += "</ul>";
      }
    } else if (statusList.length) {
      html +=
        '<ul class="c2pa-validation-list">' +
        statusList
          .map((s) => {
            const code = s.code || JSON.stringify(s);
            return "<li><code>" + escHtml(code) + "</code></li>";
          })
          .join("") +
        "</ul>";
    }

    html += `<p>Claim: ${escHtml(
      manifest.title || __("c2pa.untitled", "Untitled"),
    )}</p>`;
    html += `<p>Generator: ${escHtml(
      manifest.claim_generator || __("c2pa.unknown_gen", "Unknown"),
    )}</p>`;
    if (manifest.claim_generator_info && manifest.claim_generator_info.length) {
      const genInfo = manifest.claim_generator_info[0];
      html += `<p>Software: ${escHtml(genInfo.name || "")} ${
        genInfo.version || ""
      }</p>`;
    }
    if (manifest.signature_info && manifest.signature_info.issuer) {
      html += `<p>Signed by: ${escHtml(manifest.signature_info.issuer)}</p>`;
    }
    html +=
      "<p><a href=\"#\" onclick=\"showPage('c2pa');switchC2paTab('read');return false;\">" +
      __("c2pa.view_details", "View Full Details") +
      "</a></p>";

    html += "</div>";
    output.innerHTML = html;
    spinner.style.display = "none";
    resultDiv.style.display = "block";
  } catch (error) {
    output.innerHTML = `<div class="c2pa-error"><strong>${__(
      "c2pa.error_label",
      "Error:",
    )}</strong> ${escHtml(error.message)}</div>`;
    spinner.style.display = "none";
    resultDiv.style.display = "block";
  }
};

// Signal that the C2PA module has loaded (imports resolved, handlers attached)
window.__c2paReady = true;
/* c8 ignore stop */
