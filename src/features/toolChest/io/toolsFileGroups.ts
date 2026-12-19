import {
  TOOL_GROUP_ID_MAX_LENGTH,
  TOOL_GROUP_NAME_MAX_LENGTH,
  TOOL_SET_MAX_GROUPS,
} from "../../../model/toolChest";

/**
 * Strict additive `.gridscalr-tools` subgroup gate. Version 1 and 2 files
 * written before schema 34 omit `groups` and `groupId` and stay valid. When
 * subgroup fields are present they must be structurally complete, ids unique
 * inside the set, and every tool `groupId` must resolve inside its own set:
 * a malformed or dangling subgroup description is rejected clearly instead of
 * importing a silently changed set.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toolsFileGroupsValid(rawSets: unknown): boolean {
  if (!Array.isArray(rawSets)) return false;
  for (const set of rawSets) {
    if (!isRecord(set)) continue;
    const groupIds = new Set<string>();
    if (set.groups !== undefined) {
      if (!Array.isArray(set.groups)) return false;
      if (set.groups.length > TOOL_SET_MAX_GROUPS) return false;
      for (const group of set.groups) {
        if (!isRecord(group)) return false;
        if (typeof group.id !== "string" || !group.id.trim()) return false;
        if (group.id.trim().length > TOOL_GROUP_ID_MAX_LENGTH) return false;
        if (typeof group.name !== "string" || !group.name.trim()) return false;
        if (group.name.trim().length > TOOL_GROUP_NAME_MAX_LENGTH) return false;
        if (
          typeof group.order !== "number" ||
          !Number.isFinite(group.order) ||
          group.order < 0 ||
          !Number.isInteger(group.order)
        ) {
          return false;
        }
        if (groupIds.has(group.id.trim())) return false;
        groupIds.add(group.id.trim());
      }
    }
    if (!Array.isArray(set.tools)) continue;
    for (const tool of set.tools) {
      if (!isRecord(tool) || tool.groupId === undefined) continue;
      if (typeof tool.groupId !== "string" || !tool.groupId.trim()) return false;
      if (tool.groupId.trim().length > TOOL_GROUP_ID_MAX_LENGTH) return false;
      if (!groupIds.has(tool.groupId.trim())) return false;
    }
  }
  return true;
}
