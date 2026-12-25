import type { Project } from "../../../model/types";

/**
 * Pure derived values for the takeoff workspace header. Counts come from the
 * project itself; nothing here is persisted or cached.
 */

export interface TakeoffWorkspaceProjectSummary {
  name: string;
  pages: number;
  objects: number;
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
