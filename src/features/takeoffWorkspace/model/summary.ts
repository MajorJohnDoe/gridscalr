import type { Project } from "../../../model/types";

/**
 * Pure derived values for the takeoff workspace header and Definitioner rail.
 * Counts come from the project itself; nothing here is persisted or cached.
 */

export interface TakeoffWorkspaceProjectSummary {
  name: string;
  pages: number;
  objects: number;
}

export interface TakeoffWorkspaceDefinitionsCounts {
  objects: { total: number; measured: number; counted: number };
  fields: { total: number; sets: number };
  cards: { builtIn: number; custom: number };
}

export function takeoffWorkspaceProjectSummary(
  project: Pick<Project, "name" | "pages" | "layers"> | null | undefined,
): TakeoffWorkspaceProjectSummary | null {
  if (!project) return null;
  let objects = 0;
  for (const layer of project.layers) objects += layer.items.length;
  return {
    name: project.name,
    pages: project.pages.length,
    objects,
  };
}

export function takeoffWorkspaceDefinitionsCounts(
  project: Pick<
    Project,
    | "categories"
    | "countTypes"
    | "fieldDefinitions"
    | "fieldSets"
    | "settings"
    | "customSummaryCards"
  >,
): TakeoffWorkspaceDefinitionsCounts {
  return {
    objects: {
      total: project.categories.length + project.countTypes.length,
      measured: project.categories.length,
      counted: project.countTypes.length,
    },
    fields: {
      total: project.fieldDefinitions.length,
      sets: project.fieldSets.length,
    },
    cards: {
      builtIn: project.settings.summary.cards.length,
      custom: project.customSummaryCards?.length ?? 0,
    },
  };
}
