/**
 * Schema 28 → 29 migration.
 *
 * Schema 29 is additive: stored takeoff templates plus the optional per-item
 * `excludedFromTakeoff` flag. A pre-29 file gets an empty template list and
 * every item counted, exactly as it behaved before. Templates and flags found
 * in pre-29 data are ignored and counted, because the version they name did
 * not exist yet — the same rule the schema 28 migration applies to schedule
 * placements. No definition is created, moved or given a summary role.
 */

export interface Schema29MigrationResult {
  /** Templates found in pre-29 data; they could not exist yet. */
  droppedTakeoffTemplates: number;
  /** Exclusion flags found in pre-29 data; they could not exist yet. */
  droppedItemTakeoffExclusions: number;
}

function entries(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null,
  );
}

export function migrateToSchema29(
  raw: Record<string, unknown>,
  schemaVersion: number,
): Schema29MigrationResult {
  if (schemaVersion >= 29) {
    return { droppedTakeoffTemplates: 0, droppedItemTakeoffExclusions: 0 };
  }

  const droppedTakeoffTemplates = Array.isArray(raw.takeoffTemplates)
    ? raw.takeoffTemplates.length
    : 0;
  raw.takeoffTemplates = [];

  let droppedItemTakeoffExclusions = 0;
  for (const layer of entries(raw.layers)) {
    if (!Array.isArray(layer.items)) continue;
    for (const item of layer.items) {
      if (typeof item !== "object" || item === null) continue;
      const record = item as Record<string, unknown>;
      if (record.excludedFromTakeoff !== undefined) {
        droppedItemTakeoffExclusions += 1;
        delete record.excludedFromTakeoff;
      }
    }
  }

  return { droppedTakeoffTemplates, droppedItemTakeoffExclusions };
}
