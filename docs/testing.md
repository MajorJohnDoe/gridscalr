# Testing, fuzzing and visual review

GridScalr uses several test layers. Run the focused command for the area you
changed, then `npm run check:local` and `npm run check:affected` before you push.
`npm run check:full` is broad, release or offline CI-equivalent verification.

| Command | Covers |
| --- | --- |
| `npm run setup:worktree` | Prepares a phase worktree: replaces a symlinked `node_modules` with a real `npm ci --prefer-offline` install and leaves a real one alone. `--browser` also installs Chromium with the CI retry and fallback. |
| `npm run check:local` | The parallel pre-push fast lane: every guard, docs, site build and check, formatting, lint, translations, themes, the Vitest unit and robustness suites and the production build (which includes the one `tsc --noEmit`). Bounded concurrency, buffered non-interleaved output, clear PASS/FAIL/SKIP summary, fail-fast by default (`--no-fail-fast`, `--concurrency <n>`); dependent steps stay ordered. No browser, Rust or network audit. |
| `npm run check:affected` | Focused suites selected by changed files against a base ref plus staged/unstaged/untracked files: UI -> browser suites; save/page/source -> `tests/robustness/`; Rust -> cargo fmt/check/test; visual/docs-capture -> visual and docs-capture dry run. Global/config/shared/unknown files and failed diffs fall back conservatively. `--base <ref>`, `--list`. |
| `npm run check:full` | Broad/release/offline verification: the fast lane with unit tests replaced by one coverage run, plus the dependency audit, every browser and accessibility suite, the performance budget and `cargo fmt --check`, `cargo check` and `cargo test --lib`. Full-only steps run sequentially. |
| `npm run workflow:metrics` | Read-only CI/PR workflow metrics: p50/p95 per lane, failed/cancelled %, runs per merged PR, PR size, review rounds and findings from verdict comments, review-to-merge time, reverts, AGENTS.md size and explicit unavailable local-only fields. `--input <json>` is offline and needs no secrets. |
| `node scripts/verification-evidence.mjs --text-file <file>` | Parses the PR/commit verification evidence lines (`- command: ... \| exit: ... \| artifact: path\|sha256:...\|none`); CI runs the base-commit copy on `pull_request` and `merge_group` in observe mode (`VERIFICATION_EVIDENCE_MODE=off\|observe\|enforce`, default observe). `tests/verificationEvidence.test.ts` proves complete/missing/`none`, modes and base-commit wiring. |
| `node scripts/reliability-checklist.mjs --base origin/main` | Advisory diff-triggered checklist: selects rows from changed files and prints the check plus a real GridScalr incident/issue link. CI runs the base-commit copy in observe mode. `tests/reliabilityChecklist.test.ts` proves known triggers and the no-trigger case. |
| `node scripts/eval-pack.mjs --validate` / `--show <id>` | Validates the real-task eval pack in `docs/evals/tasks.json` and its fixture hashes, or prints one task/runbook; offline, no secrets. `tests/evalPack.test.ts` proves the pack and CLI. |
| `npm test -- --run` | Model, I/O, project-file, source-storage, report, PDF, geometry and package logic in Node, including `tests/robustness/`. `tests/invariantProperties.test.ts` adds fast property/differential tests for schema 1-34 migration idempotence, geometry/quantity oracle and PDF export idempotence. |
| `npm run test:robustness` | The robustness gate only: seeded page and save sequences, concurrent and crash-safe writes, the schema 1–34 migration corpus, source storage, page-excerpt managed files and empty projects. |
| `npx vitest run tests/pageExcerpt*.test.ts tests/robustness/pageExcerpt*.test.ts` | Page-excerpt crop model and PDF placement for all rotations/paper sizes, vector/text preservation, TIF source conversion, encrypted-source refusal, preview 2048 px cap, V5 crop dialog keyboard/pointer/touch behavior, add-page and new-project flows, embedded browser/recovery round-trips, copy/conflicted/copy-failure materialization, source replacement/reload/relink clearing and rollback, post-materialization save-conflict copies, package size accounting, project-identity pending prune and managed-file save/collision/abort invariants. `node scripts/page-excerpt-verify.mjs` drives the real browser flow with partial A3/A2 crops, TIF input, canvas-pixel and source-hash assertions, writing gitignored evidence to `artifacts/page-excerpt-765/`. |
| `npx vitest run tests/agentShellGuard.test.ts tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts tests/agentShellSecurityRegression.test.ts` | Agent workflow controls: attack and normal command corpora, shell parser chains/subshells/env prefixes/base64-like encodings, role separation, OpenCode hook wiring, Git option/secret-path hardening, full-command tool-hook enforcement, gh token exposure, Git hardening/worktree-force blocking, sandbox invocation, model-pin/no-secret drift and CODEOWNERS/protected-path intent. See [`agent-security.md`](agent-security.md). |
| `npm run test:coverage` | The same suite with V8 coverage and the CI thresholds. |
| `npm run test:ui` | Playwright smoke flow through the browser fallback: open, measure, help, save, package menu state, and themed Layers inset surfaces (Light Green, System-light, Medium Grey and each dark palette). It also asserts the hidden open-pages row on the welcome screen and a zero-page project at 1440 × 900 and 1024 × 700 (status bar 28 px, workspace keeps the free space), and the two-tab close geometry with a left-edge tab click. It drags a page, a layer and a takeoff builder column and asserts, during the gesture, that the insertion line is visible at the landing slot, follows the pointer, paints above the panels, and that the moving rows are held. |
| `npm run test:tabs` | Playwright open-pages flow: one seeded preview, preview replacement, the quick second-click pin, tab menus from pointer and keyboard, close and close others, roving focus and activation keys, rename and reorder label/order rules, page-delete pruning and the hidden zero-page row. |
| `npm run test:import` | Playwright import flow: thumbnail picker, page-scoped layers, undo, redo and source-file immutability. |
| `npm run test:canvas` | Pointer-level canvas gestures: draw, resize, rotate, text, locks, crop and split view, Tool Chest image/SVG placement, and the browser fallback SVG picker where a rejected file shows the disabled raw fallback action with its desktop-only explanation while an accepted file still imports as vector. |
| `npm run test:count` | Count types, placement, pieces per object, Markups filtering and quantities. |
| `npm run test:touch` | Two-finger pan, pinch zoom, pen priority, palm rejection, long-press and one-finger count placement. |
| `npm run test:a11y` | Automated axe check of the welcome screen, the shell, the Tool Chest panel and the Manage Tool Chest workspace dialog (including its empty-set state), the shipped dialogs including the raw SVG fallback results dialog, the danger confirmation and the custom-fields and placed-table inspector sections; serious and critical violations fail. |
| `npm run test:touch-targets` | Every visible control on the shell, Layers, Markups, the Manage Tool Chest workspace dialog and the main dialogs is at least 24 × 24 CSS px with an emulated coarse pointer; Space link/unlink panel controls are at least 44 × 44 CSS px in wide and narrow layouts. |
| `npm run test:ui-scale` | The shell, menus and dialogs — including the Manage Tool Chest workspace — stay usable at 100 %, 150 % and 200 % UI scale. |
| `npm run check:performance` | The deterministic reference project against the budgets in [`limitations.md`](limitations.md). |
| `npm run test:visual` | Browser and dialog pixel comparison against the committed documentation screenshots. |
| `npm run check:file-budgets` | Blocking line budgets for frontend and Rust source files, with reviewed exceptions for legacy modules. |
| `npm run check:modules` | Foundation feature `index.ts` surfaces, deep-import boundaries from ADR 0013, and the Rust command cap and module wiring in `rust-commands.json`. |
| `npm run check:docs` | Links, anchors, images, tool coverage, schema references, screenshot freshness, and the shortcut tables in `docs/shortcuts.md` and `README.md` against `src/ui/shortcuts.json`. |
| `npm run test:docs-capture` | The documentation screenshot steps and locators, written to a temporary folder instead of `docs/screenshots/`. Runs in `docs-capture.yml` weekly, on demand and on a `docs-capture` label. |
| `npm run check:dependencies` | `npm audit` and `cargo audit` against the reviewed allowlist in `security/dependency-allowlist.json`; fails on a new moderate-or-higher advisory, an expired entry or a stale entry. |
| `npm run check:actions` | Every remote `uses:` reference in `.github/workflows` is a 40-character commit SHA with a `# <version>` comment, and one action release never carries two SHAs. |
| `npm run check:agents` | Root `AGENTS.md` stays within its 150–250 line / 10–15 KB budget with all required pointers; path-scoped `AGENTS.md` files stay concise; the three agent files keep one model pin and the permissions/no-subagent-depth baseline; every `SKILL.md` is under 20 KB with a description; the skills README table, provenance, licence and third-party review rule stay intact; relative links and skill pointers resolve. Pure rules live in `scripts/agent-{policy,doc}-rules.mjs` and are tested by `tests/checkAgents.test.ts`. |
| `npx vitest run tests/releaseArtifactCheck.test.ts` | The release-artifact rules: universal versus thin `lipo` output, bundle identity, `Info.plist` version, checksum listings, and the release workflow wiring that runs them. |
| `npm run check:themes` | Theme token completeness (including the Layers inset surfaces and the dialog steps — Steel, Medium Grey and the light palettes define their own, the other dark palettes share the fixed ramp in `tokens.css`, #556) and WCAG AA contrast checks for the seven selectable palettes. |
| `npm run theme:preview` | Captures a candidate palette from `docs/theme-preview/` over the demo project (`--themes=light,navy` by default). |
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Atomic saves, verified managed source copies, package create/inspect/extract, manifest limits, checksums, cancellation, ZIP traversal and symlinks, plus the raw SVG native renderer input gate, paint pre-pass, resolved-tree caps (including valid local `<use>` rendering), inspect rewritten-XML cap, PNG byte-cap boundary, bundled font hashes, deterministic PNG/text output and panic containment. Runs on the Ubuntu `rust` job and on all three `desktop` matrix entries, Windows and macOS included. |
| `npm run bench:history` / `npm run bench:large` | Synthetic undo/history timing and the large-project reference benchmark documented in `docs/limitations.md`. |

## Agent workflow security checks

Agent role separation, the OpenCode shell allowlist and pre-execution hooks,
Git hardening and the sandbox recipe are covered by
`tests/agentShellGuard.test.ts`, `tests/agentSecurityPolicy.test.ts`,
`tests/agentSecurityHardening.test.ts` and
`tests/agentShellSecurityRegression.test.ts`, and documented in
[`agent-security.md`](agent-security.md). The guard relies on the verified
OpenCode 2.1.4 plugin surface (`.opencode/plugins/agent-shell-guard.js`),
including the full-command `tool.hook("execute.before")` enforcement; it is
defence in depth, while the container and separate least-privilege identities
remain the security boundary. `npm run check:agents` guards the agent
instructions, model-pin parity, permissions baseline, skills size/table/provenance
and pointers; `tests/checkAgents.test.ts` proves each failure. Run the focused
tests above after changing `.opencode/**`, `scripts/agent-*`, the Git helper or
the sandbox recipe; `check:local` also runs them in the unit suite.

## Local gate, worktree setup and CI lanes

`npm run check:local` runs the pre-push fast lane from the shared catalogue in
`scripts/gate-steps.mjs`: `check:versions`, `check:file-budgets`,
`check:write-sites`, `check:modules`, `check:cycles`, `check:security`,
`check:actions`, `check:agents`, `check:docs`, `site:build`, `site:check` (after `site:build`),
`format:check`, `lint`, `check:i18n`, `check:themes`, `npm test -- --run`,
`test:robustness` and `npm run build`. Independent steps run in a parallel pool
(default concurrency 4; `--concurrency <n>` or `GRIDSCALR_GATE_CONCURRENCY`),
each step's output is buffered and printed as one non-interleaved block when it
finishes, and the final summary lists PASS/FAIL/SKIP with durations. It fails
fast by default (`--fail-fast`); `--no-fail-fast` runs every remaining step and
still exits non-zero if any failed. Dependent steps stay ordered. `npm run build`
is `tsc --noEmit && vite build`, so the production build is the one
`tsc --noEmit` per lane and there is no duplicate type-check step. It never
installs Chromium, never runs Rust and never reaches the network.

`npm run check:affected` classifies the changed files against a base ref
(default `origin/main`, then `main`, then `HEAD`; `--base <ref>`) plus staged,
unstaged and untracked files. UI changes select the browser suites; save, page
and source changes select `tests/robustness/`; Rust changes select
`cargo fmt --check`, `cargo check` and `cargo test --lib`; visual/docs-capture
changes select `test:visual` and the `test:docs-capture` dry run. Global,
config, shared or unknown files and a failed diff fall back conservatively to
every focused suite instead of skipping one. `--list` prints the selected step
ids without running them. `tests/affectedRules.test.ts` covers the mapping, the
base-ref and working-tree collection and the fallback.

`npm run check:full` uses the full channel: the local fast lane with
`unit-tests` replaced by exactly one `test:coverage` run, then
`check:dependencies`, `coverage`, the browser suites (`test:ui`, `test:tabs`,
`test:import`, `test:canvas`, `test:count`, `test:touch`, `test:csp`,
`test:a11y`, `test:touch-targets`, `test:ui-scale`, `test:visual`),
`check:performance` and `cargo fmt --check`, `cargo check` and `cargo test --lib`
in `src-tauri`. Full-only steps are exclusive and run sequentially after the
fast steps (browser suites share the Vite port and cargo commands share the
target lock). Use it for broad, release or offline CI-equivalent verification,
for example a change to the gate itself or a release candidate; the per-push
loop is `check:local` plus `check:affected`. CI is authoritative on the exact SHA that gets merged: do not report a change as
complete, and do not merge, until the full CI lane is green on that SHA.

The CI workflow consumes the same catalogue through `scripts/run-gate.mjs`:
the guards job runs `--channel ci-fast` or `--channel ci-full-guards`, the
browser jobs run the `ci-browser-*` shard channels defined in
`scripts/gate-steps.mjs` (`ci-browser-a11y` and `ci-browser-shard-1`/`2`), the
performance job runs `--channel ci-performance`, and the dependency and Rust
jobs run their single steps (`--step dependencies`, `--step
rust-format`/`rust-check`/`rust-tests`). The **Release build** workflow routes
its dependency gate through the same catalogue (`--step dependencies --
--report-dir dependency-reports`) and keeps the `dependency-audit` artifact.
`tests/gateSteps.test.ts` proves local/full/CI parity — a step missing from any
channel or shard fails — and that `sharedStepInvocationProblems` rejects a
workflow dependency gate that bypasses the catalogue; `tests/workflowHardening.test.ts`
proves `release.yml` uses the shared dependency invocation and artifact. The
gate tests also prove the full and CI full guards channels run exactly one
coverage step replacing unit tests and one `tsc --noEmit` through the
production build, while the browser shard channels contain only their browser
steps. `tests/ciWorkflow.test.ts`
parses `.github/workflows/ci.yml` with `yaml` and proves the required job names,
the aggregator needs every frontend job and uses only the unconditional
`if: always()` gate (no docs/draft condition that could skip it), the browser shards
declare their `needs`, `test:a11y` is isolated in its own shard, no full
frontend suite is lost or duplicated, the macOS conditions and the absence of
manual gate-step lists. `npm run lint` also lints `scripts/`.

The CI workflow computes `ui`, `rust` and `schema` change classes before the jobs
run. The `schema` class is true for the schema version file, migration and
integrity rules, the legacy fixture corpus or an unreadable `SCHEMA_VERSION`
comparison, and falls back to true whenever classification cannot run:

- the **fast guards lane** runs on every pull request and push (docs, site build
  and check, formatting, lint, translations, themes, guards, the unit suite,
  robustness and build); the **full guards lane** replaces the unit run with one
  Vitest coverage run on a non-draft pull request (including
  `ready_for_review`) or a push to `main` when a frontend file changed;
- the full lane's browser work runs in parallel Chromium-only jobs when a
  frontend file changed: an isolated accessibility job for `test:a11y`, two
  grouped browser shards for the remaining Playwright suites, and a small
  separate performance job (all `test:a11y`, touch-target, UI-scale, visual,
  touch, CSP, import, canvas, count, tabs and smoke suites still run);
- the required `Frontend tests and build` check is a small aggregator job with
  `needs` on the changes and frontend jobs and the unconditional `if: always()`
  gate, because GitHub otherwise skips a dependent job when a needed job fails
  or is skipped and a skipped required check counts as success. It always
  reports, fails if any required frontend job failed or was cancelled, and
  accepts skipped shards only for the intended docs-only or draft cases;
- `cargo fmt --check`, `cargo check` and `cargo test --lib` run when a Rust,
  workflow or toolchain file changed, including a merge to `main`; Windows and
  Ubuntu desktop builds stay strict when Rust, workflow, toolchain or schema
  files changed; the best-effort macOS desktop job runs only on a push to
  `main`, an explicit `desktop-build` PR label or a schema change, never on an
  ordinary PR path;
- a docs-only change therefore skips the browser shards, the Rust build and the
  desktop matrix while the required `Frontend tests and build` and
  `Rust format and check` checks still report success. Docs-only changes do not
  need the full build, but links, images, anchors and instructions must remain
  correct.

### UI text and the i18n gate

- Every user-facing string goes through `t()` with a key in `src/i18n/locales/en.json`
  and the matching catalogs. Use `translate(locale, key, params)` only for
  intentionally locale-specific lookups.
- `npm run check:i18n` scans every `src` directory except `src/i18n`. It fails on
  quoted multi-word prose, single-word literals assigned to `textContent`,
  `innerText`, `title`, `placeholder` or `aria-label`, text passed directly to
  `el(tag, class, text)` or `option(value, text)`, template literals with prose
  outside `${…}`, duplicate catalog keys, missing or extra keys, empty values,
  placeholder drift and invalid ICU.
- `src/i18n/hardcoded-baseline.json` must stay `{}`; do not add exceptions there.
  Deliberately technical English (diagnostics, package-manifest validation,
  Markdown/XLSX internals, developer geometry errors) is excluded by file in
  `TEMPLATE_EXCLUDE_FILES` in `scripts/check-i18n.mjs` with a reason.
- The gate does not scan Rust (`src-tauri`), the `index.html` boot fallback, or
  literal branches inside ternaries such as `cond ? "A" : "B"`; review those
  manually.
- A language change must relabel the open interface without a restart. Add new
  static chrome to `relabelShell()`/`relabelMenuBar()` or render it from `t()` on
  every update, and keep `document.documentElement.lang` in sync. English must stay
  complete; add a locale by adding `src/i18n/locales/<id>.json` and one
  `src/i18n/registry.ts` entry, then run `npm run i18n:types` and `npm run i18n:report`.

### CI and build hosts

- `.github/workflows/ci.yml` drives its lanes from the shared catalogue and shard
  definitions in `scripts/gate-steps.mjs` through `scripts/run-gate.mjs`. CI keeps
  one authoritative run per branch through its `concurrency` group with
  `cancel-in-progress`; every job has a `timeout-minutes` cap, checkout steps use
  `persist-credentials: false` and permissions are least-privilege.
- The system-package and Playwright installation steps retry three times with a
  five-minute cap per attempt. A failure there is a **runner or mirror problem,
  not a code failure**: re-run the job, and if it repeats record an environment
  finding instead of changing code to chase it. Changing application code to
  satisfy a broken package mirror has happened once and cost hours.
- The Linux build host produces a Linux binary, not a Windows `.exe`; use the
  `Release build` workflow for Windows and macOS artifacts. Release workflow
  hardening, action pins, immutable-release flow and supply-chain settings are in
  [`releasing.md`](releasing.md). If GitHub rejects a push because the OAuth token
  lacks a scope, refresh it with `gh auth refresh -h github.com -s workflow` when
  adding or changing workflow files. GitHub CLI authentication stays outside the
  repository; never copy tokens into committed files.
- Fixture facts: `fixtures/industrial-plan.pdf` is three A3 landscape pages
  (ground floor 1:100, mezzanine 1:50, site plan 1:400; page 1 has a 10.00 m
  calibration dimension); `npm run fixture:legacy` regenerates the historical A4
  `fixtures/sample-plan.pdf` only for the Milestone 3 checklist. Browser-only
  development (`npm run dev`) is a UI fallback — native paths and recents need
  Tauri. Do not delete `tests/` fixtures or generated sample files without checking
  which tests depend on them.
- Additional commands: `npm run format:check` (Prettier for source, tests and
  scripts; `npm run format` applies), `npm run i18n:types`, `npm run i18n:report`,
  `npm run theme:preview` (captures previews under `docs/theme-preview/`),
  `npm run docs:demo`, `npm run check:themes` (palette token completeness and WCAG
  AA contrast), `npm run site:build`/`site:check`, `npm run site:capture` (site
  marketing WebP shots, separate from `docs:capture`) and `npx playwright install
  chromium` once for browser suites.
- `npm run check:versions` checks app-version agreement across the four version
  fields; `npm run check:cycles` follows value imports and value re-exports across
  `src`, fails on any runtime import cycle and ignores type-only cycles
  (`tests/cycleGate.test.ts` proves the parser and live baseline);
  `npm run check:security` compares the shipped CSP and capabilities with
  `security/policy.json`, rejects a second page policy and inline styles, and
  verifies the debug-only smoke commands and worker bootstraps (see
  [`security-policy.md`](security-policy.md)); `npm run test:csp` opens the demo
  in the browser fallback, checks the single dev policy, starts the real
  Tesseract worker, and proves a blob worker inherits the policy and cannot fetch
  a remote origin.

### Agent workflow metrics and evaluation

`npm run workflow:metrics` reports CI p50/p95 durations per fast/full lane,
failed/cancelled percentages, runs per merged PR, PR size, review rounds and
findings from `<!-- gridscalr-review -->` verdict comments, review-to-merge
time, reverts and AGENTS.md lines/bytes. Local-only fields (worker context
tokens and compactions) are reported explicitly as unavailable. The collector
uses only read-only `gh` list/view queries and local `git show`/`git log`; pass
`--input <file>` to aggregate a normalized JSON fixture without network or
secrets, or `--since <ISO> --base <ref> --limit <n> --pr-limit <n> --json` for a
reproducible baseline. The pre-B1 baseline at `main@39f4f3f2`, the post-B1-B3
comparison and the owner decision (2026-12-21) are in
[`plan/agent-workflow-handover.md`](plan/agent-workflow-handover.md) and
[`evals/report.md`](evals/report.md): #638 was closed as NOT PLANNED, so the
effort comparison was skipped and the read-only-subagent and DSH sandbox pilots
are not pursued because new models and agent harnesses arrive constantly and
GridScalr must not lock its workflow to a specific AI agent or harness. OpenCode `2.1.4` remains the current tool
standard, the eval pack stays harness-neutral, no results are fabricated, no
default model pin/effort/subagent-depth/harness change is made and no DSH
dependency, network path or secret was or will be added; the runbooks are
unscheduled reference, not open work or commitments. The real-task eval pack
lives in [`evals/README.md`](evals/README.md), which also documents the
recurring monthly metrics cadence, epic retro and size-matched incident/revert
control-group eval (lessons land in checks/templates/skills; no telemetry or
automatic model/depth change; #638 is closed NOT PLANNED and the pilots are not
pursued).

The `Verify` skill (`.opencode/skills/verify/SKILL.md`) is required for UI and
flow changes: it starts the browser fallback or Tauri smoke path, opens the
demo/test project, exercises the changed surface and records command output or
a screenshot/artifact. Verification evidence lines are parsed by
`scripts/verification-evidence.mjs` from the PR body/head commit message; the
CI `Verification evidence` job loads the base-commit script on
`pull_request`/`merge_group`, defaults to observe, supports `off`/`enforce` via
`VERIFICATION_EVIDENCE_MODE`, and is not required yet. The human step to
enforce later is `gh variable set VERIFICATION_EVIDENCE_MODE --body enforce
--repo MajorJohnDoe/gridscalr` plus adding the check as required. The
diff-triggered checklist in [`reliability-checklist.md`](reliability-checklist.md)
is advisory observe output with real incident/issue links; escalation after
three failed fix attempts is recorded in `AGENTS.md` and the conductor prompt.
The `Review verdict` CI job runs `scripts/review-verdict.mjs` from the base
commit on `pull_request` and `merge_group`; it requires a
`<!-- gridscalr-review -->` PR comment whose `Reviewed-commit` is the head SHA,
whose `Verdict` is `pass` or `pass-with-findings` and whose `Open P1/P2` is
`none`, and the latest marked comment wins. It stays in observe mode until the
repository variable `REVIEW_VERDICT_ENFORCE=true`; `tests/reviewVerdict.test.ts`
proves valid, stale, fail, missing, wrong-SHA, open-P1/P2 and latest-wins
cases.

### Worktree `node_modules` and the PDF.js worker

A phase worktree often symlinks `node_modules` from the primary checkout to
avoid a second install. That breaks the full Vitest suite. `src/pdf/pdfRenderer.ts`
imports the worker as `pdfjs-dist/build/pdf.worker.min.mjs?url`; Vite resolves
the `?url` import through the symlink to the primary checkout's real path, which
is outside the worktree root, and rejects it with a `Denied ID` error that names
the outside `pdfjs-dist/build/pdf.worker.min.mjs?url` path. Any suite that loads
the renderer (`tests/appFlows.test.ts`, `tests/pageMenu.test.ts`) then fails at
suite load, not at an assertion.

Run `npm run setup:worktree` from the worktree. It removes only a symbolic link
and installs a real `npm ci --prefer-offline` tree in its place; a real
`node_modules` directory is left untouched, so the primary checkout is safe. Add
`--browser` to install Chromium for the Playwright suites with the same
with-deps retry and browser-only fallback as CI. Use it once per worktree, then
`check:local` can run the whole unit suite.

`tests/pdfExport.test.ts` inspects the produced PDF bytes and objects for the
flattened drawing, optional-content groups (including pdf.js group resolution),
review annotation dictionaries and their off paths. `tests/saveIntegrity.test.ts`
covers conditional writes, conflicted copies, backups and the read-only
**Compare with disk version** summary, including unreadable disk data.
`tests/tiffStoragePolicy.test.ts` pins the TIF storage decision from
[ADR 0015](adr/0015-colour-scan-storage.md): every CCITT strip stays
byte-for-byte identical to the source with no raster growth, a decoded colour
page stays `/FlateDecode` rather than a JPEG re-encode, and the derived PDF is
embedded as base64. A change to the storage mode must update that test and the
ADR together.
`tests/modelBoundary.test.ts` walks `src/model` and fails, naming the file and
specifier, when an import resolves into `src/features`; it has no allowlist, and
`eslint.config.mjs` blocks the same import.

## WebKit tile-path verification (F-149)

The tile cache depends on `createImageBitmap` and `OffscreenCanvas`, and the
browser suites run on Chromium. The packaged debug app therefore runs a tile
probe on every desktop platform, so WebKitGTK and WKWebView are exercised
rather than assumed:

1. `npm run tauri build -- --debug --no-bundle`
2. Run the packaged app against a temporary directory:
   - Linux: `xvfb-run -a src-tauri/target/debug/gridscalr --smoke-test "$(mktemp -d)"`
   - macOS: `src-tauri/target/debug/gridscalr --smoke-test "$(mktemp -d)"`
   - Windows: `Start-Process src-tauri/target/debug/gridscalr.exe -ArgumentList "--smoke-test <dir>" -Wait`
3. Read the `tile path probe` step in that directory's `result.json`. The
   desktop CI matrix runs the same smoke test on Ubuntu, macOS and Windows.

The probe centres the current page at zoom 1, 3 and 6, captures the primary
canvas's base raster through the tiled path and then the whole-page path with
the display-level underlay disabled, and compares the pixels. When the runtime
supports the tile cache, the probe **forces** the tiled path for every capture,
even when the live first-tile cost rule would fall back. Each level therefore
verifies real tile output instead of recording the run-dependent decision of
that rule. The live app keeps the rule; the report marks a forced capture with
`forced: true` so it is never read as the live path. If the runtime lacks
`createImageBitmap`/`OffscreenCanvas`, or the forced capture fails, the level
keeps `tilesUsed: false` and is `not-used`; a capture that never becomes ready is
`unready` instead. Each level gets a verdict: `match`
(≤ 1 % differing pixels and a maximum channel delta of 64), `antialias` (a
difference up to 2 % whose differing-pixel bounds cover at least a quarter of
the page, with a maximum channel delta of 64 and no 1-pixel shift or blank grid
block), `offset` (a non-zero shift materially lowers the difference), `blank` (a
coarse grid block carries drawing in the full page and almost none in the tiled
one), `mismatch`, `unready`, or `not-used` (the platform lacks the tile path or
the forced capture failed). A `not-used` level is never a pass, and the report's
`tilePathExercised` flag is true only when at least one level actually captured
through tiles, forced or not. The step is report-only in the smoke report: it
records the result instead of turning CI red, and a platform fallback is a
reviewed decision, not an assumption.

Observed results (the same numbers are in
[`performance/history.md`](performance/history.md) under the renderer follow-up
entry). The Linux rows are the forced tiled path produced locally on this head
after the F-150 crop-origin fix. The pre-fix macOS and Windows rows are the
packaged CI smoke results from before that fix, kept as the reproduction
record. The probe forces the tiled path, so the numbers do not depend on
which run's first-tile rule fired. The rerun rows are CI run
[48626721925](https://github.com/MajorJohnDoe/gridscalr/actions/runs/48626721925)
(`main` code plus the manual-dispatch trigger, at below-cap geometries):

| Platform and run | Capture | Zoom | Tiles used | Differing pixels | Max delta | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| Packaged local Linux WebKitGTK (832 × 773, DPR 1, after fix) | forced tiled path | 1 | yes | 1 689 / 643 136 (0.263 %) | 3 | match |
| | | 3 | yes | 24 / 643 136 (0.0037 %) | 1 | match |
| | | 6 | yes | 0 | 0 | match |
| Packaged local Linux WebKitGTK, forced device scale 1.25 (after fix) | forced tiled path | 1 | yes | 1 836 / 1 761 276 (0.104 %) | 6 | match |
| | | 3 | yes | 177 / 1 761 276 (0.010 %) | 21 | match |
| | | 6 | yes | 16 / 1 761 276 (0.0009 %) | 1 | match |
| CI macOS WKWebView (before fix) | forced tiled path | 1 | yes | 9 380 / 234 016 (4.008 %) | 161 | mismatch |
| | | 3 | yes | 2 760 / 234 016 (1.179 %) | 119 | mismatch |
| | | 6 | yes | 257 / 234 016 (0.110 %) | 1 | match |
| CI Windows WebView2 (before fix) | forced tiled path | 1 | yes | 12 474 / 266 800 (4.675 %) | 132 | mismatch |
| | | 3 | yes | 6 658 / 266 800 (2.496 %) | 145 | mismatch |
| | | 6 | yes | 6 216 / 266 800 (2.330 %) | 156 | mismatch |
| CI Windows WebView2 (run 48626721925, after fix) | forced tiled path | 1 | yes | 700 / 252 800 (0.277 %) | 5 | match |
| | | 3 | yes | 0 | 0 | match |
| | | 6 | yes | 0 | 0 | match |
| CI macOS WKWebView (run 48626721925, after fix) | forced tiled path | 1 | yes | 6 / 219 596 (0.0027 %) | 1 | match |
| | | 3 | yes | 2 / 219 596 (0.0009 %) | 1 | match |
| | | 6 | yes | 259 / 219 596 (0.118 %) | 1 | match |
| CI Ubuntu WebKitGTK (run 48626721925, after fix) | forced tiled path | 1 | yes | 1 689 / 643 136 (0.263 %) | 3 | match |
| | | 3 | yes | 24 / 643 136 (0.0037 %) | 1 | match |
| | | 6 | yes | 0 | 0 | match |

Every Linux level above recorded `forced: true` and `tilesUsed: true`, so
`tilePathExercised` is true and each level is tile verification rather than a
fallback. The macOS and Windows rows were captured with the forced tiled path as well;
all three platforms' CI reports record `forced: true`. Before forcing, one
`ubuntu-22.04` CI run left zoom 1 and zoom 3 `not-used` while zoom 6 used tiles;
that variability is why the probe forces the path instead of pinning one run. A `not-used` level now means the
runtime lacks `createImageBitmap`/`OffscreenCanvas`, the forced capture
failed, **or the view is cap-bound**: when a cap lowers the render scale below
`zoom × dpr` the tile path is inactive by design, so `tilePathActive()` is
false and the level is `not-used`/`passed: false` even though the behaviour is
correct. A Windows or high-DPR rerun must therefore use a below-cap geometry
for its "match or antialias" expectation (the 1920 × 1080 DPR 2 geometry at
zoom 6 is cap-bound and cannot meet it); a `not-used` at a cap-bound level is
the expected outcome for that level, not a raster mismatch. A capture that
never becomes ready is `unready`. Neither is a pass.

Before the fix, the same Linux WebKitGTK window at 832 × 773 differed at zoom 3
on 15 971 / 643 136 pixels (2.483 %, max delta 171) and at zoom 6 on
5 763 / 643 136 pixels (0.896 %, max delta 156); zoom 1 differed on 1 689
(0.263 %, max delta 3) and was already a `match`. Those verdicts tracked the
crop's fractional device origin: the tile lattice started on whole device
pixels while the whole-page crop origin did not, so the two PDF.js transforms
differed by half a device pixel and the anti-aliased edges moved with it. The
primary raster now expands its shared crop outward to whole device pixels
(`resolveRasterCrop()` in `src/features/tileCache/crop.ts`) and hands the
renderer the one resolved scale. Both measured Linux runs, DPR 1 and the forced
1.25, sit below the 4096 px side and 8 M pixel caps, where the tile path is used
and the alignment scale equals the lattice scale. When a cap binds, the two
scales cannot share a device phase, so the primary canvas uses the single
full-page path for that view; it never renders the same view through both paths
with different scales ([#450](https://github.com/MajorJohnDoe/gridscalr/issues/450)).
The caps, tile lattice, 512 px tile size, budget and queue are unchanged.

The rerun above closes F-150: every level on all three runners is a strict
`match` (`forced: true`, `tilesUsed: true`, `blankBlocks: 0`, `offset: false`,
`bestShift: null`; the residual is at most 0.277 % of pixels at a maximum
channel delta of 5, i.e. antialiased-edge noise invisible at rest, against
pre-fix deltas of 119–161). A cap-bound level still reports `not-used` by
design (see above) and is not a mismatch. The macOS row is CI-runner evidence:
the project has no Mac, so macOS is not a release requirement. The probe
remains report-only, so a platform result is evidence rather than a pipeline
gate; the CI workflow now also accepts a manual dispatch, which reruns the
desktop matrix on demand.

## Module boundaries and the Rust command cap

`npm run check:modules` owns two boundaries. The frontend half is ADR 0013:
every foundation feature has an `index.ts`, files outside a foundation feature
import only that surface, and a feature never reaches into another feature's
internals. The Rust half is the command cap from F-097:

- `rust-commands.json` sets `defaultMax` to 2 and records a reviewed
  `{ "max", "reason" }` count for each module above it. A module that gains a
  command over its cap fails, and so does an exception whose file no longer
  exists.
- every `.rs` file in `src-tauri/src` must be declared by another module, either
  as `mod <name>;` or through `#[path = "<name>.rs"]`, so an orphaned or renamed
  module cannot sit unreachable.

The cap is a boundary, not a cohesion proof: raising it needs a reason that says
why the module still owns one concern. `scripts/rust-module-rules.mjs` holds the
rules and `tests/rustModuleRules.test.ts` proves the default cap, a reviewed
exception, a too-short reason, a stale exception, an undeclared module, and the
shipped tree itself.

## Documentation gates

`npm run check:docs` runs the documentation half of the tooling gates. Besides
links, anchors, images and the schema reference it pins the shortcut tables
(F-100). Update the catalogue in the same change when you add, rename or remove
a documented shortcut row. Deferred documentation is cleared before a release
tag, or earlier when the user asks for a documentation pass.

- `scripts/shortcut-catalogue.mjs` lists every documented shortcut row, the
  table it belongs to and the `tools`/`actions` keys it must quote.
  `src/ui/shortcuts.json` is the single source for the bindings.
- A renamed binding, a row added to one document and not the catalogue, a row
  removed from a document, a binding no table documents, a duplicate row and a
  code a cell quotes that is no longer a current binding all fail.
- The Pages, Layers and Markups keys and the `Ctrl+Y` redo alias live in code
  rather than in `shortcuts.json`, so they are listed as unbound codes and their
  documented text is pinned instead of the binding (F-112).

`tests/shortcutDocs.test.ts` proves each of those failures and checks the shipped
`docs/shortcuts.md` and `README.md` against `src/ui/shortcuts.json`.

The screenshots have a second, cheaper gate than a full recapture.
`npm run test:docs-capture` runs the same ordered steps and the same locators as
`npm run docs:capture`, but writes the PNGs to a temporary folder and leaves
`docs/screenshots/` and its manifest untouched. A renamed panel, a changed
accessible name or a removed dialog fails the run with the locator that broke,
which is the case that broke the 0.25.0 documentation pass (F-101).
`.github/workflows/docs-capture.yml` runs it weekly, on demand and on a pull
request labelled `docs-capture`; it is deliberately not part of every pull
request because it needs Chromium and takes minutes. The full capture and the
review of the changed images remain a documentation pass.

## Website screenshots

`npm run site:capture` writes the marketing screenshots the website uses, one
folder per language: `docs/screenshots/site/sv/` and `docs/screenshots/site/en/`.
It opens the bundled demo project, switches the interface to the requested
language and captures the same seven views in both languages at a zoom where the
drawing fills the canvas. The images are written as WebP so the pages stay light.

The site shots are deliberately separate from the in-app help screenshots:
`docs:capture` always runs in English and rewrites `docs/screenshots/`, while a
Swedish page must not show an English interface. Run `site:capture` when a screen
the website shows changes, then `npm run site:build` and `npm run site:check`.

## File budgets

`npm run check:file-budgets` scans two independent scopes from one
`file-budgets.json` and fails on any file above its budget:

- the frontend: every `.ts` and `.css` file under `src`, default 700 lines, with
  a 400-line directory budget for every file under `src/features/**` unless
  `file-budgets.json` carries a reviewed exception that predates the rule
  (`src/features/schematics/model/sheetTemplate.ts` is the only one), tighter
  limits for other directories and per-file caps for legacy modules;
- the Rust shell: every `.rs` file under `src-tauri/src`, default 400 lines,
  target 300. `*_tests.rs` modules count because they belong to the same module
  surface. `target/`, `node_modules/`, `dist/` and generated files such as
  `src/i18n/types.generated.ts` are not counted.

New files must stay within the target and may never be added to an exception
list. An existing legacy module may keep a per-file exception, which is a cap:
the file may shrink but grows only through a reviewed change. Rust exceptions
must use the object form `{ "max": 445, "reason": "…" }` so the review reason
is recorded next to the limit; a missing or too-short reason fails the check.
The committed Rust exceptions are `commands.rs`, `project_write.rs` and
`source_copy.rs`.

`npm run check:file-budgets -- --update` raises an existing exception to the
current line count and prunes an exception whose file no longer exists (a stale
exception also fails a normal run). It refuses to create a new exception for a
file that is over budget, so a new Rust command must live in its own module
rather than growing `commands.rs` or the package modules. See ADR
[0013](adr/0013-module-first-foundation.md).

`tests/fileBudgetRules.test.ts` proves the pure rules in
`scripts/file-budget-rules.mjs`: a file within budget passes, a new oversized
file fails, `--update` may raise an existing exception, `--update` refuses a
new oversized file, a file over 400 lines in a fresh `src/features/<area>/`
directory fails and is refused by `--update`, a removed exception is stale, and
every Rust exception records a reason.

## Dependency gate

`tests/dependencyGate.test.ts` feeds synthetic npm and cargo reports to the pure
rules in `scripts/dependency-gate.mjs`: a new moderate, high or critical advisory
blocks, an accepted entry passes, an expired or stale allowlist entry fails, a
low finding is reported only, and an unreadable report fails closed.
`npm run check:dependencies` runs the same rules against the live npm registry
and RustSec advisory database.

## Autosave preference

`tests/appPreferences.test.ts` covers the stored shape: defaults, malformed and
per-field invalid input, migration from the pre-autosave shape without losing
language, CSV format or theme, and a round trip with the interval and enabled
flag. `tests/autosavePreference.test.ts` covers the session pause, the supported
interval choices and a fresh module start. `tests/sessionRecoveryController.test.ts`
drives the loop with fake timers and fake IndexedDB: enabled writes after the
debounce, the interval throttles repeated changes, turning autosave off or
pausing cancels a pending write, resuming writes the current revision, and an
explicit structural checkpoint is still written when autosave is off.

`tests/recoveryCenter.test.ts` covers the recovery center: grouping per project
and app instance, newest-first ordering, UTF-8 serialized size, preferred and
fallback selection, older/unknown/missing base-version labels, deletion of only
the selected record from the local store, and the empty-state dialog.

## Recovery byte budget

`tests/recoveryBudget.test.ts` covers retention under a byte budget. It asserts
the documented defaults are a multiple of the 8 MB reference snapshot, that a
persisted `serializedBytes` is used (and corrupt metadata is re-measured), and
that usage reports total and per-project bytes largest first. The pruning order
is tested directly: count overflow oldest first, oldest-first byte pruning,
checkpoints before an autosave at the same timestamp, cross-project pruning when
the origin budget is exceeded, per-project isolation, the newest-autosave and
newest-checkpoint guarantee, the record being written never being pruned, and a
project that alone exceeds the budget keeping its two newest records. The store
tests write large synthetic records through `writeRecord` with a small injected
budget, prove the pruning happens before the write completes, and mock a quota
failure on both `IDBObjectStore.put` and `localStorage.setItem` to prove the
write rejects with an `AutosaveError` whose message names the file save and the
recovery center.

## Project status popover

`tests/statusOverview.test.ts` covers the pure model and the rendered popover.
The model tests assert the save state (saved, unsaved, not saved to a file), the
available actions for clean, view-only, paused-autosave, disabled-autosave,
pending-warning and empty-recovery states, the desktop-only backup rule, and the
newest-backup and time-formatting helpers. The DOM tests render each combination
and check the localized rows, the disabled action with a tooltip, the action
routing and Escape dismissal. The controller tests prove the model reads the live
store, autosave preference and validation result, that the recovery summary
updates after a save, that the backup list is read exactly once per open, that
the browser fallback never reads it, and that a failed read still opens the
popover.

## Conflicted copies

`tests/conflictedCopies.test.ts` covers the strict file-name rule, the
folder-scoped entry filter, newest-first ordering, the total size and the delete
guards. It also drives the dialog and the full flow: opening a copy as its own
project without writing the original, comparing through the revision engine,
reporting an unreadable copy, the confirmed single-file delete, a cancelled
confirmation, the only-surviving-copy guard when the project file is missing, a
look-alike dropped from the desktop result, and a delete that leaves the file in
place. The Rust module has its own tests for the name parser, the folder scan,
the symlink refusal and the single-file delete.

## Robustness gate

`npm run test:robustness` runs only `tests/robustness/`. The normal
`npm test -- --run` suite includes the same files, and CI runs the focused
command as a named step so a robustness failure is visible without reading the
full Vitest log.

| Suite | Protects |
| --- | --- |
| `pageIdentity.test.ts` | A seeded sequence of insert, reorder, duplicate, delete, import, source replacement, bulk edit, undo/redo, save and load. After every step it checks unique IDs, live item, layer-home and layer-page-state references, display page numbers, stable `PageId` bindings, operation-accounted counts and `validateProject()` errors. One import, one reorder, one insert, one bulk duplicate and one bulk edit are each one undo step; single-page delete and duplicate clear history and write checkpoints, and bulk delete clears history once after one checkpoint. |
| `saveConflict.test.ts` | Two writers against one project path. A stale stamp conflicts, the default conflicted copy preserves both versions, overwrite requires an explicit choice, a failed write keeps the previous file and the in-memory project valid, a deleted target is not recreated, and a no-op save does not rewrite. |
| `migrations.test.ts` | One committed fixture per schema 1–34. Each fixture uses that version's structure, migrates to schema 34, preserves its documents, pages, measurements, categories, assets and version-specific fields, produces deterministic page IDs, reports invalid references instead of dropping them, proves schema 24 → 25 does not move source paths, schema 25 → 26 adds no hierarchy, schema 26 → 27 keeps every TIF's embedded PDF byte for byte without adding a cache marker, schema 27 → 28 adds only empty field/space/schedule arrays and default summary cards, schema 28 → 29 adds only an empty template list with every item counted, schema 29 → 30 adds no tool chest or dynamic text, schema 30 → 31 adds no resources, Phase 2 tools or SVG artwork, schema 31 → 32 adds no SVG clips or clip references, schema 32 → 33 adds no rawSvg assets, tools or data, and schema 33 → 34 adds no subgroups or tool membership. `tests/schema28.test.ts`, `tests/schema29.test.ts`, `tests/schema30.test.ts`, `tests/schema31.test.ts`, `tests/schema32.test.ts`, `tests/schema33.test.ts`, `tests/schema34.test.ts` and `tests/rawSvgStorage.test.ts` cover the new entities, custom values, placements, templates, tool sets, dynamic text, schema 31 resources/SVG artwork, schema 32 clip data, schema 33 rawSvg storage/migration/validation/doctor/snapshot/placement, schema 34 subgroup migration/validation/doctor/round-trip, determinism, invalid-reference reporting and doctor repairs; `tests/svgClipPath.test.ts` and `tests/svgClipRender.test.ts` cover local clipPath sanitizer grammar, limits, cycle/reference/units rejections, multi-shape rejection, raw style URL scanning, clip-rule retention, shared scene and canvas/PDF parity; `tests/toolChest.test.ts`, `tests/toolChestState.test.ts`, `tests/toolChestUi.test.ts`, `tests/toolChestPackage.test.ts`, `tests/toolChestStorage.test.ts`, `tests/toolChestStorageUi.test.ts`, `tests/toolChestExchangeV2.test.ts` and `tests/toolChestPackageResources.test.ts` cover schema 33 rawSvg exchange/package resources and Tool Chest copy semantics, tokens, exchange v1/v2, IndexedDB migration/fallback/quota/budgets/GC/thumbnail LRU, the manager Storage view, panel and package opt-in/resources; `tests/toolChestImage.test.ts`, `tests/toolChestImagePlacement.test.ts`, `tests/toolChestImageExport.test.ts`, `tests/toolChestImageUi.test.ts`, `tests/toolChestImageHistory.test.ts` and `tests/toolChestImageLookup.test.ts` cover PNG/JPEG image tools, intake/dedup, placement and temporary overrides, canvas/PDF parity and missing-resource fallbacks, UI picker/drop/thumbnails, history payload exclusion with a large image-set measurement, and snapshot-index lookup without whole-library cloning; `tests/toolChestSelection.test.ts`, `tests/toolChestSelectionLegacy.test.ts`, `tests/toolChestSelectionPrompt.test.ts`, `tests/toolChestSelectionUi.test.ts`, `tests/toolChestSelectionRender.test.ts` and `tests/toolChestSelectionShare.test.ts` cover selection composition validation and snapshot determinism, pre-31 hashless PNG/JPEG/SVG resource hashing/backfill/placement, save across homes, placement/ghost/group behavior, UI save entry and dialog, dynamic-token prompting, canvas/PDF parity, exchange/package/doctor rules and the missing/invalid-resource refusals; `tests/derivedPdf.test.ts` covers the schema 27 cache marker, its key rule and its validation codes. |
| `rawSvgRaster*.test.ts` | `tests/rawSvgRasterModel.test.ts`, `tests/rawSvgRasterController.test.ts`, `tests/rawSvgCanvasPdf.test.ts` and `tests/rawSvgThumbnails.test.ts` cover raw SVG intrinsic-aspect display bucket/DPR quantization and stretched-placement sizing, extreme-value saturation, 300 DPI export caps, cache keys/LRU eviction with current-entry retention, null-bitmap display retry, default-colour normalization, PNG response validation, preview/sharp debounce, stable-identity completion callback dedupe across primary and follower canvases, gesture-begin cancellation and refresh-frame suppression, post-settle sharp/preview scheduling for newly visible items and changed zoom buckets, independent mixed-bucket placement scheduling, cache-hit release of superseded placement work, stale colour preview/sharp discard without caching or notices, coalescing, single-flight concurrency, queued timeout start at dispatch, timeout/error/retry, browser unavailable behavior, canvas/PNG/ghost/PDF parity with hidden/locked/zero-opacity/crop/rotation/opacity and placeholder opacity, viewport-culled PNG preparation, explicit eviction/null-bitmap export failure, thumbnail renderer cache invalidation, lazy tile previews, canvas retry/invalidate store wiring and the refusal of raw markup in `Image`/DOM paths. `tests/rawSvgTrustBoundary.test.ts` scans the raw SVG source surface for `DOMParser`, `new Image`, `URL.createObjectURL`, `<object>`/`<iframe>` and non-icon `innerHTML` sinks, and `tests/toolChestRawSvgUi.test.ts` asserts those runtime sink spies stay uncalled during the fallback flow. |
| `toolChestRawSvg*.test.ts` | `tests/toolChestRawSvg.test.ts` and `tests/toolChestRawSvgUi.test.ts` cover the explicit raw SVG fallback flow: single-read bytes, decoded-byte SHA-256, 2 MiB guard, `svg_inspect_raw` dimensions/timeout/error/retry and browser-unavailable refusal; 256 px preview render validation with `#7aa2f7` before any project or local write, localized EN/SV render/timeout errors, retry and one-step undo; Cancel/Escape/header-close cancellation via a deferred inspect promise leaving no project/local bytes, sets, assets or undo step; accepted SVGs keeping the exact vector path with no automatic fallback; per-file confirmation naming exactly the file(s), warnings and Cancel leaving project/library unchanged; one-step project undo and local write; raw hash dedupe; omitted undo-snapshot payloads and restore; save/update from a placed rawSvg item across homes (and rejection of a rawSvg tool id by the normalized SVG update); exchange v2 and cross-home copy; ordinary annotation drawing-layer placement, `#7aa2f7` ghost/default colour, hidden/locked/view-only and missing-resource label; **Raw** badge, tooltip and native raster thumbnail/preview wired in `ui/tiles.ts`; result-dialog focus retention and summary live region; EN/SV labels and disabled browser-fallback explanation; no raw markup in the DOM; and the real browser file-picker fallback path in `test:canvas`. Package resources and missing-resource placement refusal are covered by `tests/toolChestPackageResources.test.ts` and `tests/rawSvgStorage.test.ts`, not these two files. |
| `sourceStorage.test.ts` | Reference versus managed mode, managed-copy identity, consolidation leaving the original bytes untouched, a changed reference being reported and never auto-accepted, a managed drawing included once in a package, empty project save/load/import, and page identity through reorder, delete and source replacement. |
| `adversarialInputs.test.ts` | The seeded path, archive, project and source-storage corpus described under [Adversarial path, archive and project corpus](#adversarial-path-archive-and-project-corpus): spelling variants, UNC, drive-relative and traversal names, case-variant duplicates, oversized and truncated input, managed-copy destinations, structured errors and the Rust guard inventory. |

The Rust `project_write` tests prove the conditional write rejects a changed
file, keeps the previous file when the replace step fails between the flushed
temporary file and the rename, treats a missing/empty expected hash as the
explicit overwrite path, ignores hash case, and rejects a second writer that
still holds the loaded stamp. It also proves a stale generated temporary sibling
is removed on the next save and that a fresh one is kept. The `source_copy` tests
prove the source bytes are unchanged after a verified copy, that a drawings
folder symlinked outside the project is refused, and that nothing is written
outside the project.

## Path and package hardening tests

`src-tauri/src/path_guard_tests.rs` covers the shared guard: protected source
paths and case variants, Windows drive case and UNC spellings, the `\\?\`
verbatim prefix, relative-path anchoring, distinct case-variant files, managed
folder containment, traversal spellings, a symlink escape, a symlinked project
folder that stays inside, empty and drive-relative targets, the bounded-read
boundary and stale temporary cleanup. `tests/writeGuard.test.ts` covers the
frontend counterpart, including `originalPath` protection and the managed-copy
folder as a protected root. `tests/sourceStorage.test.ts` covers the
out-of-folder warning and its doctor issue without rejecting a legitimate
reference. `package.rs` tests reject traversal, absolute, drive, UNC, backslash
and control-character entry names, an over-limit manifest total, and a
destination volume without free space.

The gate cannot prove a real cloud client racing between the final hash check
and the rename, or a process kill at every possible instruction. Those remain
documented limitations; the tests prove the application-level compare-and-swap
and the readable previous file.

### Rust tests on every desktop platform

The `rust` job runs `cargo fmt --check`, `cargo check` and `cargo test --lib` on
Ubuntu for fast feedback. The job always reports, but its steps run only when a
Rust, workflow or toolchain file changed, including a merge to `main`; a
frontend-only or docs-only change skips them and the required check stays
green. The strict `desktop` job repeats `cargo test --lib` on Ubuntu and Windows
before it builds the shell; it runs when Rust, workflow, toolchain or project
schema files changed and is skipped altogether for docs-only or frontend-only
changes. Its Windows and Ubuntu entries then run the packaged `--smoke-test`.
The separate macOS job runs only on a push to `main`, an explicit
`desktop-build` PR label or a project schema change, never on an ordinary PR
path, and is best-effort (`continue-on-error`): a macOS runner loss,
cancellation or build failure is recorded on that job but cannot fail the
workflow run, while the Ubuntu and Windows entries stay strict. The path guard
encodes Windows and macOS file-system rules, so it has to be exercised on those
platforms rather than inferred from a POSIX run.

`src-tauri/src/path_guard_windows_tests.rs` is compiled on Windows only (the
module is skipped elsewhere, so it may not depend on a POSIX path) and adds the
cases a Linux host cannot express. Every case works in its own
`std::env::temp_dir()` folder named with the process id and a counter, so a
parallel run and a rerun cannot collide:

| Case | Asserts |
| --- | --- |
| Verbatim prefix | `fs::canonicalize` returns a `\\?\` path whose `comparison_key()` equals the same path without the prefix, and `resolved_path()` reaches that key from the spelling built out of `%TEMP%` (an 8.3 short name such as `RUNNER~1`, which the canonical prefix expands). Deleting the verbatim-prefix branch in `comparison_key()` fails this test on every Windows run. |
| Case-insensitive volume | The `PLAN.PDF` spelling of an existing `Plan.pdf` is refused by the write guard. A case-sensitive NTFS folder, which stores two files, falls back to asserting the case-folded comparison key. |
| Trailing dot and space | `Plan.pdf.` and `Plan.pdf `, which Win32 resolves to `Plan.pdf` when it opens the file, are refused as the protected source. |
| Drive-relative | `C:Plan.pdf` and `C:Drawings\Plan.pdf` are rejected as `invalidPath`; a rooted `C:\…` spelling still reaches the normal source comparison. |
| UNC prefix | `\\server\share` and `//SERVER/Share` produce one case-folded key, and the `\\?\UNC\…` spelling equals the plain one. |
| Junction | A drawings folder created with `mklink /J` that points outside the project is refused by `ensure_inside_root()` and by the write guard. When the host cannot create the junction the test asserts that `mklink` recorded a reason, prints it and returns; the verbatim-prefix case above always covers canonicalization on Windows. |

Running the suite on the other two platforms found three Linux-only assumptions,
all fixed here:

- `source_copy.rs` and `source_cleanup_tests.rs` compared a native path with a
  `/`-separated literal. They now compare whole path components.
- A protected source spelled with a `..` component was only refused when the
  process directory needed no symlink resolution. The macOS temporary folder is
  behind `/var` → `/private/var`, so `resolved_path()` skipped the canonical
  prefix for that spelling and the guard allowed the write. `resolved_path()`
  now resolves `.` and `..` before the file system is asked, and
  `rejects_a_traversal_spelling_that_crosses_a_symbolic_link` builds the
  symlinked root itself so the case is covered on every Unix host.
- A `source_copy` assertion compared two spellings of one path as strings; it
  now compares them as paths.

## Fuzzing

`tests/fuzz.test.ts` uses a deterministic, seeded PRNG with no external
dependency. It covers:

- arbitrary JSON passed to `parseProject`;
- randomly mutated valid projects, including document, asset, layer, page and
  metadata fields;
- arbitrary and mutated package manifests;
- unsafe archive file names, duplicate entries and reserved names;
- extracted-project document links;
- generated archive names and document paths for random names.

A failure is reproducible from the seed constants in the file (`0x5eed1` and
following). Add a seed or a focused regression case when a new parser branch is
introduced. The Rust package tests cover archive-level traversal, symlinks,
encrypted entries, duplicate names, entry-count limits, oversized entries,
checksum mismatch and cancellation.

### Adversarial path, archive and project corpus

`tests/robustness/adversarialInputs.test.ts` is the file-safety corpus. It runs
in the normal suite and in `npm run test:robustness`, takes about one second and
uses the seeded generators in `tests/helpers/fuzz.ts`; no external dependency and
no new runner. A failure names the seed and case, so it reproduces from the
constants alone.

| Seeded from | Covers |
| --- | --- |
| fixed corpus | Every spelling of a protected source: stored form, both separator directions, trailing separator, upper/lower case, the `\\?\` verbatim prefix and the verbatim UNC prefix. Each must be refused, and a sibling file must stay writable. |
| `0x17101` | Every destination inside a `<project>.drawings` folder, including generated leaves and all their spellings. |
| `0x17102` | Generated reference/managed document mixes: every document `path`, every managed copy and every `originalPath` is refused, the protected list has no duplicates or blank entries, and the copy command's own drawings folder is writable. |
| `0x17201` | Package manifest entries generated from traversal, absolute, UNC, drive, backslash, control-character and oversized fragments. Accepted entries must be exactly one safe leaf inside their `documents/`, `exports/` or `source-scans/` prefix. |
| `0x17202` | `documentArchivePaths()` for adversarial drawing names: one `documents/<leaf>` per archive entry, no separators, no traversal segment, no control character. |
| `0x17301` | `portableProjectJson()`: no absolute path, no `originalPath` and no sender-relative path travels inside a package, and the packaged project re-validates. |
| `0x17302` | `validatePackagedProjectJson()`: an accepted `relativePath` is a single `documents/<leaf>` link. |
| `0x17401` | Save → load round trips of generated documents with adversarial `path`, `relativePath`, `originalPath`, `sha256` and storage mode: unique IDs, no dangling page references, no `validateProject()` error, and every parsed source path stayed protected. |

The corpus asserts the invariants, not that parsing succeeds:

- **No write escapes the roots the app owns.** Archive paths are one leaf under
  `documents/`, the extracted project may only link to `documents/<leaf>`, and
  the copy destination stays inside `<project>.drawings`.
- **A source PDF/TIF is never modified.** Every spelling of a document path, a
  managed copy and its `originalPath` is refused by the write guard; drive
  relative targets are rejected instead of guessed.
- **A managed copy is only written inside its drawings folder.** Every other
  protected source is refused for the copy command and the folder itself stays
  the only writable root.
- **Rejected input is a structured error.** A rejected manifest or project is a
  plain `Error` with a catalog message, never a `TypeError`, a stack-shaped
  internal message or an empty description; `normalizePackageFailure()` and
  `describeCommandError()` handle every structured and unstructured value
  without throwing.
- **Oversized and truncated input fails closed.** Truncated project JSON is
  reported as an invalid file, and the frontend limits in `src/io/limits.ts` are
  compared with the Rust `path_guard.rs` and `package.rs` constants so the two
  boundaries cannot drift.

The Rust-only boundary is covered by `cargo test`: symlink rejection during
inspection and extraction, a symlinked drawings folder that resolves outside the
project, traversal entry names, the per-entry and total size caps, and stale
temporary cleanup. The corpus also asserts that those guard calls are still
wired (`ensure_inside_root` for the drawings folder, `validate_entry_name` before
both inspection and writing, `is_symlink()` in both loops, and the shared size
constants), so deleting one fails a normal-suite test.

Deliberately not covered: the frontend guard is textual (F-047), so a `..`
spelling is resolved only by the canonicalising Rust guard; the browser fallback
cannot compare file identities; and Windows 8.3 short-name aliases and alternate
data streams are not exercised (F-036 covered the junction and verbatim-prefix
cases in 0.27.0 phase 4, #199).

## Dialog windows

`tests/dialogHost.test.ts` pins the window model from
[ADR 0017](adr/0017-movable-non-modal-dialogs.md): the pure clamp and stacking
rules, a named `role="dialog"` with `aria-modal="false"` and no dimming layer,
initial focus inside, `Tab` that is not intercepted, focus returning to the
opener, `Escape` closing only the topmost of two dialogs, focus-to-front
stacking, two independently movable windows, the viewport clamp, no drag from the
body or the close control, the reusable header-action surface, and target
revalidation (gone, changed and unchanged). `tests/transientOverlay.test.ts`
puts two registered transient surfaces over a dialog and proves Escape closes the
topmost transient first, including a surface with no known class name, then the
first one, and only then the dialog. `tests/dialogFocus.test.ts` keeps the
safe-initial-focus contract. `tests/takeoffWorkspaceDefinitioner.test.ts` proves a nested
field editor stacks over the workspace and refreshes it on return.
`tests/takeoffWorkspaceShellPolish.test.ts` and `tests/takeoffWorkspaceSpacesActions.test.ts`
cover the workspace view-only note, disabled editors, active navigation/search and absence
of a refusal toast. The accessibility,
touch-target and UI-scale gates then run against the real non-modal dialogs, and
`npm run test:docs-capture` opens every captured dialog through its documented
locator. `tests/pageExcerptDialog.test.ts` covers the **Skapa från markering** V5 crop dialog: source-page selector, A4/A3/A2 and orientation defaults, aspect-locked frame resize by keyboard and pointer, zoom/fit, source clamp and derived/not-to-scale status; `tests/pageExcerptFlows.test.ts` covers the add-page and new-project excerpt flows, source-page selection and TIF conversion.
`tests/dialogV5Shell.test.ts` covers the additive V5 `.dlg` shell,
action hierarchy, destructive focus guard and tab/side/Help navigation with
keyboard ARIA state; `tests/dialogDesignLanguage.test.ts` pins the V5 token
contract, radius/size tokens, token-only primitive CSS, docs reconciliation and
the L1 parity baseline inventory. The L4 parity suites —
`tests/dialogL4Parity.test.ts`, `tests/dialogL4RawSvgParity.test.ts`,
`tests/dialogL4ConflictParity.test.ts`, `tests/dialogL4RecoveryParity.test.ts`,
`tests/dialogL4ReadingParity.test.ts`, `tests/dialogL4DoctorParity.test.ts`,
`tests/dialogL4MarkupsParity.test.ts` and `tests/dialogL4SessionParity.test.ts`
— cover the shared prompts and small
forms, conflict/compare paths, recovery center, backups, restore links,
conflicted copies, raw-SVG consent and rejection, Help topics/search/About and
lightbox, report-a-problem refresh/copy/link, the Project doctor tabs with
read-only and non-mutating guards, Markups discard-view confirmation and session
unsaved-changes subtitle wiring. `node scripts/verify-dialog-l2.mjs`,
`node scripts/verify-dialog-l3.mjs` and `node scripts/verify-dialog-l4.mjs`
exercise the migrated shells in Steel dark and Light Green at 100 %, 150 % and
200 % viewports and print the observable geometry/theme evidence. The L4
verify pass covers 16 surfaces (including the 5.4 recovery prompt and 5.9
raw-SVG fallback confirmation in the browser fallback) and asserts V5
subtitles, widths, focus, tab state and accent-tinted primary buttons.

## Accessibility, touch-target, UI-scale and performance gates

These four gates turn the 1.0 quality items that used to be manual review into
CI steps. They run in the full lane of the split frontend browser jobs in
`.github/workflows/ci.yml`, after Chromium is installed, when a frontend file
changed on a non-draft pull request or on a push to `main`. `test:a11y` runs in
its own isolated Chromium-only accessibility shard; the touch-target, UI-scale,
visual and remaining Playwright suites run across two grouped Chromium-only
shards, and the performance budget runs in its own small job. Each gate is a
separate named step so a failure is visible without reading the full log. Their
baseline results are recorded in the release pull request and the release notes;
they are part of the release checklist in [`releasing.md`](releasing.md).

### Automated accessibility check

`npm run test:a11y` opens the demo project in the browser fallback, injects
`axe-core` through `@axe-core/playwright` and analyses thirty-nine surfaces:

| Surface | What is opened |
| --- | --- |
| Main shell | The shell with the demo project, without a dialog |
| Tool Chest panel | Seeded project set with a content-addressed image tool tile and thumbnail |
| Manage Tool Chest workspace dialog | The panel gear, with both homes, toolbar and inspector in the shared workspace shell |
| Manage Tool Chest workspace empty set | The empty project set with its drop zone, real file and action buttons and empty subgroup chip |
| Manage Tool Chest workspace Storage tab | The Storage tab with its overview cards, per-set resource table and cleanup summary |
| Manage Tool Chest workspace Help tab | The Help tab with its hero, structure diagram, help cards and shortcuts panel |
| Raw SVG fallback results dialog | **Add SVG tool…** with a sanitizer-rejected file through the real browser picker; the raw action is disabled with its visible desktop-only explanation |
| Measurement flyout | The Area tool, then the **New measurement options** summary |
| Project settings dialog | `Ctrl/Cmd+,` |
| Preferences dialog | **Settings → Preferences…** |
| Welcome screen | The startup screen before a project opens, with seeded recent rows |
| Danger confirmation dialog | **Clear recent files** in Preferences, whose confirm action is a `.btn-danger` button |
| Order dialog | `Ctrl/Cmd+Alt+Q` opens the workspace **Order** view (legacy surface label retained) |
| Drawing export dialog | **File → Export → Drawing PDF…** |
| Spaces register dialog | **View → Spaces…** opens the workspace **Spaces** view (legacy surface label retained) |
| Space link/unlink panel | **+** on an **Utrymmen** room row opens the movable drawing-side flow panel with candidate and selected rows, h2/h3/h4 headings, a pointer-aware hint, a persistent live region and the confirm/cancel footer |
| Help dialog | `F1` |
| Help About tab | The **About** tab in the Help dialog |
| Recovery center dialog | **Settings → Preferences… → Recovery** |
| Report a problem dialog | **Help → Report a problem…** |
| Project doctor Project tab | **Help → Project doctor…** |
| Project doctor Sources tab | The **Sources** tab in the Project doctor dialog |
| Project doctor Loading tab | The **Loading** tab in the Project doctor dialog |
| Project doctor Repairs tab | The **Repairs** tab in the Project doctor dialog |
| Custom fields dialog | Workspace **Definitions → Fields → Manage fields…** (also **View → Takeoff settings… → Fields → Manage fields…**) |
| Selection tool save dialog | Right-click a two-item drawing selection and choose **Save as selection tool…** |
| Custom fields inspector section | Select a measurement; the **Fields** section in Properties |
| Takeoff dock tab | `Ctrl/Cmd+Alt+S` toggles the compact read-only dock preview with seeded card sources and takeoff tables |
| Place takeoff table dialog | **Place on drawing…** with a saved takeoff table selected |
| Placed table inspector section | Select the seeded placed table; its section in Properties |
| Takeoff table builder dialog | **+ New schedule…** in the workspace **Schedules** rail |
| Takeoff table CSV import dialog | **Import CSV…** from **More actions** with a saved one-row-per-item takeoff table selected |
| Takeoff settings Objects tab | Workspace **Definitions → Objects** (legacy surface label retained) |
| Takeoff settings Fields tab | Workspace **Definitions → Fields** (legacy surface label retained) |
| Takeoff settings Tables tab | Workspace **Schedules** view with saved schedules (legacy surface label retained) |
| Takeoff settings Cards tab | Workspace **Definitions → Key figures** (legacy surface label retained) |
| New takeoff job wizard step 1 | **New takeoff job…** in the workspace **Schedules** header |
| New takeoff job wizard step 2 | The wizard after choosing the Doors & floor factory template |
| Takeoff workspace dialog | **View → Takeoff workspace** (`Ctrl+Alt+W`), Schedules view (full-window mode; legacy surface label retained) |

A **serious** or **critical** axe violation fails the run. Moderate, minor and
best-practice findings are printed with their target and are not hidden: there is
no allowlist, so a new serious rule fails immediately. The script also asserts
that each dialog receives focus when it opens, that every palette/surface pair
ran, and that the run raises no page errors. For the Space link/unlink panel it
checks the heading hierarchy (h2 title, h3 sections, h4 unavailable group), the
desktop `Ctrl/Cmd` hint, one remove action per selected row with a matching
accessible name and tooltip, and focus returning to the matching measurement
toggle after the selected row is removed.

Each of the 7 palettes — **Steel**, **Medium Gray**, **Light Green**, **Light Gray**,
**Dark Gray**, **Navy** and **Slate** — runs the same thirty-nine surfaces, so
the gate records 273 palette/surface checks (282 with the nine Swedish re-runs).
The measurement flyout, the four workspace surfaces behind the Objects, Fields,
Schedules and Key figures entries, the Order, Spaces and space link/unlink
surfaces, and the report-a-problem dialog run a second time in Swedish, so a localized label that clips or breaks an accessible name
fails too. The palette is
chosen through **Settings → Preferences…**, which is itself one of the checked
surfaces. A contrast regression in any palette fails the run, and
`check:themes` pins the same text-on-surface pairs at the token level.

The freehand canvas has no DOM model for axe to inspect. It is covered by the
manual checklist below, not by this gate; full screen-reader support for freehand
drawing is an explicit non-goal for 1.0.

`tests/accessibilityGate.test.ts` proves the impact split, the no-allowlist rule,
the documented surface list and the theme × surface matrix.

### Touch-target check

`npm run test:touch-targets` creates a Playwright Chromium context with
`hasTouch: true`. That is the stable way to make the browser report
`(pointer: coarse)`; the script asserts that the media query matches and measures
the layout the real CSS produces instead of overriding `matchMedia`.

Every visible control on the shell, the Tool Chest panel and its armed image
override controls, the Manage Tool Chest workspace dialog (Library and Storage
tabs), the raw SVG fallback results dialog (including its disabled
raw action and desktop-only note), the selection tool save dialog, the
measurement flyout, the expanded Layers panel, the Markups panel, the Project
settings, Preferences, Help, recovery center, report-a-problem and Project
doctor dialogs, the Takeoff dock, the Order, Spaces and Definitions workspace
views, the schedule placement, builder and CSV import dialogs, and the Custom
fields dialog and inspector section must measure at least
**24 × 24 CSS px**, the WCAG 2.2 AA Success Criterion 2.5.8 minimum:

- a checkbox or radio is measured through its wrapping label, because the label
  is the clickable target;
- the layer colour swatch is measured as the button it exposes, not the
  `aria-hidden` colour input behind it;
- the shared coarse-pointer rules live in `src/styles/responsive.css`, with
  feature-specific controls (such as the raw fallback action) raised in their
  own stylesheet under the same media query. The mouse layout is deliberately
  denser and is unchanged, so the visual baselines do not move.

The Space link/unlink panel is measured in both its wide and 600 px narrow
coarse layouts. Its close X, candidates, selected-row remove and Cancel/Confirm
controls must measure at least **44 × 44 CSS px** (the run prints the measured
flow-panel control count and minimum size alongside the overall pass). The
current gate measures **1,253 controls across 40 surfaces**, including 10
flow-panel controls (5 wide and 5 narrow) at a 44 × 44 minimum, and asserts that
the panel does not overflow horizontally in the narrow layout.

A failure prints the surface, control, measured size and the minimum. Raise the
control in the `(pointer: coarse)` block; do not lower
`TOUCH_TARGET_MIN_PX` in `scripts/accessibility-rules.mjs`.

### UI-scale check

`npm run test:ui-scale` emulates OS scaling as the CSS viewport a 1920 × 1080
window leaves at each scale:

| OS scale | CSS viewport | What is asserted |
| --- | --- | --- |
| 100 % | 1920 × 1080 | No shell overflow, menus and dialogs inside the window, canvas at least 240 px |
| 150 % | 1280 × 720 | The same |
| 200 % | 960 × 540 | The same, including the File menu and its Export submenu |

At each scale the check asserts that the document does not scroll horizontally,
the top bar, context bar, Pages/Layers panel, Properties panel and status bar do
not clip their content, the canvas keeps at least 240 CSS px, every menu item
stays inside the window, and the raw SVG fallback results dialog, the selection
tool save dialog, the measurement flyout, Project settings, Custom fields,
Help, recovery center, report-a-problem, Project doctor, Takeoff table builder,
Place takeoff table and Takeoff table CSV import dialogs open entirely inside
the viewport. It also opens the full-window Takeoff workspace (Schedules, Order,
Spaces and Definitions views) at every scale, checks that the workspace stays
inside the viewport without horizontal overflow and that the old takeoff
dialog/hub shells never open, exercises the Objects search and clear-filter
state, and checks the placed-table inspector section for horizontal overflow. A menu that is taller than the window scrolls inside its
panel (`max-height: calc(100vh - 16px)`), which keeps its last item reachable at
200 %.

Fractional device scaling, mixed-DPI monitors and real OS text scaling are not
observable in the browser fallback; they stay in the manual review list below.

### Performance budget check

`npm run check:performance` runs the large-project harness against the budgets in
[`limitations.md`](limitations.md):

```bash
GRIDSCALR_PERF_PROFILE=reference npm run check:performance   # 150 pages, 15 000 items
npm run check:performance                                    # CI profile: 40 pages, 4 000 items
```

Both profiles use the same absolute budgets: p95 edit latency under 100 ms,
project open under 10 s, autosave under 2 s, page switch under 100 ms and UI
freeze (Markups open) under 2 s. The CI profile is a quarter of the reference
project so the step stays under a minute; it still exercises the same store,
history, serialization and virtualised panel paths. Autosave is measured end to
end against the stored recovery record, so the 900 ms debounce and the IndexedDB
write are both included. A missing measurement fails: an unmeasured budget is not
a passed budget.

The 2 GB desktop working set is not measurable from the browser fallback. It
stays a manual check on the packaged app and is recorded in the release pull
request. `tests/performanceBudget.test.ts` pins the numbers in this section to the
table in `limitations.md`.

### Release artifact verification

The `Release build` workflow verifies the artifacts it produces, because the
release binary cannot run the debug-only smoke harness (F-037, F-074):

- `scripts/verify-macos-bundle.mjs` runs on the macOS runner after staging. It
  mounts the DMG with `hdiutil attach`, inspects `GridScalr.app` and
  `Contents/MacOS/gridscalr`, requires `lipo -info` to report `x86_64` and
  `arm64`, matches `CFBundleShortVersionString` to `package.json`, checks
  `SHA256SUMS-macos.txt` against both staged files, repeats the bundle checks on
  the extracted `.app.zip`, and detaches the image even when a check fails.
- `scripts/verify-release-checksums.mjs` runs in the `checksums` job. It
  recomputes every downloaded artifact's SHA-256 and requires the merged
  `SHA256SUMS.txt` to list each file once with the matching hash. Windows is
  mandatory: the portable `.exe`, the NSIS installer and the MSI must be
  present. The macOS names are required whenever macOS produced artifacts. A
  missing best-effort platform is named as a warning and in the job summary
  instead of failing the release, and the release notes must name it too.
- The `checksums` job also generates an SPDX SBOM, creates build-provenance and
  SBOM attestations for every artifact plus `SHA256SUMS.txt` with pinned
  `anchore/sbom-action` and `actions/attest`, and verifies both with
  `gh attestation verify` (including `--predicate-type
  https://spdx.dev/Document`) before uploading `gridscalr-checksums` and
  `gridscalr-sbom`. Its `id-token`/`attestations`/`artifact-metadata` write
  permissions are job-local; all checkouts use `persist-credentials: false` and
  every workflow job has `timeout-minutes`. CodeQL
  (`javascript-typescript` + `rust`, `build-mode: none`), dependency review and
  the optional Scorecard workflow are pinned, least-privilege workflows tested
  by `tests/workflowHardening.test.ts`; immutable-release publication and
  secret-scanning settings are human-only and listed in
  [`releasing.md`](releasing.md) and [`agent-security.md`](agent-security.md).

Both CLIs are thin wrappers over `scripts/release-artifact-rules.mjs`, so the
decisions are testable without macOS: `tests/releaseArtifactCheck.test.ts`
proves that a thin binary, a missing bundle, a wrong bundle identity, a stale
version, a missing macOS artifact, a wrong hash and an unlisted file are all
rejected, and that the release workflow keeps the two checks, makes macOS and
Linux best-effort, and never runs `--smoke-test` against a release binary. The
tool calls themselves only run in the release workflow. A physical macOS install
stays unverified; see [`limitations.md`](limitations.md).

### Manual WebView2 Runtime check (Windows)

The pre-start WebView2 check needs a Windows machine without the runtime, or a
debug build with `GRIDSCALR_WEBVIEW2_MIN` set, to prove the dialog and the exit
code. CI normally uploads no binary, so the Windows `desktop` job publishes an
opt-in debug build for this check only.

1. Make sure the `desktop-build` label is on the pull request **before** the run
   that should produce the artifact. The label is the gate, and it is read from
   the webhook payload captured when a run is created: the workflow does not
   trigger on `labeled`, and a re-run reuses the original payload. On a pull
   request that already requires the desktop builds (a Rust/workflow/toolchain
   or schema change), the same label also opts the best-effort macOS desktop
   job into that run. Add the label and then start a new run in one of these
   ways:

   - push any commit to the branch, which is a `synchronize` event; or
   - close and reopen the pull request, which is a `reopened` event and changes
     no commit.

2. Wait for `Desktop shell (windows-latest)` in that new run and download the
   `gridscalr-windows-debug` artifact from the run summary. It is kept for
   7 days and contains only `gridscalr.exe`: the WebView2 check runs before any
   resource is loaded, so the bundled demo files are not needed.
3. Run the extracted exe with the override, in either shell:

   ```powershell
   $env:GRIDSCALR_WEBVIEW2_MIN="9999.0.0.0"; .\gridscalr.exe
   ```

   ```bat
   set GRIDSCALR_WEBVIEW2_MIN=9999.0.0.0 && gridscalr.exe
   ```

4. Expected: one dialog titled
   `GridScalr — WebView2 Runtime required / WebView2 Runtime krävs`, then exit
   code 1. The dialog names `9999.0.0.0`, the effective minimum, and a debug
   build also prints one stderr line naming the override.

The artifact is a debug build for manual verification only. It is never a
release build, is not signed, and must not be used as one. The override and the
check's release behaviour are described in
[`releasing.md`](releasing.md#simulate-a-missing-webview2-runtime).

### Manual send-by-email checklist

Run this on each packaged platform with a project that has at least one PDF
page. It is the only check that proves a real mail client received the draft;
the automated suites cover the shared PDF builder, the menu state and the Rust
argument builders and path guard.

1. **Windows / Simple MAPI:** with Outlook (or another MAPI client) as the
   default mail app, choose **File → Send & share → Send by e-mail…**, accept
   the drawing-export dialog and confirm that a compose window opens with
   `<project>-markups.pdf` attached, the subject and body filled in, and no
   recipient. Confirm the file appears under
   `%LOCALAPPDATA%\\<app identifier>\\cache\\mail-outbox\\`.
2. **Windows / Outlook fallback:** temporarily point the default mail app away
   from MAPI (or test on a machine without a MAPI client) and confirm the
   command falls back to `outlook.exe /a` or reports **No mail client opened**
   with a working **Show file** action.
3. **macOS / Mail:** choose the command, allow the Automation prompt for
   Mail.app when it appears, and confirm a visible, unsent draft with the PDF
   attached. Deny the prompt once and confirm the failure dialog still shows the
   written file and **Show file**.
4. **Linux / xdg-email:** with a default mail handler configured, confirm
   `xdg-email --attach` opens a draft with the attachment. Then test the
   Thunderbird fallback with `xdg-email` unavailable and confirm
   `thunderbird -compose attachment=…` opens a draft.
5. **No client:** remove or rename the mail client, run the command, and confirm
   the **No mail client opened** dialog names the `mail-outbox` path and
   **Show file** reveals it. The PDF must still exist and open.
6. **Size guard:** export a drawing above 20 MB and confirm the warning offers
   **Continue**, **Export to disk instead** and **Cancel**; each choice must do
   exactly that. A drawing below 20 MB must not show the warning.
7. **Retention and safety:** run ten exports, then an eleventh, and confirm the
   outbox contains only the ten most recent PDFs after the prune. Confirm the
   project file and every source drawing are unchanged, and that
   **Send by e-mail…** is disabled with a reason in the browser fallback.

### Manual accessibility checklist (canvas and keyboard)

Run this by hand on the desktop build for a release candidate, ideally once with
a screen reader enabled, and record the result in the release pull request.
Check each row in both English and Swedish, and at 100 % and 200 % UI scale.

| Area | Check |
| --- | --- |
| Keyboard reaches the chrome | `Alt` or `F10` opens the menu bar, arrow keys move between menus and items, `Escape` closes without losing focus. Every top-bar button, tool-rail button, dock tab and status-bar control is reachable with `Tab` in a sensible order. |
| Focus is always visible | The focus ring is visible on the menu bar, tool rail, dock tabs, page cards, layer rows, Markups rows, inspector fields, status chips and dialog buttons in every theme. Zooming the canvas does not hide the ring. |
| Dialog focus contract | A dialog moves focus inside on open. `Tab` and `Shift+Tab` may leave and re-enter it (the window is non-modal), `Escape` closes the focused or topmost dialog and focus returns to the control that opened it. The window moves by its header, stays inside the viewport and never blocks the drawing outside its own rectangle. The safe action is focused by default where one exists (for example **Save** in the unsaved-changes prompt). A destructive confirmation refuses with an explanation when its object changed or disappeared behind the dialog. See [ADR 0017](adr/0017-movable-non-modal-dialogs.md). |
| Shortcuts do not trap typing | Shortcuts fire on the canvas and in the Markups and Layers lists, but typing in a text field, the inline editor, a rename field or a number input never triggers a tool or command. `Delete` and `Ctrl/Cmd+Z` act on the focused list. |
| Tab strip | `Ctrl`+`Tab` and `Ctrl`+`Shift`+`Tab` switch the open-page tabs in the packaged app, wrap around, keep the canvas view and focus sane, and do not fire inside a dialog. The browser fallback alone does not prove delivery in the Tauri shell. |
| Canvas landmarks | The canvas exposes a name and role, the reference pane and the split divider are announced, and the split divider is keyboard-adjustable. A screen reader can find the canvas and its page context even though it cannot describe freehand geometry. |
| Draft and selection feedback | The draft preview, snap indicator, selection outline, resize/rotate handles and marquee are visible against both light and dark drawings and are not conveyed by colour alone. Selection and hover states survive at 200 % zoom. |
| Hidden and locked items | Hidden items and layers cannot be selected with the keyboard, the hit test or the marquee, and locked items stay visible but refuse move, edit and delete. Hidden and locked layer rows announce their state. |
| Text and labels | Measurement labels, callout text, stamp text and layer names stay legible at the smallest allowed zoom and at 200 % UI scale; user-chosen item colours are allowed to fall below 4.5:1 because they are drawing content, but the label plate keeps its own contrast. |
| Touch and pen | Long-press opens the item menu, two-finger pan and pinch zoom work on both canvases, a pen hit suppresses a following palm touch, and every control meets the 24 × 24 target from the automated check. |
| Canvas non-goals | Freehand geometry, measurement values and drawing content are not announced node by node. The status bar position and the Markups table are the accessible readouts; do not file the lack of a geometry screen reader as a bug. |


## Visual regression

`npm run test:visual` captures seven stable screens from the demo project:

- the main shell with a selected markup (`hero.png`);
- the Properties panel for the selected measurement (`measurement-inspector.png`), pinning the label-size spacing;
- the Markups and Layers panels (`markups.png`);
- the workspace Order view (`quantities.png`);
- the workspace Definitions → Objects view with a custom counted object (`count-types.png`);
- the Tool Chest panel with seeded image, SVG and selection tool tiles and thumbnails (`toolchest.png`);
- the selection tool save dialog opened from a real two-item drawing selection (`selection-tool.png`).

The baselines live in `tests/visual/`. The script loads the bundled Liberation
Sans regular, bold and italic faces as the UI `Inter` family, so font
rasterisation is stable between CI and a developer machine. It waits for fonts
and finite animations before capture, then compares via a canvas in Chromium.
Default tolerance is 300 differing pixels and a maximum channel delta of 12,
which absorbs sub-pixel antialiasing but fails on layout, colour and label
changes. Override only for diagnosis:

```bash
GRIDSCALR_VISUAL_MAX_PIXELS=500 GRIDSCALR_VISUAL_MAX_DELTA=16 npm run test:visual
```

On failure, `visual-regression-failures/` receives the actual and diff PNGs and
CI publishes them as an artifact. Do not raise the tolerance to make a real
change pass.

### Updating baselines

An intentional UI change updates the visual baselines explicitly:

```bash
npm run test:visual -- --update
```

Review every changed baseline before committing it. A change that differs from the
previous commit should be explained in the pull request. Documentation
screenshots are separate and are refreshed with `npm run docs:capture`; the final
release pass uses `GRIDSCALR_DOCS_STRICT=1 npm run check:docs`.

## What still needs manual visual review

The browser fallback cannot cover everything. Check these by hand on the desktop
build, ideally on Windows, macOS and Linux:

- native file dialogs, recent-file menus, drag-and-drop and file association;
- password prompts, Tauri window chrome and single-instance behaviour;
- OS display scaling at 125–200 %, mixed-DPI monitors and system font
  differences;
- mouse row reordering in the Pages list, the Layers tree and the takeoff table builder on Windows, macOS and Linux, plus dropping a PDF, TIF or `.gridscalr` on the window and on the Pages panel. While a row is held, confirm the insertion line follows the pointer to the landing slot, stays visible when the panel is scrolled and is high-contrast in every theme, and that every row the drop will move is dimmed and ringed;
- pen and touch hardware, palm rejection and long-press menus;
- canvas rendering near the minimum and maximum zoom, very large pages and
  progressive PDF page loading;
- PDF, PNG, CSV and XLSX outputs opened in their target applications;
- project packages extracted manually with the system archive tool;
- English and Swedish UI at narrow and wide window sizes.

If a change affects one of these paths, record the device, OS, scale and result in
the pull request.
