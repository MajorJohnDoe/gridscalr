import { t } from "../../../../i18n";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { openDlg } from "../../../dialogHost";
import { el } from "../../../../ui/dom";
import { toast } from "../../../../ui/toast";
import { reorderToolsForHome } from "../../managerActions";
import { orderedGroups } from "../../model/groups";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import { homeLabel, modeLabel, toolTypeLabel } from "./dom";

/**
 * "Move before…" dialog: keyboard and menu alternative for dropping tools
 * onto another card. The chosen target fixes both the insertion point and the
 * target subgroup; reorderToolsForHome writes order and membership in one
 * project undo step (local writes stay immediate).
 */

function freshSet(home: ToolChestSource, setId: string): ToolSet | null {
  return setsForHome(home).find((set) => set.id === setId) ?? null;
}

function targetGroupIdFor(set: ToolSet, tool: ToolChestTool): string | null {
  return tool.groupId && (set.groups ?? []).some((group) => group.id === tool.groupId)
    ? tool.groupId
    : null;
}

function groupLabel(set: ToolSet, groupId: string | null): string {
  if (!groupId) return t("toolChest.mgr.ungrouped");
  return (
    (set.groups ?? []).find((group) => group.id === groupId)?.name ?? t("toolChest.mgr.ungrouped")
  );
}

interface TargetBucket {
  label: string;
  tools: ToolChestTool[];
}

function targetBuckets(set: ToolSet, excluded: ReadonlySet<string>): TargetBucket[] {
  const groups = orderedGroups(set.groups);
  const groupIds = new Set(groups.map((group) => group.id));
  const targets = set.tools.filter((tool) => !excluded.has(tool.id));
  if (!groups.length) {
    return targets.length ? [{ label: "", tools: targets }] : [];
  }
  const buckets: TargetBucket[] = [];
  for (const group of groups) {
    const tools = targets.filter((tool) => tool.groupId === group.id);
    if (tools.length) buckets.push({ label: group.name, tools });
  }
  const ungrouped = targets.filter((tool) => !tool.groupId || !groupIds.has(tool.groupId));
  if (ungrouped.length) {
    buckets.push({ label: t("toolChest.mgr.ungrouped"), tools: ungrouped });
  }
  return buckets;
}

export async function openMoveBeforeDialog(
  home: ToolChestSource,
  setId: string,
  tools: readonly ToolChestTool[],
  onDone: () => void,
): Promise<boolean> {
  const set = freshSet(home, setId);
  if (!set || !tools.length) return false;
  const single = tools.length === 1;
  const excluded = new Set(tools.map((tool) => tool.id));
  const buckets = targetBuckets(set, excluded);
  if (!buckets.length) return false;

  const radioName = `mgr-reorder-target-${Date.now()}`;
  const body = el("div", "d-stack mgr-transfer-body");
  body.append(
    el(
      "p",
      "d-lead",
      single
        ? t("toolChest.mgr.dialog.moveBeforeIntro", { name: tools[0].name })
        : t("toolChest.mgr.dialog.moveBeforeIntroMany", { count: tools.length }),
    ),
  );
  const list = el("div", "d-stack mgr-target-list");
  for (const bucket of buckets) {
    if (bucket.label) {
      list.append(el("div", "d-label mgr-target-group-label", bucket.label));
    }
    for (const target of bucket.tools) {
      const label = el("label", "d-choice mgr-target-option");
      const radio = el("input", "d-sr") as HTMLInputElement;
      radio.type = "radio";
      radio.name = radioName;
      radio.value = target.id;
      label.append(radio);
      const text = el("span", "d-grow mgr-target-text");
      text.append(
        el("strong", "", target.name),
        el("span", "", `${toolTypeLabel(target)} · ${modeLabel(target.mode)}`),
      );
      label.append(text);
      label.title = target.name;
      list.append(label);
    }
  }
  body.append(list);
  const note = el("p", "d-notice mgr-transfer-note", t("toolChest.mgr.dialog.moveBeforeChoose"));
  body.append(note);

  let selectedTargetId: string | null = null;
  const updateNote = (): void => {
    const target = selectedTargetId ? set.tools.find((tool) => tool.id === selectedTargetId) : null;
    if (!target) {
      note.textContent = t("toolChest.mgr.dialog.moveBeforeChoose");
      return;
    }
    const group = groupLabel(set, targetGroupIdFor(set, target));
    note.textContent = single
      ? t("toolChest.mgr.dialog.moveBeforeNote", {
          name: tools[0].name,
          target: target.name,
          group,
        })
      : t("toolChest.mgr.dialog.moveBeforeNoteMany", {
          count: tools.length,
          target: target.name,
          group,
        });
  };

  const result = await openDlg({
    title: single
      ? t("toolChest.mgr.dialog.moveBeforeTitle")
      : t("toolChest.mgr.dialog.moveBeforeTitleMany", { count: tools.length }),
    subtitle: t("toolChest.mgr.dialog.groupSubtitle", {
      name: set.name,
      home: homeLabel(home),
    }),
    icon: "move",
    archetype: "form",
    className: "mgr-reorder-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.mgr.dialog.moveBeforeConfirm"), value: "move-before", primary: true },
    ],
    onMount: (modal) => {
      const submit = modal.querySelector<HTMLButtonElement>(
        '.dlg-foot button[data-action="move-before"]',
      );
      if (submit) submit.disabled = true;
      modal.addEventListener("change", (event) => {
        if (!(event.target instanceof HTMLInputElement) || event.target.name !== radioName) return;
        selectedTargetId = event.target.value;
        for (const option of list.querySelectorAll<HTMLElement>(".mgr-target-option")) {
          option.classList.toggle(
            "is-selected",
            option.querySelector<HTMLInputElement>("input")?.checked === true,
          );
        }
        updateNote();
        if (submit) submit.disabled = !selectedTargetId;
      });
    },
    onValidate: (value) => {
      if (value !== "move-before") return null;
      if (!selectedTargetId) return t("toolChest.mgr.dialog.moveBeforeRequired");
      const current = freshSet(home, setId);
      const target = current?.tools.find((tool) => tool.id === selectedTargetId);
      if (!target || excluded.has(target.id)) {
        return t("toolChest.mgr.dialog.moveBeforeRequired");
      }
      return null;
    },
  });
  if (result !== "move-before" || !selectedTargetId) return false;
  const current = freshSet(home, setId);
  if (!current) return false;
  const target = current.tools.find((tool) => tool.id === selectedTargetId);
  if (!target || excluded.has(target.id)) return false;
  const changed = reorderToolsForHome(
    home,
    setId,
    tools.map((tool) => tool.id),
    target.id,
    targetGroupIdFor(current, target),
  );
  if (!changed) return false;
  toast(
    single
      ? t("toolChest.mgr.toast.toolMovedBefore", { name: tools[0].name, target: target.name })
      : t("toolChest.mgr.toast.toolsMovedBefore", {
          count: tools.length,
          target: target.name,
        }),
    "success",
  );
  onDone();
  return true;
}
