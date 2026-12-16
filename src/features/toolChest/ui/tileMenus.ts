import { t } from "../../../i18n";
import type { ToolSet } from "../../../model/types";
import type { ToolChestSource, ToolSearchHit } from "../model/sourceFilter";
import { store } from "../../../state/store";
import { showPopover, type PopoverItem } from "../../../ui/popover";
import { confirmDialog, textDialog } from "../../../ui/dialogs";
import { toast } from "../../../ui/toast";
import { addTemplateRefToSet, applyTemplateRef } from "../templates";
import { armTool } from "../placing";
import { setsForHome } from "../state";
import {
  copyToolToSetForHome,
  deleteToolForHome,
  setToolFavouriteForHome,
  updateToolForHome,
} from "../tools";
import { openUpdateToolDialog } from "./saveDialog";

/**
 * Tool-tile and system-template-tile menus plus tile activation (documented
 * in `menus.ts`): arming a tool, template application, rename, favourite,
 * update-from-selection, add-to-set and owner-scoped delete. All writes go
 * through the controller modules; this file only builds menus.
 */

function homeLabel(home: ToolChestSource | "starter"): string {
  return t(
    home === "project"
      ? "toolChest.sources.project"
      : home === "starter"
        ? "toolChest.sources.starter"
        : "toolChest.sources.local",
  );
}

export async function activateTile(
  hit: ToolSearchHit,
  source: ToolChestSource | "starter",
  refresh: () => void,
): Promise<void> {
  if (hit.tool.type === "templateRef") {
    const ref = hit.tool.templateRef;
    if (ref) {
      const ok = await applyTemplateRef(ref, source === "starter" ? "project" : source);
      if (ok) refresh();
    }
    return;
  }
  const ok = await armTool(source, hit.set.id, hit.tool.id);
  if (ok) refresh();
}

export function showTileMenu(
  anchor: HTMLElement,
  hit: ToolSearchHit,
  source: ToolChestSource | "starter",
  refresh: () => void,
): void {
  const tool = hit.tool;
  const items: PopoverItem[] = [];
  const isStarter = source === "starter";
  const readOnly = isStarter || (source === "project" && store.readOnly);
  if (tool.type === "templateRef") {
    items.push({
      label: t("toolChest.templateApply"),
      icon: "grid",
      action: () => void activateTile(hit, source, refresh),
    });
    if (!isStarter) {
      items.push({
        label: t("toolChest.setDelete"),
        icon: "trash",
        danger: true,
        disabled: readOnly,
        action: () => {
          deleteToolForHome(source as ToolChestSource, hit.set.id, tool.id);
          refresh();
        },
      });
    }
    showPopover(anchor, items);
    return;
  }
  items.push({
    label: t(tool.mode === "copy" ? "toolChest.mode.copy" : "toolChest.mode.properties"),
    icon: "target",
    action: () => void activateTile(hit, source, refresh),
  });
  if (!isStarter) {
    const home = source as ToolChestSource;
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
              updateToolForHome(home, hit.set.id, { ...tool, name: name.trim() });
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
          setToolFavouriteForHome(home, hit.set.id, tool.id, !tool.favorite);
          refresh();
        },
      },
      {
        label: t("toolChest.updateToolFromSelection"),
        icon: "refresh",
        disabled: readOnly || !store.primarySelection,
        action: () => void openUpdateToolDialog(home, hit.set.id, tool).then(() => refresh()),
      },
    );
    const otherSets = setsForHome(home).filter((set) => set.id !== hit.set.id);
    if (otherSets.length) {
      items.push({
        label: t("toolChest.addToSet"),
        icon: "plus",
        disabled: readOnly,
        children: otherSets.map((set) => ({
          label: set.name,
          action: () => {
            copyToolToSetForHome(home, hit.set.id, tool.id, set.id);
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
        }).then((confirmed) => {
          if (confirmed) {
            const deleted = deleteToolForHome(home, hit.set.id, tool.id);
            if (deleted) toast(t("toolChest.toolDeleted"), "success");
            refresh();
          }
        });
      },
    });
  }
  showPopover(anchor, items);
}

export function showSystemTileMenu(
  anchor: HTMLElement,
  owner: "project" | "local" | "factory",
  entryId: string,
  entryName: string,
  refresh: () => void,
): void {
  const applyHome: ToolChestSource = owner === "project" ? "project" : "local";
  const items: PopoverItem[] = [
    {
      label: t("toolChest.templateApply"),
      icon: "grid",
      action: () => void applyTemplateRef({ owner, templateId: entryId }, applyHome),
    },
  ];
  const ownSets: Array<{ home: ToolChestSource; set: ToolSet }> = [];
  for (const home of ["project", "local"] as const) {
    if (home === "project" && (!store.project || store.readOnly)) continue;
    // A template reference only resolves in its own home; factory templates
    // resolve in both homes (ADR 0018 §5).
    if (owner !== "factory" && home !== owner) continue;
    for (const set of setsForHome(home)) ownSets.push({ home, set });
  }
  if (ownSets.length) {
    items.push({
      label: t("toolChest.templateAddRef"),
      icon: "plus",
      children: ownSets.map(({ home, set }) => ({
        label: `${set.name} · ${homeLabel(home)}`,
        action: () => {
          const added = addTemplateRefToSet(
            home,
            set.id,
            { owner, templateId: entryId },
            entryName,
          );
          if (added) refresh();
        },
      })),
    });
  }
  showPopover(anchor, items);
}
