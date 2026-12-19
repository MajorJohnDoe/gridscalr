import type { ToolChestStore, ToolChestTool, ToolSet } from "../../../model/types";
import { freeSetName } from "./set";
import { copyGroupsWithNewIds, orderedGroups } from "./groups";

/**
 * Copy semantics (ADR 0018): every cross-home copy, import and duplicate is
 * a deep snapshot with a new local id and optional `copiedFrom` provenance.
 * The original is never touched and no live link is created. Template
 * references do not travel: they are counted as skipped so the UI can say
 * so before anything is written.
 */

export interface CopyPlan {
  /** The deep-copied set, ready to insert into the target home. */
  set: ToolSet;
  skippedTemplateRefs: number;
}

export interface IdFactory {
  (prefix: string): string;
}

function cloneTool(tool: ToolChestTool, newId: string, now: string): ToolChestTool {
  const copy = structuredClone(tool);
  copy.id = newId;
  copy.createdAt = now;
  copy.updatedAt = now;
  return copy;
}

/**
 * Deep-copies a set for insertion into another home (or as a duplicate in
 * the same home). Tool ids are reminted inside the set; template-reference
 * tools are skipped and counted. `copiedFrom` records the source home, set
 * id and revision; `exportedAt` is set for file imports.
 */
export function copySetPlan(
  source: ToolSet,
  options: {
    fromStore: ToolChestStore;
    newSetId: string;
    createId: IdFactory;
    now: string;
    exportedAt?: string;
    stripTemplateRefs?: boolean;
    name?: string;
  },
): CopyPlan {
  const strip = options.stripTemplateRefs ?? true;
  let skippedTemplateRefs = 0;
  const copiedGroups = copyGroupsWithNewIds(source.groups, (prefix) => options.createId(prefix));
  const tools: ToolChestTool[] = [];
  for (const tool of source.tools) {
    if (strip && tool.type === "templateRef") {
      skippedTemplateRefs += 1;
      continue;
    }
    const copy = cloneTool(tool, options.createId("tool"), options.now);
    if (copy.groupId && copiedGroups.idMap.has(copy.groupId)) {
      copy.groupId = copiedGroups.idMap.get(copy.groupId)!;
    }
    tools.push(copy);
  }
  const set: ToolSet = {
    id: options.newSetId,
    name: options.name ?? source.name,
    icon: source.icon,
    ...(source.color ? { color: source.color } : {}),
    tags: [...source.tags],
    ...(source.description ? { description: source.description } : {}),
    favorite: source.favorite,
    order: source.order,
    revision: 1,
    ...(copiedGroups.groups.length ? { groups: copiedGroups.groups } : {}),
    copiedFrom: {
      store: options.fromStore,
      setId: source.id,
      revision: source.revision,
      ...(options.exportedAt ? { exportedAt: options.exportedAt } : {}),
    },
    updatedAt: options.now,
    tools,
  };
  return { set, skippedTemplateRefs };
}

/** A same-home duplicate keeps template references (they resolve in this home). */
export function duplicateSetPlan(
  source: ToolSet,
  options: { newSetId: string; createId: IdFactory; now: string; takenNames: ReadonlySet<string> },
): CopyPlan {
  const plan = copySetPlan(source, {
    fromStore: source.copiedFrom?.store ?? "project",
    newSetId: options.newSetId,
    createId: options.createId,
    now: options.now,
    stripTemplateRefs: false,
    name: freeSetName(source.name, options.takenNames),
  });
  // A duplicate is a sibling, not a copy of a foreign original: keep the
  // source's own provenance rather than pointing at itself.
  if (source.copiedFrom) plan.set.copiedFrom = structuredClone(source.copiedFrom);
  else delete plan.set.copiedFrom;
  plan.skippedTemplateRefs = 0;
  return plan;
}

export type CopyConflictChoice = "copy" | "replace" | "skip";

export interface CopyConflict {
  /** The existing set in the target home that blocks the copy (by id or name). */
  existing: ToolSet;
  byId: boolean;
}

/** A conflict exists only inside the target home: same stable id, or same name. */
export function findCopyConflict(
  candidate: Pick<ToolSet, "id" | "name">,
  targetSets: readonly ToolSet[],
): CopyConflict | null {
  const byId = targetSets.find((set) => set.id === candidate.id);
  if (byId) return { existing: byId, byId: true };
  const byName = targetSets.find((set) => set.name.toLowerCase() === candidate.name.toLowerCase());
  return byName ? { existing: byName, byId: false } : null;
}

/** Resolves a conflict deterministically: copy renames with a numeric suffix. */
export function resolveConflictName(
  candidateName: string,
  targetSets: readonly ToolSet[],
  choice: CopyConflictChoice,
): string {
  if (choice !== "copy") return candidateName;
  return freeSetName(candidateName, new Set(targetSets.map((set) => set.name)));
}

export interface UpdateCopyDiff {
  addedToolIds: string[];
  removedToolIds: string[];
  changedToolIds: string[];
  metaChanged: boolean;
}

function comparableTool(
  tool: ToolChestTool,
): Omit<ToolChestTool, "id" | "createdAt" | "updatedAt"> {
  const {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    groupId: _groupId,
    ...rest
  } = tool;
  return rest;
}

/** JSON with sorted object keys, so normalization key order never reads as a change. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function toolChanged(a: ToolChestTool, b: ToolChestTool): boolean {
  return canonicalJson(comparableTool(a)) !== canonicalJson(comparableTool(b));
}

/**
 * Diffs an original against its copy by tool id (tools keep ids inside a
 * home pair created by `copySetPlan` when the copy was made in-place via
 * "Ersätt med…"; cross-home copies remint ids, so the update flow matches by
 * position-stable name when ids differ). The preview lists what would
 * change before the user confirms; nothing is written here.
 */
export function diffCopy(original: ToolSet, copy: ToolSet): UpdateCopyDiff {
  const originalTools = original.tools.filter((tool) => tool.type !== "templateRef");
  const copyTools = copy.tools.filter((tool) => tool.type !== "templateRef");
  const originalById = new Map(originalTools.map((tool) => [tool.id, tool]));
  const copyById = new Map(copyTools.map((tool) => [tool.id, tool]));
  const sharedIds =
    originalTools.some((tool) => copyById.has(tool.id)) ||
    copyTools.some((tool) => originalById.has(tool.id));
  const matchByName =
    !sharedIds &&
    originalTools.some((tool) => !copyById.has(tool.id)) &&
    copyTools.some((tool) => !originalById.has(tool.id));
  const addedToolIds: string[] = [];
  const removedToolIds: string[] = [];
  const changedToolIds: string[] = [];
  if (!matchByName) {
    for (const tool of originalTools) {
      const mine = copyById.get(tool.id);
      if (!mine) addedToolIds.push(tool.id);
      else if (toolChanged(tool, mine)) changedToolIds.push(tool.id);
    }
    for (const tool of copyTools) {
      if (!originalById.has(tool.id)) removedToolIds.push(tool.id);
    }
  } else {
    const copyByName = new Map(copyTools.map((tool) => [tool.name.toLowerCase(), tool]));
    for (const tool of originalTools) {
      const mine = copyByName.get(tool.name.toLowerCase());
      if (!mine) addedToolIds.push(tool.id);
      else if (toolChanged(tool, mine)) changedToolIds.push(tool.id);
    }
    const originalNames = new Set(originalTools.map((tool) => tool.name.toLowerCase()));
    for (const tool of copyTools) {
      if (!originalNames.has(tool.name.toLowerCase())) removedToolIds.push(tool.id);
    }
  }
  const groupSummary = (set: ToolSet) =>
    orderedGroups(set.groups).map((group) => [group.name, group.order]);
  const metaChanged =
    original.name !== copy.name ||
    original.icon !== copy.icon ||
    original.color !== copy.color ||
    JSON.stringify(original.tags) !== JSON.stringify(copy.tags) ||
    original.description !== copy.description ||
    JSON.stringify(groupSummary(original)) !== JSON.stringify(groupSummary(copy));
  return { addedToolIds, removedToolIds, changedToolIds, metaChanged };
}

export function diffIsEmpty(diff: UpdateCopyDiff): boolean {
  return (
    diff.addedToolIds.length === 0 &&
    diff.removedToolIds.length === 0 &&
    diff.changedToolIds.length === 0 &&
    !diff.metaChanged
  );
}
