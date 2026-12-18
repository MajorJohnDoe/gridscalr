import { t } from "../../i18n";
import { normalizeSha256 } from "../../model/assets";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import { makeId } from "../../model/ids";
import {
  addItem,
  ensureActiveLayer,
  layerLockedOnPage,
  layerVisibleOnPage,
} from "../../model/layers";
import { currentPageId } from "../../model/pages";
import type { Point, Project, SelectionRef } from "../../model/types";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
import type { Draft } from "../../canvas/draftRenderer";
import { addProjectResources } from "./model/homeResources";
import { isValidSelectionSnapshot, selectionToolUserTemplate } from "./model/selectionTool";
import { planSelectionPlacement, selectionPreviewItems } from "./model/selectionPlacement";
import type { TokenValues } from "./model/tokens";
import type { ArmedTool } from "./model/armed";
import { nowIso, state } from "./state";
import { resolveArmedSelectionResource } from "./selectionResources";

/**
 * Phase 2E selection/composition arming and placement helpers, kept out of
 * `placing.ts` so that controller stays within the module budget. Placement
 * inserts every composition item into one target layer in one store mutation
 * (assets registered/reused in the same undo step), then selects all placed
 * items as an ordinary multi-selection group.
 */

export { selectionToolUserTemplate };
export { createSelectionArmedState } from "./selectionResources";

export function buildSelectionGhostDraft(armed: ArmedTool, anchor: Point): Draft | null {
  if (armed.tool.type !== "selection" || !armed.tool.payload?.selection) return null;
  const items = selectionPreviewItems(armed.tool.payload.selection, anchor);
  if (!items) return null;
  return { kind: "toolChest", points: [anchor], cursor: anchor, items } as Draft;
}

function recordRecent(source: ArmedTool["source"], setId: string, toolId: string): void {
  state.recent = [
    { source, setId, toolId },
    ...state.recent.filter(
      (entry) => !(entry.source === source && entry.setId === setId && entry.toolId === toolId),
    ),
  ].slice(0, 12);
}

function targetLayerUnavailable(project: Project, layerKind: "measure" | "draw", pageId: string) {
  const hierarchy = buildLayerHierarchy(project.layers);
  const active = project.layers.find(
    (layer) => layer.id === project.activeLayerId && layer.kind === layerKind,
  );
  if (!active) return null;
  if (
    layerVisibleOnPage(active, pageId, hierarchy) &&
    !layerLockedOnPage(active, pageId, hierarchy)
  ) {
    return null;
  }
  return {
    name: active.name,
    state: layerLockedOnPage(active, pageId, hierarchy)
      ? t("canvas.stateLocked")
      : t("canvas.stateHidden"),
  };
}

/** Places an armed selection tool; returns true when the click was consumed. */
export function placeSelectionComposition(
  armed: ArmedTool,
  anchor: Point,
  values: TokenValues,
): boolean {
  const project = store.project;
  if (!project || armed.tool.type !== "selection") return false;
  const pageId = currentPageId(project, store.ui.page);
  if (!pageId) return false;
  const snapshot = armed.tool.payload?.selection;
  if (!snapshot || !isValidSelectionSnapshot(snapshot)) {
    toast(t("toolChest.selection.invalid"), "warning");
    return true;
  }
  const result = planSelectionPlacement({
    project,
    snapshot,
    anchor,
    pageId,
    values,
    now: nowIso(),
    newId: (prefix) => makeId(prefix),
    resolveResource: (assetHash, assetKind) =>
      resolveArmedSelectionResource(armed, project, assetHash, assetKind),
    sourceHome: armed.source,
  });
  if (!result.ok) {
    toast(
      t(
        result.reason === "missingResource"
          ? "toolChest.selection.resourceMissing"
          : result.reason === "invalidResource"
            ? "toolChest.selection.invalidResource"
            : "toolChest.selection.invalid",
      ),
      "warning",
    );
    return true;
  }
  const plan = result.plan;
  const unavailable = targetLayerUnavailable(project, plan.layerKind, pageId);
  if (unavailable) {
    toast(t("canvas.layerUnavailable", unavailable), "warning");
    return true;
  }
  let layerId = "";
  const refs: SelectionRef[] = [];
  store.mutate((next) => {
    const layer = ensureActiveLayer(next, plan.layerKind, pageId);
    addProjectResources(next, plan.resources, (resource) => {
      const hash = normalizeSha256(resource.sha256) ?? "";
      return plan.assetIdByHash.get(hash) ?? makeId("img");
    });
    for (const item of plan.items) {
      addItem(next, layer.id, item);
      refs.push({ layerId: layer.id, itemId: item.id });
    }
    layerId = layer.id;
  }, "change");
  if (!layerId) return false;
  store.setSelectionMany(refs);
  recordRecent(armed.source, armed.setId, armed.tool.id);
  toast(t("toolChest.placed", { name: armed.tool.name }), "success");
  return true;
}

/** True when a valid selection tool carries a `{user}` token template. */
export function selectionToolNeedsUser(tool: ArmedTool["tool"]): boolean {
  if (tool.type !== "selection") return false;
  return Boolean(selectionToolUserTemplate(tool));
}
