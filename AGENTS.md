# AGENTS.md

Persistent working instructions for agents and maintainers of GridScalr. Read this file first, then `README.md` and `docs/roadmap.md`.

## Project

- GridScalr is a local-first Tauri 2 desktop app for measuring PDF drawings and producing procurement quantities.
- Frontend: TypeScript, HTML5 Canvas, PDF.js, Vite. No UI framework.
- Desktop shell: Rust/Tauri 2.
- Repository: `https://github.com/MajorJohnDoe/gridscalr` (public).
- Current app version: `1.1.0` (prepared; pending the release run).
- Latest public release: `v1.0.0` (2026-12-11).
<!-- schema-freeze: 34 -->
- Current project-file schema: `34` (additive ordered Tool Chest subgroups on sets and optional tool subgroup membership, on schema 33's explicit `rawSvg` content-addressed asset/resource kind for the explicit native-renderer fallback, schema 32's local SVG `clipPath` definitions and references on normalized `SvgArtwork`, schema 31's Verktygslådan Phase 2 resource shapes, content-addressed asset fields and normalized SVG artwork, schema 30's optional tool chest and `dynamicText`, and schema 29, itself additive on the frozen schema 28 format shipped by `1.0.0`).
- `1.0.0` is published and `1.1.0` is prepared on the same quality gate, not a schedule: **Windows is the supported platform** — built, verified on real hardware, and published to the Microsoft Store and as a direct download. macOS and Linux artifacts are built and checksummed as best-effort downloads, labelled unverified, and are not part of the supported 1.0 claim. Also: English and Swedish UI; portable `.gridscalr.zip` packages; tested large-project performance; production-ready save, recovery and source handling. See `docs/roadmap.md` and `docs/adr/`.
- Milestones 1–5 are complete. Milestone 2A added categories, rooms, the count tool, deduction areas, the quantities panel, and measurement bulk edits. Milestone 2B added waste, rounding, order quantities, and quantity CSV/PDF reports. Milestone 3A added quick areas, manual scale, per-page scale locks, and markup snapping. Milestone 3B added the drawing export dialog with page ranges, crop areas, layer selection, labels, calibration, and a legend. Milestone 4 added embedded PNG/JPEG images, background and annotation modes, image handles, opacity, rotation, and image-aware PDF export. Milestone 5 added scanned TIF import as lossless CCITT G3/G4 pages, multiple source documents per project, append-only page numbering, and schema v6.
- `App.ts` and `CanvasView.ts` are integration points, not implementation sites. New user-facing features live under `src/features/<feature>/`; see `docs/adr/0001-feature-modules.md`. A pull request that adds more than roughly 50–100 lines of new business logic to either integration file must justify it or extract a module.

## Read before changing code

1. `README.md` — the public landing page and the pointers to the detailed docs.
2. `docs/user-guide.md` — the in-app user guide. Keep it accurate whenever the GUI or a user-facing workflow changes.
3. `docs/workflows.md` — task-oriented guides for operations technicians and technical property managers.
4. `docs/shortcuts.md` — the in-app shortcut reference.
5. `docs/screenshots/manifest.json`, the referenced screenshots and the `theme-*.png` showcase used by the README and site — regenerate with `npm run docs:capture` when a visible screen or theme changes.
6. `docs/roadmap.md` — current status, foundation workstreams, the 1.0 quality gate, backlog and open decisions.
7. `docs/plan/archive/` — historical planning documents from milestones 2–5. Written in Swedish; not maintained.
8. `docs/architecture.md` and `docs/adr/` — source map, design choices and accepted architecture decisions.
9. `docs/project-file.md` — the `.gridscalr` format and schema history.
10. `docs/limitations.md` — known gaps that must not be regressed.
11. `docs/security-policy.md` — the desktop CSP, capability and worker policy; change it together with `security/policy.json`.
12. `docs/releasing.md` — the manual release checklist.
13. `docs/agent-security.md` — agent identities, shell allowlist/pre-execution hook, Git hardening, worktree lock/cleanup, sandbox recipe and the human GitHub settings checklist.
14. The relevant source and tests for the area being changed.

If a plan and the code disagree, stop and surface the conflict rather than silently choosing one.

## Non-negotiable product rules

- The app is local-first. Never overwrite the source PDF. Reference it by path plus SHA-256 through the current reference mode or, from schema 25, an explicit managed-copy mode. Never base64-embed an ordinary PDF in the project JSON.
- Hidden items must not render, hit-test, or export.
- Hidden layers behave like hidden items. Layer visibility/locking takes precedence over per-item flags.
- Locked items stay visible and exportable but cannot be moved, edited, or deleted.
- A layer may carry an optional `parentId` (schema 26). Effective visibility is the layer's own visibility AND every ancestor's on that page; effective locking is the layer's own locking OR any ancestor's. A hidden group must not render, hit-test or export; a locked group stays visible and exportable but cannot be edited.
- Deleting a layer deletes its whole subtree after an explicit confirmation that names the child and item counts. A page deletion keeps a group while any descendant is still referenced, and never leaves a child pointing at a removed parent.
- A layer hierarchy reference is reported, never silently dropped or reparented. A missing parent, a cycle and a cross-kind link are validator issues for the project doctor.
- Measurement layers and drawing layers stay separate. Layers are `measure` or `draw`.
- One bulk action must be one undo step.
- Page reorder and page insert must each be one undo step, preserving every
  `PageId` and page state. A bulk page duplicate is one undo step. Page delete,
  single-page duplicate, document import and source replacement stay explicit,
  non-undoable and checkpointed.
- Project files must remain backward compatible. Every schema change needs migration tests for the current and previous version.
- Pages have stable IDs from schema 24 onward. `Project.pages` is the ordered page list; page numbers are display data. Every new persistent page reference uses `PageId`.
- Imports append by default. Insert, reorder, duplicate, delete and source replacement are explicit, tested operations that cascade by page ID.
- Deleting a page is an explicit structural action, not an undoable edit. It must delete that page's items, page state and layer membership by page ID, keep the remaining page references valid, and resync the PDF renderer. A project may have zero pages. Source files are never modified.
- Derived quantities and summaries are calculated from item data, never stored as separate sources of truth.
- Exports must use the same visibility and locking rules as the canvas.
- Invalid or missing colours must never render or export as black. Fall back to the layer or item default.
- Do not add cloud sync, accounts, telemetry, or network dependencies without an explicit decision.

## Data integrity and concurrent editing

These rules protect the project file as the source of truth. They are accepted
but not fully implemented yet; the phases are in
`docs/plan/robustness.md`. Until a phase lands, do not deepen the gap: no new
unconditional project writes, no new persistent page-number references, and no
new source-storage mode.

- Every project save is a conditional write against the file version the editor
  loaded. Never overwrite a file that changed on disk without explicit
  confirmation.
- A conflict preserves both versions. The default is **Save as conflicted copy**,
  never a silent overwrite.
- Every persistent entity has a stable, unique ID. Never use array indexes or
  display page numbers as persistent references.
- Page identity is independent of page order. Imports append by default, but
  insert, reorder, duplicate, delete and source replacement are explicit, tested
  operations that cascade by page ID.
- A project may have zero pages. Empty is a valid state, not a corrupt file.
- Autosave is scoped to one project identity and one base file version. Never
  restore an autosave over a changed disk file.
- Validate project invariants before saving and after loading. Do not silently
  drop user data.
- Structural operations write a recovery checkpoint and stay explicit.
- A sidecar lock is advisory. It may warn, but it is never the safety mechanism.
- Source storage is explicit: reference, managed copy or package. Never
  base64-embed ordinary PDFs in the project JSON.
- Tests are required for concurrent save, crash during save, migration from the
  previous schema, and page delete/import/reorder/replace invariants.

See [`docs/adr/0010-project-file-integrity.md`](docs/adr/0010-project-file-integrity.md),
[`docs/adr/0011-page-list-and-source-replacement.md`](docs/adr/0011-page-list-and-source-replacement.md)
and [`docs/adr/0012-source-storage-modes.md`](docs/adr/0012-source-storage-modes.md).
The phased work is in [`docs/plan/robustness.md`](docs/plan/robustness.md).

## Module-first foundation work

The foundation phases follow [ADR 0013](docs/adr/0013-module-first-foundation.md).
The rule exists because adding logic to a large integration file is cheaper in
the short term and much more expensive later.

- Every new foundation feature lives in `src/features/<area>/` and has an
  `index.ts` public surface. Other modules import only that surface.
- Separate pure model, controller, UI and IO responsibilities. Do not create a
  `utils.ts` or `helpers.ts` grab bag; name files by domain.
- New files target 300 lines and must not exceed 400. A single `src/features`
  directory budget gives every file under `src/features/**` a 400-line hard
  limit, so a feature directory added later is covered without being
  registered, unless `file-budgets.json` carries a reviewed exception that
  predates the rule (`src/features/schematics/model/sheetTemplate.ts` is the
  only one).
- New files must not be added to `LEGACY_LARGE_FILES` or to a per-file
  `file-budgets.json` exception. `npm run check:file-budgets -- --update` may
  adjust an existing legacy budget; it refuses a new oversized file.
- `npm run check:modules` enforces the foundation feature `index.ts` and blocks
  imports into a foundation feature's internals. It also enforces the Rust
  command cap described below.
- `model` must not import `ui`, `app`, `canvas`, Tauri or a feature module.
  `ui` must not contain business rules. `io` must not contain UI or model
  decisions. Shared defaults and pure catalogues live in `src/model`; ESLint and
  `tests/modelBoundary.test.ts` enforce that model code never reaches into
  `src/features`.
- New Rust commands live in a separate Rust module instead of growing
  `src-tauri/src/commands.rs`. `npm run check:file-budgets` also scans
  `src-tauri/src`: new Rust files target 300 lines and must not exceed 400, and
  an existing oversized module stays only as a reviewed `{ "max", "reason" }`
  exception in `file-budgets.json`. `--update` refuses a new oversized Rust
  file, so a command cannot be parked in a large module.
- **Rust module boundaries are enforced by a command cap, not by a file-size
  check alone** (F-097, 0.27.0 phase 6). `rust-commands.json` records a reviewed
  `{ "max", "reason" }` command count for every module above `defaultMax` (2),
  and `npm run check:modules` fails when a module exceeds it, when an exception
  is stale, or when a `.rs` file in `src-tauri/src` is declared by no other
  module. A new command therefore needs its own module or a reviewed cap raise;
  a 399-line module cannot quietly accumulate unrelated commands. The cap is a
  boundary, not a cohesion proof: a reviewed cap raise must state why the
  module still owns one concern. `scripts/rust-module-rules.mjs` holds the
  rules and `tests/rustModuleRules.test.ts` proves them.
- Each foundation phase issue records its module map before production code is
  added. A new responsibility gets a new file, not a larger existing one.
- Fix an in-scope problem immediately. Record a larger or out-of-scope finding as
  one row in [`docs/plan/foundation-findings.md`](docs/plan/foundation-findings.md)
  with a live owner issue. The register holds open work only: a fixed finding or
  an accepted trade-off leaves it for the archive or `docs/limitations.md`.
- `App.ts` and `CanvasView.ts` remain wiring only; the 50–100 line rule in ADR
  0001 still applies.

## Documentation policy

Docs are maintained deliberately, not on every commit. Split the work in two.

**Same commit as the change (cheap, keeps the docs from being plainly wrong):**

- Update `docs/shortcuts.md` and the README shortcut table whenever a keyboard shortcut is added, removed, or changed. `npm run check:docs` pins both tables and the `actions`/`tools` maps in `src/ui/shortcuts.json` against `scripts/shortcut-catalogue.mjs`, so a renamed binding or a changed row fails until the catalogue and the documents agree (F-100). Update the catalogue when you add, rename or remove a documented row.
- Update `README.md` when navigation, menus, panels, exports, or the architecture map change.
- Fix any existing instruction that a change makes outright wrong, such as a menu path or panel name that moved.
- Keep `Help → About` accurate. The version is read from `package.json` and the schema version from `SCHEMA_VERSION`; do not hardcode either in help content.

**Deferred to a documentation pass (decided, never automatic):**

- `docs/user-guide.md` prose for new features, renamed commands, moved panels, changed menu paths, and changed workflows.
- `docs/workflows.md` role guides.
- Screenshot recapture with `npm run docs:capture`.

Rules that keep the deferral honest:

- Every PR that defers documentation states it in the description: `Docs impact: deferred — <what>`, or `Docs impact: none`.
- Deferred documentation is cleared before a release tag, or earlier when the user asks for a documentation pass.
- `npm run check:docs` must pass. Stale-screenshot warnings are acceptable during development; `GRIDSCALR_DOCS_STRICT=1` is used for the release pass only.
- Documentation-only changes do not need the full build, but links, images, anchors, and instructions must remain correct.
- Never report a GUI change as documented while the user guide still describes the previous interface.

## Issue tracking

An issue is the unit of intent; a pull request is the unit of change.

The roadmap is a map of foundation workstreams and a 1.0 quality gate, not a
version-numbered schedule. Concrete features and fixes belong in issues; do not
grow a static TODO list in the roadmap.

- Features, user-visible bugs, schema changes, architecture changes, security
  follow-ups and refactors larger than roughly half a day get a GitHub issue.
- Small fixes, documentation links, formatting and routine dependency bumps may
  go directly to a pull request.
- Use type labels: `bug`, `enhancement`, `refactor`, `tech-debt`, `tooling`,
  `tests`, `post-release`, `dependencies`, `documentation`.
- Use milestones for release scope, not priority labels. Only work that is
  actually planned for a release belongs in its milestone; everything else
  stays in the backlog.
- Link the issue from the pull request with `Closes #N`. One pull request may
  close more than one issue when the work is genuinely one change.
- Keep the problem, scope, non-goals, acceptance criteria and decisions in the
  issue. Keep implementation detail and verification in the pull request.
- Do not add anonymous `TODO` comments. Record technical debt as an issue or a
  roadmap item.
- During a foundation phase, use
  [`docs/plan/foundation-findings.md`](docs/plan/foundation-findings.md) for
  larger findings that are out of scope or need a later decision. Fix in-scope
  problems immediately. Review the register at every phase exit and before a
  release: every open row names a live issue, the file stays within one screen,
  and every fixed or accepted finding has moved to the archive or
  `docs/limitations.md`.
- Security and dependency alerts stay open until they are fixed or explicitly
  accepted. A tracking issue may reference them but must not replace them.

## Git workflow

- `main` is the integration branch and should always pass CI.
- Documentation-only changes may be committed directly to `main`. Every change
  under `src/`, `src-tauri/`, `scripts/`, `tests/`, `.github/`, `.opencode/`, a
  configuration file, or a workflow/rule document goes through a pull request.
- **Meta changes** — `.github/**`, `.opencode/**`, `AGENTS.md` beyond pure
  documentation, `docs/plan/conductor-prompt.md`, `docs/evals/**`,
  `docs/reliability-checklist.md`, `security/**`, `scripts/**`, `tests/**`,
  verification/check scripts, release/build tooling, build configuration beyond
  routine dependency version bumps, or a PR that removes/skips tests, weakens
  assertions or lowers coverage — never auto-merge. Protected paths stay
  editable by an authorised Meta PR; the controls are `CODEOWNERS`, the Meta
  tier and explicit human approval, not an Edit-deny. The conductor posts the
  exact PR and head SHA in the chat and waits for the user's explicit approval
  of that SHA before merging. A new commit needs a new approval. Meta changes
  also carry the Meta risk tier in the PR.
- When the user asks for a test build or a batch to test, hold the PR unmerged
  after the test build is ready and wait for the user's explicit `merge` for that
  exact head SHA. Small internal fixes may auto-merge unless the user asked to
  test them.
- Local test builds belong under `exports/test-releases/<label>/`; keep only the
  ten newest test-release directories.
- Larger features should use a branch such as `feat/markups-panel` or `fix/pdf-export`, followed by a pull request.
- Never force-push `main`.
- Keep commits focused. Do not mix unrelated refactors with a feature or bug fix.
- Commit messages use the imperative mood and, where useful, a Conventional Commits prefix:
  - `feat: add count measurement tool`
  - `fix: exclude hidden layers from CSV export`
  - `docs: record Milestone 2 decisions`
  - `chore: update the release workflow`
- Do not commit `node_modules/`, `dist/`, `src-tauri/target/`, `exports/`, local environment files, or credentials.
- Do not commit generated test output unless it is deliberately part of the fixture set.

### Before every commit

Verification is local-first. CI is authoritative on the exact SHA that gets
merged; do not report a change as complete, and do not merge, until the full CI
lane is green on that SHA.

Prepare a worktree once with `npm run setup:worktree`. It replaces a
`node_modules` symlink with a real install; the symlink breaks the PDF.js worker
import in Vitest, so the full suite cannot run otherwise. Then:

```bash
npm run check:local     # parallel fast lane: guards, docs, site, format, lint, i18n, themes, unit/robustness suites, build (includes one tsc)
npm run check:affected  # focused suites selected by changed files; conservative fallback for global/unknown files
npm run check:full      # broad/release/offline verification: dependency audit, single coverage run, browser/a11y/touch/UI-scale/visual, performance, Rust
```

Workers run `npm run check:local` plus `npm run check:affected` before returning
or pushing. `npm run check:full` is reserved for broad, release or offline
CI-equivalent verification, or when a phase changes the gate itself; it runs the
local fast lane with unit tests replaced by one coverage run and full-only steps
sequentially. The step catalogue and CI browser shard definitions live in
`scripts/gate-steps.mjs` and are shared by `check:local`, `check:full`, CI
(`scripts/run-gate.mjs`) and the parity and workflow YAML tests. `npm run lint`
also covers `scripts/`.

Add what the change actually affects:

- project file, schema, page, source or package changes: the focused migration,
  round-trip and invariant tests, locally;
- save, lease or recovery changes: `tests/robustness/`;
- Rust changes: `cargo fmt --check`, `cargo check` and
  `cargo test --lib`;
- rendered or interaction changes: `npm run test:visual`, the matching
  browser suite (`test:ui`, `test:tabs`, `test:import`, `test:canvas`, `test:count`,
  `test:touch`, `test:csp`), and the accessibility, touch-target and UI-scale
  gates (`test:a11y`, `test:touch-targets`, `test:ui-scale`). UI/flow changes
  also require the `verify` skill (`.opencode/skills/verify/SKILL.md`): start
  the real browser fallback or Tauri smoke path, open the demo/test project,
  exercise the changed surface and record command + exit code + artifact/hash
  (or explicit `none`) in the PR Verification evidence field;
- any diff: run `node scripts/reliability-checklist.mjs --base origin/main`
  and check the triggered advisory rows (real incident/issue links); a typical
  mixed diff triggers 3-10 rows;
- performance-sensitive changes: `npm run check:performance`;
- a change to a panel, dialog or control name that the documentation
  screenshots depend on: `npm run test:docs-capture` (the same capture steps
  and locators, written to a temporary folder);
- desktop shell changes: `npm run tauri build -- --no-bundle` once, before the
  push rather than after every intermediate fix;
- a captured screen changed: `npm run docs:capture`.

`.github/workflows/ci.yml` splits frontend CI into a guards job (the fast lane
on every push and draft pull request: docs, site build/check, format, lint, i18n,
themes, guards, unit tests, robustness and build; on a non-draft pull request or
a push to `main` that changes a frontend file it runs the full guards lane with
exactly one Vitest coverage run replacing the unit run), a Chromium-only
isolated accessibility browser job for `test:a11y`, two grouped Chromium-only
Playwright browser shards and a small performance job. The browser,
accessibility and performance jobs run only for a non-draft pull request or a
push to `main` when a frontend file changed, so a docs-only change skips the
heavy lanes. The required check `Frontend tests and build` is a small aggregator
job with `needs` on the changes and frontend jobs and the unconditional
`if: always()` gate (GitHub otherwise skips a dependent job and a skipped
required check counts as success): it always reports, fails if a required
frontend job failed or was cancelled, and allows skipped shards only for
intended docs-only or draft runs. The `Rust format and check`
required job also always reports; Rust commands run when Rust, workflow or
toolchain files changed. Desktop builds run strictly on Windows and Ubuntu when
Rust, workflow, toolchain or project schema files changed; the best-effort
macOS job runs only on a push to `main`, an explicit `desktop-build` PR label or
a schema change, never on an ordinary PR path. The `Review verdict` job runs on
every pull request and merge group without a path filter; it warns in observe
mode until the repository variable `REVIEW_VERDICT_ENFORCE=true` is set, then
fails closed and becomes the third required check. The `Verification evidence`
job also runs on `pull_request` and `merge_group` without a path filter: it
loads `scripts/verification-evidence.mjs` from the base commit (never the PR
under test) and parses `- command: ... | exit: ... | artifact: ...` from the PR
body or head commit message. It defaults to observe (`VERIFICATION_EVIDENCE_MODE`
unset) and exits 0 with warnings; `off` disables it and `enforce` fails closed.
It is not required yet; the human later enforces it with
`gh variable set VERIFICATION_EVIDENCE_MODE --body enforce --repo MajorJohnDoe/gridscalr`
and adds the check as required. The `Reliability checklist` job prints the
diff-triggered advisory rows from the base-commit script in observe mode.
Merge groups and manual dispatch remain supported. The worker commits locally
and the conductor runs the independent review before the one push; the worker
then opens a ready pull request directly. Reserve drafts for deliberate WIP.

`.github/workflows/docs-capture.yml` runs the screenshot dry run
(`npm run test:docs-capture`) weekly, on demand, and on a pull request labelled
`docs-capture`. It writes the images to a temporary folder and never touches
`docs/screenshots/`, so a renamed panel or accessible name fails there instead of
during a documentation pass (F-101). It is not part of every pull request
because it needs Chromium and takes minutes; the label is the opt-in.

A docs-only change does not need the full build, but it must not leave broken
links or contradictory instructions.

Before committing, confirm that:

- `docs/shortcuts.md` and the README shortcut table include every shortcut that changed.
- `README.md` highlights, workflow, and architecture map still match the code.
- `Help → About` still reports the version from `package.json`.

For changes that touch saving, pages, source documents or project loading, also
confirm:

- the save is conditional and cannot silently overwrite a changed file;
- every new persistent reference uses a stable ID;
- page insert, delete, reorder, import or replacement has an invariant test;
- a schema change has a migration fixture for the previous schema;
- a source drawing is never written by the new path;
- planned conflict, page-order or source-storage behavior is not described as
  shipped;
- new out-of-scope findings are recorded as one register row with an owner issue
  in `docs/plan/foundation-findings.md`, and the register is reviewed at the
  phase exit.

Before a feature or GUI change is reported as complete, either update `docs/user-guide.md`
and the affected screenshots, or record `Docs impact: deferred — <what>` in the PR.

### Push and verify

```bash
git status
git push origin main
gh run list --repo MajorJohnDoe/gridscalr --limit 5
gh run watch <run-id> --repo MajorJohnDoe/gridscalr --exit-status
```

Do not report a change as complete while CI is failing. If a workflow fails, inspect it with:

```bash
gh run view <run-id> --repo MajorJohnDoe/gridscalr --log-failed
```

## Multi-issue conductor workflow

Use this workflow for every code change, tiered by risk. Documentation-only
changes may be edited and committed directly.

- **Foundation tier** — schema, save, source storage, page identity, security,
  Rust/package or release tooling. Full loop, full gates, an independent review
  per phase.
- **Feature tier** — a new module or user-facing UI with no schema change. One
  issue, one worktree, one PR, `check:local` plus `check:affected` before the
  push, broad/release `check:full` when required, and one independent review
  before merge.
- **Small** — documentation, links, formatting, routine dependency bumps and
  small fixes. Direct pull request; the conductor runs the fast gate and reviews
  the diff itself.
- **Meta** — changes to the rules that govern the workflow itself: CI
  workflows, agent instructions and configuration, `docs/plan/conductor-prompt.md`,
  security policy, verification/check scripts, release/build tooling, or tests
  that are removed, skipped or weakened or coverage that is lowered. Same local
  review and CI loop, plus explicit human approval of the exact PR head SHA in
  the chat before merge. The conductor never auto-merges Meta.

The conductor is the default agent: `.opencode/agents/conductor.md` plus
`.opencode/opencode.json`. Its `edit` permission is denied outside `docs/`,
`README.md` and `AGENTS.md`, so a code change can only happen through a worker
subagent. The independent review below is required for Foundation and Feature
work, not an optional step.

The reusable prompts live in
[`docs/plan/conductor-prompt.md`](plan/conductor-prompt.md).

- **Epic and milestone.** A multi-issue effort gets one epic issue and one
  release milestone. The epic lists the ordered phases, the issue for each
  phase and the exit criteria.
- **One phase = one issue, and a Feature is one phase by default.** Split only
  for a schema change or when the work genuinely exceeds about a day. Every
  phase states problem, scope, non-goals and acceptance criteria. Foundation
  work records its module map in the issue before production code is written.
- **The conductor does not implement.** It coordinates, verifies and merges.
  One fresh `worker` subagent handles one phase. Never reuse a child session
  for a different issue. A split phase is explicit, for example 10a/10b.
- **One phase in flight, and the chat stays open.** The conductor launches the
  worker in the background, posts a status line, and returns to the
  conversation; only one phase may be running. A running worker cannot be
  cancelled, so a scope change applies after the phase or by restarting it
  deliberately.
- **Approval gate, and investigation only when large.** For a Foundation phase
  or an unclear scope/product decision, the conductor posts the plan (issue,
  scope, module map where required) and waits for explicit user approval
  before spawning the worker. A clear Feature issue and Small work proceed
  after the status line. Parallel read-only investigation subagents are only
  for large or Foundation phases; their findings are consolidated into the
  plan, never acted on separately. Small and routine Feature work spawns no
  investigator fleet.
- **One worktree per phase.** The conductor creates a worktree from `origin/main`,
  locks it with `git worktree lock` while the worker runs, and runs the phase
  there. It never checks out a phase branch in the primary checkout, and never
  switches that checkout's branch, because the user and other sessions share
  it. `AGENTS.md` and the plan are read from the phase worktree: instruction
  files are per branch. After merge the conductor unlocks it, removes the
  worktree, deletes the branch and runs `git worktree prune`; it stops and asks
  before removing a worktree with uncommitted or untracked files and never
  forces the removal.
- **One PR per issue, one review before push, one push per candidate.** The
  worker reads `AGENTS.md`, the plan and ADRs, the issue and the relevant docs;
  creates a branch; implements; adds tests and documentation; commits locally;
  runs `check:local` and `check:affected` (plus `check:full` for broad, release,
  offline or gate-changing verification) and returns `local-ready` without
  pushing. The conductor runs the independent review on that exact local commit.
  P1 and P2 findings are fixed locally; when the verdict is `pass` or
  `pass-with-findings`, the worker pushes the branch once and opens a ready PR
  linked to the issue (draft only for deliberate WIP). The full CI lane then
  runs once on that exact head SHA. Do not push intermediate fixes.
- **Defensive review and merge gates.** The conductor treats the worker report
  as a claim. Before merging it verifies that the PR head SHA equals the
  reviewed local commit, the required checks and full CI lane pass on that
  exact SHA, the PR targets `main` and is mergeable, the file list matches the
  scope, and the acceptance criteria are present. For schema, save, page,
  source or package changes it re-runs the focused local test. If the head SHA
  changes, verification and review start again. It never commits directly to
  `main` or the primary checkout, and never merges a changed head SHA, a `fail`
  verdict, a stale `Review verdict` check, or a PR with unfixed P1/P2 findings.
  - **Auto-merge:** Small, Feature and Foundation PRs may squash-merge once
    every check is green, except when the user asked for a test build or said
    they will test the change: then the conductor waits for the user's explicit
    `merge` for that exact head SHA after the test build is ready.
  - **Meta:** never auto-merge. The conductor posts the exact PR and head SHA
    and waits for the user's explicit approval of that SHA in the chat. Any new
    commit cancels the approval.
- **Review before push, verified findings and delta re-review.** A fresh
  `reviewer` loads the `code-review` skill on the exact local commit in the
  worktree before push, with `git merge-base origin/main <head>`, the issue or
  acceptance criteria as the spec, and an evidence pack (tests run, commands
  and results, changed files, known risks). Standards and Spec run in separate
  fresh child contexts. The reviewer reports only verifiable P1/P2 findings
  with `file:line`, scenario and evidence, at most three P3 notes, and tags
  pre-existing findings separately; it skips style unless a documented standard
  is broken. The conductor verifies every P1/P2 finding in a fresh context or
  separate check before fixing it; false positives are discarded and a confirmed
  bug class is checked for every instance. P1/P2 findings block the merge and
  are fixed on the phase branch. If the head changes, a delta re-review covers
  only the previous-reviewed..new diff, does not repeat already-filed findings,
  and runs for at most three rounds before the conductor stops and asks for a
  decision. P3 findings: a trivial, low-risk P3 may be fixed in the phase; the
  rest go to one rolling P3 backlog issue for the epic. Post the verdict as a PR
  comment with the marker, exact `Reviewed-commit` SHA, `Verdict`,
  `Open P1/P2: none`, `Reviewer` and `Findings`. The MR review comment is the
  only machine-read input of the `Review verdict` check.
- **Schema change gate.** When a phase changes `SCHEMA_VERSION`, the worker must
  add a deterministic migration from the previous schema, a committed fixture
  for the previous schema, coverage for every older supported schema,
  round-trip and determinism tests, and a test that invalid references are
  reported rather than silently dropped. `docs/project-file.md`, `README.md`
  and the schema line in this file are updated in the same change. The
  migration tests must be present and green in the PR. An unsafe or untested
  migration is a stop condition.
- **Handover.** Update `docs/plan/<effort>-handover.md` after every phase with
  the risk tier, phase, issue, PR, commit, completed work, modules, decisions,
  findings, the `check:local`/`check:affected`/`check:full` results and the next phase. Start it
  with a short state header (current phase, base SHA, next step, open findings)
  followed by an append-only phase log; archive old phases so the conductor
  reads only the current state. Update the epic checklist after each merge.
  Separate docs-only handover PRs are skipped to save CI runs; handover updates
  ride the next phase PR (or the phase PR that changes the handover).
- **Worktree lock and sandbox.** The conductor locks the phase worktree with
  `git worktree lock --reason "phase #<N>" <path>`, verifies the locked entry,
  and unlocks/removes it without force after merge. Use
  `node scripts/agent-git.mjs --agent conductor <args>` for hardened Git operations and keep
  untrusted work in the container recipe in `docs/agent-security.md` (only the
  phase worktree mounted, restricted network, no host credentials). Separate
  docs-only handover PRs are skipped to save CI runs; handover updates ride the
  phase or next phase PR.
- **Context, phase ledger and model pin.** Worker and conductor keep short
  `.planning/<phase>/task_plan.md`, `findings.md` and `progress.md` files in the
  worktree (gitignored; never committed) per the `phase-ledger` skill: goal,
  constraints, decisions, verified commands with exit codes and next step.
  Update them after each meaningful step so a new session or compacted context
  can resume from git plus the ledger; summarize them in the handover and remove
  them after merge. `.opencode/opencode.json` configures early compaction
  (`buffer: "55%"`, `keep.tokens: 30000`) and the worker has no subagent
  permission in Phase A; revisit subagents only with a recorded eval. Conductor,
  worker and reviewer stay on the same explicit committed model pin; no
  uncommitted `#max` or effort variant experiments. Keep the conductor context
  to phase status, PR links, short summaries and the handover file; do not paste
  full diffs or full test logs into it.
- **Verification evidence and reliability checklist.** Every PR carries at
  least one machine-readable evidence line in the PR body or head commit
  message: `- command: <cmd> | exit: <code> | artifact: <path|sha256:...|none>`;
  `none` is explicit and must not be a placeholder. The Verification evidence
  job warns by default and never blocks until the human sets
  `VERIFICATION_EVIDENCE_MODE=enforce`; the review verdict and evidence jobs
  load their rules from the base commit, never the PR under test. The
  diff-triggered checklist in `docs/reliability-checklist.md` (run by
  `scripts/reliability-checklist.mjs`) is advisory observe output with real
  incident/issue links.
- **Stop conditions.** Stop for an explicit user stop, a blocked worker, CI that
  cannot be made green, an unsafe migration, a missing product decision, a P0
  finding, two runs touching the same branch or PR, three review rounds without
  convergence, missing Meta approval, or a changed head SHA after approval.
  Never start a phase with uncommitted changes or failing CI. There is no
  wall-clock limit; stop when the work is blocked, not on a timer. If the same
  failure persists after three failed fix attempts, stop and escalate to a
  human with the failing step and first error line.

## Versioning and releases

App versions follow [Semantic Versioning](https://semver.org/). The app is at `1.1.0` (prepared; `1.0.0` is the latest published release): pre-1.0 minor versions carried planned Milestone features, and from 1.0 a minor version carries planned features while patch versions are fixes.

The app version must match in all three files:

- `package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`

After changing the Rust crate version, run `cargo check` and commit the resulting `src-tauri/Cargo.lock` change.

The project-file `schemaVersion` is independent of the app version. Do not bump the schema merely because the app version changes.

Do not create or push a release tag, publish a GitHub Release, or bump the version for a release without explicit approval. Routine feature work does not need a version bump.

To create a Windows release build:

1. Update the three app-version fields and create or update
   `docs/release-notes/<version>.md`.
2. Run the documentation pass: update `docs/user-guide.md` and `docs/workflows.md`,
   run `npm run docs:capture` (this also regenerates the eight `theme-*.png`
   images used by the README and the landing site), and verify with
   `GRIDSCALR_DOCS_STRICT=1 npm run check:docs`.
3. Run the checks above.
4. Commit and push.
5. Tag the commit with `vX.Y.Z` and push the tag:

```bash
git tag v0.1.0
git push origin v0.1.0
```

The `Release build` workflow runs on `v*` tags and can also be started manually. It builds Windows, macOS and Linux in one matrix and uploads `gridscalr-windows`, `gridscalr-macos`, `gridscalr-linux` and a merged `gridscalr-checksums` artifact. Releases are published manually from those artifacts with `gh release create`; follow `docs/releasing.md`. Do not add an automatic release job without an explicit decision.

Every tagged release must also update the landing site. Update `site/release.json`
with the published version, date, release URL, release notes URL and asset URLs,
then run `npm run site:build` and `npm run site:check`. The site must never name a
version that is not published. Commit and push `main`, and confirm that the
**Pages** workflow deployed successfully. Ordinary pull requests and commits that
do not change the released version must not change the version shown on the site.

## CI and build hosts

- `.github/workflows/ci.yml` drives its lanes from the shared catalogue and shard definitions in `scripts/gate-steps.mjs` through `scripts/run-gate.mjs`. Frontend work is split into a guards job (fast lane on every push and draft pull request: guards, documentation, site build/check, formatting, lint, translations, themes, unit/robustness tests and build with one `tsc --noEmit`; full guards lane with exactly one coverage run replacing the unit run on a non-draft pull request or a push to `main` that changes a frontend file), an isolated Chromium-only `test:a11y` browser job, two grouped Chromium-only Playwright browser shards and a small performance job. The required check `Frontend tests and build` is a small aggregator job with `needs` on the changes and frontend jobs and the unconditional `if: always()` gate (GitHub otherwise skips a dependent job and a skipped required check counts as success); it always reports, fails on failure or cancellation and accepts skipped shards only for intended docs-only/draft runs. The full lane runs when the pull request is not a draft and on a push to `main` that changes code; browser/accessibility/performance work runs only when a frontend file changed, and the dependency audit and Rust formatting/checking/tests run per their change classes. Windows and Ubuntu desktop builds stay strict when Rust, workflow, toolchain or project schema files changed; the best-effort macOS job runs only on a push to `main`, an explicit `desktop-build` PR label or a schema change, never on an ordinary PR path. Changed-file classification skips the heavy lanes for docs-only changes and skips the Rust/desktop work when no relevant file changed. The required checks `Frontend tests and build` and `Rust format and check` always report, even when their heavy steps are skipped. The `Review verdict` job always runs on pull requests and merge groups: it reads `scripts/review-verdict.mjs` from the base commit and warns in observe mode until the repository variable `REVIEW_VERDICT_ENFORCE=true` is set, then it fails closed; add it to the required checks after observing a few PRs. Local use is `npm run check:local` plus `npm run check:affected` before a push; `npm run check:full` is broad/release/offline verification.
- CI keeps one authoritative run per branch: the `concurrency` group with `cancel-in-progress` cancels a superseded run when a branch is rebased or re-pushed, so a phase cannot accumulate competing runs. Every job has a `timeout-minutes` cap.
- The system-package and Playwright installation steps retry three times with a five-minute cap per attempt. A failure there is a **runner or mirror problem, not a code failure**: re-run the job, and if it repeats, record an environment finding instead of changing code to chase it. Changing application code to satisfy a broken package mirror has happened once and cost hours.
- `.github/workflows/docs-capture.yml` runs the documentation screenshot dry run (`npm run test:docs-capture`) weekly, on demand and on a pull request labelled `docs-capture`. It writes the images to a temporary folder and never rewrites `docs/screenshots/`, so a renamed panel or accessible name breaks a labelled or scheduled run instead of the next documentation pass. It is not part of every pull request.
- `.github/workflows/release.yml` builds the Windows `.exe`, NSIS installer and MSI; the universal macOS DMG and `.app.zip`; and the Linux AppImage, `.deb` and `.tar.gz`, then merges the per-platform checksums. It runs on manual dispatch or `v*` tags. Its build jobs depend on the same dependency advisory gate. **Windows is mandatory; macOS and Linux are best-effort:** a failed or lost macOS/Linux job cannot deny the Windows artifacts or the merged checksums, and the checksums job names a missing best-effort platform in its log and summary. A Windows failure fails the release, and `docs/release-notes/TEMPLATE.md` has a **Published platforms** section so a partial release is never marked complete. The macOS job mounts the DMG, proves the bundle is universal, matches the version and verifies both hashes (`scripts/verify-macos-bundle.mjs`), and the `checksums` job verifies the merged `SHA256SUMS.txt` against every downloaded artifact (`scripts/verify-release-checksums.mjs`). The release job never launches a packaged binary: the smoke commands are debug-only (F-037, F-074).
- The Linux build host produces a Linux binary, not a Windows `.exe`. Use the `Release build` workflow for Windows and macOS artifacts.
- GitHub CLI is available in the development environment. Authentication is stored outside the repository; never copy tokens into committed files.
- If GitHub rejects a push because the OAuth token lacks a scope, refresh it with `gh auth refresh -h github.com -s workflow` when adding or changing workflow files.

## Architecture map

```text
src/app/App.ts             app wiring, file flows, shortcuts
src/app/clipboardPaste.ts  clipboard image and item paste entry point
src/app/pageZoomGuard.ts   suppresses WebView2 page zoom for Ctrl + wheel and pinch
src/app/referenceController.ts reference pane, comparison session and comparison PDF lifecycle
src/app/exportFlows.ts     CSV, XLSX, PDF, PNG, JSON and Print orchestration
src/app/pageActions.ts     store-backed page insert/reorder/cleanup actions and their host
src/app/shareByEmailFlow.ts File -> Send by e-mail wiring: shared drawing dialog and PDF builder
src/app/selectionActions.ts selection, bulk edits and item commands
src/app/documentImport.ts  PDF/TIF import, password retries and checksum checks
src/app/searchController.ts search panel, text index and OCR run loop
src/app/openTarget.ts      shared PDF/TIF/project drop classification re-export
src/app/droppedDrawingFlows.ts Pages-panel PDF/TIF drop through import preflight and one-step commit
src/app/pageDropSetup.ts   Pages-panel file-drop controller wiring
src/app/sheetFlows.ts      sheet creation, add-page and paper changes
src/app/imageFlows.ts      image insertion and target-layer selection
src/app/documentFlows.ts   PDF/TIF/project loading and page selection
src/app/pageFlows.ts       page navigation, duplicate/delete and project reset
src/app/scaleFlows.ts      calibration, manual scale and fit-to-area actions
src/app/packageFlows.ts    package host adapter and packaged-project opening
src/app/projectImportFlows.ts project page import, preflight, provenance and history-aware commit
src/app/projectImportSource.ts source project document loading, previews and missing-file recovery
src/app/projectDoctorFlows.ts project doctor and load-report wiring
src/app/rendererDocuments.ts renderer/proxy cache that keeps import undo and redo instant
src/app/rendererSync.ts    single store listener that derives renderer page order and document reconcile
src/app/flowHosts.ts       flow host factories and the renderer-sync callbacks App hands to the flow modules
src/app/diagnosticsFlows.ts diagnostics text, copy and report flow
src/i18n/locales/*.json    message catalogs; en.json is the source and fallback
src/i18n/registry.ts       SUPPORTED_LOCALES descriptors, locale matching and pseudo-locale
src/i18n/types.generated.ts generated MessageKey and MessageCatalog from en.json
src/i18n/format.ts         locale-aware number, date and localized-number formatting
src/i18n/index.ts          catalog loading, ICU translation, language state and t()
src/features/              feature modules; see docs/adr/0001-feature-modules.md
src/features/countTypes/index.ts public surface for the counted-object rows of the Takeoff settings hub
src/features/countTypes/ui.ts counted-object table rows: rename, glyph, usage and delete request
src/features/fields/index.ts public surface for custom fields, typed values and field sets
src/features/quantities/   public surface, pure filter/cache rules, one state object and the quantities panel
src/features/fields/model.ts pure custom-field rules, value coercion, deletion and field-set application
src/features/fields/ui.ts Takeoff settings Fields tab entry, the field editor and the inspector fields section
src/features/fields/ui/ field editor, field list, field sets, applies-to and typed value control
src/features/spaces/ index.ts, model/ and ui/ public surface, register dialog, derived room area, measurement links and room-from-text creation
src/features/spaces/model/area.ts derived area from visible linked area measurements (add minus subtract, m²)
src/features/spaces/model/tree.ts space tree order, subtree ids, reparent rules and sibling moves
src/features/spaces/model/mutations.ts create, update, delete, link and unlink as caller-owned undo steps
src/features/spaces/ui/ register dialog, space editor with space-scope fields, rows with area badge and inline delete confirmation
src/features/schedules/index.ts public surface for the schedule engine, cards and the Takeoff tab
src/features/schedules/layout.ts shared canvas/PDF placed-table layout: fit, rows, cells, rules and bands
src/features/schedules/layoutStyle.ts placed-table band roles, theme token resolution and the readable-ink fallback
src/features/schedules/model.ts pure field catalogue, filters, stable sort, totals, grouping, definition rules, roles and revision cache
src/features/schedules/model/trace.ts pure quantity trace: counted sources and excluded groups by reason, reusing the schedule/quantity predicates
src/features/schedules/model/definition.ts standard-table factory (standardScheduleDraft) and draft create/update/duplicate/delete rules
src/features/schedules/sources/measurements.ts measurement rows from visible items, reusing itemMetrics and quantity rules
src/features/schedules/sources/spaces.ts space rows reusing spaceAreas(), never a second area formula
src/features/schedules/summary.ts four KPI cards from summaryRole plus the built-in category table
src/features/schedules/customSummary.ts user-defined key figures (egna nyckeltal): derived category nets from quantity rows, count pieces, register rooms and derived room areas; dangling sources report zero
src/features/schedules/ui/ Takeoff tab, preview and standard-table actions, virtualised live table, builder and column picker, builder header actions
src/features/takeoffTemplates/ index.ts public surface, pure snapshot/apply/execute model, factory catalogue, wizard and save-as-template UI (schema 29)
src/features/toolChest/       Verktygslådan / Tool Chest: index surface, pure set/tool/copy/token/resource/subgroup model, project + IndexedDB local homes, placement, exchange v1/v2, package opt-in, storage manager and docked panel (schema 31–34, ADR 0018/0019/0020/0021)
src/features/toolChest/model/groups.ts pure schema 34 subgroup ordering, membership remap, copy ids and name rules
src/features/toolChest/model/groupMutations.ts pure subgroup create/rename/reorder/delete and set reorder writes
src/features/toolChest/model/toolTransfers.ts pure tool move/copy, conflict suffix, subgroup and insert-before rules
src/features/toolChest/model/manager.ts pure manager filter/search/sort/sections, selection ranges and example rows
src/features/toolChest/model/drag.ts pure manager drag/drop target and move/copy/reorder plans
src/features/toolChest/groupActions.ts subgroup and set reorder controller (one project undo step; immediate local write)
src/features/toolChest/managerActions.ts manager tool transfer, copy, rename, tag, favourite and delete controller
src/features/toolChest/io/toolsFileGroups.ts strict additive subgroup gate for .gridscalr-tools v1/v2
src/features/toolChest/ui/manager.ts Manage Tool Chest workspace dialog entry point
src/features/toolChest/ui/manager/ workspace library tree, hero, toolbar, gallery/table, inspector, bulk bar, dialogs, transfer dialog, drag/drop, file intake, secondary tabs and help (docs/dialog-guidelines.md)
src/features/toolChest/ui/setTransfer.ts cross-home set copy conflict dialog and independent snapshot flow
src/features/toolChest/model/libraryPort.ts repository port, error codes and thumbnail cache interface (ADR 0019)
src/features/toolChest/model/libraryState.ts pure in-memory library snapshot and status transitions
src/features/toolChest/model/resources.ts content-addressed resource references, dedup and GC plans
src/features/toolChest/model/storageBudget.ts pure byte budgets and LRU thumbnail rules
src/features/toolChest/io/toolLibraryDb.ts gridscalr-toolchest database open/upgrade and legacy migration
src/features/toolChest/io/resourceStore.ts IndexedDB and localStorage repository implementations
src/features/toolChest/io/thumbnailCache.ts evictable IndexedDB thumbnail cache (32 MiB LRU)
src/features/toolChest/io/libraryController.ts async load/write boundary and snapshot queue
src/features/toolChest/io/toolsFileV2.ts .gridscalr-tools format version 2 with resource manifest
src/features/toolChest/ui/storagePanel.ts manager storage view, budgets and confirmed cleanup action
src/styles/toolChestMedia.css Tool Chest storage manager and resource styles
src/features/toolChest/model/imageTool.ts pure image-tool payloads, references and defaults
src/features/toolChest/model/imagePlacement.ts pure image overrides, ghost geometry and placed item
src/features/toolChest/io/imageToolIntake.ts image-tool import limits, final-byte hash and resource conversion
src/features/toolChest/io/imageThumbnails.ts lazy stored-resource thumbnails in the evictable cache
src/features/toolChest/imageTools.ts image-tool intake and save/update across homes
src/features/toolChest/ui/imageToolDialog.ts image picker and per-file result dialog
src/features/toolChest/ui/imageDrop.ts set PNG/JPEG drop target and native drop bridge
src/styles/toolChestImages.css image-tool thumbnails, results, drop and override styles
src/features/toolChest/model/rawSvgTool.ts pure rawSvg resource references, fallback candidates, default size and payload/from-item helpers
src/features/toolChest/io/rawSvgToolIntake.ts single-read raw bytes, 2 MiB guard, SHA-256, svg_inspect_raw dimensions and 256 px preview render validation
src/features/toolChest/rawSvgResources.ts project/local home lookup and missing check for rawSvg tools
src/features/toolChest/rawSvgTools.ts explicit raw fallback batch add/save/update across homes with one undo step
src/features/toolChest/placingRawSvg.ts rawSvg placement plan, project asset registration and default-colour ghost lookup
src/features/toolChest/ui/rawSvgFallbackDialog.ts per-file rejected result confirmation, desktop-only state and errors/retry
src/features/toolChest/ui/rawSvgPreview.ts synchronous preview of the validated 256 px PNG without raw markup in the DOM
src/styles/toolChestRawSvg.css raw fallback badge, confirmation list, disabled note and preview styles
src/styles/dialogWorkspace.css shared workspace dialog shell: 16 px radius, strong outline, icon tile, top tabs, footer actions
src/styles/toolChestManager*.css Manage Tool Chest layout, filter tree, hero, toolbar, gallery/table, inspector, panels, forms, help and responsive rules (tokens only)
src/model/assets.ts          schema 31/33 asset kinds, content descriptors, limits and canonical JSON
src/model/rawSvg.ts          schema 33 raw SVG limits, data-URL guards and renderer version
src/model/svgArtwork.ts      normalized sanitized-SVG primitives, optional clip definitions/references, limits, safe paint/id and element measurement
src/model/svgArtworkValidation.ts structural SVG artwork validation called by the doctor and parser
src/model/svgClip.ts        local clip-path value parser, affine clip command transform and scene clip geometry helper
src/model/svgClipValidation.ts schema 32 clip definition/reference validation helpers
src/model/svgSanitizeClip.ts defs/clipPath allowlist walk, units/cycle/reference checks and deterministic clip flattening
src/model/svgSanitizeRoot.ts root SVG version/aspect/zoom/offset metadata validation
src/model/schema31Integrity.ts schema 31+ asset/hash/SVG clip/resource/snapshot validation
src/model/toolChest.ts       schema 30/31/33/34 tool-chest types, Phase 2 payloads, subgroup types and set icon/colour catalogues
src/io/projectFile/schema30.ts deterministic schema 29 -> 30 migration
src/io/projectFile/schema31.ts deterministic schema 30 -> 31 migration (adds nothing)
src/io/projectFile/schema32.ts deterministic schema 31 -> 32 migration (adds nothing, strips pre-32 clip fields)
src/io/projectFile/schema33.ts deterministic schema 32 -> 33 migration (adds nothing, strips pre-33 raw fields)
src/io/projectFile/schema34.ts deterministic schema 33 -> 34 migration (adds nothing, strips pre-34 subgroup fields)
src/model/schema34Integrity.ts schema 34 subgroup duplicate/missing/cross-set reference rules
src/io/projectFile/toolChestResources.ts schema 31 payload/snapshot normalization
src/io/takeoffTemplateLibrary.ts app-local template library storage (stampDefaults precedent) and template JSON serialize/parse
src/features/takeoffSettings/index.ts public surface of the Takeoff settings hub; also exports the four shared section builders the takeoff workspace mounts as lenses
src/features/takeoffSettings/model.ts pure card feeds, applies-to labels and effective waste and rounding
src/features/takeoffSettings/ui/ Objects, Fields, Tables and Cards tabs, the shared dialog and object rows
src/features/takeoffSettings/ui/customCards.ts own-key-figure editor (add by kind/source, show/hide, delete with inline confirm), mounted by the Cards tab and the Mängd Cards lens
src/features/takeoffDialog/ index.ts public surface, pure lens/focus rules, movable Mängd shell with Overview/Objects/Fields/Tables/Key figures/Order lenses over the hub sections and quantities panel, deep links and read-only view-only lenses
src/features/takeoffTemplates/ pure snapshot builder and apply plan for stored takeoff templates (schema 29)
src/features/dialogHost/ movable, non-modal dialog window: pure stacking/clamping/target rules, controller and shell
src/features/transientOverlay/ one monotonic registry and Escape route for tool flyouts, top menus and popovers
src/features/helpTip/ contextual (?) help control: pure flip/clamp placement, body-portalled popup registered with the transient overlay, hover/focus/click opening (#568)
src/app/summaryFlow.ts Ctrl+Alt+S and the View → Takeoff action
src/app/altShortcuts.ts Ctrl+Alt+Q and Ctrl+Alt+R window shortcuts
src/styles/schedules.css cards, live table and builder
src/styles/takeoffSettings.css hub tabs, object table, table list and card feeds
src/styles/takeoffDialog.css unified takeoff workspace lens shell
src/styles/spaces.css  space register rows, area badges and warnings
src/styles/fields.css     custom field list, typed value and field-set styles
src/features/shareByEmail/ sending the drawing PDF to a local mail client: safe name, 20 MB guard, outcome copy, export dialog reuse and reveal
src/features/printSheet/ print the drawing through the OS PDF reader: shared export options, outcome copy and failure message
src/features/projectPackage/model.ts package manifest, safe names and portable project paths
src/features/projectPackage/controller.ts package and open-package flows
src/features/projectPackage/ui.ts package dialogs and progress UI
src/features/projectPackage/ipc.ts package command wrappers
src/features/projectImport/model.ts source-page inspection, import planning and commit
src/features/projectImport/merge.ts category, count-type, line-type, asset and document merge helpers
src/features/projectImport/preflight.ts import counts, missing files and checksum warnings
src/features/projectImport/relink.ts per-document preflight state, relink blocking rules and snapshot summary
src/features/projectImport/preflightUi.ts localized preflight dialog with source relink and explicit mismatch confirmation
src/features/projectImport/ui.ts graphical source-page picker with lazy previews
src/features/pageFileDrop/model.ts Pages-panel drop target classification and pointer rules
src/features/pageFileDrop/controller.ts Pages-panel PDF/TIF drop listeners and shared insertion line
src/features/pageStatus/ pure page badges and status filters derived from project and source state
src/features/pageWindow/ pure Pages-panel window rule, session scroll position and range/jump controls
src/features/pageMenu/ page card menu, insert and move targets, page keyboard commands
src/features/openPages/ session-only open-page tab strip: pure open-set rules, tab and page menu models, keyboard navigation, store wiring and the N4 row
src/features/listInteraction/ shared list selection, drag controller, drop line and held state, keyboard move, filter and collapse rules
src/features/importProvenance/ read-only provenance summary, Properties block and conditional Markups column
src/features/measurementFlyout/ model, controller and UI for the one New measurement settings panel and its page-scoped layer list
src/features/projectIntegrity/ public surface, referential-integrity validation, repairs, project doctor and load report
src/features/projectIntegrity/repair.ts explicit duplicate-ID, dangling-reference and stale-OCR repairs
src/features/projectIntegrity/repairTemplates.ts schema 29 template snapshot pruning and broken-template deletion repairs
src/features/projectIntegrity/doctor.ts doctor loop, load-report decision, source section wiring and path-free diagnostics
src/features/projectIntegrity/ui.ts localized doctor, issue list, repair controls and source section
src/features/projectIntegrity/sourceModel.ts pure source-availability snapshot and referenced/orphan classification
src/features/projectIntegrity/sourceAvailability.ts source checks, explicit source actions and unused managed-copy deletion
src/features/projectIntegrity/sourceFiles.ts managed-copy listing and deletion IPC wrappers
src/features/projectIntegrity/sourceUi.ts localized doctor source rows, orphan selection and cleanup request
src/features/conflictedCopies/ strict discovery naming, delete guards, manager flow and dialog for conflicted copies
src/features/statusOverview/ pure project-status model, one-read controller and the status popover
src/features/viewOnly/ inspection-tool rule and the panel guard for a true view-only session
src/features/sessionRecovery/ scoped autosave, byte-budgeted recovery store, recovery center, lease takeover and external-change watcher
src/features/perfMonitor/ opt-in performance recorder (frame sampling, long tasks, named spans), movable panel, support summary
src/features/perfMonitor/model.ts pure sample buffers, window statistics and the path-free summary text
src/features/perfMonitor/recorder.ts rAF sampling, long-task observer, span timing and heap reads
src/features/gestureRender/ gesture-time content raster reuse: pure settle rule, gesture state, raster capture and transform
src/features/gestureRender/index.ts public surface: controller, settle rule and transform types
src/features/gestureRender/model.ts pure settle rule: the idle window before the real redraw
src/features/gestureRender/controller.ts gesture state, raster transform, capture and paint
src/features/gestureRender/signal.ts primary-to-follower view-gesture signal for the split reference pane
src/features/tileCache/  primary-canvas tile raster: pure grid, zoom bucket, visible-first queue, 128 MiB cache
src/features/tileCache/index.ts public surface: controller, budget, grid, render adapter and stats
src/features/tileCache/model.ts pure device-pixel grid, visible-first order, budget and distance eviction
src/features/tileCache/crop.ts pure page-space crop, device-grid alignment and expand-then-clamp scale resolution
src/features/tileCache/controller.ts queue, cancellation, ImageBitmap/canvas fallback and composition paint
src/features/tileCache/render.ts clipped-viewport render adapter shared with PdfRenderer.renderCrop
src/features/tileProbe/  debug-only tiled-versus-whole-page raster probe run by the packaged smoke test
src/features/tileProbe/index.ts public surface: probe controller and comparison rules
src/features/tileProbe/model.ts pure raster comparison, tolerance and centred-view rules
src/features/tileProbe/controller.ts packaged tiled/full-page capture loop per zoom level
src/features/displayLevels/ in-memory whole-page bitmap per page and zoom octave: level rule, 128 MiB LRU and build controller
src/features/displayLevels/index.ts public surface: controller, octave rule, level caps and eviction
src/features/displayLevels/model.ts pure octave index, level pixel cap, sharpness rule and LRU selection
src/features/displayLevels/controller.ts build/reuse/evict one whole-page level per page and octave
src/features/schematics/   operation-card templates, sheet fields, symbol catalogue surface, fit and dialogs
src/features/schematics/index.ts public surface for sheet templates, rendering, symbols and dialogs
src/features/schematics/symbols/registry.ts localized symbol labels, search text and render-plan wrappers
src/features/schematics/model/fitDrawing.ts drawing-area bounds, overflow warning and fit action
src/features/schematics/ui/lineTypeDialog.ts project media-class editor
src/canvas/CanvasView.ts   pointer events, rendering orchestration, hit testing, inline editing, resize/rotate, PNG composition
src/canvas/raster.ts       primary canvas render scheduling, cover check, display levels, tile-cache selection and full-page fallback
src/canvas/rasterCadence.ts pure raster cadence and the first-tile cost rule
src/canvas/itemRenderer.ts thin public entry point; delegates item drawing to canvas/items/
src/canvas/items/context.ts shared item render context, panel drawer and label helper
src/canvas/items/dispatch.ts rotation, shared canvas setup and the item-family switch
src/canvas/items/measurement.ts length, angle, slope, radius, diameter, arc, area and volume drawing
src/canvas/items/shapes.ts pen, line, arrow, rectangle, ellipse, highlight, polyline, rail and cloud shape drawing
src/canvas/items/text.ts text, textbox and rich text drawing
src/canvas/items/symbols.ts symbol artwork, free-text tags and inspection badges
src/canvas/items/images.ts embedded image drawing and opacity
src/canvas/items/annotations.ts callout, stamp, delta and cloud label drawing
src/canvas/items/counts.ts count symbols and count-type glyphs
src/canvas/items/schedule.ts placed takeoff table drawing from the shared layout
src/canvas/items/scheduleStyle.ts placed-table theme token reader and its palette cache
src/canvas/items/visible.ts viewport culling and layered item iteration
src/canvas/interactionRenderer.ts selection, marquee, snap and draft overlay drawing
src/canvas/pointer/PointerController.ts pointer input, coordinate, cursor, marquee, pan, drag dispatch, wheel, space-pan, pen priority, touch navigation and long-press helpers
src/canvas/pointer/PointerHost.ts explicit CanvasView surface used by the pointer controller
src/canvas/pointer/contextMenu.ts context menus, measurement-label actions and label connections
src/canvas/pointer/contexts.ts host context builders for creation, context-menu and double-click actions
src/canvas/pointer/cursor.ts cursor selection for the current pointer state
src/canvas/pointer/draft.ts draft state and every drawing/measurement finish path
src/canvas/pointer/itemFactory.ts item creation from the current tool and style state
src/canvas/pointer/listeners.ts pointer, wheel, double-click and context-menu listener binding
src/canvas/pointer/navigation.ts pan, marquee and wheel navigation
src/canvas/pointer/wheel.ts       normalized wheel deltas and touchpad/mouse zoom sensitivity
src/canvas/pointer/primitives.ts coordinate, pointer-capture and release helpers
src/canvas/pointer/targets.ts selection and hover target resolution
src/canvas/pointer/touchInput.ts pen priority, palm rejection, touch navigation and long-press
src/canvas/pointer/creation.ts creation-tool pointer-down branches and draft start/finish
src/canvas/pointer/doubleClick.ts double-click target resolution and edit dispatch
src/canvas/pointer/drag.ts item move, vertex, label and measurement-label drag
src/canvas/pointer/transform.ts resize, group scale and rotation application
src/canvas/pointer/pointerState.ts drag, marquee and pan gesture state
src/canvas/pointer/groupHandles.ts group selection handles shared by pointer and renderer
src/canvas/symbolPath.ts   cached Path2D objects for symbol artwork
src/canvas/draftRenderer.ts draft geometry, colours and preview labels in screen space
src/canvas/touchNavigation.ts shared two-finger pan, pinch zoom and palm suppression
src/canvas/viewport.ts     pure page/screen transforms, fit, zoom and split-view synchronization
src/compare/               session reference loading, item matching and revision diff
src/search/                local PDF text-layer extraction, index, search hits and OCR
src/canvas/geometry.ts     crop, handle, rotation and colour helpers
src/canvas/selectionHandles.ts selection and rotation handles
src/canvas/annotationDraw.ts callout, stamp, cloud-label and endpoint drawing
src/canvas/crop.ts         export crop mode, overlay and toolbar
src/canvas/editors.ts      public CanvasEditorController surface
src/canvas/editors/        controller facade, text/textbox sessions, label editor and shared helpers
src/model/                 types, geometry, labels, units, calibration, layers, images, metrics, selection, clipboard
src/model/countTypes.ts    built-in count types, normalization, lookup, management and presets
src/model/integrity.ts     shared referential-integrity rules and round-trip shape comparison
src/model/schema29Integrity.ts schema 29 takeoff-template integrity rules called by model/integrity.ts
src/model/takeoff.ts       shared takeoff inclusion predicate: excluded items count nowhere in quantities
src/model/derivedPdf.ts    converter version, derived-PDF cache key rule and marker shape check
src/features/derivedPdfCache/ cache lifecycle: build on import/save, reuse or rebuild on open, the missing-scan path, the budget warning and the package rule
src/model/layerHierarchy.ts pure layer parent links, tree order, effective visibility/lock and page-removal keep rules
src/model/commands.ts      public item-command barrel; domain modules under src/model/commands/
src/model/commands/        item, label, layer, settings, editor, view and asset command modules (pure model)
src/model/ids.ts           dependency-free stable identifier creation shared by pages and calibration
src/model/markups.ts       saved Markups views, columns and grouping helpers
src/model/symbols/        symbol types, categories, sign and schematic catalogues, lookup and render plan
src/model/symbols/schematic/ stroke-only schematic symbol library, split by category
src/model/symbols/signs/  one facility-sign artwork module per category prefix
src/model/symbolTag.ts     free-text symbol tag offsets shared by canvas and PDF
src/model/richText.ts      rich text runs, wrapping, selection formatting and fallbacks
src/model/symbolPaths.ts   shared SVG path parsing and transforms for symbol artwork
src/state/store.ts         compatibility facade over the project, session, page and taxonomy stores
src/state/projectStore.ts  project data, history, dirty flag, gestures and undo/redo
src/state/sessionStore.ts  UI, tool and selection state
src/state/projectPages.ts  page, document and source-storage actions; explicit boundaries and undoable reorder/insert
src/state/projectTaxonomy.ts category, default-category and quantity-setting actions
src/state/history.ts       adaptive undo-history limits from the serialized snapshot size
src/state/snapshot.ts      undo-history text without image payloads, one plain stringify per snapshot
src/state/snapshotHistory.ts undo/redo stacks, cached current text, gesture snapshot and payload cache
src/state/autosave.ts      IndexedDB recovery store with legacy localStorage fallback
src/pdf/pdfRenderer.ts     PDF.js lifecycle and progressive page rendering
src/pdf/thumbnails.ts      on-demand, cached page previews for the Pages panel
src/pdf/pdfExport.ts       flattened vector PDF export entry point and page orchestration
src/pdf/export/            options, page crop, fonts, images, geometry, labels, legend
src/pdf/export/ocg.ts      optional-content groups for exported project layers
src/pdf/export/annotations.ts review-only standard PDF annotation dictionaries
src/pdf/export/items/      measurement, shapes, text, symbols, counts, annotations and dispatch
src/pdf/reportPdf.ts       print-friendly A4 quantity report
src/pdf/comparePdf.ts      side-by-side comparison PDF with visuals and diff tables
src/report/                pure report model, shared table rows, CSV and XLSX serialization
src/ui/                    shell, top menu, sidebar, page/layer lists, inspector, dialogs, status bar
src/styles/tokens.css      theme token contract, semantic aliases and the shared fixed dark dialog ramp (#556)
src/styles/themes/         steel default, medium-grey, light-green, light-grey, dark-grey, navy and slate palettes plus chrome overrides (jade and graphite files remain dormant)
src/theme/theme.ts         theme preference resolution, application and System-mode watching
public/boot-theme.js       CSP-safe pre-paint theme bootstrap
src/styles/base.css        reset, typography and shared utilities
src/styles/shell.css       top bar, docks, symbol library, canvas and welcome
src/styles/rail.css        expandable tool rail and its two-column layout
src/styles/panels.css      inspector, layers, pages, status bar and popover menu
src/styles/inspector.css   Properties inspector: sticky selection header, layer strip, grouped sections and danger zone
src/styles/listDrag.css    shared row-drag insertion line and held-row state
src/styles/dialogs.css     dialogs, menus, forms, quantities and preferences
src/styles/dialogSurfaces.css drawing export summary and Order quantity surfaces split out of dialogs.css
src/styles/projectImport.css project page import picker and source-document groups
src/styles/markups.css     Markups panel, revision compare and text search
src/styles/help.css        help dialog, search, TOC and image lightbox
src/styles/popovers.css    tool flyouts and measurement options
src/styles/helpTip.css     contextual (?) help trigger and popup (#568)
src/styles/reference.css   reference page navigation and follow-primary control
src/styles/status.css      status, storage and welcome details
src/styles/responsive.css  laptop widths and high OS scaling
src/ui/contextBar.ts       tool-specific context bar, drawing target layer and measurement summary
src/ui/editSafeRender.ts   shell render scheduling: background deferral, focus restore and render coalescing
src/ui/editFieldSnapshot.ts focused-field snapshot, rebuild match and value/caret/scroll restore
src/ui/inspector.ts        Properties header, active-layer and selection sections
src/ui/selectionInspector.ts selection Properties dispatcher
src/ui/inspector/         selection summary, measurement, image, symbol, drawing, style and item actions
src/ui/selectionMenu.ts    shared item context menu for canvas, layers and Markups
src/ui/selectionMenuTakeoff.ts takeoff submenu state and builder for the shared item context menu
src/ui/markupsPanel.ts     Markups public surface
src/ui/markups/            Markups state, view favourites, grouping, rows, takeoff bulk bar and virtualised panel
src/ui/layerList.ts        Layers panel wiring: toolbar, expansion controls, bulk bar and row loop
src/ui/layers/             layer filter and tree rows, layer row builder, bulk actions, menu, view state and tree-move wiring
src/ui/layerAction.ts      shared row icon button for Layers and Markups
src/ui/symbolLibrary.ts    searchable Signs/Schematic symbol library and recent symbols
src/ui/duplicatePageDialog.ts page name, scale and markup duplication options
src/ui/itemIcon.ts         icon lookup shared by Layers and Markups
src/ui/symbolColor.ts      shared schematic symbol colour: row icon colour and the Properties colour field
src/ui/shortcuts.json      single source for tool and application shortcuts
src/ui/shortcuts.ts        typed shortcut maps and platform formatting
src/ui/toolDefs.ts         tool metadata, shared rail families and last-used family member
src/ui/flyoutHost.ts        shared flyout mount, positioning, focus, keyboard and long-press gesture
src/ui/toolFlyouts.ts      click/long-press/right-click variant, family and measurement panels
src/ui/variantRow.ts        shared icon + label row for the tool flyouts and the measurement shape options
src/ui/statusBar.ts        page scale menu, cursor position and layer status
src/ui/splitView.ts        synchronized read-only reference pane, comparison mode and divider
src/ui/referencePane.ts    reference source selector, name and Open/Close controls
src/ui/comparePanel.ts     revision summary, filters, difference list and controls
src/ui/searchPanel.ts      floating full-text search field, progress and result list
src/ui/welcome.ts          empty-project welcome screen and recent files
src/ui/pageImportDialog.ts page picker with previews for PDF/TIF import
src/ui/topMenu.ts          menu-bar assembly, open/close state and keyboard navigation
src/ui/menus/fileMenu.ts   grouped File menu: project, import, compare, share, export, maintenance
src/ui/menus/menuItems.ts  shared menu item types and action/separator factories
src/ui/helpDialog.ts       bundled Markdown help, search, table of contents and image lightbox
src/ui/settingsDialog.ts   settings dialog orchestrator
src/ui/settings/           project, storage, metadata, scale, units, labels, display and stamps sections
src/source/sourceStatus.ts source drawing existence, size and checksum monitor
src/features/sourceStorage/  reference/managed source modes, managed copies, consolidation, relinking and the source-changed banner
src/io/projectFile/sourceStorage.ts schema 24 → 25 migration to explicit reference storage
src/app/sourceStorageHost.ts source-storage controller wiring and renderer replacement
src-tauri/src/source_copy.rs verified managed copy, source hash and folder checksum search
src-tauri/src/derived_cache.rs verified derived-PDF cache write in `<project>.derived/`
src-tauri/src/package_limits.rs package output cap and destination free-space check before a write
src-tauri/src/temp_cleanup.rs stale temporary naming, age/process guard and the post-load cleanup command
src-tauri/src/source_cleanup.rs managed-copy folder inventory and guarded single-file deletion
src-tauri/src/conflicted_copy.rs strict conflicted-copy discovery and single-file delete guards
src/help/markdown.ts       safe Markdown renderer for bundled help
src/help/content.ts        raw imports of the user guide, workflows and shortcuts
src/help/images.ts         bundled screenshot URLs for the help dialog
src/io/projectFile/       schema normalization, migration, serialization, relative paths
src/io/projectFile/derivedPdf.ts schema 26 → 27 TIF derived-PDF marker, untrusted pre-27 markers and the renderable-source check
src/io/projectFile/report.ts load-report counts for dropped and repaired data
src/io/writeGuard.ts       source-path protection shared by all saves and exports
src/io/imageIngest.ts      PNG/JPEG validation, downscaling, embedded data URLs
src/io/tiff.ts             TIFF IFD parsing, DPI, orientation, strip and tile layout
src/io/tiffImport.ts       CCITT and JPEG passthrough, tiled and decoded raster to PDF
src/io/tiff/decode.ts      page validation, strip/region dispatch and PDF-ready samples
src/io/tiff/tiles.ts       tile grid composition into page bands with cropped edge tiles
src/io/tiff/jpeg.ts        JPEG-in-TIFF validation, JPEGTables composition, DCTDecode mapping
src/io/tiff/packbits.ts    PackBits strip decoding
src/io/tiff/lzw.ts         TIFF LZW strip decoding
src/io/tiff/deflate.ts     bounded Deflate strip decoding
src/io/tiff/predictor.ts   horizontal differencing (predictor 2)
src/model/documents.ts     source-document page math, included-page lists and import maps
src/model/pages.ts         PageId, PageRecord and every page resolver
src/model/pageList.ts      page insert/reorder/delete/duplicate rules and page-removal layer keeps
src/features/pageModel/    source replacement, page-scoped layers and import mapping
src/features/layerTree/    layer tree rows, inherited state, drag/keyboard nesting, subtree duplicate, deletion plan and page-removal keep rules
src/features/saveIntegrity/backupController.ts backup listing, restore-as-copy, explicit replace and delete
src/features/saveIntegrity/backupManagerModel.ts pure backup selection and origin-warning rules
src/features/saveIntegrity/backupManagerUi.ts backup history, restore, replace and delete dialog
src/features/saveIntegrity/restoreLinks.ts pure resolution of a restored backup's relative drawing links
src/features/saveIntegrity/restoreUi.ts unresolved-drawing report with the explicit locate action
src/features/saveIntegrity/compare.ts read-only conflict comparison summary
src/io/projectFile/pages.ts schema 23 → 24 page migration and page normalization
src/model/metadata.ts      optional report metadata and logo reference normalization
src/model/annotations.ts   callout, stamp, delta, and cloud-label layout
src/model/cloud.ts         revision-cloud bezier geometry
src/model/stamps.ts        stamp preset normalization and defaults
src/io/stampDefaults.ts    global stamp presets for new projects
src/io/layerDefaults.ts    local default colours for new measurement and drawing layers
src/io/platform.ts         Tauri/browser file I/O, dialogs, recents, hashing entry point
src/io/platformError.ts    structured Rust command error codes to localized messages
src-tauri/src/mail_send.rs  app-cache mail-outbox attachment, ten-file prune, path guard and the compose/reveal commands
src-tauri/src/mail_launch.rs per-OS mail/reveal launch plans, argument-array commands and the Windows Simple MAPI call
src-tauri/src/print_sheet.rs app-cache print-outbox, per-OS PDF-reader handoff and the Windows association check
src-tauri/src/pdf_outbox.rs shared safe PDF leaf name and retention prune for the mail and print outboxes
src-tauri/src/commands.rs  atomic file replacement, canonical source-path checks, structured command errors and Tauri file commands
src-tauri/src/package/     streaming ZIP package create/inspect/extract, manifest checks, limits and staged extraction
docs/user-guide.md         in-app user guide
docs/workflows.md          role-based workflows for site work and procurement
docs/shortcuts.md          in-app shortcut reference
docs/screenshots/          versioned screenshots and capture manifest
docs/reliability-checklist.md advisory diff-triggered checklist with real incident/issue links
docs/evals/                real-task evaluation pack, hashed fixtures and Phase B metrics/pilot report
tests/                     model, project-file, hit-test, selection, TIFF, PDF, Markdown, help image, demo project, canvas geometry, canvas pointer and autosave tests
tests/robustness/          seeded page/save sequences, competing saves, the schema 1–34 migration corpus and source-storage gates
fixtures/legacy/           committed project fixtures for every supported schema
fixtures/tiff/             small G4/LZW/PackBits/Deflate and colour TIFF fixtures for the reader and codec tests
scripts/plan-geometry.mjs  shared geometry for the industrial sample set
scripts/make-industrial-fixture.mjs reproducible three-sheet industrial PDF generator
scripts/make-fixture.mjs   legacy A4 sample generator
scripts/make-demo-project.mjs deterministic documentation demo project
scripts/make-legacy-fixtures.mjs generator for the schema 1–34 migration corpus
scripts/ui-harness.mjs     shared Playwright server, demo project and UI helpers
scripts/smoke-ui.mjs       Playwright smoke test for open, measure, help and save
scripts/canvas-regression.mjs pointer-level canvas gesture regressions
scripts/benchmark-history.mjs synthetic undo/history benchmark
scripts/benchmark-large-project.mjs reference-project benchmark CLI (prints measurements)
scripts/bench-large-run.mjs reusable large-project benchmark runner and profile shape
scripts/performance-budget-rules.mjs pure reference-project budgets, profiles and pass/fail rules
scripts/check-performance-budget.mjs CI budget gate over the reference project
scripts/accessibility-rules.mjs pure axe impact, touch-target and UI-scale gate rules
scripts/accessibility-check.mjs axe gate for the shell, six dialogs and the custom-fields inspector section
scripts/touch-target-check.mjs coarse-pointer 24 × 24 control gate
scripts/ui-scale-check.mjs 100/150/200 % shell, menu and dialog layout gate
scripts/symbol-catalog.mjs generated standalone schematic symbol review catalogue
scripts/capture-docs.mjs   capture runner: docs/screenshots, or a temp folder for the dry run; `--locale sv` captures docs/screenshots/sv and merges manifest.locales.sv
scripts/capture-docs-shots.mjs screenshot title, alt text and description catalogue
scripts/docs-capture-flow.mjs the ordered screenshot steps and every UI locator they need
scripts/docs-capture-labels.mjs per-locale capture accessible names resolved from the i18n catalogs (en default, sv for the Swedish set)
scripts/docs-capture-photo.mjs synthetic inspection photo for the embedded-image screenshot
scripts/check-docs.mjs     documentation link, image, anchor, schema and shortcut-table checks
scripts/shortcut-catalogue.mjs documented shortcut rows and the codes a table may quote
scripts/shortcut-docs.mjs  pure shortcut-table rules for docs/shortcuts.md and README.md
scripts/check-file-budgets.mjs blocking line budget for frontend and Rust source files
scripts/file-budget-rules.mjs pure budget scope, exception and --update rules
scripts/check-module-boundaries.mjs foundation feature index, deep-import and Rust command-cap guard
scripts/check-cycles.mjs   runtime import-cycle gate over src
scripts/check-cycles.d.mts declaration for the cycle-gate pure exports
scripts/gate-steps.mjs     shared local/full/CI gate step catalogue, channels and browser shard definitions
scripts/gate-parity.mjs    pure local/full/CI channel and shard parity checks
scripts/gate-runner.mjs    bounded parallel/exclusive gate executor and summary formatter
scripts/check-local.mjs    check:local/check:full CLI over the gate catalogue
scripts/run-gate.mjs       CI/generic gate channel and single-step CLI
scripts/ci-change-classes.mjs ui/rust/schema changed-file classification for CI
scripts/ci-frontend-aggregate.mjs always-reporting frontend check aggregator rules and CLI
scripts/affected-rules.mjs pure changed-file classification for check:affected
scripts/check-affected.mjs check:affected CLI (base ref + working tree, conservative fallback)
scripts/workflow-metrics-rules.mjs pure workflow-metrics parsers and aggregation
scripts/workflow-metrics.mjs read-only workflow-metrics CLI and baseline collector
scripts/verification-evidence.mjs self-contained PR/commit verification-evidence parser and CI check
scripts/reliability-checklist.mjs audit advisory diff-triggered reliability checklist from real incidents
scripts/eval-pack.mjs validator and runner helpers for the docs/evals task pack
scripts/agent-shell-parse.mjs fail-closed shell parser (chains, subshells, env prefixes, base64-like encodings)
scripts/agent-shell-common.mjs shared path, environment, redirection and branch rules for the shell guard
scripts/agent-shell-git-commands.mjs, scripts/agent-shell-git-options.mjs Git allowlist and .git/config/force-push/worktree rules
scripts/agent-shell-commands.mjs npm/npx/node/cargo/export/cd command validators
scripts/agent-shell-gh.mjs gh view/create/comment/merge/auth token and path validators
scripts/agent-shell-policy.mjs role-aware shell policy, permission-event and pre-execution decisions
scripts/agent-git-hardening.mjs --no-pager/fsmonitor/bareRepository/hooks Git hardening and config audit
scripts/agent-git.mjs hardened role-selectable Git wrapper enforcing the same allowlist
scripts/agent-git-cli.mjs shared agent-git CLI parsing and role-claim consistency checks
scripts/agent-sandbox.mjs single-worktree restricted-network container invocation
.opencode/plugins/agent-shell-guard.js OpenCode 2.1.4 permission/shell pre-execution hook
sandbox/agent/Dockerfile reproducible agent sandbox image (no credentials, unprivileged)
tests/agentShellGuard.test.ts attack/normal command corpora and parser/hook/role tests
tests/agentSecurityPolicy.test.ts role/config pin, protected-path, secret-drift, Git-hardening and sandbox tests
docs/agent-security.md agent identities, allowlist/hook, Git hardening, sandbox and human settings checklist
scripts/check-write-sites.mjs ratchet for inline project writes inside store.mutate closures
scripts/write-site-rules.mjs pure write-site analyzer and budget rules
write-sites.json          reviewed per-file inline-write baseline (currently store.ts only)
scripts/rust-module-rules.mjs pure Rust command cap and module-declaration rules
scripts/check-security-policy.mjs CSP, capability, worker and smoke-command policy guard
scripts/check-action-pins.mjs 40-character SHA pins for every workflow `uses:` reference
scripts/check-dependencies.mjs dependency and advisory gate runner
scripts/dependency-gate.mjs pure audit parsing, allowlist and threshold rules
scripts/check-versions.mjs   app-version agreement across the four version fields
scripts/verify-macos-bundle.mjs macOS release job: DMG mount, universal binary, bundle identity and hashes
scripts/verify-release-checksums.mjs merged SHA256SUMS.txt check against every downloaded artifact
scripts/release-artifact-rules.mjs pure lipo, Info.plist, bundle and checksum rules for the release artifacts
scripts/csp-regression.mjs  browser CSP, PDF worker and OCR worker regression
security/policy.json       machine-checked CSP and capability justification
security/dependency-allowlist.json reviewed npm and Rust advisory exceptions with reasons and expiry
docs/security-policy.md    desktop security policy and how to change it
src-tauri/src/smoke.rs     debug-only packaged smoke-test commands
src/model/pathText.ts      shared absolute-path sanitizer for diagnostics and error copies
scripts/docs-fingerprint.mjs UI fingerprint for screenshot staleness checks
scripts/build-site.mjs     builds site-dist from site/, icons, screenshots and release metadata
scripts/check-site.mjs     link, asset, language parity, release and SEO checks for the built site
scripts/capture-site-shots.mjs Playwright capture of the website's per-language marketing screenshots
site/                      bilingual landing page and feature tour; English at /, Swedish at /sv/
site/features/index.html   English feature tour
site/sv/funktioner/index.html Swedish feature tour
site/guides/index.html     guide index; English guides under /guides/, Swedish under /sv/guider/
site/guides/*/index.html   one guide per task, paired with sv/guider/<slug>/
site/release.json          displayed release version, date, notes URL and download asset URLs
.github/workflows/pages.yml GitHub Pages build and deploy
```

When adding a language, add `src/i18n/locales/<id>.json` and one entry in `src/i18n/registry.ts`, then run `npm run i18n:types` and `npm run i18n:report`. English must stay complete. New user-facing strings go in `en.json` and the matching catalogs, never as hard-coded UI text.

### UI text and the i18n gate

- Every user-facing string goes through `t()` with a key in `en.json` and the matching catalogs. Use `translate(locale, key, params)` only for intentionally locale-specific lookups.
- `npm run check:i18n` scans every `src` directory except `src/i18n`. It fails on quoted multi-word prose, single-word literals assigned to `textContent`, `innerText`, `title`, `placeholder`, or `aria-label`/`title`/`placeholder`, text passed directly to `el(tag, class, text)` or `option(value, text)`, template literals with prose outside `${…}`, duplicate catalog keys, missing or extra keys, empty values, placeholder drift and invalid ICU.
- `src/i18n/hardcoded-baseline.json` must stay `{}`. Do not add exceptions there. Deliberately technical English (diagnostics, package-manifest validation, Markdown/XLSX internals, developer geometry errors) is excluded by file in `TEMPLATE_EXCLUDE_FILES` in `scripts/check-i18n.mjs` with a reason.
- The gate does not scan Rust (`src-tauri`), the `index.html` boot fallback, or literal branches inside ternaries such as `cond ? "A" : "B"`; review those manually.
- A language change must relabel the open interface without a restart. Add new static chrome to `relabelShell()`/`relabelMenuBar()` or render it from `t()` on every update, and keep `document.documentElement.lang` in sync.

New logic goes in a module. `App.ts`, `CanvasView.ts` and `itemRenderer.ts` are wiring and dispatch points; `npm run check:file-budgets` blocks growth in the frontend and the Rust shell and is ratcheted down with every extraction. See ADR 0008 and `docs/plan/0.20-refactor.md`.

When adding a project field, update `src/model/types.ts`, the normalizer in `src/io/projectFile/`, serialization/migration tests, and `README.md`.

When adding a layer or item operation, put lock and visibility semantics in `src/model/commands.ts` and keep the App, canvas, layer list, inspector and export call sites aligned.

## Testing and fixtures

- `npm test -- --run` runs the Vitest suite, including viewport math, revision matching, text search, OCR conversion, XLSX package generation and project-package manifest, checksum and path rules.
- `npm run test:robustness` runs only `tests/robustness/`: seeded page-identity sequences, competing saves, the schema 1–34 migration corpus and source-storage gates. The normal suite includes these files; CI runs the focused command as a named step.
- `fixtures/legacy/` is the committed migration corpus, one fixture per schema 1–34. Regenerate schemas 1–22, `schema-23-full` through `schema-34` with `node scripts/make-legacy-fixtures.mjs`; keep the original `schema-23.gridscalr` and `schema-24.gridscalr` for the focused migration tests.
- `npm run test:ui` runs the Playwright smoke test against the browser fallback, including the desktop-only package menu state.
- `npm run test:import` drives the project page import through the browser fallback: thumbnail picker, page-scoped layers, undo, redo and source-file immutability.
- `npm run test:visual` compares five stable shell and dialog screens against the committed baselines in `tests/visual/` using the bundled Liberation Sans font; failures write actual and diff images to `visual-regression-failures/`. See `docs/testing.md` for tolerance, baseline updates and the manual visual checklist.
- `tests/fuzz.test.ts` runs deterministic, seeded fuzzing for project JSON, package manifests, archive names and document paths.
- The CI `desktop` job runs `cargo test --lib` on Ubuntu, Windows and macOS, builds the Tauri shell there and runs the packaged app with `--smoke-test <dir>`. The app opens its bundled demo, loads the first PDF page through the PDF.js worker, runs the bundled OCR worker, saves to the directory, reopens it, checks the unsaved-changes prompt and exits 0/1 with `result.json`. Use the same flag locally against `src-tauri/target/debug/gridscalr` (prefix with `xvfb-run -a` on headless Linux).
- `npm run test:canvas` runs pointer-level canvas regressions for draw, resize, rotate, text, hidden/locked items, crop and split view.
- `npm run test:count` drives the count workflow through Project settings, custom type creation, placement, pieces per object, Markups count-type filtering, quantities and presets.
- `npm run test:touch` covers two-finger pan, pinch zoom and one-finger count placement in Chromium.
- `npm run test:csp` opens the demo in the browser fallback, checks the single dev policy, starts the real Tesseract worker, and proves a blob worker inherits the policy and cannot fetch a remote origin.
- `npm run check:security` compares the shipped CSP and capabilities with the reasoned record in `security/policy.json`, rejects a second page policy and inline styles, and verifies the debug-only smoke commands and worker bootstraps. See `docs/security-policy.md`.
- `npm run check:modules` enforces the foundation feature `index.ts` surfaces and the Rust command cap in `rust-commands.json`; `tests/rustModuleRules.test.ts` proves the cap, the stale exception and the undeclared-module cases.
- `npm run check:cycles` follows value imports and value re-exports across `src` and fails on any runtime import cycle; type-only cycles are ignored. `tests/cycleGate.test.ts` proves the parser, the directory-index resolution and the live-repository baseline.
- `npm run check:actions` requires every remote `uses:` reference in `.github/workflows` to be a full 40-character commit SHA with a `# <version>` comment, so a moved tag cannot change the release build. `tests/actionPins.test.ts` proves the tag, branch, short-SHA and missing-comment failures. The bump procedure is in `docs/releasing.md`.
- `npm run check:affected` maps changed files (against a base ref plus staged, unstaged and untracked files) to focused suites: UI to browser suites, save/page/source to `tests/robustness/`, Rust to `cargo fmt --check`/`cargo check`/`cargo test --lib`, visual/docs-capture to `test:visual` and the docs-capture dry run. Unknown, global, config, shared and failed-diff inputs fall back conservatively to every focused suite. `tests/affectedRules.test.ts` proves the mapping, base-ref/working-tree collection and conservative fallback.
- `tests/invariantProperties.test.ts` adds deterministic property/differential tests for three critical invariant areas: schema 1-34 migration determinism/round-trip/idempotence with the committed fixtures, geometry/units/quantity values against an independent seeded oracle, and byte-identical repeated flat/OCG PDF exports. `tests/verificationEvidence.test.ts` proves complete/missing/`none` evidence parsing, observe/off/enforce modes, the PR template field and base-commit CI wiring; `tests/reliabilityChecklist.test.ts` proves known triggers, the no-trigger case, advisory formatting and real incident links. `tests/evalPack.test.ts` validates the six-task `docs/evals/tasks.json` pack, fixture hashes, offline CLI and no secret/private-path content.
- `tests/agentShellGuard.test.ts` runs the attack and normal command corpora through the pure shell parser/policy and checks role separation, chains, subshells, env prefixes, base64-like encodings and the plugin wiring; `tests/agentShellSecurityRegression.test.ts` covers Git option/secret-path hardening, full-command `tool.execute.before` enforcement, `gh auth status` token exposure, role-selectable `agent-git`, and merged-config alignment; `tests/agentSecurityPolicy.test.ts` and `tests/agentSecurityHardening.test.ts` prove the OpenCode allowlist/policies, model pin and no-subagent-depth drift, protected Meta-path intent, CODEOWNERS coverage, no secret-shaped strings, plugin loading, Git hardening, worktree force-removal blocking and sandbox arguments.
- `tests/gateSteps.test.ts` proves the shared gate catalogue, local/full/CI channel and shard parity (a step missing from any side fails), isolated `test:a11y` and two grouped browser shards, one coverage run and one `tsc --noEmit` per lane, ordered dependencies, bounded concurrency, fail-fast and non-fail-fast scheduling, exclusive full steps and the CI workflow wiring. `tests/ciWorkflow.test.ts` parses `.github/workflows/ci.yml` with `yaml` and proves the required job names, the always-running frontend aggregator (only the unconditional `if: always()` gate, no docs/draft skip condition) over every frontend job, shard `needs`, the isolated a11y shard, one coverage run, no manual step drift, the aggregator fail/allow decision rules and the macOS main/`desktop-build`/schema conditions. `npm run lint` includes `scripts/`.
- `npm run workflow:metrics` collects read-only CI/PR workflow metrics (`--input` reads a local fixture without network or secrets); `tests/workflowMetrics.test.ts` proves the deterministic parsers and aggregation, including explicit unavailable local-only fields. The baseline is recorded in `docs/plan/agent-workflow-handover.md`.
- The `Review verdict` CI job runs `scripts/review-verdict.mjs` from the base commit on `pull_request` and `merge_group` events. It requires a `<!-- gridscalr-review -->` PR comment whose `Reviewed-commit` is the current head SHA, whose `Verdict` is `pass` or `pass-with-findings`, and whose `Open P1/P2` is `none`; the latest marked comment wins. It is in observe mode until the repository variable `REVIEW_VERDICT_ENFORCE=true`; `tests/reviewVerdict.test.ts` proves valid, stale, fail, missing, wrong-SHA, open-P1/P2 and latest-wins cases.
- The `Verification evidence` CI job runs `scripts/verification-evidence.mjs` from the base commit on `pull_request` and `merge_group` with no path filter. It parses the PR body/head commit message evidence lines, defaults to observe (`VERIFICATION_EVIDENCE_MODE` unset), supports `off` and fail-closed `enforce`, and is not a required check yet. The exact human step to enforce later is `gh variable set VERIFICATION_EVIDENCE_MODE --body enforce --repo MajorJohnDoe/gridscalr` and adding `Verification evidence` as a required check. The `Reliability checklist` job prints advisory rows from `scripts/reliability-checklist.mjs` (also base-commit loaded); escalation after three failed fix attempts is documented in this file and `docs/plan/conductor-prompt.md`.
- The `verify` skill lives in `.opencode/skills/verify/SKILL.md` and is listed in `.opencode/skills/README.md`; `docs/evals/` holds the real-task eval suite and `docs/evals/report.md` the Phase B metrics, pilot limitations and decisions.
- `npm run check:dependencies` runs `npm audit` and `cargo audit` and applies the reviewed `security/dependency-allowlist.json`; it fails on a new moderate-or-higher advisory, an expired or stale entry and an unreadable audit report, and writes its summary and reports to CI. `tests/dependencyGate.test.ts` proves the threshold, acceptance, expiry and fail-closed rules with synthetic reports.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib` covers atomic saves and project-package create/inspect/extract, manifest checks, checksums, cancellation and ZIP limits. It runs on the Ubuntu `rust` job and on the strict Ubuntu/Windows `desktop` entries (plus the best-effort macOS job on `main`, the `desktop-build` label or a schema change); `src-tauri/src/path_guard_windows_tests.rs` adds the Windows-only cases (verbatim prefix, case-insensitive volume, trailing dot, drive-relative, UNC, junction).
- `npm run bench:history` runs the synthetic undo/history benchmark. Use `GRIDSCALR_BENCH_ITEMS=5000` for a larger project.
- `npm run test:a11y` runs the axe gate against the shell, the Project settings, Preferences, Quantities, Drawing export, Help and Custom fields dialogs and the custom-fields inspector section; serious and critical violations fail with no allowlist. `npm run test:touch-targets` asserts every visible control is at least 24 × 24 CSS px with an emulated coarse pointer, and `npm run test:ui-scale` checks the shell, menus and dialogs at 100, 150 and 200 % UI scale. The manual canvas and keyboard checklist is in `docs/testing.md`.
- `npm run check:performance` runs the large-project harness against the budgets in `docs/limitations.md`; the CI profile is 40 pages and 4 000 items, `GRIDSCALR_PERF_PROFILE=reference` is the documented 150-page project. A missing measurement fails. `scripts/performance-budget-rules.mjs` holds the numbers and `tests/performanceBudget.test.ts` pins them to the table.
- `npm run bench:large` builds the documented 150-page, 15,000-item reference project and reports mutation, serialization, page-switch and autosave timings. Budgets live in `docs/limitations.md`.
- `npm run format:check` verifies Prettier formatting for source, tests and scripts. Use `npm run format` to apply it.
- `npm run check:i18n` validates catalog keys, duplicate keys, placeholders and ICU syntax, compares generated message types, and scans every `src` directory except `src/i18n` for hard-coded UI text, including single-word properties, `el()`/`option()` text and template literals. The baseline is empty; keep it that way. Use `npm run check:i18n -- --update` only when retiring a deliberate migration entry.
- `npm run check:themes` checks that every palette defines the full token contract and meets the WCAG AA contrast targets for text and controls.
- `npm run theme:preview` captures the light and navy design previews under `docs/theme-preview/`; `public/boot-theme.js` applies the stored theme before first paint without an inline script.
- `npm run i18n:types` regenerates `src/i18n/types.generated.ts`; `npm run i18n:report` prints per-locale key coverage.
- `npm run check:docs` validates documentation links, anchors, images, tool coverage, schema references, screenshot freshness, and the shortcut tables. It compares the `tools` and `actions` maps in `src/ui/shortcuts.json` with `docs/shortcuts.md` and both README shortcut tables through `scripts/shortcut-catalogue.mjs`, so a renamed binding, a changed row or a stale documented code fails. `tests/shortcutDocs.test.ts` proves each failure. Set `GRIDSCALR_DOCS_STRICT=1` to turn stale screenshots into an error.
- `npm run docs:demo` regenerates `fixtures/demo-project.gridscalr`.
- `npx playwright install chromium` installs the browser once for `test:ui` and `docs:capture`.
- `npm run docs:capture` regenerates `docs/screenshots/` and its manifest with Playwright; `npm run docs:capture:sv` does the same for the Swedish set in `docs/screenshots/sv/` (merged into `manifest.json` under `locales.sv`, English entries untouched). Run them after a visible UI change. `npm run test:docs-capture` (and `:sv`) runs the same steps into a temporary folder and fails on a broken locator without touching the committed screenshots; CI runs both weekly, on demand and on a `docs-capture` label.
- `npm run site:build` copies `site/`, the app icon, all selected screenshots and `docs/social-preview.png` into `site-dist/`, injects `site/release.json`, and generates `sitemap.xml` and `robots.txt`; `npm run site:check` validates every page, release metadata, links and structured data. Preview it with `python3 -m http.server -d site-dist 8080`.
- `npm run site:capture` regenerates the marketing screenshots under `docs/screenshots/site/<locale>/` from the demo project with Playwright, in both languages, and writes WebP. They are separate from the in-app help screenshots and are never touched by `docs:capture`. Run it after a visible UI change that the website shows.
- `npm run fixture` regenerates `fixtures/industrial-plan.pdf` from `scripts/make-industrial-fixture.mjs`.
- The industrial sample has three A3 landscape pages: ground floor at 1:100, mezzanine at 1:50, and site plan at 1:400. Page 1 contains a 10.00 m calibration dimension.
- `npm run fixture:legacy` regenerates the older A4 `fixtures/sample-plan.pdf`; it is kept for the historical Milestone 3 checklist only.
- Browser-only development (`npm run dev`) is a UI fallback. Native file paths and recents require Tauri.
- Do not delete `tests/` fixtures or generated sample files without checking whether tests depend on them.

## Milestone status

- **Milestone 1:** complete — layers, target layer, per-item visibility/lock, multi-select, group move, bulk edits, clipboard, context menus.
- **Milestone 2A:** complete — categories, rooms, default category, schema v3 and migration, the count tool, deduction areas, quantities, and measurement bulk edits.
- **Milestone 2B:** complete — waste, rounding, order quantities, CSV and print-friendly quantity reports.
- **Milestone 3:** complete — 3A added quick areas, manual scale/lock, and markup snapping; 3B added the drawing export dialog, crop areas, and legend.
- **Milestone 4:** complete — embedded PNG/JPEG images, background/annotation modes, image handles, opacity/rotation, schema v5, and image-aware PDF export.
- **Milestone 5:** complete — TIF import as documents, lossless CCITT G3/G4 passthrough, multiple documents per project, append-only pages, schema v6.
- **0.4.1:** complete — Markups tool-rail button and `Ctrl/Cmd+L`, focused zoom to a selected markup, the dedicated Markups tint, and removal of the redundant local-only status.
- **0.5.0:** complete — configurable Markups columns, project-stored views, category/page/type/search filters, multi-level grouping with building/floor/room hierarchy, and page-location labels.
- **0.6.0:** complete — the built-in vector symbol library, category colour coding, rotation, inspection statuses, Markups symbol/status views and CSV fields. Current schema is v13.
- **0.6.1:** complete — all 52 built-in facilities symbols are redrawn as original classic sign plates with filled vector pictograms, category-coloured plates, a 24 pt default size and a white-ringed status badge. No schema change; the schema remains v13.
- **0.7.2:** complete — new application icon (measured area on a gridded plate), a regenerated demo project on schema 14, a public README, MIT license and third-party notices, and the community files. No schema change; the schema remains v14.
- **0.7.3:** complete — synchronized read-only split view, a shared quantity/markup row model, and a six-sheet XLSX quantity workbook. The documentation now reflects schema 16. No schema change; the schema remains v16.
- **0.7.1:** complete — the right panel gains **Properties** and **Project settings** buttons plus a restore tab when collapsed, the duplicate measurement units moved out of Properties, the layer explanation removed, and the redundant image and Canvas buttons removed from the context bar. Includes the 0.7.0 work: stamp and symbol corner resizing, schema 14 with optional `symbolSize` (missing means 24 pt), context-aware markup focus zoom, the page scale in the status bar, Created/Modified Markups columns with bulk actions, range selection, status/category/room context-menu actions, and the symbol library opened from the tool rail only.
- **0.8.0:** complete — session-only revision comparison with side-by-side and overlay views, a markup difference list, warnings and a comparison PDF. No schema change; the schema remains v16.
- **0.9.0:** complete — local PDF text-layer search with progress, snippets and canvas highlights. No schema change; the schema remains v16.
- **0.10.0:** complete — bundled English/Swedish OCR for scanned pages, stored as a rebuildable per-page index with schema 17, and merged into the existing search results.
- **0.11.0:** complete — radius, diameter and three-point arc measurements with labels, snapping, quantities, drawing export and schema 18.
- **0.12.0:** complete — angle, slope and volume measurements with their own quantity units, volume depth input, labels, drawing export and schema 19.
- **0.13.0:** complete — curve, angle and slope labels placed outside their geometry with leader lines; the reference pane gains same-page, revision and raw PDF drawing sources with a source selector, Open/Close controls, a projectless PDF reference scene and comparison PDF support without a markup diff. No schema change; the schema remains v19.
- **0.13.1:** complete — slope previews match the saved percentage-and-degree label, volume creation and double-click editing open a depth dialog, volume labels can lock inside their area, reference panes stay vertically level and the comparison panel can collapse to a Compare tab. No schema change; the schema remains v19.
- **0.13.2:** complete — Radius/Diameter/Arc and Angle/Slope share rail buttons with long-press/right-click family flyouts, Symbol gains a distinct sign icon, and new measurement layers default to signal red with local app-level layer colour defaults. No schema change; the schema remains v19.
- **0.13.3:** complete — release hardening adds Save/Discard/Cancel close handling, safe dialog focus, automatic Windows checksums, context-bar family switching, a reference-view menu state, clearer layer-default copy and the documented Tauri/GTK glib advisory. No schema change; the schema remains v19.
- **0.14.0:** complete — internal refactors extract the reference/comparison controller and canvas draft renderer, share the tool-flyout mount helper, add ESLint with type-aware CI linting and direct dialog/flyout/preview-colour tests, and record ADR 0001 for feature modules. No schema change; the schema remains v19.
- **0.14.1:** complete — OCR, PDF exports, XLSX and TIF import load on demand; production builds no longer ship source maps. No schema change; the schema remains v19.
- **0.15.0:** complete — custom project count types, pieces per count object and schema 20; the first feature module under `src/features/countTypes/`. Schema is v20.
- **0.16.0:** complete — count schedule with a quantity row per count type, Markups count-type column/filter/grouping, count legend glyphs and reusable count presets. Schema is v21.
- **0.16.1:** complete — two-finger touch pan and pinch zoom on both canvases, pen/palm priority and a long-press context menu, with one-finger drawing preserved. No schema change; the schema remains v21.
- **0.17.0:** complete — portable `.gridscalr.zip` packages, Windows/macOS/Linux release artifacts with one merged checksum file, safer atomic saving, app preferences separated from Project settings, local diagnostics with a rolling log and a persistent autosave warning, `.gridscalr` file association with single instance and window state, the app-drawn title row, project rename from settings and `F2`, bundled demo with quick start, the i18n foundation with System/English/Svenska, and packaged smoke tests on all three platforms. No schema change; the schema remains v21.
- **0.18.0:** complete (released 2026-11-04) — JSON catalogs and a locale registry, complete Swedish UI and reports, locale-aware numbers/dates and CSV modes, project metadata and report branding in schema 22, a Swedish quick start with explicit English fallback, and count-schedule wording aligned across the app, docs and site.
- **0.19.0:** complete (released 2026-11-06) — reviewed operation-card symbols with 119 schematic symbols, distinguishable check valves and a plain valve, single- and three-pole switches, downward safety-valve arrow, filled circulation-pump arrowhead, redrawn coils and page-scoped move-to-layer pickers. No schema change; the schema remains v23.
- **0.19.1:** complete (released 2026-11-06) — fixes the floor-heating symbol's arc paths that broke saving and PDF export in 0.19.0, keeps symbol tags upright when rotated, selects marquee items by geometry, scopes the target-layer picker to the page, points the circulation pump left, redraws the heat exchanger, adds the Special symbol-library tab for the I/O rail, enlarges symbol previews and lays drawing colours out in two rows. No schema change; the schema remains v23.
- **0.19.2:** complete (released 2026-11-06) — the I/O rail keeps the symbol library open, pipes and ducts draw freely on drawing pages while the 5 mm grid stays on operation-card sheets, Shift constrains line and pipe vertices while editing, colour swatches gain a working canvas eyedropper, and Rectangle and Ellipse share a menu with filled/outline and solid/dashed variants. Outline shapes are click-through inside. No schema change; the schema remains v23.
- **0.19.3:** complete (released 2026-11-07) — blank A3/A2 pages in the new-project and add-page flows, 37 additional schematic symbols (156 total), corrected valve stems, a left-pointing circulation pump, and the schematic symbol libraries split into category modules. No schema change; the schema remains v23.
- **0.20.0:** complete (released 2026-11-07) — large-project benchmark and budgets, virtualised Markups table, adaptive undo history, canvas viewport culling, serialised autosave, independent reference-page navigation, saved/source status in the shell, project-size reporting, recovery/recent-file controls and laptop-width layouts. No schema change; the schema remains v23.
- **0.21.0:** complete (released 2026-11-07) — PDF export, inline editor and App-flow module splits; light, grey and navy themes with System mode, a CSP-safe pre-paint bootstrap and theme contrast checks. No schema change; the schema remains v23.
- **0.22.0:** complete (released 2026-11-08) — Medium Gray as the default theme, Dark Gray/Dark Jade rename with preference migration, expandable two-column tool rail, Project settings categories, canonical colour handling and a redrawn rotary heat recovery symbol. No schema change; the schema remains v23.
- **0.22.4:** complete (released 2026-11-08) — Windows touchpad pinch-to-zoom via WebView2 pinch support, normalized wheel deltas and a touchpad-specific zoom sensitivity. No schema change; the schema remains v23.
- **Project page import:** complete — import pages from another project with thumbnails, partial imports, page-scoped layers and one-step undo (PR [#152](https://github.com/MajorJohnDoe/gridscalr/pull/152)). No schema change; the schema remains v23.
- **Foundation Phase 4:** complete — explicit reference and managed-copy source storage, verified copies in `<project>.drawings/`, **Consolidate drawings…**, **Use managed copy**, **Detach from source**, the source-changed banner with Reload/Use current/Relink/Copy into project, cloud and network import recommendations, and managed drawings included once in packages. Schema 25 adds `storage`, `originalPath` and `originalSha256`; schema 24 projects migrate to reference without moving a file. No app version bump.
- **Foundation Phase 5:** complete — shared `validateProject()` referential-integrity rules, a load report with dropped/repaired codes, pre-save validation and serialize → parse → write round-trip verification, the **Project doctor** with read-only open, explicit duplicate-ID/dangling-reference/stale-OCR repairs, repaired-copy save and path-free diagnostics, plus an import preflight and optional page provenance. Schema stays 25; provenance is additive and optional. No app version bump.
- **Foundation Phase 6:** complete — opt-in PDF optional-content-group export for visible project layers, opt-in review-only standard PDF annotations, a real read-only **Compare with disk version** in the save conflict dialog using the revision comparison engine, and **Share project package…** as the single share action with managed drawings included once. Flattened PDF stays the deterministic default. No schema change; the schema remains 25. No app version bump.
- **0.25.0:** complete (released 2026-11-12) — Pages and workspace: page drag-and-drop and keyboard reorder, PDF/TIF drop on the Pages panel, undoable reorder and insert, page status badges and filters, the page context menu, one shared Pages/Layers/Markups interaction model, import provenance, doctor source availability with explicit managed-copy cleanup and a repair preview, layer hierarchy in schema 26 with the Layers panel tree and nested optional-content export, TIF **Replace source…** with raw-byte provenance hashes, extra TIF codecs, relink in the import preflight, and the Rust source-budget and model-boundary gates. See `docs/release-notes/0.25.0.md` and `docs/plan/0.25-handover.md`.
- **0.26.0:** complete (released 2026-11-12) — Panels and demo: page-scoped Layers sections with per-section add/bulk actions and visible selection, drag anywhere including the colour swatch, search that reveals matching items, a flat Pages list with source lines, page numbers, a **Mall** badge and tab view options (group by source, source line, page numbers), Preferences section cards with an always-visible scrollbar, the autosave focus fix, deterministic PDF export metadata, and an operation card demo page. Schema stays 26; see `docs/release-notes/0.26.0.md`.
- **0.27.0:** complete (released 2026-11-13) — Limits, lifecycle and tooling safety: package and managed-copy write caps with a free-space check, stale-temporary cleanup, explicit **Remove unused drawings…** in the project doctor, managed-copy replacement hygiene, Windows Rust path tests and a write-guard fix, SHA-pinned actions with `check:actions`, shortcut-table and docs-capture gates, the Rust command cap and the schematics `index.ts`, edit-safe shell rendering, a source check that no longer emits a synthetic save, themed Layers/Mätlager surfaces with Medium Grey unchanged, and ADR 0015/0016 for colour-scan storage and OCG shape. Schema stays 26; see `docs/release-notes/0.27.0.md`.
- **0.28.0:** complete (released 2026-11-15) — the release candidate for 1.0.0: schema 27 stores a colour TIF scan as a reference with a rebuildable `<project>.derived/` cache (measured 79.19 MiB → 0.01 MiB project JSON, 59.39 MiB cache, 160 MiB warning budget), the OCG export writes the ISO nested-array form, the import preflight **Relink…** is reachable from the picker, the accessibility/touch-target/UI-scale/performance gates run in CI, Light Green contrast is fixed, the macOS artifact is verified automatically in CI, and `glib 0.18.5` is accepted until 2027-02-15 pending the Tauri 3/GTK4 migration. Schema 27 was the 0.28 release candidate, not a permanent freeze: 1.0 is deferred and schema 28 continued the development line. See `docs/release-notes/0.28.0.md` and `docs/plan/0.28-handover.md`.
- **Drift Slice 1:** complete (released 0.29.0 on 2026-11-16) — schema 28 foundation, custom fields and field sets, the space register with derived areas, the schedule engine and Summary tab, placed schedule tables with drawing-PDF output, and the schedule CSV round-trip. Migration 27 → 28, integrity rules, the schema 1–28 corpus and `fixtures/legacy/schema-28.gridscalr`. See `docs/plan/slice-1-handover.md` and `docs/release-notes/0.29.0.md`.
- **0.30.0:** complete (released 2026-11-20) — takeoff interaction and dialog windows: pointer-based row reordering for pages, layers and builder columns (Windows 11 fix), measurement settings and the page-scoped target layer in the measurement flyout, movable non-modal dialogs (ADR 0017) with id-based confirmation revalidation, Save/Duplicate/Delete in the takeoff table builder header, and the banded placed takeoff table shared by canvas and PDF. No schema change; schema stays 28. See `docs/release-notes/0.30.0.md` and `docs/plan/takeoff-improvements-handover.md`.
- **Verktygslådan (Tool Chest), phase 1 core:** schema 30 foundation on `feat/verktygsladan-phase1` (epic #572, issue #573, ADR 0018) — project tool sets (`toolChest`) and optional item `dynamicText`, a deterministic 29 → 30 migration, schema 1–30 corpus and `fixtures/legacy/schema-30.gridscalr`, two homes with independent copies and `copiedFrom`, takeoff-template reference tiles added from **Save as template…**, per-set `.gridscalr-tools` export/import, package opt-in and the docked panel with `Ctrl+Alt+T`. No built-in demo set or pinned template collection; no image tools (Phase 2), no version bump.
- **Verktygslådan (Tool Chest), phase 2A resources foundation:** schema 31 on `feat/verktygsladan-phase2a` (epic #572, issue #577, ADR 0019) — Phase 2 tool types and payload snapshots (`image`, `svg`, `fieldSet`, `selection`), content-addressed project assets (`kind`, `sha256`, normalized SVG artwork), deterministic 30 → 31 migration that adds nothing, schema 1–31 corpus and `fixtures/legacy/schema-31.gridscalr`, IndexedDB computer library with transactional localStorage v1 migration/fallback and repository port, resource budgets/dedup/GC and thumbnail LRU cache, `.gridscalr-tools` version 2 with resources, package resource estimates/warnings, and the localized manager **Storage** view. Image/SVG/field-set/composition user-facing flows remain 2B–2E; no version bump.
- **SVG compatibility hardening, phase 6 (clipPath):** schema 32 on `feat/svg-clip-path` (epic #595, issue #601, ADR 0020) — local `<defs><clipPath>` definitions and `clip-path="url(#id)"`/`none` references sanitized into deterministic normalized clip data with `userSpaceOnUse` units, safe clip shapes/groups/transforms, inherited `clip-rule`, id/cycle/reference checks and shared artwork budgets; deterministic 31 → 32 migration that adds nothing, schema 1–32 corpus and `fixtures/legacy/schema-32.gridscalr`; shared scene clipping on canvas, PNG composition, thumbnails, ghost preview and true-vector PDF export, with missing/invalid/empty clip data drawing nothing. `<mask>` stays rejected and deferred to backlog #602; no external SVG fixtures and no version bump.
- **Verktygslådan (Tool Chest), manager redesign:** schema 34 on `feat/toolchest-manager-redesign` (epic #572, issue #624) — additive ordered subgroups (`ToolSet.groups`) and optional tool membership (`ToolChestTool.groupId`), deterministic 33 → 34 migration that adds nothing, schema 1–34 corpus and `fixtures/legacy/schema-34.gridscalr`, duplicate/missing/cross-set group references reported and preserved for the doctor with explicit repairs, shared workspace dialog shell from `docs/dialog-guidelines.md` with `--dialog-side`/`--dialog-local` theme roles, filter-tree library with subgroup CRUD, gallery/table views, inspector, move/copy dialog, drag/drop with floating move/copy hint and existing SVG/image/raw-fallback intake, and updated exchange/package/storage/help tabs. No version bump.
- **Simplified takeoff test build (Guide 3), phase 1:** schema 29 foundation on the `feat/simplified-takeoff` test branch (epic #545, not merged) — stored takeoff templates (`takeoffTemplates[]`, snapshot format version 1) and the per-item `excludedFromTakeoff` flag behind one model predicate consumed by quantities, schedules, summary cards and space areas; deterministic 28 → 29 migration, schema 1–29 corpus and `fixtures/legacy/schema-29.gridscalr`. No app version bump and no UI in this phase.
- **Raw SVG fallback, phase 1:** schema 33 additive explicit `rawSvg` asset/resource kind (epic #610, issue #612, ADR 0021) — bounded opaque base64 raw SVG source data URLs keyed by decoded-byte SHA-256 with trusted width/height, separate from normalized `svg` artwork, through project assets, local Tool Chest library, exchange v2, packages, doctor and undo snapshots; deterministic 32 → 33 migration that adds nothing and strips pre-33 raw data with specific codes, schema 1–33 corpus and `fixtures/legacy/schema-33.gridscalr`. This phase added storage plumbing only; raw markup never reaches WebView/DOM; no version bump.
- **Raw SVG fallback, phase 2:** bounded native Rust renderer commands `svg_inspect_raw`/`svg_render_raw` (epic #610, issue #613, ADR 0021) — `resvg`/`usvg` with bundled Liberation Sans 2.1.5 fonts, ordered input/prolog/document/resolved-tree guards, paint default pre-pass, single-flight mutex, structured error codes and release `catch_unwind` panic containment; no path, network or host-font resolver, no CSP/capability change and no new npm package.
- **Raw SVG fallback, phase 3:** shared raster pipeline on `src/features/rawSvgRaster/` (epic #610, issue #614, ADR 0021) — quantized 256–4096 px buckets, session-only 128 MiB LRU cache keyed by hash/box/default colour/renderer version, single-flight async scheduler with preview/sharp/gesture reuse, PNG/IHDR validation and structured notices; canvas, PNG composition, ghost previews, 96 px renderer-keyed thumbnails and 300 DPI-capped raster PDF embedding with explicit item-naming failures; browser fallback draws a dashed outline and refuses raw export. No schema change.
- **Raw SVG fallback, phase 4:** explicit Tool Chest fallback flow and docs (epic #610, issue #615, ADR 0021) — strict sanitizer first; rejected `.svg` files expose a per-file **Use raw raster fallback…** action with a localized specific reason and confirmation naming exactly the converted file(s), covering content-addressed storage (≤ 2 MiB), native renderer and bundled font, paint fallback, rejected constructs/limits and raster-at-quantized-sizes/PDF-at-≤ 300 DPI behavior; `svg_inspect_raw` runs before one project/local write, Cancel or native failure creates nothing, accepted SVGs keep the normalized vector path unchanged, and the browser fallback disables the action with a visible desktop-only explanation. Confirmed raw tools carry a **Raw** badge and native raster preview, dedupe source bytes by hash, save from placed rawSvg items, copy across homes, exchange in v2 and package with the project; no schema change, no new dependency/CSP/capability and no version bump.

Update the status in `docs/roadmap.md` when a milestone is completed. The current
focus is the foundation workstreams in `docs/roadmap.md`, not a 1.0 date.

## Agents and the default conductor

`.opencode/agents/conductor.md` defines the conductor: `mode: primary`, a system
prompt that forbids implementing, and `edit` denied except under `docs/`,
`README.md` and `AGENTS.md`. `.opencode/opencode.json` sets it as `default_agent`,
so a new session starts as the conductor instead of `build`.

The conductor spawns one fresh `worker` per issue and one fresh `reviewer` per
phase. Conductor, worker and reviewer all run the same pinned model
(`opencode-go/deepseek-v4.1-flash` in each agent frontmatter); independence comes
from fresh contexts, the reviewer's separated Standards/Spec axes, and
mechanical CI gates, not from model routing. Change that pin deliberately in
all three files together through a Meta PR; do not leave uncommitted `#max` or
effort variants in the primary checkout. Model or effort changes are backed by a
recorded eval and logged in the handover. `.opencode/opencode.json` configures
early automatic compaction (`buffer: "55%"`, `keep.tokens: 30000`); the worker
remains unable to spawn subagents in Phase A, and raising subagent depth needs
a recorded pilot. Permission rules, not instructions, keep them in their lane: a
worker cannot spawn a subagent, ask the user, merge a PR, push `main`, create
or push tags, dispatch workflows, publish releases, write `.git`, change Git
config/hooks/filters or read secrets, and a reviewer is read-only with no edit,
comment, push or merge permission. The conductor is the only merge-intended
role; it cannot write `main` or force-remove worktrees. `.opencode/opencode.json`,
the agent frontmatter and the pre-execution hook in
`.opencode/plugins/agent-shell-guard.js` enforce the role allowlist; see
[`docs/agent-security.md`](docs/agent-security.md) for the verified OpenCode
2.1.4 surface, what the harness cannot enforce, the container sandbox and the
human GitHub settings checklist. **A worktree is working isolation, not a
security boundary.** The `code-review` skill runs in that reviewer child
against `git merge-base origin/main <head>` with the issue as the spec. It
reports only; the conductor verifies every P1/P2 finding in a fresh context
before fixing it and posts the verdict as a PR comment. A phase with `fail`, an
unverified finding, or a stale verdict never merges.

`default_agent` applies to new sessions; an open session keeps the agent it
started with. When a session deliberately wants to edit directly, it switches
agent. That is an explicit exception, not the default.

Role least privilege, the shell allowlist and fail-closed pre-execution guard,
Git hardening, worktree lock/locked-run/non-force cleanup, the container
sandbox recipe and the human GitHub settings checklist are documented in
[`docs/agent-security.md`](docs/agent-security.md). Worktrees are working
isolation, not a security boundary; the container and separate least-privilege
GitHub identities are the actual controls. Protected Meta paths stay editable
by an authorised worker PR under CODEOWNERS, the Meta tier and human approval.

## Agent skills

Agent procedures live in `.opencode/skills/`, one directory per skill. OpenCode
advertises their descriptions and loads the body on demand; `.opencode/skills/README.md`
lists them and records how they differ from upstream.

**`AGENTS.md` is authoritative.** A skill never outranks it, and a skill never
introduces a second work process alongside the conductor workflow. When a skill
and this file disagree, this file wins and the skill gets fixed.

| Skill | Reach for it when |
| --- | --- |
| `codebase-design` | Designing a module interface, placing a seam, judging depth |
| `improve-codebase-architecture` | Surveying deepening candidates before choosing a phase |
| `code-review` | Reviewing a branch or PR along Standards and Spec axes |
| `diagnosing-bugs` | A hard bug or regression, where the feedback loop is the work |
| `writing-for-agents` | Editing `AGENTS.md`, a skill, or any doc reached by a pointer |
| `grilling` | Stress-testing a design or settling a product decision |
| `retro` | Improving the agent environment after a session |
| `tdd` | Building a feature or fixing a bug test-first |
| `prototype` | Answering a UI or state-model question with throwaway code |
| `research` | Delegating reading to a background agent, with citations |
| `phase-ledger` | Keeping the worktree-local task plan, findings and progress files across compaction or a fresh session |

Adapted from [`mattpocock/skills`](https://github.com/mattpocock/skills) at
commit `5863806` (MIT). They are documentation, not code: no `check:*` gate
covers them, so keep them accurate by hand and update the README table when you
add or remove one. A rule that can be made mechanical belongs in a `check:*`
command instead, not in a skill and not in this file.

## Start-of-session checklist

1. Run `git fetch origin` first (it only updates remote-tracking refs; it never switches branch or touches files) and compare `HEAD` with `origin/main`. If behind, say so in one line and treat `origin/main` as truth: read instructions via `git show origin/main:<path>` or cut the worktree from it. Never report version, schema or status from local files until fetched. Never switch the primary checkout's branch or edit/commit there; if it is clean, on `main`, and behind `origin/main` only, fast-forward it with `--ff-only` as session-start housekeeping, otherwise stop and report.
2. Read `AGENTS.md`, `README.md`, `docs/user-guide.md`, `docs/workflows.md`, `docs/shortcuts.md`, and the relevant plan.
3. Run `git status` and check that the working tree is not carrying unexplained changes.
4. Run `gh auth status` if GitHub operations are needed.
5. Check the latest CI status with `gh run list --repo MajorJohnDoe/gridscalr`.
6. Confirm which foundation workstream or issue is in scope before editing.
7. Make the smallest coherent change, run the checks, update the in-app documentation, commit, push, and verify CI.
