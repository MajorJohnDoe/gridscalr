import type { ManagerContext } from "./context";
import {
  handleManagerDropFiles,
  isToolsFileName,
  resolveManagerLibraryFileTarget,
  type ManagerDropFile,
} from "./fileDrop";

/**
 * Native Tauri drop bridge for the open Manage Tool Chest dialog. The topmost
 * element at the pointer (`document.elementFromPoint`) decides ownership, so a
 * dialog overlapping the docked panel or Pages panel consumes the drop first
 * and never falls through to the global PDF/TIF/project opener.
 */

interface ActiveManager {
  ctx: ManagerContext;
  root: HTMLElement;
  modal: HTMLElement | null;
}

let activeManager: ActiveManager | null = null;
let highlighted: HTMLElement | null = null;

function clearHighlight(): void {
  if (!highlighted) return;
  highlighted.classList.remove("is-drop", "is-file-drop");
  highlighted = null;
}

function pointContactsManager(point: {
  x: number;
  y: number;
}): { entry: ActiveManager; element: Element } | null {
  const entry = activeManager;
  if (!entry || !entry.root.isConnected) return null;
  if (typeof document.elementFromPoint !== "function") return null;
  const element = document.elementFromPoint(point.x, point.y);
  if (!element) return null;
  const modal = entry.modal ?? entry.root.closest<HTMLElement>(".modal") ?? entry.root;
  if (element !== modal && !modal.contains(element)) return null;
  return { entry, element };
}

export function registerManagerNativeDrop(ctx: ManagerContext): () => void {
  const entry: ActiveManager = {
    ctx,
    root: ctx.root,
    modal: ctx.root.closest<HTMLElement>(".modal"),
  };
  activeManager = entry;
  highlighted = null;
  return () => {
    if (activeManager === entry) activeManager = null;
    clearHighlight();
  };
}

/** Claims file drag-over inside the open manager dialog so the panels beneath stay quiet. */
export function overToolChestManager(
  files: readonly ManagerDropFile[],
  point: { x: number; y: number },
): boolean {
  clearHighlight();
  const hit = pointContactsManager(point);
  if (!hit) return false;
  const { ctx, root } = hit.entry;
  if (ctx.state.tab === "library") {
    const resolved = resolveManagerLibraryFileTarget(ctx, root, hit.element);
    if (resolved && !(resolved.target.home === "project" && ctx.isReadOnly("project"))) {
      highlighted = resolved.element;
      highlighted.classList.add("is-file-drop");
    }
  } else if (ctx.state.tab === "exchange" && files.some((file) => isToolsFileName(file.name))) {
    const dropzone = root.querySelector<HTMLElement>(".mgr-dropzone");
    if (dropzone) {
      highlighted = dropzone;
      dropzone.classList.add("is-drop", "is-file-drop");
    }
  }
  return true;
}

export function leaveToolChestManager(): void {
  clearHighlight();
}

/** Consumes a native file drop when the topmost element at the point is in the manager dialog. */
export function dropFilesOnToolChestManager(
  files: readonly ManagerDropFile[],
  point: { x: number; y: number },
): boolean {
  const hit = pointContactsManager(point);
  clearHighlight();
  if (!hit) return false;
  void handleManagerDropFiles(hit.entry.ctx, files, hit.element).catch(() => undefined);
  return true;
}
