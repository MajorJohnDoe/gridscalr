import { t } from "../../../../i18n";
import { TOOL_SET_MAX_GROUPS } from "../../../../model/toolChest";
import type { ToolSet } from "../../../../model/types";
import { confirmDialog } from "../../../../ui/dialogs";
import { el } from "../../../../ui/dom";
import { toast } from "../../../../ui/toast";
import { openDlg, v5Notice } from "../../../dialogHost";
import { createGroupForHome, deleteGroupForHome, renameGroupForHome } from "../../groupActions";
import { groupNameTaken } from "../../model/groups";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import { homeLabel } from "./dom";

/**
 * Subgroup create / rename / delete prompts. Every write is one controller
 * call; deleting a subgroup keeps its tools in the set under Without subgroup.
 */

function freshSet(home: ToolChestSource, setId: string): ToolSet | null {
  return setsForHome(home).find((set) => set.id === setId) ?? null;
}

export async function openNewGroupDialog(
  home: ToolChestSource,
  setId: string,
  onDone: () => void,
): Promise<boolean> {
  const set = freshSet(home, setId);
  if (!set) return false;
  const body = el("div", "d-stack");
  const field = el("label", "d-field");
  field.append(el("span", "d-label", t("toolChest.mgr.dialog.groupNameLabel")));
  const input = el("input", "d-input") as HTMLInputElement;
  input.type = "text";
  input.maxLength = 80;
  input.placeholder = t("toolChest.mgr.dialog.groupNamePlaceholder");
  input.dataset.dialogAutofocus = "";
  input.setAttribute("aria-label", t("toolChest.mgr.dialog.groupNameLabel"));
  field.append(input);
  body.append(field);
  const existing = set.groups ?? [];
  if (existing.length) {
    body.append(
      v5Notice(
        "info",
        t("toolChest.mgr.dialog.existingGroups", {
          names: existing.map((group) => group.name).join(", "),
        }),
      ),
    );
  }
  const result = await openDlg({
    title: t("toolChest.mgr.dialog.newGroupTitle"),
    subtitle: t("toolChest.mgr.dialog.newGroupSubtitle", {
      name: set.name,
      home: homeLabel(home),
    }),
    icon: "layers",
    archetype: "form",
    className: "toolchest-new-group-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.mgr.dialog.createGroup"), value: "create", primary: true },
    ],
    onValidate: (value) => {
      if (value !== "create") return null;
      const name = input.value.replace(/\s+/g, " ").trim();
      if (!name) return t("toolChest.mgr.dialog.groupRequired");
      const current = freshSet(home, setId);
      if (!current) return t("toolChest.mgr.dialog.groupRequired");
      if (groupNameTaken(name, current.groups ?? [])) {
        return t("toolChest.mgr.dialog.groupDuplicate");
      }
      if ((current.groups ?? []).length >= TOOL_SET_MAX_GROUPS) {
        return t("toolChest.mgr.dialog.groupLimit", { limit: TOOL_SET_MAX_GROUPS });
      }
      return null;
    },
  });
  if (result !== "create") return false;
  const created = createGroupForHome(home, setId, input.value);
  if (created) {
    toast(t("toolChest.mgr.toast.groupCreated", { name: created.name }), "success");
    onDone();
  }
  return Boolean(created);
}

export async function openRenameGroupDialog(
  home: ToolChestSource,
  setId: string,
  groupId: string,
  onDone: () => void,
): Promise<boolean> {
  const set = freshSet(home, setId);
  const group = set?.groups?.find((entry) => entry.id === groupId);
  if (!set || !group) return false;
  const body = el("div", "d-stack");
  const field = el("label", "d-field");
  field.append(el("span", "d-label", t("toolChest.mgr.dialog.nameLabel")));
  const input = el("input", "d-input") as HTMLInputElement;
  input.type = "text";
  input.maxLength = 80;
  input.value = group.name;
  input.dataset.dialogAutofocus = "";
  input.setAttribute("aria-label", t("toolChest.mgr.dialog.nameLabel"));
  field.append(input);
  body.append(field);
  const result = await openDlg({
    title: t("toolChest.mgr.dialog.renameGroupTitle"),
    subtitle: t("toolChest.mgr.dialog.groupSubtitle", {
      name: set.name,
      home: homeLabel(home),
    }),
    icon: "pen",
    archetype: "form",
    className: "toolchest-rename-group-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.mgr.dialog.saveName"), value: "save", primary: true },
    ],
    onValidate: (value) => {
      if (value !== "save") return null;
      const name = input.value.replace(/\s+/g, " ").trim();
      if (!name) return t("toolChest.mgr.dialog.groupRequired");
      const current = freshSet(home, setId);
      if (current && groupNameTaken(name, current.groups ?? [], groupId)) {
        return t("toolChest.mgr.dialog.groupDuplicate");
      }
      return null;
    },
  });
  if (result !== "save") return false;
  const saved = renameGroupForHome(home, setId, groupId, input.value);
  if (saved) {
    toast(t("toolChest.mgr.toast.groupRenamed", { name: input.value.trim() }), "success");
    onDone();
  }
  return saved;
}

export async function confirmDeleteGroup(
  home: ToolChestSource,
  setId: string,
  groupId: string,
  onDone: () => void,
): Promise<boolean> {
  const set = freshSet(home, setId);
  const group = set?.groups?.find((entry) => entry.id === groupId);
  if (!set || !group) return false;
  const count = set.tools.filter((tool) => tool.groupId === groupId).length;
  const message = `${t("toolChest.mgr.dialog.deleteGroupMessage", {
    group: group.name,
    set: set.name,
  })} ${t("toolChest.mgr.dialog.deleteGroupConsequence", { count })}`;
  const confirmed = await confirmDialog(
    t("toolChest.mgr.dialog.deleteGroupTitle"),
    message,
    t("toolChest.mgr.dialog.deleteGroupConfirm"),
    {
      danger: true,
      subtitle: t("dialogs.confirmSubtitle", { name: group.name, context: homeLabel(home) }),
    },
  );
  if (!confirmed) return false;
  const removed = deleteGroupForHome(home, setId, groupId);
  if (removed) {
    toast(t("toolChest.mgr.toast.groupDeleted", { name: group.name }), "success");
    onDone();
  }
  return removed;
}
