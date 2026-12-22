import { t, type MessageKey } from "../../../i18n";
import { isBuiltInCountType } from "../../../model/countTypes";
import type { Project, TakeoffTemplate } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import type { TakeoffTemplateApplyPlan, TakeoffTemplateConflictChoice } from "../model";
import { takeoffTemplateConflictKey } from "../model";

/**
 * Wizard step 2 preview: the localized “will create / reuse / update” lines
 * derived from the current apply plan, and the per-conflict choice rows
 * (use existing vs create new). Unresolved-reference conflicts have no valid
 * choice and block Starta; the host disables Starta while any conflict
 * remains unanswered.
 */

type Named = { id: string; name?: string; label?: string };

function entityName(pool: readonly Named[], id: string): string {
  const found = pool.find((entry) => entry.id === id);
  return found?.name ?? found?.label ?? id;
}

function snapshotEntityName(template: TakeoffTemplate, kind: string, id: string): string {
  const snapshot = template.snapshot;
  const pools: Record<string, readonly Named[]> = {
    category: snapshot.categories,
    countType: snapshot.countTypes,
    fieldDefinition: snapshot.fieldDefinitions,
    fieldSet: snapshot.fieldSets,
    schedule: snapshot.schedules,
  };
  return entityName(pools[kind] ?? [], id);
}

function projectEntityName(project: Project, kind: string, id: string): string {
  const pools: Record<string, readonly Named[]> = {
    category: project.categories,
    countType: project.countTypes,
    fieldDefinition: project.fieldDefinitions,
    fieldSet: project.fieldSets,
    schedule: project.schedules,
  };
  return entityName(pools[kind] ?? [], id);
}

/**
 * The name a preview line shows for one entity: a reused entity is named as
 * the project already knows it, and a built-in count type is named through
 * the catalog — never the template snapshot's stored (possibly foreign-
 * language) label.
 */
function previewEntityName(
  project: Project,
  template: TakeoffTemplate,
  kind: string,
  snapshotId: string,
  projectId?: string,
): string {
  if (kind === "countType" && isBuiltInCountType(snapshotId)) {
    return t(`countType.${snapshotId}` as MessageKey);
  }
  if (projectId) return projectEntityName(project, kind, projectId);
  return snapshotEntityName(template, kind, snapshotId);
}

function previewLines(
  project: Project,
  plan: TakeoffTemplateApplyPlan,
  template: TakeoffTemplate,
): string[] {
  const lines: string[] = [];
  for (const entry of plan.reuse) {
    if (entry.kind === "summary" || entry.kind === "quantitySettings") continue;
    lines.push(
      t("takeoffTemplates.wizard.previewReuse", {
        name: previewEntityName(project, template, entry.kind, entry.snapshotId, entry.projectId),
      }),
    );
  }
  for (const category of plan.create.categoryUpdates) {
    lines.push(t("takeoffTemplates.wizard.previewUpdate", { name: category.name }));
  }
  for (const created of plan.create.categories) {
    lines.push(t("takeoffTemplates.wizard.previewCreate", { name: created.name }));
  }
  for (const updated of plan.create.countTypeUpdates) {
    lines.push(
      t("takeoffTemplates.wizard.previewUpdate", {
        name: previewEntityName(project, template, "countType", updated.id, updated.id),
      }),
    );
  }
  for (const created of plan.create.countTypes) {
    lines.push(
      t("takeoffTemplates.wizard.previewCreate", {
        name: previewEntityName(project, template, "countType", created.id),
      }),
    );
  }
  for (const created of plan.create.fieldDefinitions) {
    lines.push(t("takeoffTemplates.wizard.previewCreate", { name: created.label }));
  }
  for (const created of plan.create.fieldSets) {
    lines.push(t("takeoffTemplates.wizard.previewCreate", { name: created.name }));
  }
  for (const created of plan.create.schedules) {
    lines.push(t("takeoffTemplates.wizard.previewCreate", { name: created.name }));
  }
  if (plan.create.summary) lines.push(t("takeoffTemplates.wizard.previewSummary"));
  if (plan.create.quantitySettings) lines.push(t("takeoffTemplates.wizard.previewQuantity"));
  return lines;
}

export interface WizardPreviewArgs {
  project: Project;
  template: TakeoffTemplate;
  plan: TakeoffTemplateApplyPlan;
  choices: Readonly<Record<string, TakeoffTemplateConflictChoice>>;
  onChoice: (key: string, choice: TakeoffTemplateConflictChoice) => void;
}

/** Repaints the preview lines and conflict rows from the current plan. */
export function renderWizardPreview(
  preview: HTMLElement,
  conflictsBox: HTMLElement,
  args: WizardPreviewArgs,
): void {
  const { project, template, plan } = args;
  clear(preview);
  clear(conflictsBox);
  preview.append(
    el("h3", "d-label takeoff-wizard-subtitle", t("takeoffTemplates.wizard.previewTitle")),
  );
  const lines = previewLines(project, plan, template);
  if (lines.length) {
    const list = el("ul", "d-mini-list takeoff-wizard-preview-lines");
    for (const line of lines) list.append(el("li", "", line));
    preview.append(list);
  } else {
    preview.append(el("p", "d-empty-inline", t("takeoffTemplates.wizard.previewNothing")));
  }

  if (plan.conflicts.length) {
    conflictsBox.append(
      el("h3", "d-label takeoff-wizard-subtitle", t("takeoffTemplates.wizard.conflictsTitle")),
    );
    for (const conflict of plan.conflicts) {
      const key = takeoffTemplateConflictKey(conflict.kind, conflict.snapshotId);
      const label =
        conflict.label ?? snapshotEntityName(template, conflict.kind, conflict.snapshotId);
      const row = el("fieldset", "d-card takeoff-wizard-conflict");
      row.dataset.conflictKind = conflict.kind;
      row.dataset.conflictSnapshotId = conflict.snapshotId;
      row.append(el("legend", "", label));
      row.append(
        el(
          "p",
          "d-hint takeoff-wizard-conflict-reason",
          t(`takeoffTemplates.conflict.${conflict.reason}`),
        ),
      );
      if (conflict.projectId) {
        row.append(
          el(
            "p",
            "d-hint takeoff-wizard-conflict-existing",
            t("takeoffTemplates.wizard.conflictExistingName", {
              name: projectEntityName(project, conflict.kind, conflict.projectId),
            }),
          ),
        );
      }
      if (conflict.reason !== "unresolved-reference") {
        for (const choice of ["existing", "create"] as const) {
          const radio = el("input");
          radio.type = "radio";
          radio.name = `conflict-${key}`;
          radio.value = choice;
          radio.checked = args.choices[key] === choice;
          radio.dataset.conflictChoice = choice;
          radio.addEventListener("change", () => args.onChoice(key, choice));
          const labelNode = el("label", "d-radio-row takeoff-wizard-conflict-option");
          labelNode.append(
            radio,
            el(
              "span",
              "",
              t(
                choice === "existing"
                  ? "takeoffTemplates.wizard.conflictExisting"
                  : "takeoffTemplates.wizard.conflictCreate",
              ),
            ),
          );
          row.append(labelNode);
        }
      }
      conflictsBox.append(row);
    }
  }
  if (plan.conflicts.some((conflict) => conflict.reason === "unresolved-reference")) {
    conflictsBox.append(
      el(
        "p",
        "d-notice is-warn takeoff-wizard-blocked",
        t("takeoffTemplates.wizard.unresolvedBlocked"),
      ),
    );
  }
}
