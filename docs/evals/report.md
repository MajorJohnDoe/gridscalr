# Phase B metrics, eval suite and pilot report

Collected for combined Phase B4+B5 (#637 + #638), base
`a217a17c79c418926f0402ba84cbfa674d00cad9` (includes merged B1-B3). This is
Meta documentation only; no product behavior, model pin, subagent depth or
supply-chain setting changes.

## Workflow metrics: baseline vs post B1-B3

Method: B1's read-only `scripts/workflow-metrics.mjs` (gh run list/view, gh pr
list, local `git show`/`git log`; durations exclude cancelled runs; local-only
worker context/compaction fields are explicit unavailable objects). No tokens,
secrets or private paths are collected.

Baseline was captured before B1 on `main@39f4f3f2` (recorded in
`docs/plan/agent-workflow-handover.md`):

```bash
node scripts/workflow-metrics.mjs --since 2026-11-16T00:00:00Z \
  --limit 100 --pr-limit 50 --base 39f4f3f2 --json
```

Post-B1-B3 collection on `main@a217a17c` (same window and limits; run before
this B4+B5 candidate existed):

```bash
node scripts/workflow-metrics.mjs --since 2026-11-16T00:00:00Z \
  --limit 100 --pr-limit 50 --base HEAD --json
```

| Metric | Baseline (`39f4f3f2`) | Post B1-B3 (`a217a17c`) | Suggested goal evaluation |
| --- | --- | --- | --- |
| CI fast-lane runs | 27: p50 202.5 s, p95 349.4 s, failed 0 %, cancelled 70.4 % | 26: p50 216 s, p95 359.1 s, failed 3.8 %, cancelled 73.1 % | Duration flat within noise; cancellation remains high from superseded runs. Keep observing; no goal met for cancellation. |
| CI full-lane runs | 73: p50 763.5 s, p95 983.7 s, failed 9.6 %, cancelled 1.4 % | 74: p50 754.5 s, p95 942.3 s, failed 6.8 %, cancelled 0 % | Full-window p50 includes pre-B3 runs; B3 sharded PR run was 263 s (4m23s) and merged push 325 s (5m25s), beating the 5-6 min target. Re-measure over post-B3 runs before making a p50 claim. |
| Merged PRs | 50; median 617 lines, p95 13 437, avg 2 638.1 lines / 37.6 files | 50; median 673.5 lines, p95 13 437, avg 2 788.5 lines / 36.5 files | Median rose slightly (+9 %), p95 unchanged; PR size target not improved. Keep splitting large phases. |
| CI runs per merged PR | 1.5 average (75 runs) | 1.4 average (72 runs) | Slightly better; one-push-per-candidate discipline holds. |
| Review rounds | 65 verdict comments / 50 PRs (1.3 avg) | 64 / 50 (1.3 avg) | Stable; continue delta re-review. |
| Verdict findings | 582 total (11.6 avg); 22 pass, 30 pass-with-findings, 13 fail | 570 total (11.4 avg); 24 pass, 28 pass-with-findings, 12 fail | Stable count; confirmed-vs-false-positive split is not available from GitHub comments and is marked unavailable below. |
| Review -> merge | 42 samples; median 0.0 h, p95 10.3 h, avg 1.7 h | 42 samples; median 0 h, p95 10.3 h, avg 1.8 h | Unchanged; long p95 waits are human/CI scheduling, not code. |
| Reverts | 0 | 0 | Revert count remains clean. |
| `AGENTS.md` size | 1 174 lines / 120 335 bytes | 1 256 lines / 130 349 bytes | Grew by 82 lines / 10 014 bytes; Phase C slimming goal is now more important. |
| Local `check:local` | 18 sequential steps, 61.6 s | 17 parallel steps, 41.4 s on B3 (41.2 s on B1) | Goal met: ~33 % faster and one `tsc` via build. |
| Local `check:full` | (new command in B1) | 33/33 steps, 485.2 s on B3 (569.5 s on B1) | Goal met for offline CI-equivalent local verification. |

Post-B1-B3 per-PR CI evidence from `gh run list --repo MajorJohnDoe/gridscalr
--limit 15 --json ...`:

- B1 PR #640 head `ea0b99fe`: run `50649006328` success (667 s); merged push
  `2e9591bc` run `50650457534` success (802 s).
- B2 PR #642 head `04f35da8`: run `50667387200` success (651 s); merged push
  `a6ad143d` run `50668645978` success (732 s).
- B3 PR #643 head `13e62265`: run `50674696395` success (263 s) with sharded
  jobs (guards 2m58s, a11y 3m43s, shards 3m19s/2m37s, performance 46s,
  aggregator 5s, Rust 1m49s, macOS skipped); merged push `a217a17c` run
  `50675257992` success (325 s).

### Explicitly unavailable metrics

- Post-B4/B5 CI, review, PR size and review-to-merge values: this candidate is
  not pushed/merged at collection time. Full CI and the PR data will exist on
  the pushed head SHA; do not back-fill numbers before then.
- Local worker tokens, context size and compaction count: not collected from
  GitHub/git; the metrics report marks them `available: false`.
- Confirmed-vs-false-positive finding split and per-phase wall-clock time:
  verdict comments count findings only, and no local telemetry store is
  permitted in this Meta change.
- Local `check:local`/`check:affected`/`check:full` results for this B4+B5
  candidate are recorded in the handover checks section, not in the
  GitHub-derived metrics table. Measured locally on the candidate:
  `check:local` 17/17 in 42.6 s, `check:affected` 16/16 in 557.9 s (conservative
  fallback), `check:full` 33/33 in 480.5 s. These are local timings, not CI
  percentiles.

## Evaluation suite

`docs/evals/tasks.json` contains six real GridScalr tasks (bugfix,
schema-migration, seeded-defect review, feature/verification slice,
incident/revert control and a clean control), each with prompt/context,
acceptance oracle, hashed fixtures, runbook and scoring. Validate with
`node scripts/eval-pack.mjs --validate`; see [`README.md`](README.md).

The pack is runnable whenever the model, effort, prompt, skills or harness
changes. Fixture hashes and tests are pinned so a stale fixture fails
validation rather than silently changing the benchmark.

**Delivered B5 scope:** the workflow-metrics comparison above and the six-task
eval pack plus offline validator in `docs/evals/`. **Owner-approved deferral
(2026-12-20; #638 closed NOT PLANNED on 2026-12-21):** the timeboxed effort
comparison was already skipped, and the read-only worker subagent and DSH
sandbox pilots are not pursued because new models and agent harnesses arrive
constantly and GridScalr must not lock its workflow to a specific AI agent or
harness. No results are fabricated; the default model pin, effort and subagent
depth remain unchanged; OpenCode `2.1.4` remains the current tool standard and
the eval pack stays harness-neutral; no DSH dependency, network path or secret
was or will be added. The runbooks below remain unscheduled reference, not open
work or commitments.

## Effort comparison (timeboxed) — skipped; #638 closed NOT PLANNED

**Owner decision (2026-12-21):** #638 was closed as NOT PLANNED. The timeboxed
effort comparison is skipped; no results are fabricated; default model
pin/effort/subagent depth remain unchanged. This worker runs under
`.opencode/agents/worker.md`, which pins
`model: opencode-go/deepseek-v4.1-flash`, denies `subagent` and `question`,
and the current repository config has no per-run effort switch. Changing the
pin/effort in this change is explicitly forbidden without separate approval, and
leaving an uncommitted `#max` variant is forbidden. No second effort level was
run and no quality/token/latency numbers were invented.

Unscheduled reference runbook (not a commitment or open work):

1. Use an isolated worktree per effort level on the same base, with the same
   OpenCode `2.1.4` harness, skills directory, compaction settings and task
   pack.
2. Run the tasks in `docs/evals/tasks.json` at the default effort and at the
   harness's documented higher effort variant (for example `#max` in an
   isolated, temporary session configuration — never in a committed agent edit
   or the primary checkout).
3. Record the exact model/effort string, harness version, quality score per
   task, input/output tokens (or `unavailable`), wall latency, review
   precision/rounds and any findings.
4. Prefer the default unless the higher effort shows a measured quality or
   round reduction worth its cost; any pin change needs separate explicit
   approval and a recorded decision here.

**Decision now:** keep the default model pin and effort unchanged; no
uncommitted variants exist. The effort comparison is not pursued under #638
(closed NOT PLANNED 2026-12-21); any future model/effort change still needs
recorded eval data and separate explicit approval.

## Read-only worker subagent pilot (timeboxed) — not pursued; #638 closed NOT PLANNED

**Owner decision (2026-12-21):** #638 was closed as NOT PLANNED. The timeboxed
read-only worker subagent pilot is not pursued because new models and agent
harnesses arrive constantly, and GridScalr must not lock its workflow to a
specific AI agent or harness. No results are fabricated; default model
pin/effort/subagent depth remain unchanged; OpenCode `2.1.4` remains the
current tool standard and the eval pack stays harness-neutral. The worker agent
frontmatter denies `subagent: *` and `question: *`; the conductor alone may
spawn `worker`, `reviewer` and `explore`, and this change must not change
`experimental.subagent_depth` or model pin without prior data and explicit
approval. A worker cannot start the isolated read-only subagent pilot itself.

Unscheduled reference runbook (not a commitment or open work; no config change here):

- In a separate isolated config/worktree, add a read-only `explore` child for
  a small read-only investigation and a read-only verifier pass on one of the
  eval tasks; keep all edits in the parent worker.
- Measure: findings found/missed vs the single-context run, wall latency,
  token spend (or `unavailable`), context size/compaction count, and review
  precision/rounds.
- Cost/benefit hypothesis: read-only children can narrow large search spaces
  and give an independent verification pass, but add orchestration latency and
  must not get edit/push authority. No measured result is claimed.
- Decision now: keep `experimental.subagent_depth` unset and the three-role
  permission model unchanged. The read-only subagent pilot is not pursued
  under #638 (closed NOT PLANNED 2026-12-21); any future depth change still
  needs a Meta issue/PR with recorded eval data and explicit approval; never
  let children edit or merge.

## DeepSeek Harness (DSH) sandbox pilot — not pursued; #638 closed NOT PLANNED

**Owner decision (2026-12-21):** #638 was closed as NOT PLANNED. The DeepSeek
Harness (DSH) sandbox pilot is not pursued because new models and agent
harnesses arrive constantly, and GridScalr must not lock its workflow to a
specific AI agent or harness. No results are fabricated; default model
pin/effort/subagent depth remain unchanged; OpenCode `2.1.4` remains the
current tool standard and the eval pack stays harness-neutral. No DSH binary or
sandbox is available in this worktree/container: the worker shell allowlist
does not expose DSH, the repo has no DSH dependency (and none was or will be
added), and the sandbox recipe is offline by default with no model-provider
credentials. No DSH version, setup or results are invented.

Unscheduled reference runbook (not a commitment or open work):

1. Build/run DSH in the isolated container recipe from
   `docs/agent-security.md` (only the worktree mounted, no host credentials,
   restricted internal network/proxy if provider access is needed).
2. Record DSH version/commit, skills/subagents/compaction configuration,
   harness command, model/effort and network policy.
3. Run the same six `docs/evals/tasks.json` tasks and fixtures/hashes against
   OpenCode `2.1.4` on the same machine profile.
4. Compare quality, tokens, latency, review precision/rounds and failure
   modes; record preview/breaking-change risks (config drift, hook/permission
   parity, compaction semantics, secret handling).
5. Keep OpenCode as default unless a measured gain is documented; add no DSH
   dependency, network dependency or secret to app or CI.

**Decision now:** OpenCode `2.1.4` remains the current tool standard/default
harness; no DSH dependency, network path or secret is or will be added. The DSH
pilot is not pursued under #638 (closed NOT PLANNED 2026-12-21); the eval pack
stays harness-neutral and any future harness change still needs recorded eval
data and separate explicit approval.

## Phase C status

Phase C (epic #630) implements the prepared structural items: root `AGENTS.md`
slimming to a concise, budgeted core with path-scoped `AGENTS.md` files and
`check:agents`; the stacked PR policy (~1 500 changed lines / ~20 files); release
attestation/SBOM, immutable-release flow, CodeQL, dependency review and Scorecard
hardening; and the recurring workflow-metrics, epic retro and size-matched
incident/revert control-group cadence in `docs/evals/README.md`. The post-Phase-C
`AGENTS.md` size and fresh metrics are recorded in
`docs/plan/agent-workflow-handover.md` when measured. The owner decision
(2026-12-21) closed #638 as NOT PLANNED: the effort comparison was skipped and
the read-only-subagent and DSH sandbox pilots are not pursued, with no fabricated
results; OpenCode `2.1.4` remains the current tool standard and the eval pack
stays harness-neutral. Keep observing the verification-evidence and
reliability-checklist jobs before deciding whether to enforce either check.
