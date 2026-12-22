import { t } from "../../../../i18n";
import { TOOL_SET_MAX_GROUPS } from "../../../../model/toolChest";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { openDlg } from "../../../dialogHost";
import { el } from "../../../../ui/dom";
import { toast } from "../../../../ui/toast";
import { assignToolsToGroupForHome, assignToolsToNewGroupForHome } from "../../groupActions";
import { groupNameTaken } from "../../model/groups";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import { homeLabel } from "./dom";

/**
 * Subgroup picker: choose an existing subgroup or type a new name, which is
 * created and filled in one project undo step. Selecting Without subgroup
 * keeps the tools in the set.
 */

function freshSet(home: ToolChestSource, setId: string): ToolSet | null {
  return setsForHome(home).find((set) => set.id === setId) ?? null;
}

export async function openGroupPickerDialog(
  home: ToolChestSource,
  setId: string,
  tools: readonly ToolChestTool[],
  onDone: () => void,
): Promise<boolean> {
  const set = freshSet(home, setId);
  if (!set || !tools.length) return false;
  const single = tools.length === 1;
  const groups = set.groups ?? [];
  const currentValues = new Set(tools.map((tool) => tool.groupId ?? ""));
  const preselected = currentValues.size === 1 ? [...currentValues][0] : null;
  const body = el("div", "d-stack mgr-group-picker-body");
  body.append(
    el(
      "p",
      "d-lead",
      single
        ? t("toolChest.mgr.dialog.changeGroupBody", { name: tools[0].name })
        : t("toolChest.mgr.dialog.changeGroupBodyMany", { count: tools.length }),
    ),
  );
  const radioName = `mgr-group-pick-${Date.now()}`;
  const list = el("div", "d-stack mgr-group-radio-list");
  const addRadio = (value: string, label: string, hint: string, checked: boolean) => {
    const row = el("label", "d-radio-row mgr-group-radio");
    const radio = el("input") as HTMLInputElement;
    radio.type = "radio";
    radio.name = radioName;
    radio.value = value;
    radio.checked = checked;
    row.append(radio, el("span", "d-grow", label), el("span", "d-hint mgr-muted", hint));
    list.append(row);
  };
  addRadio(
    "",
    t("toolChest.mgr.ungroupedShort"),
    t("toolChest.mgr.dialog.groupStays"),
    preselected === "",
  );
  for (const group of groups) {
    addRadio(
      group.id,
      group.name,
      t("toolChest.toolCount", {
        count: set.tools.filter((tool) => tool.groupId === group.id).length,
      }),
      preselected === group.id,
    );
  }
  body.append(list);
  const newField = el("label", "d-field");
  newField.append(el("span", "d-label", t("toolChest.mgr.dialog.orNewGroup")));
  const newInput = el("input", "d-input") as HTMLInputElement;
  newInput.type = "text";
  newInput.maxLength = 80;
  newInput.placeholder = t("toolChest.mgr.dialog.newGroupPlaceholder");
  newInput.setAttribute("aria-label", t("toolChest.mgr.dialog.orNewGroup"));
  newField.append(newInput, el("span", "d-hint", t("toolChest.mgr.dialog.newGroupHelp")));
  body.append(newField);

  const result = await openDlg({
    title: single
      ? t("toolChest.mgr.dialog.changeGroupTitle")
      : t("toolChest.mgr.dialog.changeGroupTitleMany", { count: tools.length }),
    subtitle: t("toolChest.mgr.dialog.groupSubtitle", {
      name: set.name,
      home: homeLabel(home),
    }),
    icon: "layers",
    archetype: "form",
    className: "mgr-group-picker-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.mgr.dialog.saveGroup"), value: "save", primary: true },
    ],
    onValidate: (value) => {
      if (value !== "save") return null;
      const newName = newInput.value.replace(/\s+/g, " ").trim();
      const checked = body.querySelector<HTMLInputElement>(`input[name="${radioName}"]:checked`);
      if (!newName && !checked) return t("toolChest.mgr.dialog.pickGroupRequired");
      if (newName) {
        const current = freshSet(home, setId);
        if (current && groupNameTaken(newName, current.groups ?? [])) {
          return t("toolChest.mgr.dialog.groupDuplicate");
        }
        if (current && (current.groups ?? []).length >= TOOL_SET_MAX_GROUPS) {
          return t("toolChest.mgr.dialog.groupLimit", { limit: TOOL_SET_MAX_GROUPS });
        }
      }
      return null;
    },
  });
  if (result !== "save") return false;
  const newName = newInput.value.replace(/\s+/g, " ").trim();
  const checked = body.querySelector<HTMLInputElement>(`input[name="${radioName}"]:checked`);
  let targetGroupId: string | null = null;
  let groupName: string;
  if (newName) {
    const created = assignToolsToNewGroupForHome(
      home,
      setId,
      newName,
      tools.map((tool) => tool.id),
    );
    if (!created) return false;
    targetGroupId = created.id;
    groupName = created.name;
  } else {
    targetGroupId = checked?.value || null;
    groupName = targetGroupId
      ? (freshSet(home, setId)?.groups?.find((group) => group.id === targetGroupId)?.name ?? "")
      : t("toolChest.mgr.ungrouped");
    assignToolsToGroupForHome(
      home,
      setId,
      tools.map((tool) => tool.id),
      targetGroupId,
    );
  }
  if (targetGroupId) {
    toast(
      single
        ? t("toolChest.mgr.toast.assignedOne", { name: tools[0].name, group: groupName })
        : t("toolChest.mgr.toast.assignedMany", {
            count: tools.length,
            group: groupName,
          }),
      "success",
    );
  } else {
    toast(
      single
        ? t("toolChest.mgr.toast.assignedUngroupedOne", { name: tools[0].name })
        : t("toolChest.mgr.toast.assignedUngroupedMany", { count: tools.length }),
      "success",
    );
  }
  onDone();
  return true;
}
