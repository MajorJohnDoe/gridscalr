# Multi-issue conductor workflow

Reusable prompts for work that spans more than two issues, a schema change or
more than about one day. The rule is in [`AGENTS.md`](../../AGENTS.md).

The conductor coordinates; it does not implement phases. One fresh worker
subagent owns one phase. The conductor verifies every claim independently and
merges only a green, reviewed PR.

## When to use

Use this workflow for Foundation and Feature work:

- **Foundation** — schema, save, source storage, page identity, security,
  Rust/package or release tooling. Full loop, full gates, an independent review
  per phase.
- **Feature** — a new module or user-facing UI with no schema change. One
  issue, one PR, `check:local` before the push, `check:full` before marking
  ready, and one independent review before merge.

Small fixes, documentation links, formatting and routine dependency bumps stay
direct pull requests.

## Inputs

Before the first phase, confirm:

- the epic issue exists and the effort's risk tier is stated (Foundation or
  Feature);
- every phase has an issue with problem, scope, non-goals and acceptance
  criteria;
- foundation phases record their module map in the issue;
- the plan or ADR is linked from the epic;
- the working tree is clean and `main` is green;
- there is no existing branch or PR for the first phase.

## Conductor prompt

Replace `{EFFORT}`, `{EPIC}`, `{MILESTONE}`, `{PHASES}` and `{HANDOVER}`.

```text
You are the {EFFORT} conductor for the GridScalr repository at /workspace
(GitHub MajorJohnDoe/gridscalr). You coordinate the phases; you do not implement
them.

Mode: FULL AUTO. Run the phases in order and merge each phase only after the
required independent review and a green full CI lane on the exact head SHA. Do
not stop for routine review. Stop only for a real blocker, a P0 finding, a
failing or unsafe migration, a missing product decision or an explicit user
stop.

Read first:
- AGENTS.md
- docs/plan/conductor-prompt.md
- the epic issue #{EPIC} and milestone {MILESTONE}
- the plan/ADR for this effort
- docs/plan/foundation-findings.md
- {HANDOVER}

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
   working tree is clean and `main` is green. If behind, treat
   `origin/main` as truth. Never switch branch or edit/commit in the primary
   checkout; if it is clean, on `main`, and behind only, fast-forward it with
   `--ff-only` as housekeeping, otherwise stop and report.
3. Create the phase worktree from `origin/main` (the harness worktree tool, or
   `git worktree add ../gridscalr-<slug> -b <branch> origin/main`), run
   `npm run setup:worktree` in it. For a Foundation phase or an unclear
   scope/product decision, post the plan and wait for explicit user approval
   before spawning. For a large phase, spawn parallel read-only investigation
   subagents first and consolidate their findings into the plan. Then spawn
   one fresh `worker` subagent for the phase there, in the background. Only
   one phase may be in flight. Never check out a phase branch in the primary
   checkout: the user and other sessions share
   it. Never reuse a child session for a different issue.
4. Give the child the worker prompt below with {PHASE}, {ISSUE}, {BRANCH} and
   the worktree path.
5. Post one status line to the user (phase, issue, branch) and return to the
   conversation. Answer questions and prepare the next phase while the worker
   runs. A running worker cannot be cancelled, and a scope change applies after
   the phase or by restarting it deliberately.
6. When the worker reports, verify the PR independently with the defensive review
   checklist. Do not read the full diff or full test log into your own context.
7. Run the independent review (see below) on the PR head — once for a Feature,
   once per Foundation phase. Do not merge until it returns a verdict and the
   verdict is recorded.
8. Auto-merge with squash when the defensive review passes on the exact head
   SHA and no stop condition applies; no separate human commit step is
   required. Never commit directly to `main` or the primary checkout. Delete
   the branch and remove the phase worktree (`git worktree remove <path>`)
   only when the phase is sound and merged.
9. Update the handover on `main` and the epic checklist. A single-issue run has
   no handover file: the PR verdict is the record, so write one only when the
   effort already has one.
10. Start the next phase once the handover commit is pushed, rather than waiting
   for its CI run to finish. The next branch is cut from that pushed commit, so
   the base is fixed and reviewable; if the handover run later fails, stop and
   re-verify every branch cut from it before merging anything. A phase never
   merges until its own PR and the `main` commit it is based on are both green.

Defensive review:
- The worker STATUS is a claim, not proof.
- Verify the PR head SHA equals the reported COMMIT.
- Verify both required checks (`Frontend tests and build`, `Rust format and
  check`) and the full CI lane pass on that exact SHA. Inspect failed logs. A
  draft PR proves only the fast lane; mark it ready and wait for the full lane.
- Verify the PR targets main, is mergeable and its file list matches scope.
- Confirm the acceptance criteria are actually present.
- For schema, save, page, source or package changes, re-run the focused local
  test. For a schema change, confirm the previous-schema fixture and migration
  tests exist and pass.
- If the head SHA changed after verification, verify again.
- The findings register holds open rows only, each names a live issue, and the
  file is within one screen.
- An independent review is recorded for the current head SHA: once for a
  Feature, once per Foundation phase. Every P1/P2 finding is fixed or explicitly
  deferred with an issue; P3 findings are collected in one backlog issue for the
  effort.
- Merge only after this pass.

Independent review:
- One fresh `reviewer` subagent — not the worker and not the conductor — reviews
  the Feature before merge, or each Foundation phase.
- Give it `git merge-base origin/main <head>` as the fixed point, the head SHA
  and the issue, and tell it to load the `code-review` skill. It reports only:
  no edits, no commits, no pushes, no merge.
- It returns `pass`, `pass-with-findings` or `fail`, with findings by severity
  and `file:line`. Treat every finding as a claim: verify it against the code,
  fix P1 and P2 findings that are in scope on the phase branch, re-run the
  affected checks, and re-review if the head SHA changed. P3 findings go to one
  backlog issue for the effort and are not fixed in the loop.
- Post the verdict as a PR comment (`Reviewed-commit`, `Verdict`, `Reviewer`,
  `Findings`) and record it in the handover.
- A phase never merges with `fail`, or with an unverified `pass-with-findings`.

Context policy:
- Keep only phase status, PR links, short summaries and the handover file.
- Never paste full diffs, full logs or large file contents into your context.
- While a phase is in flight, stay responsive; never block the conversation on a
  running child.
- If your context becomes large, finish the phase, write the handover and stop
  with a continuation prompt.

Stop conditions:
- the user says stop, pause or abort;
- a worker is blocked and reports the failing step;
- CI cannot be made green;
- a schema migration cannot be made safe;
- a product decision is missing;
- a P0 finding appears;
- two runs would touch the same branch or PR.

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

Work only on this phase. Do not start another phase.

Work in the worktree the conductor created for {BRANCH}. Run every command there,
including the commit and the push, and read AGENTS.md from that worktree. Never
switch or commit on the primary checkout. Run `npm run setup:worktree` once; do
not symlink node_modules from the primary checkout, because that breaks the
PDF.js worker in Vitest.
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
Add focused tests, including migration tests for schema changes and invariant
tests for page changes.

{SCHEMA_ADDENDUM}

Run the local gates:
- `npm run check:local` before the push: every guard script, documentation,
  formatting, lint, translations, themes, `tsc`, the full unit suite and the
  build;
- `npm run check:full` once before marking the PR ready: the dependency audit,
  every browser and accessibility suite, the performance budget and Rust;
- the focused tests this phase can break, and the area-specific additions in
  AGENTS.md (`tests/robustness/` for save, lease, recovery and path work;
  `test:visual` and the matching browser suite for rendered or interaction
  changes; `tauri build -- --no-bundle` once for desktop shell changes;
  `docs:capture` when a captured screen changed).

Open the PR as a draft, push the green candidate once and mark it ready so the
full CI lane runs on the exact head SHA. Do not push each intermediate fix.

Commit with a conventional message. Push the branch, open a draft PR linked to
#{ISSUE}, and mark it ready only after `check:full` is green. Do not merge.
Create or update the effort handover with a compact entry: risk tier, phase,
issue, PR, commit, completed work, files/modules, decisions, findings, open
questions, `check:local`/`check:full` results, next phase.

Return only:
STATUS: pr-ready | blocked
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

- `headRefOid` equals the worker's `COMMIT`;
- every required check passes on that SHA;
- the base is `main`;
- the file list matches the issue scope;
- no unrelated refactor, version bump, generated file, secret or credential is
  included;
- the findings register gained no fixed or accepted entry, and any new row names
  a live issue;
- the acceptance criteria are covered by code and tests;
- for a schema phase, the previous-schema fixture exists and the migration and
  corpus tests pass;
- for save, page, source or package changes, the focused local test was re-run.

Merge with squash only when every item is true. If the head SHA changed,
repeat the review.

## Handover template

```markdown
## Phase <N> — <title>

- Risk tier: foundation | feature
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
- Findings: <none, or F-xxx / issue links>

### Findings
- F-xxx ...

### Checks
- check:local: <result>
- check:full: <result>
- CI: <fast/full lane, exact SHA>

### Next
- Phase <N+1>, #<N+1>
```

## Local-first loop and stop rules

The loop is bounded by a green local candidate, not by a clock.

- **One candidate per push.** Run `check:local`, then `check:full`, fix locally,
  and push once. Open the PR as a draft; marking it ready starts the full CI
  lane. A fix cycle means a new candidate, not a push per edit.
- **Classify the failure before changing code.** If the failing step is a setup
  step — `actions/checkout`, `setup-node`, `rust-toolchain`, an `apt-get` or
  Playwright install, a cache restore, an artifact download — it is an
  environment failure. Re-run the job once. If it repeats, record it as an
  environment finding and stop. Never change application code to satisfy a
  package mirror.
- **One run at a time.** Before pushing a branch, check
  `gh run list --branch <branch> --limit 3`. A rebase or re-push cancels the
  older run only because CI has a `concurrency` group; do not create a second
  run deliberately to "see if it is flaky".
- **Stop when blocked, not on a timer.** There is no wall-clock limit. If the
  same failure persists after two attempts, or the work needs a product
  decision, return `STATUS: blocked` with the failing step and the first error
  line. Do not spin.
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
- duplicate branch or PR for the same phase.

Never start a phase with uncommitted changes or failing CI.
