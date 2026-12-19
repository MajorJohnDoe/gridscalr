import { t } from "../../../../i18n";
import type { ToolSet } from "../../../../model/types";
import { showPopover, type PopoverItem } from "../../../../ui/popover";
import { store } from "../../../../state/store";
import { openAddImageToolsFlow } from "../imageToolDialog";
import { openAddSvgToolsFlow } from "../svgToolDialog";
import { openSaveToolDialog } from "../saveDialog";
import { openFieldSetToolSaveDialog } from "../fieldSetSaveDialog";
import { orderedGroups } from "../../model/groups";
import { orderedSets } from "../../model/set";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import {
  copySetAction,
  createGroupAction,
  deleteGroupAction,
  deleteSetAction,
  duplicateSetAction,
  editSetAction,
  exportSetAction,
  reorderGroupAction,
  reorderSetAction,
  renameGroupAction,
  updateCopyAction,
} from "./actions";
import { homeLabel, otherHome } from "./dom";
import type { ManagerContext } from "./context";

/** Set, subgroup, tool and Add menus for the manager panes. */

function currentGroupForAdd(ctx: ManagerContext): string | undefined {
  const current = ctx.currentSet();
  if (!current) return undefined;
  const filter = ctx.state.groupFilter;
  if (!filter || filter === "all" || filter === "__ungrouped") return undefined;
  return (current.set.groups ?? []).some((group) => group.id === filter) ? filter : undefined;
}

export function showAddMenu(
  anchor: HTMLElement,
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
): void {
  const readOnly = ctx.isReadOnly(home);
  const items: PopoverItem[] = [
    { label: t("toolChest.mgr.add.header", { name: set.name }), disabled: true },
    {
      label: t("toolChest.mgr.add.svg"),
      icon: "pen",
      title: t("toolChest.mgr.add.svgHint"),
      disabled: readOnly,
      action: () => {
        void openAddSvgToolsFlow(home, set.id, currentGroupForAdd(ctx)).then((changed) => {
          if (changed) ctx.refresh();
        });
      },
    },
    {
      label: t("toolChest.mgr.add.image"),
      icon: "image",
      title: t("toolChest.mgr.add.imageHint"),
      disabled: readOnly,
      action: () => {
        void openAddImageToolsFlow(home, set.id, currentGroupForAdd(ctx)).then((changed) => {
          if (changed) ctx.refresh();
        });
      },
    },
    { separator: true },
    {
      label: t("toolChest.mgr.add.selection"),
      icon: "copy",
      title: t("toolChest.mgr.add.selectionHint"),
      disabled: readOnly,
      action: () => {
        void openSaveToolDialog().then((changed) => {
          if (changed) ctx.refresh();
        });
      },
    },
    {
      label: t("toolChest.mgr.add.fieldSet"),
      icon: "grid",
      title: t("toolChest.mgr.add.fieldSetHint"),
      disabled: readOnly || !store.project || !store.project.fieldSets.length,
      action: () => {
        void openFieldSetToolSaveDialog({ home, setId: set.id }).then((changed) => {
          if (changed) ctx.refresh();
        });
      },
    },
    { separator: true },
    {
      label: t("toolChest.mgr.add.newGroup"),
      icon: "layers",
      disabled: readOnly,
      action: () => {
        void createGroupAction(ctx, home, set.id);
      },
    },
  ];
  showPopover(anchor, items);
}

export function showSetMenu(
  anchor: HTMLElement,
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
): void {
  const readOnly = ctx.isReadOnly(home);
  const homeSets = orderedSets(setsForHome(home));
  const index = homeSets.findIndex((entry) => entry.id === set.id);
  const other = otherHome(home);
  const copyDisabled = other === "project" && (!store.project || store.readOnly);
  const hasOriginal = Boolean(
    set.copiedFrom &&
    setsForHome(set.copiedFrom.store).some((entry) => entry.id === set.copiedFrom!.setId),
  );
  const items: PopoverItem[] = [
    { label: t("toolChest.mgr.setMenu.header"), disabled: true },
    {
      label: t("toolChest.mgr.setMenu.edit"),
      icon: "pen",
      disabled: readOnly,
      action: () => {
        void editSetAction(ctx, home, set);
      },
    },
    {
      label: t("toolChest.mgr.add.newGroup"),
      icon: "layers",
      disabled: readOnly,
      action: () => {
        void createGroupAction(ctx, home, set.id);
      },
    },
    {
      label: t("toolChest.mgr.setMenu.duplicate"),
      icon: "copy",
      disabled: readOnly,
      action: () => duplicateSetAction(ctx, home, set),
    },
    {
      label: t("toolChest.mgr.setMenu.copyTo", { home: homeLabel(other) }),
      icon: "external",
      title: t("toolChest.mgr.setMenu.copyHint"),
      disabled: copyDisabled,
      action: () => {
        void copySetAction(ctx, home, set);
      },
    },
    {
      label: t("toolChest.mgr.setMenu.export"),
      icon: "download",
      action: () => {
        void exportSetAction(home, set.id);
      },
    },
  ];
  if (hasOriginal) {
    items.push({
      label: t("toolChest.mgr.setMenu.updateCopy"),
      icon: "refresh",
      disabled: readOnly,
      action: () => {
        void updateCopyAction(ctx, home, set);
      },
    });
  }
  items.push(
    {
      label: t("toolChest.mgr.setMenu.moveUp"),
      icon: "up",
      disabled: readOnly || index <= 0,
      action: () => reorderSetAction(ctx, home, set.id, -1),
    },
    {
      label: t("toolChest.mgr.setMenu.moveDown"),
      icon: "down",
      disabled: readOnly || index < 0 || index >= homeSets.length - 1,
      action: () => reorderSetAction(ctx, home, set.id, 1),
    },
    { separator: true },
    {
      label: t("toolChest.mgr.setMenu.delete"),
      icon: "trash",
      danger: true,
      disabled: readOnly,
      action: () => {
        void deleteSetAction(ctx, home, set);
      },
    },
  );
  showPopover(anchor, items);
}

export function showGroupMenu(
  anchor: HTMLElement,
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  groupId: string,
): void {
  const set = setsForHome(home).find((entry) => entry.id === setId);
  if (!set) return;
  const ordered = orderedGroups(set.groups);
  const index = ordered.findIndex((group) => group.id === groupId);
  const group = ordered[index];
  if (!group) return;
  const readOnly = ctx.isReadOnly(home);
  showPopover(anchor, [
    { label: group.name, disabled: true },
    {
      label: t("toolChest.mgr.groupMenu.rename"),
      icon: "pen",
      disabled: readOnly,
      action: () => {
        void renameGroupAction(ctx, home, setId, groupId);
      },
    },
    {
      label: t("toolChest.mgr.groupMenu.moveUp"),
      icon: "up",
      disabled: readOnly || index <= 0,
      action: () => reorderGroupAction(ctx, home, setId, groupId, -1),
    },
    {
      label: t("toolChest.mgr.groupMenu.moveDown"),
      icon: "down",
      disabled: readOnly || index < 0 || index >= ordered.length - 1,
      action: () => reorderGroupAction(ctx, home, setId, groupId, 1),
    },
    { separator: true },
    {
      label: t("toolChest.mgr.groupMenu.delete"),
      icon: "trash",
      danger: true,
      disabled: readOnly,
      action: () => {
        void deleteGroupAction(ctx, home, setId, groupId);
      },
    },
  ]);
}

export { showToolMenu } from "./toolMenu";
