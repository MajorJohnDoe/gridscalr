import type { Project } from "../../../model/types";
import type { ScheduleDraft } from "../model";

/**
 * The state a builder section receives. `rebuild` re-renders every section and
 * the preview after a structural change; `refresh` updates only the preview and
 * the problem summary, so typing does not destroy the focused control.
 * `editingColumn` is session UI state (the column whose custom heading input
 * is open), kept here so it survives a rebuild of the columns section.
 */
export interface BuilderContext {
  project: Project;
  draft: ScheduleDraft;
  editingColumn: number | null;
  rebuild: () => void;
  refresh: () => void;
}
