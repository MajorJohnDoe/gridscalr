import { LANGUAGE_CHANGED_EVENT, t } from "../../i18n";
import { pageIdAt } from "../../model/pages";
import type { SelectionRef } from "../../model/types";
import { store, type ChangeReason, type ToolId } from "../../state/store";
import { THEME_CHANGED_EVENT } from "../../theme/theme";
import { toast } from "../../ui/toast";
import { invalidateSpaceLinkFlowCanvases, setSpaceLinkFlowCanvasSource } from "./canvas";
import { installSpaceLinkFlowKeyboard } from "./keyboard";
import {
  applySpaceLinkFlow,
  hitSpaceLinkTarget,
  removeSpaceLinkSelection,
  spaceLinkFlowEntry,
  spaceLinkFlowProjectIdentity,
  spaceLinkFlowState,
  toggleSpaceLinkSelection,
  type SpaceLinkFlowMode,
} from "./model";
import { installSpaceLinkFlowToolRailLock } from "./toolRail";
import {
  createSpaceLinkFlowPanel,
  spaceLinkFlowConfirmReasonText,
  spaceLinkFlowReasonText,
  type SpaceLinkFlowPanel,
} from "./ui";

/**
 * Lifecycle owner of the drawing-side multi-select flow: it minimises the
 * workspace through host hooks, routes canvas clicks and panel actions, owns
 * the one conditional mutation and restores the workspace on confirm/cancel.
 */

export interface SpaceLinkFlowRestoreOutcome {
  cancelled: boolean;
  spaceId: string;
  mode: SpaceLinkFlowMode;
}

export interface SpaceLinkFlowHost {
  suspendWorkspace?: () => void;
  restoreWorkspace?: (outcome: SpaceLinkFlowRestoreOutcome) => void;
}

interface FlowNotice {
  tone: "info" | "warning";
  text: () => string;
}

interface ActiveFlow {
  mode: SpaceLinkFlowMode;
  spaceId: string;
  selected: SelectionRef[];
  projectIdentity: string;
  projectLoadId: number;
  previousTool: ToolId;
  panel: SpaceLinkFlowPanel;
  notice: FlowNotice | null;
  unsubscribe: () => void;
  disposeKeyboard: () => void;
  disposeToolRail: () => void;
  confirming: boolean;
}

let host: SpaceLinkFlowHost = {};
let active: ActiveFlow | null = null;
let enforcingSelectTool = false;

export function configureSpaceLinkFlowHost(next: SpaceLinkFlowHost): void {
  host = { ...next };
}

export function isSpaceLinkFlowActive(): boolean {
  return active !== null;
}

function hostSuspend(): void {
  host.suspendWorkspace?.();
}

function hostRestore(outcome: SpaceLinkFlowRestoreOutcome): void {
  host.restoreWorkspace?.(outcome);
}

function update(): void {
  const current = active;
  if (!current) return;
  const project = store.project;
  if (!project) return;
  const flow = spaceLinkFlowState(
    project,
    current.spaceId,
    current.mode,
    store.ui.page,
    current.selected,
    store.readOnly,
  );
  setSpaceLinkFlowCanvasSource({
    mode: current.mode,
    spaceId: current.spaceId,
    selectedRefs: current.selected,
  });
  const notice = current.notice
    ? { tone: current.notice.tone, text: current.notice.text() }
    : flow.spaceExists
      ? null
      : { tone: "warning" as const, text: t("spaceLinkFlow.notice.spaceMissing") };
  current.panel.render({ flow, notice });
  invalidateSpaceLinkFlowCanvases();
}

function setNotice(tone: "info" | "warning", text: () => string): void {
  if (!active) return;
  active.notice = { tone, text };
  update();
}

function noteToolLocked(): void {
  if (!active) return;
  setNotice("warning", () => t("spaceLinkFlow.notice.toolLocked"));
}

function onLanguageChange(): void {
  update();
}

function onThemeChange(): void {
  invalidateSpaceLinkFlowCanvases();
}

function onWindowResize(): void {
  invalidateSpaceLinkFlowCanvases();
}

function cleanupFlow(restoreTool: boolean): ActiveFlow | null {
  const current = active;
  if (!current) return null;
  active = null;
  current.panel.destroy();
  current.unsubscribe();
  current.disposeKeyboard();
  current.disposeToolRail();
  window.removeEventListener(LANGUAGE_CHANGED_EVENT, onLanguageChange);
  window.removeEventListener(THEME_CHANGED_EVENT, onThemeChange);
  window.removeEventListener("resize", onWindowResize);
  window.removeEventListener("dblclick", onCanvasSuppressCapture, true);
  window.removeEventListener("contextmenu", onCanvasSuppressCapture, true);
  document.body.classList.remove("space-link-flow-active");
  setSpaceLinkFlowCanvasSource(null);
  if (restoreTool && store.project && store.ui.activeTool !== current.previousTool) {
    store.setTool(current.previousTool);
  }
  invalidateSpaceLinkFlowCanvases();
  return current;
}

function abortFlow(): void {
  cleanupFlow(false);
}

export function disposeSpaceLinkFlow(): void {
  cleanupFlow(false);
}

function cancelSpaceLinkFlow(): void {
  const current = active;
  if (!current) return;
  const outcome: SpaceLinkFlowRestoreOutcome = {
    cancelled: true,
    spaceId: current.spaceId,
    mode: current.mode,
  };
  cleanupFlow(true);
  hostRestore(outcome);
}

function toggleSelection(ref: SelectionRef): void {
  const current = active;
  const project = store.project;
  if (!current || !project) return;
  const entry = spaceLinkFlowEntry(project, current.spaceId, current.mode, ref);
  if (!entry.eligible) {
    const reason = entry.reason ?? "missing";
    setNotice("warning", () => spaceLinkFlowReasonText(reason));
    return;
  }
  current.selected = toggleSpaceLinkSelection(current.selected, ref);
  current.notice = null;
  update();
}

function removeSelection(ref: SelectionRef): void {
  const current = active;
  if (!current) return;
  current.selected = removeSpaceLinkSelection(current.selected, ref);
  current.notice = null;
  update();
}

function confirmSpaceLinkFlow(): void {
  const current = active;
  if (!current) return;
  const project = store.project;
  if (!project) {
    abortFlow();
    return;
  }
  if (store.readOnly) {
    setNotice("warning", () => t("viewOnly.disabled"));
    return;
  }
  const before = spaceLinkFlowState(
    project,
    current.spaceId,
    current.mode,
    store.ui.page,
    current.selected,
    store.readOnly,
  );
  const confirmReason = before.confirmReason;
  if (!before.confirmEnabled && confirmReason) {
    const mode = current.mode;
    setNotice("warning", () => spaceLinkFlowConfirmReasonText(mode, confirmReason));
    return;
  }
  const outcome: SpaceLinkFlowRestoreOutcome = {
    cancelled: false,
    spaceId: current.spaceId,
    mode: current.mode,
  };
  const name = before.spaceName ?? "";
  const holder: {
    changed: number;
    skipped: number;
    excluded: number;
    noScale: number;
  } = { changed: 0, skipped: 0, excluded: 0, noScale: 0 };
  current.confirming = true;
  const changed = store.mutateIfChanged((live) => {
    const result = applySpaceLinkFlow(live, current.spaceId, current.mode, current.selected);
    holder.changed = result.changed;
    holder.skipped = result.skipped.length;
    holder.excluded = result.excluded;
    holder.noScale = result.noScale;
    return result.changed > 0;
  }, "change");
  if (active !== current) return;
  current.confirming = false;
  if (!changed) {
    setNotice("warning", () => t("spaceLinkFlow.notice.nothingChanged"));
    return;
  }
  cleanupFlow(true);
  hostRestore(outcome);
  toast(
    t(current.mode === "link" ? "spaceLinkFlow.doneLink" : "spaceLinkFlow.doneUnlink", {
      count: holder.changed,
      name,
    }),
    "success",
  );
  if (holder.skipped > 0) {
    toast(t("spaceLinkFlow.skipped", { count: holder.skipped }), "warning");
  }
  if (current.mode === "link") {
    if (holder.excluded > 0) {
      toast(t("spaceLinkFlow.warningExcluded", { count: holder.excluded }), "warning");
    }
    if (holder.noScale > 0) {
      toast(t("spaceLinkFlow.warningNoScale", { count: holder.noScale }), "warning");
    }
  }
}

function onCanvasSuppressCapture(event: Event): void {
  if (!active) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (!(target instanceof HTMLCanvasElement) && !target.closest(".canvas-host")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

function enforceSelectTool(current: ActiveFlow): void {
  if (store.ui.activeTool === "select") return;
  current.notice = { tone: "warning", text: () => t("spaceLinkFlow.notice.toolLocked") };
  if (enforcingSelectTool) return;
  enforcingSelectTool = true;
  try {
    store.setTool("select");
  } finally {
    enforcingSelectTool = false;
  }
  update();
}

function onStoreChange(reason: ChangeReason): void {
  const current = active;
  if (!current || current.confirming) return;
  if (reason === "cursor" || reason === "view" || reason === "selection") return;
  const project = store.project;
  if (
    !project ||
    store.projectLoadId !== current.projectLoadId ||
    spaceLinkFlowProjectIdentity(project) !== current.projectIdentity
  ) {
    abortFlow();
    return;
  }
  if (reason === "tool") {
    if (store.ui.activeTool !== "select") enforceSelectTool(current);
    return;
  }
  if (reason === "page") current.notice = null;
  update();
}

export function startSpaceLinkFlow(spaceId: string, mode: SpaceLinkFlowMode): boolean {
  if (active) return false;
  const project = store.project;
  if (!project || store.readOnly) return false;
  if (!project.spaces.some((space) => space.id === spaceId)) return false;
  const previousTool = store.ui.activeTool;
  const panel = createSpaceLinkFlowPanel({
    onToggle: toggleSelection,
    onRemove: removeSelection,
    onConfirm: confirmSpaceLinkFlow,
    onCancel: cancelSpaceLinkFlow,
  });
  const flow: ActiveFlow = {
    mode,
    spaceId,
    selected: [],
    projectIdentity: spaceLinkFlowProjectIdentity(project),
    projectLoadId: store.projectLoadId,
    previousTool,
    panel,
    notice: null,
    unsubscribe: () => undefined,
    disposeKeyboard: () => undefined,
    disposeToolRail: () => undefined,
    confirming: false,
  };
  active = flow;
  hostSuspend();
  if (store.ui.activeTool !== "select") store.setTool("select");
  document.body.classList.add("space-link-flow-active");
  flow.disposeToolRail = installSpaceLinkFlowToolRailLock(noteToolLocked);
  flow.disposeKeyboard = installSpaceLinkFlowKeyboard({
    isInsidePanel: (target) =>
      target instanceof Element && Boolean(target.closest(".space-link-flow-panel")),
    cancel: cancelSpaceLinkFlow,
  });
  flow.unsubscribe = store.subscribe(onStoreChange);
  window.addEventListener(LANGUAGE_CHANGED_EVENT, onLanguageChange);
  window.addEventListener(THEME_CHANGED_EVENT, onThemeChange);
  window.addEventListener("resize", onWindowResize);
  window.addEventListener("dblclick", onCanvasSuppressCapture, true);
  window.addEventListener("contextmenu", onCanvasSuppressCapture, true);
  update();
  panel.focus();
  return true;
}

export function cancelActiveSpaceLinkFlow(): void {
  cancelSpaceLinkFlow();
}

export function spaceLinkFlowCanvasClick(page: { x: number; y: number }): boolean {
  if (!active) return false;
  const project = store.project;
  if (!project) {
    abortFlow();
    return true;
  }
  const pageId = pageIdAt(project, store.ui.page);
  if (!pageId) return true;
  const hit = hitSpaceLinkTarget(project, pageId, page, 7 / store.ui.zoom);
  if (!hit) {
    setNotice("info", () => t("spaceLinkFlow.notice.empty"));
    return true;
  }
  if (hit.item.kind !== "area") {
    setNotice("warning", () => t("spaces.problem.notArea"));
    return true;
  }
  toggleSelection({ layerId: hit.layer.id, itemId: hit.item.id });
  return true;
}
