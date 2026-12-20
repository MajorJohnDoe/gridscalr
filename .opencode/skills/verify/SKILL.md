---
name: Verify
description: Run the app or its real browser/smoke harness and produce observable evidence (command exit code plus screenshot/artifact/hash) for a changed UI or flow surface. Use before handing off any UI, panel, dialog, canvas, theme, import, export or workflow change.
---

> **Repository context.** `AGENTS.md` is authoritative and `docs/testing.md` is
> the command catalogue. The demo project is `fixtures/demo-project.gridscalr`
> with `fixtures/industrial-plan.pdf`; the browser fallback harness is
> `scripts/ui-harness.mjs`. Verification evidence goes on a machine-readable
> line in the PR body or head commit message:
> `- command: <cmd> | exit: <code> | artifact: <path|sha256:...|none>`.
> `none` is allowed and explicit; never invent an artifact or screenshot.

# Verify

Verification is not "I read the diff" and not just "unit tests pass". For a UI or
flow change, start the app or its real harness, open the demo/test project,
exercise the surface you changed, and show observable output.

## When this skill is required

Run it and record evidence for any change that affects what a user can see or do:

- a panel, dialog, menu, toolbar, inspector, status bar or shortcut;
- canvas drawing, selection, hit-testing, pointer/touch/gesture behaviour;
- import, save/open, recovery, conflict, package, export, print or share flows;
- a theme, layout, responsive width, accessibility or scrollbar change;
- an agent-visible flow whose locators or screenshots the app relies on.

Docs-only and pure model/IO changes still need their focused tests and may use
`artifact: none` when there is no UI surface.

## Step 1 — pick the closest real harness

Use the existing scripts; do not add a runtime dependency or a parallel test
framework.

| Changed surface | Start here |
| --- | --- |
| Shell, menus, save/open, package, themes, row drag | `npm run test:ui` (`scripts/smoke-ui.mjs`) |
| Canvas tools, pointer, lock/visibility, crop, split view, SVG picker | `npm run test:canvas` |
| Pages/list tabs and open-page tabs | `npm run test:tabs` |
| Project import picker, undo/redo, source immutability | `npm run test:import` |
| Count workflow and count types | `npm run test:count` |
| Touch pan, pinch, pen priority and long press | `npm run test:touch` |
| Accessibility, touch targets, UI scale, visual baselines | `npm run test:a11y`, `npm run test:touch-targets`, `npm run test:ui-scale`, `npm run test:visual` |
| Documentation screenshots / capture locators | `npm run test:docs-capture` (dry run to a temporary folder) |
| Desktop shell, Rust commands or packaged app | Tauri smoke path below |

Every Playwright script starts Vite on a free local port and opens the demo
project through the browser fallback (`openDemoProject` in
`scripts/ui-harness.mjs`); no file path or Tauri native API is required. If
Chromium is missing, run `npx playwright install chromium` once.

## Step 2 — start the browser fallback and open the project

The fastest reproducible path is the matching script above. For a manual or
custom surface check:

```bash
npm run dev
# open http://127.0.0.1:1420 (or use Playwright against that URL)
```

The demo project is available at `fixtures/demo-project.gridscalr`; the bundled
PDF is `fixtures/industrial-plan.pdf`. The harness seeds the demo as a recovery
snapshot and restores it, which is the same path a user takes without a native
file dialog. Exercise the changed control, drag, dialog, export or canvas
gesture and capture what you saw.

For a visible change that must be shown to a reviewer:

- save a screenshot/artifact under a temporary or failure folder (for example
  `visual-regression-failures/` from `npm run test:visual`, or a temporary
  capture folder), or
- run `npm run test:docs-capture` so the real screenshot steps and locators run
  into a temporary folder without rewriting `docs/screenshots/`; run
  `npm run docs:capture` only when a documentation screen actually changed.

## Step 3 — Tauri smoke path (desktop shell changes)

When `src-tauri/` or desktop wiring changes, also build and smoke-test the
packaged debug app:

```bash
npm run tauri build -- --debug --no-bundle
```

Then run the app against a fresh temporary directory and read its report:

```bash
# Linux (headless)
xvfb-run -a src-tauri/target/debug/gridscalr --smoke-test "$(mktemp -d)"

# macOS
src-tauri/target/debug/gridscalr --smoke-test "$(mktemp -d)"

# Windows (PowerShell)
New-Item -ItemType Directory -Force "$env:TEMP\gridscalr-smoke" | Out-Null
Start-Process src-tauri/target/debug/gridscalr.exe -ArgumentList "--smoke-test `"$env:TEMP\gridscalr-smoke`"" -Wait -PassThru
Get-Content "$env:TEMP\gridscalr-smoke\result.json"
```

`result.json` is the observable artifact; record its path or hash.

## Step 4 — report evidence

Record the command, its real exit code and an artifact/hash or explicit `none`
in the PR body (and/or head commit message):

```text
- command: npm run test:ui | exit: 0 | artifact: none
- command: npm run test:canvas | exit: 0 | artifact: visual-regression-failures/actual.png
- command: npm run test:docs-capture | exit: 0 | artifact: sha256:<64 hex characters>
```

Rules:

- Run the command in the phase worktree; report the actual exit code, never a
  guessed one.
- Use a repository-relative artifact path or `sha256:<64 hex>`; use `none` when
  there is genuinely no artifact. A missing or placeholder artifact is a failed
  verification entry.
- For a visual claim, show the screenshot or artifact the harness wrote; do not
  describe a screen you did not run.
- If the same failure persists after three fix attempts, stop, keep the failing
  command and first error line, and escalate to a human instead of looping.
