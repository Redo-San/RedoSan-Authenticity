# RedoSan Authenticity — Preliminary Engineering Findings Register

**Audit branch:** `engineering/comprehensive-audit-and-hardening`
**Baseline:** `main` at `22cb00968caf1deab4b3ed97167401ebdcf5876e`
**Status:** Evidence-led engineering audit with targeted remediation staged on the audit branch. Findings distinguish confirmed implementation behavior from demonstrated exploitability. No changes have been applied to `main`; PR #674 remains unmerged pending approval.

## Severity and confidence conventions

- **Critical / High / Medium / Low / Informational** describe potential impact, not exploit proof.
- Confidence is **High** when the behavior is directly visible in source/config; exploitability may still be conditional.
- Dynamic validation, independent conformance testing, and scientific benchmarks are explicitly marked **NOT RUN** until performed.

## Prioritized findings

### F-001 — Browser C2PA signer is a publicly embedded test credential

- **Priority:** Medium (trust/identity semantics); **confidence:** High.
- **Affected path:** C2PA/c2pa.js and Style/pages/c2pa/index.html. The former CLI test credential has been removed with the non-conformant CLI signer.
- **Evidence:** Browser signing still imports a private PKCS#8 key embedded in shipped JavaScript. The accompanying certificate chain explicitly identifies itself as test-only. The browser UI now states that the key is public in source and the signer does not establish authorship or trusted production identity.
- **Impact:** Anyone can reproduce signatures under the same test signer. This is acceptable only as a demonstration credential; it cannot identify an exclusive RedoSan creator or establish a trusted production signer.
- **Remediation:** Removed the duplicate CLI embedded key and disabled the CLI's non-conformant signing/verification path. Browser signing remains explicitly demo-only. Production identity requires user-owned credentials or a remote/HSM-backed signer integrated with an accepted trust model.
- **Validation:** Static source review PASS; test-certificate trust behavior in a browser integration fixture and production trust-list integration NOT RUN.

### F-002 — C2PA reader disables trust and post-read verification while UI presents positive status

- **Priority:** High; **confidence:** High.
- **Affected path:** C2PA/c2pa.js (browser read and verify handlers).
- **Evidence:** Both Reader call sites previously set verifyTrust:false and verifyAfterReading:false. The C2PA settings reference states that trust verification is required by the specification; disabling verifyAfterReading risks reading an invalid manifest. The UI previously gave both legacy "ok" and Trusted states a success badge, conflating cryptographic validity with signer trust.
- **Remediation implemented on the audit branch:** Both Reader paths now share an immutable policy with verifyTrust:true and verifyAfterReading:true. Only Trusted receives a success badge. Valid (and legacy "ok") is neutral and explicitly communicates that integrity checks passed but signer trust was not established; Invalid is shown as a warning. Removed the unconditional __testCert marker and its warning block; the previous read handler set it for every manifest, so it was not a reliable certificate indicator.
- **Residual:** The bundled test signer is intentionally not a production trust anchor; its expected Valid-versus-Trusted result must be confirmed in a browser integration fixture using the pinned c2pa-web 0.8.1 runtime. The default trust-list configuration and offline behavior still need acceptance testing.
- **References:** C2PA Settings reference: https://opensource.contentauthenticity.org/docs/manifest/json-ref/settings-schema/ ; ValidationState definitions: https://docs.rs/c2pa/latest/c2pa/validation_results/enum.ValidationState.html
- **Validation:** Regression tests added for required settings and Valid/Trusted/Invalid UI semantics; execution pending GitHub Actions. Browser integration with trusted and untrusted certificate fixtures remains NOT RUN.

### F-003 — CLI C2PA output was a proprietary JSON signature container, not a C2PA Manifest Store

- **Priority:** High (standards/product correctness); **confidence:** High for observed implementation.
- **Affected path:** cli/commands/c2pa.js, cli/index.js, and README CLI documentation.
- **Evidence:** The retired writer constructed a custom JSON object with fields such as version, generated_at, signature_info, credentials, and file; it signed those JSON bytes and embedded them in JPEG APP11 / PNG caBX. The retired reader parsed JSON and the retired verifier checked the custom signature. A valid-looking marker/chunk does not establish a conformant JUMBF Manifest Store.
- **Impact:** Users could be told they created or verified C2PA when the code only generated/checked a project-specific structure.
- **Remediation implemented:** Removed the embedded CLI test private key, proprietary writer, and custom signature verifier. CLI sign/verify now fail closed and explain that official Node SDK integration is required. CLI read is limited to payload-marker inspection and labels legacy JSON separately; reports explicitly state C2PA validation was NOT_PERFORMED and conformance was NOT_ESTABLISHED.
- **Residual:** Standards-based CLI signing and verification are temporarily unavailable until the official C2PA Node SDK is integrated with supported Node/platform versions and user-controlled signing credentials. Browser signing remains demo-only with the embedded test credential.
- **References:** C2PA 2.5 manifest packaging and validator requirements: https://spec.c2pa.org/specifications/specifications/2.5/specs/C2PA_Specification
- **Validation:** Regression tests added for disabled sign/verify and non-validating payload inspection; execution pending GitHub Actions. Independent c2patool conformance testing remains NOT RUN.

### F-004 — Voice calibration artifact is a bootstrap, not a representative biometric evaluation

- **Priority:** High (scientific validity); **confidence:** High.
- **Affected paths:** `Voice_Biometric/calibration/calibration_manifest.json`; `Voice_Biometric/calibration/calibration_version.json`.
- **Evidence:** Manifest records `nGenuine=2`, `nImpostor=1`, describes EER/minDCF as degenerate, and says the labelled dev set has not shipped. Version metadata identifies a bootstrap generation and a future regeneration workflow.
- **Impact:** This data cannot support reliable population-level FAR/FRR, EER, or deployment-threshold claims.
- **Recommended direction:** Do not change thresholds based on this bootstrap. Create a consented/licensed, speaker-disjoint benchmark with adequate genuine/impostor trials; report confidence intervals and operating points; document demographic/recording-condition limitations.
- **Validation:** Artifact review PASS; representative benchmark NOT RUN.

### F-005 — Face WebAuthn challenge generation is local-only; insecure RNG fallback removed in the audit branch

- **Priority:** Medium (security-boundary limitation); **confidence:** High.
- **Affected path:** `Face_Biometric/face_webauthn.js` (`randomChallenge`).
- **Evidence:** The challenge is generated in the browser module and the inspected Face UI flow did not establish server-side challenge issuance, consumption, or assertion verification. The prior `Math.random()` fallback has been removed in this branch; challenge generation now throws if `crypto.getRandomValues` is unavailable or fails, and tests assert fail-closed behavior.
- **Impact:** The client-side challenge can support a local-device gate, but does not by itself establish a trusted server-side WebAuthn Relying Party ceremony or remotely verified identity.
- **Recommended direction:** Preserve fail-closed CSPRNG behavior. Decide whether this feature is explicitly a local-device lock or a server-backed RP ceremony. For the latter, generate and store one-time challenges server-side and verify attestation/assertion signatures, origin, RP ID, challenge, and user presence/verification on the trusted backend. Keep UI wording aligned with the actual security boundary.
- **Reference:** W3C WebAuthn Level 3 requires RP-generated randomized challenges in a trusted environment and challenge matching: <https://www.w3.org/TR/webauthn-3/>
- **Validation:** Source/test changes staged; focused tests NOT RUN locally (no checked-out runtime). Audit-branch CI validation pending.

### F-006 — Face encryption salts/IVs and fuzzy secrets now fail closed without CSPRNG

- **Priority:** Remediation implemented in branch; residual design review remains; **confidence:** High.
- **Affected paths:** `Face_Biometric/face_crypto.js` (`generateSalt`); `Face_Biometric/face_fuzzy.js` (`randomBytes`).
- **Evidence:** The prior `Math.random()` fallbacks have been removed. Both functions now require `crypto.getRandomValues` and propagate RNG failures rather than silently downgrading. Tests have been changed to assert unavailable-RNG rejection and propagation of injected RNG errors.
- **Impact:** This removes the insecure downgrade path for PBKDF2 salts, AES-GCM IVs, and fuzzy-secret bytes. It does not independently validate the broader biometric protection construction or key lifecycle.
- **Recommended direction:** Keep the fail-closed behavior. Separately validate input lengths, envelope KDF parameters, key lifecycle, and the fuzzy-commitment construction before making production-grade biometric-protection claims.
- **Validation:** Source/test changes staged; runtime fault-injection tests NOT RUN locally (no checked-out runtime). Audit-branch CI validation pending.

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
- **Remediation staged:** Passkey activation now preflights every existing PRF-encrypted row with the proposed key before mutation, encrypts all plaintext rows into a staged snapshot, authenticates each newly produced envelope, and commits the face rows plus the passkey metadata in one IndexedDB transaction. A key mismatch or encryption failure leaves the existing records and stored passkey reference unchanged. _sealFace() now fails closed if a vault key is present but the PRF encryption module is unavailable. The UI reports full protection only after atomic activation; PRF-unavailable fallback is explicitly labelled as not protecting stored templates.
- **Residual:** When PRF is unavailable, ordinary face registration can still use the documented plaintext storage fallback. The UI warns that templates are not protected by the passkey. Product policy should decide whether to disable biometric storage entirely on such devices.
- **Validation:** Atomic activation, wrong-key preflight, mid-batch encryption failure, and status regressions added; CI and real-browser IndexedDB reload/fault-injection PENDING.

### F-011 — CLI validation reads entire files without an explicit size ceiling in the shared validator

- **Priority:** Medium (resource exhaustion; context-dependent); **confidence:** High for inspected function.
- **Affected path:** `cli/utils.js` (`validateFile`).
- **Evidence:** `validateFile()` first reads a 64-byte prefix only for extensionless dangerous-magic detection, but then unconditionally executes `fs.readFileSync(absPath)` to load the entire file for magic/content/structure checks. The shared validator itself has no file-size ceiling. Browser upload validation separately rejects files above 200 MiB in `Style/shared_validation.js`.
- **Impact:** A very large or sparse local file can allocate a correspondingly large Buffer and incur CPU costs in content/structure checks. Several command paths subsequently load the same input again (e.g. C2PA command calls `validateFile()`, then `doSign()` calls `readFileBytes()`). This is a local CLI resource-exhaustion/hardening concern, not a demonstrated remote attack.
- **Recommended direction:** Add a documented per-command size ceiling before reading; pass already-read bytes through validation to avoid duplicate full-buffer allocations; add decoded image dimension/pixel ceilings and archive decompressed-size/entry-count limits. Keep overrides explicit and bounded.
- **Validation:** Static inspection PASS; large-file stress tests and memory profiling NOT RUN.

### F-012 — Face RNG tests now enforce fail-closed behavior

- **Priority:** Remediation implemented in branch; **confidence:** High.
- **Affected paths:** `cli/tests/face_webauthn_test.js`, `cli/tests/face_crypto_test.js`, `cli/tests/face_fuzzy_test.js`.
- **Evidence:** Tests no longer require a `Math.random()` downgrade. They now assert that unavailable WebCrypto causes a clear error and that exceptions thrown by `getRandomValues` propagate to the caller.
- **Impact:** The regression contract now protects fail-closed behavior rather than preserving an insecure fallback.
- **Validation:** Test changes staged; execution NOT RUN locally. Audit-branch CI validation pending.

### F-013 — Main web CSP broadly permits inline/eval/blob script execution

- **Priority:** Medium (defense-in-depth); **confidence:** High for policy configuration.
- **Affected path:** `index.html` CSP meta policy; also review Tauri `src-tauri/tauri.conf.json` policy.
- **Evidence:** Main web policy includes `'unsafe-inline'`, `'unsafe-eval'`, and `blob:` in `script-src`, alongside third-party script hosts. Tauri policy separately permits inline style and script attributes.
- **Impact:** Reduces CSP's ability to mitigate DOM/script injection if a separate injection flaw or compromised dependency is present. The policy itself does not prove an exploitable XSS.
- **Recommended direction:** Inventory inline scripts and eval-dependent libraries, migrate to external scripts/nonces/hashes or trusted script loading, remove eval/blob allowances where not required, and constrain third-party scripts with integrity/version pinning where feasible. Validate browser and Tauri runtime behavior before tightening.
- **Validation:** Static policy inspection PASS; CSP violation reporting and runtime compatibility tests NOT RUN.

## DOM source-to-sink review — current conclusion

- Reviewed representative `innerHTML` sinks in `Forensic/forensic.js`, `Style/search.js`, `Style/simplified_helpers.js`, `Watermark/watermark.js`, `C2PA/c2pa.js`, `Style/simplified_renderers.js`, and `Style/i18n.js`.
- Positive controls: Forensic filenames/signals are escaped; search query/title/snippet/page attributes are escaped; simple upload filenames are escaped; extracted watermark file contents are escaped before being placed inside `<pre>`; C2PA manifest/assertion/action/ingredient values are generally escaped and icon URLs are filtered; i18n uses `textContent` for ordinary translation keys and a constrained sanitizer for four rich-text keys.
- No directly exploitable DOM XSS was confirmed in these reviewed code paths. This is not a whole-repository proof: the custom i18n sanitizer is not a general-purpose HTML sanitizer and should only process trusted, repository-shipped translation strings. Do not reuse it for user-supplied or remotely sourced HTML.
- MPA router fetches page HTML from its route URL, validates page names against a restricted identifier pattern, and swaps a parsed page section. Full origin/path normalization and script/style URL allowlisting remain part of the unfinished review.

### F-014 — VoiceEngine calls asynchronous template protection synchronously and omits its required secret

- **Priority:** High (core VoiceEngine registration/verification correctness); **confidence:** High.
- **Affected paths:** `Voice_Biometric/voice_engine.js` (`register` around lines 550–560; `verifyAgainstRegistry` around lines 660–670); `Voice_Biometric/voice_template_protection.js`.
- **Evidence:** The production `VoiceTemplateProtection.generate(descriptor, secret, opts)` is declared `async` and rejects when the required non-empty `secret` argument is absent. VoiceEngine calls `this._templateProtection.generate(emb)` in both registration and verification without `await` and without the required secret. It then reads `.code`, `.bits`, and other properties from the returned Promise as if it were a synchronous result.
- **Impact:** With the actual production implementation, registration receives a Promise rather than a template; the registry's `add()` rejects because `template.code` is absent (or an incomplete report is produced if no registry is configured). Verification similarly passes an undefined query to the registry. The public VoiceEngine API is therefore incompatible with its actual template-protection implementation.
- **Test gap:** `cli/tests/voice_engine_test.js` uses synchronous fake `generate: () => ({...})` implementations, so tests mask both the async mismatch and missing secret. They do not integrate the real `VoiceTemplateProtection`.
- **Recommended direction:** Define an explicit secret/key lifecycle in VoiceEngine (never silently generate an ephemeral secret that makes persisted templates unusable after reload); await `generate()` in register and verify; pass a deliberate secret/key provider; add integration tests using the real async implementation and persistence across engine reload.
- **Validation:** Direct source contract comparison PASS; runtime integration reproduction NOT RUN.

### F-015 — Voice template protection exposes a fast offline secret verifier and uses a non-cryptographic PRNG for keyed projections

- **Priority:** Medium / High pending secret entropy and threat model; **confidence:** High for implementation.
- **Affected paths:** `Voice_Biometric/voice_template_protection.js`; `Voice_Biometric/voice_registry.js`; `Voice_Biometric/voice_ui.js`.
- **Evidence:** `keyFingerprint(secret, salt)` stores `SHA-256(secret + ":" + salt)` directly in each IndexedDB template row. This is a fast, unsalted-per-user (default constant salt) verifier that permits offline guessing if the secret is low entropy. The transform derives a 128-bit seed via HKDF but expands projection signs with Xorshift128, a non-cryptographic PRNG. The UI currently generates a 16-character token with Math.random fallback and keeps it only in a module variable; VoiceEngine does not expose a secret provider.
- **Impact:** An attacker obtaining the local registry can test candidate secrets offline against the fingerprint; a weak secret may be recovered without interacting with the application. A non-cryptographic generator for secret-derived projection material requires cryptographic review; HKDF alone does not make a weak PRNG a CSPRNG.
- **Recommended direction:** Remove the fast secret verifier or replace it with a carefully designed keyed verifier with a unique random salt and appropriate password-hardening where human-memorable secrets are allowed; otherwise require high-entropy generated keys and protect key lifecycle. Replace Xorshift expansion with a standard cryptographic construction (e.g. HKDF-Expand output or HMAC-DRBG) after cryptographic review. Do not claim ISO/IEC 24745 compliance based solely on self-tests.
- **Validation:** Static implementation review PASS; offline-guessing proof-of-concept, cryptanalysis, and formal biometric template-protection review NOT RUN.

### F-016 — Voice anti-spoof model SHA-256 metadata is not enforced by default

- **Priority:** High (anti-spoof supply-chain integrity); **confidence:** High.
- **Affected path:** `Voice_Biometric/voice_antispoof.js`.
- **Evidence:** The `MODELS` registry defines a SHA-256 digest for each Hugging Face model artifact. In `load()`, however, `expected` is initialized only as `options.modelSha256 || null`, rather than falling back to `model.sha256`. The integrity check runs only when `expected` is truthy. The default model URLs resolve from mutable `main` branches.
- **Impact:** Default anti-spoof model downloads are not checked against the digests already recorded in the source. A changed upstream artifact or compromised delivery path could change PAD behavior without triggering the documented mismatch rejection.
- **Recommended direction:** Use the selected model registry's pinned digest by default; require an explicit digest for custom URLs; pin immutable Hugging Face revisions in addition to digest verification; add tests proving default loads reject altered bytes and custom URLs without a digest follow an explicit fail-closed or documented opt-in policy.
- **Validation:** Static dataflow inspection PASS; tampered-model runtime test NOT RUN.

### F-017 — Face model assets are fetched from a pinned package CDN path without per-file digest verification

- **Priority:** Medium (supply-chain hardening); **confidence:** High for observed loading configuration.
- **Affected path:** `Face_Biometric/face_engine.js`.
- **Evidence:** The default model base path is jsDelivr `@vladmandic/human@3.3.6/models/`; local Tauri assets are probed first, but no SHA-256 manifest or per-model digest verification is implemented in the FaceEngine loader.
- **Impact:** Exact package-version pinning reduces mutable-tag risk, but the app does not independently verify that downloaded model files match reviewed expected bytes. A CDN/package compromise or accidental asset drift could alter biometric inference.
- **Recommended direction:** Vendor and hash the exact model files for desktop/offline distributions; for web delivery, maintain a signed/hash-pinned model manifest and verify bytes before loading where feasible. Document update/review process for model changes.
- **Validation:** Static loader inspection PASS; model asset inventory/hash verification NOT RUN.

### F-018 — Per-consent retention duration is recorded but ignored by automatic purge

- **Priority:** Medium / High (privacy lifecycle); **confidence:** High.
- **Affected path:** `Voice_Biometric/voice_registry.js`.
- **Evidence:** `grantConsent(label, purpose, opts)` persists `row.retention = opts.retentionMs || VoiceRegistry.RETENTION_MS`. The automatic `_purgeExpired()` computes one global cutoff using `VoiceRegistry.RETENTION_MS` and never reads the consent row or its `retention` value.
- **Impact:** A shorter retention period explicitly recorded for a consent grant is not enforced; templates can remain until the global three-year window expires. This is a mismatch between recorded policy and actual deletion behavior.
- **Recommended direction:** Define retention semantics precisely (absolute from grant vs sliding from last interaction), read the matching consent row when purging, enforce the earliest applicable expiry, and test shorter/longer custom periods plus consent withdrawal and re-grant.
- **Validation:** Static control/dataflow inspection PASS; fake-clock retention integration tests NOT RUN.

### F-019 — Voice consent withdrawal and retention purge delete templates one-by-one without an atomic erasure transaction

- **Priority:** Medium (privacy deletion reliability); **confidence:** High.
- **Affected path:** `Voice_Biometric/voice_registry.js`.
- **Evidence:** `withdrawConsent()` marks the consent row withdrawn, then obtains templates and deletes each in a separate operation. `_purgeExpired()` similarly removes entries individually and catches failures to continue. A failure partway through can leave some templates persisted after consent is withdrawn or after a purge pass.
- **Impact:** The system can end in a partially erased state. The code does not currently expose a durable pending-erasure state or a reconciliation mechanism that proves all matching templates were removed.
- **Recommended direction:** Use a multi-store IndexedDB transaction for consent state and template deletion where feasible; for long-running purge, persist a deletion job/tombstone and retry until a postcondition query confirms zero matching templates. Surface incomplete deletion distinctly.
- **Validation:** Static control-flow inspection PASS; IndexedDB failure-injection and postcondition tests NOT RUN.

### F-020 — Face consent withdrawal reports successful deletion even when registry erasure fails

- **Priority:** High (privacy deletion assurance); **confidence:** High.
- **Affected path:** `Face_Biometric/face_ui.js` (`handleFaceConsentWithdraw`, around lines 1280–1320).
- **Evidence:** The handler clears the session consent record, calls `faceRegistry.clear()` inside a try/catch, and silently ignores any registry error. It then unconditionally displays “Consent withdrawn — stored biometric data deleted.” and re-renders the registry.
- **Impact:** If IndexedDB clearing fails (quota, blocked transaction, browser error, database unavailable), biometric records may remain stored while the UI claims they were deleted. This is a direct mismatch between the deletion postcondition and user-facing assurance.
- **Recommended direction:** Treat consent withdrawal and erasure as separate states; never display “deleted” until a postcondition check confirms the registry and metadata stores are empty. If deletion fails, keep collection disabled, show an explicit incomplete-erasure warning, persist a retry/tombstone where possible, and provide a retry action.
- **Remediation staged:** IDBStore.clear() clears both face records and registry metadata in one read/write transaction and resolves only after transaction completion. FaceRegistry.clear() resets the in-memory vault key even when deletion fails and checks the empty-registry/passkey postconditions. Consent withdrawal disables collection before attempting deletion and explicitly reports incomplete erasure rather than claiming success if the registry cannot be cleared.
- **Residual:** This confirms application-level IndexedDB deletion, not forensic overwrite of browser storage media. If browser storage is unavailable or the transaction aborts, the user must retry deletion.
- **Validation:** Metadata/key-clearing and UI failure-path tests added; CI and browser IndexedDB abort testing PENDING.

### F-021 — Face biometric backup defaults to exporting raw descriptors in plaintext

- **Priority:** High (biometric confidentiality); **confidence:** High.
- **Affected paths:** `Face_Biometric/face_registry.js` (`exportBackup`); `Face_Biometric/face_ui.js` (`handleFaceBackup`).
- **Evidence:** `handleFaceBackup()` reads the passphrase field but treats an empty value as `null`, then calls `exportBackup(null)`. In that mode, unencrypted registry rows are serialized with `label`, the numeric face `descriptor`, metadata, embedding version, and DID in cleartext. When a PRF-protected row is currently unlocked, the export path decrypts it and also writes the plaintext descriptor into the backup. The UI labels this operation “Backup exported” without a clear warning that the resulting file contains biometric templates unencrypted. The existing registry test explicitly expects plaintext export and checks the descriptor label.
- **Impact:** A user can unknowingly create a portable file containing raw biometric descriptors and related identifiers. Anyone obtaining that backup can copy or process the biometric data outside the application's local encrypted registry. Local-at-rest encryption therefore does not protect the default exported artifact.
- **Recommended direction:** Make encrypted backup the default and require an explicit, separately confirmed plaintext-export action with a high-visibility warning. Consider disallowing plaintext biometric exports entirely. Ensure the export format records protection status and that UI wording accurately distinguishes encrypted and plaintext backups. Update tests so ordinary backup export cannot silently emit plaintext.
- **Remediation staged:** Plaintext export is now denied by default at the registry API and requires the explicit { allowPlaintext: true } option. The UI separately confirms that unencrypted backups can contain readable biometric descriptors and labels; the resulting status explicitly identifies an unencrypted export. Encrypted exports remain the ordinary path.
- **Residual:** Explicitly confirmed plaintext export remains supported for portability and therefore still creates a sensitive artifact. Users must protect that file outside the application.
- **Validation:** Tests now reject implicit plaintext export and verify the explicit confirmation option and warning status; CI PENDING.

### F-022 — Face restore clears the existing registry before validating/decrypting the replacement backup

- **Priority:** High (data-loss / restore integrity); **confidence:** High.
- **Affected path:** `Face_Biometric/face_registry.js` (`importBackup`).
- **Evidence:** The method validates only the top-level backup type and that `entries` is an array, normalizes the mode, then immediately calls `this._store.clear()` when mode is `replace`. It decrypts and imports entries only after that destructive clear, one entry at a time. A wrong passphrase, unsupported encryption envelope, malformed later entry, or storage failure can therefore occur after the user's current registry has already been erased; an error can also leave only a prefix of the backup imported. The current tests prove successful replace behavior but do not assert preservation of the original registry when replacement import fails.
- **Impact:** A damaged, incompatible, or incorrectly passworded backup can destroy the current biometric registry even though the restore operation reports failure. Partial imports can also leave a state that does not correspond to either the previous registry or the complete backup.
- **Recommended direction:** Stage and fully validate/decrypt every entry before touching the active registry; validate version and per-entry schema; then commit replacement atomically using a staging store/database transaction or a recoverable swap strategy. On any failure, preserve the prior registry exactly. Add fault-injection tests for wrong passwords, malformed entries late in the list, and write failures.
- **Remediation staged:** Import validates the exact backup version, total serialized size, entry count, timestamps, descriptor values/dimensions, metadata, and encrypted-envelope parameters; it decrypts/authenticates every encrypted entry before mutation. All entries are staged in memory. PBKDF2 entries remain encrypted at rest after passphrase validation until explicit unlock. Replace and merge use single IndexedDB transactions (replaceAll / addMany), so malformed late entries or a wrong passphrase preserve the prior registry.
- **Validation:** Late-entry wrong-passphrase preservation, unsupported-mode rejection, encrypted-at-rest restore, and IndexedDB transaction-abort rollback tests added; CI and browser fault-injection PENDING.

### F-023 — Face backup restore has no explicit input-size, entry-count, or descriptor-length limits

- **Priority:** Medium (local resource exhaustion / robustness); **confidence:** High.
- **Affected paths:** `Face_Biometric/face_ui.js` (`handleFaceRestore`); `Face_Biometric/face_registry.js` (`importBackup`).
- **Evidence:** The UI reads the selected file fully with `file.text()` and parses it with `JSON.parse()` without checking `file.size`. The registry accepts any-length `entries` array and converts each supplied `descriptor` array to a `Float32Array` without a maximum element count or validation of finite numeric values and expected embedding dimensions. There is no explicit backup-format version check beyond the type marker.
- **Impact:** A very large or adversarial local backup can cause substantial memory/CPU use during text decoding, JSON parsing, allocation, and sequential IndexedDB writes. Malformed descriptor dimensions or values may also be persisted and later reach biometric matching code. This is a local import-boundary hardening issue, not evidence of a remote attack.
- **Recommended direction:** Enforce a conservative file-size ceiling before reading; validate the exact supported version; cap entries and descriptor dimensions; require finite numeric values and expected embedding-version/dimension pairs; reject the whole backup before mutation if any entry fails. Add boundary and malformed-input tests.
- **Remediation staged:** Enforced a 10 MiB serialized backup cap, 5,000-entry limit, 4,096-dimension descriptor limit, finite Float32-range values, 16 KiB metadata cap, 256-character label cap, 2,048-character DID cap, 128-character embedding-version cap, 2 MiB encrypted payload cap, 16–64-byte PBKDF2 salt bounds, and 10,000–1,000,000 PBKDF2 iteration bounds. The UI rejects oversized File.size before reading and the registry independently enforces limits for non-UI callers.
- **Validation:** Boundary, malformed-vector, PBKDF2-envelope, and oversized-file UI tests added; browser large-file memory testing and CI PENDING.

### F-024 — C2PA verification UI treats validation with certificate trust disabled as a positive “Verified” result

- **Priority:** High (provenance trust semantics); **confidence:** High.
- **Affected path:** `C2PA/c2pa.js` (`window.handleC2paVerify`, and the read path).
- **Evidence:** Both reader construction paths pass `verify: { verifyTrust: false, verifyAfterReading: false }`. In the verification UI, `manifestStore.validation_state` values `ok` and `Trusted` are both mapped to positive/green status, with `ok` displayed as “Verified”. The `verifyTrust:false` option explicitly disables certificate-chain trust verification, and the signer implementation itself documents that it supplies only the leaf test certificate because the root chain is unavailable. Therefore an `ok` result from this configured reader must not be presented as evidence that the signer certificate chains to a trusted identity. The read path also sets an internal `__testCert` marker after reading.
- **Impact:** Users may interpret a successful cryptographic/manifest validation as confirmation of a trusted signer identity. That conflates distinct security claims: manifest/asset integrity, signature validity, certificate-chain trust, and attribution of the signer to a real creator or organization.
- **Recommended direction:** Expose separate machine-readable outcomes for manifest parse, hard-binding/asset integrity, signature validity, certificate-chain trust, and signer identity. When trust verification is disabled or unavailable, display an explicit “signature/integrity checked; signer identity not trusted/verified” state and never use the positive Trusted presentation. Make trust policy an explicit verifier configuration with documented trust anchors and revocation/validity handling. Add fixtures for valid signature with untrusted certificate, trusted chain, invalid signature, and modified asset.
- **Validation:** Static configuration-to-UI dataflow review PASS; independent official C2PA verifier interoperability and trust-chain fixtures NOT RUN.

### F-025 — CLI `c2pa sign` emits a proprietary JSON envelope rather than a C2PA Manifest Store

- **Priority:** Critical (format interoperability / product claim accuracy); **confidence:** High.
- **Affected path:** `cli/commands/c2pa.js` (`genC2PAManifest`, `doSign`, `embedC2PAJPEG`, `embedC2PAPNG`, `doRead`, `doVerify`).
- **Evidence:** `genC2PAManifest()` constructs a custom JSON object (`version`, `generated_at`, `format`, `claim_generator`, `signature_info`, `assertions`, `credentials`, `file`). `doSign()` signs the pretty-printed JSON serialization using a raw ECDSA signature and appends a JSON `signature` property. The output is embedded directly as a JSON payload in a JPEG APP11 segment or PNG `caBX` chunk. This code path does not construct the C2PA JUMBF Manifest Store, a CBOR claim, a CBOR COSE_Sign1 claim signature, or a standards-defined hard-binding assertion. The corresponding CLI tests parse the payload as JSON and assert custom fields; they do not exercise an independent C2PA reader. The current C2PA specification requires a Manifest containing a claim, assertion store and claim signature; the claim is CBOR-encoded, its signature uses COSE_Sign1, and a standard manifest includes a hard binding to the asset (see official specification: <https://spec.c2pa.org/specifications/specifications/2.5/specs/C2PA_Specification.html> and <https://spec.c2pa.org/specifications/specifications/2.5/specs/ContentCredentials.html>).
- **Impact:** CLI-generated files may be readable by this project's custom parser but are not demonstrated to be C2PA-conformant or interoperable with independent C2PA validators. Users may mistake a proprietary signed metadata envelope for standards-compliant Content Credentials.
- **Recommended direction:** Replace the custom CLI serializer/container writer with the same supported official C2PA SDK used by the browser/desktop path (or another independently validated implementation). If the custom format is intentionally retained, rename and label it as a proprietary signed provenance envelope and do not advertise it as C2PA. Add interoperability tests using an official C2PA verifier and known-good external fixtures.
- **Validation:** Static implementation-vs-spec comparison PASS; official C2PA verifier interoperability test NOT RUN.

### F-026 — CLI C2PA signature verification serializes signed data differently from signing

- **Priority:** High (verification correctness); **confidence:** High.
- **Affected path:** `cli/commands/c2pa.js` (`doSign`, `doVerify`).
- **Evidence:** `doSign()` computes `manifestJson = JSON.stringify(manifest, null, 2)` and signs those pretty-printed bytes before adding the signature field. `doVerify()` removes the signature field but calls `JSON.stringify(manifestWithoutSig)` without the indentation argument, producing compact JSON bytes. JSON serialization is byte-sensitive for digital signatures; the two byte sequences differ, so the verifier is not verifying the same payload that the signer signed. Existing CLI tests verify that a signature field exists and test container/JSON parsing, but the reviewed tests do not establish a successful signature round trip or detect this serialization mismatch.
- **Impact:** The CLI's own verification path can report a valid signature as invalid, or fail to provide a reliable round-trip integrity check. This undermines the credibility of the CLI verification result independently of the broader non-conformant format finding F-025.
- **Recommended direction:** Prefer removing the custom signer/verifier and using the official C2PA SDK. If a proprietary envelope remains, define one canonical byte representation and use the exact same serialized bytes for signing and verification; add tests for successful round-trip, one-byte tampering, reordered keys, whitespace normalization, and invalid signatures.
- **Validation:** Static signing/verifying serialization comparison PASS; executable round-trip reproduction NOT RUN.

### F-027 — OpenTimestamps hash equality was presented as timestamp verification

- **Priority:** Critical (false proof verification); **confidence:** High.
- **Affected paths:** `cli/commands/timestamp.js`, `cli/index.js`, `Timestamp/timestamp.js`, `Style/loader.js`, and timestamp tests.
- **Evidence:** The previous CLI and browser paths parsed only the OTS header, SHA-256 algorithm tag, and file digest. Both treated digest equality as successful timestamp verification; the creation fallback emitted a bare header/hash prefix that contained no serialized timestamp tree or attestation. The current audit branch replaces this with the repository's bundled OpenTimestamps client: full `DetachedTimestampFile.deserialize()` parsing, protocol `stamp()` and bounded `upgrade()`, and direct verification of Bitcoin block-header attestations against the original timestamp-tree messages. Both UIs distinguish pending calendar evidence from a verified Bitcoin block-header attestation. A bare header/hash prefix is rejected by the protocol deserializer. If no calendar returns a valid commitment, creation fails and no `.ots` file is offered or written.
- **Additional protocol finding:** The bundled client's `Timestamp.allAttestations()` returns a Map keyed by message bytes; multiple attestations attached to the same message overwrite one another in that view. Both CLI and browser paths now traverse each timestamp node's `attestations` and `ops` recursively, preserving every `(attestation, message)` pair for cryptographic verification rather than passing the lossy Map to the upstream verifier. Regression tests cover a Pending and Bitcoin attestation co-located on one message.
- **Verification API correction:** The CLI and browser no longer call the bundled client's high-level `verify()` routine. That path can invoke its legacy Bitcoin-node adapter and lazily require `request-promise`, which is not installed in the project and is not needed by the explicit Esplora light-client verifier. Pending-only proofs use the patched bounded calendar upgrade; existing Bitcoin attestations are verified directly with the local `verifyAttestation` implementation.
- **Upgrade-path correction:** When a Bitcoin block-header attestation is already present, the CLI and browser skip calendar upgrade and verify it directly. This avoids the bundled client's lossy `isTimestampComplete()` check triggering unnecessary calendar requests when a Pending attestation shares the same message. Pending-only proofs still attempt a bounded calendar upgrade.
- **Raw-header verification:** The CLI and browser no longer treat Esplora's JSON `merkle_root` and `timestamp` fields as the block header. They request the active-chain block ID at the attestation height, then fetch `GET /block/:hash/header`. They require exactly 80 header bytes (160 hex characters), compute SHA-256 twice over those bytes, reverse the digest for display-order block ID comparison, and reject a header whose computed ID differs from the indexed ID. They extract the raw internal-byte-order Merkle root at bytes 36–67 and the little-endian timestamp at bytes 68–71, then call `BitcoinBlockHeaderAttestation.verifyAgainstBlockheader()` with the exact message attached to that timestamp-tree node. The [official Esplora API](https://github.com/Blockstream/esplora/blob/master/API.md) documents both the height lookup and raw header endpoint; [Bitcoin's reference block format](https://developer.bitcoin.org/reference/block_chain.html) defines the fixed 80-byte header layout; the [OpenTimestamps Python reference verifier](https://github.com/opentimestamps/python-opentimestamps/blob/master/opentimestamps/core/notary.py) compares the timestamp-tree message directly with the raw header `hashMerkleRoot` bytes.
- **Transport and trust boundary:** The CLI uses bounded native HTTPS; the browser uses bounded streaming Fetch reads, redirect refusal, and an abort timeout. Both reject malformed headers and mismatched double-SHA256 block IDs before testing the commitment. The remote Esplora service still supplies the height-to-active-chain block-ID mapping; this is a light-client trust model, not independent validation of proof-of-work, chain consensus, or the full header chain. The CLI uses Node's CSPRNG for OTS nonces, while the browser requires Web Crypto.
- **Impact:** The prior implementation could falsely claim that a file's existence was timestamped when it had only compared a hash. The branch change removes that false-positive path, subject to CI and independent interoperability validation.
- **Recommended direction:** Preserve the separate states `hash_matches_only`, `pending_calendar_attestation`, and `verified_blockchain_attestation`. Keep independent verification with the official OpenTimestamps Python client in the release acceptance matrix. Review the age and dependency surface of the bundled JavaScript client separately under F-032.
- **Validation:** Before this raw-header batch, the branch head had 42 successful GitHub Actions checks and two skipped AI-analysis jobs. The current raw-header head passed the CLI suite with 924/924 tests on Node 24 and Node 26. Prettier, CSpell, Markdownlint, Gitleaks, and Reviewdog passed. ESLint initially failed only on two `unicorn/no-array-reverse` errors in the new SHA256d display-hash conversion; both sites now use non-mutating `toReversed()`. A fresh Actions run is required to confirm the correction. CI unit suite was still running at the last status check. Browser E2E and independent OpenTimestamps Python-client interoperability remain PENDING.

### F-028 — CLI DID generation writes the private signing key to an unprotected plaintext file

- **Priority:** High (private-key confidentiality / identity compromise); **confidence:** High.
- **Affected path:** cli/commands/did.js (runDid generate/sign identity persistence).
- **Evidence:** The previous implementation serialized a PKCS#8 PEM privateKey into the JSON identity file. The current shared writeFileAtomic() path creates its staging file with mode 0600, and the destination hard link retains that mode on POSIX; therefore the earlier claim that the current writer ordinarily creates a 0644 file was stale. File permissions do not provide encryption at rest, portable protection against copied/backed-up files, or equivalent guarantees on every Windows ACL configuration.
- **Impact:** A copied identity file exposes the private key and permits impersonation of its DID. Local filesystem permissions reduce exposure on POSIX but do not protect backups, exports, or files copied to less restrictive locations.
- **Remediation implemented on the audit branch:** New identity files use a versioned envelope with scrypt-derived AES-256-GCM encryption. The KDF profile is fixed and bounded; salt and nonce are CSPRNG-generated; the authentication tag is checked before use. AES-GCM additional authenticated data binds the DID, algorithm, public key, format, and version to the encrypted key. Passphrases are entered through a non-echoing terminal prompt or explicit stdin mode, never as command-line arguments. The private key is decrypted only for the signing operation and is not serialized in plaintext. Legacy plaintext identity files fail closed.
- **Residual:** OS keychain integration is not implemented. Windows ACL behavior and encrypted identity recovery/backup procedures require platform validation and documentation. A lost passphrase cannot be recovered by the application.
- **Validation:** Automated encryption/authentication, plaintext-absence, POSIX mode, legacy-rejection, and signing round-trip tests added; execution is pending fresh Actions. Windows ACL validation remains NOT RUN.

### F-029 — CLI DID generator emits an invalid did:key identifier derived from truncated PEM text

- **Priority:** High (identity interoperability / invalid cryptographic identifier); **confidence:** High.
- **Affected path:** cli/commands/did.js (deriveDidKey and runDid generate).
- **Evidence:** The previous generator base64url-encoded truncated PEM text and prefixed it with did:key:z, mixing base64url with the base58btc multibase header and omitting the required multicodec/public-key construction. The did:key method requires a multicodec varint followed by raw public-key bytes and base58btc multibase encoding. The current implementation derives Ed25519 raw bytes from the public JWK and P-256 compressed SEC1 bytes from the JWK coordinates, prepends the registered multicodec varints, and encodes the complete payload as base58btc.
- **Impact:** The previous DID did not identify the generated verification key and could not be resolved interoperably.
- **Remediation implemented on the audit branch:** Implemented conformant Ed25519 (ed25519-pub, 0xed01) and P-256 (p256-pub, varint 0x8024) public-key encodings. Unsupported RSA generation is rejected rather than emitting a non-conformant DID.
- **Validation:** Tests inspect decoded multicodec bytes and key lengths and perform an Ed25519 signature round trip using the generated identity. Independent resolver interoperability remains NOT RUN pending a separate acceptance check. See the W3C did:key method specification: https://w3c-ccg.github.io/did-key-spec/.

### F-030 — CLI forensic output is not cryptographically bound to the analyzed source file or analysis configuration

- **Priority:** High (evidence traceability / reproducibility); **confidence:** High.
- **Affected path:** `cli/commands/forensic.js` (`analyzeForensicFile`, returned result object, lines 65–127).
- **Evidence:** The analyzer reads the complete source bytes and computes ELA, noise, copy-move, metadata, and a combined risk score, but its returned JSON includes only the source basename, byte size, MIME-like type, image dimensions, scores, and signal details. It does not include a cryptographic digest of the exact input bytes, analysis timestamp, CLI/tool version, algorithm/configuration identifiers, or a stable report schema/version. The `--json --output` path serializes this object through `outputResult`, which writes the provided string without adding provenance fields. The adjacent metadata command independently computes SHA-256, demonstrating that a digest is already part of the CLI's evidence vocabulary, but the forensic report does not carry it.
- **Impact:** A saved forensic result cannot independently establish which exact byte sequence was analyzed. Two different files with the same basename and size can be confused, and later reviewers cannot reliably reproduce the score against a versioned algorithm/configuration or distinguish reports produced by different CLI releases. The risk score and signals therefore have weak evidentiary binding when detached from the original console session.
- **Recommended direction:** Add a versioned report envelope containing SHA-256 (or stronger approved digest) of the exact analyzed bytes, acquisition/analysis timestamps with UTC semantics, tool/package version, analyzer version, configuration/threshold identifiers, and explicit limitations. Keep source identity separate from user-supplied filename. Add tests proving the digest matches the input bytes, changes on any byte mutation, and is preserved in both JSON and saved report output. For stronger evidence packages, sign the canonical report envelope and reference the original asset digest.
- **Validation:** Static result-construction/output-path review PASS; deterministic report round-trip and independent recomputation tests NOT RUN.

### F-031 — Shared CLI output helper overwrites destination files non-atomically without an explicit clobber policy

- **Priority:** Medium (evidence/artifact integrity and accidental data loss); **confidence:** High.
- **Affected path:** CLI shared output persistence in cli/utils.js, timestamp proofs, and command-specific file writers.
- **Evidence:** The original outputResult() and timestamp create paths used fs.writeFileSync() directly. Other CLI commands also wrote output files directly, including watermark, C2PA, DID, audio, pixel-injection, certificate, and converter workflows.
- **Remediation implemented on the audit branch:** Added writeFileAtomic(): it writes to a uniquely named temporary file in the destination directory, flushes and closes it, then uses atomic hard-link creation to refuse an existing destination by default or same-directory rename when the caller explicitly sets force:true. Added commitFileAtomic() for completed staged outputs, allowing media converters to commit large outputs without loading them into memory. Failed writes clean up staging data and preserve the prior destination. outputResult(), writeFileText(), saveImageData(), timestamp proof creation/upgrade, converter, and the direct-output CLI commands use this contract. The converter stages in a private same-filesystem temporary directory, invokes sharp/ImageMagick/FFmpeg using argument arrays (never a shell command string), refuses to publish incomplete outputs, and requires explicit --force to replace an existing file.
- **Residual:** Atomic hard-link creation depends on filesystem support; unsupported filesystems fail closed rather than falling back to a truncating write. Windows/NTFS and network-share behavior still require platform CI and manual validation. Forced rename is atomic only to the extent guaranteed by the host filesystem. The converter now fails closed when no real conversion backend is available instead of copying source bytes under a different extension.
- **Validation:** Added tests for existing-file refusal, explicit force replacement, fsync failure, original-file preservation, temporary-file cleanup, staged-file commit, outputResult behavior, timestamp proof creation, converter argument-array invocation, shell-metacharacter preservation, unavailable-backend failure, and staging cleanup. The previous branch head `be80dfe7` passed Linux CLI suite and CI; the converter-hardening commit and its final test adjustments are awaiting a fresh Actions result. Windows cross-platform validation remains PENDING.

### F-032 — Bundled OpenTimestamps JavaScript client is a legacy 0.4.9 build

- **Priority:** Medium (maintenance and supply-chain exposure); **confidence:** High for version/dependency metadata.
- **Affected paths:** `vendor/opentimestamps.min.js`, `scripts/desktop-assets-manifest.mjs`, and the CLI/browser timestamp paths.
- **Evidence:** The bundled client identifies itself as OpenTimestamps JavaScript v0.4.9. The official `opentimestamps/javascript-opentimestamps` repository's latest commit is dated 2022-03-30, and npm still lists 0.4.9 as latest, last published about six years ago. Upstream issue #107, opened 2026-06-01, reports 15 npm audit findings in a fresh install (including high and critical severities); this is dependency-install evidence and must not be misrepresented as 15 vulnerabilities in the repository's custom-patched standalone bundle. The bundle is hash-pinned, and its obsolete `request` transport has been replaced locally, but neither measure makes the protocol implementation maintained.
- **New upstream protocol baseline:** On 2026-10-27, the official Python implementation released `python-opentimestamps 0.5.0` and `opentimestamps-client 0.8.0`. The release notes document same-host-only calendar redirects, a calendar-whitelist bypass fix, rejection of repeated operations after a fork, a 63-bit variable-integer limit, 32-bit block-height bounds, and explicit oversized-response errors. The legacy JavaScript parser has materially different behavior: its deserializer does not reject semantically repeated operations in a fork, and its varuint reader uses an unbounded loop with 32-bit bitwise arithmetic; its recursive timestamp parser also has no explicit depth limit.
- **Impact:** The bundled client remains an aging third-party implementation in a security-sensitive evidence path. Its protocol parsing must not be treated as equivalent to the current Python implementation merely because ordinary fixtures and CI pass.
- **Mitigation in this branch:** The CLI and browser adapters now impose bounded, safe-integer varuint decoding, reject repeated operation encodings at every timestamp-tree node, enforce a 256-node timestamp-tree depth limit, and reject Bitcoin heights outside the protocol's 32-bit range. The existing artifact hash pin remains mandatory.
- **Recommended direction:** Keep the existing hash pin and add protocol fixture/interoperability tests. Evaluate migration to a maintained implementation or a reviewed, reproducible upstream fork. Do not silently replace the vendor bundle or relax its integrity pin.
- **Validation:** Targeted malformed-proof regression tests and fresh Actions validation are required for the adapter hardening. A dedicated CI job now performs independent interoperability with the official Python 0.5.0 library; its first result is pending.
