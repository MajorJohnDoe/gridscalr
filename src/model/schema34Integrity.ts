import { TOOL_SET_MAX_GROUPS } from "./toolChest";
import type { ProjectIssue } from "./integrity";
import type { Project } from "./types";

/**
 * Schema 34 referential-integrity rules: ordered subgroups and tool subgroup
 * membership. The validator never mutates, drops or remaps a reference: a
 * duplicate group id, an unknown groupId or a groupId that resolves only in
 * another set is reported for the project doctor and preserved.
 */

function push(
  issues: ProjectIssue[],
  severity: "error" | "warning",
  code: string,
  id: string,
  kind: string,
): void {
  issues.push({ severity, code, message: code, entity: { kind, id } });
}

export function validateSchema34(project: Project): ProjectIssue[] {
  const issues: ProjectIssue[] = [];
  const sets = project.toolChest?.sets ?? [];
  const groupsBySet = new Map<string, Set<string>>();
  const anySetGroupIds = new Set<string>();

  for (const set of sets) {
    const ids = new Set<string>();
    groupsBySet.set(set.id, ids);
    if (set.groups === undefined) continue;
    if (!Array.isArray(set.groups)) {
      push(issues, "error", "invalidToolGroups", set.id, "toolSet");
      continue;
    }
    if (set.groups.length > TOOL_SET_MAX_GROUPS) {
      push(issues, "error", "tooManyToolGroups", set.id, "toolSet");
    }
    for (const group of set.groups) {
      if (!group || typeof group !== "object") {
        push(issues, "error", "invalidToolGroup", set.id, "toolSet");
        continue;
      }
      const id = typeof group.id === "string" ? group.id.trim() : "";
      if (!id) {
        push(issues, "error", "invalidToolGroup", set.id, "toolSet");
        continue;
      }
      if (!groupsBySet.get(set.id)!.has(id)) {
        ids.add(id);
        anySetGroupIds.add(id);
      } else {
        // Duplicate ids are preserved; the doctor repairs them explicitly.
        push(issues, "error", "duplicateToolGroupId", id, "toolGroup");
      }
      if (typeof group.name !== "string" || !group.name.trim()) {
        push(issues, "error", "missingToolGroupName", id, "toolGroup");
      }
      if (
        typeof group.order !== "number" ||
        !Number.isFinite(group.order) ||
        group.order < 0 ||
        !Number.isInteger(group.order)
      ) {
        push(issues, "warning", "invalidToolGroupOrder", id, "toolGroup");
      }
    }
  }

  for (const set of sets) {
    const ownIds = groupsBySet.get(set.id) ?? new Set<string>();
    for (const tool of set.tools ?? []) {
      if (!tool || typeof tool.id !== "string" || !tool.id) continue;
      if (tool.groupId === undefined) continue;
      if (typeof tool.groupId !== "string" || !tool.groupId.trim()) {
        push(issues, "error", "invalidToolGroupReference", tool.id, "tool");
        continue;
      }
      if (ownIds.has(tool.groupId)) continue;
      if (anySetGroupIds.has(tool.groupId)) {
        push(issues, "error", "toolGroupCrossSet", tool.id, "tool");
      } else {
        push(issues, "error", "missingToolGroup", tool.id, "tool");
      }
    }
  }
  return issues;
}
