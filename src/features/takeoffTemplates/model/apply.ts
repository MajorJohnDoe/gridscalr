import { planFieldsAndSets } from "../../../model/fieldApply";
import { makeId } from "../../../model/ids";
import type { Project, QuantitySettings, TakeoffTemplate } from "../../../model/types";
import { planCategoriesAndCountTypes } from "./applyCategories";
import { planSchedules } from "./applySchedules";
import type {
  ApplyTakeoffTemplateOptions,
  TakeoffTemplateApplyPlan,
  TakeoffTemplateConflict,
  TakeoffTemplateConflictReason,
  TakeoffTemplateCreations,
  TakeoffTemplateEntityKind,
  TakeoffTemplateIdMap,
  TakeoffTemplateReuse,
} from "./applyTypes";
import { takeoffTemplateConflictKey } from "./applyTypes";
import { cloneValue, sameContent } from "./clone";

/**
 * Apply plan: a pure preview of applying a snapshot to a project. Nothing is
 * mutated. Matching never reuses by localized label: category by stable id
 * or slot key, count type by stable id, field by `scope` + `key`, field set
 * by resolved content, schedule by remapped definition. Conflicts never
 * merge silently; a per-conflict choice (`existing`/`create`) answers one
 * explicitly, and an unanswered conflict blocks execution.
 */

type UsedKind = "category" | "countType" | "fieldDefinition" | "fieldSet" | "schedule";

export function applyPlan(
  project: Project,
  template: TakeoffTemplate,
  options: ApplyTakeoffTemplateOptions = {},
): TakeoffTemplateApplyPlan {
  const snapshot = template.snapshot;
  const createId = options.createId ?? makeId;
  const reuse: TakeoffTemplateReuse[] = [];
  const conflicts: TakeoffTemplateConflict[] = [];
  const created: TakeoffTemplateCreations = {
    categories: [],
    countTypes: [],
    fieldDefinitions: [],
    fieldSets: [],
    schedules: [],
    categoryUpdates: [],
    countTypeUpdates: [],
  };
  const choiceFor = (kind: TakeoffTemplateEntityKind, snapshotId: string) =>
    options.conflictChoices?.[takeoffTemplateConflictKey(kind, snapshotId)];
  const idMap: TakeoffTemplateIdMap = {
    categories: {},
    countTypes: {},
    fieldDefinitions: {},
    fieldSets: {},
    schedules: {},
  };

  const used: Record<UsedKind, Set<string>> = {
    category: new Set([
      ...project.categories.map((entry) => entry.id),
      ...snapshot.categories.map((entry) => entry.id),
    ]),
    countType: new Set([
      ...project.countTypes.map((entry) => entry.id),
      ...snapshot.countTypes.map((entry) => entry.id),
    ]),
    fieldDefinition: new Set([
      ...project.fieldDefinitions.map((entry) => entry.id),
      ...snapshot.fieldDefinitions.map((entry) => entry.id),
    ]),
    fieldSet: new Set([
      ...project.fieldSets.map((entry) => entry.id),
      ...snapshot.fieldSets.map((entry) => entry.id),
    ]),
    schedule: new Set([
      ...project.schedules.map((entry) => entry.id),
      ...snapshot.schedules.map((entry) => entry.id),
    ]),
  };

  function freshId(kind: UsedKind, prefix: string): string {
    const base = createId(prefix);
    let candidate = base;
    let suffix = 2;
    while (used[kind].has(candidate)) candidate = `${base}_${suffix++}`;
    used[kind].add(candidate);
    return candidate;
  }

  const snapshotCategoryIds = new Set(snapshot.categories.map((entry) => entry.id));
  const snapshotCountTypeIds = new Set(snapshot.countTypes.map((entry) => entry.id));

  function resolveCategoryRef(id: string): string | undefined {
    if (snapshotCategoryIds.has(id)) return idMap.categories[id];
    return project.categories.some((entry) => entry.id === id) ? id : undefined;
  }

  function resolveCountTypeRef(id: string): string | undefined {
    if (snapshotCountTypeIds.has(id)) return idMap.countTypes[id];
    return project.countTypes.some((entry) => entry.id === id) ? id : undefined;
  }

  function conflict(
    kind: TakeoffTemplateEntityKind,
    snapshotId: string,
    reason: TakeoffTemplateConflictReason,
    label?: string,
    projectId?: string,
  ): void {
    conflicts.push({
      kind,
      snapshotId,
      ...(projectId ? { projectId } : {}),
      ...(label ? { label } : {}),
      reason,
    });
  }

  // Categories and count types: stable id, then category slot key; see
  // applyCategories.ts for the matching and conflict-choice rules.
  const taxonomyPlan = planCategoriesAndCountTypes({
    project,
    categories: snapshot.categories,
    countTypes: snapshot.countTypes,
    freshId: (kind, prefix) => freshId(kind, prefix),
    choiceFor: (kind, snapshotId) => choiceFor(kind, snapshotId),
  });
  reuse.push(...taxonomyPlan.reuse);
  conflicts.push(...taxonomyPlan.conflicts);
  created.categories.push(...taxonomyPlan.createdCategories);
  created.countTypes.push(...taxonomyPlan.createdCountTypes);
  created.categoryUpdates.push(...taxonomyPlan.categoryUpdates);
  created.countTypeUpdates.push(...taxonomyPlan.countTypeUpdates);
  idMap.categories = taxonomyPlan.idMap.categories;
  idMap.countTypes = taxonomyPlan.idMap.countTypes;

  // Fields and field sets: scope+key identity and resolved content; the
  // shared pure rules live in `src/model/fieldApply.ts`.
  const fieldPlan = planFieldsAndSets({
    project,
    fieldDefinitions: snapshot.fieldDefinitions,
    fieldSets: snapshot.fieldSets,
    resolveCategoryRef,
    resolveCountTypeRef,
    freshId: (kind, prefix) => freshId(kind, prefix),
    choiceFor: (kind, snapshotId) => choiceFor(kind, snapshotId),
  });
  reuse.push(...fieldPlan.reuse);
  conflicts.push(...fieldPlan.conflicts);
  created.fieldDefinitions.push(...fieldPlan.createdFieldDefinitions);
  created.fieldSets.push(...fieldPlan.createdFieldSets);
  idMap.fieldDefinitions = fieldPlan.idMap.fieldDefinitions;
  idMap.fieldSets = fieldPlan.idMap.fieldSets;
  const resolveFieldRef = fieldPlan.resolveFieldRef;

  // Schedules: identity is the remapped definition (see applySchedules.ts).
  const schedulePlan = planSchedules({
    project,
    schedules: snapshot.schedules,
    createdFieldDefinitions: created.fieldDefinitions,
    resolveCategoryRef,
    resolveCountTypeRef,
    resolveFieldRef,
    freshScheduleId: () => freshId("schedule", "sched"),
    choiceFor: (snapshotId) => choiceFor("schedule", snapshotId),
    createId,
  });
  reuse.push(...schedulePlan.reuse);
  conflicts.push(...schedulePlan.conflicts);
  created.schedules.push(...schedulePlan.created);
  idMap.schedules = schedulePlan.idMap;

  // Singleton settings: reuse when equal, otherwise propose for confirmation.
  if (snapshot.summary) {
    if (sameContent(snapshot.summary, project.settings.summary)) {
      reuse.push({ kind: "summary", snapshotId: "summary", projectId: "summary" });
    } else {
      created.summary = cloneValue(snapshot.summary);
    }
  }
  if (snapshot.quantity) {
    const resolvedDefault = resolveCategoryRef(snapshot.quantity.defaultCategoryId);
    if (!resolvedDefault) {
      conflict("quantitySettings", "quantitySettings", "unresolved-reference");
    } else {
      const remappedQuantity: QuantitySettings = {
        ...cloneValue(snapshot.quantity),
        defaultCategoryId: resolvedDefault,
      };
      if (sameContent(remappedQuantity, project.settings.quantity)) {
        reuse.push({
          kind: "quantitySettings",
          snapshotId: "quantitySettings",
          projectId: "quantitySettings",
        });
      } else {
        created.quantitySettings = remappedQuantity;
      }
    }
  }

  return { reuse, create: created, conflicts, idMap };
}
