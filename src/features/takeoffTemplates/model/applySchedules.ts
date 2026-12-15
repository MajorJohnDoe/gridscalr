import {
  customFieldIdForRef,
  scheduleFieldRefResolves,
  scheduleFieldRefs,
} from "../../../model/schedules";
import type { FieldDefinition, Project, ScheduleDefinition } from "../../../model/types";
import { labelEquals, scheduleContent } from "./applyContent";
import type {
  TakeoffTemplateConflict,
  TakeoffTemplateConflictChoice,
  TakeoffTemplateReuse,
} from "./applyTypes";
import { cloneValue, sameContent, uniqueLabel } from "./clone";

/**
 * Schedule step of the apply plan. Snapshot references are remapped into
 * project id space first (fields, categories, count types); the schedule
 * then reuses only when the remapped definition matches an existing one by
 * id or by name, conflicts on a same-name different definition, and is
 * created with fresh schedule and column ids otherwise. Page and space
 * filter references are external to a template and preserved verbatim.
 * A built-in field reference that resolves for neither source is an
 * unresolved reference, exactly like a dangling custom field.
 */

export interface SchedulePlanContext {
  project: Project;
  schedules: readonly ScheduleDefinition[];
  createdFieldDefinitions: readonly FieldDefinition[];
  resolveCategoryRef: (id: string) => string | undefined;
  resolveCountTypeRef: (id: string) => string | undefined;
  resolveFieldRef: (fieldId: string, scope: string) => string | undefined;
  freshScheduleId: () => string;
  choiceFor?: (snapshotId: string) => TakeoffTemplateConflictChoice | undefined;
  createId: (prefix: string) => string;
}

export interface SchedulePlanResult {
  reuse: TakeoffTemplateReuse[];
  conflicts: TakeoffTemplateConflict[];
  created: ScheduleDefinition[];
  idMap: Record<string, string>;
}

export function planSchedules(context: SchedulePlanContext): SchedulePlanResult {
  const { project } = context;
  const reuse: TakeoffTemplateReuse[] = [];
  const conflicts: TakeoffTemplateConflict[] = [];
  const created: ScheduleDefinition[] = [];
  const idMap: Record<string, string> = {};

  function conflict(
    snapshotId: string,
    label: string,
    reason: TakeoffTemplateConflict["reason"],
    projectId?: string,
  ): void {
    conflicts.push({
      kind: "schedule",
      snapshotId,
      ...(projectId ? { projectId } : {}),
      label,
      reason,
    });
  }

  function createScheduleClone(
    remapped: ScheduleDefinition,
    snapshotId: string,
    forceUniqueName: boolean,
  ): void {
    const clone = cloneValue(remapped);
    clone.id = context.freshScheduleId();
    if (forceUniqueName) {
      clone.name = uniqueLabel(
        [...project.schedules.map((entry) => entry.name), ...created.map((entry) => entry.name)],
        clone.name,
        120,
      );
    }
    const columnIds = new Set<string>();
    clone.columns = clone.columns.map((column) => {
      let candidate = context.createId("col");
      let suffix = 2;
      while (columnIds.has(candidate)) candidate = `${context.createId("col")}_${suffix++}`;
      columnIds.add(candidate);
      return { ...column, id: candidate };
    });
    created.push(clone);
    idMap[snapshotId] = clone.id;
  }

  for (const snapshotSchedule of context.schedules) {
    const remapped: ScheduleDefinition = cloneValue(snapshotSchedule);
    let unresolved = false;
    const expectedScope = remapped.source === "spaces" ? "space" : "measurement";
    const remapRef = (ref: string): string => {
      const fieldId = customFieldIdForRef(ref);
      if (!fieldId) return ref;
      const resolved = context.resolveFieldRef(fieldId, expectedScope);
      if (!resolved) unresolved = true;
      return resolved ? `custom:${resolved}` : ref;
    };
    remapped.columns = remapped.columns.map((column) => ({
      ...column,
      field: remapRef(column.field),
    }));
    if (remapped.groupBy) remapped.groupBy = remapRef(remapped.groupBy);
    if (remapped.sort?.length) {
      remapped.sort = remapped.sort.map((entry) => ({ ...entry, field: remapRef(entry.field) }));
    }
    if (remapped.totals?.length) {
      remapped.totals = remapped.totals.map((entry) => ({
        ...entry,
        field: remapRef(entry.field),
      }));
    }
    if (remapped.filters.categoryIds?.length) {
      remapped.filters = {
        ...remapped.filters,
        categoryIds: remapped.filters.categoryIds.map((id) => {
          const resolved = context.resolveCategoryRef(id);
          if (!resolved) unresolved = true;
          return resolved ?? id;
        }),
      };
    }
    if (remapped.filters.countTypes?.length) {
      remapped.filters = {
        ...remapped.filters,
        countTypes: remapped.filters.countTypes.map((id) => {
          const resolved = context.resolveCountTypeRef(id);
          if (!resolved) unresolved = true;
          return resolved ?? id;
        }),
      };
    }
    if (remapped.filters.custom?.length) {
      remapped.filters = {
        ...remapped.filters,
        custom: remapped.filters.custom.map((entry) => {
          const resolved = context.resolveFieldRef(entry.fieldId, expectedScope);
          if (!resolved) unresolved = true;
          return resolved ? { ...entry, fieldId: resolved } : entry;
        }),
      };
    }
    const availableFields = [...project.fieldDefinitions, ...context.createdFieldDefinitions];
    for (const ref of scheduleFieldRefs(remapped)) {
      if (!scheduleFieldRefResolves(ref, remapped.source, availableFields)) unresolved = true;
    }

    const content = scheduleContent(remapped);
    const byId = project.schedules.find((entry) => entry.id === snapshotSchedule.id);
    const byName = project.schedules.find((entry) =>
      labelEquals(entry.name, snapshotSchedule.name),
    );
    const createdByName = created.find((entry) => labelEquals(entry.name, snapshotSchedule.name));
    if (!unresolved && byId && sameContent(scheduleContent(byId), content)) {
      reuse.push({ kind: "schedule", snapshotId: snapshotSchedule.id, projectId: byId.id });
      idMap[snapshotSchedule.id] = byId.id;
    } else if (!unresolved && !byId && byName && sameContent(scheduleContent(byName), content)) {
      reuse.push({ kind: "schedule", snapshotId: snapshotSchedule.id, projectId: byName.id });
      idMap[snapshotSchedule.id] = byName.id;
    } else if (unresolved) {
      conflict(
        snapshotSchedule.id,
        snapshotSchedule.name,
        "unresolved-reference",
        byId?.id ?? byName?.id,
      );
    } else if (byId || byName || createdByName) {
      const found = byId ?? byName ?? createdByName!;
      const choice = context.choiceFor?.(snapshotSchedule.id);
      if (choice === "existing") {
        reuse.push({ kind: "schedule", snapshotId: snapshotSchedule.id, projectId: found.id });
        idMap[snapshotSchedule.id] = found.id;
      } else if (choice === "create") {
        createScheduleClone(remapped, snapshotSchedule.id, true);
      } else {
        conflict(
          snapshotSchedule.id,
          snapshotSchedule.name,
          byId ? "same-id-different-content" : "same-label-different-content",
          found.id,
        );
      }
    } else {
      createScheduleClone(remapped, snapshotSchedule.id, false);
    }
  }

  return { reuse, conflicts, created, idMap };
}
