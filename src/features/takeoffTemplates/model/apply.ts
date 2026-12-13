import { isBuiltInCountType } from "../../../model/countTypes";
import { makeId } from "../../../model/ids";
import type {
  FieldAppliesTo,
  FieldDefinition,
  Project,
  QuantitySettings,
  TakeoffTemplate,
} from "../../../model/types";
import {
  categoryContent,
  countTypeContent,
  fieldContent,
  fieldSetContent,
  labelEquals,
} from "./applyContent";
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
import { cloneValue, sameContent } from "./clone";

/**
 * Apply plan: a pure preview of applying a snapshot to a project. Nothing is
 * mutated. Matching never reuses by localized label: category/count type by
 * stable `id`, field by `scope` + `key`, field set by resolved content,
 * schedule by remapped definition. Conflicts never merge silently.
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
  };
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
  const snapshotFieldIds = new Set(snapshot.fieldDefinitions.map((entry) => entry.id));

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

  // Categories: identity is the project-generated id.
  for (const snapshotCategory of snapshot.categories) {
    const byId = project.categories.find((entry) => entry.id === snapshotCategory.id);
    if (byId && sameContent(categoryContent(byId), categoryContent(snapshotCategory))) {
      reuse.push({ kind: "category", snapshotId: snapshotCategory.id, projectId: byId.id });
      idMap.categories[snapshotCategory.id] = byId.id;
    } else if (byId) {
      conflict(
        "category",
        snapshotCategory.id,
        "same-id-different-content",
        snapshotCategory.name,
        byId.id,
      );
    } else {
      const byLabel =
        project.categories.find((entry) => labelEquals(entry.name, snapshotCategory.name)) ??
        created.categories.find((entry) => labelEquals(entry.name, snapshotCategory.name));
      if (byLabel) {
        conflict(
          "category",
          snapshotCategory.id,
          "same-label-different-content",
          snapshotCategory.name,
          byLabel.id,
        );
      } else {
        const clone = cloneValue(snapshotCategory);
        clone.id = freshId("category", "cat");
        created.categories.push(clone);
        idMap.categories[snapshotCategory.id] = clone.id;
      }
    }
  }

  // Count types: identity is the stable id; built-ins keep theirs.
  for (const snapshotType of snapshot.countTypes) {
    const byId = project.countTypes.find((entry) => entry.id === snapshotType.id);
    if (byId && sameContent(countTypeContent(byId), countTypeContent(snapshotType))) {
      reuse.push({ kind: "countType", snapshotId: snapshotType.id, projectId: byId.id });
      idMap.countTypes[snapshotType.id] = byId.id;
    } else if (byId) {
      conflict(
        "countType",
        snapshotType.id,
        "same-id-different-content",
        snapshotType.label,
        byId.id,
      );
    } else {
      const byLabel =
        project.countTypes.find((entry) => labelEquals(entry.label, snapshotType.label)) ??
        created.countTypes.find((entry) => labelEquals(entry.label, snapshotType.label));
      if (byLabel) {
        conflict(
          "countType",
          snapshotType.id,
          "same-label-different-content",
          snapshotType.label,
          byLabel.id,
        );
      } else {
        const clone = cloneValue(snapshotType);
        if (!isBuiltInCountType(snapshotType.id)) clone.id = freshId("countType", "count");
        else used.countType.add(clone.id);
        created.countTypes.push(clone);
        idMap.countTypes[snapshotType.id] = clone.id;
      }
    }
  }

  function remapAppliesTo(field: FieldDefinition): {
    appliesTo: FieldAppliesTo | undefined;
    unresolved: boolean;
  } {
    const raw = field.appliesTo;
    if (!raw) return { appliesTo: undefined, unresolved: false };
    let unresolved = false;
    const appliesTo: FieldAppliesTo = {};
    if (raw.itemKinds?.length) appliesTo.itemKinds = [...raw.itemKinds];
    if (raw.spaceKinds?.length) appliesTo.spaceKinds = [...raw.spaceKinds];
    if (raw.categoryIds?.length) {
      appliesTo.categoryIds = raw.categoryIds.map((id) => {
        const resolved = resolveCategoryRef(id);
        if (!resolved) unresolved = true;
        return resolved ?? id;
      });
    }
    if (raw.countTypes?.length) {
      appliesTo.countTypes = raw.countTypes.map((id) => {
        const resolved = resolveCountTypeRef(id);
        if (!resolved) unresolved = true;
        return resolved ?? id;
      });
    }
    return { appliesTo: Object.keys(appliesTo).length ? appliesTo : undefined, unresolved };
  }

  // Fields: identity is the immutable scope + key.
  for (const snapshotField of snapshot.fieldDefinitions) {
    const { appliesTo, unresolved } = remapAppliesTo(snapshotField);
    const byKey = project.fieldDefinitions.find(
      (entry) => entry.scope === snapshotField.scope && entry.key === snapshotField.key,
    );
    const content = fieldContent(snapshotField, appliesTo);
    if (byKey && !unresolved && sameContent(fieldContent(byKey, byKey.appliesTo), content)) {
      reuse.push({ kind: "fieldDefinition", snapshotId: snapshotField.id, projectId: byKey.id });
      idMap.fieldDefinitions[snapshotField.id] = byKey.id;
    } else if (byKey && !unresolved) {
      conflict(
        "fieldDefinition",
        snapshotField.id,
        "same-key-different-content",
        snapshotField.label,
        byKey.id,
      );
    } else if (unresolved) {
      conflict(
        "fieldDefinition",
        snapshotField.id,
        "unresolved-reference",
        snapshotField.label,
        byKey?.id,
      );
    } else {
      const byId = project.fieldDefinitions.find((entry) => entry.id === snapshotField.id);
      const byLabel =
        project.fieldDefinitions.find(
          (entry) =>
            entry.scope === snapshotField.scope && labelEquals(entry.label, snapshotField.label),
        ) ??
        created.fieldDefinitions.find(
          (entry) =>
            entry.scope === snapshotField.scope && labelEquals(entry.label, snapshotField.label),
        );
      if (byId) {
        conflict(
          "fieldDefinition",
          snapshotField.id,
          "same-id-different-content",
          snapshotField.label,
          byId.id,
        );
      } else if (byLabel) {
        conflict(
          "fieldDefinition",
          snapshotField.id,
          "same-label-different-content",
          snapshotField.label,
          byLabel.id,
        );
      } else {
        const clone = cloneValue(snapshotField);
        clone.id = freshId("fieldDefinition", "field");
        clone.appliesTo = appliesTo;
        created.fieldDefinitions.push(clone);
        idMap.fieldDefinitions[snapshotField.id] = clone.id;
      }
    }
  }

  function resolveFieldRef(fieldId: string, scope: string): string | undefined {
    if (snapshotFieldIds.has(fieldId)) {
      const snapshotField = snapshot.fieldDefinitions.find((entry) => entry.id === fieldId);
      if (!snapshotField || snapshotField.scope !== scope) return undefined;
      return idMap.fieldDefinitions[fieldId];
    }
    const existing = project.fieldDefinitions.find((entry) => entry.id === fieldId);
    return existing && existing.scope === scope ? existing.id : undefined;
  }

  // Field sets: identity is the resolved content.
  for (const snapshotSet of snapshot.fieldSets) {
    let unresolved = false;
    const resolvedFieldIds: string[] = [];
    for (const fieldId of snapshotSet.fieldIds) {
      const resolved = resolveFieldRef(fieldId, snapshotSet.scope);
      if (!resolved) unresolved = true;
      else resolvedFieldIds.push(resolved);
    }
    const content = fieldSetContent(snapshotSet, resolvedFieldIds);
    const byId = project.fieldSets.find((entry) => entry.id === snapshotSet.id);
    const byName = project.fieldSets.find(
      (entry) => entry.scope === snapshotSet.scope && labelEquals(entry.name, snapshotSet.name),
    );
    const createdByName = created.fieldSets.find(
      (entry) => entry.scope === snapshotSet.scope && labelEquals(entry.name, snapshotSet.name),
    );
    if (!unresolved && byId && sameContent(fieldSetContent(byId, byId.fieldIds), content)) {
      reuse.push({ kind: "fieldSet", snapshotId: snapshotSet.id, projectId: byId.id });
      idMap.fieldSets[snapshotSet.id] = byId.id;
    } else if (
      !unresolved &&
      !byId &&
      byName &&
      sameContent(fieldSetContent(byName, byName.fieldIds), content)
    ) {
      reuse.push({ kind: "fieldSet", snapshotId: snapshotSet.id, projectId: byName.id });
      idMap.fieldSets[snapshotSet.id] = byName.id;
    } else if (unresolved) {
      conflict(
        "fieldSet",
        snapshotSet.id,
        "unresolved-reference",
        snapshotSet.name,
        byId?.id ?? byName?.id,
      );
    } else if (byId) {
      conflict("fieldSet", snapshotSet.id, "same-id-different-content", snapshotSet.name, byId.id);
    } else if (byName || createdByName) {
      const found = byName ?? createdByName!;
      conflict(
        "fieldSet",
        snapshotSet.id,
        "same-label-different-content",
        snapshotSet.name,
        found.id,
      );
    } else {
      const clone = cloneValue(snapshotSet);
      clone.id = freshId("fieldSet", "fset");
      clone.fieldIds = resolvedFieldIds;
      created.fieldSets.push(clone);
      idMap.fieldSets[snapshotSet.id] = clone.id;
    }
  }

  // Schedules: identity is the remapped definition (see applySchedules.ts).
  const schedulePlan = planSchedules({
    project,
    schedules: snapshot.schedules,
    createdFieldDefinitions: created.fieldDefinitions,
    resolveCategoryRef,
    resolveCountTypeRef,
    resolveFieldRef,
    freshScheduleId: () => freshId("schedule", "sched"),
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
