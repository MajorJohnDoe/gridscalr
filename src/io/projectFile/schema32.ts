/**
 * Schema 31 → 32 migration (ADR 0020).
 *
 * Schema 32 is additive: normalized `SvgArtwork` gains optional `clips`
 * definitions, an optional root `clipPath` reference and optional per-primitive
 * `clipPath` references for local `<clipPath>` support. The migration adds
 * nothing — no clips, no references and no primitives — so every existing id,
 * page, layer, item, document, asset, template, tool and SVG artwork is
 * preserved exactly. Schema-32-only clip fields found in a pre-32 file are
 * counted and removed, because the version they name did not exist yet; this is
 * the same rule the earlier additive migrations apply.
 */

export interface Schema32MigrationResult {
  /** Pre-32 SVG assets carrying schema 32 clip fields; those fields are removed. */
  droppedSvgClipFields: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripPrimitiveClipPaths(elements: unknown[]): boolean {
  let changed = false;
  // Iterative depth-first walk: raw project JSON can carry arbitrarily deep
  // `children` trees, and a recursive strip would overflow the call stack before
  // the normalizer's depth bound can report them.
  const stack: Array<{ entries: unknown[]; index: number }> = [{ entries: elements, index: 0 }];
  while (stack.length) {
    const frame = stack[stack.length - 1];
    if (frame.index >= frame.entries.length) {
      stack.pop();
      continue;
    }
    const entry = frame.entries[frame.index];
    frame.index += 1;
    if (!isRecord(entry)) continue;
    if (entry.clipPath !== undefined) {
      delete entry.clipPath;
      changed = true;
    }
    if (Array.isArray(entry.children)) {
      stack.push({ entries: entry.children, index: 0 });
    }
  }
  return changed;
}

export function migrateToSchema32(
  raw: Record<string, unknown>,
  schemaVersion: number,
): Schema32MigrationResult {
  if (schemaVersion >= 32) return { droppedSvgClipFields: 0 };
  let droppedSvgClipFields = 0;
  if (!isRecord(raw.assets)) return { droppedSvgClipFields };
  for (const asset of Object.values(raw.assets)) {
    if (!isRecord(asset) || !isRecord(asset.svg)) continue;
    const svg = asset.svg;
    let changed = false;
    if (svg.clips !== undefined) {
      delete svg.clips;
      changed = true;
    }
    if (svg.clipPath !== undefined) {
      delete svg.clipPath;
      changed = true;
    }
    if (Array.isArray(svg.elements) && stripPrimitiveClipPaths(svg.elements)) {
      changed = true;
    }
    if (changed) droppedSvgClipFields += 1;
  }
  return { droppedSvgClipFields };
}
