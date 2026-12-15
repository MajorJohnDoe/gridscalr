import type { Project, TakeoffTemplate } from "../../../model/types";
import { cloneValue } from "./clone";

/**
 * Pure save-as-template planning: where a snapshot of the current takeoff
 * definitions would land (project, app library, or both) and what already
 * owns the chosen name. A same-name entry in a destination is an explicit
 * replace of that entry (keeping its stable id), never a silent overwrite
 * and never a second template with the same name. The caller owns the
 * confirmation question and the write; this module only decides.
 */

export type TakeoffTemplateDestination = "project" | "library" | "both";

export type SaveAsDestinationAction =
  { action: "none" } | { action: "create" } | { action: "replace"; templateId: string };

export interface SaveAsTemplatePlan {
  project: SaveAsDestinationAction;
  library: SaveAsDestinationAction;
}

function actionFor(
  templates: readonly TakeoffTemplate[] | undefined,
  name: string,
  enabled: boolean,
): SaveAsDestinationAction {
  if (!enabled) return { action: "none" };
  const existing = (templates ?? []).find(
    (entry) => entry.name.toLowerCase() === name.toLowerCase(),
  );
  return existing ? { action: "replace", templateId: existing.id } : { action: "create" };
}

/** The destination actions for saving `name` from `project` and `library`. */
export function planSaveAsTemplate(
  project: Pick<Project, "takeoffTemplates">,
  library: readonly TakeoffTemplate[],
  name: string,
  destination: TakeoffTemplateDestination,
): SaveAsTemplatePlan {
  const trimmed = name.trim();
  return {
    project: actionFor(project.takeoffTemplates, trimmed, destination !== "library"),
    library: actionFor(library, trimmed, destination !== "project"),
  };
}

/**
 * Writes a saved template into the project in one pass (the caller wraps it
 * in one store mutation): appends it, or replaces the snapshot and name of
 * the entry `replaceId` names while keeping that entry's stable id.
 */
export function storeTemplateInProject(
  project: Project,
  template: TakeoffTemplate,
  replaceId?: string,
): void {
  project.takeoffTemplates ??= [];
  const copy = cloneValue(template);
  if (replaceId) {
    const index = project.takeoffTemplates.findIndex((entry) => entry.id === replaceId);
    if (index >= 0) {
      project.takeoffTemplates[index] = { ...copy, id: replaceId };
      return;
    }
  }
  project.takeoffTemplates.push(copy);
}
