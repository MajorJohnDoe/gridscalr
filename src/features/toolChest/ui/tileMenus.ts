import { t } from "../../../i18n";
import type { ToolChestSource, ToolSearchHit } from "../model/sourceFilter";
import { store } from "../../../state/store";
import { showPopover, type PopoverItem } from "../../../ui/popover";
import { confirmDialog, textDialog } from "../../../ui/dialogs";
import { toast } from "../../../ui/toast";
import { applyTemplateRef } from "../templates";
import { armTool } from "../placing";
import { setsForHome } from "../state";
import {
  copyToolToSetForHome,
  deleteToolForHome,
  setToolFavouriteForHome,
  updateToolForHome,
} from "../tools";
import { openUpdateToolDialog } from "./saveDialog";
import { openFieldSetApplyDialog } from "./fieldSetApplyDialog";

/**
 * Tool-tile menus and tile activation: arming a tool, template application,
 * rename, favourite, update-from-selection, add-to-set and owner-scoped
 * delete. All writes go through the controller modules; this file only
 * builds menus.
 */

export async function activateTile(
  hit: ToolSearchHit,
  source: ToolChestSource,
  refresh: () => void,
): Promise<void> {
  if (hit.tool.type === "templateRef") {
    const ref = hit.tool.templateRef;
    if (ref) {
      const ok = await applyTemplateRef(ref, source);
      if (ok) refresh();
    }
    return;
  }
  if (hit.tool.type === "fieldSet") {
    const applied = await openFieldSetApplyDialog(hit.tool, source);
    if (applied) refresh();
    return;
  }
  const ok = await armTool(source, hit.set.id, hit.tool.id);
  if (ok) refresh();
}

export function showTileMenu(
  anchor: HTMLElement,
  hit: ToolSearchHit,
  source: ToolChestSource,
  refresh: () => void,
): void {
  const tool = hit.tool;
  const items: PopoverItem[] = [];
  const readOnly = source === "project" && store.readOnly;
  if (tool.type === "templateRef") {
    items.push(
      {
        label: t("toolChest.templateApply"),
        icon: "grid",
        action: () => void activateTile(hit, source, refresh),
      },
      {
        label: t("toolChest.setDelete"),
        icon: "trash",
        danger: true,
        disabled: readOnly,
        action: () => {
          deleteToolForHome(source, hit.set.id, tool.id);
          refresh();
        },
      },
    );
    showPopover(anchor, items);
    return;
  }
  items.push({
    label: t(
      tool.type === "fieldSet"
        ? "toolChest.fieldSet.applyAction"
        : tool.mode === "copy"
          ? "toolChest.mode.copy"
          : "toolChest.mode.properties",
    ),
    icon: tool.type === "fieldSet" ? "grid" : "target",
    action: () => void activateTile(hit, source, refresh),
  });
  items.push(
    {
      label: t("toolChest.renameTool"),
      icon: "pen",
      disabled: readOnly,
      action: () => {
        void textDialog(
          t("toolChest.renameTool"),
          tool.name,
          tool.name,
          t("toolChest.toolName"),
        ).then((name) => {
          if (name !== null && name.trim()) {
            updateToolForHome(source, hit.set.id, { ...tool, name: name.trim() });
            refresh();
          }
        });
      },
    },
    {
      label: t("toolChest.favourite"),
      icon: tool.favorite ? "starFilled" : "star",
      checked: tool.favorite,
      disabled: readOnly,
      action: () => {
        setToolFavouriteForHome(source, hit.set.id, tool.id, !tool.favorite);
        refresh();
      },
    },
    ...(tool.type === "fieldSet" || tool.type === "selection"
      ? []
      : [
          {
            label: t("toolChest.updateToolFromSelection"),
            icon: "refresh",
            disabled: readOnly || !store.primarySelection,
            action: () => void openUpdateToolDialog(source, hit.set.id, tool).then(() => refresh()),
          },
        ]),
  );
  const otherSets = setsForHome(source).filter((set) => set.id !== hit.set.id);
  if (otherSets.length) {
    items.push({
      label: t("toolChest.addToSet"),
      icon: "plus",
      disabled: readOnly,
      children: otherSets.map((set) => ({
        label: set.name,
        action: () => {
          copyToolToSetForHome(source, hit.set.id, tool.id, set.id);
          refresh();
        },
      })),
    });
  }
  items.push({ separator: true });
  items.push({
    label: t("toolChest.deleteTool"),
    icon: "trash",
    danger: true,
    disabled: readOnly,
    action: () => {
      void confirmDialog(t("toolChest.setDeleteTitle"), tool.name, t("toolChest.deleteTool"), {
        danger: true,
        subtitle: t("dialogs.confirmSubtitle", {
          name: tool.name,
          context: t(
            source === "project" ? "toolChest.sources.project" : "toolChest.sources.local",
          ),
        }),
      }).then((confirmed) => {
        if (confirmed) {
          const deleted = deleteToolForHome(source, hit.set.id, tool.id);
          if (deleted) toast(t("toolChest.toolDeleted"), "success");
          refresh();
        }
      });
    },
  });
  showPopover(anchor, items);
}
