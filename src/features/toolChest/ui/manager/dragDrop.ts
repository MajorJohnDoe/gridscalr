import { t } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import {
  canDropManagerSource,
  planToolDrop,
  type DropTarget,
  type ManagerDragSource,
} from "../../model/drag";
import type { ManagerContext } from "./context";
import { filesFromDataTransfer } from "./fileIntake";
import { dropTargetGroupId, handleManagerDropFiles } from "./fileDrop";
import { applySetDrop, applyToolDrop, hintFor } from "./dragExecutor";
import {
  attr,
  clearHighlight,
  createHint,
  isFilesEvent,
  showHint,
  targetFromEvent,
  targetLabel,
  targetReadOnly,
  type DragState,
} from "./dragTargets";

/**
 * Library drag-and-drop controller. HTML5 drag events are read here, target
 * resolution and outcome plans are pure, and writes go through the manager
 * controllers: same-home moves are one undo step in Project, cross-home drops
 * are always independent copies that never mutate the source.
 */

export function installManagerDragDrop(ctx: ManagerContext, root: HTMLElement): () => void {
  let state: DragState | null = null;
  let fileHint: HTMLElement | null = null;
  let fileTarget: HTMLElement | null = null;
  let fileKey = "";

  const cleanup = (): void => {
    clearHighlight(state);
    state?.hint.remove();
    state = null;
    if (fileHint) {
      fileHint.hidden = true;
      fileHint.remove();
      fileHint = null;
    }
    if (fileTarget) {
      fileTarget.classList.remove("is-drop", "is-file-drop");
      fileTarget = null;
      fileKey = "";
    }
    root.classList.remove("is-drag-files");
  };

  const onDragStart = (event: DragEvent): void => {
    const raw = event.target;
    if (!(raw instanceof Element)) return;
    let source: ManagerDragSource | null = null;
    const setGrip = raw.closest<HTMLElement>("[data-drag-set]");
    const groupGrip = raw.closest<HTMLElement>("[data-drag-group]");
    const toolEl = raw.closest<HTMLElement>("[data-tool-id]");
    if (setGrip) {
      const home = attr(setGrip, "data-drag-home") === "local" ? "local" : "project";
      const setId = attr(setGrip, "data-drag-set");
      if (setId) source = { kind: "set", home, setId };
    } else if (groupGrip) {
      const home = attr(groupGrip, "data-drag-home") === "local" ? "local" : "project";
      const setId = attr(groupGrip, "data-drag-set-id");
      const groupId = attr(groupGrip, "data-drag-group");
      if (setId && groupId) source = { kind: "group", home, setId, groupId };
    } else if (toolEl) {
      const home = attr(toolEl, "data-home") === "local" ? "local" : "project";
      const setId = attr(toolEl, "data-set-id");
      const toolId = attr(toolEl, "data-tool-id");
      if (setId && toolId) {
        const selected = ctx.state.selectedToolIds;
        const set = ctx.setsFor(home).find((entry) => entry.id === setId);
        const toolIds =
          selected.has(toolId) && selected.size > 1 && set
            ? set.tools.filter((tool) => selected.has(tool.id)).map((tool) => tool.id)
            : [toolId];
        if (toolIds.length) source = { kind: "tools", fromHome: home, fromSetId: setId, toolIds };
      }
    }
    if (!source) return;
    if (source.kind === "set" || source.kind === "group") {
      if (ctx.isReadOnly(source.home)) {
        event.preventDefault();
        return;
      }
    }
    state = { source, hint: createHint(), lastTarget: null, lastKey: "" };
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = source.kind === "tools" ? "copyMove" : "move";
      try {
        event.dataTransfer.setData("text/plain", "gridscalr-toolchest");
      } catch {
        // Some environments reject custom drag data; module state still works.
      }
    }
  };

  const onDragOver = (event: DragEvent): void => {
    if (!state && isFilesEvent(event)) {
      // File drops inside the manager never bubble to the global drawing opener.
      event.preventDefault();
      event.stopPropagation();
      const resolved = targetFromEvent(event, ctx, root);
      if (!resolved) {
        if (fileTarget) {
          fileTarget.classList.remove("is-drop", "is-file-drop");
          fileTarget = null;
          fileKey = "";
        }
        if (fileHint) fileHint.hidden = true;
        return;
      }
      const { target, element } = resolved;
      if (targetReadOnly(ctx, target)) {
        if (fileTarget) {
          fileTarget.classList.remove("is-drop", "is-file-drop");
          fileTarget = null;
          fileKey = "";
        }
        if (fileHint) fileHint.hidden = true;
        return;
      }
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      const key = `${target.home}:${target.setId}:${target.groupId ?? ""}:${target.kind}`;
      if (!fileHint) {
        fileHint = createHint();
        fileHint.dataset.kind = "files";
        fileHint.innerHTML = icon("upload", 14);
        fileHint.append(el("span"));
      }
      if (fileKey !== key) {
        if (fileTarget) fileTarget.classList.remove("is-drop", "is-file-drop");
        clearHighlight(null);
        fileTarget = element;
        fileKey = key;
        element.classList.add("is-drop", "is-file-drop");
        const groupId = dropTargetGroupId(ctx, target);
        let label = targetLabel(ctx, target);
        if (target.kind === "surface" && groupId) {
          const set = ctx.setsFor(target.home).find((entry) => entry.id === target.setId);
          const group = set?.groups?.find((entry) => entry.id === groupId);
          if (set && group) label = `${set.name} · ${group.name}`;
        }
        const text = t("toolChest.mgr.drop.files", { target: label });
        const span = fileHint.querySelector("span");
        if (span) span.textContent = text;
        else fileHint.textContent = text;
      }
      showHint(fileHint, event, fileHint.textContent ?? "", "files");
      return;
    }
    if (!state) return;
    const resolved = targetFromEvent(event, ctx, root);
    if (!resolved) {
      clearHighlight(state);
      state.hint.hidden = true;
      return;
    }
    const { target, element } = resolved;
    if (targetReadOnly(ctx, target)) {
      clearHighlight(state);
      state.hint.hidden = true;
      return;
    }
    if (!canDropManagerSource(state.source, target)) {
      clearHighlight(state);
      state.hint.hidden = true;
      return;
    }
    const text = hintFor(ctx, state, target);
    if (text === null) {
      clearHighlight(state);
      state.hint.hidden = true;
      return;
    }
    const key = `${target.home}:${target.setId}:${target.groupId ?? ""}:${target.kind}:${
      target.beforeToolId ?? ""
    }:${event.clientY > element.getBoundingClientRect().top + element.getBoundingClientRect().height / 2}`;
    if (state.lastKey !== key) {
      if (state.lastTarget) state.lastTarget.classList.remove("is-drop", "is-file-drop");
      state.lastTarget = element;
      state.lastKey = key;
      element.classList.add("is-drop");
    }
    event.preventDefault();
    if (event.dataTransfer) {
      const planAction =
        state.source.kind === "tools" ? planToolDrop(state.source, target).action : "move";
      event.dataTransfer.dropEffect = planAction === "copy" ? "copy" : "move";
    }
    const kind = state.source.kind === "tools" ? planToolDrop(state.source, target).action : "move";
    showHint(state.hint, event, text, kind);
  };

  const onDragLeave = (event: DragEvent): void => {
    const related = event.relatedTarget;
    if (related instanceof Node && root.contains(related)) return;
    clearHighlight(state);
    if (state) state.hint.hidden = true;
    if (fileTarget) {
      fileTarget.classList.remove("is-drop", "is-file-drop");
      fileTarget = null;
      fileKey = "";
    }
    if (fileHint) fileHint.hidden = true;
  };

  const onDrop = (event: DragEvent): void => {
    if (!state && isFilesEvent(event)) {
      event.preventDefault();
      event.stopPropagation();
      const files = filesFromDataTransfer(event.dataTransfer);
      const element = event.target instanceof Element ? event.target : null;
      cleanup();
      if (!files.length) return;
      void handleManagerDropFiles(
        ctx,
        files.map((file) => ({ name: file.name, file })),
        element,
      ).catch(() => undefined);
      return;
    }
    if (!state) return;
    event.preventDefault();
    const active = state;
    const resolved = targetFromEvent(event, ctx, root);
    cleanup();
    if (!resolved) return;
    const { target } = resolved;
    if (targetReadOnly(ctx, target)) return;
    if (!canDropManagerSource(active.source, target)) return;
    if (active.source.kind === "tools") {
      applyToolDrop(ctx, active.source, target);
    } else {
      applySetDrop(ctx, active.source, target, event);
    }
  };

  const onDragEnd = (): void => {
    cleanup();
  };

  const dialog = root.closest<HTMLElement>(".modal");
  const onDialogDragOver = (event: DragEvent): void => {
    if (!isFilesEvent(event)) return;
    if (event.target instanceof Node && root.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  };
  const onDialogDrop = (event: DragEvent): void => {
    if (!isFilesEvent(event)) return;
    if (event.target instanceof Node && root.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    const files = filesFromDataTransfer(event.dataTransfer);
    if (!files.length) return;
    const element = event.target instanceof Element ? event.target : null;
    void handleManagerDropFiles(
      ctx,
      files.map((file) => ({ name: file.name, file })),
      element,
    ).catch(() => undefined);
  };

  root.addEventListener("dragstart", onDragStart);
  root.addEventListener("dragover", onDragOver);
  root.addEventListener("dragleave", onDragLeave);
  root.addEventListener("drop", onDrop);
  root.addEventListener("dragend", onDragEnd);
  if (dialog) {
    dialog.addEventListener("dragover", onDialogDragOver);
    dialog.addEventListener("drop", onDialogDrop);
  }
  // A captured drag can end outside the window without a local dragend.
  window.addEventListener("dragend", onDragEnd);

  return () => {
    root.removeEventListener("dragstart", onDragStart);
    root.removeEventListener("dragover", onDragOver);
    root.removeEventListener("dragleave", onDragLeave);
    root.removeEventListener("drop", onDrop);
    root.removeEventListener("dragend", onDragEnd);
    if (dialog) {
      dialog.removeEventListener("dragover", onDialogDragOver);
      dialog.removeEventListener("drop", onDialogDrop);
    }
    window.removeEventListener("dragend", onDragEnd);
    cleanup();
  };
}

export type { DropTarget as ManagerDropTarget, ManagerDragSource as ManagerDrag };
