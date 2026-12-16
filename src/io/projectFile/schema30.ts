/**
 * Schema 29 → 30 migration.
 *
 * Schema 30 is additive: the optional `toolChest` (the project's own
 * Verktygslådan sets) and the optional per-item `dynamicText` token record
 * (ADR 0018). A pre-30 file gains nothing — no empty `toolChest`, no demo
 * set, no `dynamicText` — so every existing id, page, layer, item and
 * template is preserved exactly. `toolChest` data or `dynamicText` entries
 * found in pre-30 data are counted and ignored, because the version they
 * name did not exist yet — the same rule the schema 29 migration applies.
 */

export interface Schema30MigrationResult {
  /** Tool sets found in pre-30 data; they could not exist yet. */
  droppedToolSets: number;
  /** Tools found in pre-30 tool sets; counted with their set above. */
  droppedToolChestTools: number;
  /** Dynamic-text records found in pre-30 items; they could not exist yet. */
  droppedDynamicTexts: number;
}

function entries(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null,
  );
}

export function migrateToSchema30(
  raw: Record<string, unknown>,
  schemaVersion: number,
): Schema30MigrationResult {
  if (schemaVersion >= 30) {
    return { droppedToolSets: 0, droppedToolChestTools: 0, droppedDynamicTexts: 0 };
  }

  let droppedToolSets = 0;
  let droppedToolChestTools = 0;
  const chest =
    typeof raw.toolChest === "object" && raw.toolChest !== null
      ? (raw.toolChest as { sets?: unknown })
      : undefined;
  if (chest) {
    const sets = entries(chest.sets);
    droppedToolSets = sets.length;
    for (const set of sets) {
      if (Array.isArray(set.tools)) droppedToolChestTools += set.tools.length;
    }
  }
  delete raw.toolChest;

  let droppedDynamicTexts = 0;
  for (const layer of entries(raw.layers)) {
    if (!Array.isArray(layer.items)) continue;
    for (const item of layer.items) {
      if (typeof item !== "object" || item === null) continue;
      const record = item as Record<string, unknown>;
      if (record.dynamicText !== undefined) {
        droppedDynamicTexts += 1;
        delete record.dynamicText;
      }
    }
  }

  return { droppedToolSets, droppedToolChestTools, droppedDynamicTexts };
}
