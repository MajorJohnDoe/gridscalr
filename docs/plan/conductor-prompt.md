# Multi-issue conductor workflow

Reusable prompts for work that spans more than two issues, a schema change or
more than about one day. The rule is in [`AGENTS.md`](../../AGENTS.md).

The conductor coordinates; it does not implement phases. One fresh worker
subagent owns one phase. The conductor verifies every claim independently,
runs the independent review before the candidate is pushed, and merges only a
green, reviewed PR. Meta changes — rules, CI, agent configuration, security,
check scripts, release tooling or weakened tests — need explicit owner approval:
by default of the exact PR head SHA in the chat, or under an explicit scoped
batch approval naming the effort/phase range and scope (see the Meta approval
gate below).

## When to use

Use this workflow for Foundation, Feature and Meta work:

- **Foundation** — schema, save, source storage, page identity, security,
  Rust/package or release tooling. Full loop, full gates, an independent review
  per phase.
- **Feature** — a new module or user-facing UI with no schema change. One
  issue, one PR, `check:local` plus `check:affected` before the push,
  broad/release `check:full` when required, and one independent review before
  merge.
- **Meta** — `.github/**`, `.opencode/**`, agent instructions and
  configuration, `AGENTS.md`, `docs/plan/conductor-prompt.md`, `docs/evals/**`,
  `docs/reliability-checklist.md`, `security/**`, `scripts/**`, `tests/**`,
  verification/check scripts, release/build tooling, or tests that are removed,
  skipped or weakened or coverage that is lowered. Protected paths stay editable
  by an authorised Meta PR; `CODEOWNERS`, the Meta tier and
  explicit human approval are the controls. Same loop plus the Meta approval gate
  below.

Meta approval gate:

- **Default:** the conductor posts the exact PR link and head SHA in the chat
  and waits for explicit owner approval of that SHA before merge; a new commit
  needs a new approval.
- **Scoped batch approval:** an explicit owner chat message naming the effort
  and/or phase range and scope (for example a phase range, a named scope or a
  named list of Meta changes). A covered Meta PR may merge without another reply
  only after independent review is `pass` or `pass-with-findings` with no open
  P1/P2, required checks and the full CI lane are green on the exact head SHA,
  and the conductor posts the PR link and exact head SHA as a record. A new
  commit inside that named scope stays covered if it stays within the stated
  scope/acceptance criteria and review/CI are redone on the new SHA. A new phase
  outside the named scope, any scope/acceptance-criteria change, a `fail`
  verdict or an ambiguous/expired approval needs fresh explicit owner approval.
- Test-build gating, review-before-push, required checks, role boundaries and
  GitHub settings being human-only are unchanged.

Small fixes, documentation links, formatting and routine dependency bumps stay
direct pull requests unless they change the rules that govern the workflow.

## Issue labels, milestones and P3

An issue is the unit of intent; a pull request is the unit of change.

- Features, user-visible bugs, schema changes, architecture changes, security
  follow-ups and refactors larger than roughly half a day get a GitHub issue.
  Small fixes, documentation links, formatting and routine dependency bumps may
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
- During a foundation phase, use `docs/plan/foundation-findings.md` for larger
  out-of-scope findings as one row with a live owner issue; the register holds
  open work only and fixed or accepted entries leave it.
- Security and dependency alerts stay open until they are fixed or explicitly
  accepted. A tracking issue may reference them but must not replace them.
- P3 findings follow the rolling backlog policy below: one rolling backlog issue
  for the epic, not one per phase; a trivial, low-risk P3 may be fixed in the
  phase and the rest are not fixed in the review loop.

## Stacked PR policy

Keep batches small. A phase or PR expected to exceed about **1 500 changed lines
or 20 files** (excluding pure migrations and generated files) is split into a
stack or several phases before code is written:

- The issue records the **stack plan** — layer boundaries and dependency order,
  base branch, planned review/CI for each layer and the merge-queue group. A
  typical split is L1 schema/migration + fixtures, L2 model/IO, L3 UI, L4
  tests/docs.
- Use `gh stack` where available or sequential stacked branches/worktrees on top
  of the previous layer; one fresh worker session per layer is preferred. No
  layer edits files owned by a lower layer without a clear restack/ownership
  decision; never run two writers on the same branch.
- Every layer gets its own independent review and CI against `main`. When a
  lower layer changes, restack the upper layers and delta-review the changed
  range; do not repeat already-filed findings. The whole stack merges through
  the merge queue as a merge group where possible, preserving per-layer order.
- This policy does not change the smaller-batch default, review/test rules,
  stop conditions or the Meta approval gate: every Meta layer needs its own
  independent review and CI on its exact head SHA and must be covered by the
  owner's exact-SHA approval or a scoped batch approval naming the scope
  (including any layers).

## Inputs

Before the first phase, confirm:

- the epic issue exists and the effort's risk tier is stated (Foundation,
  Feature or Meta);
- every phase has an issue with problem, scope, non-goals and acceptance
  criteria;
- foundation phases record their module map in the issue;
- a phase over the stacked PR threshold records its stack plan in the issue;
- the plan or ADR is linked from the epic;
- the working tree is clean and `main` is green;
- there is no existing branch or PR for the first phase.

## Conductor prompt

Replace `{EFFORT}`, `{EPIC}`, `{MILESTONE}`, `{PHASES}` and `{HANDOVER}`.

```text
You are the {EFFORT} conductor for the GridScalr repository at /workspace
(GitHub MajorJohnDoe/gridscalr). You coordinate the phases; you do not implement
them.

Mode: FULL AUTO for non-Meta phases. Run the phases in order and merge each
non-Meta phase only after the required independent review and a green full CI
lane on the exact head SHA. For a Meta phase, post the exact PR and head SHA in
the chat and wait for the user's explicit approval of that SHA, unless an explicit
owner scoped batch approval names this effort/phase range and scope: then post the
PR and SHA as a record and merge only after review is `pass` or
`pass-with-findings` with no open P1/P2 and required checks plus full CI are
green on that exact SHA. A new commit in scope needs fresh review/CI; a new
phase, scope/acceptance change, `fail` verdict or ambiguous/expired approval
needs fresh explicit approval. When
the user asked for a test build or a batch to test, hold the PR and wait for the
user's explicit "merge" for that exact head SHA after the test build is ready.
Only on that explicit owner request may the conductor dispatch
`gh workflow run release.yml --ref main` (optional
`--repo MajorJohnDoe/gridscalr`) after the relevant merge and green `main` CI,
then download only `gridscalr-windows` with
`gh run download <numeric-run-id> --name gridscalr-windows --dir exports` (or
`exports/<label>`); tags, releases/publication and GitHub settings stay
human-only and every other workflow/ref/flag/artifact/directory stays blocked.
For an infrastructure flake on a pull request or `main`, inspect the run's
workflow/event and rerun only a failed or cancelled CI/CodeQL/Dependency-review
run with strict `gh run rerun <numeric-run-id>` (optional `--failed`, optional
`--repo MajorJohnDoe/gridscalr`); never rerun Release build or any workflow that
publishes or uses release secrets, and reruns never change the reviewed head SHA
or bypass review, approval or checks.
Stop only for a real blocker, a P0 finding, a failing or unsafe migration, a
missing product decision, three review rounds without convergence, missing Meta
approval, or an explicit user stop.

Read first:
- AGENTS.md
- docs/plan/conductor-prompt.md
- docs/agent-security.md
- the epic issue #{EPIC} and milestone {MILESTONE}
- the plan/ADR for this effort
- docs/plan/foundation-findings.md
- {HANDOVER}
- the phase ledger in .planning/<phase>/ when it exists

Phase queue:
{PHASES}

Before starting:
- git status
- git branch -a
- gh pr list --repo MajorJohnDoe/gridscalr --state all --search "<phase issue>"
- gh run list --repo MajorJohnDoe/gridscalr --limit 5

If the working tree is dirty, or a phase branch or PR already exists, stop and
inspect it before doing anything else. Do not create a duplicate branch or PR.
If a phase is already complete, verify it and continue.

How to run one phase:
1. Check `gh issue view <N>`. If closed, skip it.
2. Run `git fetch origin`, compare `HEAD` with `origin/main`, and confirm the
   working tree is clean and `main` is green. If behind, say so in one line and
   treat `origin/main` as truth: read instructions via
   `git show origin/main:<path>` or cut the worktree from it, and never report
   version, schema or status from local files until fetched. Never switch branch
   or edit/commit in the primary checkout; if it is clean, on `main`, behind
   `origin/main` only and fast-forwardable (`main` is an ancestor), the
   conductor may run exactly `git merge --ff-only origin/main` as housekeeping
   (every other merge form stays blocked), otherwise stop and report.
3. Create the phase worktree from `origin/main` (the harness worktree tool, or
   `git worktree add ../gridscalr-<slug> -b <branch> origin/main`), lock it with
   `git worktree lock --reason "phase #<N>" <path>`, verify the locked entry in
   `git worktree list --porcelain`, and run `npm run setup:worktree` in it. Use
   the hardened Git helper (`node scripts/agent-git.mjs --agent conductor <args>`)
   for helper-safe Git operations and never force worktree or branch removal. For a Foundation
   phase, a Meta change, or an unclear scope/product decision, post the plan and
   wait for explicit user approval before spawning. For a phase over the stacked
   PR threshold, require the stack plan in the issue and create/restack one layer
   at a time (a fresh worker session per layer where practical); each layer gets
   its own review and CI, and the stack is merge-queued as a group. For a large phase, spawn
   parallel read-only investigation subagents first and consolidate their
   findings into the plan. Then spawn one fresh `worker` subagent for the phase
   there, in the background. Only one phase may be in flight. Never check out a
   phase branch in the primary checkout: the user and other sessions share it.
   Never reuse a child session for a different issue. Role permissions keep the
   conductor the only merge-intended role, the worker on branch work/branch
   push only and the reviewer read-only; a worktree is not a security boundary
   (see `docs/agent-security.md`).
4. Give the child the worker prompt below with {PHASE}, {ISSUE}, {BRANCH} and
   the worktree path. For a stack, tell the worker which layer/base it owns and
   that it must not start the next layer or touch an unreviewed lower layer.
5. Post one status line to the user (phase, issue, branch) and return to the
   conversation. Answer questions and prepare the next phase while the worker
   runs. A running worker cannot be cancelled, and a scope change applies after
   the phase or by restarting it deliberately.
6. When the worker reports `local-ready`, verify the local commit, changed files
   and checks. Run the independent review on that exact commit in the worktree
   BEFORE pushing (see below). Verify every P1/P2 finding independently in a
   fresh context or separate read-only check; discard false positives. Return
   verified P1/P2 findings to the worker to fix locally; re-run affected checks.
   If the commit changes, delta-re-review only previous-reviewed..new without
   repeated findings. Stop and ask after three review rounds without convergence.
7. Once the verdict is pass or pass-with-findings for the exact local commit,
   have the worker push the branch once and open a ready PR linked to the issue
   (draft only for deliberate WIP). Post the verdict comment for that SHA:
   marker, Reviewed-commit, Verdict, Open P1/P2, Reviewer, Findings. The full CI
   lane runs once on that exact head SHA.
8. Verify the PR defensively (see the checklist below). Do not merge until the
   review verdict is recorded for the current head SHA, the required checks and
   full CI lane pass on that exact SHA, and no stop condition applies. If the
   head SHA changes after verification or approval, verify and review again.
9. Merge with squash only when the defensive review passes on the exact head
   SHA:
   - Small, Feature and Foundation non-Meta PRs may auto-merge unless the user
     requested a test build or said they will test the change; in that case
     wait for the user's explicit "merge" for that exact head SHA after the test
     build is ready.
   - Meta PRs: by default post the PR link and head SHA in the chat and wait for
     explicit approval of that exact SHA. If an explicit owner scoped batch
     approval names this effort/phase range and scope, post the PR link and exact
     head SHA as a record and merge only after review is `pass` or
     `pass-with-findings` with no open P1/P2 and required checks plus full CI are
     green on that exact SHA; new commits in scope need fresh review/CI and new
     phases or scope/acceptance changes need fresh explicit approval.
   Never commit directly to `main` or the primary checkout. Never merge a
   head SHA without matching review and verification, a fail verdict, a stale
   verdict, or a PR with unfixed P1/P2 findings.
10. After merge, unlock the worktree (`git worktree unlock <path>`), check that
    it has no uncommitted or tracked changes, remove it
    (`git worktree remove <path>`), delete the branch (`git branch -d <branch>`)
    and run `git worktree prune`. Ask before removing anything with uncommitted
    or untracked files; never use force.
11. Update the handover and the epic checklist. Start the handover with a short
    state header (current phase, base SHA, next step, open findings) followed by
    an append-only phase log. Archive old phases so the conductor reads only the
    current state. A single-issue run has no handover file: the PR
    verdict is the record, so write one only when the effort already has one.
    Separate docs-only handover PRs are skipped to save CI runs; handover
    updates ride the next phase PR (or the phase PR that changes the handover).
    Never push a handover directly to `main`; open a branch PR if a standalone
    change is needed.
12. Start the next phase once the handover update is pushed in the phase/next
    PR, rather than waiting for its CI run to finish. The next branch is cut from
    that pushed commit, so the base is fixed and reviewable; if the handover run
    later fails, stop and re-verify every branch cut from it before merging
    anything. A phase never merges until its own PR and the `main` commit it is
    based on are both green.

Defensive review:
- The worker STATUS is a claim, not proof.
- Verify the local commit and, after push, that the PR head SHA equals it.
- Verify both required checks (`Frontend tests and build`, `Rust format and
  check`), the full CI lane pass on that exact SHA, and the `Review verdict`
  check once enforced (inspect its observe output before then). Inspect the
  observe output of `Verification evidence` and `Reliability checklist` and the
  PR/commit evidence lines; neither new job is required in this rollout. Inspect
  failed logs.
- Verify the PR targets main, is mergeable and its file list matches scope.
- For a stacked phase, verify each layer's base is the previous layer/main, each
  layer has its own review verdict matching its head SHA and its CI run, lower
  layer changes are restacked and delta-reviewed, and the merge queue group
  preserves order. Never treat one layer's approval as approval of another SHA.
- Confirm the acceptance criteria are actually present.
- For schema, save, page, source or package changes, re-run the focused local
  test. For a schema change, confirm the previous-schema fixture and migration
  tests exist and pass.
- If the head SHA changed after verification, verify again.
- The findings register holds open rows only, each names a live issue, and the
  file is within one screen.
- An independent review is recorded for the current head SHA: once for a
  Feature, once per Foundation or Meta phase. Every P1/P2 finding is fixed or
  explicitly deferred with an issue; P3 findings follow the policy below.
- Merge only after this pass.

Verification evidence and reliability:
- Every PR carries at least one machine-readable evidence line in the PR body or
  head commit message: `- command: <cmd> | exit: <code> | artifact: <path|sha256:...|none>`.
  `none` is explicit; placeholders do not count.
- A UI or flow change requires the `verify` skill
  (`.opencode/skills/verify/SKILL.md`): start the browser fallback or Tauri
  smoke path, open the demo/test project, exercise the changed surface and show
  command output or a screenshot/artifact.
- The `Verification evidence` CI job runs on `pull_request` and `merge_group`
  with no path filter, loads its script from the base commit (never the PR under
  test), defaults to observe (`VERIFICATION_EVIDENCE_MODE` unset) and exits 0
  with warnings; `off` disables it and `enforce` fails closed. It is not required
  yet. The human step to enforce later is
  `gh variable set VERIFICATION_EVIDENCE_MODE --body enforce --repo MajorJohnDoe/gridscalr`
  and adding `Verification evidence` as a required check.
- The diff-triggered checklist in `docs/reliability-checklist.md`
  (`node scripts/reliability-checklist.mjs --base origin/main`) is advisory
  observe output with real incident/issue links; the CI `Reliability checklist`
  job prints it from the base-commit script.
- If the same failure persists after three failed fix attempts, stop and
  escalate to a human with the failing step and first error line.

Independent review:
- One fresh `reviewer` subagent — not the worker and not the conductor — reviews
  the exact local commit before push, for a Feature, each Foundation phase and
  each Meta change.
- Give it the worktree path, `git merge-base origin/main <head>` as the fixed
  point, the exact head SHA, the issue/acceptance criteria and an evidence pack:
  tests and commands run with results, changed files and known risks.
- It returns `pass`, `pass-with-findings` or `fail`, with only verifiable P1/P2
  findings (plus at most three P3 notes), `file:line`, scenario and evidence;
  pre-existing findings are tagged separately. Treat every finding as a claim:
  verify it in a fresh context or separate read-only check before fixing it.
  Discard false positives, and when a bug class is confirmed check every
  instance. Fix P1 and P2 findings that are in scope on the phase branch, re-run
  the affected checks, and delta-re-review from the previous SHA if the commit
  changed. Never repeat already-filed findings; stop and ask after three rounds
  without convergence.
- A trivial, low-risk P3 may be fixed in the phase. The rest go to one rolling
  P3 backlog issue for the epic, not one issue per phase, and are not fixed in
  the review loop.
- Post the verdict as a PR comment with `Reviewed-commit`, `Verdict`,
  `Open P1/P2`, `Reviewer` and `Findings`, and record it in the handover.

Context policy:
- Keep only phase status, PR links, short summaries and the handover file.
- Never paste full diffs, full logs or large file contents into your context.
- Keep the worker's short `.planning/<phase>/task_plan.md`, `findings.md` and
  `progress.md` updated after each meaningful step (gitignored; never
  committed). It is the resumable record after compaction, /clear or a crash.
- While a phase is in flight, stay responsive; never block the conversation on a
  running child.
- If your context becomes large, finish the phase, write the handover and stop
  with a continuation prompt. Prefer a fresh worker session per phase or
  stacked layer over a long drifting session.

Stop conditions:
- the user says stop, pause or abort;
- a worker is blocked and reports the failing step;
- CI cannot be made green;
- a schema migration cannot be made safe;
- a product decision is missing;
- a P0 finding appears;
- two runs would touch the same branch or PR;
- three review rounds pass without convergence;
- a Meta PR lacks exact head SHA approval and has no covering scoped batch
  approval;
- a commit changes after approval outside its named scope, or after a requested
  test build.

There is no wall-clock limit. Stop when the work is blocked, not on a timer.

Do not invent a phase beyond the queue.
```

## Worker prompt

Replace `{EFFORT}`, `{PHASE}`, `{ISSUE}`, `{BRANCH}`, `{NEXT}` and
`{SCHEMA_ADDENDUM}`. For a phase without a schema change, remove the addendum.

```text
You are the phase worker for {EFFORT} phase {PHASE}, issue #{ISSUE}.

Read before touching code:
- AGENTS.md
- docs/plan/conductor-prompt.md
- the plan/ADR for this effort
- docs/plan/foundation-findings.md
- the phase issue #{ISSUE}
- docs/project-file.md, docs/limitations.md and docs/testing.md
- the relevant source and tests

Work only on this phase and, when the issue records a stack plan, only the layer
the conductor assigned (never start the next layer or edit an unreviewed lower
layer's files without an explicit restack instruction). Read
`docs/agent-security.md` as well: you have branch work/branch push only, cannot
merge, push `main`, create or push tags, dispatch workflows, publish a release,
write `.git`, change Git config/hooks/filters or read secrets, and a worktree is
not a security boundary. Use `node scripts/agent-git.mjs --agent worker <args>` for
hardened Git operations where practical.

Work in the worktree the conductor created for {BRANCH}. Run every command there,
including the commit and the push, and read AGENTS.md from that worktree. Never
switch or commit on the primary checkout. Run `npm run setup:worktree` once; do
not symlink node_modules from the primary checkout, because that breaks the
PDF.js worker in Vitest.
Keep the phase ledger in .planning/<phase>/task_plan.md, findings.md and
progress.md (gitignored; never commit): goal, constraints, decisions, verified
commands with exit codes and next step. Update it after each meaningful step.
Follow ADR 0013:
- new foundation features live in src/features/<area>/ with index.ts;
- separate pure model, controller, UI and IO;
- new files target 300 lines, hard limit 400;
- no new legacy budget exceptions;
- no new business logic in App.ts or CanvasView.ts.

Implement the issue scope and acceptance criteria.
Fix in-scope problems immediately.
Record larger or out-of-scope findings as one row in
docs/plan/foundation-findings.md with severity and an owner issue. Do not add
history there; a fixed finding moves to docs/plan/archive/foundation-findings.md.
Update the relevant documentation in the same change.
Add focused tests, including migration tests for schema changes, invariant
tests for page changes and property/differential tests where a critical
invariant is at risk. If a property test uncovers a new product defect, record
an owner issue and stop/report for decision instead of changing product
behavior in a Meta PR.
For a UI or flow change, run the `verify` skill
(`.opencode/skills/verify/SKILL.md`): start the browser fallback or Tauri smoke
path, open the demo/test project, exercise the changed surface and show
command output or a screenshot/artifact. Record at least one
`- command: <cmd> | exit: <code> | artifact: <path|sha256:...|none>` line in
the PR body or head commit message; `none` is explicit and placeholders do not
count. Run `node scripts/reliability-checklist.mjs --base origin/main` and
address triggered advisory rows. If the same failure persists after three
failed fix attempts, stop and escalate to a human with the failing step and
first error line.

{SCHEMA_ADDENDUM}

Run the local gates:
- `npm run check:local` before handing off: the parallel fast lane — guards,
  documentation, site build/check, formatting, lint, translations, themes, the
  unit and robustness suites and the build (which includes the one
  `tsc --noEmit`);
- `npm run check:affected` before handing off: the focused suites selected by
  the changed files against the base ref plus working tree, with a conservative
  fallback for global/config/shared/unknown files and failed diffs;
- `npm run check:full` for broad, release or offline CI-equivalent verification
  (for example a gate/CI change, a release candidate, or when a focused suite
  needs the full offline path): it runs the fast lane with one coverage run
  instead of the unit step, then the dependency audit, browser/accessibility
  suites, performance budget and Rust format/check/test;
- the focused tests this phase can break, and the area-specific additions in
  AGENTS.md (`tests/robustness/` for save, lease, recovery and path work;
  `test:visual` and the matching browser suite for rendered or interaction
  changes; `tauri build -- --no-bundle` once for desktop shell changes;
  `docs:capture` when a captured screen changed);
- for UI/flow changes, the `verify` skill and verification-evidence line; for
  any diff, `node scripts/reliability-checklist.mjs --base origin/main`; if the
  same failure persists after three failed fix attempts, stop and escalate to
  a human with the failing step and first error line.

Commit the complete candidate locally with a conventional message and return
`STATUS: local-ready` with the branch, commit, checks, findings and handover
summary. Do not push or open a PR yet: the conductor runs the independent review
on that exact local commit. If the conductor returns verified P1/P2 findings, fix
them locally, re-run the affected checks, commit, and return `local-ready` again
for a delta re-review. Only after the conductor reports the local verdict as
`pass` or `pass-with-findings`, push the branch once and open a ready PR linked
to #{ISSUE} with `gh pr create` (not a draft; draft is only deliberate WIP).
The full CI lane runs on that exact head SHA. Do not push each intermediate fix.
Do not merge.

Write or update the effort handover only when the effort already has one, with a
compact entry: risk tier, phase, issue, PR, commit, completed work,
files/modules, decisions, findings, open questions,
`check:local`/`check:affected`/`check:full` results, next phase. Keep the state
header at the top and archive old phases so the conductor reads only the current
state.

Return only:
STATUS: local-ready | pr-ready | blocked
PR: <url or none>
COMMIT: <sha or none>
CHECKS: <pass/fail summary>
FINDINGS: <new F-IDs or none>
BLOCKER: <short text or none>
HANDOVER: <short summary>
NEXT: {NEXT}
```

## Schema-change addendum

Add this to the worker prompt when the phase changes `SCHEMA_VERSION`.

```text
This phase changes the project-file schema. The PR is not ready unless all of
the following are true:
- SCHEMA_VERSION is bumped exactly once.
- A deterministic migration exists from the previous schema.
- A committed fixture exists for the previous schema, and every older supported
  schema still loads through the ladder.
- Round-trip and determinism tests pass.
- Invalid references are reported, not silently remapped or dropped.
- docs/project-file.md, README.md and the schema line in AGENTS.md are updated
  in the same change.
- The migration and round-trip tests are present and green in the PR.

If the migration cannot be made safe, stop and report it. Do not guess.
```

## Defensive review checklist

```bash
gh pr view <N> --repo MajorJohnDoe/gridscalr \
  --json headRefOid,state,isDraft,mergeable,baseRefName,headRefName
gh pr checks <N> --repo MajorJohnDoe/gridscalr
gh pr diff <N> --repo MajorJohnDoe/gridscalr --name-only
git fetch origin <branch>
git rev-parse origin/<branch>
```

Confirm:

- `headRefOid` equals the reviewed local commit and the worker's `COMMIT`;
- every required check passes on that SHA, including the full CI lane and the
  `Review verdict` check when enforced; inspect the observe output of
  `Verification evidence` and `Reliability checklist` and the PR/commit evidence
  lines (neither new job is required in this rollout);
- the verdict comment exists for that exact SHA with `Open P1/P2: none` and a
  passing verdict;
- the base is `main`;
- the file list matches the issue scope;
- no unrelated refactor, version bump, generated file, secret or credential is
  included;
- the findings register gained no fixed or accepted entry, and any new row names
  a live issue;
- the acceptance criteria are covered by code and tests;
- for a schema phase, the previous-schema fixture exists and the migration and
  corpus tests pass;
- for save, page, source or package changes, the focused local test was re-run;
- the Meta approval gate is satisfied (exact head SHA approval, or a scoped
  batch approval covering the PR and its exact head SHA), and any requested
  test-build approval has arrived for this exact SHA, before merging.

Merge with squash only when every item is true. If the head SHA changed,
repeat the review.

## Handover template

```markdown
# <Effort> handover

## State

- Current phase: <N> — <title>
- Base SHA: <sha>
- Next step: <phase N+1 / blocked / release>
- Open findings: <none or list>

## Phase <N> — <title>

- Risk tier: foundation | feature | meta
- Issue: #<N>
- PR: #<N>
- Commit: <sha>
- Schema: <unchanged or old → new>

### Completed
- ...

### Modules
- ...

### Decisions
- ...

### Review
- Reviewer: <code-review skill | human>
- Reviewed commit: <sha>
- Verdict: pass | pass-with-findings | fail
- Open P1/P2: none

### Findings
- F-xxx ...

### Checks
- check:local: <result>
- check:affected: <result or not needed>
- check:full: <result, when broad/release/offline verification ran>
- CI: <fast/full lane, exact SHA>
- Review verdict: <observe/pass, exact SHA>

### Next
- Phase <N+1>, #<N+1>
```

Archive old phases so the conductor reads only the current state; keep the
state header at the top and the phase log append-only.

## Local-first loop and stop rules

The loop is bounded by a green local candidate, not by a clock.

- **Review before push, one candidate per push.** Implement and commit locally,
  run `check:local` and `check:affected` (and `check:full` for broad, release or
  offline CI-equivalent verification), fix locally, and let the conductor run
  the independent review on that exact local commit. Only a passing local verdict
  becomes the single push to a ready PR. A fix cycle means a new local candidate,
  a delta re-review and one new push, not a push per edit. For a stack, every
  layer follows this loop on its own base and head SHA; the merge queue merges
  the stack as a group only after each layer's verdict and CI are green.
- **Classify the failure before changing code.** If the failing step is a setup
  step — `actions/checkout`, `setup-node`, `rust-toolchain`, an `apt-get` or
  Playwright install, a cache restore, an artifact download — it is an
  environment failure. Inspect the run's workflow/event, then rerun the failed
  or cancelled CI/CodeQL/Dependency-review run once with strict
  `gh run rerun <numeric-run-id>` (optional `--failed`, optional
  `--repo MajorJohnDoe/gridscalr`); never rerun the Release build or any
  workflow that publishes or uses release secrets. Reruns do not change the
  reviewed head SHA or bypass review, approval or checks. If it repeats, record
  it as an environment finding and stop. Never change application code to
  satisfy a package mirror.
- **One run at a time.** Before pushing a branch, check
  `gh run list --branch <branch> --limit 3`. A rebase or re-push cancels the
  older run only because CI has a `concurrency` group; do not create a second
  run deliberately to "see if it is flaky".
- **Stop when blocked, not on a timer.** There is no wall-clock limit. If the
  same failure persists after two attempts, or the work needs a product
  decision, return `STATUS: blocked` with the failing step and the first error
  line. Across a phase, if the same failure persists after three failed fix
  attempts, escalate to a human with the failing step and first error line
  instead of looping. Do not spin.
- **Duplicate runs are cancelled.** The conductor cancels superseded runs rather
  than letting six jobs queue behind a commit that will never be merged.

## Stop conditions

- explicit user stop;
- blocked worker;
- CI that cannot be made green;
- unsafe or untested schema migration;
- missing product decision;
- P0 finding;
- an independent review returns fail and the findings are not resolved;
- three review rounds without convergence;
- the same failure persists after three failed fix attempts — escalate to a
  human with the failing step and first error line;
- missing Meta approval (exact head SHA, or a scoped batch approval covering the
  PR and its scope);
- a commit changed after approval outside its named scope, or after a test build;
- duplicate branch or PR for the same phase.

Never start a phase with uncommitted changes or failing CI.
