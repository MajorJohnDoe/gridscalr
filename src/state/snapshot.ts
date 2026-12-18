import type { SvgArtwork } from "../model/svgArtwork";
import type { ImageAsset, Project } from "../model/types";

interface DetachedPayload {
  asset: ImageAsset;
  data?: string;
  svg?: SvgArtwork;
}

/** The opt-in span the app registers; absent means a plain passthrough. */
export type SnapshotSpan = (
  name: "serialize",
  run: () => string,
  detail: (text: string) => number,
) => string;

function passthroughSpan(_name: "serialize", run: () => string): string {
  return run();
}

let span: SnapshotSpan = passthroughSpan;

/**
 * Installs the performance span without making the state layer import the
 * feature module. `src/main.ts` registers the real recorder at startup.
 */
export function setSnapshotPerfSpan(next: SnapshotSpan | null): void {
  span = next ?? passthroughSpan;
}

/**
 * Serialises a project for the undo history without its embedded image
 * payloads.
 *
 * The history re-attaches payloads from a runtime map on restore, so the text
 * must never carry them. Filtering them with a `JSON.stringify` replacer
 * disables V8's fast path and costs about four times a plain stringify (F-145),
 * so the payloads are cleared for the duration of one plain stringify and
 * restored immediately afterwards. Assigning `undefined` (rather than
 * `delete`) keeps the asset objects in the same shape; JSON omits the key
 * either way.
 *
 * The output is byte-identical to the previous replacer form: `data` disappears
 * from each asset exactly as `return undefined` did, and normalized SVG
 * `svg` artwork payloads are detached the same way for the stringify (ADR
 * 0020), and schema 33 `rawSvg` data URLs are detached with every other
 * `asset.data` payload without a kind-specific branch (ADR 0021).
 * `tests/storeSnapshot.test.ts` pins that equality against fixtures with
 * embedded PNG and JPEG payloads.
 */
export function serializeProject(project: Project): string {
  const detached: DetachedPayload[] = [];
  for (const asset of Object.values(project.assets ?? {})) {
    if (!asset.data && !asset.svg) continue;
    detached.push({
      asset,
      ...(asset.data ? { data: asset.data } : {}),
      ...(asset.svg ? { svg: asset.svg } : {}),
    });
  }
  for (const { asset } of detached) {
    const raw = asset as { data?: string; svg?: SvgArtwork };
    if (raw.data) raw.data = undefined;
    if (raw.svg) raw.svg = undefined;
  }
  try {
    return span(
      "serialize",
      () => JSON.stringify(project),
      (text) => text.length,
    );
  } finally {
    for (const { asset, data, svg } of detached) {
      if (data !== undefined) asset.data = data;
      if (svg !== undefined) asset.svg = svg;
    }
  }
}
