import { scheduleFieldRefResolves, scheduleFieldRefs } from "./schedules";
import {
  SUMMARY_CARD_IDS,
  customSummaryCardUsesSourceId,
  isCategorySummaryRole,
  isCountSummaryRole,
  isCustomSummaryCardKind,
  isSummaryCardId,
} from "./summary";
import type { ProjectIssue, ProjectIssueSeverity } from "./integrity";
import type {
  Category,
  CountTypeDef,
  CustomSummaryCard,
  FieldDefinition,
  FieldSet,
  Project,
  ScheduleColumn,
  ScheduleDefinition,
  TakeoffTemplate,
} from "./types";

/**
 * Schema 29 referential-integrity rules for stored takeoff templates.
 *
 * A template is a snapshot by value, so its references must resolve inside
 * the snapshot itself: field sets point at snapshot fields, schedule columns
 * and filters point at snapshot fields, categories and count types, and the
 * quantity default points at a snapshot category. Card sources are the
 * `summaryRole` values on the snapshot categories and count types. Page and
 * space filter references are external to a template and are not checked
 * here. The validator never mutates, drops or remaps anything: a dangling
 * snapshot reference is reported for the project doctor and preserved.
 */

function push(
  issues: ProjectIssue[],
  severity: ProjectIssueSeverity,
  code: string,
  templateId: string,
): void {
  issues.push({
    severity,
    code,
    message: code,
    entity: { kind: "takeoffTemplate", id: templateId },
  });
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function validateTemplateCategories(
  template: TakeoffTemplate,
  issues: ProjectIssue[],
): Set<string> {
  const ids = new Set<string>();
  for (const category of asArray<Category>(template.snapshot?.categories)) {
    if (!category || typeof category.id !== "string" || !category.id) continue;
    if (ids.has(category.id)) {
      push(issues, "error", "duplicateTakeoffTemplateCategoryId", template.id);
    } else ids.add(category.id);
    if (category.summaryRole !== undefined && !isCategorySummaryRole(category.summaryRole)) {
      push(issues, "warning", "invalidTakeoffTemplateCategorySummaryRole", template.id);
    }
  }
  return ids;
}

function validateTemplateCountTypes(
  template: TakeoffTemplate,
  issues: ProjectIssue[],
): Set<string> {
  const ids = new Set<string>();
  for (const countType of asArray<CountTypeDef>(template.snapshot?.countTypes)) {
    if (!countType || typeof countType.id !== "string" || !countType.id) continue;
    if (ids.has(countType.id)) {
      push(issues, "error", "duplicateTakeoffTemplateCountTypeId", template.id);
    } else ids.add(countType.id);
    if (countType.summaryRole !== undefined && !isCountSummaryRole(countType.summaryRole)) {
      push(issues, "warning", "invalidTakeoffTemplateCountTypeSummaryRole", template.id);
    }
  }
  return ids;
}

function validateTemplateFields(
  template: TakeoffTemplate,
  categoryIds: ReadonlySet<string>,
  countTypeIds: ReadonlySet<string>,
  issues: ProjectIssue[],
): Map<string, FieldDefinition> {
  const byId = new Map<string, FieldDefinition>();
  const keys = new Set<string>();
  for (const field of asArray<FieldDefinition>(template.snapshot?.fieldDefinitions)) {
    if (!field || typeof field.id !== "string" || !field.id) continue;
    if (byId.has(field.id)) {
      push(issues, "error", "duplicateTakeoffTemplateFieldId", template.id);
    } else byId.set(field.id, field);
    const key = `${field.scope}:${field.key}`;
    if (keys.has(key)) push(issues, "error", "duplicateTakeoffTemplateFieldKey", template.id);
    else keys.add(key);
    for (const categoryId of field.appliesTo?.categoryIds ?? []) {
      if (!categoryIds.has(categoryId)) {
        push(issues, "warning", "missingTakeoffTemplateFieldAppliesToCategory", template.id);
      }
    }
    for (const countType of field.appliesTo?.countTypes ?? []) {
      if (!countTypeIds.has(countType)) {
        push(issues, "warning", "missingTakeoffTemplateFieldAppliesToCountType", template.id);
      }
    }
  }
  return byId;
}

function validateTemplateFieldSets(
  template: TakeoffTemplate,
  fieldById: ReadonlyMap<string, FieldDefinition>,
  issues: ProjectIssue[],
): void {
  const ids = new Set<string>();
  for (const set of asArray<FieldSet>(template.snapshot?.fieldSets)) {
    if (!set || typeof set.id !== "string" || !set.id) continue;
    if (ids.has(set.id)) {
      push(issues, "error", "duplicateTakeoffTemplateFieldSetId", template.id);
    } else ids.add(set.id);
    for (const fieldId of asArray<string>(set.fieldIds)) {
      if (fieldById.get(fieldId)?.scope !== set.scope) {
        push(issues, "warning", "missingTakeoffTemplateFieldSetField", template.id);
      }
    }
  }
}

function validateTemplateSchedules(
  template: TakeoffTemplate,
  fieldById: ReadonlyMap<string, FieldDefinition>,
  categoryIds: ReadonlySet<string>,
  countTypeIds: ReadonlySet<string>,
  issues: ProjectIssue[],
): void {
  const ids = new Set<string>();
  const fields = [...fieldById.values()];
  for (const schedule of asArray<ScheduleDefinition>(template.snapshot?.schedules)) {
    if (!schedule || typeof schedule.id !== "string" || !schedule.id) continue;
    if (ids.has(schedule.id)) {
      push(issues, "error", "duplicateTakeoffTemplateScheduleId", template.id);
    } else ids.add(schedule.id);
    const columns = asArray<ScheduleColumn>(schedule.columns);
    const columnIds = new Set<string>();
    for (const column of columns) {
      if (!column || typeof column.id !== "string") continue;
      if (columnIds.has(column.id)) {
        push(issues, "error", "duplicateTakeoffTemplateScheduleColumn", template.id);
      } else columnIds.add(column.id);
    }
    for (const ref of scheduleFieldRefs(schedule)) {
      if (!scheduleFieldRefResolves(ref, schedule.source, fields)) {
        push(issues, "warning", "invalidTakeoffTemplateScheduleField", template.id);
      }
    }
    for (const categoryId of schedule.filters?.categoryIds ?? []) {
      if (!categoryIds.has(categoryId)) {
        push(issues, "warning", "missingTakeoffTemplateScheduleFilterCategory", template.id);
      }
    }
    for (const countType of schedule.filters?.countTypes ?? []) {
      if (!countTypeIds.has(countType)) {
        push(issues, "warning", "missingTakeoffTemplateScheduleFilterCountType", template.id);
      }
    }
    for (const custom of schedule.filters?.custom ?? []) {
      const field = fieldById.get(custom.fieldId);
      const scope = schedule.source === "spaces" ? "space" : "measurement";
      if (!field || field.scope !== scope) {
        push(issues, "warning", "missingTakeoffTemplateScheduleFilterField", template.id);
      }
    }
  }
}

function validateTemplateSettings(
  template: TakeoffTemplate,
  categoryIds: ReadonlySet<string>,
  issues: ProjectIssue[],
): void {
  const snapshot = template.snapshot;
  if (!snapshot || typeof snapshot !== "object") return;
  const summary = snapshot.summary;
  if (summary !== undefined) {
    const cards = summary?.cards;
    let valid = Array.isArray(cards) && cards.length === SUMMARY_CARD_IDS.length;
    if (valid) {
      const seen = new Set<string>();
      for (const card of cards) {
        if (!isSummaryCardId(card?.id) || seen.has(card.id) || typeof card?.visible !== "boolean") {
          valid = false;
        } else seen.add(card.id);
      }
      valid = valid && SUMMARY_CARD_IDS.every((id) => seen.has(id));
    }
    if (!valid) push(issues, "error", "invalidTakeoffTemplateSummary", template.id);
  }
  const quantity = snapshot.quantity;
  if (quantity !== undefined) {
    if (
      !quantity ||
      typeof quantity.defaultCategoryId !== "string" ||
      !categoryIds.has(quantity.defaultCategoryId)
    ) {
      push(issues, "error", "missingTakeoffTemplateQuantityCategory", template.id);
    }
  }
}

/**
 * User-defined summary key figures. A category or count-type card whose
 * source was deleted dangles: reported here and preserved, never dropped or
 * remapped — the card renders zero with a Configure action instead. The
 * spaces kinds carry no source, so a stored `sourceId` on one is reported.
 */
function validateCustomSummaryCards(project: Project, issues: ProjectIssue[]): void {
  const categoryIds = new Set(project.categories.map((category) => category.id));
  const countTypeIds = new Set(project.countTypes.map((type) => type.id));
  const ids = new Set<string>();
  for (const card of asArray<CustomSummaryCard>(project.customSummaryCards)) {
    if (!card || typeof card.id !== "string" || !card.id) continue;
    const entity = { kind: "customSummaryCard", id: card.id };
    if (ids.has(card.id)) {
      issues.push({
        severity: "error",
        code: "duplicateCustomSummaryCardId",
        message: "duplicateCustomSummaryCardId",
        entity,
      });
    } else ids.add(card.id);
    if (typeof card.name !== "string" || !card.name.trim()) {
      issues.push({
        severity: "warning",
        code: "missingCustomSummaryCardName",
        message: "missingCustomSummaryCardName",
        entity,
      });
    }
    if (typeof card.visible !== "boolean") {
      issues.push({
        severity: "warning",
        code: "invalidCustomSummaryCardVisibility",
        message: "invalidCustomSummaryCardVisibility",
        entity,
      });
    }
    if (!isCustomSummaryCardKind(card.kind)) {
      issues.push({
        severity: "error",
        code: "invalidCustomSummaryCardKind",
        message: "invalidCustomSummaryCardKind",
        entity,
      });
      continue;
    }
    if (customSummaryCardUsesSourceId(card.kind)) {
      const missing =
        card.kind === "category"
          ? !card.sourceId || !categoryIds.has(card.sourceId)
          : !card.sourceId || !countTypeIds.has(card.sourceId);
      if (missing) {
        const code =
          card.kind === "category"
            ? "missingCustomSummaryCardCategory"
            : "missingCustomSummaryCardCountType";
        issues.push({ severity: "warning", code, message: code, entity });
      }
    } else if (card.sourceId !== undefined) {
      issues.push({
        severity: "warning",
        code: "unexpectedCustomSummaryCardSource",
        message: "unexpectedCustomSummaryCardSource",
        entity,
      });
    }
  }
}

/** All schema 29 rules. Templates are optional, so absence is never an issue. */
export function validateSchema29(project: Project): ProjectIssue[] {
  const issues: ProjectIssue[] = [];
  const templates = asArray<TakeoffTemplate>(project.takeoffTemplates);
  const ids = new Set<string>();
  for (const template of templates) {
    if (!template || typeof template.id !== "string" || !template.id) continue;
    if (ids.has(template.id)) {
      push(issues, "error", "duplicateTakeoffTemplateId", template.id);
    } else ids.add(template.id);
    if (typeof template.name !== "string" || !template.name.trim()) {
      push(issues, "warning", "missingTakeoffTemplateName", template.id);
    }
    const snapshot = template.snapshot;
    if (!snapshot || typeof snapshot !== "object") {
      push(issues, "error", "invalidTakeoffTemplateSnapshot", template.id);
      continue;
    }
    if (snapshot.version !== 1) {
      push(issues, "error", "invalidTakeoffTemplateVersion", template.id);
    }
    const categoryIds = validateTemplateCategories(template, issues);
    const countTypeIds = validateTemplateCountTypes(template, issues);
    const fieldById = validateTemplateFields(template, categoryIds, countTypeIds, issues);
    validateTemplateFieldSets(template, fieldById, issues);
    validateTemplateSchedules(template, fieldById, categoryIds, countTypeIds, issues);
    validateTemplateSettings(template, categoryIds, issues);
  }
  validateCustomSummaryCards(project, issues);
  return issues;
}
