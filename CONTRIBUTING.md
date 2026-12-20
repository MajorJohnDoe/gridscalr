# Contributing to GridScalr

Thanks for helping. GridScalr is a local-first desktop app for measuring PDF and
TIF drawings. Contributions are accepted under the MIT License.

## Ground rules

- The app must stay local-first. Do not add accounts, cloud sync, telemetry,
  crash reporting or network dependencies without an explicit decision in an
  issue first.
- Never commit customer drawings, personal data, credentials or `.env` files.
  Use `fixtures/industrial-plan.pdf` or a drawing you are allowed to share.
  `exports/`, `temp_test_plans/` and `artifacts/` are ignored on purpose.
- Symbol artwork must be original. Do not trace, copy or scan figures from
  SS-EN ISO 7010, SS-EN ISO 14617, IEC 60617, a commercial symbol library or any
  other published standard. Contributions are accepted under the MIT License,
  and the built-in symbols must keep the disclaimer in `docs/limitations.md`.
  They are inspired by common Swedish and European practice, not certified
  reproductions and not a substitute for legally required signage.
- Keep one logical change per pull request. Do not mix refactors with features.
- Read `AGENTS.md` before changing behaviour; it lists the product invariants
  (hidden items never render or export, locked items stay visible, one bulk
  action is one undo step, and so on).

## Development setup

Requirements: Node.js 22.12 or newer, npm 10 or newer, Rust 1.89.0 or newer and
the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your
platform.

```bash
npm ci
npm run tauri dev
```

Browser-only UI work:

```bash
npm run dev
```

The browser fallback can read files through the picker and download exports, but
native paths, recents and autosave recovery need the desktop shell.

## Checks before a pull request

Prepare the checkout once. In a phase worktree this replaces a symlinked
`node_modules`, which breaks the PDF.js worker import in Vitest:

```bash
npm run setup:worktree          # real npm ci install; leaves a real node_modules alone
npm run setup:worktree -- --browser   # also install Chromium for the browser suites
```

Run the same fast gate as CI plus the affected-file suites from the repository
root:

```bash
npm run check:local
npm run check:affected
```

`npm run check:local` is the parallel fast lane from the shared step catalogue
in `scripts/gate-steps.mjs`. It covers the guard scripts, documentation, the
site build and check, formatting, lint, translations, themes, the Vitest unit
and robustness suites and the production build (which includes the one
`tsc --noEmit`). Independent steps run in a bounded pool with buffered,
non-interleaved output, a PASS/FAIL/SKIP summary and fail-fast by default
(`--no-fail-fast` continues after failures; `--concurrency <n>` changes the
pool size). `npm run check:affected` maps changed files against a base ref plus
staged, unstaged and untracked files to focused suites: UI changes select the
browser suites, save/page/source changes select `tests/robustness/`, Rust
changes select `cargo fmt --check`, `cargo check` and `cargo test --lib`, and
visual/docs-capture changes select `test:visual` and the docs-capture dry run.
Global, config, shared or unknown files and a failed diff fall back
conservatively to every focused suite. Use `--base <ref>` to compare with
another base and `--list` to print the selected steps. See
[`docs/testing.md`](docs/testing.md#local-gate-worktree-setup-and-ci-lanes) and
`AGENTS.md` for the full contract.

For broad, release or offline CI-equivalent verification, run the full gate. It
runs the fast lane with the unit step replaced by one coverage run, then the
dependency audit, every browser and accessibility suite, the performance budget
and the Rust format, check and test commands; full-only steps run sequentially:

```bash
npm run check:full
```

Changes that touch the desktop shell also need:

```bash
npm run tauri build -- --no-bundle
```

`npx tsc` is TypeScript 7. ESLint uses the official `@typescript/typescript6`
alias because TypeScript 7 does not ship a compiler API yet; keep both aliases
in `package.json` when updating TypeScript.

Focused UI and canvas regressions:

```bash
npm run test:ui
npm run test:canvas
npm run test:count
npm run test:touch
```

## Tests and fixtures

- `npm test` runs the Vitest suite for the model, project files, hit testing,
  TIFF parsing, PDF export, Markdown and autosave.
- `npm run fixture` regenerates `fixtures/industrial-plan.pdf`.
- `npm run docs:demo` regenerates `fixtures/demo-project.gridscalr`.
- TIFF fixtures live in `fixtures/tiff/`.
- Do not delete fixtures without checking which tests depend on them.

## Documentation

Documentation is part of the change, not a follow-up:

- Update `docs/shortcuts.md` and the shortcut table in `README.md` when a
  shortcut changes.
- Update `README.md` when navigation, panels, exports or the architecture map
  change.
- Keep `Help → About` accurate. The version comes from `package.json` and the
  schema version from `SCHEMA_VERSION`; never hardcode them in help content.
- When a visible screen changes, run `npm run docs:capture` and review the
  affected screenshots.
- `GRIDSCALR_DOCS_STRICT=1 npm run check:docs` is the release gate for
  documentation.

If documentation is deliberately deferred, say so in the pull request:
`Docs impact: deferred — <what>`.

## Commits and branches

- Branch from `main`: `feat/layers-panel`, `fix/pdf-export`, `docs/releasing`.
- Use the imperative mood and a Conventional Commits prefix where it helps:
  `feat: add count measurement tool`, `fix: exclude hidden layers from CSV export`.
- Keep the subject under ~72 characters and explain the why in the body.
- Never force-push `main`.

## Pull requests

The template asks for scope, documentation impact and the verification you ran.
A pull request is ready when CI is green and the documentation is either updated
or explicitly deferred.

## Releases

Releases are cut manually by the maintainer. See `docs/releasing.md`.

## Code of conduct

Participation is covered by `CODE_OF_CONDUCT.md`. Report security issues through
the private advisory flow in `SECURITY.md`.
