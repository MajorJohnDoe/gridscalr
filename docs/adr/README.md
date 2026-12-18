# Architecture decision records

| ADR | Title | Status | Date |
| --- | --- | --- | --- |
| [0001](0001-feature-modules.md) | Feature modules | Accepted | 2026-10-30 |
| [0002](0002-project-package.md) | Portable project packages | Accepted | 2026-11-01 |
| [0003](0003-localization.md) | Localization and locale formatting | Accepted | 2026-11-01 |
| [0004](0004-cross-platform-release.md) | Cross-platform release and unsigned builds | Accepted | 2026-11-01 |
| [0005](0005-large-project-performance.md) | Large-project performance budgets | Accepted | 2026-11-01 |
| [0006](0006-project-metadata.md) | Project metadata and report branding | Accepted | 2026-11-01 |
| [0007](0007-localization-at-scale.md) | Localization at scale | Accepted | 2026-11-04 |
| [0008](0008-integration-module-boundaries.md) | Integration module boundaries | Accepted | 2026-11-07 |
| [0009](0009-canvas-pointer-and-item-modules.md) | Canvas pointer host and item renderer modules | Accepted | 2026-11-07 |
| [0010](0010-project-file-integrity.md) | Project-file integrity and concurrent editing | Accepted | 2026-11-10 |
| [0011](0011-page-list-and-source-replacement.md) | Explicit page order and source replacement | Accepted | 2026-11-10 |
| [0012](0012-source-storage-modes.md) | Source storage modes | Accepted | 2026-11-10 |
| [0013](0013-module-first-foundation.md) | Module-first foundation work | Accepted | 2026-11-10 |
| [0014](0014-layer-hierarchy.md) | Layer hierarchy | Accepted | 2026-11-12 |
| [0015](0015-colour-scan-storage.md) | Colour-scan TIF storage and size budget | Accepted; cache implementation deferred | 2026-11-13 |
| [0016](0016-optional-content-export-shape.md) | Optional-content export shape | Accepted; `/Order` form change deferred | 2026-11-13 |
| [0017](0017-movable-non-modal-dialogs.md) | Movable, non-modal dialog windows | Accepted | 2026-11-18 |
| [0018](0018-tool-chest-schema-30.md) | Verktygslådan (Tool Chest), schema 30 and two homes | Accepted | 2026-12-16 |
| [0019](0019-tool-chest-resources-schema-31.md) | Verktygslådan resources, schema 31, IndexedDB library and exchange v2 | Accepted | 2026-12-17 |
| [0020](0020-svg-sanitizer-and-rendering.md) | Strict SVG sanitizer, shared vector rendering and SVG tools | Accepted | 2026-12-17 |
| [0021](0021-raw-svg-fallback-renderer.md) | Raw SVG fallback via a trusted native renderer | Accepted; implementation in phases #612–#615 | 2026-12-18 |

An ADR records a decision that affects the project structure, format or release
process. Add a new ADR rather than silently changing an accepted one. A superseded
ADR keeps its number and links to the replacement.
