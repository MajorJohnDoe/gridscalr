# Third-party notices

GridScalr is distributed under the MIT License (see `LICENSE`). The application
bundles or links the components below. Their licenses apply to those components,
not to the GridScalr source code.

The full license texts ship with each package in `node_modules/` and in the
upstream repositories. If you distribute a GridScalr build, keep this file and
the upstream notices with it.

## Runtime libraries

| Component | Version source | License | Upstream |
| --- | --- | --- | --- |
| PDF.js (`pdfjs-dist`) | `package.json` | Apache-2.0 | https://github.com/mozilla/pdf.js |
| pdf-lib | `package.json` | MIT | https://github.com/Hopding/pdf-lib |
| fflate | `package.json` | MIT | https://github.com/101arrowz/fflate |
| intl-messageformat | `package.json` | BSD-3-Clause | https://github.com/formatjs/formatjs |
| Tesseract.js and tesseract.js-core | `package.json` | Apache-2.0 | https://github.com/naptha/tesseract.js |
| English and Swedish Tesseract traineddata | `package.json` | MIT | https://github.com/naptha/tessdata |
| @pdf-lib/fontkit | `package.json` | MIT | https://github.com/Hopding/fontkit |
| Tauri (`tauri`, plugins) | `src-tauri/Cargo.toml` | MIT OR Apache-2.0 | https://github.com/tauri-apps/tauri |
| `zip` | `src-tauri/Cargo.toml` | MIT | https://github.com/zip-rs/zip2 |
| `sha2` | `src-tauri/Cargo.toml` | MIT OR Apache-2.0 | https://github.com/RustCrypto/hashes |
| `same-file` | `src-tauri/Cargo.toml` | MIT OR Unlicense | https://github.com/BurntSushi/same-file |
| `trash` | `src-tauri/Cargo.toml` | MIT | https://github.com/ArturKovacs/trash |
| Rust crate dependencies | `src-tauri/Cargo.lock` | MIT / Apache-2.0 (per crate) | https://crates.io |
| `resvg` 0.51.0 | `src-tauri/Cargo.toml` | Apache-2.0 OR MIT | https://github.com/linebender/resvg |
| `usvg` 0.51.0 | `src-tauri/Cargo.toml` | Apache-2.0 OR MIT | https://github.com/linebender/resvg |
| `tiny-skia` and `tiny-skia-path` 0.12.0 | `src-tauri/Cargo.toml` | BSD-3-Clause | https://github.com/linebender/tiny-skia |
| `fontdb` 0.24.0 | `src-tauri/Cargo.toml` | MIT | https://github.com/RazrFalcon/fontdb |
| `harfrust` 0.16.2 | `src-tauri/Cargo.toml` | MIT | https://github.com/harfbuzz/harfrust |
| `skrifa`, `read-fonts` and `font-types` | `src-tauri/Cargo.toml` | MIT OR Apache-2.0 | https://github.com/googlefonts/fontations |
| `filtra` (`filtra`, `filtra_core`, `filtra_kernels`, `filtra_types`) 0.1.1 | `src-tauri/Cargo.toml` | Apache-2.0 OR MIT | https://github.com/LaurenzV/filtra |
| `svgtypes` 0.16.2, `simplecss` 0.2.2, `imagesize` 0.15.0 | `src-tauri/Cargo.toml` | Apache-2.0 OR MIT / MIT | https://crates.io |

PDF.js is Apache-2.0. Its `LICENSE` file is part of the `pdfjs-dist` package and
must be preserved in binary distributions. Tesseract.js and its WebAssembly core
are Apache-2.0 and are bundled with their upstream license files; the English and
Swedish traineddata files are MIT-licensed.

The native raw SVG renderer (ADR 0021) uses the permissive Rust crates listed
above and their permissive transitive graph pinned in `src-tauri/Cargo.lock`; no
GPL, LGPL, AGPL or MPL crate is part of the Rust graph. `tiny-skia` and
`tiny-skia-path` are BSD-3-Clause and preserve their copyright notice:
Copyright (c) 2011 Google Inc. All rights reserved; Copyright (c) 2020 Yevhenii
Reizner. All rights reserved. Redistribution and use in source and binary forms,
with or without modification, are permitted provided that the copyright notice,
the list of conditions and the disclaimer are retained; the complete license
text ships in each crate package. `harfrust` also carries Unicode-3.0 licensed
generated tables. The full texts of the Apache-2.0, MIT and BSD-3-Clause
licenses are in each package under `node_modules/` or the upstream crate
repositories and are included by reference in binary distributions.

## Embedded fonts

| Font | License | Notes |
| --- | --- | --- |
| Liberation Sans 1.07.4 (Regular, Bold, Italic, BoldItalic) | GNU GPL v2 with document-embedding exception | Shipped unmodified by `pdfjs-dist/standard_fonts` and used by the existing PDF.js/PDF-export font path; its `LICENSE_LIBERATION` text is part of the `pdfjs-dist` package. |
| Liberation Sans 2.1.5 (Regular, Bold, Italic, BoldItalic) | SIL Open Font License 1.1 | Vendored unmodified under `src-tauri/assets/fonts/` from the upstream `liberation-fonts` 2.1.5 release and embedded at compile time into the native raw SVG renderer. The OFL-1.1 text is in `src-tauri/assets/fonts/LICENSE` and ships in packaged builds as `licenses/LiberationSans-OFL-1.1.txt`; the faces use the reserved names Arimo/Tinos/Cousine/Liberation. |

The font files are not modified. The Liberation Sans 2.1.5 files are embedded
only in the native renderer with their OFL-1.1 licence and are not used by the
existing PDF-export path, which keeps the `pdfjs-dist` 1.07.4 copies and their
own licence unchanged.

## Artwork

- The GridScalr mark (`src-tauri/icons/app-icon.svg`) is original artwork for
  this project and is covered by the MIT License.
- The built-in facility signs and schematic symbols are original vector
  illustrations drawn for GridScalr. They are not certified reproductions of
  SS-EN ISO 7010, SS-EN ISO 14617, IEC 60617 or any other standard, and they must
  not be used as a substitute for legally required safety signage. No standard
  document, figure or commercial symbol library is bundled with this project.

## Development-only dependencies

Vitest, Playwright, Prettier, TypeScript, Vite and the Tauri CLI are development
dependencies. `@axe-core/playwright` and `axe-core`, used by the automated
accessibility gate, are MPL-2.0. None of them are part of the distributed
application, but their licenses still apply to the repository. See
`package.json` and `package-lock.json`.
