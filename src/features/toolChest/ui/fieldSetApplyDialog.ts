import { t } from "../../../i18n";
import {
  fieldApplyConflictKey,
  type FieldApplyConflict,
  type FieldApplyConflictChoice,
} from "../../../model/fieldApplyTypes";
import type { ToolChestTool, ToolFieldSetSnapshot } from "../../../model/types";
import { store } from "../../../state/store";
import { openDlg } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { applyFieldSetToolToProject } from "../fieldSetTools";
import {
  previewFieldSetToolApply,
  visibleFieldSetToolConflicts,
  fieldSetToolApplyBlocked,
} from "../model/fieldSetTool";
import type { ToolChestSource } from "../model/sourceFilter";
import {
  fieldSetApplyBlockMessage,
  renderFieldSetApplyPreview,
  type FieldSetConflictRow,
} from "./fieldSetApplyPreview";

/**
 * Conflict preview dialog for applying a field-set tool. Nothing is written
 * until the primary Apply action confirms; unanswered conflicts, unresolved
 * references, an invalid snapshot or the 500-field cap keep Apply disabled
 * and explain why. Every conflict keeps its row and chosen radio so the user
 * can change the answer before applying; the whole apply is one undo step.
 */

export function openFieldSetApplyDialog(
  tool: ToolChestTool,
  _source?: ToolChestSource,
): Promise<boolean> {
  const project = store.project;
  if (!project) return Promise.resolve(false);
  if (tool.type !== "fieldSet" || tool.mode !== "apply") {
    toast(t("toolChest.fieldSet.cannotApply"), "warning");
    return Promise.resolve(false);
  }
  if (store.readOnly) {
    toast(t("viewOnly.disabled"), "warning");
    return Promise.resolve(false);
  }

  const snapshot = tool.payload?.fieldSet;
  const snapshotName = snapshot?.name?.trim() || tool.name;
  const body = el("div", "d-stack toolchest-fieldset-apply-dialog");
  const summary = el("p", "d-lead", t("toolChest.fieldSet.applySubtitle"));
  const host = el("div", "toolchest-fieldset-apply-preview");
  body.append(summary, host);
  const choices: Record<string, FieldApplyConflictChoice> = {};
  const known = new Map<string, FieldApplyConflict>();
  let confirmButton: HTMLButtonElement | null = null;

  const paint = (focus?: { key: string; choice: FieldApplyConflictChoice }): void => {
    const current = store.project;
    if (!current) return;
    const preview = previewFieldSetToolApply(current, snapshot, { conflictChoices: choices });
    const visible = visibleFieldSetToolConflicts(preview);
    const visibleKeys = new Set<string>();
    for (const conflict of visible) {
      const key = fieldApplyConflictKey(conflict.kind, conflict.snapshotId);
      visibleKeys.add(key);
      known.set(key, conflict);
    }
    for (const key of [...known.keys()]) {
      if (!visibleKeys.has(key) && !choices[key]) known.delete(key);
    }
    const rows: FieldSetConflictRow[] = [...known.entries()].map(([key, conflict]) => ({
      key,
      conflict,
      ...(choices[key] ? { choice: choices[key] } : {}),
    }));
    renderFieldSetApplyPreview(host, {
      project: current,
      snapshotName,
      snapshot: (preview.snapshot ?? snapshot ?? null) as ToolFieldSetSnapshot | null,
      preview,
      conflicts: rows,
      onChoice: (key, choice) => {
        choices[key] = choice;
        paint({ key, choice });
      },
    });
    if (confirmButton) confirmButton.disabled = fieldSetToolApplyBlocked(preview);
    if (focus) {
      const radio = [...host.querySelectorAll<HTMLInputElement>("input[data-conflict-key]")].find(
        (input) =>
          input.dataset.conflictKey === focus.key && input.dataset.conflictChoice === focus.choice,
      );
      radio?.focus({ preventScroll: true });
    }
  };

  paint();
  return openDlg({
    title: t("toolChest.fieldSet.applyTitle"),
    icon: "shapes",
    archetype: "standard",
    className: "toolchest-fieldset-apply-modal",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.fieldSet.applyButton"), value: "apply", primary: true },
    ],
    onValidate: (value) => {
      if (value !== "apply") return null;
      const current = store.project;
      if (!current) return t("toolChest.fieldSet.cannotApply");
      const preview = previewFieldSetToolApply(current, snapshot, {
        conflictChoices: choices,
      });
      return fieldSetApplyBlockMessage(preview);
    },
    onMount: (modal) => {
      confirmButton = modal.querySelector<HTMLButtonElement>('button[data-action="apply"]');
      paint();
    },
  }).then((result) => {
    if (result !== "apply") return false;
    const outcome = applyFieldSetToolToProject(tool, choices);
    return outcome.applied;
  });
}
