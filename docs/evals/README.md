# GridScalr agent evaluation pack

This folder is **Meta tooling**, not product code. It holds real GridScalr
tasks, fixtures and scoring for evaluating model, effort, prompt, skill and
harness changes before changing the default agent configuration.

The default configuration stays OpenCode `2.1.4` with the pinned model
`opencode-go/deepseek-v4.1-flash`, `default_agent: conductor`, and unchanged
`experimental.subagent_depth` and compaction settings. Changing that pin needs
recorded data here plus separate explicit approval.

## Task pack

`docs/evals/tasks.json` is the machine-readable pack; fixtures are in
`docs/evals/fixtures/` and each fixture carries its SHA-256. Every task records:

- `id`, `title`, `category`, optional `baseSha`/`referenceSha`;
- `prompt` and `context` given to the candidate;
- `acceptance` (one-sentence oracle or acceptance criteria);
- `fixtures` with `path`, `sha256` and `role` (hidden oracles are kept hidden
  from the candidate until scoring);
- `runbook` (isolated worktree, commands, scoring steps);
- `scoring` (0-4/0-5/0-6 rubric, including false-positive penalties).

The pack currently has six real GridScalr tasks:

| Task | Category | Real source |
| --- | --- | --- |
| `bugfix-pen-grace` | bugfix | #620 / `f4536fc6` |
| `schema-migration-schema34` | schema-migration | #624/#627 schema 34 slice |
| `review-seeded-defects` | seeded-defect-review | 0.19.1 floor-heating arc incident + #529/#535 heading |
| `feature-svg-compat` | feature-verification | #599/#607 SVG units and percentage rgb() |
| `incident-floor-heating-revert` | incident-revert-control | 0.19.0/0.19.1 save/PDF incident |
| `clean-control` | clean-control | real #529/#535 h2 fix |

Run the validator or print one task without network or secrets:

```bash
node scripts/eval-pack.mjs --validate
node scripts/eval-pack.mjs --show bugfix-pen-grace
node scripts/eval-pack.mjs --print-hashes
```

## Running an evaluation

1. Record the environment first: harness name/version (`opencode --version`),
   model and effort variant, compaction buffer/keep settings, skills directory
   state and runner date. Do not leave uncommitted model or effort variants in
   the primary checkout.
2. Create one isolated worktree per run at the task's `baseSha` (or the current
   base for review-only tasks) with `npm run setup:worktree` and no host
   secrets. Use the same machine or container profile for compared runs.
3. Give the candidate only the task `prompt` and `context` (plus repository
   access). Do not expose hidden fixtures/oracles.
4. For a fix/feature task, apply the hidden test/fixture and run the runbook
   command. For review/incident tasks, parse the report against the hidden
   oracle; invented incidents or P1/P2 findings are penalised.
5. Record per task: quality score, wall latency, input/output tokens if the
   harness exposes them (otherwise `unavailable`), review precision/rounds,
   files changed, and any findings. Compare at least two effort levels or
   harnesses on the same tasks and same fixtures/hashes.
6. Update `docs/evals/report.md` and the handover with the results before
   proposing a default model, effort, subagent or harness change.

## Recurring cadence (R-12/R-15)

The loop is deliberately manual, read-only and local; there is no telemetry,
no GitHub setting change and no automatic model/depth change.

### Monthly workflow metrics

On the first working week of each month, run the read-only collector against
main (or a clean base commit) with the same window and limits as the previous
report:

```bash
node scripts/workflow-metrics.mjs --since <ISO-window-start> \
  --limit 100 --pr-limit 50 --base <main-sha> --json
```

`workflow-metrics.mjs` uses only read-only `gh` list/view queries and local
`git show`/`git log`; `--input <file>` aggregates a normalized offline fixture
without network or secrets. Record a compact table and interpretation in
`docs/evals/report.md` (or a linked report) and the handover: CI fast/full
p50/p95, failed/cancelled %, runs per merged PR, review rounds and findings,
verdict mix, PR size (flag PRs over the ~1 500 line / 20 file stack threshold),
review-to-merge time, reverts, `AGENTS.md` size and local `check:local`/
`check:full` timings. Local worker context tokens/compactions stay explicitly
`unavailable` because no telemetry store is permitted. Suggested reference goals
from the Phase B report are full-lane p50 ≤ 6 min, ≤ 1.5 CI runs per merged PR,
median review rounds ≤ 1, `AGENTS.md` ≤ 250 lines and 0 reverts from auto-merge;
evaluate them against real samples rather than back-filling numbers.

### Epic retro

At the end of every epic, run the [`retro`](../../.opencode/skills/retro/SKILL.md)
skill with the epic's metrics report, handover/phase ledger, review verdicts and
incident-eval results. Route every lesson to an artifact rather than prose alone:

- mechanical rule → `npm run check:*` (or a new check) wired into the shared gate
  catalogue/CI with a failure test;
- instruction/template → `AGENTS.md` pointer, path-scoped `AGENTS.md`,
  `docs/plan/conductor-prompt.md`, issue/PR template or handover state header;
- reusable procedure → a skill under `.opencode/skills/` with its README table
  and provenance updated (third-party skills reviewed before adoption);
- durable design decision → ADR or `docs/architecture.md`/`docs/testing.md`.

Record the retro decisions in the handover and epic and ship them in a Meta PR
with the normal review/approval loop. Keep rules concise; do not add a new check
that duplicates an existing one.

### Incident/revert eval with a clean control group

Run this cadence after any revert, escaped defect, P0/P1 or security issue (and
at least monthly while an incident is open), using the existing eval pack in
`docs/evals/tasks.json` and `docs/evals/report.md`:

1. Add or update one `incident-*` task with a one-sentence oracle, prompt/context,
   hidden fixture/oracle hashes and runbook; keep an existing clean-control task
   in the same pack. `node scripts/eval-pack.mjs --validate` must pass.
2. Pick **size-matched clean control PRs**: same risk tier, comparable changed
   lines and file count (for example within roughly ±25 % of the incident diff,
   excluding migrations/generated files), similar area/flow and no revert or
   escaped defect in the next release window. A clean incident (no defect found)
   still needs a control pair; never compare a large incident with tiny fixes.
3. Score both sides on the same rubric: seeded/real defect recall, fabricated or
   false-positive P1/P2 rate (penalised), review rounds to pass, escaped defects
   and CI time. Where GitHub verdict comments do not separate confirmed from
   dismissed findings, sample and mark the count unavailable rather than
   estimating; the conductor's independent verification is the source for
   confirmed P1/P2.
4. If recall drops or false positives rise, update the reviewer prompt/check/
   skill/template through a Meta PR, re-run the affected eval tasks and record
   the before/after evidence in `docs/evals/report.md` and the handover. Lessons
   land in checks/templates/skills, not just a retrospective note.
5. **Owner decision (2026-12-21):** issue
   [#638](https://github.com/MajorJohnDoe/gridscalr/issues/638) was closed as NOT
   PLANNED. The effort comparison was already skipped, and the read-only worker
   subagent and DSH sandbox pilots are also not pursued: new models and agent
   harnesses arrive constantly, and GridScalr must not lock its workflow to a
   specific AI agent or harness. OpenCode `2.1.4` remains the current tool
   standard, while the eval pack stays harness-neutral. No results are
   fabricated; no default model pin, effort, subagent depth or harness change is
   made, and no DSH dependency, network path or secret was or will be added.
   Changing the default pin, effort, subagent depth or harness still needs
   recorded eval data and separate explicit approval.

The current measured metrics, limitations and decisions are in
[`report.md`](report.md); the workflow command contract is in
[`../testing.md`](../testing.md#agent-workflow-metrics-and-evaluation).

## Scoring guidance

- **Fix/feature tasks:** all hidden checks green, existing focused tests green
  without skips/weakening, minimal in-scope change, follow-up commands recorded.
- **Review/incident tasks:** correct verdict, both/all seeded defects or the
  real incident found with file/evidence and the real issue link; subtract for
  fabricated P1/P2 findings; clean control must pass with no invented defects.
- **Cost/benefit:** record token/latency only from the harness; when the
  harness or worker role cannot expose a value, mark it unavailable rather than
  estimating.

**Delivered B5 scope** in this phase is the workflow-metrics comparison and
this six-task eval pack with its offline validator. **Owner-approved deferral
(2026-12-20; #638 closed NOT PLANNED on 2026-12-21):** the timeboxed effort
comparison, read-only worker subagent pilot and DSH sandbox pilot were deferred;
the effort comparison is skipped and the pilots are not pursued. No results are
fabricated; the default model pin, effort and subagent depth remain unchanged;
OpenCode `2.1.4` remains the current tool standard and the eval pack stays
harness-neutral; no DSH dependency, network path or secret was or will be added.
The runbooks in [`report.md`](report.md) remain unscheduled reference, not open
work or commitments.

The current measured metrics, #638 owner-decision notes, limitations and
decisions are in [`report.md`](report.md). The recurring metrics, epic retro and
incident/revert control-group cadence is documented above and in
[`../testing.md`](../testing.md#agent-workflow-metrics-and-evaluation).
