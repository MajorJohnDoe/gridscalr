# Agent workflow hardening handover

## State

- Current phase: B1 — shared gate steps, fast local gate, check:affected and workflow-metrics baseline (issue #634)
- Base SHA: 39f4f3f2c3052d91442a99d6a9f06eb6fdf96a39
- Next step: B2 (#635)
- Open findings: none

## Phase A — Meta gate, review-before-push and agent configuration

- Risk tier: Meta
- Issue: #631
- PR: #633
- Commit: 39f4f3f2c3052d91442a99d6a9f06eb6fdf96a39
- Schema: unchanged

### Completed
- Added the Meta risk tier and explicit human approval of the exact head SHA before merge.
- Added review-before-push with verified P1/P2 findings and delta re-review, one push per ready PR candidate, PR and issue templates, P3 hygiene, worktree/handover hygiene, the explicit model pin, early compaction and the phase ledger.
- Added `.github/CODEOWNERS` protection for Meta surfaces, including `scripts/`, and the observe-mode review-verdict check in #632.
- Recorded the 2026-12-20 local gate baseline: `npm run check:local` ran 18 sequential steps in 61.6 s on base `39f4f3f2`.

### Review
- Reviewer: code-review skill
- Reviewed commit: 39f4f3f2c3052d91442a99d6a9f06eb6fdf96a39
- Verdict: pass

### Findings
- None open.

### Next
- Phase B1, #634.

## Phase B1 — Shared gate catalogue, fast local gate, check:affected and metrics baseline

- Risk tier: Meta
- Issue: #634
- PR: pending (local candidate on `meta/agent-gates-local-affected`)
- Commit: pending local candidate (see PR head after push)
- Schema: unchanged

### Completed
- Added the shared pure gate-step catalogue (`scripts/gate-steps.mjs`) with local/full/CI channels and step dependencies, plus `scripts/gate-parity.mjs` `parityProblems()`; `check-local.mjs` and CI (`scripts/run-gate.mjs`) consume the same catalogue, and `tests/gateSteps.test.ts` fails parity when a step is missing from either side.
- Parallelised independent `check:local` steps in a bounded pool (default concurrency 4, `--concurrency`/`GRIDSCALR_GATE_CONCURRENCY`) with buffered non-interleaved output, a PASS/FAIL/SKIP summary and fail-fast by default (`--no-fail-fast` to continue); dependent steps stay ordered and full-only steps are exclusive/sequential.
- Full and CI full lanes run one `test:coverage` step replacing the unit step (no duplicate Vitest run) and one `tsc --noEmit` through `npm run build`; `check:full` remains broad/release/offline verification.
- Added `npm run check:affected` (`scripts/affected-rules.mjs`, `scripts/check-affected.mjs`) with base-ref plus working-tree diff and conservative fallback for global/config/shared/unknown files or failed diffs.
- Included `scripts/` in ESLint and fixed existing script lint findings without weakening rules or tests.
- Added `scripts/workflow-metrics.mjs`/`workflow-metrics-rules.mjs` with deterministic parser/aggregation tests, read-only `gh`/git collection, offline `--input` fixtures and explicit unavailable local-only fields.
- Updated `AGENTS.md`, `CONTRIBUTING.md`, `docs/plan/conductor-prompt.md`, `.opencode/agents/`, `.github/pull_request_template.md`, `docs/testing.md`, `docs/dialog-guidelines.md` and the architecture map for the new command contract.
- Review round 1 fix: updated `CONTRIBUTING.md` checks to the new contract (`check:local` + `check:affected`, `check:full` broad/release/offline with one coverage run replacing the unit step); added `src/features/projectImport/` to the save/page/source affected classification with a regression test.

### Modules
- `scripts/gate-steps.mjs`, `scripts/gate-parity.mjs`, `scripts/gate-runner.mjs`, `scripts/check-local.mjs`, `scripts/run-gate.mjs`, `scripts/affected-rules.mjs`, `scripts/check-affected.mjs`, `scripts/workflow-metrics.mjs`, `scripts/workflow-metrics-rules.mjs` and their `.d.mts` declarations.
- `.github/workflows/ci.yml`, `eslint.config.mjs`, `package.json`.
- `tests/gateSteps.test.ts`, `tests/affectedRules.test.ts`, `tests/workflowMetrics.test.ts`.
- `CONTRIBUTING.md`, docs listed above and this handover.

### Decisions
- `npm run build` stays `tsc --noEmit && vite build`; the production build is the one type check per lane, so the duplicate standalone type-check step was removed rather than weakening `npm run build`.
- Full-only steps are exclusive so browser suites (shared Vite port) and cargo commands never overlap; the fast lane pool is bounded and fail-fast by default.
- Unknown/global/config/shared files and a failed diff select every focused suite; `check:affected` never silently skips.
- CI consumes the catalogue through `scripts/run-gate.mjs` channels/steps; B1 keeps one frontend job and leaves sharding to B3.
- Workflow-metrics durations exclude cancelled runs; review-to-merge uses GitHub reviews or verdict-comment timestamps; local-only worker context/compactions are explicit unavailable objects.

### Review
- Reviewer: conductor independent review (reviewer subagent)
- Reviewed commit: f0eae88811373868ce94f608357a9347bf70609a (round 1)
- Verdict: fail (round 1) — two P2 findings and three P3 notes returned for delta re-review
- Round 1 resolution: P2 `CONTRIBUTING.md` stale check contract fixed locally; P2 epic #630 baseline already resolved by conductor's baseline comment; P3 `projectImport` affected classification fixed with test; P3 `.github/workflows/release.yml` direct dependency command deferred to rolling issue #639; pre-existing schema 1–33 doc lines remain #639.
- Open P1/P2: none after local fix; delta re-review pending on review-fix commit

### Findings
- None new. `docs/plan/foundation-findings.md` unchanged (no open rows added).

### Checks
- Pre-change `check:local` baseline (base `39f4f3f2`): pass, 18/18 steps in 61.6 s.
- New `check:local` (parallel, concurrency 4, fail-fast): pass, 17/17 steps in 41.2 s (measured wall time 41 s; 20.4 s / ~33 % faster than baseline). One `tsc --noEmit` via `npm run build`; no duplicate type-check step.
- `check:affected`: `--list --base origin/main` confirmed conservative fallback (16 focused steps) because this change touches `scripts/`, `.github/`, config and shared files; focused mapping/CLI tests pass; `test:docs-capture` dry run passed 42 screenshots in 57 s.
- `check:full` (new full channel, one coverage run replacing unit tests, one `tsc --noEmit` via build, full-only steps exclusive): pass, 33/33 steps in 569.5 s (9.5 min).
- Focused tests: `npx vitest run tests/gateSteps.test.ts tests/affectedRules.test.ts tests/workflowMetrics.test.ts tests/localCiTooling.test.ts` — 4 files, 58 tests passed; `npx tsc --noEmit` passed; `eslint scripts` passed.
- Review round 1 fix checks: `npx vitest run tests/affectedRules.test.ts` 11 tests passed; `npm run check:docs` passed (386 links, 92 images, 42 screenshots); new `check:local` passed 17/17 in 41.0 s (41 s wall).
- CI: pending push after review.

### Next
- Phase B2, #635.

## Baseline metrics — `main@39f4f3f2` (pre-B1)

Collected 2026-12-20 before B1 merged with:

```bash
node scripts/workflow-metrics.mjs --since 2026-11-16T00:00:00Z \
  --limit 100 --pr-limit 50 --base 39f4f3f2 --json
```

Read-only `gh` run/PR list and local `git show`/`git log`; 100 completed CI
runs in the window and the 50 newest merged PRs. Durations exclude cancelled
runs. Local-only fields (worker context tokens, compactions) were explicitly
unavailable.

| Metric | Baseline at `39f4f3f2` |
| --- | --- |
| CI fast-lane runs | 27: p50 202.5 s, p95 349.4 s, failed 0 %, cancelled 70.4 % (19) |
| CI full-lane runs | 73: p50 763.5 s (12.7 min), p95 983.7 s (16.4 min), failed 9.6 %, cancelled 1.4 % |
| Merged PRs | 50; median 617 changed lines, p95 13 437 lines, average 2 638.1 lines / 37.6 files |
| CI runs per merged PR | 1.5 average (75 matched runs) |
| Review rounds | 65 verdict comments across 50 PRs (1.3 average per PR) |
| Findings from verdict comments | 582 total (11.6 average per PR); verdicts: 22 pass, 30 pass-with-findings, 13 fail |
| Review → merge time | 42 samples; median 0.0 h (verdict posted immediately before merge), p95 10.3 h, average 1.7 h |
| Reverts | 0 |
| `AGENTS.md` size | 1 174 lines / 120 335 bytes |
| Local wall time before B1 | `npm run check:local`: 18 sequential steps in 61.6 s |

Local wall time after B1: `npm run check:local` ran 17 parallel fast-lane steps
in 41.2 s (41 s measured wall time) at concurrency 4, 20.4 s / ~33 % faster than
the 61.6 s sequential baseline above.
