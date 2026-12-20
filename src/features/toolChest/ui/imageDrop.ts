import { t } from "../../../i18n";
import { toast } from "../../../ui/toast";
import type { ImageToolInput } from "../io/imageToolIntake";
import type { ToolChestSource } from "../model/sourceFilter";
import { getToolChestState } from "../state";
import { addImageFilesWithDialog } from "./imageToolDialog";
import { addSvgFilesWithDialog } from "./svgToolDialog";
import type { SvgToolInput } from "../io/svgToolIntake";

/**
 * PNG/JPEG drop target for the Tool Chest panel: a set rail icon, the active
 * set view or (for a native Tauri drop at pointer coordinates) the panel under
 * the pointer. Internal tile drags are ignored; a file drop never opens the
 * image as a drawing/project.
 */

interface SetTarget {
  source: ToolChestSource;
  setId: string;
}

function parseTarget(element: Element | null): SetTarget | null {
  const holder = element?.closest<HTMLElement>("[data-toolchest-set]");
  if (!holder) return null;
  const setId = holder.dataset.toolchestSet ?? "";
  const source = holder.dataset.toolchestSource;
  if (!setId || (source !== "project" && source !== "local")) return null;
  return { source, setId };
}

function selectedTarget(): SetTarget | null {
  const selection = getToolChestState().selection;
  return selection.kind === "set" && selection.setId
    ? { source: selection.source, setId: selection.setId }
    : null;
}

function targetAtPoint(point: { x: number; y: number }): SetTarget | null {
  const element = document.elementFromPoint(point.x, point.y);
  return parseTarget(element) ?? selectedTarget();
}

function isFileDrop(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

function clearDropMarks(root: ParentNode): void {
  for (const node of root.querySelectorAll(".is-drop-target")) {
    node.classList.remove("is-drop-target");
  }
}

function isSvgFile(name: string, type?: string): boolean {
  return /\.svg$/i.test(name) || (type ?? "").toLowerCase() === "image/svg+xml";
}

export function installToolChestImageDrop(
  panel: HTMLElement,
  options: { refresh?: () => void } = {},
): void {
  const dragover = (event: DragEvent): void => {
    if (!isFileDrop(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    clearDropMarks(panel);
    const target = parseTarget(event.target as Element | null) ?? selectedTarget();
    if (target) {
      const holder = [...panel.querySelectorAll<HTMLElement>("[data-toolchest-set]")].find(
        (node) =>
          node.dataset.toolchestSet === target.setId &&
          node.dataset.toolchestSource === target.source,
      );
      (holder ?? panel).classList.add("is-drop-target");
    }
  };
  const dragleave = (event: DragEvent): void => {
    if (!isFileDrop(event)) return;
    const rect = panel.getBoundingClientRect();
    const x = event.clientX;
    const y = event.clientY;
    if (x <= rect.left || x >= rect.right || y <= rect.top || y >= rect.bottom) {
      clearDropMarks(panel);
    }
  };
  const drop = (event: DragEvent): void => {
    if (!isFileDrop(event)) return;
    event.preventDefault();
    event.stopPropagation();
    clearDropMarks(panel);
    const target = parseTarget(event.target as Element | null) ?? selectedTarget();
    if (!target) {
      toast(t("toolChest.image.dropNoSet"), "warning");
      return;
    }
    const imageInputs: ImageToolInput[] = [];
    const svgInputs: SvgToolInput[] = [];
    for (const file of event.dataTransfer?.files ?? []) {
      if (isSvgFile(file.name, file.type)) svgInputs.push({ name: file.name, file });
      else imageInputs.push({ name: file.name, file });
    }
    if (!imageInputs.length && !svgInputs.length) return;
    void (async () => {
      let changed = false;
      if (imageInputs.length)
        changed =
          (await addImageFilesWithDialog(target.source, target.setId, imageInputs)) || changed;
      if (svgInputs.length)
        changed = (await addSvgFilesWithDialog(target.source, target.setId, svgInputs)) || changed;
      if (changed) options.refresh?.();
    })();
  };
  panel.addEventListener("dragover", dragover);
  panel.addEventListener("dragleave", dragleave);
  panel.addEventListener("drop", drop);
}

/** Native Tauri drop bridge: only consumes files inside the Tool Chest panel. */
export function dropImageFilesOnToolChest(
  files: readonly ImageToolInput[],
  point: { x: number; y: number },
): boolean {
  const panel = document.querySelector<HTMLElement>(".toolchest-panel");
  if (!panel) return false;
  const rect = panel.getBoundingClientRect();
  if (point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom) {
    return false;
  }
  // Own the point only when the topmost element is inside this panel; an open
  // dialog overlapping the panel must consume the drop instead.
  if (typeof document.elementFromPoint === "function") {
    const topmost = document.elementFromPoint(point.x, point.y);
    if (topmost && !panel.contains(topmost)) return false;
  }
  if (!files.length) return true;
  const target = targetAtPoint(point);
  if (!target) {
    const allSvg = files.every((file) => isSvgFile(file.name));
    toast(t(allSvg ? "toolChest.svg.dropNoSet" : "toolChest.image.dropNoSet"), "warning");
    return true;
  }
  const imageInputs: ImageToolInput[] = [];
  const svgInputs: SvgToolInput[] = [];
  for (const file of files) {
    if (isSvgFile(file.name)) svgInputs.push(file);
    else imageInputs.push(file);
  }
  if (imageInputs.length) void addImageFilesWithDialog(target.source, target.setId, imageInputs);
  if (svgInputs.length) void addSvgFilesWithDialog(target.source, target.setId, svgInputs);
  return true;
}
