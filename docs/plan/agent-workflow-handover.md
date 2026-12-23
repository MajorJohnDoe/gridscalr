# Agent workflow hardening handover

## State

- Current phase: Conductor issue-batch policy follow-up (Meta) — conductor-only `gh issue create` and scoped Meta batch approval
- Base SHA: 2b3d59e718a74ff8e6447b53f7e7b731535ffda9
- Next step: independent review of the local candidate, then Meta merge approval of the exact head SHA under the current exact-SHA gate (this policy PR is not self-covered; scoped batch approvals apply to later Meta PRs); remaining manual GitHub settings
- Open findings: none in the register; #630 is closed and Phase C is merged; #639 merged in #646; #638 is closed NOT PLANNED (owner decision 2026-12-21: effort comparison skipped, read-only-subagent and DSH sandbox pilots not pursued; OpenCode 2.1.4 remains the current tool standard and the eval pack is harness-neutral); #655 release dispatch merged as 87957635.

Separate docs-only handover PRs are skipped to save CI runs; handover updates
ride the phase or next phase PR.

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
- PR: #640 (squash merged)
- Commit: 2e9591bc267138433715f34e78e234f8b2d21f34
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
- Reviewer: code-review skill (independent reviewer subagent)
- Reviewed commit: ea0b99fec8612872f79e5ddda0beb4d6fcb857b8
- Verdict: pass
- Open P1/P2: none (round 1 failed on two P2 findings, fixed and resolved; delta re-review passed)

### Findings
- None new. `docs/plan/foundation-findings.md` unchanged (no open rows added).

### Checks
- Pre-change `check:local` baseline (base `39f4f3f2`): pass, 18/18 steps in 61.6 s.
- New `check:local` (parallel, concurrency 4, fail-fast): pass, 17/17 steps in 41.2 s (measured wall time 41 s; 20.4 s / ~33 % faster than baseline). One `tsc --noEmit` via `npm run build`; no duplicate type-check step.
- `check:affected`: `--list --base origin/main` confirmed conservative fallback (16 focused steps) because this change touches `scripts/`, `.github/`, config and shared files; focused mapping/CLI tests pass; `test:docs-capture` dry run passed 42 screenshots in 57 s.
- `check:full` (new full channel, one coverage run replacing unit tests, one `tsc --noEmit` via build, full-only steps exclusive): pass, 33/33 steps in 569.5 s (9.5 min).
- Focused tests: `npx vitest run tests/gateSteps.test.ts tests/affectedRules.test.ts tests/workflowMetrics.test.ts tests/localCiTooling.test.ts` — 4 files, 58 tests passed; `npx tsc --noEmit` passed; `eslint scripts` passed.
- Review round 1 fix checks: `npx vitest run tests/affectedRules.test.ts` 11 tests passed; `npm run check:docs` passed (386 links, 92 images, 42 screenshots); new `check:local` passed 17/17 in 41.0 s (41 s wall).
- CI: full CI run 50649006328 succeeded and MSIX run 50649006333 succeeded on the exact merged head; deferred P3s are tracked in #639.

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

## Phase B2 — Agent identities, role least privilege, allowlist/pre-execution hook, git hardening and sandbox

- Risk tier: Meta
- Issue: #635
- PR: #642 (squash merged)
- Commit: a6ad143da5bf5be1904a26b854d3bec30be91421
- Schema: unchanged

### Completed
- Verified the installed OpenCode 2.1.4 surface: ordered `permissions` with the built-in shell scanner, hard-deny `policies` (`tool.use`), project plugins under `.opencode/plugins/`, `ctx.permission.hook("evaluate")`, `ctx.tool.hook("execute.before")`, and `ctx.shell.hook("create.before")`.
- Configured role separation and least privilege in all three agent files while keeping the explicit `opencode-go/deepseek-v4.1-flash` model pin identical and leaving `experimental.subagent_depth` unchanged: worker supports branch work/push only, conductor is the only merge-intended role, reviewer is read-only with no write/comment/push/merge permission. Protected Meta paths remain editable by an authorised worker PR behind CODEOWNERS, the Meta tier and the human gate.
- Added a narrow shell allowlist in `.opencode/opencode.json` (default deny), hard-deny policies, and the fail-closed pre-execution plugin `.opencode/plugins/agent-shell-guard.js` over the pure parser/policy in `scripts/agent-shell-{parse,common,git-options,git-commands,commands,policy}.mjs`. The parser handles chains, subshells, env prefixes and base64-like encodings and fails closed on parse errors, unknown commands and encoded payloads. The tool `execute.before` hook enforces the complete command string because OpenCode's permission scanner omits declaration commands and `cd`. Remaining limitations are documented honestly in `docs/agent-security.md` (allowed interpreters and npm scripts still run with host authority).
- Added `scripts/agent-git-hardening.mjs`, `scripts/agent-git.mjs`, the shell-hook Git environment hardening, repo-config audit and worktree lock/locked-run/cleanup alignment in `docs/plan/conductor-prompt.md` and `.opencode/agents/conductor.md`; blocked `.git` writes/config/hooks/fsmonitor/filter changes and force worktree/branch removal.
- Added the reproducible container recipe (`sandbox/agent/Dockerfile`, `scripts/agent-sandbox.mjs`) with only the phase worktree mounted, `--read-only`, dropped capabilities, `--network none` default/restricted internal network option, no host credentials or home mounts, and an explicit statement that a worktree is not a security boundary.
- Added the exact human GitHub settings checklist in `docs/agent-security.md`: separate GitHub App/fine-grained tokens, minimal scopes and storage outside the repository, ruleset/branch protection, merge queue, required checks, labels, environments, CODEOWNERS and what remains explicit Meta chat approval because the repository has one owner account (current facts: legacy protection on `main` requires `Frontend tests and build` + `Rust format and check`, strict, admin bypass allowed; no rulesets; one owner).
- Added `tests/agentShellGuard.test.ts` attack/normal corpora plus parser, role and hook tests, `tests/agentShellSecurityRegression.test.ts` for Git option/secret-path hardening, full-command tool-hook enforcement, `gh auth status` token exposure, role-selectable `agent-git` and merged-config alignment, and `tests/agentSecurityPolicy.test.ts`/`tests/agentSecurityHardening.test.ts` config/pin/protected-path/secret-drift, plugin, Git-hardening, sandbox and documentation tests. No existing test was removed, skipped or weakened.
- Clarified that separate docs-only handover PRs are skipped to save CI runs; handover updates ride the next phase PR.

### Modules
- `.opencode/opencode.json`, `.opencode/agents/{conductor,worker,reviewer}.md`, `.opencode/plugins/agent-shell-guard.js`.
- `scripts/agent-shell-parse.mjs`, `agent-shell-common.mjs`, `agent-shell-git-options.mjs`, `agent-shell-git-commands.mjs`, `agent-shell-commands.mjs`, `agent-shell-policy.mjs`, `agent-git-hardening.mjs`, `agent-git.mjs`, `agent-sandbox.mjs` and their `.d.mts` declarations.
- `sandbox/agent/Dockerfile`, `.github/CODEOWNERS`.
- `tests/agentShellGuard.test.ts`, `tests/agentShellSecurityRegression.test.ts`, `tests/agentSecurityPolicy.test.ts`, `tests/agentSecurityHardening.test.ts`.
- `docs/agent-security.md`, `docs/plan/agent-workflow-handover.md`, `docs/plan/conductor-prompt.md`, `docs/security-policy.md`, `docs/testing.md`, `AGENTS.md`.

### Decisions
- OpenCode 2.1.4 has no single global shell binary hook; the plugin `tool.hook("execute.before")` is the fail-closed full-command decision point because shell permission resources omit declaration commands and `cd`. The `permission.hook("evaluate")` remains for file resources and defence in depth, with the config allowlist and `policies` hard-deny as fallback. The plugin catches its own errors, throws on a denied shell tool call or malformed/missing command input, refuses to load without the tool hook, and the config allowlist still fails closed if the plugin is missing.
- The shell guard is defence in depth, not a sandbox; container isolation and separate least-privilege identities carry the real boundary, and the human settings checklist records what GitHub cannot enforce with one owner account.
- Git hardening neutralises hooks, fsmonitor, pager, bare-repository discovery and interactive prompts via args/env; repo-controlled filter drivers are audited by pure helper/tests and the guard blocks config/hook/filter changes.
- Separate docs-only handover PRs are skipped to save CI runs and updates ride the next phase PR.

### Round 1 resolution
- Independent review round 1 failed on commit `6b92ec92de105c5c82ba48ded34bc32dd8815efb` with three verified P1 findings and three P3 notes; all are fixed locally in a new commit on top of it.
- P1 Git option/secret-path bug class: read-only Git options now block pager/external-program and arbitrary-file options including `--open-files-in-pager`/`-O`, `--ext-diff`, `--textconv`, `--output`, `--no-index`, `--show-signature` and `--ext-grep`; blame/grep/ls-files file options are path-validated; commit/add file options and forbidden modifiers are validated in attached short-flag clusters and `--flag=value` forms; secret path normalization catches `-F.env`, `--contents=.env` and similar across all roles.
- P1 `gh auth status --show-token`/`-t` is blocked for every role, including boolean values and combined short flags; hard-deny policies were added for the same token forms.
- P1 the plugin now enforces the policy on the complete shell command through `ctx.tool.hook("execute.before")`, failing closed on malformed/missing command input and refusing to load without the hook; tests simulate the scanner's resource-only event and cover `export`/`declare`/`readonly`, env-prefix and `cd` poisoning plus normal authoring commands.
- P3 fixed the duplicate `core.hookspath` override (platform null device), made `agent-git.mjs` role-selectable with explicit `--agent <role>` and fail-closed unknown roles (conductor instructions updated), and aligned `pwd`/`git branch -vv` across config, guard and normal corpus. No P3s deferred.

### Round 2 resolution
- Independent delta review round 2 failed on commit `96cb2ee78613ce013ed62b254b8004298d13014a` with one P1, two P2 findings and one P3 note; all are fixed locally in a new commit on top of it.
- R2-1 digit-prefixed short clusters: `scanShortToken` no longer short-circuits on a leading digit, so `-1O...`, `-1f.env` and mixed clusters reach forbidden/file/arg-taking handling; regression cases cover all roles.
- R2-2 long file-option abbreviations: file-taking long options resolve unique Git prefixes (including `--cont`, `--ignore-revs`, `--exclude-f`, `--exclude-p`, `--tem`, `--fil`, `--pathspec-from`) and validate the extracted value with `pathTokenSafe`, catching `.git`, secret and outside-root values for `--opt=value` and `--opt value`; ambiguous file-option prefixes fail closed. Normal read-only and commit flags remain allowed.
- R2-3 helper role binding: `scripts/agent-git-cli.mjs` shares parsing; the shell guard rejects any helper `--agent` claim that differs from the active agent role, validates helper Git args under that role, blocks `GRIDSCALR_AGENT_ROLE` environment prefixes and the helper ignores environment role escalation. Worker/reviewer cannot claim conductor; conductor helper form still works.
- P3 `matchesGlob` in the regression tests now mirrors OpenCode `Tb` including trailing `" .*"` optional matching, with a regression test for `git status *` matching `git status`.

### Round 3 resolution
- Independent delta review round 3 failed on commit `511df1060a803dc00a466e1d92e48b71a2612c94` with one verified P2 finding (R3-1) only; fixed locally in a new commit on top of it.
- R3-1 script path aliases: `isAgentGitScript` now normalizes backslashes, duplicate slashes, leading `./`, interior `.` and `..` segments and absolute/relative paths against the worktree root; malformed, glob, sensitive and escaping paths fail closed. `checkNode` uses the same normalized helper decision for path validation and helper role/Git binding, and regression tests cover every alias form for worker/conductor/reviewer plus non-helper `node scripts/*.mjs` commands.

### Review
- Reviewer: code-review skill (independent reviewer subagent, four rounds)
- Reviewed commit: 04f35da839e8fa2ce099e165126d11ea1ea27cdc (owner-authorized final round)
- Verdict: pass — round 1 fail (3 P1), round 2 fail (1 P1 + 2 P2), round 3 fail (1 P2), round 4 pass after owner authorization
- Open P1/P2: none

### Findings
- None new. `docs/plan/foundation-findings.md` unchanged (no open rows added). No deferred P3 findings; the three round 1 P3 notes were fixed in the phase.

### Checks
- Focused tests: `npx vitest run tests/agentShellGuard.test.ts tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts` — 3 files, 171 tests passed; `npx tsc --noEmit` passed; `eslint` on the changed scripts/tests passed.
- `check:local`: pass, 17/17 steps in 43.1 s (concurrency 4).
- `check:affected --base origin/main --concurrency 4`: conservative fallback selected every focused suite (16 focused steps because `.opencode/`, `scripts/`, tests and config changed); pass 16/16 in 475.2 s, covering robustness, all browser/accessibility/touch/UI-scale/visual suites, docs-capture dry run and Rust format/check/test.
- `check:full`: not run locally; this change does not alter the CI workflow, gate catalogue or cross-platform runtime code, and `check:affected` already ran every focused browser, accessibility, visual, docs-capture and Rust suite. Full CI (including the single coverage run and dependency audit) runs on the exact pushed head SHA.
- OpenCode 2.1.4 surface verification: a fresh copy of `.opencode/plugins/agent-shell-guard.js` loaded successfully with the permission-evaluate and shell hooks; `opencode debug agents` parsed the three agent configurations and merged permissions. The pre-existing `compaction.buffer` normalization warning is unchanged.
- Round 1 fix checks: `npx vitest run tests/agentShellGuard.test.ts tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts tests/agentShellSecurityRegression.test.ts` — 4 files, 242 tests passed; requested 3-file command `npx vitest run tests/agentShellGuard.test.ts tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts` — 3 files, 172 tests passed; `npm run check:local` pass 17/17 in 42.8 s; `npm run check:docs` pass (395 links, 92 images, 42 screenshots); `opencode --version` remains `2.1.4`, and `opencode debug agents` parsed the three roles with top-level `pwd` and `git branch -vv` allow rules. The parent candidate's `check:affected` 16/16 (475.2 s) remains applicable and was not rerun for this targeted security delta per the conductor instruction.
- Round 2 fix checks: `npx vitest run tests/agentShellGuard.test.ts tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts tests/agentShellSecurityRegression.test.ts` — 4 files, 261 tests passed; `npm run check:local` pass 17/17 in 42.4 s; `npm run check:docs` pass (395 links, 92 images, 42 screenshots); `opencode --version` remains `2.1.4`.
- Round 3 fix checks: `npx vitest run tests/agentShellGuard.test.ts tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts tests/agentShellSecurityRegression.test.ts` — 4 files, 262 tests passed; `npm run check:local` pass 17/17 in 41.8 s; `npm run check:docs` pass (395 links, 92 images, 42 screenshots).
- CI: full CI pull_request run [50667387200](https://github.com/MajorJohnDoe/gridscalr/actions/runs/50667387200) succeeded on the exact reviewed head `04f35da839e8fa2ce099e165126d11ea1ea27cdc` (frontend job 10m21s on the pre-B3 single-job layout); the merged main squash commit `a6ad143da5bf5be1904a26b854d3bec30be91421` was verified by push run [50668645978](https://github.com/MajorJohnDoe/gridscalr/actions/runs/50668645978) success.

### Next
- Phase B3, #636.

## Phase B3 — CI shards, single coverage run, isolated a11y and macOS gating

- Risk tier: Meta
- Issue: #636
- PR: #643 (squash merged)
- Commit: a217a17c79c418926f0402ba84cbfa674d00cad9
- Schema: unchanged

### Completed
- Split the frontend CI work into a guards job, an isolated Chromium-only `test:a11y` accessibility job, two grouped Chromium-only Playwright browser shards and a small separate performance job, all defined in `scripts/gate-steps.mjs` and invoked through `scripts/run-gate.mjs` channels.
- Kept the required `Frontend tests and build` check as a small always-reporting aggregator job with `needs` on `changes` and every frontend job, the unconditional `if: always()` gate, and a fail-closed decision script that fails on failure, cancellation, unexpected skips or missing results while allowing skipped shards only for intended docs-only/draft runs.
- Guards run the fast lane on every push/draft and the full guards lane with exactly one Vitest `test:coverage` run (no unit run, no duplicate `tsc --noEmit`) when a non-draft pull request or push to `main` changes a frontend file.
- Extended schema change classification (`ui`/`rust`/`schema`) with conservative schema paths, `SCHEMA_VERSION` base/head comparison and an all-true fallback. Windows and Ubuntu desktop builds stay strict when Rust/workflow/toolchain/schema files change; the best-effort macOS job runs only on a push to `main`, the existing `desktop-build` PR label or a schema change, never on an ordinary PR path. No branch-protection change and no new label.
- Enhanced `scripts/gate-parity.mjs` to cover guards, shards, performance, Rust and dependency channels with no dead duplicate CI step lists; updated the pure aggregation and workflow-metrics lane parsing for the split jobs.
- Added `tests/ciWorkflow.test.ts` (YAML parser from the existing `yaml` dependency) proving required job names, the aggregator's unconditional `if: always()` gate with no docs/draft condition, shard `needs`, isolated a11y, single coverage run/no duplicate tsc, macOS conditions, no manual step drift and aggregator fail/allow logic; extended `tests/gateSteps.test.ts`, `tests/localCiTooling.test.ts` and `tests/workflowMetrics.test.ts`.
- Recorded the full-lane target (roughly 5–6 min against the 763.5 s p50 baseline and 10m21s B2 run) for confirmation by full CI on the pushed head SHA; no Playwright caching, supply-chain work, dependency or product changes.

### Modules
- `.github/workflows/ci.yml`, `scripts/gate-steps.mjs`, `scripts/gate-parity.mjs`, `scripts/run-gate.mjs`, `scripts/ci-change-classes.mjs`, `scripts/workflow-metrics-rules.mjs`, `scripts/workflow-metrics.mjs`.
- New `scripts/ci-frontend-aggregate.mjs` and its `.d.mts`; updated `.d.mts` declarations for `gate-steps`, `gate-parity`, `ci-change-classes`, `workflow-metrics-rules`.
- `tests/gateSteps.test.ts`, new `tests/ciWorkflow.test.ts`, `tests/localCiTooling.test.ts`, `tests/workflowMetrics.test.ts`.
- `AGENTS.md`, `docs/testing.md`, `docs/agent-security.md`, this handover.

### Decisions
- Guards own all non-browser fast/full work; `ci-full-guards` is the local fast lane minus `unit-tests` plus the single `coverage` step. Browser shards reuse exclusive gate steps so suites never overlap a shared Vite port on a runner.
- The aggregator runs a checked-out pure JS script over `toJSON(needs)` rather than an inline shell test, so failure/cancel/skip decisions are unit-tested; it needs `changes` and every frontend job and fails closed when classification output is missing. Issue #636 said "no `if` on the aggregator", but GitHub skips a dependent job when a needed job fails, is cancelled or is skipped, and a skipped required check counts as success; the job therefore carries only the unconditional `if: always()` gate and no docs/draft/event condition, which is the minimum needed to satisfy the always-reporting and fails-on-failure/cancellation criteria.
- `test:a11y` is the sole step in the `browser-a11y` shard; the remaining Playwright suites are split into two shards of five steps each. Only Chromium is installed, in the browser and performance jobs.
- Schema changes join Rust/workflow/toolchain changes in requiring the strict desktop job; the macOS condition is desktop-required AND (schema change OR push to `main` OR `desktop-build` label). Manual `workflow_dispatch` classifies all files so `schema=true` and the full desktop matrix runs as documented.
- No Playwright browser cache is added in this batch; compare at least ~20 runs before considering one. No new dependencies, no test weakening and no branch-protection edits.

### Round 1 P3 resolution
- Independent review round 1 returned `pass-with-findings` with Open P1/P2 none on commit `be948b587bc11c705279e80fb3f7b6b1001da10d` and three trivial doc/comment notes. All three are fixed in a new local commit on top of it: the aggregator module header now describes the unconditional `if: always()` gate and its correct test file; `docs/testing.md` states that the full and CI full guards channels run the single coverage run and production build while browser shard channels contain only browser steps; the B2 CI line attributes pull_request run `50667387200` to reviewed head `04f35da8` and the merged main squash commit `a6ad143d` to push run `50668645978`. No P3 was deferred.

### Review
- Reviewer: independent review round 1 on `be948b587bc11c705279e80fb3f7b6b1001da10d` (`pass-with-findings`, Open P1/P2 none; three trivial P3 docs/comment notes fixed in local commit `13e62265c5d9422f69664678d7a88d12e4d34741`); delta review round 2 `pass`, Open P1/P2 none.
- Reviewed commit: 13e62265c5d9422f69664678d7a88d12e4d34741
- Verdict: round 1 pass-with-findings, delta round 2 pass
- Open P1/P2: none

### Findings
- None new. `docs/plan/foundation-findings.md` unchanged (no open rows added).

### Checks
- Focused tests: `npx vitest run tests/gateSteps.test.ts tests/localCiTooling.test.ts tests/ciWorkflow.test.ts tests/workflowMetrics.test.ts tests/agentSecurityHardening.test.ts` — 5 files, 71 tests passed.
- `npm run check:local`: pass, 17/17 steps in 41.4 s (concurrency 4) on the final candidate, including the one `tsc --noEmit` through `npm run build` and the full unit/robustness suites.
- `npm run check:affected -- --base origin/main --concurrency 4`: conservative fallback selected every focused suite because `.github/`, `scripts/`, tests and docs changed; pass 16/16 in 559.1 s (accessibility 156.4 s, visual 13.0 s, docs-capture 56.7 s, Rust format/check/test 82.7 s, robustness, all browser suites and docs capture). Re-run after the final aggregator `if: always()` gate and documentation wording edits only; no browser or Rust code changed.
- `npm run check:full`: pass 33/33 in 485.2 s (8.1 min) with exactly one `coverage` run replacing unit tests, one `tsc --noEmit` through build, dependency audit, performance budget (9.0 s), all browser/accessibility/touch/UI-scale/visual suites and Rust format/check/test. The final candidate reran the focused YAML/parity/aggregator tests and `check:local` after the `if: always()` edit.
- Full-lane duration target and measurement: pre-B1 full p50 763.5 s; B1 PR 10m30s and B2 PR 10m21s on the single frontend job; B3 target roughly 5–6 min from the parallel guards/a11y/two-shard/performance split.
- CI: full CI run [50674696395](https://github.com/MajorJohnDoe/gridscalr/actions/runs/50674696395) succeeded on exact reviewed head `13e62265c5d9422f69664678d7a88d12e4d34741` with the sharded layout: Frontend guards 2m58s, accessibility 3m43s, browser shards 3m19s and 2m37s, performance 46s, always-reporting aggregator Frontend tests and build 5s; Rust format and check 1m49s; macOS skipped on the ordinary PR; merged main push `a217a17c` run 50675257992 succeeded (325 s).
- `npm run check:docs`: passed.

### Next
- Combined B4+B5 (#637 + #638).

## Phase B4+B5 — Verification evidence, verify skill, property tests, reliability checklist, metrics and eval pack

- Risk tier: Meta
- Issues: #637 (B4) + #638 (B5) — pilot remainder deferred to open follow-up #638; delivered in one Meta PR by owner decision
- PR: #644 (squash merged; closes #637 and references open follow-up #638)
- Commit: e8775cca08000410b4ca6889346756cde7fa190b (squash commit)
- Reviewed head: 2247a5c63784f7d3b8e2d520a743e8aa308226a9
- Schema: unchanged

### Completed
- Added `.opencode/skills/verify/SKILL.md` (<20 KB) and registered it in `.opencode/skills/README.md`: starts the real browser fallback or Tauri smoke path, opens the demo/test project, exercises the changed surface and requires observable command output or a screenshot/artifact; required for UI/flow changes in `AGENTS.md`, `docs/plan/conductor-prompt.md`, `.opencode/agents/worker.md` and the PR template with no new runtime dependency.
- Added `tests/invariantProperties.test.ts` with deterministic property/differential tests in three critical invariant areas: schema 1-34 migration determinism/round-trip/idempotence on the committed fixture corpus (pre-category fixtures compared by canonical category slot while serialized IDs are idempotent), seeded geometry/units/quantity checks against an independent oracle, and byte-identical repeated flat/OCG PDF exports. No existing test removed, skipped or weakened; no real product defect was found (a first run exposed expected random default-category IDs for schema 1-2 fixtures, which are non-persistent until serialization and are canonicalized in the property view, matching the existing migration contract).
- Added `scripts/verification-evidence.mjs` + `.d.mts` (self-contained parser/check for `- command: <cmd> | exit: <code> | artifact: <path|sha256:...|none>` in the PR body or head commit message), extended `.github/pull_request_template.md` with the evidence block and UI/flow verify checkbox, and added `tests/verificationEvidence.test.ts` for complete/missing/`none`, markers/comments, CLI modes and base-commit CI wiring.
- Added the `Verification evidence` CI job on `pull_request` and `merge_group` with no path filter and no `needs`, loading the script from `BASE_SHA` via `git show` (never the PR copy; a rollout base without the script prints a notice). It defaults to observe (`VERIFICATION_EVIDENCE_MODE` unset, warns and exits 0), supports `off` and fail-closed `enforce`, and is not required. Documented the exact human step to enforce later: `gh variable set VERIFICATION_EVIDENCE_MODE --body enforce --repo MajorJohnDoe/gridscalr` and add the check as required. Tightened the existing `Review verdict` job to the same base-commit-only loading with a rollout notice instead of executing the PR copy.
- Extended `tests/agentSecurityPolicy.test.ts` to pin CODEOWNERS and Meta-tier coverage for `.github/`, `.opencode/`, `AGENTS.md`, `docs/plan/conductor-prompt.md`, `security/`, `scripts/`, `tests/`, `docs/evals/`, `docs/reliability-checklist.md` and sandbox; proves review/evidence/reliability gates load from the base commit and keeps protected Meta paths editable (no Edit-deny). Added the new jobs to `tests/ciWorkflow.test.ts`.
- Added `docs/reliability-checklist.md` and `scripts/reliability-checklist.mjs` with seven real incident-derived rows (PR #110/0.19.1 save/PDF failure, SVG compatibility #592-#601, page-scoped layer #107, OCG #257, scrollbar #496, Windows path #199, gate hardening #458). The script selects rows from changed files (a mixed diff triggers several, docs-only triggers none), prints check + real incident/issue link as advisory observe output, and is wired as the base-commit-loaded `Reliability checklist` CI job. `tests/reliabilityChecklist.test.ts` proves known triggers, no-trigger and doc/row sync. Escalation to a human after three failed fix attempts is documented in `AGENTS.md`, the conductor/worker prompts and the checklist.
- B5 metrics: ran B1's `scripts/workflow-metrics.mjs` on `main@a217a17c` with the same window/limits as the recorded pre-B1 baseline and documented the comparison, commands, suggested-goal evaluation and explicit unavailable fields in `docs/evals/report.md`. Post-B1-B3 full-window: fast 26 runs p50 216 s/p95 359.1 s/cancelled 73.1 %; full 74 p50 754.5 s/p95 942.3 s/failed 6.8 %; 50 merged PRs median 673.5 lines; 1.4 runs/PR; 1.3 review rounds; 11.4 findings/PR; reverts 0; AGENTS 1 256 lines/130 349 bytes. B3 sharded PR run 50674696395 was 263 s and merged push 325 s. Unavailable fields (post-B4/B5 CI/merge values, local tokens/compactions, confirmed/false-positive split) are marked rather than invented.
- B5 eval suite: added `docs/evals/README.md`, `docs/evals/tasks.json`, hashed fixtures under `docs/evals/fixtures/` and `scripts/eval-pack.mjs` + `tests/evalPack.test.ts` for six real GridScalr tasks (bugfix #620, schema 34 migration slice, seeded-defect review of real 0.19.1 floor-heating arc + #529 heading defects, SVG compatibility #599/#607, incident/revert control of the real floor-heating regression, and a real #529/#535 clean control). Each task records prompt/context, acceptance oracle, fixtures/SHA-256, runbook and scoring; offline CLI validates/show/prints hashes and rejects tampered/missing fixtures or secret/private-path content.
- B5 delivered non-pilot scope: the workflow-metrics baseline/post-B1-B3 report and the six-task real-task eval pack with hashed fixtures and offline validator. **Owner-approved deferral (2026-12-20):** the timeboxed effort comparison, read-only worker subagent pilot and DSH sandbox pilot are deferred to open follow-up issue #638; no results are fabricated; default model pin/effort/subagent depth remain unchanged. The report keeps their limitations and executable runbooks: `.opencode/agents/worker.md` pins `opencode-go/deepseek-v4.1-flash` and denies `subagent`/`question`, no per-run effort switch is available without separate approval, and no DSH binary/network/credentials exist in the sandboxed worker environment. No results were invented; the default model pin, `experimental.subagent_depth` and OpenCode default harness remain unchanged; no DSH dependency/network/secret is added.

### Modules
- `.opencode/skills/verify/SKILL.md`, `.opencode/skills/README.md`, `.opencode/agents/worker.md`.
- `scripts/verification-evidence.{mjs,d.mts}`, `scripts/reliability-checklist.{mjs,d.mts}`, `scripts/eval-pack.{mjs,d.mts}`.
- `.github/workflows/ci.yml`, `.github/pull_request_template.md`, `.github/CODEOWNERS`.
- `tests/invariantProperties.test.ts`, `tests/verificationEvidence.test.ts`, `tests/reliabilityChecklist.test.ts`, `tests/evalPack.test.ts`, updated `tests/agentSecurityPolicy.test.ts`, `tests/ciWorkflow.test.ts`, `tests/agentSecurityHardening.test.ts`.
- `docs/reliability-checklist.md`, `docs/evals/{README.md,tasks.json,report.md,fixtures/*}`, `docs/testing.md`, `docs/agent-security.md`, `AGENTS.md`, `docs/plan/conductor-prompt.md`, this handover.

### Decisions
- Verification evidence is a PR/commit traceability check, not a claim validator: it requires at least one complete evidence line, accepts explicit `none`, rejects placeholders/malformed lines, defaults to observe and never runs the PR's own copy of the gate script. It is not required in this PR; enforcement is a documented human step (variable + required check) after observation.
- The reliability checklist is advisory observe output from real incidents; no row is a hard gate, and the `agent-workflow-gates` row is broad on purpose because agent/CI/script changes affect the workflow surface.
- Property tests compare pre-category schema 1-2 fixtures by canonical category slot while asserting full round-trip idempotence after serialization; this reflects the existing migration contract that newly invented default category IDs are project-local until saved, not a product defect.
- **Owner-approved deferral (2026-12-20):** the timeboxed effort comparison, read-only worker subagent pilot and DSH sandbox pilot are deferred to open follow-up issue #638; no results are fabricated; default model pin/effort/subagent depth remain unchanged. The delivered B5 scope in this PR is the metrics report + six-task eval pack/validator; the eval pack and runbooks make the deferred runs reproducible when a human/conductor runs isolated sessions. No default model pin/effort/subagent-depth/harness change is made in this PR.
- The Phase B status summary is posted on epic #630 (B1-B3 merged, B4+B5 candidate pending merge, metrics/decisions/manual GitHub steps/Phase C proposals, pilots deferred to #638); the conductor will post the final merged status after merge. This handover file carries the per-phase evidence and open follow-up #638 reference; separate docs-only handover PRs remain skipped and updates ride the phase PR.

### Round 1 resolution
- Independent review round 1 on the initial local commit `f97a3c8a153b0e322d04f9a43da170dc32f6fd26` returned `fail` with three P1 spec findings (missing pilot results for #638 AC3-AC5), one P2 (epic #630 carrying the Phase B completion update while the handover claimed it), and two trivial P3 notes. The owner explicitly approved a scope deferral of the pilots: follow-up issue #638 now scopes the remaining effort comparison, read-only subagent pilot and DSH sandbox pilot, and the combined PR closes #637 and references #638.
- P1 resolution: `docs/evals/report.md`, `docs/evals/README.md`, `docs/testing.md` and this handover now explicitly record the owner-approved deferral to #638 ("no results are fabricated; default model pin/effort/subagent depth remain unchanged"), keep the limitation notes and executable runbooks, and name the delivered non-pilot B5 scope (metrics report + six-task eval pack/validator).
- P2 resolution: handover wording now states the Phase B status summary is posted on epic #630 and the conductor will post the final merged status after merge, with the open follow-up #638 reference; it does not duplicate the epic comment.
- P3 resolution: `scripts/reliability-checklist.mjs` now matches case-insensitive rawSvg Tool Chest paths (`src/features/toolChest/io/rawSvgToolIntake.ts`, `src/features/toolChest/rawSvgTools.ts`) without broadening unrelated toolChest files, with tests; `docs/evals/report.md` relabels the AGENTS.md size as the post-B1-B3 figure to refresh in Phase C.

### Review
- Independent review round 1 on `f97a3c8a153b0e322d04f9a43da170dc32f6fd26`: `fail` (three P1 pilot-result deferral findings, one P2 epic-summary wording finding and two trivial P3 notes); owner approved deferring the pilots to open follow-up #638, the conductor posted the Phase B status summary on epic #630, and the worker fixed the P3 notes in local commit `2247a5c63784f7d3b8e2d520a743e8aa308226a9`.
- Delta re-review round 2 on `2247a5c63784f7d3b8e2d520a743e8aa308226a9`: `pass`, Open P1/P2 none.
- Reviewed commit: 2247a5c63784f7d3b8e2d520a743e8aa308226a9
- Verdict: round 1 fail, delta round 2 pass
- Open P1/P2: none

### Findings
- No product defect or new open register row. The owner-approved deferral of the B5 effort/subagent/DSH pilots to #638 is recorded in `docs/evals/report.md`, `docs/evals/README.md` and the State header; no fake data was invented. #637 is closed; #638 remains open for the deferred pilots.

### Checks
- Focused tests: `PATH=… npx vitest run tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts tests/ciWorkflow.test.ts tests/reviewVerdict.test.ts tests/verificationEvidence.test.ts tests/reliabilityChecklist.test.ts tests/evalPack.test.ts tests/invariantProperties.test.ts` — 8 files, 91 tests passed.
- `node scripts/eval-pack.mjs --validate` — 6 tasks validated, all fixture hashes match.
- Metrics: `PATH=… node scripts/workflow-metrics.mjs --since 2026-11-16T00:00:00Z --limit 100 --pr-limit 50 --base HEAD --json` — post-B1-B3 report recorded in `docs/evals/report.md` (baseline recorded earlier at `39f4f3f2`; unavailable fields explicitly marked).
- `npm run check:docs`: pass (400 links, 92 images, 42 screenshots).
- `npm run check:local`: pass, 17/17 steps in 42.6 s (concurrency 4), one `tsc --noEmit` via build.
- `npm run check:affected -- --base origin/main --concurrency 4`: conservative fallback selected all 16 focused steps (scripts/CI/tests changed); pass 16/16 in 557.9 s (accessibility 156.6 s, browser suites, docs-capture 56.2 s, Rust format/check/test).
- `npm run check:full`: pass, 33/33 steps in 480.5 s with exactly one coverage run replacing unit tests, dependency audit, performance budget (8.9 s), browser/accessibility/touch/UI-scale/visual suites and Rust format/check/test.
- Round 1 fix checks (follow-up commit): `PATH=… npx vitest run tests/reliabilityChecklist.test.ts tests/evalPack.test.ts tests/verificationEvidence.test.ts tests/invariantProperties.test.ts tests/ciWorkflow.test.ts` — 5 files, 64 tests passed; handover/policy focused run including `tests/agentSecurityHardening.test.ts` — 6 files, 74 tests passed; `npm run check:docs` pass (400 links, 92 images, 42 screenshots); `npm run check:local` pass, 17/17 steps in 42.6 s (323 files, 3 875 tests). Parent `check:affected` 16/16 (557.9 s) and `check:full` 33/33 (480.5 s) remain applicable; targeted delta not rerun.
- Full CI on the pushed head SHA remains the CI authority; push waited for the independent local review verdict and was a single ready PR closing #637 and referencing #638.
- Merged facts: PR #644 squash merged to `e8775cca08000410b4ca6889346756cde7fa190b`; reviewed head `2247a5c63784f7d3b8e2d520a743e8aa308226a9`; full CI run `50682345364` succeeded on that exact head with the sharded lane and observe jobs green; #637 closed; #638 remains open for the deferred effort/read-only-subagent/DSH pilots.

### Next
- Phase C (#630): AGENTS.md slimming + `check:agents`, stacked PR policy, release supply-chain hardening and eval/retro cadence.

### Subsequent status (2026-12-21)
- Owner decision: #638 was closed as NOT PLANNED; the effort comparison was already skipped, and the read-only worker subagent and DSH sandbox pilots are not pursued because new models and agent harnesses arrive constantly and GridScalr must not lock its workflow to a specific AI agent or harness. OpenCode `2.1.4` remains the current tool standard, the eval pack stays harness-neutral, and no default model pin/effort/subagent-depth/harness change or DSH dependency/network/secret was or will be added. See P3 cleanup — #639.

## Phase C — AGENTS slimming and check:agents, stacked PR policy, supply-chain hardening and eval/retro cadence

- Risk tier: Meta
- Issue: #630 (combined Phase C; references follow-up #638; does not close #638)
- PR: #645 (squash merged; closed #630 and references follow-up #638)
- Commit: 973157058facc84e9af0217eec8a01f6ac4be80a (squash commit)
- Reviewed head: b8fc2ed32a1763db4a611ab4cc02fb488e1632fa
- Schema: unchanged

### Completed
- R-10: Slimmed root `AGENTS.md` to `236` lines / `15,119` bytes inside the `150–250` line / `10–15 KB` budget while preserving the product/data-integrity/security/command/workflow rules and required pointer-with-trigger links; moved architecture/test/schema detail into `docs/architecture.md`, `docs/testing.md` and `docs/project-file.md`; added concise path-scoped `AGENTS.md` files for `src-tauri/`, `src/features/`, `tests/` and `scripts/`; added `check:agents` (`scripts/check-agents.mjs` + pure `scripts/agent-policy-rules.mjs`/`agent-doc-rules.mjs` + `agent-rules.mjs`/`.d.mts` + `package.json` script) and wired the `agents` step into the shared gate catalogue, local/CI fast/full parity and `check:local`; it guards root budget/required pointers, path files, model-pin parity across the three agent files, permissions/no-subagent-depth baseline, every `SKILL.md` under 20 KB with a description, skills README table/provenance/licence/third-party review rule, relative/skill links and required relocated-rule content in linked docs; `tests/checkAgents.test.ts` proves each failure. Skills sync removed obsolete 400-word lines from `code-review` and updated the skills README differences/table plus `retro`; `verify`/`phase-ledger` remain accurate; no model pin/subagent-depth change.
- R-11: Documented the stacked PR policy (~1 500 changed lines / 20 files excluding pure migrations/generated files; stack plan in the issue before code; layers such as L1 schema/migration+fixtures, L2 model/IO, L3 UI, L4 tests/docs; per-layer review and CI, delta re-review, merge-queue group; smaller batches default; Meta approval and auto-merge unchanged) consistently in `AGENTS.md`, `docs/plan/conductor-prompt.md`, `.github/ISSUE_TEMPLATE/phase.yml` and `.github/pull_request_template.md`; `tests/workflowHardening.test.ts` pins the consistency.
- R-08: Verified and pinned release/supply-chain actions (`actions/attest` v4.2.2, `anchore/sbom-action` v0.24.4, `github/codeql-action` v4.39.7, `actions/dependency-review-action` v5.0.1, `ossf/scorecard-action` v2.6.0). The release `checksums` job generates an SPDX SBOM, creates build-provenance and SBOM attestations for every downloaded artifact plus `SHA256SUMS.txt`, runs `gh attestation verify` (default provenance and `--predicate-type https://spdx.dev/Document`) before uploading `gridscalr-checksums`/`gridscalr-sbom`, and holds `id-token: write`/`attestations: write`/`artifact-metadata: write` only on that job. All workflow checkouts use `persist-credentials: false`; every job has `timeout-minutes` (including `pages.yml`); write permissions are job-scoped (Pages write/id-token only on deploy). Added `codeql.yml` (`javascript-typescript` + `rust`, `build-mode: none`, pinned Rust toolchain), `dependency-review.yml` (fail on moderate) and `scorecard.yml` (optional default-branch SARIF), all pinned, timeout-capped and least-privilege. Updated `docs/releasing.md` with the draft -> upload all assets -> verify -> publish immutable-release flow, attestation verification and scanning/Scorecard settings; updated `docs/agent-security.md` human-only supply-chain checklist and `docs/testing.md` release verification; `tests/workflowHardening.test.ts` pins the workflow/doc invariants. No tags, releases, GitHub settings or invented SHAs.
- R-12/R-15: Documented the recurring cadence in `docs/evals/README.md` — Monthly workflow metrics (read-only collector), epic retro routing lessons to checks/templates/skills/ADRs, and incident/revert eval with size-matched clean control groups (±25%, same tier/area) and evidence rules (unavailable fields explicit, no telemetry, no fabricated results); referenced the existing eval pack/report and #638 pilots (subsequently closed NOT PLANNED on 2026-12-21), and updated `docs/testing.md`, `docs/evals/report.md`, the `retro` skill and skills README. No automatic model/effort/subagent-depth/harness change.
- Handover updated with B4+B5 merged facts: PR #644, squash commit `e8775cca08000410b4ca6889346756cde7fa190b`, reviewed head `2247a5c63784f7d3b8e2d520a743e8aa308226a9`, CI run `50682345364`, #637 closed, #638 pilots (later closed NOT PLANNED on 2026-12-21); state header advanced to Phase C base `e8775cca`; separate docs-only handover PRs remain skipped and updates ride the phase/next PR.

### Modules
- `AGENTS.md`, `src-tauri/AGENTS.md`, `src/features/AGENTS.md`, `tests/AGENTS.md`, `scripts/AGENTS.md`; `docs/{architecture,testing,project-file,releasing,agent-security}.md`, `docs/plan/conductor-prompt.md`, `docs/evals/{README,report}.md`, `docs/plan/agent-workflow-handover.md`.
- `scripts/agent-policy-rules.mjs`, `scripts/agent-doc-rules.mjs`, `scripts/agent-rules.mjs`, `scripts/agent-rules.d.mts`, `scripts/check-agents.mjs`, `scripts/gate-steps.mjs`, `package.json`.
- `tests/checkAgents.test.ts`, `tests/workflowHardening.test.ts`, `tests/gateSteps.test.ts`, `tests/agentSecurityHardening.test.ts`.
- `.opencode/skills/{README.md,code-review/SKILL.md,retro/SKILL.md}`; `.github/workflows/{ci,release,pages,docs-capture,msix,codeql,dependency-review,scorecard}.yml`; `.github/ISSUE_TEMPLATE/phase.yml`, `.github/pull_request_template.md`.

### Decisions
- Root `AGENTS.md` stays at 236 lines / 15,119 bytes; `check:agents` enforces 150–250 lines and 10–15 KB for root, ≤80 lines/6 KB for path files, `<20,000` bytes for every `SKILL.md`, one model pin (`opencode-go/deepseek-v4.1-flash`), no `subagent_depth` drift, the permissions baseline and required relocated-rule content in linked docs.
- Use `actions/attest` v4.2.2 directly for both provenance and SBOM (`sbom-path`) instead of deprecated wrapper actions; SBOM generated with pinned `anchore/sbom-action` without release upload; only the release `checksums` job receives attestation write/id-token permissions and verifies both attestations with `gh attestation verify` before artifact upload.
- CodeQL uses `javascript-typescript` and `rust` with `build-mode: none` and installs Rust via the existing pinned `dtolnay/rust-toolchain`; dependency review fails on moderate; optional Scorecard runs on the default branch only. Secret-scanning push protection, immutable releases, CodeQL/dependency-review enablement and the protected release environment stay documented human-only settings; no tags/releases/settings/network/telemetry/runtime deps were added.
- Stacked PR policy documents the threshold/stack plan/layer review/CI/delta re-review/merge-queue flow without changing smaller batches, Meta approval per exact head SHA or auto-merge.
- #638 was closed NOT PLANNED (owner decision 2026-12-21): the effort comparison was skipped and the read-only-subagent/DSH pilots are not pursued; OpenCode `2.1.4` remains the current tool standard and the eval pack stays harness-neutral. No results were fabricated and no pin/effort/depth/harness change or DSH dependency/network/secret was or will be made.

### Round 1 resolution
- Independent review round 1 on `9bc4cb05f6117c64d0ac8f780e89914cae3dc91b` returned `fail` with one verified P2 (relocated root rules missing) and one P3 (stale AGENTS size counts); fixed in a new local commit on top (no amend).
- P2 resolution: restored the exact type-label list (`bug`, `enhancement`, `refactor`, `tech-debt`, `tooling`, `tests`, `post-release`, `dependencies`, `documentation`) and milestone-scope rule (`Use milestones for release scope, not priority labels. Only work that is actually planned for a release belongs in its milestone; everything else stays in the backlog.`) in a real `## Issue labels, milestones and P3` section of `docs/plan/conductor-prompt.md`, with the complete issue-tracking bullets (issue/PR units, small-fix escape, `Closes #N`, multi-issue PR, scope/AC/decisions in issue, implementation/verification in PR, no TODO, findings register open-only, alerts, rolling P3). Root `AGENTS.md` now links to `docs/plan/conductor-prompt.md#issue-labels-milestones-and-p3`; `check:agents` gained `REQUIRED_DOC_RULES`/`requiredDocRuleProblems`, which verifies root pointer needles plus the required heading/type-label/milestone/archive rules in linked docs and the deferred-doc clearing rule in `docs/releasing.md`; `tests/checkAgents.test.ts` proves missing section/rule/pointer failures (no longer just a backticked path substring).
- Restored deferred-documentation clearing (`Deferred documentation is cleared before a release tag, or earlier when the user asks for a documentation pass.`) in `docs/releasing.md` (and `docs/testing.md` plus the root docs bullet) so it is discoverable before a release tag.
- Restored the handover archive rule (`Archive old phases so the conductor reads only the current state`) in root `AGENTS.md`, `docs/plan/conductor-prompt.md` step 11, worker prompt and handover template note, and the required-doc rule test.
- Audit of `e8775cca:AGENTS.md` for other dropped unique rules: relocated the start-of-session behind/read-`git show origin/main:<path>`/never-report-before-fetch wording into `docs/plan/conductor-prompt.md` step 2; `Routine feature work does not need a version bump`, `no automatic release job or automatic GitHub Release publishing without an explicit decision` and `The site must never name a version that is not published` into `docs/releasing.md`; `CI is authoritative on the exact SHA that gets merged`, docs-only changes still needing correct links/images/anchors/instructions, shortcut-catalogue updates in the same change, `check:security`/`check:cycles`/`check:versions`/`test:csp` details and the `Review verdict` job details into `docs/testing.md`; `default_agent` new-session/open-session/switch-agent exception and the fresh-context separated-axes independence rationale into `docs/agent-security.md`; `A new responsibility gets a new file, not a larger existing one` into `src/features/AGENTS.md`. Confirmed existing linked equivalents for the schema gate (conductor schema addendum + `docs/project-file.md`), file/Rust command caps (ADR 0013 + `docs/testing.md`), findings/alerts, and release/site details.
- P3 resolution: root `AGENTS.md` is now `236` lines / `15,119` bytes (comfortable margin under 150–250 / 15 KB); updated the stale Phase C size references in this handover from 15,355/15,359 to 15,119 bytes.

### Review
- Independent review round 1 on `9bc4cb05f6117c64d0ac8f780e89914cae3dc91b`: `fail` (one verified P2 relocated rules, one P3 stale counts); fixed in local commits for delta re-review.
- Reviewed commit: b8fc2ed32a1763db4a611ab4cc02fb488e1632fa
- Verdict: pass on the final reviewed head; Meta merge approved and squash-merged as `97315705`
- Open P1/P2: none

### Findings
- No new product defect or open `docs/plan/foundation-findings.md` row; no out-of-scope findings. P3 backlog #639 remains; follow-up #638 is closed NOT PLANNED (owner decision 2026-12-21; effort comparison skipped, read-only-subagent/DSH pilots not pursued).

### Checks
- Focused Vitest (9 files): `npx vitest run tests/checkAgents.test.ts tests/workflowHardening.test.ts tests/gateSteps.test.ts tests/ciWorkflow.test.ts tests/actionPins.test.ts tests/agentSecurityHardening.test.ts tests/agentSecurityPolicy.test.ts tests/localCiTooling.test.ts tests/releaseArtifactCheck.test.ts` — 134 tests passed.
- `node scripts/check-agents.mjs` — passed: root `AGENTS.md` 236 lines / 15,119 bytes; 3 agent pins; 12 skills; 26 pointer files.
- `node scripts/check-action-pins.mjs` — passed: 79 pinned references across 17 actions (unchanged by round-1 rules/docs delta).
- `node scripts/check-docs.mjs` — passed: 410 links, 92 images, 42 screenshots.
- `npm run lint` / `npm run format:check` — passed; Prettier applied formatting to the new/changed script and test changes.
- `npm run check:local` — passed 18/18 steps in 39.8 s (concurrency 4), including `check:agents` (236 lines / 15,119 bytes), 325 test files / 3,899 tests, robustness and one `tsc --noEmit` via build.
- Parent `check:affected` 16/16 in 551.3 s and `check:full` 34/34 in 473.5 s remain applicable per the conductor instruction (round-1 delta is focused rules/docs only, no gate/workflow/behavior change).
- No tag, GitHub Release, release upload, GitHub setting, network/telemetry dependency, model pin/effort/subagent-depth change, product behavior/schema change or new dependency was made; external action SHAs remain the verified pinned values; #638 was later closed NOT PLANNED (owner decision 2026-12-21).
- Merged facts: PR #645 squash-merged to `973157058facc84e9af0217eec8a01f6ac4be80a`; reviewed head `b8fc2ed32a1763db4a611ab4cc02fb488e1632fa`; CI run `50757698419`, CodeQL run `50757698512` and MSIX run `50757698354`; #630 closed; #638 later closed NOT PLANNED (owner decision 2026-12-21; effort comparison skipped, read-only-subagent/DSH pilots not pursued).

### Next
- Phase C complete / remaining manual GitHub settings (immutable releases, CodeQL/dependency-review/secret-scanning/Scorecard settings, observe->enforce decisions, separate identities checklist); #638 closed NOT PLANNED (2026-12-21; pilots not pursued, workflow harness-neutral); Meta merge approval of the exact head SHA.

### Phase C after merge
- Phase C complete and merged as `973157058facc84e9af0217eec8a01f6ac4be80a` (PR #645); #630 closed; #638 closed NOT PLANNED (owner decision 2026-12-21; effort comparison skipped, read-only-subagent/DSH pilots not pursued); handover state refreshes ride the next phase PR (separate docs-only handover PRs skipped).

## P3 cleanup — #639

- Risk tier: Meta
- Issue: #639
- PR: #646 (squash merged)
- Commit: 29d3996f25a6c1a888713534e8045b1b016b39ae
- Schema: unchanged

### Completed
- Routed `.github/workflows/release.yml`'s dependency gate through `node scripts/run-gate.mjs --step dependencies -- --report-dir dependency-reports`, sharing the `scripts/gate-steps.mjs` definition with CI while keeping the `dependency-audit` artifact, report directory and `build` dependency on the gate.
- Added `sharedStepInvocationProblems()` in `scripts/gate-parity.mjs` and extended `tests/gateSteps.test.ts`/`tests/workflowHardening.test.ts`; a missing, duplicated or direct dependency invocation now fails, and `release.yml` is pinned to the shared invocation and artifact wiring.
- Updated stale schema 1–33 migration corpus/current-schema wording to 1–34 in `docs/testing.md` and `docs/architecture.md` (including the 33 → 34 migration and `tests/schema34.test.ts`), plus the gate documentation for the release dependency invocation.
- Updated the handover with Phase C merged facts and the current #639 state; `tests/agentSecurityHardening.test.ts` pins the new state and merged facts.
- Applied the owner decision (2026-12-21) closing #638 as NOT PLANNED across `docs/evals/README.md`, `docs/evals/report.md`, `docs/testing.md`, the handover state/Phase C/#639 references and pinned tests: the effort comparison was already skipped, the read-only worker subagent and DSH sandbox pilots are not pursued, OpenCode `2.1.4` remains the current tool standard, the eval pack stays harness-neutral, and the runbooks remain unscheduled reference only.

### Decisions
- Keep the release `dependencies` job's report directory (`dependency-reports`), artifact name `dependency-audit`, `if: always()` upload and `build` dependency unchanged; only the invocation routes through the shared catalogue.
- Leave historical release notes, plans, archives and unrelated docs untouched; only the two #639 rows, direct doc accuracy for the release gate and the #638 owner decision changed.

### Owner decision (2026-12-21)
- Issue #638 was closed as NOT PLANNED: the effort comparison was already skipped, and the read-only worker subagent pilot and DSH sandbox pilot are also not pursued because new models and agent harnesses arrive constantly and GridScalr must not lock its workflow to a specific AI agent or harness. No default model pin/effort/subagent-depth/harness change and no DSH dependency/network/secret was or will be added; no results were fabricated.
- Documented #638 as closed NOT PLANNED in the eval docs, testing docs, handover current-state references and pinned tests; runbooks stay unscheduled reference.

### Round 1 P3 resolution
- Independent review round 1 on `0e7243a0af5bc3efd449033769d1f891e5a05261` returned `pass-with-findings`, Open P1/P2 none; the single in-scope P3 noted that `sharedStepInvocationProblems()` did not flag an extra `run-gate.mjs --step dependencies` invocation with different or missing arguments alongside the exact expected line. Hardened `scripts/gate-parity.mjs` to report any additional mismatched run-gate invocation for the step as drift and added focused regression cases in `tests/gateSteps.test.ts` for wrong `--report-dir` and missing arguments alongside the exact invocation; the valid `ci.yml` and `release.yml` invocations remain accepted. The historical append-only handover wording P3 was intentionally left historical, clarified by the current State header and subsequent status.
- Checks: focused Vitest `tests/gateSteps.test.ts tests/workflowHardening.test.ts` — 2 files, 27 tests passed; `npm run check:local` pass 18/18 in 41.7 s (325 test files / 3,901 tests); parent `check:affected` 16/16 and `check:full` 34/34 remain applicable.

### Checks
- Focused Vitest: `npx vitest run tests/agentSecurityHardening.test.ts tests/gateSteps.test.ts tests/workflowHardening.test.ts tests/ciWorkflow.test.ts tests/actionPins.test.ts` — 5 files, 58 tests passed.
- `npm run check:actions`: pass (79 pinned references across 17 actions).
- `npm run check:docs`: pass (410 links, 92 images, 42 screenshots).
- `npm run check:local`: pass 18/18 steps in 40.9 s (concurrency 4), including 325 test files / 3,901 tests, robustness, docs and one `tsc --noEmit` via build; rerun on the final docs log pass 18/18 in 42.8 s.
- `npm run check:affected -- --base origin/main --concurrency 4`: conservative fallback selected all 16 focused steps because `.github/`, `scripts/` and tests changed; pass 16/16 in 557.9 s (accessibility, browser/UI/touch/visual suites, docs-capture dry run and Rust format/check/test).
- `npm run check:full`: pass 34/34 steps in 480.5 s with one coverage run replacing unit tests, dependency audit (2.4 s), performance budget, browser/accessibility/touch/visual suites and Rust format/check/test.
- `node scripts/reliability-checklist.mjs --base origin/main`: 1 advisory row (`agent-workflow-gates`); addressed by `check:local`, `check:affected` and `check:full`.
- Delta commit checks (2026-12-21 owner decision): focused Vitest `tests/agentSecurityHardening.test.ts tests/workflowHardening.test.ts` — 2 files, 18 tests passed; `npm run check:agents` pass; `npm run check:docs` pass (411 links, 92 images, 42 screenshots); `npm run check:local` pass 18/18 in 40.6 s (325 test files / 3,901 tests); parent `check:affected` 16/16 (557.9 s) and `check:full` 34/34 (480.5 s) remain applicable to this docs/tests delta.

### Next
- Independent review, then Meta merge approval of the exact head SHA.

## Conductor main-sync guard follow-up (Meta)

- Risk tier: Meta
- Issue: none in GitHub (owner chat request; `gh issue create` is denied by the B2 conductor guard; the PR documents the owner request and Phase C guard gap)
- Branch: `fix/conductor-main-sync` (worktree `/tmp/opencode/gridscalr-conductor-sync`)
- Base: `29d3996f25a6c1a888713534e8045b1b016b39ae` (after #639 merged in #646)
- PR: pending independent review and Meta merge approval
- Schema: unchanged

### Completed
- Allowed only role `conductor` and only the exact command `git merge --ff-only origin/main` in `scripts/agent-shell-git-commands.mjs` (in that argument order; no extra flags, options, refs, remotes, pathspecs, `-c` overrides or helper/alias chains). All other merge forms stay denied for conductor, worker and reviewer.
- Wired `.opencode/opencode.json` and `.opencode/agents/conductor.md`: the generic merge hard-deny policy was narrowed to dangerous merge variants that do not match the exact command, the conductor keeps the generic `git merge *` permission deny and adds the exact allow after it (last-match-wins), and worker/reviewer have no merge allow.
- Extended guard/security tests (`agentShellGuard`, `agentShellSecurityRegression`, `agentSecurityPolicy`, `agentSecurityHardening`, `checkAgents`) and updated `scripts/agent-policy-rules.mjs` baseline for the exact allow, the narrowed policies and the generic-policy guard.
- Updated `docs/agent-security.md`, `AGENTS.md` and `docs/plan/conductor-prompt.md` with the single narrow conductor fast-forward exception and the clean/on-main/behind check.

### Decisions
- Keep the exception exact and narrow: only `conductor`, only `--ff-only origin/main` after `merge`; global `-c` overrides remain denied for merge even if a hardening override would otherwise be accepted.
- Keep defense in depth: OpenCode default shell deny and conductor `git merge *` deny remain, dangerous merge variants stay hard-denied by policies, and the fail-closed plugin still enforces role plus exact arguments.
- No product, schema, dependency, model-pin, effort, subagent-depth, release, GitHub settings or tag change.

### Checks
- Focused Vitest: `npx vitest run tests/agentShellGuard.test.ts tests/agentShellSecurityRegression.test.ts tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts tests/checkAgents.test.ts` — 5 files, 317 tests passed.
- `npm run check:local`: pass 18/18 steps in 39.5 s (concurrency 4), including agent rules (root `AGENTS.md` 237 lines / 15,162 bytes), docs (411 links, 92 images, 42 screenshots), 325 test files / 3,939 tests, robustness and one `tsc --noEmit` via build.
- `npm run check:affected -- --base origin/main --concurrency 4`: conservative fallback selected all 16 focused steps because `.opencode/`, `scripts/`, tests and docs changed; pass 16/16 in 550.2 s (robustness, browser/UI/touch/visual, accessibility, docs-capture dry run and Rust format/check/test).
- Full CI runs on the exact pushed head SHA after independent review.

### Next
- Independent review of the exact local commit, then Meta merge approval of the exact head SHA.

## Conductor issue-batch policy follow-up (Meta)

- Risk tier: Meta
- Issue: none in GitHub (owner chat request; `gh issue create` was denied by the prior conductor guard; owner requested conductor issue creation and scoped Meta batch approval)
- Branch: `meta/agent-issue-batch-policy`
- Base: `2b3d59e718a74ff8e6447b53f7e7b731535ffda9`
- PR: pending independent review and Meta merge approval
- Schema: unchanged

### Completed
- Allowed conductor-only `gh issue create` in `.opencode/agents/conductor.md` and `scripts/agent-shell-gh.mjs`: strict required non-empty `--title`, exactly one of `--body` or `--body-file` (worktree-safe path/secret checks), optional `--repo` only `MajorJohnDoe/gridscalr`, optional non-empty comma-separated `--label`; rejects other/duplicate/empty flags, secrets/unsafe paths, mismatched repos and chained/injected abuse. Worker and reviewer frontmatter deny `gh issue create *`; common config allowlist unchanged; policy rules/tests pin conductor-only allow, denials and no generic hard-deny block.
- Defined scoped batch Meta approval (explicit owner chat naming effort/phase range and scope) across `AGENTS.md`, `docs/plan/conductor-prompt.md`, `.opencode/agents/conductor.md`, `docs/agent-security.md`, `scripts/AGENTS.md`, `.github/pull_request_template.md` and this handover: default remains exact head SHA approval; covered Meta PRs merge only after independent review `pass`/`pass-with-findings`, no open P1/P2, green required checks + full CI on the exact head SHA and a posted PR/SHA record; new commits in scope need fresh review/CI, while new phases, scope/acceptance changes, `fail` verdicts or ambiguous/expired approvals need fresh explicit approval. Test-build gating, review-before-push, required checks, role boundaries and human-only GitHub settings unchanged.
- Updated focused tests and pins (`agentShellGuard`, `agentShellSecurityRegression`, `agentSecurityPolicy`, `checkAgents`, `workflowHardening`, `agentSecurityHardening`); no tests removed, skipped or weakened.
- This policy PR itself follows the current exact-SHA Meta approval gate; scoped batch approvals apply to later Meta PRs.

### Decisions
- Keep `gh issue create` out of the common `.opencode/opencode.json` allowlist; enforce conductor-only role through conductor frontmatter plus worker/reviewer denies and fail-closed guard.
- Keep scoped batch approval narrow and explicit: it never covers a new phase/scope, changed acceptance criteria, a `fail` verdict, ambiguous/expired approval, or another layer unless named; every covered PR still needs its own review/CI on the exact SHA and posted record.

### Round 1 P2 resolution
- Independent review on `574b4f6f09296c431fdd8e04f4e093c3f3e42e43` returned `fail` with one verified P2: `.github/CODEOWNERS` still required explicit human approval of the exact head SHA only. Updated its Meta-surface comment to say exact head SHA by default, or a covering owner-scoped batch approval with review and CI still applying, and pinned the new wording in `tests/agentSecurityPolicy.test.ts`.
- Fix checks: `npx vitest run tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts tests/checkAgents.test.ts tests/workflowHardening.test.ts` — 4 files, 42 tests passed; `npm run check:agents` and `npm run check:docs` passed; `npm run check:local` passed 18/18 in 47.4 s; `npm run check:affected -- --base origin/main --concurrency 4` passed 16/16 in 508.7 s; `node scripts/reliability-checklist.mjs --base origin/main` triggered only `agent-workflow-gates`, addressed by the two gates.

### Checks
- Focused Vitest: `npx vitest run tests/agentShellGuard.test.ts tests/agentShellSecurityRegression.test.ts tests/agentSecurityPolicy.test.ts tests/checkAgents.test.ts tests/workflowHardening.test.ts tests/agentSecurityHardening.test.ts` — 6 files, 430 tests passed.
- Delta focused Vitest (Round 1 P2): `npx vitest run tests/agentSecurityPolicy.test.ts tests/agentSecurityHardening.test.ts tests/checkAgents.test.ts tests/workflowHardening.test.ts` — 4 files, 42 tests passed; `npm run check:agents` and `npm run check:docs` passed.
- `npm run check:local`: pass 18/18 steps in 48.3 s (concurrency 4), including `check:agents` (root `AGENTS.md` 239 lines / 15,353 bytes), docs (411 links, 92 images, 42 screenshots), 347 test files / 4,125 tests, robustness and one `tsc --noEmit` via build; the first run caught Prettier formatting in two changed test files, fixed and rerun.
- `npm run check:affected -- --base origin/main --concurrency 4`: conservative fallback selected all 16 focused steps because `.github/`, `.opencode/`, `scripts/`, tests and docs changed; pass 16/16 in 589.3 s (robustness, browser/UI/touch/visual/a11y/ui-scale suites, docs-capture dry run and Rust format/check/test).
- `node scripts/reliability-checklist.mjs --base origin/main`: 1 triggered advisory row (`agent-workflow-gates`), addressed by `check:local` and `check:affected`.
- `npm run check:full`: not run locally; this change does not alter the CI workflow, gate catalogue or cross-platform runtime code, and `check:affected` already ran every focused suite including browser, accessibility, visual, docs capture and Rust; full CI runs on the pushed head SHA after independent review.

### Next
- Independent review of the local commit, then current exact-SHA Meta merge approval (this policy change applies to later Meta PRs until merged).
