import { scheduleFieldRefResolves } from "../../model/schedules";
import {
  SUMMARY_CARD_IDS,
  isCategorySummaryRole,
  isCountSummaryRole,
  isSummaryCardId,
} from "../../model/summary";
import type {
  Category,
  CountTypeDef,
  FieldDefinition,
  FieldSet,
  Project,
  ScheduleDefinition,
  TakeoffTemplate,
} from "../../model/types";
import type { RepairChanges } from "./repairPlan";

/**
 * Guided doctor repairs for schema 29 takeoff templates (F-153).
 *
 * Two kinds, following the existing repair architecture (one clone, one plan,
 * preview rows recorded as the changes are made):
 *
 * - `danglingReferences` prunes snapshot references that do not resolve inside
 *   the snapshot, and nothing else: one recorded change per removed entry.
 *   A snapshot that is missing or has an unknown format version is never
 *   pruned — its shape cannot be trusted, so deletion (below) is the only
 *   honest guided option there.
 * - `brokenTemplates` deletes a template that is still broken when its turn
 *   comes in the canonical order (after duplicate renames and pruning in the
 *   same plan): a missing/invalid snapshot, an unknown snapshot version, a
 *   duplicate field key, or invalid summary cards. Those mirror the
 *   schema 29 validator conditions that neither pruning nor renaming can
 *   fix; keep them in sync with `src/model/schema29Integrity.ts`.
 *
 * Like every doctor repair these run on a clone that is written only when the
 * user saves a repaired copy; they do not go through the store and are not
 * undo steps. A missing template name stays report-only: no name is invented.
 */

const SCOPE = "takeoffTemplate" as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function hasStringId(entry: unknown): entry is { id: string } {
  return isRecord(entry) && typeof entry.id === "string" && entry.id.length > 0;
}

/** Keeps the entries whose reference resolves; logs one change per removal. */
function pruneRefs(
  refs: readonly string[],
  resolves: (ref: string) => boolean,
  templateId: string,
  reason: string,
  log: RepairChanges,
): string[] {
  const kept: string[] = [];
  for (const ref of refs) {
    if (resolves(ref)) kept.push(ref);
    else log.rewrite(SCOPE, templateId, reason);
  }
  return kept;
}

function pruneSnapshotSchedules(
  template: TakeoffTemplate,
  snapshot: Record<string, unknown>,
  fields: readonly Pick<FieldDefinition, "id" | "scope">[],
  categoryIds: ReadonlySet<string>,
  countTypeIds: ReadonlySet<string>,
  log: RepairChanges,
): void {
  for (const schedule of asArray<ScheduleDefinition>(snapshot.schedules)) {
    if (!isRecord(schedule)) continue;
    const resolves = (ref: string) => scheduleFieldRefResolves(ref, schedule.source, fields);
    const columns = asArray<ScheduleDefinition["columns"][number]>(schedule.columns).filter(
      (column) => {
        if (isRecord(column) && resolves(column.field as string)) return true;
        log.rewrite(SCOPE, template.id, "invalidTakeoffTemplateScheduleField");
        return false;
      },
    );
    if (Array.isArray(schedule.columns)) schedule.columns = columns;
    if (schedule.groupBy !== undefined && !resolves(schedule.groupBy)) {
      delete schedule.groupBy;
      log.rewrite(SCOPE, template.id, "invalidTakeoffTemplateScheduleField");
    }
    if (Array.isArray(schedule.sort)) {
      schedule.sort = schedule.sort.filter((entry) => {
        if (isRecord(entry) && resolves(entry.field as string)) return true;
        log.rewrite(SCOPE, template.id, "invalidTakeoffTemplateScheduleField");
        return false;
      });
    }
    if (Array.isArray(schedule.totals)) {
      schedule.totals = schedule.totals.filter((entry) => {
        if (isRecord(entry) && resolves(entry.field as string)) return true;
        log.rewrite(SCOPE, template.id, "invalidTakeoffTemplateScheduleField");
        return false;
      });
    }
    const filters = schedule.filters;
    if (!isRecord(filters)) continue;
    if (Array.isArray(filters.categoryIds)) {
      const kept = pruneRefs(
        filters.categoryIds,
        (id) => categoryIds.has(id),
        template.id,
        "missingTakeoffTemplateScheduleFilterCategory",
        log,
      );
      if (kept.length) filters.categoryIds = kept;
      else delete filters.categoryIds;
    }
    if (Array.isArray(filters.countTypes)) {
      const kept = pruneRefs(
        filters.countTypes,
        (id) => countTypeIds.has(id),
        template.id,
        "missingTakeoffTemplateScheduleFilterCountType",
        log,
      );
      if (kept.length) filters.countTypes = kept;
      else delete filters.countTypes;
    }
    if (Array.isArray(filters.custom)) {
      const scope = schedule.source === "spaces" ? "space" : "measurement";
      const kept = filters.custom.filter((filter) => {
        const field = isRecord(filter)
          ? fields.find((entry) => entry.id === filter.fieldId)
          : undefined;
        if (field && field.scope === scope) return true;
        log.rewrite(SCOPE, template.id, "missingTakeoffTemplateScheduleFilterField");
        return false;
      });
      if (kept.length) filters.custom = kept;
      else delete filters.custom;
    }
  }
}

/**
 * Prunes dangling references from every template snapshot whose format
 * version this app understands. Mirrors the dangling-reference repair for
 * live definitions in `repairDriftReferences.ts`, scoped to the snapshot.
 */
export function repairTakeoffTemplateReferences(project: Project, log: RepairChanges): void {
  for (const template of asArray<TakeoffTemplate>(project.takeoffTemplates)) {
    if (!hasStringId(template)) continue;
    const snapshot = template.snapshot as unknown;
    if (!isRecord(snapshot) || snapshot.version !== 1) continue;

    const categories = asArray<Category>(snapshot.categories).filter(hasStringId);
    const countTypes = asArray<CountTypeDef>(snapshot.countTypes).filter(hasStringId);
    const categoryIds = new Set(categories.map((entry) => entry.id));
    const countTypeIds = new Set(countTypes.map((entry) => entry.id));
    // First occurrence wins for resolution, exactly like the validator's
    // field map; applies-to pruning below still walks every field, because
    // the validator reports dangling applies-to refs on duplicate copies too.
    const fieldById = new Map<string, FieldDefinition>();
    const allFields: FieldDefinition[] = [];
    for (const field of asArray<FieldDefinition>(snapshot.fieldDefinitions)) {
      if (!hasStringId(field)) continue;
      allFields.push(field);
      if (!fieldById.has(field.id)) fieldById.set(field.id, field);
    }
    const fields = [...fieldById.values()];

    for (const category of categories) {
      if (category.summaryRole !== undefined && !isCategorySummaryRole(category.summaryRole)) {
        delete category.summaryRole;
        log.rewrite(SCOPE, template.id, "invalidTakeoffTemplateCategorySummaryRole");
      }
    }
    for (const countType of countTypes) {
      if (countType.summaryRole !== undefined && !isCountSummaryRole(countType.summaryRole)) {
        delete countType.summaryRole;
        log.rewrite(SCOPE, template.id, "invalidTakeoffTemplateCountTypeSummaryRole");
      }
    }
    for (const field of allFields) {
      const appliesTo = field.appliesTo;
      if (!isRecord(appliesTo)) continue;
      if (Array.isArray(appliesTo.categoryIds)) {
        const kept = pruneRefs(
          appliesTo.categoryIds,
          (id) => categoryIds.has(id),
          template.id,
          "missingTakeoffTemplateFieldAppliesToCategory",
          log,
        );
        if (kept.length) appliesTo.categoryIds = kept;
        else delete appliesTo.categoryIds;
      }
      if (Array.isArray(appliesTo.countTypes)) {
        const kept = pruneRefs(
          appliesTo.countTypes,
          (id) => countTypeIds.has(id),
          template.id,
          "missingTakeoffTemplateFieldAppliesToCountType",
          log,
        );
        if (kept.length) appliesTo.countTypes = kept;
        else delete appliesTo.countTypes;
      }
      if (!Object.keys(appliesTo).length) delete field.appliesTo;
    }
    for (const set of asArray<FieldSet>(snapshot.fieldSets)) {
      if (!isRecord(set) || !Array.isArray(set.fieldIds)) continue;
      set.fieldIds = pruneRefs(
        set.fieldIds,
        (fieldId) => fieldById.get(fieldId)?.scope === set.scope,
        template.id,
        "missingTakeoffTemplateFieldSetField",
        log,
      );
    }
    pruneSnapshotSchedules(template, snapshot, fields, categoryIds, countTypeIds, log);

    // Without its default category the quantity block cannot validate, and
    // inventing a replacement category would misstate the template's intent:
    // the block is cleared and named in the preview.
    const quantity = snapshot.quantity;
    if (quantity !== undefined) {
      const valid =
        isRecord(quantity) &&
        typeof quantity.defaultCategoryId === "string" &&
        categoryIds.has(quantity.defaultCategoryId);
      if (!valid) {
        delete snapshot.quantity;
        log.rewrite(SCOPE, template.id, "missingTakeoffTemplateQuantityCategory");
      }
    }
  }
}

function hasDuplicateFieldKey(snapshot: Record<string, unknown>): boolean {
  const keys = new Set<string>();
  for (const field of asArray<FieldDefinition>(snapshot.fieldDefinitions)) {
    if (!hasStringId(field)) continue;
    const key = `${field.scope}:${field.key}`;
    if (keys.has(key)) return true;
    keys.add(key);
  }
  return false;
}

function hasInvalidSummary(snapshot: Record<string, unknown>): boolean {
  if (snapshot.summary === undefined) return false;
  const cards = isRecord(snapshot.summary) ? snapshot.summary.cards : undefined;
  let valid = Array.isArray(cards) && cards.length === SUMMARY_CARD_IDS.length;
  if (valid) {
    const seen = new Set<string>();
    for (const card of cards as Array<Record<string, unknown>>) {
      if (!isSummaryCardId(card?.id) || seen.has(card.id) || typeof card?.visible !== "boolean") {
        valid = false;
      } else seen.add(card.id);
    }
    valid = valid && SUMMARY_CARD_IDS.every((id) => seen.has(id));
  }
  return !valid;
}

/** First validator code that neither pruning nor renaming can fix, if any. */
function unfixableTemplateReason(template: TakeoffTemplate): string | null {
  const snapshot = template.snapshot as unknown;
  if (!isRecord(snapshot)) return "invalidTakeoffTemplateSnapshot";
  if (snapshot.version !== 1) return "invalidTakeoffTemplateVersion";
  if (hasDuplicateFieldKey(snapshot)) return "duplicateTakeoffTemplateFieldKey";
  if (hasInvalidSummary(snapshot)) return "invalidTakeoffTemplateSummary";
  return null;
}

/**
 * Deletes templates that remain broken after the earlier kinds in the same
 * plan ran (or whose snapshot this app cannot interpret at all). A template
 * with only prunable dangling references is left alone.
 */
export function planBrokenTakeoffTemplates(project: Project, log: RepairChanges): void {
  if (!Array.isArray(project.takeoffTemplates)) return;
  const kept: TakeoffTemplate[] = [];
  for (const template of project.takeoffTemplates) {
    const reason = hasStringId(template) ? unfixableTemplateReason(template) : null;
    if (reason) {
      log.remove(SCOPE, template.id, reason);
      continue;
    }
    kept.push(template);
  }
  project.takeoffTemplates = kept;
}
