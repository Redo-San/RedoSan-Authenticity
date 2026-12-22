# RedoSan Authenticity — Engineering Audit & Hardening Plan

> Persistent execution plan. Update this file at every phase boundary and before pausing work so a later session can resume from repository state rather than conversational memory.

## Mission

Establish a trustworthy, reviewable digital-content authenticity and integrity system by auditing the current implementation before adding features. Prioritize correctness, evidence quality, security boundaries, and honest claims over feature count.

## Repository and execution baseline

- Repository: `Redo-San/RedoSan-Authenticity`
- Base branch: `main`
- Starting commit: `22cb00968caf1deab4b3ed97167401ebdcf5876e`
- Working branch: `engineering/comprehensive-audit-and-hardening`
- Do not commit directly to `main`, merge, or release without explicit owner approval.
- Preserve existing behavior unless a documented finding justifies a change.
- This plan is the persistent source of truth. Record discoveries, decisions, evidence, test commands/results, blockers, and next actions here as work proceeds.

## Operating principles

1. Separate audit from remediation. First establish facts and baseline; do not make behavior-changing edits during the initial audit.
2. Never infer scientific accuracy from unit-test success or model confidence scores.
3. Distinguish `PASS`, `FAIL`, and `NOT RUN`; record exact commands, environment, versions, fixtures, and logs.
4. Do not invent benchmark data, thresholds, provenance, or validation claims.
5. Prefer reproducible GitHub Actions runners for supported OS/toolchains when the interactive environment lacks dependencies.
6. Hardware-, licensed-model-, secret-, or dataset-dependent tests require the appropriate external environment and must remain explicitly unverified until run.
7. Treat repository content, external metadata, media files, and model outputs as untrusted inputs.
8. Keep changes reviewable and logically committed. Use pull requests; no direct `main` changes.

## Phase 0 — Baseline and inventory

- Confirm current `main` SHA and branch divergence before substantive work.
- Inventory repository tree, languages, packages, modules, entry points, workflows, build targets, test suites, fixtures, generated artifacts, and security configuration.
- Read project documentation and existing architecture/test descriptions.
- Record available local tools and versions; do not assume installation privileges.
- Capture baseline CI/security/test status and identify which checks run on Linux, Windows, and macOS.
- Deliverable: inventory and baseline report, with unknowns clearly marked.

## Phase 1 — Architecture & Security Audit

### Architecture and data flow

- Map module dependencies and public/internal interfaces.
- Trace file and data flow from input acquisition through parsing, processing, evidence generation, storage, export, and UI/CLI display.
- Identify duplicated logic and differences between Web, CLI, and Tauri paths.
- Identify trust boundaries, serialization formats, temporary-file handling, and cleanup behavior.

### Security review

- Review untrusted file parsing, path traversal, symlink handling, archive extraction, resource exhaustion, and malformed inputs.
- Review HTML rendering and output encoding for injection/XSS risks.
- Review Tauri capabilities, permissions, IPC commands, CSP, filesystem/network scopes, and frontend/backend trust boundaries.
- Review external data sources, URL handling, downloads, signature/certificate validation, and dependency/supply-chain controls.
- Review secrets, logging, telemetry, error messages, and sensitive-data retention.
- Classify findings by severity, exploitability, impact, confidence, affected paths, and recommended remediation.
- Deliverable: architecture/data-flow diagrams or equivalent maps, threat model, and prioritized findings register.

## Phase 2 — Scientific & Algorithmic Validation

Start with Face, Voice, and C2PA, subject to confirming the actual implementation and available test assets.

### Face

- Identify the exact algorithms/models, preprocessing, thresholds, and output semantics.
- Build or document a consented, licensed, representative benchmark with identity-disjoint splits where appropriate.
- Measure FAR, FRR, ROC/DET and operating-point behavior; stratify by relevant image quality conditions.
- Test adversarial/manipulated inputs only where a defensible protocol and fixtures exist.
- Do not describe similarity as proof of identity.

### Voice

- Identify models, embedding/extraction pipeline, thresholds, and output semantics.
- Define speaker-disjoint evaluation and suitable genuine/impostor trials.
- Measure FAR/FRR, EER and operating-point performance; test noise, codecs, duration, and channel mismatch.
- Distinguish voice similarity from speaker identity or proof of authorship.

### C2PA

- Test valid, invalid, tampered, missing, expired, and untrusted credentials/certificates.
- Verify signature, manifest, ingredient, assertion, and trust-chain handling against the applicable specification and library behavior.
- Check that UI/report wording does not overstate what a valid credential establishes.
- Distinguish cryptographic validity, signer trust, provenance assertions, and factual originality.

### Validation controls

- Record dataset provenance, licenses/consent, fixture hashes, split strategy, environment, tool/model versions, thresholds, metrics, and limitations.
- If suitable data or hardware is unavailable, mark the relevant validation `NOT RUN` and specify exactly what is needed.
- Deliverable: reproducible test protocol and validation report; no unsupported accuracy claims.

## Phase 3 — Unified Evidence Architecture

Design before implementation. Define a versioned, machine-readable evidence/report contract that can be emitted consistently by modules and consumed by Web, CLI, and Tauri.

Each report should, where applicable, include:

- schema/version and report identifier;
- tool/module name and version;
- input/output cryptographic hashes and algorithm identifiers;
- result/status and narrowly defined meaning;
- evidence items with source, type, integrity, and references;
- algorithms/models, versions, configuration, and thresholds;
- confidence or score only with documented calibration/semantics;
- validation status, limitations, unsupported cases, and warnings;
- timestamps with timezone/clock-source semantics;
- reproducibility metadata and optional signature;
- explicit distinction between observed facts, derived assessments, and unverified claims.

Define canonical serialization, schema validation, compatibility/versioning, redaction, deterministic fields, and report integrity. Avoid embedding secrets or unnecessary personal data. Add golden fixtures and cross-interface contract tests before migrating modules.

## Phase 4 — Product Maturity & Acceptance

- Align Web, CLI, and Tauri behavior and error/result semantics.
- Review accessibility, usability, localization, large-file handling, cancellation, progress, and recovery.
- Align documentation, threat model, supported-platform matrix, limitations, and release notes.
- Add end-to-end acceptance tests for critical workflows and malformed/untrusted inputs.
- Run builds/tests on supported OS runners; record platform gaps and any manual/hardware acceptance still required.
- Deliverable: release-readiness report with explicit blockers and residual risks.

## Test execution and evidence policy

For every test/check record:

- exact command or workflow/run URL;
- runner OS/image and toolchain versions;
- fixture/dataset identifier and hash where applicable;
- result: PASS / FAIL / NOT RUN;
- concise logs or artifact reference;
- known coverage gaps and whether the check is unit, integration, end-to-end, security, scientific, or manual.

Use local execution only where tools are present and results are reproducible. Delegate builds and platform-specific checks to GitHub Actions where configured. Never report a test as passed solely because a workflow was edited or dispatched.

## Finding severity

- Critical: practical compromise, arbitrary code execution, severe integrity breach, or systemic exposure.
- High: exploitable security flaw or materially misleading integrity/authenticity result.
- Medium: meaningful weakness with constrained exploitability or significant reliability impact.
- Low: limited impact, defense-in-depth, maintainability, or minor correctness issue.
- Informational: architectural observation, unsupported assumption, or improvement opportunity.

Each finding must include evidence, affected component/path, impact, confidence, reproduction/verification method, and proposed fix.

## Session handoff / resume protocol

At the start of every resumed session:

1. Read this plan from the active branch.
2. Read the latest progress log below and inspect branch commits/status.
3. Reconfirm `main` and working-branch SHAs; do not overwrite newer work.
4. Resume only from the recorded next action; do not assume prior tests or tool state persist.

Before ending or pausing any session:

1. Update phase status and progress log.
2. Record files/commits changed and test results with evidence.
3. Record blockers, unverified assumptions, and exact next action.
4. Leave the branch in a coherent, reviewable state.

## Progress log

### 2026-12-20 — Plan initialized

- Status: Phase 0 not yet started; no application code or workflow behavior changed.
- Branch created from `main` at `22cb00968caf1deab4b3ed97167401ebdcf5876e`.
- Next action: inventory repository tree and documentation, then capture baseline workflows/tests/security configuration.

### 2026-12-20 — Phase 0 inventory started

- Confirmed `main` at `22cb00968caf1deab4b3ed97167401ebdcf5876e`; working branch was created from this exact commit.
- Recursive Git tree inventory: 857 entries, not truncated.
- Top-level inventory includes 232 files under `cli/`, 107 under `Style/`, 99 under `.github/`, 62 under `src-tauri/`, 25 under `Voice_Biometric/`, 15 under `Face_Biometric/`, and 11 under `Iris_Biometric/`.
- Confirmed project is multi-surface: browser SPA/MPA, Node CLI, browser extension, and Tauri desktop wrapper; modules include C2PA, Face, Voice, Iris, watermarking, fingerprinting, forensic, DID, certificate, converter, metadata, timestamp, and document/audio watermarking.
- Initial docs reviewed: `README.md`, `CONTRIBUTING.md`, `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`.
- Important verification constraint discovered in CONTRIBUTING: desktop CI is described as script-level asset verification; the desktop binary itself is not built by CI. Desktop release workflows and local Windows acceptance therefore need separate inspection/verification.
- The documented check surface is substantial: `npm run check`, `npm run check:full`, core tests, feature-specific Node tests, Playwright E2E, plus Rust/desktop asset checks. Exact script definitions and workflow coverage still need mapping.
- No application code or workflow behavior changed in this phase.
- Status: Phase 0 inventory in progress; no test has been newly executed in this session yet.
- Next action: inspect the complete package scripts, CI/test workflows, Tauri capability configuration, and representative Face/Voice/C2PA implementations to map actual execution paths and identify baseline evidence.

### 2026-12-20 — Phase 0/1 preliminary findings (static review only)

- CI workflow `.github/workflows/ci.yml`: unit tests run on pull requests, but the E2E job is gated by `if: github.event_name == 'push'`; therefore E2E does not provide pre-merge feedback on PRs. The Playwright browser installation step uses `... || echo "Playwright install skipped"`, which can mask an install failure and defer the failure to the test step. This is a verified workflow-configuration observation, not yet a demonstrated production defect.
- CodeQL workflow matrix currently lists `javascript-typescript` and `actions`; Rust is not in this CodeQL matrix. Rust dependency auditing/build checks are separate concerns and need their own inventory.
- Tauri config `src-tauri/tauri.conf.json` sets CSP directives `style-src`, `style-src-attr`, and `script-src-attr` to allow inline content. This is not automatically a vulnerability: the actual need and exposure must be assessed against the frontend markup/scripts before changing it. Review as a CSP-hardening opportunity.
- Tauri capability `src-tauri/capabilities/default.json` is relatively narrow: main window only, core path/event/window/app/resources permissions, set-title, resolve-directory, and opener default; it does not grant fs, shell, dialog, or HTTP plugin access. Rust exposes one `save_result_file` command and the code writes only after a native Save dialog selection. Still need to inspect generated command permissions and input-size/resource controls.
- C2PA high-priority finding candidate: `C2PA/c2pa.js` embeds a PKCS#8 private signing key in shipped client-side JavaScript, imports it into WebCrypto, and uses it in `createBrowserSigner()` for the public `handleC2paWrite()` signing flow. The accompanying certificate PEM identifies the certificate chain as test-only (OU contains "FOR TESTING ONLY"). Any user who can obtain the shipped source can extract/reuse the key and create signatures under that same test signer. This undermines any claim that the embedded signer proves a unique RedoSan creator identity. Confirm certificate subject/chain and all user-facing wording before final severity; treat this as a high-priority authenticity/trust design issue, not yet a claim of a third-party compromise. Do not publish the key material in reports or logs.
- C2PA verification concern: reader creation at two call sites explicitly sets `verifyTrust: false` and `verifyAfterReading: false`. The UI maps `validation_state === "ok"` to a positive "Verified" label. Official Content Authenticity documentation states trust verification is required by the C2PA specification and disabling it is for development/testing; disabling verify-after-reading risks reading an invalid manifest. This is a high-priority semantic/validation concern requiring a deliberate policy decision and trust-store design, not a blind boolean flip.
- External references consulted:
  - Tauri security/trust boundaries: <https://v2.tauri.app/security/>
  - Tauri capabilities: <https://v2.tauri.app/security/capabilities/>
  - Tauri CSP: <https://v2.tauri.app/security/csp/>
  - Content Authenticity verification settings: <https://opensource.contentauthenticity.org/docs/manifest/json-ref/settings-schema/>
  - C2PA JS verification settings: <https://contentauth.github.io/c2pa-js/interfaces/_contentauth_c2pa-node.VerifySettings.html>
- Test execution status: NOT RUN in this session. Findings above are from source/config inspection and external specification references only.
- No application code or workflow behavior changed.
- Next action: inspect the exact Face/Voice calibration and threshold flows, C2PA trust/certificate UX, DOM injection sinks, and all data-ingestion/export paths; then map existing tests to each finding and determine reproducible CI validation.

### 2026-12-20 — Phase 1/2 deeper static findings

- Voice calibration artifact explicitly self-identifies as a bootstrap, not a lab measurement: `Voice_Biometric/calibration/calibration_manifest.json` says `nGenuine=2`, `nImpostor=1`, and that EER/minDCF are degenerate; it says the labelled dev set has not shipped yet. The `calibration_version.json` says generated by B4 bootstrap and points to a future regeneration command. This is strong evidence that current Voice operating-point calibration is not scientifically validated on a representative evaluation set. Treat real-world biometric accuracy claims as unsupported until a sufficiently large, speaker-disjoint, licensed/consented dataset is evaluated. Do not silently replace thresholds.
- Face test suite includes synthetic descriptor vectors and deterministic math/contract tests; this establishes algorithmic behavior for synthetic inputs, not real-world FAR/FRR or demographic robustness. The checked-in `real_test_image.png` and any real-identifier tests need provenance/consent review before use in a public benchmark.
- Face biometric fallback randomness: `Face_Biometric/face_fuzzy.js` falls back to `Math.random()` when WebCrypto is unavailable; `Face_Biometric/face_crypto.js` similarly uses `Math.random()` in `generateSalt()`. These values feed biometric helper/secret generation and cryptographic salt/IV generation. Math.random is not a cryptographically secure PRNG; crypto-sensitive paths should fail closed when `crypto.getRandomValues` is unavailable rather than downgrade. Severity and exploitability depend on which runtime contexts can reach these branches; add explicit tests and inspect all callers before remediation.
- C2PA verification configuration confirmed at two call sites in `C2PA/c2pa.js` (reader paths around lines 647 and 1689): `verifyTrust:false`, `verifyAfterReading:false`. The Content Authenticity settings reference states `verify_trust` is REQUIRED by the C2PA spec and disabling it should only be used for development/testing; `verify_after_reading:false` risks reading an invalid manifest. The C2PA JS VerifySettings reference documents both flags and defaults. This substantiates the semantic concern; a production trust-store and offline behavior design is required before changing defaults.
- C2PA UI maps `validation_state === "ok"` to a green/positive "Verified" label in the read flow. Because trust verification is explicitly disabled, the UI must not imply signer trust. Separate signature/manifest integrity, trust-chain status, and provenance assertions in any future report contract.
- C2PA signer implementation: `createBrowserSigner()` imports an embedded private key and embeds only the first certificate from an explicitly test-only chain. The key is in client-shipped code and is therefore public by design. This is unsuitable for a production identity credential. Replace only after deciding intended identity model: user-held credentials, remote/HSM-backed signing, or clearly labeled non-trusted demonstration signing. Never reuse a publicly embedded key as an identity proof.
- Face fuzzy commitment module itself labels its repetition-code ECC as demonstrative and documents production schemes should use BCH/Reed-Solomon secure sketches. Preserve that limitation in product wording; do not market it as production-grade biometric template protection without cryptographic review.
- External technical references:
  - C2PA settings: <https://opensource.contentauthenticity.org/docs/manifest/json-ref/settings-schema/>
  - C2PA JS VerifySettings: <https://contentauth.github.io/c2pa-js/interfaces/_contentauth_c2pa-utilities.VerifySettings.html>
  - C2PA trust model/security: <https://spec.c2pa.org/specifications/specifications/1.4/security/Security_Considerations.html>
- Status: all findings in this log are static observations from source/config and official documentation. No new tests or benchmarks were run in this session; mark scientific measurements NOT RUN.
- No application code or workflow behavior changed.
- Next action: complete DOM sink and input-path review; inspect Face and Voice threshold/calibration code and test fixtures in detail; then decide whether Phase 0 baseline should run through GitHub Actions before any remediation proposal.

### 2026-12-20 — Expanded security and C2PA CLI review

- `Face_Biometric/face_webauthn.js` falls back to `Math.random()` when WebCrypto is unavailable for WebAuthn challenges and default user IDs. Its test explicitly asserts this fallback. WebAuthn challenges are protocol nonces; use of a non-cryptographic PRNG is a security defect candidate and should fail closed.
- `Face_Biometric/face_crypto.js` and `Face_Biometric/face_fuzzy.js` also fall back to `Math.random()` for crypto-related values. By contrast, `Voice_Biometric/voice_crypto.js` refuses the downgrade and throws when CSPRNG is unavailable; use this as an internal pattern.
- `cli/commands/c2pa.js` creates a custom JSON object, signs that JSON using an embedded test key, and inserts the JSON in JPEG APP11 or PNG caBX. Its reader parses that custom JSON. This does not establish that the result is a C2PA-conformant Manifest Store/Claim/COSE Sign1. Treat CLI C2PA conformance as unproven until an independent official validator/conformance tool accepts generated fixtures.
- The same test-only private key and certificate chain are duplicated in browser `C2PA/c2pa.js` and CLI `cli/commands/c2pa.js`. The key is public in source and cannot represent a unique trusted RedoSan signer.
- Official references consulted: C2PA specification <https://spec.c2pa.org/specifications/specifications/2.5/specs/C2PA_Specification> ; C2PA security considerations <https://spec.c2pa.org/specifications/specifications/1.4/security/Security_Considerations.html> ; C2PA JS settings <https://github.com/contentauth/c2pa-js/blob/main/packages/c2pa-node/README.md> . These describe signer trust, validation, and trust-anchor configuration separately from merely parsing metadata.
- GitHub code search targets the default branch; all relevant matching files were then fetched and checked on the working branch.
- No source code or workflow behavior changed. Tests, independent C2PA conformance validation, WebAuthn integration tests, and biometric benchmarks remain NOT RUN.
- Next action: inspect DOM sinks and untrusted-input parsers (manifest values, metadata, filenames, SVG/HTML, archives), then complete a prioritized findings register with evidence and remediation order.

### 2026-12-20 — DOM sink and CI review continuation

- Searched for DOM sinks and inspected representative matches. Several `innerHTML` sites build static, hard-coded UI fragments; those are not vulnerabilities merely because they use innerHTML. C2PA read/report paths escape manifest text with `escHtml` before composing HTML, which is a positive control. A complete source-to-sink audit remains necessary; current search was targeted and not exhaustive.
- `document.write()` occurrences found in `index.html` and MPA page bootstrap snippets construct script URLs from a computed language/base prefix. They appear to be early parser-time script-loader code, not direct user-input rendering, but the `base` derivation and CSP behavior need explicit review before classifying as safe.
- OWASP guidance confirms the correct review method: trace untrusted sources into DOM sinks; prefer `textContent` for plain text and use a maintained sanitizer only when untrusted HTML is genuinely required. References: <https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html> and <https://cheatsheetseries.owasp.org/cheatsheets/Web_Frontend_Security_Cheat_Sheet.html>
- Corrected CSPRNG inventory: `Voice_Biometric/voice_crypto.js` already fails closed and does not use Math.random. The fallback concern remains for Face WebAuthn challenge generation, Face crypto salts, Face fuzzy secret generation, and other UI-generated tokens. Need determine which latter tokens are security-bearing versus display-only before assigning severity.
- Current main CI run after PR #673 was observed as in progress at run `50553828357`; this is not a baseline result for the audit branch and must not be reported as passed. Other workflows on that push included successful Lint and zizmor runs, but no audit-branch tests have been run.
- Tooling limitation: this session can inspect and modify GitHub files and read workflow runs/logs, but no checked-out repository working tree or direct local npm/Rust/Playwright runtime is available through the current GitHub connector. Therefore tests have not been run locally. GitHub Actions can provide authoritative execution once a suitable workflow is triggered by a PR/push; current CI E2E is push-only.
- Status: Phase 0 inventory substantially mapped; Phase 1 static audit ongoing. No application code or workflow behavior changed. All dynamic/security tests and scientific benchmarks remain NOT RUN.
- Next action: inspect base-path construction and script loading, C2PA CLI parser boundaries and file-size/resource handling, and biometric template persistence/encryption lifecycle; then consolidate the findings into a prioritized register and propose fixes in separate reviewable commits only after baseline evidence is captured.

### 2026-12-20 — Findings register consolidated; phase-gate review

- Added `docs/engineering/ENGINEERING_FINDINGS_REGISTER.md` with nine prioritized findings, evidence, impact, confidence, caveats, recommended remediation, positive controls, and a PASS/FAIL/NOT RUN validation ledger.
- Refined WebAuthn assessment after inspecting the actual Face UI caller: `handlePasskeyRegister()` calls `FaceWebauthn.register()` locally and stores credential references in the local Face registry. No server-side challenge issuance/consumption or server-side assertion verification was identified in the inspected path. Therefore the architectural issue is broader than the fallback: do not describe this local flow as server-authenticated identity/remote second factor unless a trusted RP backend verifies the ceremony. Keep this as a product security boundary finding; validate all call sites before remediation.
- Verified W3C WebAuthn Level 3: RP challenges MUST be randomly generated in an environment the RP trusts; challenge matching is required. Reference: <https://www.w3.org/TR/webauthn-3/>
- Verified C2PA 2.5 normative distinctions: Manifest Store is JUMBF; manifests contain assertion store, claim, and claim signature; manifest states are Well-Formed, Valid, and Trusted, with Valid requiring cryptographic validation and Trusted additionally requiring trusted signer credentials. This supports keeping structural parsing, validity, and trust as separate UI states. Reference: <https://spec.c2pa.org/specifications/specifications/2.5/specs/C2PA_Specification>
- Verified OWASP upload guidance calls for content validation, filename safety, file-size limits, and post-decompression limits. This is the standard to apply while completing file-ingestion review: <https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html>
- Exact CI review: PR events run the unit matrix (Node 24/26); E2E is explicitly push-only. Playwright browser installation is allowed to fail with an echo fallback, while the subsequent E2E job remains required on push. This is a pre-merge test coverage gap, not proof the E2E tests themselves fail.
- Package scripts define extensive test:face, test:voice, test:c2pa, test:cli and E2E suites. The existence of these scripts is not evidence they were executed in this audit session.
- Current validation: static repository/source/workflow review PASS; local test suites NOT RUN; no GitHub Actions run from this audit branch captured; C2PA independent conformance NOT RUN; WebAuthn browser ceremony NOT RUN; biometric scientific benchmarks NOT RUN.
- No application code or workflow behavior changed. Only audit documentation was updated.
- Phase status: Phase 0 inventory substantially complete; Phase 1 findings register drafted, with remaining ingestion/DOM source-to-sink and storage lifecycle review still open. Phase 2 protocol identified but cannot be scientifically completed without representative licensed/consented datasets and benchmark environment. Phase 3 and 4 remain gated on audit decisions and available acceptance environments.
- Next action: complete targeted ingestion/storage review, inspect full C2PA and biometric test expectations, then open a documentation-only draft PR to run the repository's actual PR CI matrix and capture its results. Do not claim test success until the run completes.

### 2026-12-20 — Documentation review PR opened

- Opened draft PR #674: <https://github.com/Redo-San/RedoSan-Authenticity/pull/674>
- PR contains documentation only: the persistent plan and preliminary findings register. No runtime/source/dependency/workflow configuration changes.
- The PR targets `main`; it is intentionally draft and must not be merged without owner review.
- The expected pull_request CI unit matrix has not yet appeared in the Actions API for the head commit at the time of this update. Do not infer a pass or failure; check again after GitHub dispatch settles.
- E2E remains push-only according to `.github/workflows/ci.yml`, so a PR event alone will not run the E2E job.
- Next action: capture PR checks when available; continue remaining file-ingestion, parser, template-storage, and DOM dataflow review. After that, move to evidence-based remediation proposals. Scientific validation remains blocked on representative datasets and must not be fabricated.

### 2026-12-20 — Face registry protection and file resource review

- Added F-010: Face passkey flow can report the registry is protected even if PRF is unavailable, PRF encryption fails, or `sealAllPlaintext()` throws. In the inspected caller, the error is logged but the success status still claims second-factor protection. Registry `_sealFace()` returns plaintext fields when no vault key is present. This is a high-priority security-state/UI correctness issue; browser persistence and fault-injection tests remain NOT RUN.
- Added F-011: CLI `validateFile()` reads the entire file synchronously with no explicit size ceiling in that shared validator, and commands may read it again. Browser validation separately enforces a 200 MiB limit. Treat this as local resource-exhaustion hardening, not as a remotely exploitable upload flaw without a corresponding remote input path.
- Confirmed the Voice matcher documentation describes an affine logistic calibration model and an operating point, but the checked-in calibration manifest itself says its current tiny bootstrap dataset makes EER/minDCF degenerate. The mathematical implementation can be tested independently; operational biometric accuracy cannot be claimed from the bootstrap.
- No source changes made. Static review only; large-file stress, IndexedDB persistence/reload, biometric benchmarks, and runtime fault-injection remain NOT RUN.
- Next action: complete storage lifecycle and DOM sink checks, inspect relevant tests for assertions that currently encode unsafe fallback behavior, then decide which remediations can be safely implemented without changing product semantics.

### 2026-12-20 — Branch synchronization and CI status check

- Compared working branch with current `main`: branch is 12 commits ahead and 1 commit behind; merge base remains the original audit baseline `22cb00968caf1deab4b3ed97167401ebdcf5876e`. The one newer `main` commit is not included in the audit branch. Before any source remediation, synchronize/rebase against current `main` and re-run the inventory for changed files.
- PR #674 remains open as draft. At the latest check, its head commit has zero check-runs and zero commit statuses; no PR CI result is available. Do not describe CI as passed or failed. The PR was intentionally left draft and unmerged.
- Audit branch latest plan commit at this entry: update this file's resulting commit SHA after the write.
- No code/runtime/workflow changes were made.

### 2026-12-20 — Detailed Face RNG and CLI file-validation review

- Confirmed three Face test suites explicitly assert the insecure fallback behavior: `cli/tests/face_webauthn_test.js`, `cli/tests/face_crypto_test.js`, and `cli/tests/face_fuzzy_test.js`. Added F-012: these tests currently make Math.random fallback part of the expected contract. A secure remediation must update implementation and tests together.
- Refined F-011 after reading the exact `validateFile()` body: it reads only a 64-byte prefix for one extensionless-file check, but then unconditionally reads the entire file into a Buffer for content/structure validation. C2PA command flow validates first and later reads the input again during signing. The browser validator separately imposes 200 MiB; no equivalent ceiling was found in the shared CLI validator.
- Confirmed `sealAllPlaintext()` performs sequential per-record IndexedDB puts, not a single all-or-nothing transaction. If an encryption/storage operation fails mid-loop, the registry can be left in a mixed encrypted/plaintext state. This strengthens F-010: the UI currently catches the error and still reports the registry as protected. Recommended future fix should report actual encrypted count/state and make migration resumable/transactional where feasible.
- Important architecture nuance: FaceWebAuthn's challenge is generated in the client-side Face module; the inspected flow stores the credential reference in the local registry. No trusted remote Relying Party verification path was identified in that UI flow. The UI should describe this as a local-device passkey gate unless a server-side RP ceremony is added.
- No source/test implementation changes. All findings remain static. Test execution, IndexedDB fault injection, CLI large-file stress, and native browser validation remain NOT RUN.
- Next action: obtain the PR CI results, then choose a tightly scoped first remediation batch (CSPRNG fail-closed + tests, Face protection-state accuracy, and CLI bounded reads) with independent testable commits.

### 2026-12-20 — DOM source-to-sink and CSP review

- Completed a targeted review of representative `innerHTML` sinks across Forensic, Search, simplified upload UI, Watermark, C2PA, and i18n modules. In inspected paths, user-controlled filenames, snippets, manifest values, and extracted text are generally escaped; ordinary translation text uses `textContent`. No directly exploitable DOM XSS was confirmed in the reviewed subset.
- Important boundary: `Style/i18n.js` contains a custom sanitizer used only for four rich HTML translation keys. It is not a general sanitizer and must never be repurposed for user-supplied HTML. Translation dictionaries are repository-shipped static assets in the reviewed flow.
- MPA router page names are constrained by `^[a-z0-9_-]+$`, fetches the route URL, parses HTML, then replaces a selected page section. Still need complete URL-origin and injected script/style source allowlist review.
- Added F-013: root `index.html` CSP includes `unsafe-inline`, `unsafe-eval`, and `blob:` in script-src, plus third-party script hosts. This is a defense-in-depth weakness, not proof of XSS. Any tightening must first inventory inline/eval/blob dependencies and be validated in browser and Tauri.
- DOM review conclusion: no confirmed XSS in reviewed subset; audit not exhaustive. Full source-to-sink trace and runtime DOM tests remain NOT RUN.
- No application source or CSP configuration changed.
- Next action: finish URL/script-loading trust boundary, review remaining file parsers and biometric storage lifecycles, then evaluate whether a minimal safe first-remediation PR can be prepared.

### 2026-12-20 — VoiceEngine integration contract review

- Added F-014 after comparing production implementation and engine call sites: `VoiceTemplateProtection.generate(descriptor, secret, opts)` is asynchronous and requires a non-empty secret; VoiceEngine calls it without a secret and without awaiting it in both register and verify. The registry requires a concrete `template.code`, so the actual production implementation is incompatible with these engine paths. Existing VoiceEngine tests use synchronous stub generators, which mask the mismatch. This is a high-priority functional integration defect.
- Added F-015: VoiceTemplateProtection stores `SHA-256(secret + ":" + salt)` as a fast offline-checkable key fingerprint, with a default fixed salt; the projection generator expands HKDF seed using Xorshift128; Voice UI generates a 16-character token with a Math.random fallback and keeps it in a module variable. The risk depends on the effective secret entropy and lifecycle, but the fingerprint creates an offline guessing oracle for weak secrets. A formal cryptographic review is required before claiming ISO/IEC 24745 conformance.
- Key lifecycle issue: VoiceEngine exposes no secret/key provider in its constructor or register/verify inputs; its template-protection call sites do not supply a secret. Voice UI separately generates an ephemeral secret at initialization, so there is no coherent persisted key lifecycle between the UI and reusable VoiceEngine API.
- Tests reviewed: `cli/tests/voice_engine_test.js` fakes `generate` synchronously in multiple cases; `cli/tests/voice_template_protection_test.js` tests the crypto helper independently but does not prove VoiceEngine integration with the real asynchronous helper.
- No source changes made. Integration tests, persistence/reload tests, offline-guessing PoC, and cryptographic review remain NOT RUN.
- Next action: audit Face/Voice key management and data deletion/retention end-to-end, then propose the first source remediation batch with an explicit API/key lifecycle decision. Do not patch VoiceEngine with an invented or ephemeral secret.

### 2026-12-20 — Biometric model supply-chain review

- Reviewed Voice ECAPA and WavLM model loaders: both have default SHA-256 digests and enforce them when using their default URLs (or explicit custom digest); this is a positive control.
- Found F-016 in `Voice_Biometric/voice_antispoof.js`: the model registry includes per-model SHA-256 values, but loader sets `expected = options.modelSha256 || null`; it does not default to `model.sha256`. Therefore the recorded hashes are not enforced during ordinary default loads. Model URLs point at mutable Hugging Face `main` revisions. This is a concrete anti-spoof model integrity gap.
- Found F-017 in `Face_Biometric/face_engine.js`: default Human model assets are fetched from exact jsDelivr package version 3.3.6, and desktop probes local assets first, but no per-model digest verification was found in the FaceEngine loader. This is a supply-chain hardening opportunity, not proof of a compromised model.
- Positive control: Voice embedder loaders use expected digest verification and refuse to create a session on mismatch. Preserve this behavior and use it as a pattern.
- No source changes made. Model hash reproduction, artifact inventory, altered-byte rejection tests, and Tauri offline asset validation remain NOT RUN.
- Next action: finish retention/deletion/consent behavior and check whether Face/Voice model manifests are complete; then consolidate remediation order with exact test expectations.

### 2026-12-20 — Voice consent, retention, and erasure lifecycle review

- Added F-018: Voice consent rows persist a configurable `retentionMs`, but the automatic purge uses only the global `VoiceRegistry.RETENTION_MS` and never reads the per-consent value. Shorter retention requests therefore are not enforced by the current purge path.
- Added F-019: consent withdrawal marks the row withdrawn and deletes templates sequentially; retention purge also deletes records individually and swallows per-record failures. A mid-operation storage failure can leave residual templates without an explicit pending-erasure/reconciliation state.
- Positive control: enrollment requires an active explicit consent row; withdrawn consent blocks subsequent enrollment. Registry records a policy version and data categories. These controls are useful but do not replace tested deletion postconditions.
- No source changes made. Custom-retention fake-clock tests, IndexedDB failure injection, deletion retries, and postcondition verification remain NOT RUN.
- Next action: complete Face consent/deletion and data export lifecycle review, then produce the final consolidated remediation roadmap and select the first low-risk code patch.

### 2026-12-20 — Face consent and erasure lifecycle review

- Added F-020: `handleFaceConsentWithdraw()` clears the session consent record, attempts `faceRegistry.clear()`, silently swallows any deletion error, then unconditionally displays “Consent withdrawn — stored biometric data deleted.” This is an assurance/postcondition defect: a failed IndexedDB clear can leave records behind while UI claims deletion succeeded.
- Positive control: Face consent is explicitly unticked opt-in, versioned by notice and policy version, session-scoped, and gates collection entry points. Withdrawal re-displays the consent gate and disables collection controls.
- Remaining gap: erasure status must be tied to verified storage postconditions; UI must not assert deletion on a caught failure. IndexedDB error simulation and retry/tombstone tests remain NOT RUN.
- No source changes made.
- Next action: consolidate findings and draft remediation sequence. First fixes should prioritize truthful C2PA status, biometric key lifecycle/API correctness, CSPRNG fail-closed behavior, and verified erasure state.

### 2026-12-20 — Session checkpoint after Voice model and consent lifecycle review

- Findings register now contains F-001 through F-020 (20 evidence-backed findings/candidates), plus a DOM source-to-sink conclusion and positive controls.
- Newly added since prior checkpoint: F-014 VoiceEngine async/secret API mismatch; F-015 Voice key fingerprint/offline guessing and Xorshift PRNG concerns; F-016 anti-spoof model hashes not enforced by default; F-017 Face model assets lack per-file digest verification; F-018 per-consent retention is recorded but ignored; F-019 Voice deletion/purge is non-atomic; F-020 Face withdrawal reports deletion success even if registry clear fails.
- Positive model integrity control: ECAPA and WavLM loaders enforce their default model SHA-256 digests. This contrasts with the anti-spoof loader gap and should be preserved.
- Current GitHub state: PR #674 remains open as draft; branch is 18 commits ahead and 0 behind current `main`. Its changed-file scope remains documentation only. Actions for the most recent observed prior audit commit were still queued; latest head commit `de935459872d991a860afde39a5f4961c67d84ad` had no workflow runs returned yet. No CI result is claimed.
- Current scope is still static review. No code/workflow changes, no local test execution, no model artifact downloads/hash recomputation, no IndexedDB fault injection, and no biometric benchmark were performed.
- Recommended remediation order is now:
  1. C2PA semantics and identity signer policy (F-001–F-003).
  2. VoiceEngine integration contract and durable key lifecycle (F-014–F-015).
  3. Face/Voice CSPRNG fail-closed changes and tests (F-005, F-006, F-012).
  4. Truthful biometric protection and erasure state; atomic deletion/retry (F-010, F-018–F-020).
  5. Enforce biometric model digests and immutable revisions (F-016–F-017).
  6. Bounded CLI file ingestion and parser resource controls (F-011).
  7. Voice calibration/Face benchmark scientific validation (F-004 and related claims).
  8. PR E2E, Windows native build, and CSP defense-in-depth (F-007–F-009, F-013).
- Phase gate: do not begin broad remediation until the audit baseline CI results are captured or the Actions queue limitation is explicitly recorded; for high-impact API/cryptographic changes, first decide the required key/identity model rather than inventing one in code.

### 2026-12-20 — Face backup / restore import-boundary review

- Reviewed `FaceRegistry.exportBackup()`, `FaceRegistry.importBackup()`, the UI handlers `handleFaceBackup()` / `handleFaceRestore()`, and the existing registry tests.
- Added F-021: a normal backup with no passphrase exports raw face descriptors and related metadata in plaintext; PRF rows are decrypted into plaintext when the vault key is present. The UI makes the passphrase optional and does not prominently warn that the file contains unencrypted biometric templates. Existing tests explicitly assert plaintext export.
- Added F-022: replace-mode restore clears the active registry before decrypting and importing entries. Wrong passphrases, malformed later entries, unsupported envelopes, or storage errors can leave the prior registry erased and a partial replacement. Existing tests cover successful replacement but not preservation after failed replacement.
- Added F-023: restore reads the entire selected file via `file.text()` and `JSON.parse()` without a size ceiling; the importer has no entry-count or descriptor-length/value limits and does not enforce the backup version. This is a local untrusted-file resource/validation boundary.
- No source changes made. No tests executed; all three findings are static code/test review observations. Backup confidentiality tests, staged/atomic restore fault injection, and malformed/oversized import tests remain NOT RUN.
- Current remediation priorities should include making encrypted backup the safe default, staging and validating restores before destructive replacement, and bounding import resources. These findings strengthen the case for a separate biometric privacy/data-lifecycle remediation batch after the CI baseline is captured.
- Next action: recheck Actions run states for the current PR head; complete remaining CLI and report/export trust-boundary review; then consolidate the audit findings and remediation design before source changes.

### 2026-12-20 — CI queue and audit-branch checkpoint

- Rechecked PR #674 after the Face backup/restore documentation update. The PR remains open and Draft; the latest head is the plan-update commit `81ee9848dad2ea2f2b0d673c38a9f296c9ecb9bd`. The PR still changes only the two engineering audit documents.
- The 41 workflow runs associated with the preceding head `dc27811481068e20865dfc72c59f385a04308bee` are not a completed baseline: 35 remain queued, 4 were cancelled, and 2 optional analyses were skipped. No run result can be treated as a successful validation.
- No pull_request or push workflow runs were returned for the newest documentation-only head at the time of this check. The repository CI workflow is configured for pull_request targeting main and push targeting main; E2E is additionally gated to push events. The Actions backlog/absence of latest-head runs is therefore recorded as a CI infrastructure/trigger limitation, not as a code test failure.
- The audit register now contains F-001 through F-023. No application code, workflow, or main branch content was changed.
- Baseline gate remains unsatisfied. Do not start broad source remediation until CI results are available or the owner explicitly accepts a documented validation workaround. The first proposed remediation batch should be separately scoped and should include explicit design decisions for C2PA signer/trust semantics and biometric key handling. The Face backup/restore fixes should be staged separately from the key lifecycle work.

### 2026-12-20 — C2PA CLI and verifier semantics review

- Reviewed `cli/commands/c2pa.js`, its PNG CLI regression tests, and the browser C2PA sign/read/verify paths in `C2PA/c2pa.js`.
- Added F-024: browser verification explicitly configures `verifyTrust:false` yet maps validation state `ok` to a green “Verified” result. This does not establish a trusted signer identity. The reader path also tags the manifest store with an internal test-certificate marker. Signer creation embeds a test private key and a leaf-only test certificate; comments acknowledge the incomplete chain.
- Added F-025: CLI `c2pa sign` writes a custom JSON envelope containing an ECDSA signature, embedded as raw JSON in image metadata. It does not build the normative C2PA JUMBF manifest store, CBOR claim, COSE_Sign1 claim signature, or standard hard-binding assertion. The CLI PNG tests parse that JSON directly and do not demonstrate independent-reader interoperability. Compared against the official C2PA 2.5 specification: claims are CBOR-encoded; claim signatures use COSE_Sign1; standard manifests require a hard binding. References: <https://spec.c2pa.org/specifications/specifications/2.5/specs/C2PA_Specification.html> and <https://spec.c2pa.org/specifications/specifications/2.5/specs/ContentCredentials.html.>
- Added F-026: CLI signing serializes the unsigned manifest with `JSON.stringify(manifest, null, 2)` while verification reserializes the parsed object with compact `JSON.stringify(manifestWithoutSig)`. The signed and verified byte sequences therefore differ. Static mismatch confirmed; an executable round-trip test was not run.
- The browser path uses the official `@contentauth/c2pa-web` SDK and is architecturally separate from the custom CLI JSON path; do not conflate their implementation findings. The browser verifier's disabled trust policy remains a separate semantic/UI issue.
- No application code changed. Official C2PA verifier interoperability, trusted/untrusted chain fixtures, and CLI signature round-trip/tamper tests remain NOT RUN.
- The audit register now contains F-001 through F-026. The next review should cover CLI output-path safety/atomicity and report serialization, then consolidate remediation into distinct work packages: (1) replace or relabel custom CLI C2PA format, (2) separate signature validity from identity trust in browser UI, (3) define production signer/key custody and test-only credential removal, and (4) add reproducible independent interoperability tests.

### 2026-12-20 — OpenTimestamps proof-verification review

- Reviewed `cli/commands/timestamp.js` and `cli/tests/timestamp_command_test.js`.
- Added F-027: the fallback `otsBuildDetached()` deliberately creates only an OTS header/version/hash receipt when calendar aggregators are unreachable. `otsParse()` extracts only that header and digest; it ignores the operation/attestation portion. `runVerify()` then compares the file digest and reports “Verified!” without requiring a pending calendar attestation or a Bitcoin block-header attestation. Thus matching bytes are being conflated with a valid timestamp proof. The test suite covers creation of an incomplete receipt but does not ensure that verification rejects or labels it incomplete.
- Official OpenTimestamps client documentation distinguishes incomplete calendar receipts from completed Bitcoin-anchored proofs and describes the verification/upgrade process: <https://github.com/opentimestamps/opentimestamps-client/blob/master/README.md.>
- Added F-027 at Critical priority. This finding should be treated as a first remediation candidate because it can produce a false positive in a core evidence workflow.
- No source changes or tests executed. Parser reproduction and official-client interoperability remain NOT RUN.
- The audit register now contains F-001 through F-027. The next checkpoint is to revalidate the PR head and Actions state, then complete report output and CLI evidence-boundary review before preparing a prioritized remediation proposal.

### 2026-12-20 — Repository synchronization checkpoint

- Latest PR #674 head after this audit update: `40738fc5c16f9f4ee2d70c7910f283b2d9900227`; PR remains open and Draft, with exactly the two audit documents changed.
- `main` advanced to `c50e3ffea6efcbb3e8bd1d7d2d22bcac5d170db9` via one commit that changes only `package.json` test-script wiring. The audit branch is therefore now 1 commit behind and 35 commits ahead; GitHub currently reports the PR as mergeable with state `behind`.
- No pull_request workflow runs were returned for the latest audit head. The previously observed large queued Actions backlog remains the last concrete run-state evidence; no successful CI baseline is available.
- Before any source remediation, reconcile the one-commit `main` update into the audit/remediation work branch and rerun/retrigger the required baseline. No synchronization merge was performed in this checkpoint, and no changes were made to `main`.
- The findings register currently contains F-001 through F-027.

### 2026-12-20 — PR/Actions revalidation and failed-check tracking

- Re-fetched PR #674. It remains open and Draft; head is still `42049a181d28e386f19afb2c88386efd2511e6bf`. Base has advanced to `6ec2980ece5dec90a2a22b203a2418876792594a` (the branch comparison must be refreshed before any future source changes).
- Re-read the current `main/package.json` and timestamp command/test files. The CLI timestamp test is wired through `test:ts` and the main `test` script. The existing command test currently treats a bare 65-byte header/version/hash receipt as a successful verification; this directly confirms that F-027 is also encoded as a positive test expectation, not merely an implementation concern.
- Enumerated the latest Actions runs for the audit branch. For head `42049...`, the CI, Security, and most static-analysis workflows are QUEUED; two optional AI review workflows are SKIPPED. No completed failure or success is yet available for this head. On the immediately preceding head `40738fc5...`, four runs (Status Branch Guard, Containers, Accessibility, Performance) were CANCELLED; these are not test failures and do not provide a valid pass/fail baseline. One older run on `e81af799...` was also cancelled.
- Important distinction for remediation: do not label cancelled/queued runs as failed. Continue tracking every completed `failure`/ `timed_out`/ `action_required` result by head SHA and workflow, inspect its job logs, and fix only reproducible causes on the audit branch. Re-run checks after fixes and record the exact new head SHA.
- No workflow was rerun, no application code changed, and no changes were made to `main`.
- Next action: continue the CLI evidence-boundary audit (report serialization, output path handling, overwrite/partial-write behavior, and report provenance), then append any substantiated findings and the per-commit Actions failure ledger. The current Actions backlog is still queued, so baseline CI remains NOT RUN/INCOMPLETE.

### 2026-12-20 — CLI DID key custody and identifier review

- Reviewed `cli/commands/did.js` and the current CLI tests. Added F-028 (private PKCS#8 key is serialized in plaintext to the default `did-identity.json`, without encryption or restrictive file creation policy) and F-029 (the purported `did:key:z...` value is produced by truncating Base64URL-encoded PEM text rather than Multicodec(raw public key) + Multibase encoding).
- F-029 was checked against the W3C Community Group did:key method specification, which defines the identifier as a Multibase encoding of the Multicodec public-key type plus raw public-key bytes: <https://w3c-ccg.github.io/did-key-spec/.>
- These findings affect a core identity workflow. Do not remediate only the display string: key custody and DID derivation must be corrected together, with tests that resolve the DID independently and verify signatures using the resolved public key. RSA support requires an explicit profile/interop decision rather than assuming every generated key type is valid for did:key.
- No application code or tests were changed or executed in this review step. No Actions reruns were initiated; this remains a static audit finding set.
- Next: continue examining CLI evidence report generation/provenance and output persistence. Record any additional finding only when the complete dataflow and user-visible claim are substantiated; then refresh the PR Actions ledger and triage any completed failing job logs.

### 2026-12-20 — Forensic report provenance and Actions review

- Added F-030 after reviewing the complete `cli/commands/forensic.js` result path: the saved forensic JSON report lacks a digest binding it to the exact input bytes and lacks report/tool/analyzer/configuration version metadata. The report currently identifies the input by basename, size, and type, while emitting risk scores and forensic signals. The finding recommends a versioned, hash-bound report envelope and deterministic verification tests.
- Revalidated Actions history across the first two retrieved pages for this branch. No completed `failure`, `timed_out`, or `action_required` result was present in those returned branch runs. The observed terminal outcomes were cancellations (for example, branch-guard/container/accessibility/performance jobs) and skips; many other jobs remained queued. These must not be represented as test failures or passes. This retrieval is not a complete historical export of the repository's entire Actions history.
- Current PR #674 state at this checkpoint: `448b3c3f7fc9fa59d7f45a795e89c6ce5ad0a3da` head, base `c50e3ffea6efcbb3e8bd1d7d2d22bcac5d170db9`, open/Draft. The branch comparison reports it is synchronized with base (40 commits ahead, 0 behind at the previous comparison checkpoint); re-check the comparison after this documentation commit.
- No application source code or tests were changed or executed. No failed-job reruns were requested because the branch history inspected so far did not expose a completed failing job to diagnose. Continue monitoring the new head's queue and inspect job logs immediately if any check completes unsuccessfully.
- Current findings register: F-001 through F-030. Next review: continue CLI evidence packaging and report verification, then prepare remediation sequencing for the critical identity/timestamp/C2PA claims and capture a completed CI baseline before broad code changes.

### 2026-12-20 — CLI output persistence and Actions queue recheck

- Reviewed the shared `cli/utils.js` output helper and timestamp proof writer. Added F-031: output paths are written directly with `writeFileSync`, silently replacing existing destinations and without temporary-file/atomic-replacement handling. Treat this as an artifact-integrity and accidental-data-loss concern; failure-injection and platform-specific behavior remain NOT RUN.
- Re-read PR #674 metadata. At this checkpoint it is open and Draft, with head `293f6a793e15f1b7fdc56671cd6f2d4c27160de0` and base `c50e3ffea6efcbb3e8bd1d7d2d22bcac5d170db9`. The branch head differs from earlier handoff SHAs; use the live PR head as authoritative and re-check before every subsequent write.
- Retrieved 41 pull_request workflow runs for that head: 39 queued and 2 skipped at retrieval time; no completed failure or success was returned. This is an incomplete/pending CI state, not a passing baseline. Cancelled runs on earlier heads remain distinct from failures. Re-query the exact head and inspect job logs if any run completes with failure, timed_out, or action_required.
- No application source, test, or workflow files were changed or executed in this step. No workflow was rerun and no change was made to `main`.
- Next: finish the CLI evidence-output audit (including report schema/provenance and write failure paths), then prioritize remediation across F-027–F-031. Do not mark the timestamp, DID, or forensic-report issues resolved until executable regression and interoperability tests exist.

### 2026-12-20 — CI failure triage and Markdown repair

- Inspected the user-supplied workflow job logs. The listed Markdownlint failures are real and repeatable across multiple runs; they report MD022 (heading spacing), MD032 (list spacing), MD034 (bare URLs), and MD012 (multiple consecutive blank lines) in the two audit documents.
- Applied formatting-only repairs to `docs/engineering/ENGINEERING_AUDIT_PLAN.md` and `docs/engineering/ENGINEERING_FINDINGS_REGISTER.md`. This change is limited to Markdown whitespace and angle-bracket URL formatting; it does not change application code or finding semantics.
- Commits: `18c4603186c410ecad133951008015a53c7dc86c` (audit plan) and `4a64e135437b2ee877cc176a70e19291fe596f57` (findings register).
- Gitleaks job `155991787144` failed because Gitleaks reported `failed to scan Git repository: stderr is not empty`, followed by `no leaks found in partial scan` and action exit code 1. This is an incomplete scan, not a confirmed secret finding and not a clean scan. The log includes a repository-history range and the gitleaks action version; the next step is to inspect the exact git stderr / repository history state and reproduce with the same Gitleaks version and range before changing configuration or suppressing findings.
- Later workflow jobs in the supplied set include successful Semgrep SAST, SonarJS, npm Audit, and TruffleHog Secret Detection. These successes do not supersede the independent Gitleaks failure or Markdownlint failures.
- Validation status: formatting edits made; Markdownlint has NOT YET been rerun on the updated head. Gitleaks remains NOT RUN after triage. No source code or workflow files changed, no failed job was blindly rerun, and `main` was not modified.
- Next: inspect Gitleaks complete logs and workflow configuration, identify whether its Git stderr is caused by shallow/missing history or repository objects, then run Markdownlint against the latest branch head and correct any residual findings before considering CI clean.

### 2026-12-20 — Gitleaks root-cause identified

- Retrieved the complete log for failed Gitleaks job `155991787144` from run `50554826145` and inspected the workflow definition `.github/workflows/secret-scan-gitleaks.yml`.
- Root cause is now explicit: the action invokes `git log -p -U0 --no-merges --first-parent 88ffc9acb9813aacf53e9dd5e354cdf933369329^..c59682e6a0bc244de1fca47c226ed8f5cd78459a`, and Git returns `fatal: Invalid revision range ...`. Gitleaks then reports `scanned ~0 bytes` and a partial scan. The job fails because its computed PR scan range references revisions that are not resolvable in the checked-out merge commit's Git history. This is a scan-range/history-resolution failure, not evidence of a detected secret and not a clean scan.
- The workflow already uses `actions/checkout` with `fetch-depth: 0`; therefore a simplistic shallow-clone explanation is not supported by this log. Do not add `continue-on-error`, suppress Gitleaks, or treat the partial scan as passing. Next remediation should use a range that is demonstrably present (or the action's supported PR base/head inputs) and validate the exact base/head commits with `git cat-file -e` before scanning. Keep full-history scanning where required and preserve nonzero exit on genuine findings.
- The Markdown documents were reformatted in commits `18c4603186c410ecad133951008015a53c7dc86c` and `4a64e135437b2ee877cc176a70e19291fe596f57`. A further plan-only commit records this Gitleaks diagnosis. At the time of recheck, no workflow runs had yet been returned for the then-current PR head, so neither Markdownlint nor Gitleaks can yet be marked PASS after the fixes.

### 2026-12-20 — Batch policy and Gitleaks history-fetch remediation

- Adopted the user's requested change-management policy: combine related edits into one Git commit wherever practical, rather than creating a sequence of tiny commits that each triggers the repository's full Actions matrix. Future work will be staged as a coherent batch, checked before publication, and committed once.
- Confirmed the failed Gitleaks run was for PR #674 and its scan command used `--log-opts=--no-merges --first-parent 88ffc9acb9813aacf53e9dd5e354cdf933369329^..c59682e6a0bc244de1fca47c226ed8f5cd78459a`. GitHub's PR commits API confirms `88ffc9...` is the first commit in the PR and its parent is `22cb009...`. Gitleaks failed because the parent/range was not resolvable in the runner checkout; it scanned approximately zero bytes. This is a failed/incomplete scan, not a leak finding and not a clean result.
- Updated `.github/workflows/secret-scan-gitleaks.yml` to explicitly fetch the PR base branch and fail closed unless the webhook base SHA exists and is an ancestor of the checked-out PR merge SHA. Kept full-history checkout and the pinned Gitleaks action; did not weaken detection, ignore errors, or use `continue-on-error`.
- Rationale is consistent with the Gitleaks project's documented invalid-revision-range issue and reports recommending explicit base-branch fetch. References: [Gitleaks issue #1306](https://github.com/gitleaks/gitleaks/issues/1306) and [Gitleaks Action releases](https://github.com/gitleaks/gitleaks-action/releases) (v3 behavior unchanged).
- The Markdownlint formatting corrections are already in the current branch; this batch does not create additional commits for those same changes. Markdownlint and Gitleaks have NOT yet been rerun against the resulting commit, so the repair remains pending CI confirmation.
- Next: after this single batch commit triggers Actions, inspect the exact Gitleaks and Markdownlint job conclusions and logs. If the base fetch guard passes but Gitleaks still cannot resolve its computed first-commit parent, replace the action's implicit range with an explicit, verified range in a separately reviewed follow-up batch; do not mask the error.

### 2026-12-20 — Face CSPRNG fail-closed remediation staged

- Confirmed the three audited Face RNG downgrade paths: WebAuthn challenge generation, FaceCrypto salt/IV generation, and FaceFuzzy random-secret generation.
- Removed each `Math.random()` fallback. The functions now require `crypto.getRandomValues`; missing capability raises a clear error and RNG exceptions are not swallowed.
- Replaced fallback-acceptance tests with negative tests for unavailable WebCrypto and fault-injection tests for throwing `getRandomValues`.
- Updated findings F-005, F-006, and F-012 to distinguish code remediation from the remaining local-only WebAuthn trust-boundary question.
- Validation status: source/test changes staged; focused tests NOT RUN locally because this session has no checked-out working tree/runtime. The audit branch's current GitHub Actions matrix is still queued, so CI confirmation is pending. Do not mark these findings closed until the exact jobs pass.
- No changes have been made to `main`; all changes are intended for the existing draft PR #674 in one batched commit.

### 2026-12-20 — OpenTimestamps protocol integration staged

- Replaced the CLI's hand-written 65-byte header/hash parser and raw-digest calendar POST with the repository's bundled OpenTimestamps protocol client.
- CLI and browser paths now deserialize complete detached timestamp files, use the protocol client for creation and calendar upgrades, and invoke protocol verification against the original file.
- A positive verification result now requires a verified Bitcoin block-header attestation. Hash-only matches, pending calendar attestations, unsupported attestations, and verification-backend failures remain explicitly non-success states.
- Removed the fallback that wrote a header/hash prefix when calendars are unavailable. Creation now fails without writing or offering a proof unless at least one calendar returns a valid serialized timestamp commitment.
- Added tests for full proof parsing, rejection of the former bare receipt, pending-vs-verified states, proof upgrade, and the no-calendar fallback. Updated browser E2E coverage to abort calendar requests and assert that no pseudo-proof download is offered.
- The timestamp loader now loads the bundled OpenTimestamps client before the timestamp UI.
- Recorded F-032 for the age/dependency surface of the bundled v0.4.9 client. The code integration does not remove that maintenance risk.
- Validation status: source and tests staged; no local runtime is available. CLI suite, browser E2E, Markdownlint, Gitleaks, and independent OpenTimestamps Python-client interoperability must pass before these findings can be closed.

### 2026-12-20 — OpenTimestamps CI failure analysis and corrective changes

- Reviewed the linked CLI and unit job logs rather than treating the aggregate workflow status as the diagnosis. The CLI job failed because the timestamp command test called a non-public `verifyTimestamp` entry point instead of the documented detached-file `verify()` API; the test now uses `verify()` with calendar upgrade stubbed to avoid network dependence.
- The browser/CLI protocol test suite had two stale expectations: the no-calendar error assertion no longer matched the fail-closed error, and the upgrade regression did not account for multiple attestations attached to the same message. Updated the expected error and replaced the lossy `allAttestations()` Map projection with a recursive traversal of each timestamp node's attestation list and operation children.
- Corrected the ESLint errors reported for the OTS paths: negated client checks, numeric separator grouping, condition ordering, switch-based status rendering, promise rejection chaining, immutable array reversal, and escaped newline literals.
- Added the missing OTS terminology to the spelling dictionary and normalized audit Markdown spacing/links to satisfy Markdownlint.
- The PR-size label workflow failed on a transient GitHub REST HTTP 503 while fetching PR metadata. Added bounded exponential retries for retryable GitHub API statuses and made exhausted transient failures remain visible as workflow failures rather than silently skipping label updates.
- The Reviewdog job also failed while retrieving the PR diff after GitHub returned HTTP 503. This is a GitHub API availability failure, not an ESLint finding; no error suppression or reporter downgrade was introduced. The next run must confirm whether the transient API failure clears.
- Validation status: fixes staged on the audit branch; none of these corrections are considered validated until the new commit's CI jobs complete. The older failed runs remain historical records.

### 2026-12-20 — OpenTimestamps vendor runtime dependency repair

- The CLI suite exposed a second, independent OpenTimestamps integration failure after the protocol test fix: the vendored v0.4.9 bundle eagerly loads `request-promise`, which in turn requires the deprecated `request` package. The repository does not install `request`; the bundle itself emitted the dependency warning and failed while loading, before the timestamp command tests could run.
- Did not add the deprecated `request` package to production dependencies. Replaced the bundle's request-promise adapter with a small Fetch-based compatibility transport that supports GET/POST, binary and JSON responses, explicit HTTP error/status mapping, abortable timeouts, redirect refusal, and bounded response sizes. The CLI continues to override calendar and Esplora methods with its own bounded native-HTTPS transport.
- Updated the desktop asset manifest with the exact SHA-256 and byte size of the patched vendor bundle. Added a network-free test that stubs Fetch and verifies HTTP 404 mapping through the original calendar method, proving the bundle loads without the obsolete package.
- Validation status: source and regression test staged; CI execution and browser-calendar integration remain PENDING. The bundle remains the legacy 0.4.9 protocol implementation, so F-032 remains open for upstream maintenance/interoperability review.

### 2026-12-20 — CI failure closure and face-registry lifecycle remediation staged

- Re-ran the workflows on audit-branch head c6d58007390529606f5d33c2946e3765b89a0752. The formerly failing CLI suite, ESLint Review, Markdownlint, CSpell, CI, Reviewdog, and PR Size Label checks all completed successfully. CLI suite: 920/920 tests passed on Node 24 and Node 26. CI unit suite: 2,735/2,735 tests passed on Node 24. Reviewdog and PR Size Label no longer failed on the transient GitHub HTTP 503 responses. These results apply to the current head only; the earlier failed runs remain immutable historical records.
- Replaced the vendored OpenTimestamps request-promise transport with a Fetch-based compatibility adapter, preserving bounded responses, timeouts, redirect refusal, and HTTP status mapping. The obsolete external request package was not added. The vendor asset manifest hash/size was updated and the bundle load/calendar transport regression passes.
- Face registry hardening is now staged as one coherent batch: IndexedDB bulk replace/merge/clear operations wait for transaction completion; consent erasure clears face and metadata stores and verifies postconditions; passkey activation preflights existing PRF ciphertext and commits templates plus passkey metadata atomically; plaintext backup export requires explicit confirmation; restore stages and validates all entries before a single transaction; PBKDF2 backup entries remain encrypted at rest until unlock; and size/schema/KDF/vector limits are enforced at both UI and registry boundaries.
- Added regression coverage for transaction rollback, mid-batch sealing failure, passkey key-rotation mismatch, explicit plaintext-export consent, late wrong-passphrase preservation, encrypted-at-rest restore, PBKDF2 bounds, and oversized backup rejection.
- First validation run on 491c671: the dedicated CLI suite passed on Node 24 and Node 26. The Node 24 CI unit suite ran 1,098 tests and exposed six regressions (legacy no-KDF envelope compatibility, PRF base64url validation, a test-only fake CryptoKey fixture, oversized-file fixture shape, and passkey test metadata persistence). These were traced to the new validation boundaries/test fixtures and corrected in the follow-up batch; rerun is PENDING. The correction accepts the protocol's base64url PRF envelope encoding, preserves legacy PBKDF2 envelopes without optional KDF metadata, uses a valid CryptoKey in the erase test, fixes the File fixture and persists passkey metadata in the activation stub. IndexedDB write helpers now resolve only after transaction commit. Markdownlint also identified two duplicate blank-line locations, now corrected. Real-browser IndexedDB transaction abort/reload tests and large-file memory tests remain PENDING. Do not close F-010/F-020–F-023 until rerun CI and browser tests pass.
- No changes to main; PR #674 remains the only integration target and must remain unmerged pending explicit approval.

### 2026-12-20 — Atomic CLI output persistence remediation staged

- Introduced one writeFileAtomic() contract for CLI output files: same-directory temporary write, file fsync, exclusive hard-link commit by default, and explicit force:true replacement via rename. Failures clean up temporary files and leave an existing destination unchanged.
- Routed shared outputResult(), writeFileText(), saveImageData(), OpenTimestamps proof creation and upgrade, converter outputs, and direct-output C2PA, DID, watermark, audio-watermark, pixel-injection, and certificate paths through the atomic writer.
- Added --force to output-producing CLI commands. Existing output files are now preserved unless the caller explicitly opts into replacement.
- Added failure-injection tests for fsync failure, original-file preservation, temporary-file cleanup, existing-destination refusal, explicit overwrite, and timestamp proof overwrite policy.
- Validation status: source and tests staged; current face-registry batch's latest CI unit run has one test-only ReferenceError in the new legacy-envelope test, now corrected with an explicit backup fixture. Atomic-output tests and the combined batch have not yet run in CI. Windows/NTFS and network-share validation remain PENDING.

- Latest face-registry CI attempt on 0182581: the dedicated CLI suite and static/security checks passed; the unit job ran 1,099 tests with 1,098 passing and one failing because the new legacy-envelope test referenced a nonexistent makeBackup helper. The test now uses an explicit versioned backup fixture. The corrected face batch and the atomic CLI output changes are awaiting a fresh CI run.

### F-031 follow-up

- The converter now uses a private same-filesystem staging directory and argument-array process invocation for sharp, ImageMagick, and FFmpeg; it commits only completed output via `commitFileAtomic`, refuses overwrite unless `--force` is explicit, and fails closed if no real conversion backend succeeds.
- Converter tests cover shell metacharacters as literal arguments, backend failure, atomic commit calls, and staging cleanup.

### 2026-12-20 — Root-cause closure for the supplied workflow failures

- The CLI loader failure came from the legacy OpenTimestamps bundle's Node transport path pulling in the deprecated `request` dependency through `request-promise`. The vendored transport adapter was replaced with a fetch-based implementation; the application no longer installs or reintroduces the deprecated `request` package.
- The two timestamp unit failures were not protocol regressions: one assertion still expected the pre-hardening error text, and the upgrade test did not account for attestations nested beneath timestamp operation nodes. The expected error was aligned with fail-closed behavior and attestation traversal now recursively inspects the protocol tree.
- ESLint's blocking errors in the timestamp command were corrected rather than suppressed. CSpell's protocol/network terms were added to the project dictionary, and the audit Markdown's MD012 spacing violations were removed.
- The PR Size Label failure and one Reviewdog failure were GitHub API HTTP 503 responses, not source-code findings. PR Size Label now retries transient 429/5xx responses with bounded backoff. Reviewdog passed on a subsequent head; retain the distinction that a future GitHub 503 is an infrastructure transient, not an ESLint pass/fail result.
- On the pre-converter-hardening head `be80dfe7`, all 43 pull-request checks had completed as 41 successes and 2 intentionally skipped AI-analysis jobs. Subsequent converter hardening introduced test-fixture mismatches and Markdown formatting errors in the new follow-up; these are being corrected and must be revalidated on the current head before the PR is considered green.

### 2026-12-20 — PR #674 bot-review and failed-job remediation batch

- Reviewed all 81 unresolved PR review threads: one CodeQL URL-substring finding and 80 Reviewdog/ESLint findings. The ESLint findings cover OTS JSDoc/unused code and dynamic object access, CLI output-path filesystem calls, an unused C2PA import/disable directive, unused watermark imports and incorrect JSDoc, a pixel-injection algorithm lookup, and an unused CLI import.
- CodeQL #1137 was caused by a test asserting that `instructions.includes("opentimestamps.org")`. The assertion now extracts the displayed HTTPS URL, parses it with `URL`, and asserts exact hostname/protocol and empty credentials/port; hostile lookalike hosts and path/query placement are explicitly rejected.
- OpenTimestamps verification now keeps each attestation paired with its exact timestamp-tree message, verifies Bitcoin attestations directly, upgrades Pending-only proofs, and does not call the legacy high-level `verify()` adapter that attempted to load the missing `request-promise` dependency. Hash equality remains insufficient for a verified timestamp.
- Updated CLI/browser timestamp regressions for Pending-only, Bitcoin, hash mismatch, upgrade, and co-located Pending/Bitcoin attestations. Added CLI output-path resolution tests and updated converter test mocks for asynchronous filesystem access.
- Addressed Reviewdog findings by adding typed/descriptive JSDoc, removing unused imports/variables and obsolete lint-disable directives, using a Map for user-selected pixel-injection algorithm lookup, replacing audio/converter path checks with shared or promise-based filesystem helpers, and narrowly documenting the dynamic filesystem operations that are inherent to explicit CLI output paths.
- CSpell findings identified protocol terms (Litecoin, Esplora, Blockstream, block-header, merkle-root, and HASHLIB); these terms are added to the project dictionary rather than disabling spell checks.
- Knip's report includes dynamically loaded browser modules, service-worker assets, worker scripts, test helpers, and tool configs that were not declared as entry points. The Knip configuration now enumerates the loader's runtime scripts, MPA pages, service-worker assets, worker scripts, CLI shell entry, and test helpers. Any remaining entries must be reviewed as truly dormant code rather than suppressed wholesale.
- The reported Markdownlint failures were observed on earlier workflow commits. The current audit documents are normalized for blank-line runs and bare URLs; run Markdownlint on the new batch head before claiming a pass.
- The earlier ESLint-review and PR-size-label jobs also failed on GitHub REST HTTP 503 responses. The PR-size-label workflow already has bounded retries for 429/5xx responses; the reviewdog ESLint step now retries once after a transient action failure while preserving a final failure if the retry also fails.
- Validation status: this batch is staged in Git object blobs but not yet committed. No test or lint result is claimed until a single coherent commit is created and its Actions jobs finish. No changes to `main`; PR #674 remains Draft.

### 2026-12-20 — Follow-up ESLint corrections from the first verification run

- The first post-remediation ESLint Review run reported two blocking errors: a negated-condition rule on the browser OpenTimestamps global lookup and a temporary spread over the pixel-algorithm Map iterator.
- Replaced the browser lookup with the explicit `globalThis.OpenTimestamps || null` access, added return descriptions to the affected OpenTimestamps JSDoc, and explicitly exposed the UI handlers on `globalThis.window` so their HTML event-handler use is visible to static analysis.
- Replaced the temporary iterator spread with `Object.keys(core.algorithms)`, removed unused pixel-injection imports/metadata, and routed extracted output paths through the shared path resolver.
- First-run validation: CodeQL, Semgrep, JavaScript syntax, Prettier, Markdownlint, Spell Check, PR title, branch name, and PR-size-label checks passed. ESLint Review failed on the two errors above and is being rerun; CLI suite and the remaining asynchronous checks were still in progress at the time of this entry.

### 2026-12-20 — Reviewdog follow-up cleanup

- The first Reviewdog pass identified additional non-blocking diagnostics in the changed files after the two blocking ESLint errors were isolated: missing return descriptions on timestamp helpers, a default value embedded in a JSDoc parameter, unused watermark imports, and filesystem-input calls that are necessarily parameterized by explicit CLI paths.
- Added the missing return/parameter documentation, removed unused imports, and placed narrowly scoped security-rule annotations only on the explicit CLI input reads. The shared output-path writer remains protected by exclusive staging and atomic publication; no global lint rule was disabled.
- The first CLI matrix completed successfully on Node 24 and Node 26 with 922 tests passing per run. CodeQL, Semgrep, Markdownlint, CSpell, Spell Check, Prettier, JavaScript syntax, PR title, branch-name, PR-size-label, Knip, and Reviewdog service runs passed. The ESLint Review and aggregate Lint failures were from the first head and are being rechecked on the follow-up commits; CI unit jobs were still running at the time of this entry.

### 2026-12-20 — Converter input-path reviewdog correction

- The unresolved converter review thread pointed to a remaining `fs.existsSync(absPath)` check on a caller-supplied input path. Replaced it with asynchronous `fs.promises.access`, preserving the existing ENOENT user-facing error and propagating other filesystem failures. The filesystem mock in the converter command tests already models the promise-based access contract.

### 2026-12-20 — Hash-check the raw Bitcoin block header

- Replace trust in Esplora JSON `merkle_root`/`timestamp` fields with the documented raw `GET /block/:hash/header` endpoint.
- Verify the 80-byte serialized header by computing SHA-256d and comparing its display-order hash with the block ID returned by the active-chain height index.
- Extract the 32-byte internal-order Merkle root and little-endian timestamp directly from the checked header; pass the exact timestamp-tree node message (without byte-order conversion) to `BitcoinBlockHeaderAttestation.verifyAgainstBlockheader()`.
- Apply the same verification contract in CLI and browser; keep the residual trust boundary explicit because Esplora supplies the height-to-active-chain index and this is not full-node consensus validation.
- Regression tests use non-palindromic digest bytes to exercise endianness and reject a raw header whose hash does not match the indexed block ID. Actions and independent Python-client interoperability are PENDING for this batch.

- Raw-header follow-up detail: the CLI and browser also reject a cryptographically valid header whose embedded Merkle root does not equal the exact OTS timestamp-tree message. The test fixtures use non-repeating digest bytes so endian regressions cannot pass accidentally.

- Raw-header validation checkpoint: the first Actions run passed 924/924 CLI tests on Node 24 and Node 26 and passed Prettier, CSpell, Markdownlint, Gitleaks, and Reviewdog. ESLint found two new `unicorn/no-array-reverse` errors because reversing the SHA256d byte array mutated it. Both paths were changed to use `toReversed()`; CI/ESLint must be rerun on the corrected head.

- The first ESLint correction used `toReversed()` on a Node Buffer digest; Node returns a plain Uint8Array from that method, whose `toString("hex")` is not hexadecimal. Node 26's raw-header integration test exposed this. The CLI now explicitly wraps the non-mutating reversed bytes in `Buffer.from(...)` before hex encoding. This preserves the non-mutating rule and the exact Bitcoin display-hash representation; fresh Actions validation is required.

### 2026-12-20 — Final unresolved review-thread cleanup

- Rechecked PR #674 at head `33e1596a6e8eddd9593ff31c73777d34baebab4f`; all 44 reported pull-request checks were completed successfully, but five inline review threads remained unresolved.
- Confirmed the CodeQL URL-substring finding was already corrected in `cli/tests/timestamp_test.js`: the test extracts the URL, parses it, and asserts the exact HTTPS hostname and absence of credentials/port. The hostile lookalike-host cases remain covered.
- Removed a duplicated ESLint suppression in `cli/utils.js` and an obsolete suppression in `cli/commands/converter.js`; no rule is disabled to hide an active finding.
- Replaced the browser Bitcoin-header byte-fill loop with a bounded `Uint8Array.from` conversion after strict 160-hex-character validation, avoiding a dynamic indexed write flagged by `security/detect-object-injection`.
- Replaced the CLI block-hash string inequality with `crypto.timingSafeEqual` over the two already validated 32-byte hexadecimal hashes. The compared values are public block identifiers; the change also makes the comparison semantics explicit and removes the Reviewdog timing-attack diagnostic.
- Validation for this follow-up: NOT RUN yet. A single consolidated commit will be created; fresh GitHub Actions results are required before marking these review threads closed or claiming the follow-up is green.

### 2026-12-20 — OpenTimestamps parser hardening against current upstream baseline

- Reviewed the official JavaScript client source and release state: upstream JavaScript 0.4.9 has not had a repository commit since 2022-03-30. The official Python client/library released 0.8.0/0.5.0 on 2026-10-27 with security and malformed-proof handling fixes.
- Confirmed a protocol-parsing difference in the legacy JavaScript implementation: it stores fork operations in a JavaScript Map keyed by object identity, so semantically duplicate operations can survive deserialization, while the official Python 0.5.0 parser explicitly rejects repeated operations. The JavaScript varuint reader also has no encoded-length bound and relies on 32-bit bitwise arithmetic.
- Added adapter-level strict parsing in both CLI and browser: at most nine varuint bytes, rejection above JavaScript's safe-integer range, duplicate-operation detection at every timestamp-tree node, a 256-node recursion limit, and a 32-bit Bitcoin block-height ceiling.
- Added regression tests for repeated operations in a fork, overlong varuint encodings, and out-of-range Bitcoin heights in both execution paths.
- Upstream evidence: official release notes for `python-opentimestamps-v0.5.0` and `opentimestamps-client-v0.8.0`; upstream JavaScript repository history and npm package metadata. The reported npm dependency audit findings are not equated with vulnerabilities in the locally bundled artifact because its transport and packaging differ.
- Validation: NOT RUN yet on this follow-up commit. Require CLI matrix, browser tests, ESLint/Reviewdog, Markdownlint, CodeQL, and independent Python 0.5.0 interoperability before closing F-032.

- Added a dedicated CI interoperability job using the official `opentimestamps 0.5.0` Python library. It generates a JavaScript proof with Calendar + Bitcoin attestations on the same message, verifies it against a synthetic 80-byte header, and confirms the Python parser rejects a duplicate-operation fork. The job's first result is pending.
- Extended malformed-proof tests to cover safe-integer overflow and excessive timestamp-tree depth. The Python interoperability job now installs the official package into an isolated virtual environment to avoid PEP 668/system-Python conflicts.
- Reworked both Python interoperability shell commands as YAML folded block scalars. This avoids ambiguous embedded quoting and allows actionlint to parse the workflow reliably.
- Removed the duplicate blank line reported by Markdownlint (MD012) in this audit plan.
- Replaced the URL-substring extraction in the upgrade-instructions test with an exact expected-line assertion. Since the product emits a fixed official URL, comparing the complete generated line is stricter than extracting and partially sanitizing a URL; lookalike-host test cases were removed because they only tested the platform URL parser, not this implementation.


### 2026-12-23 — DID CLI key protection and identifier correctness

- Corrected F-028's prior permission assessment: writeFileAtomic() creates its same-directory staging file with mode 0600; on POSIX the published hard link retains that mode. The earlier assertion that the current writer ordinarily creates a 0644 file was stale. Windows ACL behavior remains platform-dependent and requires validation.
- Implemented a versioned encrypted DID identity envelope: PKCS#8 private keys are protected with scrypt (fixed bounded parameters) and AES-256-GCM; salts and nonces use Node's CSPRNG; authentication tags are verified before key use. KDF parameters are fixed and validated rather than trusted from identity-file input.
- New identities no longer serialize plaintext private keys. Interactive passphrase entry is non-echoing and requires confirmation; non-interactive use must explicitly select --passphrase-stdin and provide two lines during generation or one line during signing. Passphrases are never accepted as command-line arguments.
- Corrected DID construction for Ed25519 and P-256 using public-key bytes, registered multicodec varints, and base58btc multibase. RSA is rejected for did:key generation in this CLI because this profile does not define a supported RSA encoding.
- Signing validates that the public key derives the stored DID, decrypts only for the operation, and uses the selected algorithm's signing operation. Legacy plaintext identity files fail closed.
- Added tests for Ed25519/P-256 multicodec payloads, encryption/decryption and authentication failure, bounded KDF parameters, plaintext-key absence, POSIX file mode, legacy rejection, and an Ed25519 signing/verification round trip.
- Local test execution: NOT RUN in this remote GitHub editing session. Required validation: npm run test:core, CLI suite on Node 24/26, ESLint/Prettier/CSpell, CodeQL, and full CI on the consolidated commit. Windows ACL behavior and independent did:key resolver interoperability remain NOT RUN.
- Next action: inspect the updated DID command and tests on the new head, then use fresh GitHub Actions results to resolve any failures before moving to the next critical finding.


### 2026-12-23 — C2PA reader verification and trust-state semantics

- Replaced both browser Reader call-site overrides that disabled verifyTrust and verifyAfterReading with a single createVerifiedC2paReader() helper using one immutable policy that explicitly enables both checks. Added a direct regression test for the helper's effective settings. The official C2PA settings reference states that trust verification is required by the specification and that disabling post-read verification risks reading an invalid manifest.
- Removed the unconditional __testCert marker and its warning block. The old read handler marked every manifest as a test certificate, so the warning was not certificate-specific; the Valid/Trusted validation explanation now carries the actual trust result.
- Corrected validation presentation: only Trusted receives a success badge. Valid (including the legacy "ok" spelling) is neutral and explicitly says cryptographic integrity passed but signer trust was not established. Invalid is presented as a warning. This keeps signature/content integrity separate from certificate trust.
- Added regression tests for the shared verification settings and Valid/Trusted/Invalid display semantics.
- External reference: https://opensource.contentauthenticity.org/docs/manifest/json-ref/settings-schema/ (verify_trust is required; verify_after_reading defaults true and disabling it risks reading an invalid manifest).
- Validation: NOT RUN locally; require C2PA advanced tests, browser tests, ESLint/Prettier, and GitHub Actions on the consolidated commit. Trust-list behavior with the bundled test certificate remains to be confirmed in a browser integration fixture.


### 2026-12-23 — Disable non-conformant CLI C2PA signing and verification

- Confirmed the CLI writer embedded a custom JSON object in JPEG APP11 / PNG caBX markers, while the reader parsed that JSON and the verifier checked a project-specific signature. A legal container marker does not make its payload a C2PA Manifest Store; this path must not claim C2PA creation or verification.
- Removed the CLI's embedded test private key and certificate chain, the proprietary signing/verification routines, and the sign/verify command behavior. Those actions now fail closed with an explicit explanation that official C2PA Node SDK integration is required.
- Retained read mode only as non-validating payload inspection. Reports explicitly state C2PA validation was NOT PERFORMED and conformance was NOT ESTABLISHED. The reader distinguishes the old RedoSan JSON envelope from raw/unrecognized payload bytes and reports PNG chunk CRC/type metadata without treating those checks as C2PA validation.
- Strengthened the browser signing notice: its embedded signer is demo-only, its key is public in source, and its test certificate does not establish authorship or trusted production identity.
- Replaced tests that expected fake C2PA signing/verification with regression tests for fail-closed behavior, legacy payload identification, raw payload extraction, CRC boundaries, and explicit non-validation reporting.
- Validation: NOT RUN yet on this batch. Require CLI suite on Node 24/26, C2PA advanced tests, ESLint/Prettier/CSpell, CodeQL, and full PR CI. Official Node SDK integration and independent c2patool interoperability remain NOT RUN.


### 2026-12-23 — Enforce Voice anti-spoof model integrity by default

- The Voice anti-spoof registry already contained SHA-256 digests for both committed ONNX assets, but load() ignored those values and defaulted expected to null. Verification was also skipped whenever a runtime object was injected, which made a test/integration hook a production bypass.
- load() now uses the registry digest for registry URLs, requires an explicit digest for any custom model URL, validates digest syntax, and verifies bytes by default regardless of runtime injection. Only the explicit verifyModel:false option bypasses verification; tests use this deliberately.
- Added tests proving registry-digest fallback is used with an injected runtime, a mismatch prevents session creation, and a custom URL without an explicit digest is rejected.
- Validation: NOT RUN yet on this batch; require Voice anti-spoof tests on Node 24/26 plus ESLint/Prettier and full PR CI.


### 2026-12-23 — Repair VoiceEngine asynchronous template-protection contract

- VoiceTemplateProtection.generate() is asynchronous and requires a secret. VoiceEngine previously called it synchronously with only the descriptor in both registration and registry verification, then dereferenced Promise properties.
- Added an explicit templateSecretProvider constructor dependency. Registration and verification await the provider and await generate(); the provider receives only operation and label. VoiceEngine never invents or persists an ephemeral secret and fails closed when the provider is missing or returns an empty value.
- The provider contract requires a stable user-controlled secret for a given identity across registration, verification, and reloads. The secret is not copied into reports or registry metadata.
- Added integration tests against the real asynchronous VoiceTemplateProtection module for registration, verification, and missing-provider refusal. Existing fake template-protection tests now provide an explicit test secret.
- Residual: the separate browser UI still maintains its own module-scoped template secret; its lifecycle and cryptographic strength remain under F-015 and require a dedicated user-key lifecycle change.
- Validation: NOT RUN yet on this batch; require VoiceEngine tests on Node 24/26 and full PR CI.


### 2026-12-23 — Wire Voice biometric tests into CI

- Found that package.json defined test:voice, but neither the CI unit command nor the dedicated CLI push/PR workflow invoked it. As a result, VoiceEngine and anti-spoof regressions could be merged without executing their tests.
- Added test:voice to the full npm test script, the CI Node 24/26 unit matrix, and the dedicated CLI/Voice workflow. The quick test script remains intentionally smaller.
- This makes the VoiceEngine async-template and model-digest regression tests part of the normal push/PR validation path.
- Validation: workflow wiring and Voice suite execution are pending the new Actions run.


### 2026-12-23 — VoiceEngine implementation landed after CI wiring

- The dedicated CLI/Voice workflow was first wired to run test:voice. This follow-up now includes the VoiceEngine implementation and real asynchronous integration tests in the same branch state, so the workflow validates the actual fix rather than only the existing test suite.
- Registration and verification now await template-secret resolution and template generation. The missing-provider test confirms no registry write occurs when a stable secret cannot be obtained.
- Validation: pending the new head's Node 24/26 CLI + Voice workflow run.


- First Voice suite run on Node 24 exposed two test-fixture issues: one older registration fixture constructed its template-protection object through a local variable and therefore did not receive the explicit test provider; requiring the real module also populated the global fallback and invalidated the explicit-null test. Added the missing provider and isolated the real module from the global fallback. The implementation remains unchanged; rerun required.
