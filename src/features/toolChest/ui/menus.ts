import { t } from "../../../i18n";
import { makeId } from "../../../model/ids";
import type { ToolSet } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { showPopover, type PopoverItem } from "../../../ui/popover";
import { toast } from "../../../ui/toast";
import { openDlg, v5Notice } from "../../dialogHost";
import { diffCopy, diffIsEmpty } from "../model/copyPlan";
import { copyGroupsWithNewIds } from "../model/groups";
import type { ToolChestSource } from "../model/sourceFilter";
import { exportSetFlow, importSetFlow } from "../flows";
import {
  deleteSetForHome,
  duplicateSetForHome,
  nowIso,
  reportToolChestWriteFailure,
  setsForHome,
  updateSetForHome,
  withHomeSets,
  type ToolChestSetSelection,
} from "../state";
import { copySetWithConflictChoice } from "./setTransfer";
import { confirmDeleteSet, openSetEditorDialog } from "./setEditor";
import { openAddImageToolsFlow } from "./imageToolDialog";
import { openAddSvgToolsFlow } from "./svgToolDialog";
import { openFieldSetToolSaveDialog } from "./fieldSetSaveDialog";

/**
 * Set and tile context menus for the Tool Chest panel, plus the explicit
 * "update copy from original" preview flow. Menus receive a refresh
 * callback instead of the panel host so this module never imports the
 * panel (no cycle); every action goes through the controller modules.
 */

function homeLabel(home: ToolChestSource): string {
  return t(home === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

function isProjectReadOnly(home: ToolChestSource): boolean {
  return home === "project" && store.readOnly;
}

/* ---------------- Menus ---------------- */

export function showSetMenu(
  anchor: HTMLElement,
  selection: ToolChestSetSelection,
  refresh: () => void,
): void {
  const items: PopoverItem[] = [];
  if (selection.kind !== "set") {
    showPopover(anchor, [{ label: t("toolChest.noSets"), icon: "info", disabled: true }]);
    return;
  }
  const home = selection.source;
  const setId = selection.setId;
  const set = setsForHome(home).find((entry) => entry.id === setId);
  if (!set) return;
  const readOnly = isProjectReadOnly(home);
  const otherHome: ToolChestSource = home === "project" ? "local" : "project";
  const original =
    set.copiedFrom && set.copiedFrom.store === otherHome
      ? setsForHome(otherHome).find((entry) => entry.id === set.copiedFrom!.setId)
      : undefined;

  items.push(
    {
      label: t("toolChest.setEdit"),
      icon: "pen",
      disabled: readOnly,
      action: () => {
        void openSetEditorDialog({ set, home, canChooseHome: false }).then((edited) => {
          if (edited) {
            updateSetForHome(home, setId, edited);
            refresh();
          }
        });
      },
    },
    {
      label: t("toolChest.setDuplicate"),
      icon: "copy",
      disabled: readOnly,
      action: () => {
        duplicateSetForHome(home, setId);
        refresh();
      },
    },
    {
      label: t("toolChest.image.addAction"),
      icon: "image",
      disabled: readOnly,
      action: () => {
        void openAddImageToolsFlow(home, setId).then((changed) => {
          if (changed) refresh();
        });
      },
    },
    {
      label: t("toolChest.svg.addAction"),
      icon: "pen",
      disabled: readOnly,
      action: () => {
        void openAddSvgToolsFlow(home, setId).then((changed) => {
          if (changed) refresh();
        });
      },
    },
    {
      label: t("toolChest.fieldSet.addAction"),
      icon: "grid",
      disabled:
        !store.project || !store.project.fieldSets.length || (home === "project" && store.readOnly),
      action: () => {
        void openFieldSetToolSaveDialog({ home, setId }).then((changed) => {
          if (changed) refresh();
        });
      },
    },
    {
      label: home === "project" ? t("toolChest.copyToLocal") : t("toolChest.copyToProject"),
      icon: "copy",
      disabled: otherHome === "project" && (!store.project || store.readOnly),
      action: () =>
        void copySetWithConflictChoice(home, setId, otherHome).then((copy) => {
          if (copy) refresh();
        }),
    },
  );
  if (original) {
    items.push(
      {
        label: t("toolChest.updateCopyFromOriginal"),
        icon: "refresh",
        disabled: readOnly,
        action: () => void updateCopyFlow(home, set, original, false, refresh),
      },
      {
        label: t("toolChest.replaceWith"),
        icon: "refresh",
        disabled: readOnly,
        action: () => void updateCopyFlow(home, set, original, true, refresh),
      },
    );
  }
  items.push(
    { separator: true },
    {
      label: t("toolChest.exportSet"),
      icon: "download",
      action: () => void exportSetFlow(home, setId),
    },
    {
      label: t("toolChest.importSet"),
      icon: "plus",
      action: () => void importSetFlow().then(() => refresh()),
    },
    { separator: true },
    {
      label: t("toolChest.setDelete"),
      icon: "trash",
      danger: true,
      disabled: readOnly,
      action: () => {
        void confirmDeleteSet(set, homeLabel(home)).then((confirmed) => {
          if (confirmed) {
            deleteSetForHome(home, setId);
            refresh();
          }
        });
      },
    },
  );
  showPopover(anchor, items);
}

export async function updateCopyFlow(
  home: ToolChestSource,
  copy: ToolSet,
  original: ToolSet,
  replaceMeta: boolean,
  refresh: () => void,
): Promise<void> {
  const diff = diffCopy(original, copy);
  const body = el("div", "d-stack mgr-update-copy-body");
  const toolName = (id: string, fromOriginal: boolean) => {
    const list = fromOriginal ? original.tools : copy.tools;
    return list.find((tool) => tool.id === id)?.name ?? id;
  };
  if (diffIsEmpty(diff)) {
    body.append(v5Notice("info", t("toolChest.diffNone"), "mgr-diff-none"));
  } else {
    const appendGroup = (
      countKey: Parameters<typeof t>[0],
      ids: string[],
      fromOriginal: boolean,
      iconName: string,
    ) => {
      if (!ids.length) return;
      const group = el("section", "d-card mgr-diff-group");
      const head = el("div", "d-card-head");
      const mark = el("span", "mgr-card-ic") as HTMLElement;
      mark.innerHTML = icon(iconName, 14);
      mark.setAttribute("aria-hidden", "true");
      head.append(mark, el("span", "d-grow", t(countKey, { count: ids.length })));
      const list = el("ul", "d-mini-list");
      for (const id of ids) list.append(el("li", "", toolName(id, fromOriginal)));
      group.append(head, list);
      body.append(group);
    };
    appendGroup("toolChest.diffAdded", diff.addedToolIds, true, "plus");
    appendGroup("toolChest.diffChanged", diff.changedToolIds, true, "refresh");
    appendGroup("toolChest.diffRemoved", diff.removedToolIds, false, "trash");
    if (diff.metaChanged) {
      body.append(v5Notice("info", t("toolChest.diffMetaChanged"), "mgr-diff-meta"));
    }
  }
  const result = await openDlg({
    title: t("toolChest.updatePreviewTitle"),
    icon: "refresh",
    archetype: "form",
    className: "mgr-update-copy-window",
    body,
    actions: diffIsEmpty(diff)
      ? [{ label: t("common.close"), value: "close", primary: true }]
      : [
          { label: t("common.cancel"), value: "__cancel__", ghost: true },
          {
            label: replaceMeta ? t("toolChest.replaceWith") : t("toolChest.updateCopyFromOriginal"),
            value: "apply",
            primary: true,
          },
        ],
  });
  if (result !== "apply") return;
  const copiedTools = original.tools.filter((tool) => tool.type !== "templateRef");
  const skippedRefs = original.tools.length - copiedTools.length;
  const copiedGroups = copyGroupsWithNewIds(original.groups, (prefix) => makeId(prefix));
  const clonedTools = copiedTools.map((tool) => {
    const clone = structuredClone(tool);
    if (clone.groupId && copiedGroups.idMap.has(clone.groupId)) {
      clone.groupId = copiedGroups.idMap.get(clone.groupId)!;
    }
    return clone;
  });
  const updated = withHomeSets(home, (sets) => {
    const target = sets.find((entry) => entry.id === copy.id);
    if (!target) return false;
    target.tools = clonedTools;
    if (copiedGroups.groups.length) target.groups = copiedGroups.groups;
    else delete target.groups;
    if (replaceMeta) {
      target.name = original.name;
      target.icon = original.icon;
      if (original.color) target.color = original.color;
      else delete target.color;
      target.tags = [...original.tags];
      if (original.description) target.description = original.description;
      else delete target.description;
    }
    target.revision += 1;
    target.updatedAt = nowIso();
    return true;
  });
  if (!updated.ok) {
    reportToolChestWriteFailure(updated.reason);
    return;
  }
  if (!updated.value) return;
  toast(
    t("toolChest.copyUpdated", {
      source: homeLabel(home === "project" ? "local" : "project"),
    }),
    "success",
  );
  if (skippedRefs > 0) {
    toast(t("toolChest.templateRefsSkipped", { count: skippedRefs }), "info");
  }
  refresh();
}
