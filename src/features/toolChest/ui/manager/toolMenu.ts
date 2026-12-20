import { t, type MessageKey } from "../../../../i18n";
import type { ToolChestTool } from "../../../../model/types";
import { showPopover, type PopoverItem } from "../../../../ui/popover";
import { store } from "../../../../state/store";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import {
  addTagAction,
  changeGroupAction,
  deleteToolsAction,
  exportPreviewAction,
  moveToolsBeforeAction,
  renameToolAction,
  toggleFavouriteAction,
  transferToolsAction,
} from "./actions";
import type { ManagerContext } from "./context";
import { otherHome } from "./dom";

/** Tool context menu: move/copy, subgroup, rename, favourite, tag, preview and delete. */

export function showToolMenu(
  anchor: HTMLElement,
  ctx: ManagerContext,
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
): void {
  const readOnly = ctx.isReadOnly(home);
  const currentSet = setsForHome(home).find((entry) => entry.id === setId);
  const selected = ctx.state.selectedToolIds;
  const movedTools =
    currentSet && selected.has(tool.id) && selected.size > 1
      ? currentSet.tools.filter((entry) => selected.has(entry.id))
      : [tool];
  const canMoveBefore = Boolean(
    currentSet &&
    currentSet.tools.some((entry) => !movedTools.some((move) => move.id === entry.id)),
  );
  const other = otherHome(home);
  const copyTargets =
    other === "project"
      ? store.project && !store.readOnly
        ? setsForHome("project").length
        : 0
      : setsForHome("local").length;
  const canCopySomewhere = copyTargets > 0;
  const favKey: MessageKey = tool.favorite
    ? "toolChest.mgr.toolMenu.favouriteRemove"
    : "toolChest.mgr.toolMenu.favouriteAdd";
  const items: PopoverItem[] = [
    { label: tool.name, disabled: true },
    {
      label: t("toolChest.mgr.toolMenu.move"),
      icon: "move",
      title: t("toolChest.mgr.toolMenu.moveHint"),
      disabled: readOnly,
      action: () => {
        void transferToolsAction(ctx, "move", [tool]);
      },
    },
    {
      label: t("toolChest.mgr.toolMenu.moveBefore"),
      icon: "list",
      title: t("toolChest.mgr.toolMenu.moveBeforeHint"),
      disabled: readOnly || !canMoveBefore,
      action: () => {
        void moveToolsBeforeAction(ctx, home, setId, movedTools);
      },
    },
    {
      label: t("toolChest.mgr.toolMenu.copy"),
      icon: "copy",
      title: t("toolChest.mgr.toolMenu.copyHint"),
      disabled: !canCopySomewhere,
      action: () => {
        void transferToolsAction(ctx, "copy", [tool]);
      },
    },
    {
      label: t("toolChest.mgr.toolMenu.group"),
      icon: "layers",
      disabled: readOnly,
      action: () => {
        void changeGroupAction(ctx, home, setId, [tool]);
      },
    },
    {
      label: t("toolChest.mgr.toolMenu.rename"),
      icon: "pen",
      disabled: readOnly,
      action: () => {
        void renameToolAction(ctx, home, setId, tool);
      },
    },
    {
      label: t(favKey),
      icon: tool.favorite ? "starFilled" : "star",
      disabled: readOnly,
      action: () => toggleFavouriteAction(ctx, home, setId, [tool]),
    },
    {
      label: t("toolChest.mgr.toolMenu.addTag"),
      icon: "tag",
      disabled: readOnly,
      action: () => {
        void addTagAction(ctx, home, setId, tool);
      },
    },
    {
      label: t("toolChest.mgr.toolMenu.exportPreview"),
      icon: "download",
      action: () => {
        void exportPreviewAction(ctx, home, setId, [tool]);
      },
    },
    { separator: true },
    {
      label: t("toolChest.mgr.toolMenu.delete"),
      icon: "trash",
      danger: true,
      disabled: readOnly,
      action: () => {
        void deleteToolsAction(ctx, home, setId, [tool]);
      },
    },
  ];
  showPopover(anchor, items);
}
