import { makeId } from "../../model/ids";
import type { ToolChestTool, ToolSet } from "../../model/types";
import { store } from "../../state/store";
import {
  addProjectTool,
  addToolToSet,
  ensureToolChest,
  findToolSet,
  moveToolBetweenSets,
  removeToolFromSet,
  setToolFavorite,
  updateToolInSet,
  upsertToolSet,
} from "./model/apply";
import { buildToolFromItem } from "./model/fromItem";
import { preserveToolGroupMembership } from "./model/groups";
import { createToolSet } from "./model/set";
import type { ToolChestSource } from "./model/sourceFilter";
import {
  nowIso,
  reportToolChestWriteFailure,
  selectToolChestSet,
  setsForHome,
  withHomeSets,
} from "./state";

/**
 * Tool-level writes inside sets plus save/update-from-selection. Project
 * writes are one store mutation each (one undo step) through the pure
 * model in `model/apply.ts`; local writes persist through the app-local
 * library in `state.ts`.
 */

/* ---------------- Tools inside sets ---------------- */

export function insertToolForHome(
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
): boolean {
  if (home === "local") {
    const result = withHomeSets(home, (sets) => addToolToSet(sets, setId, tool, nowIso()));
    if (!result.ok) {
      reportToolChestWriteFailure(result.reason);
      return false;
    }
    return result.value;
  }
  const project = store.project;
  if (!project) return false;
  let saved = false;
  store.mutate((next) => {
    saved = addProjectTool(next, setId, tool, nowIso());
  }, "change");
  return saved;
}

export function updateToolForHome(
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
): boolean {
  if (home === "local") {
    const result = withHomeSets(home, (sets) => updateToolInSet(sets, setId, tool, nowIso()));
    if (!result.ok) {
      reportToolChestWriteFailure(result.reason);
      return false;
    }
    return result.value;
  }
  const project = store.project;
  if (!project) return false;
  let saved = false;
  store.mutate((next) => {
    saved = updateToolInSet(ensureToolChest(next).sets, setId, tool, nowIso());
  }, "change");
  return saved;
}

export function deleteToolForHome(home: ToolChestSource, setId: string, toolId: string): boolean {
  if (home === "local") {
    const result = withHomeSets(home, (sets) => removeToolFromSet(sets, setId, toolId, nowIso()));
    if (!result.ok) {
      reportToolChestWriteFailure(result.reason);
      return false;
    }
    return result.value;
  }
  const project = store.project;
  if (!project) return false;
  let saved = false;
  store.mutate((next) => {
    saved = removeToolFromSet(ensureToolChest(next).sets, setId, toolId, nowIso());
  }, "change");
  return saved;
}

export function moveToolBetweenOwnSets(
  home: ToolChestSource,
  fromSetId: string,
  toSetId: string,
  toolId: string,
): boolean {
  const apply = (sets: ToolSet[]) =>
    moveToolBetweenSets(sets, fromSetId, toSetId, toolId, nowIso());
  if (home === "local") {
    const result = withHomeSets(home, apply);
    if (!result.ok) {
      reportToolChestWriteFailure(result.reason);
      return false;
    }
    return result.value;
  }
  const project = store.project;
  if (!project) return false;
  let moved = false;
  store.mutate((next) => {
    moved = apply(ensureToolChest(next).sets);
  }, "change");
  return moved;
}

export function setToolFavouriteForHome(
  home: ToolChestSource,
  setId: string,
  toolId: string,
  favorite: boolean,
): void {
  const apply = (sets: ToolSet[]) => setToolFavorite(sets, setId, toolId, favorite, nowIso());
  if (home === "local") {
    const result = withHomeSets(home, apply);
    if (!result.ok) reportToolChestWriteFailure(result.reason);
  } else if (store.project) {
    store.mutate((next) => {
      apply(ensureToolChest(next).sets);
    }, "change");
  }
}

/** Copies one tool into another set of the same home with a fresh id. */
export function copyToolToSetForHome(
  home: ToolChestSource,
  fromSetId: string,
  toolId: string,
  toSetId: string,
): boolean {
  const source = findToolSet(setsForHome(home), fromSetId);
  const tool = source?.tools.find((entry) => entry.id === toolId);
  if (!tool || !findToolSet(setsForHome(home), toSetId)) return false;
  const copy = structuredClone(tool);
  copy.id = makeId("tool");
  copy.createdAt = nowIso();
  copy.updatedAt = nowIso();
  // A copied tool has no target subgroup here; drop the set-local reference.
  delete copy.groupId;
  return insertToolForHome(home, toSetId, copy);
}

/* ---------------- Save from selection ---------------- */

export interface SaveToolRequest {
  name: string;
  mode: "properties" | "copy";
  /** One home, or both (two independent copies). */
  homes: ToolChestSource[];
  /** Existing set per home, or null to create a new set from `newSetName`. */
  setIds: Partial<Record<ToolChestSource, string>>;
  newSetName?: string;
  textTemplate?: string;
}

/**
 * Saves the primary selection as a tool. Every home is written once: creating
 * a new set and inserting the tool into it is one project undo step, and the
 * local library write is one confirmed save. Returns the created tool ids per
 * home, or null when the selection cannot become a Phase 1 tool.
 */
export function saveSelectionAsTool(
  request: SaveToolRequest,
): Partial<Record<ToolChestSource, string>> | null {
  const project = store.project;
  const selection = store.primarySelection;
  if (!project || !selection || store.readOnly) return null;
  const entry = project.layers
    .flatMap((layer) => layer.items.map((item) => ({ layer, item })))
    .find(({ layer, item }) => layer.id === selection.layerId && item.id === selection.itemId);
  if (!entry) return null;
  const created: Partial<Record<ToolChestSource, string>> = {};
  for (const home of request.homes) {
    const tool = buildToolFromItem(entry.item, {
      id: makeId("tool"),
      name: request.name,
      mode: request.mode,
      now: nowIso(),
      textTemplate: request.textTemplate,
    });
    if (!tool) return null;
    let createdSetId: string | undefined;
    if (home === "local") {
      const result = withHomeSets("local", (sets) => {
        let setId = request.setIds.local;
        if (!setId || !findToolSet(sets, setId)) {
          const set = createToolSet(
            { id: makeId("toolset"), name: request.newSetName ?? request.name, now: nowIso() },
            sets.length,
          );
          upsertToolSet(sets, set);
          setId = set.id;
          createdSetId = set.id;
        }
        return addToolToSet(sets, setId, tool, nowIso());
      });
      if (!result.ok) {
        reportToolChestWriteFailure(result.reason);
        continue;
      }
      if (result.value) {
        created.local = tool.id;
        if (createdSetId) selectToolChestSet({ kind: "set", source: "local", setId: createdSetId });
      }
      continue;
    }
    let saved = false;
    store.mutate((next) => {
      const sets = ensureToolChest(next).sets;
      let setId = request.setIds.project;
      if (!setId || !findToolSet(sets, setId)) {
        const set = createToolSet(
          { id: makeId("toolset"), name: request.newSetName ?? request.name, now: nowIso() },
          sets.length,
        );
        upsertToolSet(sets, set);
        setId = set.id;
        createdSetId = set.id;
      }
      saved = addToolToSet(sets, setId, tool, nowIso());
    }, "change");
    if (saved) {
      created.project = tool.id;
      if (createdSetId) selectToolChestSet({ kind: "set", source: "project", setId: createdSetId });
    }
  }
  return Object.keys(created).length ? created : null;
}

/** Rebuilds an existing tool from the current selection (explicit update). */
export function updateToolFromSelection(
  home: ToolChestSource,
  setId: string,
  toolId: string,
): boolean {
  const project = store.project;
  const selection = store.primarySelection;
  if (!project || !selection || store.readOnly) return false;
  const item = project.layers
    .flatMap((layer) => layer.items)
    .find((entry) => entry.id === selection.itemId);
  const set = findToolSet(setsForHome(home), setId);
  const existing = set?.tools.find((entry) => entry.id === toolId);
  if (!item || !set || !existing) return false;
  const rebuilt = buildToolFromItem(item, {
    id: toolId,
    name: existing.name,
    mode: existing.mode === "apply" ? "copy" : existing.mode,
    now: nowIso(),
  });
  if (!rebuilt) return false;
  rebuilt.tags = [...existing.tags];
  rebuilt.favorite = existing.favorite;
  preserveToolGroupMembership(rebuilt, existing, set);
  return updateToolForHome(home, setId, rebuilt);
}
