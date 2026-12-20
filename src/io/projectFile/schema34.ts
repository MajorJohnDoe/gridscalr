/**
 * Schema 33 → 34 migration.
 *
 * Schema 34 is additive: a tool set may carry ordered `groups` and a tool may
 * carry a `groupId` inside its own set. The migration adds nothing — no empty
 * group list, no group id and no membership — and preserves every existing
 * set, tool, resource, raw SVG payload, template reference, field set and
 * selection snapshot. Group fields found in a pre-34 file are counted and
 * removed because the version they name did not exist yet.
 */

export interface Schema34MigrationResult {
  /** Pre-34 subgroup entries removed; groups could not exist yet. */
  droppedGroups: number;
  /** Pre-34 tool groupId fields removed. */
  droppedGroupRefs: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function migrateToSchema34(
  raw: Record<string, unknown>,
  schemaVersion: number,
): Schema34MigrationResult {
  if (schemaVersion >= 34) return { droppedGroups: 0, droppedGroupRefs: 0 };
  let droppedGroups = 0;
  let droppedGroupRefs = 0;
  const chest = raw.toolChest;
  if (!isRecord(chest) || !Array.isArray(chest.sets)) {
    return { droppedGroups, droppedGroupRefs };
  }
  for (const set of chest.sets) {
    if (!isRecord(set)) continue;
    if (set.groups !== undefined) {
      droppedGroups += Array.isArray(set.groups) ? set.groups.length : 1;
      delete set.groups;
    }
    if (!Array.isArray(set.tools)) continue;
    for (const tool of set.tools) {
      if (!isRecord(tool) || tool.groupId === undefined) continue;
      droppedGroupRefs += 1;
      delete tool.groupId;
    }
  }
  return { droppedGroups, droppedGroupRefs };
}
