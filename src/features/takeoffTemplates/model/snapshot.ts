import { makeId } from "../../../model/ids";
import type { Project, TakeoffTemplate, TakeoffTemplateSnapshot } from "../../../model/types";
import { cloneValue } from "./clone";

/**
 * Snapshot builder: copies selected project definitions by value into a
 * template snapshot. Pure — the project is never mutated, and later edits to
 * the snapshot cannot reach the project (or the other way round).
 *
 * Selection is by stable id only. A definition is copied only when its id is
 * listed; unknown ids are ignored. Collections keep project order regardless
 * of selection order, so the same selection always builds the same snapshot.
 * Summary card settings and the project quantity defaults are included
 * unless explicitly excluded. Card sources ride along as the `summaryRole`
 * values on the copied categories and count types, and per-category waste
 * and rounding ride on the copied categories.
 */

export interface TakeoffTemplateSelection {
  categoryIds?: readonly string[];
  countTypeIds?: readonly string[];
  fieldDefinitionIds?: readonly string[];
  fieldSetIds?: readonly string[];
  scheduleIds?: readonly string[];
  /** Default true. */
  includeSummary?: boolean;
  /** Default true. */
  includeQuantitySettings?: boolean;
}

export interface TakeoffTemplateCreateOptions {
  /** Id factory, mainly so tests can be deterministic. Defaults to `makeId`. */
  createId?: (prefix: string) => string;
}

const NAME_MAX_LENGTH = 120;

function selected<T extends { id: string }>(
  entries: readonly T[],
  ids: readonly string[] | undefined,
): T[] {
  if (!ids?.length) return [];
  const wanted = new Set(ids);
  return entries.filter((entry) => wanted.has(entry.id)).map((entry) => cloneValue(entry));
}

/** Builds a version-1 snapshot from the selected definitions of `project`. */
export function snapshotFromProject(
  project: Project,
  selection: TakeoffTemplateSelection = {},
): TakeoffTemplateSnapshot {
  const snapshot: TakeoffTemplateSnapshot = {
    version: 1,
    categories: selected(project.categories, selection.categoryIds),
    countTypes: selected(project.countTypes, selection.countTypeIds),
    fieldDefinitions: selected(project.fieldDefinitions, selection.fieldDefinitionIds),
    fieldSets: selected(project.fieldSets, selection.fieldSetIds),
    schedules: selected(project.schedules, selection.scheduleIds),
  };
  if (selection.includeSummary !== false && project.settings.summary) {
    snapshot.summary = cloneValue(project.settings.summary);
  }
  if (selection.includeQuantitySettings !== false && project.settings.quantity) {
    snapshot.quantity = cloneValue(project.settings.quantity);
  }
  return snapshot;
}

/** Builds a named template holding a fresh snapshot of `project`. */
export function createTakeoffTemplate(
  project: Project,
  name: string,
  selection: TakeoffTemplateSelection = {},
  options: TakeoffTemplateCreateOptions = {},
): TakeoffTemplate {
  const createId = options.createId ?? makeId;
  return {
    id: createId("takeoffTemplate"),
    name: name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX_LENGTH),
    snapshot: snapshotFromProject(project, selection),
  };
}
