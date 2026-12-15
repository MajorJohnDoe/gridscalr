import {
  normalizeCategoryName,
  CATEGORY_NAME_MAX_LENGTH,
  categorySlotKey,
} from "../../model/categories";
import { isCountGlyph, normalizeCountTypeName, uniqueCountTypeName } from "../../model/countTypes";
import { FIELD_LABEL_MAX_LENGTH, isFieldScope } from "../../model/fields";
import {
  isCategorySummaryRole,
  isCountSummaryRole,
  normalizeSummarySettings,
} from "../../model/summary";
import type {
  Category,
  CountTypeDef,
  FieldSet,
  QuantitySettings,
  TakeoffTemplate,
  TakeoffTemplateSnapshot,
} from "../../model/types";
import { uniqueCategoryName } from "./categories";
import { normalizeFieldDefinitions } from "./fields";
import { normalizeSchedules } from "./schedules";
import { uniqueId } from "./shared";

/**
 * Schema 29 takeoff-template normalization.
 *
 * The snapshot collections are sanitized with the same rules as their
 * project-level siblings (known fields only, trimmed and clamped values,
 * duplicate ids made unique deterministically, malformed entries reported
 * and dropped). One deliberate difference: string references inside the
 * snapshot are kept even when they dangle. A field-set field, a schedule
 * column or filter reference, an applies-to list or the quantity default
 * category that points nowhere inside the snapshot is a validator/doctor
 * issue, never silently dropped or remapped here. The field and schedule
 * normalizers already keep dangling references, so they are reused with
 * their report codes mapped into the template namespace.
 */

type Report = (code: string) => void;

function mappedReport(report: Report | undefined, map: Record<string, string>): Report {
  return (code) => report?.(map[code] ?? code);
}

function trimmed(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

const FIELD_CODE_MAP: Record<string, string> = {
  droppedFieldDefinition: "droppedTakeoffTemplateFieldDefinition",
  droppedFieldOption: "droppedTakeoffTemplateFieldOption",
  droppedCustomValue: "droppedTakeoffTemplateFieldDefault",
  repairedCustomValue: "repairedTakeoffTemplateFieldDefault",
};

const SCHEDULE_CODE_MAP: Record<string, string> = {
  droppedSchedule: "droppedTakeoffTemplateSchedule",
  droppedScheduleColumn: "droppedTakeoffTemplateScheduleColumn",
  repairedScheduleColumn: "repairedTakeoffTemplateScheduleColumn",
  droppedScheduleFilter: "droppedTakeoffTemplateScheduleFilter",
  droppedScheduleSort: "droppedTakeoffTemplateScheduleSort",
  droppedScheduleTotal: "droppedTakeoffTemplateScheduleTotal",
};

const SUMMARY_CODE_MAP: Record<string, string> = {
  droppedSummaryCard: "droppedTakeoffTemplateSummaryCard",
  repairedSummaryCard: "repairedTakeoffTemplateSummaryCard",
};

function normalizeSnapshotCategories(value: unknown, report?: Report): Category[] {
  if (!Array.isArray(value)) return [];
  const categories: Category[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) {
      report?.("droppedTakeoffTemplateCategory");
      continue;
    }
    const raw = entry as Partial<Category>;
    const rawId = trimmed(raw.id, 120);
    const clipped = normalizeCategoryName(typeof raw.name === "string" ? raw.name : "")
      .slice(0, CATEGORY_NAME_MAX_LENGTH)
      .trim();
    if (!rawId || !clipped) {
      report?.("droppedTakeoffTemplateCategory");
      continue;
    }
    const id = uniqueId(rawId, ids);
    if (id !== rawId) report?.("repairedTakeoffTemplateCategoryId");
    const name = uniqueCategoryName(categories, clipped);
    if (name !== clipped) report?.("repairedTakeoffTemplateCategoryName");
    const category: Category = { id, name };
    if (typeof raw.wastePercent === "number" && Number.isFinite(raw.wastePercent)) {
      category.wastePercent = Math.max(0, Math.min(100, raw.wastePercent));
    }
    if (typeof raw.roundingStep === "number" && Number.isFinite(raw.roundingStep)) {
      category.roundingStep = Math.max(0, raw.roundingStep);
    }
    if (isCategorySummaryRole(raw.summaryRole)) {
      category.summaryRole = raw.summaryRole;
    } else if (raw.summaryRole !== undefined) {
      report?.("droppedTakeoffTemplateCategorySummaryRole");
    }
    const key = categorySlotKey(raw.key);
    if (key) category.key = key;
    categories.push(category);
  }
  return categories;
}

function normalizeSnapshotCountTypes(value: unknown, report?: Report): CountTypeDef[] {
  if (!Array.isArray(value)) return [];
  const types: CountTypeDef[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) {
      report?.("droppedTakeoffTemplateCountType");
      continue;
    }
    const raw = entry as Partial<CountTypeDef>;
    const rawId = trimmed(raw.id, 80);
    const id = /^[A-Za-z0-9_-]+$/.test(rawId) ? rawId : "";
    const label = typeof raw.label === "string" ? normalizeCountTypeName(raw.label) : "";
    if (!id || !label || types.some((type) => type.id === id)) {
      report?.("droppedTakeoffTemplateCountType");
      continue;
    }
    const type: CountTypeDef = {
      id,
      label: uniqueCountTypeName(types, label),
      glyph: isCountGlyph(raw.glyph) ? raw.glyph : "other",
    };
    if (isCountSummaryRole(raw.summaryRole)) {
      type.summaryRole = raw.summaryRole;
    } else if (raw.summaryRole !== undefined) {
      report?.("droppedTakeoffTemplateCountTypeSummaryRole");
    }
    types.push(type);
  }
  return types;
}

function normalizeSnapshotFieldSets(value: unknown, report?: Report): FieldSet[] {
  if (!Array.isArray(value)) return [];
  const sets: FieldSet[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) {
      report?.("droppedTakeoffTemplateFieldSet");
      continue;
    }
    const raw = entry as Partial<FieldSet>;
    const rawId = trimmed(raw.id, 120);
    const name = trimmed(raw.name, FIELD_LABEL_MAX_LENGTH);
    if (!rawId || !name || !isFieldScope(raw.scope)) {
      report?.("droppedTakeoffTemplateFieldSet");
      continue;
    }
    const id = uniqueId(rawId, ids);
    if (id !== rawId) report?.("repairedTakeoffTemplateFieldSetId");
    const fieldIds: string[] = [];
    const seen = new Set<string>();
    if (Array.isArray(raw.fieldIds)) {
      for (const fieldId of raw.fieldIds) {
        const text = trimmed(fieldId, 120);
        if (!text) {
          report?.("droppedTakeoffTemplateFieldSetField");
          continue;
        }
        if (seen.has(text)) {
          report?.("repairedTakeoffTemplateFieldSetField");
          continue;
        }
        // Kept even when it dangles inside the snapshot: the validator
        // reports it, this normalizer never silently drops a reference.
        seen.add(text);
        fieldIds.push(text);
      }
    }
    const set: FieldSet = { id, name, scope: raw.scope, fieldIds };
    if (typeof raw.description === "string" && raw.description.trim()) {
      set.description = raw.description.trim().slice(0, 500);
    }
    sets.push(set);
  }
  return sets;
}

function normalizeSnapshotQuantity(value: unknown, report?: Report): QuantitySettings | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Partial<QuantitySettings>;
  const defaultCategoryId = trimmed(raw.defaultCategoryId, 120);
  if (!defaultCategoryId) {
    report?.("droppedTakeoffTemplateQuantitySettings");
    return undefined;
  }
  const quantity: QuantitySettings = {
    defaultCategoryId,
    wastePercent:
      typeof raw.wastePercent === "number" && Number.isFinite(raw.wastePercent)
        ? Math.max(0, Math.min(100, raw.wastePercent))
        : 0,
    roundingStep:
      typeof raw.roundingStep === "number" && Number.isFinite(raw.roundingStep)
        ? Math.max(0, raw.roundingStep)
        : 0,
  };
  if (
    typeof raw.tableWidthMm === "number" &&
    Number.isFinite(raw.tableWidthMm) &&
    raw.tableWidthMm > 0
  ) {
    quantity.tableWidthMm = Math.max(30, Math.min(2000, raw.tableWidthMm));
  }
  return quantity;
}

function normalizeSnapshot(value: unknown, report?: Report): TakeoffTemplateSnapshot {
  const raw =
    typeof value === "object" && value !== null
      ? (value as Partial<TakeoffTemplateSnapshot>)
      : ({} as Partial<TakeoffTemplateSnapshot>);
  const version =
    typeof raw.version === "number" && Number.isFinite(raw.version)
      ? Math.max(1, Math.round(raw.version))
      : 1;
  const snapshot: TakeoffTemplateSnapshot = {
    version: version as 1,
    categories: normalizeSnapshotCategories(raw.categories, report),
    countTypes: normalizeSnapshotCountTypes(raw.countTypes, report),
    fieldDefinitions: normalizeFieldDefinitions(
      raw.fieldDefinitions,
      mappedReport(report, FIELD_CODE_MAP),
    ),
    fieldSets: normalizeSnapshotFieldSets(raw.fieldSets, report),
    schedules: normalizeSchedules(raw.schedules, mappedReport(report, SCHEDULE_CODE_MAP)),
  };
  if (raw.summary !== undefined) {
    if (typeof raw.summary === "object" && raw.summary !== null && !Array.isArray(raw.summary)) {
      snapshot.summary = normalizeSummarySettings(
        raw.summary,
        mappedReport(report, SUMMARY_CODE_MAP),
      );
    } else {
      report?.("droppedTakeoffTemplateSummary");
    }
  }
  const quantity = normalizeSnapshotQuantity(raw.quantity, report);
  if (quantity) snapshot.quantity = quantity;
  return snapshot;
}

export function normalizeTakeoffTemplates(value: unknown, report?: Report): TakeoffTemplate[] {
  if (!Array.isArray(value)) return [];
  const templates: TakeoffTemplate[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) {
      report?.("droppedTakeoffTemplate");
      continue;
    }
    const raw = entry as Partial<TakeoffTemplate>;
    const rawId = trimmed(raw.id, 120);
    const name = trimmed(raw.name, FIELD_LABEL_MAX_LENGTH);
    if (!rawId || !name) {
      report?.("droppedTakeoffTemplate");
      continue;
    }
    const id = uniqueId(rawId, ids);
    if (id !== rawId) report?.("repairedTakeoffTemplateId");
    templates.push({ id, name, snapshot: normalizeSnapshot(raw.snapshot, report) });
  }
  return templates;
}
