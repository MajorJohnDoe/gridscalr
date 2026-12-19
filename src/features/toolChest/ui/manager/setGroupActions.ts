import { t } from "../../../../i18n";
import type { ToolSet } from "../../../../model/types";
import { store } from "../../../../state/store";
import { toast } from "../../../../ui/toast";
import { exportSetFlow } from "../../flows";
import { reorderGroupForHome } from "../../groupActions";
import { orderedGroups } from "../../model/groups";
import type { ToolChestSource } from "../../model/sourceFilter";
import {
  createSetForHome,
  deleteSetForHome,
  duplicateSetForHome,
  reorderSetForHome,
  setSetFavouriteForHome,
  setsForHome,
  updateSetForHome,
} from "../../state";
import { confirmDeleteSet, openSetEditorDialog } from "../setEditor";
import { copySetWithConflictChoice } from "../setTransfer";
import { updateCopyFlow } from "../menus";
import { confirmDeleteGroup, openNewGroupDialog, openRenameGroupDialog } from "./dialogs";
import { homeLabel } from "./dom";
import type { ManagerContext } from "./context";

/**
 * Set and subgroup user actions: create/edit/duplicate/copy/export/delete
 * sets, reorder them, set favourites, and create/rename/reorder/delete
 * subgroups. All writes go through the controllers (one undo step for a
 * project bulk action; local writes stay immediate).
 */

export function currentSetRef(ctx: ManagerContext): {
  home: ToolChestSource;
  set: ToolSet;
} | null {
  return ctx.currentSet();
}

function canvasHome(home: ToolChestSource): string {
  return homeLabel(home);
}

export async function createSetAction(
  ctx: ManagerContext,
  preferredHome?: ToolChestSource,
): Promise<void> {
  const projectAvailable = Boolean(store.project) && !store.readOnly;
  const home: ToolChestSource =
    preferredHome === "project" && !projectAvailable
      ? "local"
      : (preferredHome ?? (projectAvailable ? "project" : "local"));
  const edited = await openSetEditorDialog({
    home,
    canChooseHome: preferredHome === undefined,
    projectAvailable,
  });
  if (!edited) return;
  if (ctx.isReadOnly(edited.home)) {
    toast(t("viewOnly.disabled"), "warning");
    return;
  }
  const set = createSetForHome(edited.home, edited);
  if (!set) return;
  toast(t("toolChest.setCreated"), "success");
  ctx.state.expandedSets.add(set.id);
  ctx.selectSet(edited.home, set.id);
}

export async function editSetAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
): Promise<void> {
  if (ctx.isReadOnly(home)) return;
  const edited = await openSetEditorDialog({ set, home, canChooseHome: false });
  if (!edited) return;
  if (updateSetForHome(home, set.id, edited)) {
    ctx.refresh();
  }
}

export function duplicateSetAction(ctx: ManagerContext, home: ToolChestSource, set: ToolSet): void {
  if (ctx.isReadOnly(home)) return;
  const copy = duplicateSetForHome(home, set.id);
  if (!copy) return;
  ctx.state.expandedSets.add(copy.id);
  ctx.selectSet(home, copy.id);
}

export async function deleteSetAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
): Promise<void> {
  if (ctx.isReadOnly(home)) return;
  if (!(await confirmDeleteSet(set, canvasHome(home)))) return;
  deleteSetForHome(home, set.id);
  ctx.state.selectedSetId = null;
  ctx.state.groupFilter = "all";
  ctx.state.expandedSets.delete(set.id);
  ctx.state.selectedToolIds.clear();
  ctx.state.anchorToolId = null;
  ctx.state.leadToolId = null;
  ctx.refresh();
}

export async function copySetAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
): Promise<void> {
  const target = home === "project" ? "local" : "project";
  if (target === "project" && ctx.isReadOnly("project")) return;
  const copy = await copySetWithConflictChoice(home, set.id, target);
  if (copy) {
    ctx.state.expandedSets.add(copy.id);
    ctx.selectSet(target, copy.id);
  } else {
    ctx.refresh();
  }
}

export async function exportSetAction(home: ToolChestSource, setId: string): Promise<void> {
  await exportSetFlow(home, setId);
}

export async function updateCopyAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
): Promise<void> {
  if (!set.copiedFrom || ctx.isReadOnly(home)) return;
  const original = setsForHome(set.copiedFrom.store).find(
    (entry) => entry.id === set.copiedFrom!.setId,
  );
  if (!original) return;
  await updateCopyFlow(home, set, original, false, () => ctx.refresh());
}

export function toggleSetFavouriteAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
): void {
  if (ctx.isReadOnly(home)) return;
  setSetFavouriteForHome(home, set.id, !set.favorite);
  ctx.refresh();
}

export function reorderSetAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  step: number,
): void {
  if (ctx.isReadOnly(home)) return;
  reorderSetForHome(home, setId, step);
  ctx.refresh();
}

export async function createGroupAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
): Promise<void> {
  if (ctx.isReadOnly(home)) return;
  const created = await openNewGroupDialog(home, setId, () => {
    ctx.state.expandedSets.add(setId);
    ctx.refresh();
  });
  if (created) ctx.state.expandedSets.add(setId);
}

export async function renameGroupAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  groupId: string,
): Promise<void> {
  if (ctx.isReadOnly(home)) return;
  await openRenameGroupDialog(home, setId, groupId, () => ctx.refresh());
}

export async function deleteGroupAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  groupId: string,
): Promise<void> {
  if (ctx.isReadOnly(home)) return;
  const done = await confirmDeleteGroup(home, setId, groupId, () => {
    if (ctx.state.groupFilter === groupId) ctx.state.groupFilter = "all";
    ctx.state.selectedToolIds.clear();
    ctx.state.anchorToolId = null;
    ctx.state.leadToolId = null;
    ctx.refresh();
  });
  if (done && ctx.state.groupFilter === groupId) ctx.state.groupFilter = "all";
}

export function reorderGroupAction(
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  groupId: string,
  step: number,
): void {
  if (ctx.isReadOnly(home)) return;
  const set = setsForHome(home).find((entry) => entry.id === setId);
  const group = set?.groups?.find((entry) => entry.id === groupId);
  if (!set || !group) return;
  const ordered = orderedGroups(set.groups);
  const index = ordered.findIndex((entry) => entry.id === groupId);
  if (index < 0) return;
  if (index + step < 0 || index + step >= ordered.length) return;
  if (!reorderGroupForHome(home, setId, groupId, step)) return;
  toast(
    t(step < 0 ? "toolChest.mgr.toast.groupMovedUp" : "toolChest.mgr.toast.groupMovedDown", {
      name: group.name,
    }),
    "info",
  );
  ctx.refresh();
}
