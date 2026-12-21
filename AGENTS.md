# AGENTS.md

Persistent rules for GridScalr agents/maintainers. Read this first.

## Project

- GridScalr is a local-first Tauri 2 desktop app for measuring PDF/TIF drawings
  into quantities. Frontend: TypeScript, Canvas, PDF.js, Vite, no UI framework;
  shell: Rust/Tauri 2. Repo: `https://github.com/MajorJohnDoe/gridscalr`. Version
  `1.1.0` prepared; latest `v1.0.0`.
<!-- schema-freeze: 34 -->
- Schema `34`: additive Tool Chest subgroups/optional membership, on schema 33
  `rawSvg` and frozen schema 28 (`docs/project-file.md`). **Windows is supported**
  (Store + direct); macOS/Linux best-effort, checksummed, unverified. English/
  Swedish UI, `.gridscalr.zip`, tested performance, production save/recovery
  (`docs/roadmap.md`, `docs/adr/`).
- `App.ts`/`CanvasView.ts` are integration points, not implementation sites; new
  features live under `src/features/<feature>/` (`docs/adr/0001-feature-modules.md`).
- **A worktree is isolation, not a security boundary** (`docs/agent-security.md`).

## Read before changing code

Open what matches your work; root + path-scoped `AGENTS.md` win:

- `README.md`, `docs/roadmap.md` — overview/status/workstreams/release gate;
  `docs/plan/foundation-findings.md` — live one-row open register (live owner
  issue each, one screen).
- `docs/plan/conductor-prompt.md` — workflow, review-before-push, P3, stacked PRs,
  handover, stop rules; `docs/agent-security.md` — roles, allowlist/hook, Git
  hardening, sandbox, GitHub checklist.
- `docs/architecture.md`, `docs/adr/` — source map, placement, boundaries, ADRs;
  `docs/project-file.md` — format/schema/migration/corpus; `docs/testing.md` —
  commands, gates, CI lanes, baselines, checks.
- `docs/limitations.md` — gaps never to regress; never claim planned behavior
  shipped. `docs/security-policy.md` + `security/policy.json` — CSP/capability/
  worker policy, change together; `docs/releasing.md` — releases/pins/supply chain.
- `docs/user-guide.md`, `docs/workflows.md`, `docs/shortcuts.md`,
  `docs/screenshots/manifest.json` — guides/shortcuts/screenshots; recapture with
  `npm run docs:capture` for visible screen/theme changes.
- `docs/evals/README.md`, `docs/plan/agent-workflow-handover.md` — cadence/state;
  path rules: `src-tauri/AGENTS.md`, `src/features/AGENTS.md`, `tests/AGENTS.md`,
  `scripts/AGENTS.md`; `docs/plan/archive/` holds old Swedish plans.

If plan and code disagree, stop and report it.

## Command contract (local-first)

Prepare a worktree once with `npm run setup:worktree` (real install; never symlink
`node_modules` from the primary checkout — it breaks the PDF.js worker in Vitest):

```bash
npm run check:local     # parallel fast lane: guards incl. check:agents, docs, site, format, lint, i18n, themes, unit/robustness, build (one tsc)
npm run check:affected  # focused suites by changed files vs base ref + working tree; conservative fallback never skips
npm run check:full      # broad/release/offline CI-equivalent: one coverage run, dependency audit, browser/a11y, performance, Rust
node scripts/reliability-checklist.mjs --base origin/main  # advisory rows for any diff
```

- `check:local`/`check:full` use `scripts/gate-steps.mjs`; `check:local` and CI
  fast lanes run `check:agents`; `npm run lint` covers `scripts/`; `npm run build`
  is the one `tsc --noEmit` per lane; `npm test -- --run` runs Vitest;
  `test:robustness` runs seeded page/save/migration/source suites. Focused areas,
  guards and checklists: `docs/testing.md`.
- CI `.github/workflows/ci.yml` splits guards, isolated `test:a11y`, Chromium
  shards and performance; required `Frontend tests and build` and `Rust format and
  check` always report; macOS is best-effort on main/`desktop-build`/schema only;
  verdict/evidence/reliability jobs use base-commit rules (verdict/evidence
  observe; reliability advisory); `docs-capture.yml` runs weekly/on demand/label.
- UI/flow changes run the `verify` skill (`.opencode/skills/verify/SKILL.md`) on the
  real browser fallback or Tauri smoke path and record
  `- command: <cmd> | exit: <code> | artifact: <path|sha256:...|none>` in PR body
  or head commit. After three failed fixes, stop and escalate with failing step +
  first error line.
- Before commit: shortcut docs/README tables, README nav/architecture, `Help →
  About` from `package.json`; save/pages/source changes confirm conditional write,
  stable IDs, invariant tests, previous-schema fixture, source immutability and
  register row. GUI changes update `docs/user-guide.md` + screenshots or record
  `Docs impact: deferred — <what>`.

## Non-negotiable product rules

- Local-first: never overwrite source PDF/TIF; reference by path + SHA-256 or
  managed-copy mode (schema 25); never base64-embed ordinary PDFs.
- Hidden items never render, hit-test or export (hidden layers too); layer
  visibility/locking beats per-item flags. Locked items stay visible/exportable but
  cannot be moved, edited or deleted.
- Layer hierarchy (`parentId`, schema 26): visibility = own AND ancestors; lock =
  own OR ancestors. Hidden groups never render/hit-test/export; locked groups stay
  visible/exportable, not editable.
- Layer delete removes its subtree after explicit confirmation naming child/item
  counts; page delete keeps a group while a descendant is referenced and never
  leaves a child pointing at a removed parent.
- Hierarchy references are reported, never dropped or reparented; missing parent,
  cycle, cross-kind link are validator/doctor issues.
- Measurement and drawing layers stay separate (`measure` or `draw`).
- One bulk action = one undo step; page reorder/insert keep every `PageId`/state,
  bulk duplicate is one. Page delete, single duplicate, document import, source
  replacement stay explicit/non-undoable/checkpointed.
- Files stay backward compatible; schema changes need current and previous-version
  migration tests.
- Pages have stable IDs from schema 24; `Project.pages` is ordered, page numbers
  are display data, new persistent references use `PageId`; imports append by
  default, while insert/reorder/duplicate/delete/source replacement are explicit
  tested cascades.
- Page delete is explicit/not undoable: remove items, page state, layer membership
  by page ID, keep references valid, resync renderer; zero pages valid; sources
  never modified.
- Derived quantities/summaries come from item data, never a second source of
  truth; exports follow canvas visibility/lock rules.
- Invalid/missing colours never render or export black; use layer/item default.
- No cloud sync, accounts, telemetry or network dependencies without a decision.

## Data integrity and concurrent editing

Protect the project file as source of truth; phases in `docs/plan/robustness.md`,
ADRs 0010–0012. Do not deepen gaps: no unconditional writes, persistent
page-number refs or source modes.

- Every save is a conditional write against loaded file version; never overwrite
  a changed disk file without confirmation. Conflicts keep both versions; default
  **Save as conflicted copy**, never silent overwrite.
- Persistent entities have stable unique IDs; never use indexes or display page
  numbers as references. Page identity is independent of order; zero pages valid.
- Autosave is scoped to one project identity/base version; never restore over
  disk changes.
- Validate invariants before save and after load; never silently drop data.
  Structural operations write a recovery checkpoint.
- A sidecar lock is advisory: it may warn, never the safety mechanism.
- Source storage is explicit (reference, managed copy, package); never embed
  ordinary PDFs.
- Tests cover concurrent save/crash, previous-schema migration and page delete/
  import/reorder/replace invariants.

## Modules, code and documentation

- Foundation features live in `src/features/<area>/` with `index.ts` surface;
  import only that surface. Separate pure model, controller, UI, IO; no
  `utils.ts`/`helpers.ts` grab bags (`docs/adr/0013-module-first-foundation.md`,
  `src/features/AGENTS.md`).
- New files target 300 lines, never exceed 400; `src/features/**` hard budget 400,
  no new exception (`check:file-budgets` covers frontend + `src-tauri/src`).
  `check:modules` enforces surfaces/deep imports and the Rust command cap
  (`rust-commands.json`); new Rust commands need own module, every `.rs` file
  declared; foundation phases record module maps in the issue.
- `model` never imports `ui`, `app`, `canvas`, Tauri or a feature; `ui` has no
  business rules; `io` has no UI/model decisions; shared defaults/pure catalogues
  live in `src/model`; ESLint + `tests/modelBoundary.test.ts` enforce.
- `App.ts`/`CanvasView.ts`/`itemRenderer.ts` are wiring/dispatch only. Project
  fields update `src/model/types.ts`, `src/io/projectFile/`, migration tests and
  `README.md`; layer/item operations keep lock/visibility in `src/model/commands.ts`
  and align App/canvas/list/inspector/export.
- Docs: update same commit when wrong (shortcuts tables +
  `scripts/shortcut-catalogue.mjs`, README, `Help → About` from code); defer guide/
  workflow prose and screenshot recapture; PR records `Docs impact: deferred —
  <what>` or `none`; `check:docs` passes (`GRIDSCALR_DOCS_STRICT=1` release);
  never call a GUI change documented while the guide is outdated.
- Issues are intent, PRs change: substantial work gets an issue with scope/non-
  goals/AC; `Closes #N`; no anonymous `TODO`; foundation findings are one row + live
  owner issue; security/dependency alerts stay open until fixed or accepted.
  Labels/milestones/P3: `docs/plan/conductor-prompt.md`.

## Git, Meta and stacked PR workflow

- `main` integrates and must pass CI. Docs-only may commit directly; `src/`,
  `src-tauri/`, `scripts/`, `tests/`, `.github/`, `.opencode/`, config, workflow/
  rule docs go through PRs. Never force-push `main`; focused imperative Conventional
  Commits; never commit `node_modules/`, `dist/`, `src-tauri/target/`, `exports/`,
  env/credentials or generated output unless a fixture.
- **Meta changes** — `.github/**`, `.opencode/**`, `AGENTS.md` beyond pure docs,
  `docs/plan/conductor-prompt.md`, `docs/evals/**`, `docs/reliability-checklist.md`,
  `security/**`, `scripts/**`, `tests/**`, verification/check scripts, release/
  build tooling, build config beyond routine dependency bumps, or removing/
  skipping tests, weakening assertions or lowering coverage — **never auto-merge**.
  Protected paths stay editable by an authorised Meta PR; controls are `CODEOWNERS`,
  Meta tier and explicit human approval, not Edit-deny. Conductor posts exact PR +
  head SHA and waits for explicit approval before merge; new commit = new approval.
  Meta PRs carry the Meta tier.
- Test-build requests hold the PR unmerged until explicit `merge` for that exact
  head SHA; small internal fixes may auto-merge unless user asked to test. Local
  test builds live under `exports/test-releases/<label>/` (ten newest only).
- **Stacked PR policy (R-11):** a PR above about **1 500 changed lines or 20 files**
  (excluding migrations/generated files) splits into a stack or phases (e.g. L1
  schema/migration + fixtures, L2 model/IO, L3 UI, L4 tests/docs). The stack plan
  is in the issue before code; each layer gets own review (delta when a lower layer
  changes) and CI against `main`; use `gh stack` or sequential stacked branches/
  worktrees and one fresh worker session per layer; the stack merges through the
  merge queue as a group. Smaller batches stay default; Meta approval/auto-merge
  rules unchanged.
- One phase = one issue; one fresh `worker` per issue, one fresh `reviewer` for
  independent review; never reuse a child session. Conductor never implements; its
  `edit` is denied outside `docs/`, `README.md`, `AGENTS.md`. Worktree lock,
  handover, review-before-push (verified P1/P2, delta re-review, max three rounds),
  rolling P3, ready-PR single push, stop conditions: `docs/plan/conductor-prompt.md`,
  `.opencode/agents/`. Keep `.planning/<phase>/task_plan.md`, `findings.md`,
  `progress.md` (gitignored; never commit) updated each step; summarize into
  handover, remove after merge. Handover has state header + append-only log;
  docs-only handover PRs are skipped; updates ride the phase/next PR.
- Independent review on the exact local commit before push is required for every
  Feature, Foundation phase and Meta change; P1/P2 findings verified independently,
  fixed locally, delta-reviewed. Never merge changed head SHA, stale/fail verdict,
  missing Meta approval or unfixed P1/P2. Escalation after three fixed attempts:
  `docs/plan/conductor-prompt.md`.
- **Agents/skills:** `.opencode/agents/conductor.md` default conductor (`mode:
  primary`, never implements, edit only `docs/`, `README.md`, `AGENTS.md`); `worker`
  branch-work/push only, no subagents/merge/main/tags/dispatch/release/`.git`/
  config/secrets; `reviewer` read-only, no write/comment/push/merge. All three pin
  `model: opencode-go/deepseek-v4.1-flash`; change in all three via Meta PR with
  recorded eval, no uncommitted `#max`/effort variants. `.opencode/opencode.json`
  sets compaction `buffer: "55%"`, `keep.tokens: 30000`, no
  `experimental.subagent_depth` drift; worker subagent denied until a recorded
  pilot + separate approval. Shell allowlist, hard-deny policies and fail-closed
  hook (`.opencode/plugins/agent-shell-guard.js` over
  `scripts/agent-shell-policy.mjs`) enforce roles (`docs/agent-security.md`).
  `.opencode/skills/README.md` lists skills/provenance (`mattpocock/skills` commit
  `5863806`, MIT licence); **third-party skills are reviewed for provenance,
  licence and fit before adoption**; each `SKILL.md` under 20 KB with description
  (`npm run check:agents`); a skill never outranks `AGENTS.md` or adds a second
  process. Mechanical rules go in `check:*`.
- Start with `git fetch origin`, compare `HEAD`/`origin/main` (`origin/main` truth
  if behind; never switch/edit/commit primary checkout; fast-forward clean behind
  `main` only with `--ff-only`), read files above, run `git status`, check
  `gh auth status`, latest CI with `gh run list --repo MajorJohnDoe/gridscalr`,
  confirm scope before editing.

## Versioning and releases

- SemVer: `1.1.0` prepared (`1.0.0` latest published); from 1.0 minor = features,
  patch = fixes. Version matches `package.json`, `src-tauri/tauri.conf.json`,
  `src-tauri/Cargo.toml`; after Rust version change run `cargo check` and commit
  `Cargo.lock`. `schemaVersion` independent; never bump it for app version.
- Never create/push tags, publish releases, bump release versions or change GitHub
  settings without explicit approval. `docs/releasing.md` has the manual flow:
  version/notes, docs pass, checks, tag, `Release build` (Windows mandatory;
  macOS/Linux best-effort, checksum merge, bundle verification), draft release ->
  upload assets/SBOM/attestations -> publish immutable release, clean-install
  verification, `site/release.json` + site build/check, confirm **Pages**. Release
  job never launches packaged binaries. Workflow `uses:` are 40-char SHAs with
  `# <version>`; artifacts carry provenance/SBOM attestations verified by
  `gh attestation verify`.
- Keep `docs/roadmap.md` status current on milestone completion; focus is
  foundation workstreams there and `docs/plan/agent-workflow-handover.md`.
