# Rust desktop shell rules

Root `AGENTS.md` is authoritative. This file only adds directory-specific rules for `src-tauri/`; if the two disagree, root wins.

- Read `docs/architecture.md`, `docs/agent-security.md`, `docs/testing.md` and `docs/project-file.md` before changing Rust, Tauri commands, capabilities or the desktop shell.
- New Tauri commands live in their own Rust module, not in `commands.rs`. The command cap in `rust-commands.json` and every declared `.rs` module are enforced by `npm run check:modules`; raising a cap needs a reviewed `{ "max", "reason" }` entry explaining why the module still owns one concern.
- New Rust files target 300 lines and must not exceed 400 (`npm run check:file-budgets`); legacy exceptions are reviewed and never added for new files.
- Atomic writes, canonical source-path checks, structured `{ code, detail }` errors, bounded reads, package limits and source-copy guards stay in Rust. Never modify a source drawing, never shell out with interpolated paths, and keep Windows/macOS path tests aligned with the shared guard.
- Raw SVG rendering keeps `svg_inspect_raw`/`svg_render_raw` bounded (bytes, XML gates, tree caps, bundled fonts, no path/network/host-font resolver, panic containment); raw markup never reaches the WebView/DOM.
- Verify Rust changes with `cargo fmt --manifest-path src-tauri/Cargo.toml --check`, `cargo check --manifest-path src-tauri/Cargo.toml`, `cargo test --lib` in `src-tauri`, and after desktop shell changes `npm run tauri build -- --debug --no-bundle` plus the packaged `--smoke-test <dir>` flow documented in `docs/testing.md`. `npm run test:canvas` covers browser-side raw SVG and canvas behaviour when relevant.
- Security policy changes touch `docs/security-policy.md`, `security/policy.json`, capabilities and `npm run check:security` together; the debug-only smoke commands stay compiled out of release builds (F-037/F-074).
