# RedoSan Authenticity — Preliminary Engineering Findings Register

**Audit branch:** `engineering/comprehensive-audit-and-hardening`  
**Baseline:** `main` at `22cb00968caf1deab4b3ed97167401ebdcf5876e`  
**Status:** Preliminary static review. Findings are evidence-led candidates, not a claim that every issue is exploitable. No application code has been modified as part of this audit.

## Severity and confidence conventions

- **Critical / High / Medium / Low / Informational** describe potential impact, not exploit proof.
- Confidence is **High** when the behavior is directly visible in source/config; exploitability may still be conditional.
- Dynamic validation, independent conformance testing, and scientific benchmarks are explicitly marked **NOT RUN** until performed.

## Prioritized findings

### F-001 — Browser and CLI ship a reusable C2PA test private key
- **Priority:** High (authenticity/trust integrity); **confidence:** High.
- **Affected paths:** `C2PA/c2pa.js`; `cli/commands/c2pa.js`.
- **Evidence:** Browser signing imports a private PKCS#8 key embedded in shipped JavaScript. CLI signing uses a corresponding embedded private key and test certificate chain. The certificate text identifies the chain as test-only.
- **Impact:** Anyone with access to the distributed source/client can extract and reuse the signing key. The signature cannot establish an exclusive RedoSan creator identity or a trusted production signer.
- **Limit:** This does not by itself demonstrate compromise of a secret external production key; the key is already public/test material.
- **Recommended direction:** Remove any identity/trust claim from this signer. Decide between (a) user-owned signing credentials, (b) remote/HSM-backed signer with a real trust model, or (c) explicit demo-only signing. Never embed a production private key in browser or distributed CLI code.
- **Validation:** Static source inspection PASS; production credential and trust-list integration NOT RUN.

### F-002 — C2PA reader disables trust and post-read verification while UI presents positive status
- **Priority:** High; **confidence:** High.
- **Affected path:** `C2PA/c2pa.js` (reader call sites around lines 647 and 1689, subject to line drift).
- **Evidence:** Reader options set `verifyTrust: false` and `verifyAfterReading: false`; the UI maps `validation_state === "ok"` to a positive “Verified” label.
- **Impact:** Users may interpret a structural/read result as a trusted, validated provenance statement. C2PA distinguishes well-formed, valid, and trusted manifests; trust in a signer is a separate decision from parsing or signature presence.
- **Recommended direction:** Define explicit states and wording for manifest presence, structural validity, signature/content-binding validity, credential trust, and provenance assertions. Enable standards-compliant verification with an intentional trust-anchor/offline policy; do not merely flip flags without testing all expected inputs.
- **References:** C2PA 2.5 validator flow and validation states: https://spec.c2pa.org/specifications/specifications/2.5/specs/C2PA_Specification ; current c2pa-python verify settings note that disabling trust verification makes verification non-compliant: https://github.com/contentauth/c2pa-python/blob/main/docs/context-settings.md
- **Validation:** Static options/UI inspection PASS; signed fixture matrix and trust-list integration NOT RUN.

### F-003 — CLI C2PA output appears to be a proprietary JSON signature container, not a C2PA Manifest Store
- **Priority:** High (standards/product correctness); **confidence:** High for observed implementation, independent conformance result NOT RUN.
- **Affected path:** `cli/commands/c2pa.js`.
- **Evidence:** `genC2PAManifest()` constructs a custom JSON object with fields such as `version`, `generated_at`, `signature_info`, `credentials`, and `file`; the command signs JSON bytes and embeds the JSON in JPEG APP11 / PNG `caBX`. The reader parses this payload as JSON and verifies its custom signature with the embedded test certificate.
- **Impact:** A container marker/chunk does not alone make the payload a C2PA Manifest Store. A user may be told they created or verified C2PA when the code has only generated/checked a project-specific structure.
- **Recommended direction:** Use the maintained official C2PA SDK for manifest creation and validation, or rename/document this as a proprietary experimental format and avoid C2PA-conformance claims. Add independent c2patool/conformance-tool validation for fixtures.
- **References:** C2PA 2.5 manifest packaging and validator requirements: https://spec.c2pa.org/specifications/specifications/2.5/specs/C2PA_Specification
- **Validation:** Static source inspection PASS; independent validator/conformance-tool test NOT RUN.

### F-004 — Voice calibration artifact is a bootstrap, not a representative biometric evaluation
- **Priority:** High (scientific validity); **confidence:** High.
- **Affected paths:** `Voice_Biometric/calibration/calibration_manifest.json`; `Voice_Biometric/calibration/calibration_version.json`.
- **Evidence:** Manifest records `nGenuine=2`, `nImpostor=1`, describes EER/minDCF as degenerate, and says the labelled dev set has not shipped. Version metadata identifies a bootstrap generation and a future regeneration workflow.
- **Impact:** This data cannot support reliable population-level FAR/FRR, EER, or deployment-threshold claims.
- **Recommended direction:** Do not change thresholds based on this bootstrap. Create a consented/licensed, speaker-disjoint benchmark with adequate genuine/impostor trials; report confidence intervals and operating points; document demographic/recording-condition limitations.
- **Validation:** Artifact review PASS; representative benchmark NOT RUN.

### F-005 — Face WebAuthn challenge generator has a non-CSPRNG fallback
- **Priority:** Medium (conditional); **confidence:** High for code path, low-to-medium for reachability in real WebAuthn-capable browsers.
- **Affected path:** `Face_Biometric/face_webauthn.js` (`randomChallenge`, around line 128).
- **Evidence:** If `crypto.getRandomValues` is unavailable, challenge bytes are generated with `Math.random()`. The browser UI calls `FaceWebauthn.register()` directly, and the module locally generates the challenge; no server-side challenge issuance/consumption or server-side assertion verification was identified in the inspected Face UI/module flow. The test suite explicitly asserts the Math.random fallback.
- **Impact:** WebAuthn requires the Relying Party to generate unpredictable challenges in a trusted environment and verify that the returned challenge matches. A browser-generated fallback is not a secure Relying Party challenge service. In a fully local/offline product, passkey possession may still be useful as a local gate, but it must not be represented as server-authenticated identity or a remotely verified second factor.
- **Reachability caveat:** Secure-context browsers that expose WebAuthn normally also expose WebCrypto, so the Math.random branch may be difficult to reach in ordinary supported browsers. This does not remove the architectural concern about who generates and validates the challenge.
- **Recommended direction:** Fail closed if CSPRNG is unavailable. Decide whether this feature is explicitly a local-device lock or a server-backed RP ceremony. For the latter, generate and store one-time challenges server-side and verify attestation/assertion signatures, origin, RP ID, challenge, and user presence/verification on the trusted backend. Update UI wording to match the actual security boundary.
- **Reference:** W3C WebAuthn Level 3 requires RP-generated randomized challenges in a trusted environment and challenge matching: https://www.w3.org/TR/webauthn-3/
- **Validation:** Static inspection PASS; browser integration/reachability test NOT RUN.

### F-006 — Face encryption salt/IV and fuzzy-secret generation also have Math.random fallbacks
- **Priority:** Medium (conditional); **confidence:** High for code path.
- **Affected paths:** `Face_Biometric/face_crypto.js` (`generateSalt`); `Face_Biometric/face_fuzzy.js` (`randomBytes`).
- **Evidence:** Both use `Math.random()` if WebCrypto random values are unavailable. FaceCrypto uses the returned bytes for PBKDF2 salt and AES-GCM IV; FaceFuzzy uses random bytes for a secret. Voice crypto provides an internal contrasting pattern by failing closed when CSPRNG is unavailable.
- **Impact:** Weak or repeated AES-GCM IVs can compromise confidentiality/authenticity; weak salts/secrets reduce the security of derived biometric material.
- **Reachability caveat:** `deriveKey` also requires `crypto.subtle`, so the exact runtime condition for FaceCrypto's fallback needs testing; do not classify it as a universally reachable exploit.
- **Recommended direction:** Require `crypto.getRandomValues` and fail closed. Validate lengths and envelope KDF parameters before expensive derivation; add tests for unavailable/throwing RNG and malformed envelope parameters.
- **Validation:** Static inspection PASS; runtime fault-injection tests NOT RUN.

### F-007 — Tauri CSP permits inline style and script attributes
- **Priority:** Low / defense-in-depth pending source-to-sink proof; **confidence:** High for configuration.
- **Affected path:** `src-tauri/tauri.conf.json`.
- **Evidence:** CSP includes `style-src 'unsafe-inline'`, `style-src-attr 'unsafe-inline'`, and `script-src-attr 'unsafe-inline'`.
- **Impact:** Broadens the impact of an injection flaw if one exists. This is not itself proof of XSS.
- **Recommended direction:** Inventory actual inline style/script-attribute usage, migrate to external scripts/nonces/hashes where supported, then tighten CSP and run WebView acceptance tests.
- **Validation:** Config inspection PASS; CSP compatibility and injection tests NOT RUN.

### F-008 — CI E2E tests do not run on pull_request events
- **Priority:** Medium (quality gate); **confidence:** High.
- **Affected path:** `.github/workflows/ci.yml`.
- **Evidence:** E2E job is gated to push events; Playwright browser installation failure is swallowed with an echo fallback.
- **Impact:** PRs may merge without the E2E coverage expected from a complete CI gate; install failures may be reported later/less clearly.
- **Recommended direction:** Run E2E on PRs with an appropriate cost/label strategy, cache browsers, and fail clearly on required browser-install failures. Keep optional skips explicit and visible.
- **Validation:** Workflow static inspection PASS; workflow execution on this audit branch NOT RUN.

### F-009 — Desktop CI does not establish a full Tauri binary build
- **Priority:** Medium (release assurance); **confidence:** High from project docs/workflow review.
- **Affected paths:** `CONTRIBUTING.md`, Tauri-related workflows.
- **Evidence:** Current documented CI checks desktop asset preparation rather than building the native binary; release workflows need separate confirmation.
- **Impact:** Green general CI does not prove Windows installer packaging or runtime behavior.
- **Recommended direction:** Add or document a Windows build job for PR validation, plus a release acceptance checklist for installer launch, save dialog, CSP, and permissions.
- **Validation:** Documentation/workflow inspection PASS; native Windows build/run NOT RUN in this audit session.

## Positive controls observed

- Tauri capability configuration is comparatively narrow: main window only; no broad filesystem, shell, dialog, or HTTP plugin permissions are granted through the listed capability.
- Native `save_result_file` uses an OS Save dialog and writes only after the user selects a destination.
- C2PA UI/report code contains escaping helpers for some manifest-derived strings; the DOM review must still complete source-to-sink tracing.
- Voice crypto uses a fail-closed CSPRNG pattern that can guide Face remediation.

## Validation ledger

| Check | Status | Evidence |
|---|---|---|
| Recursive repository tree inventory | PASS | 857 entries; not truncated |
| Static workflow/config review | PASS | CI, CodeQL, Tauri config/capabilities inspected |
| Static C2PA/Face/Voice source review | PASS | Relevant files fetched from audit branch |
| Local unit/integration test suite | NOT RUN | No checked-out project runtime/toolchain available in this session |
| GitHub Actions on audit branch | NOT RUN | No audit-branch PR/push workflow run captured |
| Native Windows Tauri build and launch | NOT RUN | Requires Windows runner/device execution |
| Independent C2PA conformance validation | NOT RUN | No validator run against generated fixtures |
| Face/Voice biometric benchmark | NOT RUN | No representative consented/licensed dataset supplied |
| WebAuthn browser integration/fault injection | NOT RUN | No browser test environment executed |

## Remediation order proposal (not yet applied)

1. Correct C2PA result semantics and remove misleading “Verified” state when trust/validation is disabled.
2. Replace or clearly demote the test signer; settle the product signing identity model.
3. Replace custom CLI JSON signing with a genuine SDK-backed C2PA path or relabel it proprietary.
4. Fail closed for Face CSPRNG fallbacks and update tests.
5. Label Voice calibration as bootstrap-only in user-facing surfaces and block unsupported accuracy claims.
6. Strengthen PR E2E and Windows desktop build gates.
7. Tighten CSP only after inline-use inventory and compatibility tests.

## Audit limitations

This register is a static review based on repository source/config and cited standards. It is not a penetration test, formal cryptographic review, C2PA certification, or scientific biometric validation. Any unrun item remains unverified.

### F-010 — Face passkey enrollment can report protection even when template sealing fails or is unavailable
- **Priority:** High (security-state accuracy); **confidence:** High for the UI control flow.
- **Affected paths:** `Face_Biometric/face_ui.js` (`handlePasskeyRegister`, around lines 628–695); `Face_Biometric/face_registry.js` (`_sealFace`, `sealAllPlaintext`).
- **Evidence:** UI explicitly falls back to storing the passkey credential reference in plaintext if PRF is unavailable or PRF encryption fails. It also catches errors from `sealAllPlaintext()`, logs that automatic template encryption was skipped, then continues to display “Passkey saved — this registry is now protected by a second factor.” Registry `_sealFace()` intentionally returns plaintext fields when no vault key is present.
- **Impact:** User-facing status can claim biometric templates are protected even when they remain plaintext in IndexedDB. This is a security-state mismatch and may lead users to rely on protection that is not active.
- **Recommended direction:** Model protection state explicitly (PRF-backed encrypted / passkey registered but templates plaintext / sealing failed / locked). Do not show “protected” unless every stored template is confirmed encrypted and decryptable with the current vault key. Offer a clear warning and recovery path; consider transactional sealing/rollback so partial conversion cannot silently leave mixed states.
- **Validation:** Static control-flow inspection PASS; IndexedDB fault-injection and browser persistence/reload tests NOT RUN.

### F-011 — CLI validation reads entire files without an explicit size ceiling in the shared validator
- **Priority:** Medium (resource exhaustion; context-dependent); **confidence:** High for inspected function.
- **Affected path:** `cli/utils.js` (`validateFile`).
- **Evidence:** `validateFile()` calls `fs.readFileSync(absPath)` for the complete file and performs subsequent content/structure checks; several commands then call `readFileBytes()` again. No size limit is enforced inside this shared validator. Browser upload validation does impose a 200 MiB ceiling in `Style/shared_validation.js`.
- **Impact:** Processing an unexpectedly large or sparse local file can consume substantial memory/CPU, especially where the command reads the bytes again or decodes the image. Since this is a local CLI input, the threat depends on whether the file is user-selected/trusted; it is not equivalent to a remotely exploitable server upload.
- **Recommended direction:** Define per-format/per-command maximum byte sizes and decoded dimensions/pixel limits; use stat before reading, avoid duplicate full-buffer reads, and make any explicit override conspicuous. For archive/document formats, include decompressed-size and entry-count limits.
- **Validation:** Static inspection PASS; large-file stress tests and memory profiling NOT RUN.
