import { isPhase2ToolType } from "../../model/toolChest";

/**
 * Schema 30 → 31 migration (ADR 0019).
 *
 * Schema 31 is additive: it defines the Phase 2 Tool Chest shapes (image, svg,
 * field-set and selection tools, content-addressed asset fields and normalized
 * SVG artwork). The migration adds nothing — no empty `toolChest`, no
 * resources, no tools, no field sets or compositions — so every existing id,
 * page, layer, item, document, asset, template, set, tool and `dynamicText`
 * record is preserved exactly. Schema-31-only data found in a pre-31 file is
 * counted and ignored, because the version it names did not exist yet; this is
 * the same rule the schema 29 and 30 migrations apply.
 */

export interface Schema31MigrationResult {
  /** Pre-31 tool-chest tools of a schema 31 type; they could not exist yet. */
  droppedPhase2Tools: number;
  /** Pre-31 tools carrying schema 31 payload fields; those fields are stripped. */
  droppedPhase2ToolPayloads: number;
  /** Pre-31 assets carrying schema 31 kind/hash/SVG fields; those fields are stripped. */
  droppedPhase2AssetFields: number;
}

const PHASE2_PAYLOAD_KEYS = [
  "assetHash",
  "assetKind",
  "widthPt",
  "heightPt",
  "imageMode",
  "fieldSet",
  "selection",
] as const;

const PHASE2_ASSET_KEYS = ["kind", "sha256", "svg"] as const;

function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null,
  );
}

export function migrateToSchema31(
  raw: Record<string, unknown>,
  schemaVersion: number,
): Schema31MigrationResult {
  if (schemaVersion >= 31) {
    return { droppedPhase2Tools: 0, droppedPhase2ToolPayloads: 0, droppedPhase2AssetFields: 0 };
  }

  let droppedPhase2Tools = 0;
  let droppedPhase2ToolPayloads = 0;

  const chest =
    typeof raw.toolChest === "object" && raw.toolChest !== null
      ? (raw.toolChest as { sets?: unknown })
      : undefined;
  for (const set of records(chest?.sets)) {
    if (!Array.isArray(set.tools)) continue;
    const kept: unknown[] = [];
    for (const entry of set.tools) {
      if (typeof entry !== "object" || entry === null) {
        kept.push(entry);
        continue;
      }
      const tool = entry as Record<string, unknown>;
      if (isPhase2ToolType(tool.type)) {
        droppedPhase2Tools += 1;
        continue;
      }
      const payload = tool.payload;
      if (typeof payload === "object" && payload !== null) {
        const record = payload as Record<string, unknown>;
        let stripped = false;
        for (const key of PHASE2_PAYLOAD_KEYS) {
          if (record[key] !== undefined) {
            delete record[key];
            stripped = true;
          }
        }
        if (stripped) droppedPhase2ToolPayloads += 1;
      }
      kept.push(tool);
    }
    set.tools = kept;
  }

  let droppedPhase2AssetFields = 0;
  if (typeof raw.assets === "object" && raw.assets !== null && !Array.isArray(raw.assets)) {
    for (const asset of Object.values(raw.assets as Record<string, unknown>)) {
      if (typeof asset !== "object" || asset === null) continue;
      const record = asset as Record<string, unknown>;
      let stripped = false;
      for (const key of PHASE2_ASSET_KEYS) {
        if (record[key] !== undefined) {
          delete record[key];
          stripped = true;
        }
      }
      if (stripped) droppedPhase2AssetFields += 1;
    }
  }

  return {
    droppedPhase2Tools,
    droppedPhase2ToolPayloads,
    droppedPhase2AssetFields,
  };
}
