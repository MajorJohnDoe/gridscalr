## Summary

<!-- What changed, and why? -->

Closes #

Risk: Small | Feature | Foundation | Meta

<!-- Meta = CI/workflows, .opencode/**, AGENTS.md beyond pure docs, security,
check scripts, tests removed/skipped/weakened, coverage lowered, release/build
tooling. Meta needs explicit human approval: exact head SHA in chat by default,
or a scoped batch approval naming the effort/phase range and scope. -->

## Scope

- [ ] User-facing UI or workflow change
- [ ] Model, project format or migration change
- [ ] Export or report change
- [ ] Desktop shell or file I/O change
- [ ] Documentation only
- [ ] UI/flow change: verify skill run with command + exit code + artifact/hash or explicit `none` in Verification evidence
- [ ] New feature logic lives in a feature module; `App.ts`/`CanvasView.ts` only wire it
- [ ] File budgets are respected; `npm run check:file-budgets` and `npm run check:modules` pass
- [ ] Foundation findings register reviewed; new out-of-scope risks are in `docs/plan/foundation-findings.md`

Budget impact: <!-- none, or the files and line deltas this PR changes -->

Changed modules: <!-- e.g. src/features/toolChest/, scripts/, .github/workflows/ci.yml -->

Docs impact: <!-- "none", or "deferred — <what>", or list updated docs/screenshots -->

## Stacked PRs

<!-- Required check when this PR is above about 1 500 changed lines or 20 files,
     excluding pure migrations/generated files. The stack plan belongs in the issue
     before code; each layer gets its own review and CI against main, a delta
     re-review after a lower-layer change, and the whole stack enters the merge
     queue as a group. Meta approval is exact head SHA by default, or a scoped
     batch approval naming the scope and layers. -->

- [ ] Within the small-batch threshold, or not a stack (reason: )
- [ ] Stack plan recorded in the issue: layer <!-- N --> of <!-- M -->; base layer/branch: <!-- ... -->
- [ ] Each layer has its own independent review verdict matching its head SHA and its CI run against main
- [ ] Lower-layer changes were restacked and delta-reviewed; merge queue group preserves layer order
- [ ] Meta approval: exact head SHA by default, or a scoped batch approval covering this layer/scope (stack approval never covers another layer unless explicitly named)

## Spec trace

| Acceptance criterion | Test or file that proves it |
| --- | --- |
| <!-- ... --> | <!-- tests/... --> |

## Documentation impact

- [ ] `docs/user-guide.md` is up to date, or Docs impact says deferred
- [ ] `docs/workflows.md` is up to date for operations and property-management use, or deferred
- [ ] `docs/shortcuts.md` and the README shortcut table are up to date
- [ ] `README.md` reflects navigation, menus, panels, exports or architecture changes
- [ ] Affected screenshots were regenerated with `npm run docs:capture`
- [ ] `Help → About` still reads its version and schema from the code
- [ ] No screenshot shows a previous interface

## Verification

- [ ] `npm run check:local` — result: <!-- pass or failure details -->
- [ ] `npm run check:affected` — result: <!-- pass, conservative fallback, or docs-only no focused suites -->
- [ ] `npm run check:full` — result: <!-- pass for broad/release/offline verification, or why not required -->
- [ ] Focused suites: <!-- commands and outcomes -->
- [ ] Schema or migration change: previous-schema fixture, migration tests and round-trip tests pass
- [ ] Desktop shell change: `npm run tauri build -- --no-bundle` passes
- [ ] Rendered or interaction change: matching browser suite, `test:visual`, `test:a11y`, `test:touch-targets`, `test:ui-scale`
- [ ] UI/flow change verified with the verify skill (`.opencode/skills/verify/SKILL.md`): real app/harness run, changed surface exercised, observable output
- [ ] Test build (only when requested): label and artifact path, e.g. `exports/test-releases/<label>/`
- [ ] Manual test plan / steps and known risks or rollback

## Verification evidence

<!-- Required for every PR. One line per command, in the PR body or the head
     commit message. Artifact is a repository-relative path, sha256:<64 hex>,
     or the explicit word none. Do not leave the placeholders below. -->
<!-- gridscalr-verification -->
- command: | exit: | artifact:

## Notes for reviewers

- [ ] Independent review recorded for the current head SHA (comment with `<!-- gridscalr-review -->`, `Reviewed-commit`, `Verdict`, `Open P1/P2: none`)

<!-- Edge cases, manual checks, screenshots, follow-up work. -->
