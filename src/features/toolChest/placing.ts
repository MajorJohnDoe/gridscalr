import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import {
  addItem,
  ensureActiveLayer,
  isMeasurementKind,
  layerLockedOnPage,
  layerVisibleOnPage,
} from "../../model/layers";
import { currentPageId } from "../../model/pages";
import type { Point } from "../../model/types";
import { store } from "../../state/store";
import type { Draft } from "../../canvas/draftRenderer";
import { textDialog } from "../../ui/dialogs";
import { setToolChestSidebarCollapsed } from "./uiHost";
import { toast } from "../../ui/toast";
import { findToolSet } from "./model/apply";
import { armPlanFor, buildPlacedCopyItem, translatedCopyPoints } from "./model/place";
import { canvasToolFor } from "./model/tool";
import {
  applyArmedOverridesToItem,
  captureArmedBaseline,
  hasArmedOverrides,
  resetArmedOverrides,
} from "./overrides";
import { starterToolSet } from "./model/starters";
import { localizedTokenName, templateNeedsUser, type TokenValues } from "./model/tokens";
import { currentTokenValues, nowIso, setsForHome, state, type ArmedTool } from "./state";
import type { ToolChestSource } from "./model/sourceFilter";
import { loadDisplayName } from "./io/localLibrary";
import { getTileDragRef, setTileDragRef } from "./dragRef";

/**
 * Arming and placing tools. Properties tools activate the matching canvas
 * tool with the stored settings applied as session defaults, so the normal
 * drawing flows (ghost preview, snapping, target layer, drag) apply
 * unchanged and temporary overrides never write back. Copy tools keep the
 * snapshot armed for the canvas ghost/place hooks: placing creates one
 * independent item in one undo step.
 */

/* ---------------- Arming and placing ---------------- */

let armedItemBaseline = 0;
let armedWatcher: (() => void) | null = null;
let restoringOverrides = false;

function totalItemCount(): number {
  const project = store.project;
  return project ? project.layers.reduce((total, layer) => total + layer.items.length, 0) : 0;
}

function recordRecent(source: ArmedTool["source"], setId: string, toolId: string): void {
  state.recent = [
    { source, setId, toolId },
    ...state.recent.filter(
      (entry) => !(entry.source === source && entry.setId === setId && entry.toolId === toolId),
    ),
  ].slice(0, 12);
}

function stopArmedWatcher(): void {
  armedWatcher?.();
  armedWatcher = null;
}

export function disarmTool(): void {
  if (!state.armed) return;
  const armed = state.armed;
  state.armed = null;
  stopArmedWatcher();
  if (hasArmedOverrides(armed)) {
    restoringOverrides = true;
    try {
      resetArmedOverrides(armed);
    } finally {
      restoringOverrides = false;
    }
  }
  store.setTool("select");
}

export function setArmedRepeat(repeat: boolean): void {
  if (state.armed) state.armed.repeat = repeat;
}

export function getArmedTool(): ArmedTool | null {
  return state.armed;
}

/**
 * Arms a tool for placement. Properties tools activate the matching canvas
 * tool with the stored settings applied as session defaults (temporary
 * overrides in the context bar then never write back). Copy tools keep the
 * snapshot armed for the canvas ghost/place hooks. Template references
 * delegate to the template wizard from the UI layer.
 */
export async function armTool(
  source: ToolChestSource | "starter",
  setId: string,
  toolId: string,
): Promise<boolean> {
  const project = store.project;
  if (!project || store.readOnly) return false;
  const set = source === "starter" ? starterToolSet() : findToolSet(setsForHome(source), setId);
  const tool = set?.tools.find((entry) => entry.id === toolId);
  if (!tool) return false;

  let userOverride: string | undefined;
  const template = tool.payload?.textTemplate;
  if (template && templateNeedsUser(template) && !loadDisplayName()) {
    const entered = await textDialog(
      t("toolChest.dynamicUser"),
      t("preferences.toolChest.note", { user: localizedTokenName("user") }),
      "",
      t("preferences.toolChest.label"),
    );
    if (entered === null) return false;
    userOverride = entered;
  }
  const values = currentTokenValues(userOverride);
  const plan = armPlanFor(tool, values);
  if (!plan.canvasTool) return false;

  if (plan.categoryId) store.setMeasureCategory(plan.categoryId);
  if (plan.room !== undefined) store.setMeasureRoom(plan.room);
  if (plan.countType) store.setMeasureCountType(plan.countType);
  if (plan.countQuantity !== undefined) store.setMeasureCountQuantity(plan.countQuantity);
  if (plan.areaMode) store.setMeasureAreaMode(plan.areaMode);
  if (plan.areaShape) store.setMeasureAreaShape(plan.areaShape);
  if (plan.symbolId && plan.canvasTool === "symbol") store.selectSymbol(plan.symbolId);
  if (plan.symbolStatus !== undefined) store.setSymbolStatus(plan.symbolStatus);
  if (plan.stampText) store.setStampText(plan.stampText);
  if (plan.color || plan.strokeWidth !== undefined || plan.fontSize !== undefined) {
    store.setStyle({
      ...(plan.color ? { color: plan.color } : {}),
      ...(plan.strokeWidth !== undefined ? { strokeWidth: plan.strokeWidth } : {}),
      ...(plan.fontSize !== undefined ? { fontSize: plan.fontSize } : {}),
    });
  }
  if (plan.highlightShape) store.setHighlightShape(plan.highlightShape);
  if (plan.arrowHeads) store.setArrowHeads(plan.arrowHeads);

  state.armed = {
    source,
    setId,
    tool: structuredClone(tool),
    repeat: true,
    baseline: captureArmedBaseline(),
    baselineUser: userOverride ?? loadDisplayName(),
    ...(userOverride !== undefined ? { userOverride } : {}),
  };
  armedItemBaseline = totalItemCount();
  stopArmedWatcher();
  armedWatcher = store.subscribe((reason) => {
    if (restoringOverrides || !state.armed) return;
    const armed = state.armed;
    if (reason === "tool") {
      const expected = canvasToolFor(armed.tool);
      if (expected && store.ui.activeTool !== expected) {
        state.armed = null;
        stopArmedWatcher();
        if (hasArmedOverrides(armed)) {
          restoringOverrides = true;
          try {
            resetArmedOverrides(armed);
          } finally {
            restoringOverrides = false;
          }
        }
      }
      return;
    }
    if (reason !== "change") return;
    if (totalItemCount() <= armedItemBaseline) return;
    if (hasArmedOverrides(armed)) {
      restoringOverrides = true;
      try {
        resetArmedOverrides(armed);
      } finally {
        restoringOverrides = false;
      }
    }
    if (!armed.repeat) {
      disarmTool();
      return;
    }
    armedItemBaseline = totalItemCount();
  });

  store.setTool(plan.canvasTool);
  // setTool surfaces Layers for drawing tools; the panel stays the user's
  // home view while a tool is armed.
  store.setLeftTab("toolchest");
  setToolChestSidebarCollapsed(false);
  recordRecent(source, setId, toolId);
  return true;
}

/** Ghost draft for an armed copy-mode tool, or null when nothing is armed. */
export function toolChestGhost(anchor: Point): Draft | null {
  const armed = state.armed;
  if (!armed || armed.tool.mode !== "copy") return null;
  const points = translatedCopyPoints(armed.tool, anchor);
  if (!points) return null;
  return { kind: "toolChest", points, cursor: anchor } as Draft;
}

/**
 * Places an armed copy-mode tool at the snapped point: one independent item,
 * one undo step. Returns true when the click was consumed (placed, or
 * refused with an explanation), false when no copy tool is armed.
 */
export function placeToolChestCopy(anchor: Point): boolean {
  const armed = state.armed;
  const project = store.project;
  if (!armed || !project || armed.tool.mode !== "copy" || store.readOnly) return false;
  const values = currentTokenValues(armed.userOverride);
  const template = armed.tool.payload?.textTemplate;
  if (template && templateNeedsUser(template) && !values.user) {
    void textDialog(
      t("toolChest.dynamicUser"),
      t("preferences.toolChest.note", { user: localizedTokenName("user") }),
      "",
      t("preferences.toolChest.label"),
    ).then((entered) => {
      if (entered !== null && state.armed === armed) {
        armed.userOverride = entered;
        placeToolChestCopy(anchor);
      }
    });
    return true;
  }
  return doPlaceCopy(anchor, values);
}

function doPlaceCopy(anchor: Point, values: TokenValues): boolean {
  const armed = state.armed;
  const project = store.project;
  if (!armed || !project) return false;
  const pageId = currentPageId(project, store.ui.page);
  if (!pageId) return false;
  const item = buildPlacedCopyItem(
    project,
    armed.tool,
    anchor,
    pageId,
    values,
    nowIso(),
    makeId("item"),
  );
  if (!item) return false;
  applyArmedOverridesToItem(armed, project, item);
  const layerKind = isMeasurementKind(item.kind) ? "measure" : "draw";
  const hierarchy = buildLayerHierarchy(project.layers);
  const active = project.layers.find(
    (layer) => layer.id === project.activeLayerId && layer.kind === layerKind,
  );
  if (
    active &&
    (!layerVisibleOnPage(active, pageId, hierarchy) || layerLockedOnPage(active, pageId, hierarchy))
  ) {
    toast(
      t("canvas.layerUnavailable", {
        name: active.name,
        state: layerLockedOnPage(active, pageId, hierarchy)
          ? t("canvas.stateLocked")
          : t("canvas.stateHidden"),
      }),
      "warning",
    );
    return true;
  }
  let layerId = "";
  store.mutate((next) => {
    const layer = ensureActiveLayer(next, layerKind, pageId);
    addItem(next, layer.id, item);
    layerId = layer.id;
  }, "change");
  if (layerId) {
    store.setSelection({ layerId, itemId: item.id });
    recordRecent(armed.source, armed.setId, armed.tool.id);
    toast(t("toolChest.placed", { name: armed.tool.name }), "success");
    if (hasArmedOverrides(armed)) {
      restoringOverrides = true;
      try {
        resetArmedOverrides(armed);
      } finally {
        restoringOverrides = false;
      }
    }
    if (!armed.repeat) disarmTool();
    else armedItemBaseline = totalItemCount();
  }
  return true;
}

/**
 * A Tool Chest tile dropped on the canvas: Copy tools place an independent
 * item at the snapped drop point; Properties tools arm at the drop and let the
 * user draw normally. Never touches the stored tool.
 */
export async function dropToolChestTool(
  ref: { source: ToolChestSource | "starter"; setId: string; toolId: string } | null,
  page: Point,
): Promise<boolean> {
  const drag = ref ?? getTileDragRef();
  if (!drag) return false;
  setTileDragRef(null);
  const set =
    drag.source === "starter"
      ? starterToolSet()
      : findToolSet(setsForHome(drag.source), drag.setId);
  const tool = set?.tools.find((entry) => entry.id === drag.toolId);
  if (!tool || tool.type === "templateRef") return false;
  const armed = await armTool(drag.source, drag.setId, drag.toolId);
  if (!armed) return false;
  if (state.armed?.tool.mode === "copy") return placeToolChestCopy(page);
  return true;
}

/** Canvas hooks object App passes to CanvasView (one wiring line). */
export const toolChestCanvasHooks = {
  ghost: toolChestGhost,
  place: placeToolChestCopy,
  drop: dropToolChestTool,
};

/** Escape route used by App: armed tool first, then the panel. */
export function handleToolChestEscape(): boolean {
  if (state.armed) {
    disarmTool();
    return true;
  }
  if (store.ui.leftTab === "toolchest") {
    setToolChestSidebarCollapsed(true);
    const btn = document.querySelector<HTMLButtonElement>("[data-toolchest-btn]");
    btn?.focus({ preventScroll: true });
    return true;
  }
  return false;
}
