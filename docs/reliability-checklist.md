# Diff-triggered reliability checklist

An advisory list of checks derived from real GridScalr incidents, fixes and
review findings. It is not a gate and never blocks a change by itself.

Run it against the changed files:

```bash
node scripts/reliability-checklist.mjs --files src/model/quantity.ts,src/ui/inspector/schedule.ts
node scripts/reliability-checklist.mjs --base origin/main
```

The script prints the triggered rows, the check to run and the incident/issue
link. CI runs the same script in advisory observe mode on pull requests and
writes the output to the job log; it exits 0 even when rows trigger. A typical
mixed diff triggers 3-10 rows; docs-only changes trigger none. The pure rules
and the tests for known triggers and the no-trigger case live in
`scripts/reliability-checklist.mjs` and `tests/reliabilityChecklist.test.ts`.

| Row | Trigger | Check | Incident / issue |
| --- | --- | --- | --- |
| `project-file-migration` | Project file, schema, migration or fixture changes | `npm run test:robustness (schema 1-34 corpus, round-trip and invalid-reference reporting)` | https://github.com/MajorJohnDoe/gridscalr/pull/110 (0.19.1 save/PDF export failure) |
| `svg-toolchest-rendering` | SVG sanitizer, paint, clip or Tool Chest vector rendering changes | `npx vitest run tests/svgClipPath.test.ts tests/svgClipRender.test.ts tests/svgPaint.test.ts tests/svgStrokeWidthCompat.test.ts tests/rawSvgRasterModel.test.ts` | https://github.com/MajorJohnDoe/gridscalr/issues/601 (SVG compatibility and render-parity fixes #592-#601) |
| `page-layer-scope` | Page identity, layer scope, pointer or layer action changes | `npm run test:robustness && npm run test:canvas && npm run test:tabs` | https://github.com/MajorJohnDoe/gridscalr/issues/107 (page-scoped target-layer picker listed layers from other pages) |
| `export-report-units` | PDF, report, CSV/XLSX export or quantity/unit changes | `npx vitest run tests/pdfExport.test.ts tests/quantity.test.ts tests/report.test.ts && npm run test:visual` | https://github.com/MajorJohnDoe/gridscalr/issues/257 (OCG nesting read flat by pdf.js/Firefox) |
| `ui-dialog-theme` | Dialog, panel, theme, accessibility or scrollbar changes | `npm run test:a11y && npm run test:touch-targets && npm run test:ui-scale && npm run test:visual` | https://github.com/MajorJohnDoe/gridscalr/issues/496 (Markups scrollbar thumb covered and nearly invisible) |
| `desktop-shell-rust` | Tauri shell, IPC, Windows path or Rust command changes | `cargo fmt --check && cargo check && cargo test --lib (in src-tauri); npm run tauri build -- --no-bundle once` | https://github.com/MajorJohnDoe/gridscalr/issues/199 (Windows path guard cases and cross-platform Rust tests) |
| `agent-workflow-gates` | Agent rules, CI workflow, gate script or policy test changes | `npm run check:local && npm run check:affected (and npm run check:full for gate/CI changes)` | https://github.com/MajorJohnDoe/gridscalr/issues/458 (gate follow-up hardening and reverted regression attempt) |

## Escalation

If the same failure persists after three fix attempts, stop rather than looping:
keep the failing step and first error line, and escalate to a human with the
candidate state and the row(s) that triggered.
