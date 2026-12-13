import { categoryNameError, normalizeCategoryName } from "../../../model/categories";
import {
  countTypeNameError,
  isCountGlyph,
  normalizeCountTypeName,
} from "../../../model/countTypes";
import { FIELD_KEY_PATTERN, isFieldType } from "../../../model/fields";
import { makeId } from "../../../model/ids";
import type {
  CountGlyph,
  FieldDefinition,
  FieldType,
  Project,
  TakeoffTemplate,
} from "../../../model/types";
import { applyPlan } from "./apply";
import type { TakeoffTemplateApplyPlan, TakeoffTemplateConflictChoice } from "./applyTypes";
import { cloneValue } from "./clone";

/**
 * Template execution: applies one apply plan plus the wizard's optional
 * custom additions to a project in one pass. The caller wraps the whole
 * call in a single store mutation, so Starta is exactly one undo step and
 * an unanswered conflict writes nothing at all. Pure model code: it mutates
 * only the project it is handed, never reads the store or the DOM.
 */

export interface TakeoffTemplateCustomField {
  label: string;
  type: FieldType;
  unit?: string;
  /** Choice labels for enum/multiEnum fields, in entry order. */
  options?: readonly string[];
  appliesToCountTypeId?: string;
  appliesToCategoryId?: string;
}

export interface TakeoffTemplateCustomAdditions {
  field?: TakeoffTemplateCustomField;
  categoryName?: string;
  countType?: { label: string; glyph: CountGlyph };
}

export interface ExecuteTakeoffTemplateOptions {
  createId?: (prefix: string) => string;
  conflictChoices?: Readonly<Record<string, TakeoffTemplateConflictChoice>>;
  additions?: TakeoffTemplateCustomAdditions;
  /** Wizard step-2 inputs for the template's main category, already numbers. */
  mainCategoryWastePercent?: number;
  mainCategoryRoundingStep?: number;
  /** Wizard step-2 table-width input in millimetres. */
  tableWidthMm?: number;
  /** Store a copy of the applied template in the project. Defaults to true. */
  storeTemplate?: boolean;
  /** Display name for the stored copy (the localized factory name). */
  storedTemplateName?: string;
}

export interface ExecuteTakeoffTemplateResult {
  /** False when unresolved conflicts remain; the project was not touched. */
  applied: boolean;
  /** True when the call changed anything (false makes the apply a no-op). */
  changed: boolean;
  plan: TakeoffTemplateApplyPlan;
  /** Addition kinds skipped because they no longer validate. */
  skippedAdditions: string[];
}

function slugForFieldKey(label: string): string {
  const slug = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return slug && FIELD_KEY_PATTERN.test(slug) ? slug : "field";
}

function uniqueFieldKey(project: Project, scope: string, label: string): string {
  const base = slugForFieldKey(label);
  let key = base;
  let suffix = 2;
  while (project.fieldDefinitions.some((entry) => entry.scope === scope && entry.key === key)) {
    key = `${base}_${suffix++}`;
  }
  return key;
}

function uniqueIdFor(
  createId: (prefix: string) => string,
  prefix: string,
  taken: (candidate: string) => boolean,
): string {
  let candidate = createId(prefix);
  let suffix = 2;
  while (taken(candidate)) candidate = `${createId(prefix)}_${suffix++}`;
  return candidate;
}

function clampWaste(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function clampRounding(value: number): number {
  return Math.max(0, value);
}

function clampTableWidth(value: number): number {
  return Math.max(30, Math.min(2000, Math.round(value)));
}

/** Applies a template (and optional wizard additions) to `project`. */
export function executeTakeoffTemplate(
  project: Project,
  template: TakeoffTemplate,
  options: ExecuteTakeoffTemplateOptions = {},
): ExecuteTakeoffTemplateResult {
  const createId = options.createId ?? makeId;
  const plan = applyPlan(project, template, {
    createId,
    conflictChoices: options.conflictChoices,
  });
  if (plan.conflicts.length) {
    return { applied: false, changed: false, plan, skippedAdditions: [] };
  }

  let changed = false;
  const skippedAdditions: string[] = [];
  const { create } = plan;

  if (create.categories.length) {
    project.categories.push(...create.categories);
    changed = true;
  }
  for (const update of create.categoryUpdates) {
    const index = project.categories.findIndex((entry) => entry.id === update.id);
    if (index >= 0) {
      project.categories[index] = cloneValue(update);
      changed = true;
    }
  }
  if (create.countTypes.length) {
    project.countTypes.push(...create.countTypes);
    changed = true;
  }
  for (const update of create.countTypeUpdates) {
    const index = project.countTypes.findIndex((entry) => entry.id === update.id);
    if (index >= 0) {
      project.countTypes[index] = cloneValue(update);
      changed = true;
    }
  }
  if (create.fieldDefinitions.length) {
    project.fieldDefinitions.push(...create.fieldDefinitions);
    changed = true;
  }
  if (create.fieldSets.length) {
    project.fieldSets.push(...create.fieldSets);
    changed = true;
  }
  if (create.schedules.length) {
    project.schedules.push(...create.schedules);
    changed = true;
  }
  if (create.summary) {
    project.settings.summary = cloneValue(create.summary);
    changed = true;
  }
  if (create.quantitySettings) {
    project.settings.quantity = cloneValue(create.quantitySettings);
    changed = true;
  }

  const additions = options.additions;
  if (additions?.categoryName?.trim()) {
    const name = normalizeCategoryName(additions.categoryName);
    if (name && !categoryNameError(project.categories, name)) {
      project.categories.push({
        id: uniqueIdFor(createId, "cat", (id) =>
          project.categories.some((entry) => entry.id === id),
        ),
        name,
      });
      changed = true;
    } else {
      skippedAdditions.push("category");
    }
  }
  if (additions?.countType?.label.trim()) {
    const label = normalizeCountTypeName(additions.countType.label);
    if (label && !countTypeNameError(project.countTypes, label)) {
      project.countTypes.push({
        id: uniqueIdFor(createId, "count", (id) =>
          project.countTypes.some((entry) => entry.id === id),
        ),
        label,
        glyph: isCountGlyph(additions.countType.glyph) ? additions.countType.glyph : "other",
      });
      changed = true;
    } else {
      skippedAdditions.push("countType");
    }
  }
  if (additions?.field?.label.trim()) {
    const field = buildCustomField(project, additions.field, createId);
    if (field) {
      project.fieldDefinitions.push(field);
      changed = true;
    } else {
      skippedAdditions.push("field");
    }
  }

  const mainSnapshotCategoryId =
    template.snapshot.quantity?.defaultCategoryId ?? template.snapshot.categories[0]?.id;
  const mainCategoryId = mainSnapshotCategoryId
    ? plan.idMap.categories[mainSnapshotCategoryId]
    : undefined;
  const mainCategory = mainCategoryId
    ? project.categories.find((entry) => entry.id === mainCategoryId)
    : undefined;
  if (mainCategory) {
    if (
      options.mainCategoryWastePercent !== undefined &&
      Number.isFinite(options.mainCategoryWastePercent)
    ) {
      const waste = clampWaste(options.mainCategoryWastePercent);
      if (mainCategory.wastePercent !== waste) {
        mainCategory.wastePercent = waste;
        changed = true;
      }
    }
    if (
      options.mainCategoryRoundingStep !== undefined &&
      Number.isFinite(options.mainCategoryRoundingStep)
    ) {
      const rounding = clampRounding(options.mainCategoryRoundingStep);
      if (mainCategory.roundingStep !== rounding) {
        mainCategory.roundingStep = rounding;
        changed = true;
      }
    }
  }
  if (options.tableWidthMm !== undefined && Number.isFinite(options.tableWidthMm)) {
    const width = clampTableWidth(options.tableWidthMm);
    if (project.settings.quantity.tableWidthMm !== width) {
      project.settings.quantity.tableWidthMm = width;
      changed = true;
    }
  }

  if (options.storeTemplate !== false) {
    project.takeoffTemplates ??= [];
    if (!project.takeoffTemplates.some((entry) => entry.id === template.id)) {
      const copy = cloneValue(template);
      const name = options.storedTemplateName?.replace(/\s+/g, " ").trim().slice(0, 120);
      if (name) copy.name = name;
      project.takeoffTemplates.push(copy);
      changed = true;
    }
  }

  return { applied: true, changed, plan, skippedAdditions };
}

function buildCustomField(
  project: Project,
  input: TakeoffTemplateCustomField,
  createId: (prefix: string) => string,
): FieldDefinition | null {
  const label = input.label.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!label || !isFieldType(input.type)) return null;
  const scope = "measurement";
  if (project.fieldDefinitions.length >= 500) return null;
  const field: FieldDefinition = {
    id: uniqueIdFor(createId, "field", (id) =>
      project.fieldDefinitions.some((entry) => entry.id === id),
    ),
    key: uniqueFieldKey(project, scope, label),
    label,
    type: input.type,
    scope,
    order:
      project.fieldDefinitions
        .filter((entry) => entry.scope === scope)
        .reduce((max, entry) => Math.max(max, entry.order), -1) + 1,
  };
  if (input.type === "unitNumber" && input.unit?.trim()) {
    field.unit = input.unit.trim().slice(0, 40);
  }
  if (input.type === "enum" || input.type === "multiEnum") {
    const labels = [...new Set((input.options ?? []).map((entry) => entry.trim()).filter(Boolean))];
    if (!labels.length) return null;
    const optionIds = new Set<string>();
    field.options = labels.map((optionLabel) => {
      const id = uniqueIdFor(createId, "fopt", (candidate) => optionIds.has(candidate));
      optionIds.add(id);
      return { id, label: optionLabel.slice(0, 120) };
    });
  }
  const appliesTo: FieldDefinition["appliesTo"] = {};
  if (
    input.appliesToCountTypeId &&
    project.countTypes.some((entry) => entry.id === input.appliesToCountTypeId)
  ) {
    appliesTo.countTypes = [input.appliesToCountTypeId];
  }
  if (
    input.appliesToCategoryId &&
    project.categories.some((entry) => entry.id === input.appliesToCategoryId)
  ) {
    appliesTo.categoryIds = [input.appliesToCategoryId];
  }
  if (Object.keys(appliesTo).length) field.appliesTo = appliesTo;
  return field;
}

/** Removes one stored project template by stable id. Caller owns the undo. */
export function removeTakeoffTemplate(project: Project, templateId: string): boolean {
  const templates = project.takeoffTemplates ?? [];
  const index = templates.findIndex((entry) => entry.id === templateId);
  if (index < 0) return false;
  project.takeoffTemplates = templates.filter((entry) => entry.id !== templateId);
  return true;
}
