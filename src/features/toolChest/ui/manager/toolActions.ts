import { t } from "../../../../i18n";
import type { ToolChestTool } from "../../../../model/types";
import { toast } from "../../../../ui/toast";
import { importSetFlow } from "../../flows";
import type { PickedToolsFile } from "../../../../io/platform";
import { assignToolsToGroupForHome } from "../../groupActions";
import { setToolsFavouriteForHome } from "../../managerActions";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import {
  confirmDeleteTools,
  openAddTagDialog,
  openExportPreviewDialog,
  openGroupPickerDialog,
  openRenameToolDialog,
} from "./dialogs";
import type { ManagerContext } from "./context";
import { openMoveBeforeDialog } from "./reorderToolDialog";
import { openTransferDialog } from "./transferDialog";

/**
 * Tool-level manager actions: favourite, subgroup assignment, rename, tag,
 * bulk delete, move/copy transfer dialog, selection export preview and import
 * flow. One controller write per action keeps project undo single-step.
 */

export function toggleFavouriteAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  tools: readonly ToolChestTool[],
): void {
  if (ctx.isReadOnly(home) || !tools.length) return;
  const makeFavourite = !tools.every((tool) => tool.favorite);
  if (
    !setToolsFavouriteForHome(
      home,
      setId,
      tools.map((tool) => tool.id),
      makeFavourite,
    )
  ) {
    return;
  }
  if (tools.length === 1) {
    toast(
      t(
        makeFavourite
          ? "toolChest.mgr.toast.favouriteAdded"
          : "toolChest.mgr.toast.favouriteRemoved",
        { name: tools[0].name },
      ),
      "info",
    );
  } else {
    toast(
      t(
        makeFavourite
          ? "toolChest.mgr.toast.favouritesAdded"
          : "toolChest.mgr.toast.favouritesRemoved",
        { count: tools.length },
      ),
      "info",
    );
  }
  ctx.refreshSelectionViews();
}

export function assignToolsGroupAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  toolIds: readonly string[],
  groupId: string | null,
): boolean {
  if (ctx.isReadOnly(home) || !toolIds.length) return false;
  const set = setsForHome(home).find((entry) => entry.id === setId);
  if (!set) return false;
  if (!assignToolsToGroupForHome(home, setId, toolIds, groupId)) return false;
  const groupName = groupId
    ? ((set.groups ?? []).find((group) => group.id === groupId)?.name ?? "")
    : t("toolChest.mgr.ungrouped");
  if (toolIds.length === 1) {
    const toolName = set.tools.find((tool) => tool.id === toolIds[0])?.name ?? "";
    toast(
      groupId
        ? t("toolChest.mgr.toast.assignedOne", { name: toolName, group: groupName })
        : t("toolChest.mgr.toast.assignedUngroupedOne", { name: toolName }),
      "info",
    );
  } else {
    toast(
      groupId
        ? t("toolChest.mgr.toast.assignedMany", { count: toolIds.length, group: groupName })
        : t("toolChest.mgr.toast.assignedUngroupedMany", { count: toolIds.length }),
      "info",
    );
  }
  ctx.state.expandedSets.add(setId);
  ctx.refresh();
  return true;
}

export async function renameToolAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
): Promise<void> {
  if (ctx.isReadOnly(home)) return;
  await openRenameToolDialog(home, setId, tool, () => ctx.refreshSelectionViews());
}

export async function addTagAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
): Promise<void> {
  if (ctx.isReadOnly(home)) return;
  await openAddTagDialog(home, setId, tool, () => ctx.refreshSelectionViews());
}

export async function changeGroupAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  tools: readonly ToolChestTool[],
): Promise<void> {
  if (ctx.isReadOnly(home)) return;
  await openGroupPickerDialog(home, setId, tools, () => {
    ctx.state.expandedSets.add(setId);
    ctx.refresh();
  });
}

export async function moveToolsBeforeAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  tools: readonly ToolChestTool[],
): Promise<void> {
  if (ctx.isReadOnly(home) || !tools.length) return;
  await openMoveBeforeDialog(home, setId, tools, () => {
    ctx.state.expandedSets.add(setId);
    ctx.refresh();
  });
}

export async function deleteToolsAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  tools: readonly ToolChestTool[],
): Promise<void> {
  if (ctx.isReadOnly(home) || !tools.length) return;
  const removed = await confirmDeleteTools(home, setId, tools, () => {
    ctx.state.selectedToolIds.clear();
    ctx.state.anchorToolId = null;
    ctx.state.leadToolId = null;
    ctx.refresh();
  });
  if (removed) {
    ctx.state.selectedToolIds.clear();
    ctx.state.anchorToolId = null;
    ctx.state.leadToolId = null;
  }
}

export async function transferToolsAction(
  ctx: ManagerContext,
  mode: "move" | "copy",
  tools: readonly ToolChestTool[],
): Promise<void> {
  const current = ctx.currentSet();
  if (!current || !tools.length) return;
  if (mode === "move" && ctx.isReadOnly(current.home)) return;
  await openTransferDialog({
    sourceHome: current.home,
    sourceSetId: current.set.id,
    tools,
    mode,
    onDone: () => {
      ctx.state.selectedToolIds.clear();
      ctx.state.anchorToolId = null;
      ctx.state.leadToolId = null;
      ctx.refresh();
    },
  });
}

export async function exportPreviewAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  tools: readonly ToolChestTool[],
): Promise<void> {
  void ctx;
  const set = setsForHome(home).find((entry) => entry.id === setId);
  if (!set) return;
  await openExportPreviewDialog(set, home, tools);
}

export async function importSetAction(
  ctx: ManagerContext,
  picked?: PickedToolsFile,
): Promise<void> {
  const changed = await importSetFlow({
    picked,
    preferredHome: ctx.state.importHome,
  });
  if (changed) ctx.refresh();
}
