import { t } from "../../../../i18n";
import { fileSize, formatBytes, readFileText, type PickedToolsFile } from "../../../../io/platform";
import { toast } from "../../../../ui/toast";
import { fileDropGroupId, type DropTarget } from "../../model/drag";
import { addManagerFiles, type ManagerFileInput } from "./fileIntake";
import type { ManagerContext } from "./context";
import { targetFromElement, targetReadOnly } from "./dragTargets";
import { importSetAction } from "./toolActions";

/**
 * Manager file-drop routing shared by the DOM fallback and the native Tauri
 * bridge. Every dropped file inside the manager dialog is consumed here:
 * SVG/PNG/JPEG files go to the Library set target through the existing intake
 * (with rejection reasons), `.gridscalr-tools` files import through the
 * existing preview action on Import & export, and unsupported/target-less
 * drops get a localized manager message instead of the global drawing toast.
 */

export type ManagerDropFile = ManagerFileInput;
export const MAX_IMPORT_FILE_BYTES = 20 * 1024 * 1024;

export function isToolsFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith(".gridscalr-tools") || lower.endsWith(".json");
}

export function resolveManagerLibraryFileTarget(
  ctx: ManagerContext,
  root: HTMLElement,
  element: Element | null,
): { target: DropTarget; element: HTMLElement } | null {
  if (element) {
    const resolved = targetFromElement(element, ctx, root);
    if (resolved) return resolved;
  }
  const current = ctx.currentSet();
  if (!current) return null;
  const surface = element?.closest<HTMLElement>(
    ".mgr-content, .mgr-main, .mgr-empty-state, .mgr-library-layout, .mgr-root",
  );
  return {
    element: surface ?? root,
    target: {
      kind: "surface",
      home: current.home,
      setId: current.set.id,
      groupId: null,
    },
  };
}

export function dropTargetGroupId(ctx: ManagerContext, target: DropTarget): string | null {
  const current = ctx.currentSet();
  return fileDropGroupId(
    target,
    current?.home === target.home && current?.set.id === target.setId
      ? ctx.state.groupFilter
      : null,
  );
}

export async function importDroppedToolsFile(
  ctx: ManagerContext,
  file: ManagerDropFile,
): Promise<boolean> {
  if (!isToolsFileName(file.name)) {
    toast(t("toolChest.mgr.exchange.dropOnlyTools"), "warning");
    return false;
  }
  let picked: PickedToolsFile;
  try {
    if (file.file) {
      if (file.file.size > MAX_IMPORT_FILE_BYTES) {
        toast(
          t("toolChest.mgr.exchange.dropTooLarge", {
            size: formatBytes(MAX_IMPORT_FILE_BYTES),
          }),
          "warning",
        );
        return false;
      }
      picked = {
        name: file.name || "tools.gridscalr-tools",
        path: null,
        text: await file.file.text(),
      };
    } else if (file.path) {
      const size = await fileSize(file.path);
      if (size !== null && size > MAX_IMPORT_FILE_BYTES) {
        toast(
          t("toolChest.mgr.exchange.dropTooLarge", {
            size: formatBytes(MAX_IMPORT_FILE_BYTES),
          }),
          "warning",
        );
        return false;
      }
      picked = {
        name: file.name || "tools.gridscalr-tools",
        path: file.path,
        text: await readFileText(file.path),
      };
    } else {
      toast(t("toolChest.importFailed"), "warning");
      return false;
    }
  } catch {
    toast(t("toolChest.importFailed"), "warning");
    return false;
  }
  await importSetAction(ctx, picked);
  return true;
}

export async function handleManagerDropFiles(
  ctx: ManagerContext,
  files: readonly ManagerDropFile[],
  element: Element | null,
): Promise<boolean> {
  if (!files.length) return false;
  const first = files[0];
  if (ctx.state.tab === "exchange") {
    return importDroppedToolsFile(ctx, first);
  }
  if (ctx.state.tab !== "library") {
    toast(t("toolChest.mgr.drop.unsupported"), "warning");
    return false;
  }
  if (isToolsFileName(first.name)) {
    toast(t("toolChest.mgr.drop.unsupported"), "warning");
    return false;
  }
  const resolved = resolveManagerLibraryFileTarget(ctx, ctx.root, element);
  if (!resolved) {
    toast(t("toolChest.mgr.drop.noSet"), "warning");
    return false;
  }
  const { target } = resolved;
  if (targetReadOnly(ctx, target)) {
    toast(t("toolChest.mgr.drop.readOnly"), "warning");
    return false;
  }
  const groupId = dropTargetGroupId(ctx, target);
  const changed = await addManagerFiles(target.home, target.setId, files, groupId ?? undefined);
  if (changed) ctx.refresh();
  return changed;
}
