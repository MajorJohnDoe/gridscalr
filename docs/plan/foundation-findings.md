# Foundation findings

**A live register of open work, not a history.** An entry exists because someone
must act on it. When it is fixed, or accepted as a trade-off, it leaves this
file.

If the code and an entry disagree, stop and surface the conflict rather than
silently choosing one.

## Rules

1. Fix a small, in-scope problem immediately; do not record it here.
2. Record anything larger as **one row** in the table below: ID, severity, one
   sentence and an owner issue.
3. Every open entry names a live GitHub issue. No issue, no entry — open the
   issue first.
4. An accepted trade-off belongs in [`../limitations.md`](../limitations.md)
   (user-facing) or an ADR (internal), not here.
5. Keep this file within one screen. Over about 120 lines is a defect, not a
   state.

Only `open` entries appear here. A fixed entry and an accepted decision are
history: they live in [`archive/foundation-findings.md`](archive/foundation-findings.md)
and `docs/limitations.md`.

## Open

| Finding | Severity | Problem | Issue |
| --- | --- | --- | --- |
| F-150 | P3 | Tiled rasters differed from the whole-page path because the whole-page crop origin could be fractional while the tile lattice started on whole device pixels. The shared crop is device-aligned and the cap-bound residual is closed by resolving one expand-then-clamp scale, sharing it with the renderer and using a single path when the caps bind; the local Linux probe reports `match` at zooms 1, 3 and 6 at DPR 1 and a forced 1.25 density. The Windows WebView2 and macOS WKWebView reruns are still pending on their own runners. | [#389](https://github.com/MajorJohnDoe/gridscalr/issues/389) |

## History

Every resolved entry, with its evidence, decision and resolution, is in
[`archive/foundation-findings.md`](archive/foundation-findings.md); search the
finding ID. Accepted trade-offs are also stated in
[`../limitations.md`](../limitations.md) and the ADRs.

F-148 (one PDF.js operator-list walk per tile) was accepted on 2026-11-26 with
the Performance 1 phase 4 measurement: tiles cut total raster work during a zoom
stream by 30–38 % but did not improve first-tile latency, so operator-list
sharing is not pursued.
