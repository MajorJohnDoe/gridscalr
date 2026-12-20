import { el } from "../../../../ui/dom";
import type { DropTarget, ManagerDragSource } from "../../model/drag";
import type { ManagerContext } from "./context";

/** DOM drop-target resolution and floating drag-hint helpers for the manager. */

export interface DragState {
  source: ManagerDragSource;
  hint: HTMLElement;
  lastTarget: HTMLElement | null;
  lastKey: string;
}

export function createHint(): HTMLElement {
  const hint = el("div", "mgr-drag-hint");
  hint.hidden = true;
  hint.setAttribute("role", "status");
  hint.setAttribute("aria-live", "polite");
  document.body.append(hint);
  return hint;
}

export function showHint(hint: HTMLElement, event: DragEvent, text: string, kind: string): void {
  hint.hidden = false;
  hint.dataset.kind = kind;
  hint.textContent = text;
  hint.style.left = `${Math.round(event.clientX + 14)}px`;
  hint.style.top = `${Math.round(event.clientY + 18)}px`;
}

export function clearHighlight(state: DragState | null): void {
  if (state?.lastTarget) {
    state.lastTarget.classList.remove("is-drop", "is-file-drop");
    state.lastTarget = null;
    state.lastKey = "";
  }
}

export function isFilesEvent(event: DragEvent): boolean {
  const types = event.dataTransfer?.types;
  if (!types) return false;
  return Array.from(types).includes("Files");
}

export function attr(element: Element, name: string): string {
  return element.getAttribute(name) ?? "";
}

export function targetFromElement(
  raw: Element,
  ctx: ManagerContext,
  root: HTMLElement,
): { target: DropTarget; element: HTMLElement } | null {
  if (!root.contains(raw)) return null;
  const current = ctx.currentSet();
  const toolElement = raw.closest<HTMLElement>("[data-drop-tool-id]");
  if (toolElement) {
    const home = attr(toolElement, "data-drop-home") === "local" ? "local" : "project";
    const setId = attr(toolElement, "data-drop-set-id");
    if (!setId) return null;
    return {
      element: toolElement,
      target: {
        kind: "tool",
        home,
        setId,
        groupId: attr(toolElement, "data-drop-group-id") || null,
        beforeToolId: attr(toolElement, "data-drop-tool-id"),
      },
    };
  }
  const emptyZone = raw.closest<HTMLElement>(".mgr-empty-dropzone");
  if (emptyZone) {
    const home = attr(emptyZone, "data-drop-home") === "local" ? "local" : "project";
    const setId = attr(emptyZone, "data-drop-set-id");
    if (!setId) return null;
    return {
      element: emptyZone,
      target: { kind: "surface", home, setId, groupId: null },
    };
  }
  const groupElement = raw.closest<HTMLElement>("[data-drop-group-id]");
  if (groupElement) {
    const home = attr(groupElement, "data-drop-home") === "local" ? "local" : "project";
    const setId = attr(groupElement, "data-drop-set-id");
    if (!setId) return null;
    const emptyGroup =
      groupElement.classList.contains("mgr-group-empty-drop") ||
      groupElement.classList.contains("mgr-empty-group-row");
    return {
      element: groupElement,
      target: {
        kind: emptyGroup ? "empty-group" : "group",
        home,
        setId,
        groupId: attr(groupElement, "data-drop-group-id") || null,
      },
    };
  }
  const setElement = raw.closest<HTMLElement>("[data-drop-set-id]");
  if (setElement) {
    const home = attr(setElement, "data-drop-home") === "local" ? "local" : "project";
    const setId = attr(setElement, "data-drop-set-id");
    if (!setId) return null;
    return {
      element: setElement,
      target: { kind: "set", home, setId, groupId: null },
    };
  }
  if (current && raw.closest(".mgr-content, .mgr-main, .mgr-empty-state")) {
    return {
      element: raw.closest<HTMLElement>(".mgr-content, .mgr-main, .mgr-empty-state")!,
      target: {
        kind: "surface",
        home: current.home,
        setId: current.set.id,
        groupId: null,
      },
    };
  }
  return null;
}

export function targetFromEvent(
  event: DragEvent,
  ctx: ManagerContext,
  root: HTMLElement,
): { target: DropTarget; element: HTMLElement } | null {
  const raw = event.target;
  if (!(raw instanceof Element)) return null;
  return targetFromElement(raw, ctx, root);
}

export function targetLabel(ctx: ManagerContext, target: DropTarget): string {
  const set = ctx.setsFor(target.home).find((entry) => entry.id === target.setId);
  if (!set) return "";
  if (target.kind === "surface") return set.name;
  if (!target.groupId) return set.name;
  const group = (set.groups ?? []).find((entry) => entry.id === target.groupId);
  return group ? `${set.name} · ${group.name}` : set.name;
}

export function targetReadOnly(ctx: ManagerContext, target: DropTarget): boolean {
  return target.home === "project" && ctx.isReadOnly("project");
}
