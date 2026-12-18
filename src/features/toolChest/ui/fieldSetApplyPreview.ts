import { t, type MessageKey } from "../../../i18n";
import type { FieldApplyConflict, FieldApplyConflictChoice } from "../../../model/fieldApplyTypes";
import type { Project, ToolFieldSetSnapshot } from "../../../model/types";
import { el } from "../../../ui/dom";
import type { FieldSetSnapshotProblem } from "../model/fieldSetSnapshot";
import { visibleFieldSetToolConflicts, type FieldSetToolApplyPreview } from "../model/fieldSetTool";

/**
 * Preview DOM for applying a field-set tool: counts, create/reuse/update lines,
 * blockers, and one conflict row per field or field set with the explicit
 * Use existing / Create new choice. Presentation only; the dialog owns state
 * and the controller owns the write.
 */

export interface FieldSetConflictRow {
  key: string;
  conflict: FieldApplyConflict;
  choice?: FieldApplyConflictChoice;
}

export interface FieldSetApplyPreviewArgs {
  project: Project;
  snapshotName: string;
  snapshot: ToolFieldSetSnapshot | null;
  preview: FieldSetToolApplyPreview;
  conflicts: readonly FieldSetConflictRow[];
  onChoice: (key: string, choice: FieldApplyConflictChoice) => void;
}

const PROBLEM_KEYS: Record<FieldSetSnapshotProblem, MessageKey> = {
  invalidSnapshotShape: "toolChest.fieldSet.problem.invalidSnapshotShape",
  invalidSnapshotFields: "toolChest.fieldSet.problem.invalidSnapshotFields",
  invalidSnapshotSets: "toolChest.fieldSet.problem.invalidSnapshotSets",
  invalidSnapshotDefaults: "toolChest.fieldSet.problem.invalidSnapshotDefaults",
};

function projectEntityName(project: Project, conflict: FieldApplyConflict): string | undefined {
  if (!conflict.projectId) return undefined;
  if (conflict.kind === "fieldDefinition") {
    return project.fieldDefinitions.find((entry) => entry.id === conflict.projectId)?.label;
  }
  return project.fieldSets.find((entry) => entry.id === conflict.projectId)?.name;
}

function snapshotEntityName(
  snapshot: ToolFieldSetSnapshot | null,
  conflict: FieldApplyConflict,
): string {
  if (conflict.kind === "fieldDefinition") {
    return (
      snapshot?.fieldDefinitions.find((entry) => entry.id === conflict.snapshotId)?.label ??
      conflict.label ??
      conflict.snapshotId
    );
  }
  return (
    snapshot?.fieldSets.find((entry) => entry.id === conflict.snapshotId)?.name ??
    conflict.label ??
    conflict.snapshotId
  );
}

function renderCounts(preview: FieldSetToolApplyPreview): HTMLElement | null {
  const plan = preview.plan;
  if (!plan) return null;
  const reuseFields = plan.reuse.filter((entry) => entry.kind === "fieldDefinition").length;
  const reuseSets = plan.reuse.filter((entry) => entry.kind === "fieldSet").length;
  const parts = [
    t("toolChest.fieldSet.countCreateFields", { count: plan.createdFieldDefinitions.length }),
    t("toolChest.fieldSet.countReuseFields", { count: reuseFields }),
    t("toolChest.fieldSet.countCreateSets", { count: plan.createdFieldSets.length }),
    t("toolChest.fieldSet.countReuseSets", { count: reuseSets }),
  ];
  return el("p", "settings-note toolchest-fieldset-counts", parts.join(" · "));
}

function renderBlockers(container: HTMLElement, preview: FieldSetToolApplyPreview): void {
  if (preview.problems.length) {
    const box = el("div", "form-problems toolchest-fieldset-blockers");
    box.setAttribute("role", "alert");
    for (const code of preview.problems) {
      box.append(el("p", "form-error", t(PROBLEM_KEYS[code])));
    }
    container.append(box);
  }
  if (preview.fieldLimit) {
    const box = el("div", "form-problems toolchest-fieldset-blockers");
    box.setAttribute("role", "alert");
    box.append(
      el(
        "p",
        "form-error",
        t("toolChest.fieldSet.fieldLimit", {
          current: preview.fieldLimit.current,
          create: preview.fieldLimit.create,
          limit: preview.fieldLimit.limit,
        }),
      ),
    );
    container.append(box);
  }
  const conflicts = visibleFieldSetToolConflicts(preview);
  const hasUnresolved = conflicts.some((entry) => entry.reason === "unresolved-reference");
  const hasUnanswered = conflicts.some((entry) => entry.reason !== "unresolved-reference");
  if (hasUnresolved || hasUnanswered) {
    const box = el("div", "form-problems toolchest-fieldset-blockers");
    box.setAttribute("role", "alert");
    if (hasUnresolved) {
      box.append(el("p", "form-error", t("toolChest.fieldSet.unresolvedBlocked")));
    }
    if (hasUnanswered) {
      box.append(el("p", "form-error", t("toolChest.fieldSet.answerAllConflicts")));
    }
    container.append(box);
  }
}

function renderPlanLines(container: HTMLElement, args: FieldSetApplyPreviewArgs): void {
  const { project, preview, snapshot } = args;
  const plan = preview.plan;
  const section = el("section", "toolchest-fieldset-preview");
  section.append(el("h3", "toolchest-fieldset-subtitle", t("toolChest.fieldSet.previewTitle")));
  if (!plan) return;
  const list = el("ul", "toolchest-fieldset-preview-lines");
  for (const entry of plan.reuse) {
    if (entry.kind === "fieldDefinition") {
      const name =
        project.fieldDefinitions.find((field) => field.id === entry.projectId)?.label ??
        snapshotEntityName(snapshot, {
          kind: entry.kind,
          snapshotId: entry.snapshotId,
          projectId: entry.projectId,
          reason: "same-key-different-content",
        });
      list.append(el("li", "", t("toolChest.fieldSet.previewReuseField", { name })));
    } else {
      const name =
        project.fieldSets.find((set) => set.id === entry.projectId)?.name ??
        snapshotEntityName(snapshot, {
          kind: entry.kind,
          snapshotId: entry.snapshotId,
          projectId: entry.projectId,
          reason: "same-key-different-content",
        });
      list.append(el("li", "", t("toolChest.fieldSet.previewReuseSet", { name })));
    }
  }
  for (const created of plan.createdFieldDefinitions) {
    list.append(el("li", "", t("toolChest.fieldSet.previewCreateField", { name: created.label })));
  }
  for (const created of plan.createdFieldSets) {
    list.append(el("li", "", t("toolChest.fieldSet.previewCreateSet", { name: created.name })));
  }
  if (list.childElementCount) section.append(list);
  if (plan.createdFieldDefinitions.length === 0 && plan.createdFieldSets.length === 0) {
    section.append(el("p", "settings-note", t("toolChest.fieldSet.previewNothing")));
  }
  container.append(section);
}

function renderConflicts(container: HTMLElement, args: FieldSetApplyPreviewArgs): void {
  if (!args.conflicts.length) return;
  const section = el("section", "toolchest-fieldset-conflicts");
  section.append(el("h3", "toolchest-fieldset-subtitle", t("toolChest.fieldSet.conflictsTitle")));
  for (const row of args.conflicts) {
    const conflict = row.conflict;
    const fieldset = el("fieldset", "toolchest-fieldset-conflict");
    fieldset.dataset.conflictKey = row.key;
    fieldset.dataset.conflictKind = conflict.kind;
    const legend = el("legend", "");
    legend.append(
      el(
        "span",
        "toolchest-fieldset-conflict-kind",
        t(
          conflict.kind === "fieldDefinition"
            ? "toolChest.fieldSet.kindField"
            : "toolChest.fieldSet.kindFieldSet",
        ),
      ),
    );
    legend.append(
      " ",
      el(
        "span",
        "toolchest-fieldset-conflict-label",
        conflict.label ?? snapshotEntityName(args.snapshot, conflict),
      ),
    );
    fieldset.append(legend);
    fieldset.append(
      el(
        "p",
        "toolchest-fieldset-conflict-reason",
        t(`toolChest.fieldSet.conflictReason.${conflict.reason}` as MessageKey),
      ),
    );
    const existingName = projectEntityName(args.project, conflict);
    if (existingName) {
      fieldset.append(
        el(
          "p",
          "settings-note toolchest-fieldset-conflict-existing",
          t("toolChest.fieldSet.conflictExistingName", { name: existingName }),
        ),
      );
    }
    if (conflict.reason !== "unresolved-reference") {
      for (const choice of ["existing", "create"] as const) {
        const optionLabel = el("label", "check-row toolchest-fieldset-conflict-option");
        const radio = el("input") as HTMLInputElement;
        radio.type = "radio";
        radio.name = `toolchest-fieldset-conflict-${row.key}`;
        radio.value = choice;
        radio.checked = row.choice === choice;
        radio.dataset.conflictKey = row.key;
        radio.dataset.conflictChoice = choice;
        radio.addEventListener("change", () => {
          if (radio.checked) args.onChoice(row.key, choice);
        });
        optionLabel.append(
          radio,
          el(
            "span",
            "",
            t(
              choice === "existing"
                ? "toolChest.fieldSet.conflictExisting"
                : "toolChest.fieldSet.conflictCreate",
            ),
          ),
        );
        fieldset.append(optionLabel);
      }
    }
    section.append(fieldset);
  }
  section.append(el("p", "settings-note", t("toolChest.fieldSet.keepExistingHint")));
  container.append(section);
}

/** First blocking explanation for the current preview, or null when ready. */
export function fieldSetApplyBlockMessage(preview: FieldSetToolApplyPreview): string | null {
  if (preview.problems.length) return t(PROBLEM_KEYS[preview.problems[0]]);
  if (preview.fieldLimit) {
    return t("toolChest.fieldSet.fieldLimit", {
      current: preview.fieldLimit.current,
      create: preview.fieldLimit.create,
      limit: preview.fieldLimit.limit,
    });
  }
  const conflicts = visibleFieldSetToolConflicts(preview);
  if (conflicts.some((entry) => entry.reason === "unresolved-reference")) {
    return t("toolChest.fieldSet.unresolvedBlocked");
  }
  if (conflicts.length) return t("toolChest.fieldSet.answerAllConflicts");
  return null;
}

/** Renders the whole preview/conflicts surface into `container`. */
export function renderFieldSetApplyPreview(
  container: HTMLElement,
  args: FieldSetApplyPreviewArgs,
): void {
  container.replaceChildren();
  const snapshot = args.preview.snapshot ?? args.snapshot;
  const fieldCount = Array.isArray(snapshot?.fieldDefinitions)
    ? snapshot.fieldDefinitions.length
    : 0;
  container.append(
    el(
      "p",
      "modal-message toolchest-fieldset-snapshot",
      t("toolChest.fieldSet.snapshotSummary", {
        name: args.snapshotName,
        count: t("toolChest.fieldSet.fieldCount", { count: fieldCount }),
      }),
    ),
  );
  const counts = renderCounts(args.preview);
  if (counts) container.append(counts);
  renderBlockers(container, args.preview);
  renderPlanLines(container, { ...args, snapshot });
  renderConflicts(container, { ...args, snapshot });
  container.append(
    el(
      "p",
      "settings-note toolchest-fieldset-no-overwrite",
      t("toolChest.fieldSet.noOverwriteNote"),
    ),
  );
}
