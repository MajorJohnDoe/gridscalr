import type { FieldAppliesTo, FieldDefinition, FieldSet, Project } from "../../../model/types";
import { fieldContent, fieldSetContent, labelEquals } from "./applyContent";
import type {
  TakeoffTemplateConflict,
  TakeoffTemplateConflictChoice,
  TakeoffTemplateReuse,
} from "./applyTypes";
import { cloneValue, sameContent, uniqueLabel } from "./clone";

/**
 * Field and field-set step of the apply plan.
 *
 * A field's identity is its immutable (scope, key): the same key with the
 * same content reuses, a different content is a conflict answered per
 * conflict (`existing` maps to the project field, `create` clones under a
 * fresh id, an auto-unique label and a uniquified key). A same-label field
 * under another key is the same conflict shape. A field set reuses only
 * when its resolved content matches; otherwise it is the same choice.
 * References that resolve neither in the snapshot nor the project stay
 * `unresolved-reference` conflicts with no valid answer.
 */

export interface FieldPlanContext {
  project: Project;
  fieldDefinitions: readonly FieldDefinition[];
  fieldSets: readonly FieldSet[];
  resolveCategoryRef: (id: string) => string | undefined;
  resolveCountTypeRef: (id: string) => string | undefined;
  freshId: (kind: "fieldDefinition" | "fieldSet", prefix: string) => string;
  choiceFor: (
    kind: "fieldDefinition" | "fieldSet",
    snapshotId: string,
  ) => TakeoffTemplateConflictChoice | undefined;
}

export interface FieldPlanResult {
  reuse: TakeoffTemplateReuse[];
  conflicts: TakeoffTemplateConflict[];
  createdFieldDefinitions: FieldDefinition[];
  createdFieldSets: FieldSet[];
  idMap: { fieldDefinitions: Record<string, string>; fieldSets: Record<string, string> };
  resolveFieldRef: (fieldId: string, scope: string) => string | undefined;
}

export function planFieldsAndSets(context: FieldPlanContext): FieldPlanResult {
  const { project } = context;
  const reuse: TakeoffTemplateReuse[] = [];
  const conflicts: TakeoffTemplateConflict[] = [];
  const createdFields: FieldDefinition[] = [];
  const createdSets: FieldSet[] = [];
  const idMap = {
    fieldDefinitions: {} as Record<string, string>,
    fieldSets: {} as Record<string, string>,
  };
  const snapshotFieldIds = new Set(context.fieldDefinitions.map((entry) => entry.id));

  function conflict(
    kind: "fieldDefinition" | "fieldSet",
    snapshotId: string,
    reason: TakeoffTemplateConflict["reason"],
    label: string,
    projectId?: string,
  ): void {
    conflicts.push({
      kind,
      snapshotId,
      ...(projectId ? { projectId } : {}),
      label,
      reason,
    });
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
        const resolved = context.resolveCategoryRef(id);
        if (!resolved) unresolved = true;
        return resolved ?? id;
      });
    }
    if (raw.countTypes?.length) {
      appliesTo.countTypes = raw.countTypes.map((id) => {
        const resolved = context.resolveCountTypeRef(id);
        if (!resolved) unresolved = true;
        return resolved ?? id;
      });
    }
    return { appliesTo: Object.keys(appliesTo).length ? appliesTo : undefined, unresolved };
  }

  function fieldKeyTaken(scope: string, key: string): boolean {
    return (
      project.fieldDefinitions.some((entry) => entry.scope === scope && entry.key === key) ||
      createdFields.some((entry) => entry.scope === scope && entry.key === key)
    );
  }

  function createFieldClone(
    snapshotField: FieldDefinition,
    appliesTo: FieldAppliesTo | undefined,
    forceUnique: boolean,
  ): void {
    const clone = cloneValue(snapshotField);
    clone.id = context.freshId("fieldDefinition", "field");
    if (forceUnique) {
      clone.label = uniqueLabel(
        [
          ...project.fieldDefinitions
            .filter((entry) => entry.scope === snapshotField.scope)
            .map((entry) => entry.label),
          ...createdFields
            .filter((entry) => entry.scope === snapshotField.scope)
            .map((entry) => entry.label),
        ],
        clone.label,
        120,
      );
      let key = clone.key;
      let suffix = 2;
      while (fieldKeyTaken(snapshotField.scope, key)) key = `${snapshotField.key}_${suffix++}`;
      clone.key = key;
    }
    clone.appliesTo = appliesTo;
    createdFields.push(clone);
    idMap.fieldDefinitions[snapshotField.id] = clone.id;
  }

  for (const snapshotField of context.fieldDefinitions) {
    const { appliesTo, unresolved } = remapAppliesTo(snapshotField);
    const byKey = project.fieldDefinitions.find(
      (entry) => entry.scope === snapshotField.scope && entry.key === snapshotField.key,
    );
    const content = fieldContent(snapshotField, appliesTo);
    if (byKey && !unresolved && sameContent(fieldContent(byKey, byKey.appliesTo), content)) {
      reuse.push({ kind: "fieldDefinition", snapshotId: snapshotField.id, projectId: byKey.id });
      idMap.fieldDefinitions[snapshotField.id] = byKey.id;
    } else if (byKey && !unresolved) {
      const choice = context.choiceFor("fieldDefinition", snapshotField.id);
      if (choice === "existing") {
        reuse.push({ kind: "fieldDefinition", snapshotId: snapshotField.id, projectId: byKey.id });
        idMap.fieldDefinitions[snapshotField.id] = byKey.id;
      } else if (choice === "create") {
        createFieldClone(snapshotField, appliesTo, true);
      } else {
        conflict(
          "fieldDefinition",
          snapshotField.id,
          "same-key-different-content",
          snapshotField.label,
          byKey.id,
        );
      }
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
        createdFields.find(
          (entry) =>
            entry.scope === snapshotField.scope && labelEquals(entry.label, snapshotField.label),
        );
      const found = byId ?? byLabel;
      if (found) {
        const choice = context.choiceFor("fieldDefinition", snapshotField.id);
        if (choice === "existing") {
          reuse.push({
            kind: "fieldDefinition",
            snapshotId: snapshotField.id,
            projectId: found.id,
          });
          idMap.fieldDefinitions[snapshotField.id] = found.id;
        } else if (choice === "create") {
          createFieldClone(snapshotField, appliesTo, true);
        } else {
          conflict(
            "fieldDefinition",
            snapshotField.id,
            byId ? "same-id-different-content" : "same-label-different-content",
            snapshotField.label,
            found.id,
          );
        }
      } else {
        createFieldClone(snapshotField, appliesTo, false);
      }
    }
  }

  function resolveFieldRef(fieldId: string, scope: string): string | undefined {
    if (snapshotFieldIds.has(fieldId)) {
      const snapshotField = context.fieldDefinitions.find((entry) => entry.id === fieldId);
      if (!snapshotField || snapshotField.scope !== scope) return undefined;
      return idMap.fieldDefinitions[fieldId];
    }
    const existing = project.fieldDefinitions.find((entry) => entry.id === fieldId);
    return existing && existing.scope === scope ? existing.id : undefined;
  }

  for (const snapshotSet of context.fieldSets) {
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
    const createdByName = createdSets.find(
      (entry) => entry.scope === snapshotSet.scope && labelEquals(entry.name, snapshotSet.name),
    );
    const createSet = (forceUniqueName: boolean): void => {
      const clone = cloneValue(snapshotSet);
      clone.id = context.freshId("fieldSet", "fset");
      if (forceUniqueName) {
        clone.name = uniqueLabel(
          [
            ...project.fieldSets
              .filter((entry) => entry.scope === snapshotSet.scope)
              .map((entry) => entry.name),
            ...createdSets
              .filter((entry) => entry.scope === snapshotSet.scope)
              .map((entry) => entry.name),
          ],
          clone.name,
          120,
        );
      }
      clone.fieldIds = resolvedFieldIds;
      createdSets.push(clone);
      idMap.fieldSets[snapshotSet.id] = clone.id;
    };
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
    } else if (byId || byName || createdByName) {
      const found = byId ?? byName ?? createdByName!;
      const choice = context.choiceFor("fieldSet", snapshotSet.id);
      if (choice === "existing") {
        reuse.push({ kind: "fieldSet", snapshotId: snapshotSet.id, projectId: found.id });
        idMap.fieldSets[snapshotSet.id] = found.id;
      } else if (choice === "create") {
        createSet(true);
      } else {
        conflict(
          "fieldSet",
          snapshotSet.id,
          byId ? "same-id-different-content" : "same-label-different-content",
          snapshotSet.name,
          found.id,
        );
      }
    } else {
      createSet(false);
    }
  }

  return {
    reuse,
    conflicts,
    createdFieldDefinitions: createdFields,
    createdFieldSets: createdSets,
    idMap,
    resolveFieldRef,
  };
}
