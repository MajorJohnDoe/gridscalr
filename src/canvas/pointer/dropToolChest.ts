import type { PointerHost, ToolChestDropRef } from "./PointerHost";
import { localFromClient } from "./primitives";
import { isSpaceLinkFlowActive, rejectSpaceLinkFlowToolChest } from "../../features/spaceLinkFlow";

/**
 * Canvas drag-and-drop seam for tiles dragged from the Tool Chest. The
 * feature owns placement; this only translates a DOM drop into the host's
 * `dropToolChest(ref, page)` seam and suppresses the window file-drop hint.
 */
const cleanups = new WeakMap<HTMLCanvasElement, () => void>();

export function installToolChestDrop(element: HTMLCanvasElement, host: PointerHost): void {
  const dragOver = (event: DragEvent): void => {
    if (!host.dropToolChest || host.isViewOnly()) return;
    const types = Array.from(event.dataTransfer?.types ?? []);
    if (!types.includes("application/x-gridscalr-tool")) return;
    if (isSpaceLinkFlowActive()) {
      if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  };
  const drop = (event: DragEvent): void => {
    if (!host.dropToolChest || host.isViewOnly()) return;
    const types = Array.from(event.dataTransfer?.types ?? []);
    if (!types.includes("application/x-gridscalr-tool")) return;
    if (isSpaceLinkFlowActive()) {
      event.preventDefault();
      event.stopPropagation();
      rejectSpaceLinkFlowToolChest();
      return;
    }
    const raw = event.dataTransfer?.getData("application/x-gridscalr-tool") ?? "";
    let ref: ToolChestDropRef | null = null;
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<ToolChestDropRef>;
        if (
          (parsed.source === "project" || parsed.source === "local") &&
          typeof parsed.setId === "string" &&
          typeof parsed.toolId === "string"
        ) {
          ref = { source: parsed.source, setId: parsed.setId, toolId: parsed.toolId };
        }
      } catch {
        ref = null;
      }
    }
    event.preventDefault();
    event.stopPropagation();
    const page = host.snapPoint(
      host.toPage(localFromClient(element, event.clientX, event.clientY)),
    );
    void Promise.resolve(host.dropToolChest(ref, page)).then((handled) => {
      if (handled) host.drawInteraction();
    });
  };
  removeToolChestDrop(element);
  element.addEventListener("dragover", dragOver);
  element.addEventListener("drop", drop);
  cleanups.set(element, () => {
    element.removeEventListener("dragover", dragOver);
    element.removeEventListener("drop", drop);
  });
}

export function removeToolChestDrop(element: HTMLCanvasElement): void {
  cleanups.get(element)?.();
  cleanups.delete(element);
}
