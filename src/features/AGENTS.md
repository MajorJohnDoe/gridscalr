# Feature module rules

Root `AGENTS.md` is authoritative. This file only adds directory-specific rules for `src/features/`; if the two disagree, root wins.

- Follow [ADR 0013](../../docs/adr/0013-module-first-foundation.md) and [ADR 0001](../../docs/adr/0001-feature-modules.md): every foundation feature lives in `src/features/<area>/` with an `index.ts` public surface; other modules import only that surface. `npm run check:modules` blocks deep imports.
- Separate pure model (`model/` or `model.ts`), controller, UI (`ui/`) and IO (`io/`). Name files by domain; do not add `utils.ts`/`helpers.ts` grab bags. UI contains no business rules; IO contains no UI or model decisions; model never imports UI, app, canvas, Tauri or another feature. A new responsibility gets a new file, not a larger existing one.
- New files target 300 lines and must never exceed 400 lines. Every `src/features/**` file has a hard 400-line directory budget with no new exception; `npm run check:file-budgets` fails on a new oversized file.
- Move shared defaults and pure catalogues to `src/model`; never import into `src/model` from a feature. `npm run check:modules` and `tests/modelBoundary.test.ts` enforce the boundary.
- User-facing strings go through `t()` with keys in `src/i18n/locales/en.json` and the matching catalogs, never hard-coded text (`npm run check:i18n`; baseline stays `{}`). Localized labels update the open interface without restart.
- Keep new business logic out of `App.ts` and `CanvasView.ts` (wiring only, roughly 50–100 new lines at most with justification). State mutations that participate in undo are one caller-owned store mutation; one bulk action is one undo step.
- Add focused Vitest tests beside the behavior (pure model, UI/DOM, IO), invariant/migration tests for save/page/source/schema work, and `npm run test:visual` plus the matching browser suite for rendered/interaction changes. For UI/flow changes run the `verify` skill and record evidence.
- A new project field also updates `src/model/types.ts`, the normalizer in `src/io/projectFile/`, migration/serialization tests, `README.md` and `docs/project-file.md`; a layer/item operation keeps lock/visibility semantics in `src/model/commands.ts` and all call sites aligned.
