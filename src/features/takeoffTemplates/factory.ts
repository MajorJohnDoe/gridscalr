import { t, type MessageKey } from "../../i18n";
import { DEFAULT_COUNT_TYPES } from "../../model/countTypes";
import type { TakeoffTemplate } from "../../model/types";

/**
 * The factory takeoff-template catalogue: three ready-made recipes built in
 * code (never stored in the project file by the app itself). Building them
 * through `t()` at wizard-open time keeps every stored label in the current
 * interface language; matching never depends on those labels — categories
 * match by slot `key`, count types and fields by stable id/key.
 *
 * The schedule `createdAt` stamps are fixed constants, not build times, so a
 * factory template is byte-stable between openings and applications.
 */

export interface FactoryTakeoffTemplate {
  /** Stable factory id, also the stored project copy's id. */
  id: string;
  nameKey: MessageKey;
  blurbKey: MessageKey;
  template: TakeoffTemplate;
  /** Snapshot category the step-2 waste/rounding inputs bind to. */
  mainCategorySnapshotId: string;
}

const FACTORY_TIME = "2026-01-01T00:00:00.000Z";

function builtInLabel(id: string): string {
  return DEFAULT_COUNT_TYPES.find((entry) => entry.id === id)?.label ?? id;
}

function doorsAndFloor(): FactoryTakeoffTemplate {
  const fireClass = t("takeoffTemplates.factory.fireClass");
  const doorWidth = t("takeoffTemplates.factory.doorWidth");
  return {
    id: "factory_doors_floor",
    nameKey: "takeoffTemplates.factory.doorsFloor.name",
    blurbKey: "takeoffTemplates.factory.doorsFloor.blurb",
    mainCategorySnapshotId: "factory_cat_floor",
    template: {
      id: "factory_doors_floor",
      name: t("takeoffTemplates.factory.doorsFloor.name"),
      snapshot: {
        version: 1,
        categories: [
          {
            id: "factory_cat_floor",
            key: "floor",
            name: t("category.default.floor"),
            wastePercent: 5,
            roundingStep: 2.5,
            summaryRole: "floor",
          },
        ],
        countTypes: [
          { id: "door", label: builtInLabel("door"), glyph: "door", summaryRole: "door" },
        ],
        fieldDefinitions: [
          {
            id: "factory_field_fire_class",
            key: "fire_class",
            label: fireClass,
            type: "enum",
            scope: "measurement",
            options: [
              { id: "EI30", label: t("takeoffTemplates.factory.option.ei30") },
              { id: "EI45", label: t("takeoffTemplates.factory.option.ei45") },
              { id: "EI60", label: t("takeoffTemplates.factory.option.ei60") },
            ],
            appliesTo: { countTypes: ["door"] },
            order: 0,
          },
          {
            id: "factory_field_door_width",
            key: "door_width_mm",
            label: doorWidth,
            type: "unitNumber",
            unit: "mm",
            scope: "measurement",
            appliesTo: { countTypes: ["door"] },
            order: 1,
          },
        ],
        fieldSets: [
          {
            id: "factory_fset_fire_door",
            name: t("takeoffTemplates.factory.fireDoorSet"),
            scope: "measurement",
            fieldIds: ["factory_field_fire_class", "factory_field_door_width"],
          },
        ],
        schedules: [
          {
            id: "factory_sched_doors_floor",
            name: t("takeoffTemplates.factory.doorsSchedule"),
            source: "measurements",
            rowMode: "items",
            columns: [
              {
                id: "factory_col_object",
                field: "label",
                label: t("schedules.standard.column.object"),
                visible: true,
              },
              {
                id: "factory_col_fire",
                field: "custom:factory_field_fire_class",
                label: fireClass,
                visible: true,
              },
              {
                id: "factory_col_category",
                field: "category",
                visible: true,
              },
              {
                id: "factory_col_value",
                field: "value",
                label: t("schedules.standard.column.value"),
                visible: true,
                format: "unit",
              },
            ],
            filters: { countTypes: ["door"] },
            createdAt: FACTORY_TIME,
            updatedAt: FACTORY_TIME,
          },
        ],
        quantity: {
          defaultCategoryId: "factory_cat_floor",
          wastePercent: 5,
          roundingStep: 2.5,
          tableWidthMm: 180,
        },
      },
    },
  };
}

function concreteAndExcavation(): FactoryTakeoffTemplate {
  const concreteClass = t("takeoffTemplates.factory.concreteClass");
  return {
    id: "factory_concrete_excavation",
    nameKey: "takeoffTemplates.factory.concrete.name",
    blurbKey: "takeoffTemplates.factory.concrete.blurb",
    mainCategorySnapshotId: "factory_cat_concrete",
    template: {
      id: "factory_concrete_excavation",
      name: t("takeoffTemplates.factory.concrete.name"),
      snapshot: {
        version: 1,
        // Deductions are subtract-mode areas inside this one category, never
        // a separate deduction category (they subtract only within category).
        categories: [
          {
            id: "factory_cat_concrete",
            key: "concrete",
            name: t("takeoffTemplates.factory.concreteCategory"),
          },
        ],
        countTypes: [],
        fieldDefinitions: [
          {
            id: "factory_field_concrete_class",
            key: "concrete_class",
            label: concreteClass,
            type: "enum",
            scope: "measurement",
            options: [
              { id: "C25/30", label: "C25/30" },
              { id: "C30/37", label: "C30/37" },
              { id: "C35/45", label: "C35/45" },
            ],
            appliesTo: { categoryIds: ["factory_cat_concrete"] },
            order: 0,
          },
        ],
        fieldSets: [],
        schedules: [
          {
            id: "factory_sched_concrete",
            name: t("takeoffTemplates.factory.concreteSchedule"),
            source: "measurements",
            rowMode: "items",
            columns: [
              {
                id: "factory_col_object",
                field: "label",
                label: t("schedules.standard.column.object"),
                visible: true,
              },
              {
                id: "factory_col_category",
                field: "category",
                visible: true,
              },
              {
                id: "factory_col_class",
                field: "custom:factory_field_concrete_class",
                label: concreteClass,
                visible: true,
              },
              {
                id: "factory_col_value",
                field: "value",
                label: t("schedules.standard.column.value"),
                visible: true,
                format: "unit",
              },
            ],
            filters: { categoryIds: ["factory_cat_concrete"] },
            createdAt: FACTORY_TIME,
            updatedAt: FACTORY_TIME,
          },
        ],
        quantity: {
          defaultCategoryId: "factory_cat_concrete",
          wastePercent: 0,
          roundingStep: 0,
          tableWidthMm: 180,
        },
      },
    },
  };
}

function electricalAndOutlets(): FactoryTakeoffTemplate {
  const circuit = t("takeoffTemplates.factory.circuit");
  return {
    id: "factory_electrical_outlets",
    nameKey: "takeoffTemplates.factory.electrical.name",
    blurbKey: "takeoffTemplates.factory.electrical.blurb",
    mainCategorySnapshotId: "factory_cat_electrical",
    template: {
      id: "factory_electrical_outlets",
      name: t("takeoffTemplates.factory.electrical.name"),
      snapshot: {
        version: 1,
        categories: [
          {
            id: "factory_cat_electrical",
            key: "electrical",
            name: t("takeoffTemplates.factory.electricalCategory"),
          },
        ],
        countTypes: [
          {
            id: "fixture",
            label: builtInLabel("fixture"),
            glyph: "fixture",
            summaryRole: "fixture",
          },
          {
            id: "count_factory_outlet",
            label: t("takeoffTemplates.factory.outlet"),
            glyph: "other",
          },
        ],
        fieldDefinitions: [
          {
            id: "factory_field_circuit",
            key: "circuit",
            label: circuit,
            type: "text",
            scope: "measurement",
            appliesTo: { countTypes: ["count_factory_outlet", "fixture"] },
            order: 0,
          },
        ],
        fieldSets: [
          {
            id: "factory_fset_outlet",
            name: t("takeoffTemplates.factory.outletSet"),
            scope: "measurement",
            fieldIds: ["factory_field_circuit"],
          },
        ],
        schedules: [
          {
            id: "factory_sched_electrical",
            name: t("takeoffTemplates.factory.electricalSchedule"),
            source: "measurements",
            rowMode: "items",
            columns: [
              {
                id: "factory_col_object",
                field: "label",
                label: t("schedules.standard.column.object"),
                visible: true,
              },
              {
                id: "factory_col_circuit",
                field: "custom:factory_field_circuit",
                label: circuit,
                visible: true,
              },
              {
                id: "factory_col_count",
                field: "countQuantity",
                label: t("schedules.standard.column.count"),
                visible: true,
                format: "number",
              },
              {
                id: "factory_col_value",
                field: "value",
                label: t("schedules.standard.column.value"),
                visible: true,
                format: "unit",
              },
            ],
            filters: { countTypes: ["count_factory_outlet", "fixture"] },
            createdAt: FACTORY_TIME,
            updatedAt: FACTORY_TIME,
          },
        ],
        quantity: {
          defaultCategoryId: "factory_cat_electrical",
          wastePercent: 0,
          roundingStep: 0,
          tableWidthMm: 180,
        },
      },
    },
  };
}

/** The three factory templates, built in the current interface language. */
export function factoryTakeoffTemplates(): FactoryTakeoffTemplate[] {
  return [doorsAndFloor(), concreteAndExcavation(), electricalAndOutlets()];
}
