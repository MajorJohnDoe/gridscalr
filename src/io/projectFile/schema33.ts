/**
 * Schema 32 → 33 migration (ADR 0021).
 *
 * Schema 33 is additive: it adds the explicit `rawSvg` content-addressed asset
 * and resource kind with its bounded raw SVG data-URL channel. The migration
 * adds nothing — no asset, tool or field — and preserves every existing id,
 * page, layer, item, document, asset, template, set, tool and `dynamicText`
 * record in meaning. Pre-33-only raw data found in an older file is counted and
 * removed, because the version it names did not exist yet: a `kind: "rawSvg"`
 * asset is removed, non-empty `data` on a non-rawSvg `image/svg+xml` asset is
 * removed (normalized schema 31/32 SVG assets legitimately carry `data: ""`),
 * and a resource tool or selection composition referencing
 * `assetKind: "rawSvg"` is removed.
 */

export interface Schema33MigrationResult {
  /** Pre-33 rawSvg assets removed; the raw kind could not exist yet. */
  droppedRawSvgAssets: number;
  /** Pre-33 raw data stripped from non-rawSvg image/svg+xml assets. */
  droppedRawSvgData: number;
  /** Pre-33 resource tools or selection tools referencing rawSvg. */
  droppedRawSvgTools: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function referencesRawSvg(tool: Record<string, unknown>): boolean {
  const payload = tool.payload;
  if (!isRecord(payload)) return false;
  if (payload.assetKind === "rawSvg") return true;
  const selection = payload.selection;
  if (!isRecord(selection) || !Array.isArray(selection.items)) return false;
  return selection.items.some((item) => isRecord(item) && item.assetKind === "rawSvg");
}

export function migrateToSchema33(
  raw: Record<string, unknown>,
  schemaVersion: number,
): Schema33MigrationResult {
  if (schemaVersion >= 33) {
    return { droppedRawSvgAssets: 0, droppedRawSvgData: 0, droppedRawSvgTools: 0 };
  }
  let droppedRawSvgAssets = 0;
  let droppedRawSvgData = 0;
  let droppedRawSvgTools = 0;

  const assets = raw.assets;
  if (isRecord(assets)) {
    for (const [id, asset] of Object.entries(assets)) {
      if (!isRecord(asset)) continue;
      if (asset.kind === "rawSvg") {
        delete assets[id];
        droppedRawSvgAssets += 1;
        continue;
      }
      if (asset.mime === "image/svg+xml" && asset.data !== undefined && asset.data !== "") {
        delete asset.data;
        droppedRawSvgData += 1;
      }
    }
  }

  const chest = raw.toolChest;
  if (isRecord(chest) && Array.isArray(chest.sets)) {
    for (const set of chest.sets) {
      if (!isRecord(set) || !Array.isArray(set.tools)) continue;
      const kept: unknown[] = [];
      for (const entry of set.tools) {
        if (isRecord(entry) && referencesRawSvg(entry)) {
          droppedRawSvgTools += 1;
          continue;
        }
        kept.push(entry);
      }
      set.tools = kept;
    }
  }

  return { droppedRawSvgAssets, droppedRawSvgData, droppedRawSvgTools };
}
