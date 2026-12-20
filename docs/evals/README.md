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
(2026-12-20):** the timeboxed effort comparison, read-only worker subagent
pilot and DSH sandbox pilot are deferred to open follow-up issue
[#638](https://github.com/MajorJohnDoe/gridscalr/issues/638); no results are
fabricated; the default model pin, effort and subagent depth remain unchanged.

The current measured metrics, pilot deferral notes, limitations and decisions
are in [`report.md`](report.md).
