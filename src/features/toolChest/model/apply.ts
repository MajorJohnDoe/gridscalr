import type { Project, ToolChest, ToolChestTool, ToolSet } from "../../../model/types";

/**
 * Pure tool-chest mutations. Every function mutates only the sets array (or
 * the project) it is handed, so the caller wraps exactly one store mutation
 * per user action — one undo step per action in the project, or one
 * confirmed write in the local library. No function here touches the DOM,
 * storage or another home.
 */

export function ensureToolChest(project: Project): ToolChest {
  project.toolChest ??= { version: 1, sets: [] };
  return project.toolChest;
}

export function projectToolSets(project: Project): ToolSet[] {
  return project.toolChest?.sets ?? [];
}

function touch(set: ToolSet, now: string): void {
  set.revision += 1;
  set.updatedAt = now;
}

/** Inserts a new set or replaces the set with the same stable id. */
export function upsertToolSet(sets: ToolSet[], set: ToolSet): void {
  const index = sets.findIndex((entry) => entry.id === set.id);
  if (index >= 0) sets[index] = set;
  else sets.push(set);
}

export function upsertProjectToolSet(project: Project, set: ToolSet): void {
  upsertToolSet(ensureToolChest(project).sets, set);
}

export function removeToolSet(sets: ToolSet[], setId: string): ToolSet | null {
  const index = sets.findIndex((entry) => entry.id === setId);
  if (index < 0) return null;
  const [removed] = sets.splice(index, 1);
  return removed ?? null;
}

export function removeProjectToolSet(project: Project, setId: string): ToolSet | null {
  const sets = project.toolChest?.sets;
  if (!sets) return null;
  const removed = removeToolSet(sets, setId);
  if (project.toolChest && project.toolChest.sets.length === 0) delete project.toolChest;
  return removed;
}

export function findToolSet(sets: readonly ToolSet[], setId: string): ToolSet | null {
  return sets.find((entry) => entry.id === setId) ?? null;
}

export function addToolToSet(
  sets: ToolSet[],
  setId: string,
  tool: ToolChestTool,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  if (!set) return false;
  set.tools.push(structuredClone(tool));
  touch(set, now);
  return true;
}

export function addProjectTool(
  project: Project,
  setId: string,
  tool: ToolChestTool,
  now: string,
): boolean {
  return addToolToSet(ensureToolChest(project).sets, setId, tool, now);
}

/** Replaces a tool by id, keeping its original creation time. */
export function updateToolInSet(
  sets: ToolSet[],
  setId: string,
  tool: ToolChestTool,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  if (!set) return false;
  const index = set.tools.findIndex((entry) => entry.id === tool.id);
  if (index < 0) return false;
  const previous = set.tools[index];
  set.tools[index] = { ...structuredClone(tool), createdAt: previous.createdAt, updatedAt: now };
  touch(set, now);
  return true;
}

export function removeToolFromSet(
  sets: ToolSet[],
  setId: string,
  toolId: string,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  if (!set) return false;
  const index = set.tools.findIndex((entry) => entry.id === toolId);
  if (index < 0) return false;
  set.tools.splice(index, 1);
  touch(set, now);
  return true;
}

/** Drags a tile between two sets of the same home (one undo step in a project). */
export function moveToolBetweenSets(
  sets: ToolSet[],
  fromSetId: string,
  toSetId: string,
  toolId: string,
  now: string,
): boolean {
  if (fromSetId === toSetId) return false;
  const from = findToolSet(sets, fromSetId);
  const to = findToolSet(sets, toSetId);
  if (!from || !to) return false;
  const index = from.tools.findIndex((entry) => entry.id === toolId);
  if (index < 0) return false;
  const [tool] = from.tools.splice(index, 1);
  if (!tool) return false;
  // Subgroup ids are set-local: a cross-set move has no target subgroup and
  // must clear the source membership instead of creating a stale reference.
  delete tool.groupId;
  to.tools.push(tool);
  touch(from, now);
  touch(to, now);
  return true;
}

export function setToolFavorite(
  sets: ToolSet[],
  setId: string,
  toolId: string,
  favorite: boolean,
  now: string,
): boolean {
  const set = findToolSet(sets, setId);
  const tool = set?.tools.find((entry) => entry.id === toolId);
  if (!set || !tool) return false;
  tool.favorite = favorite;
  touch(set, now);
  return true;
}
