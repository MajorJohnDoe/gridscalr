import type { Project } from "../../model/types";
import { store } from "../../state/store";
import type { TakeoffWorkspaceTarget } from "./model/navigation";
import { definitionerCardExists, selectTakeoffWorkspaceDefinitionsCard } from "./model/cards";
import {
  definitionerFieldExists,
  definitionerObjectExists,
  selectTakeoffWorkspaceDefinitionsField,
  selectTakeoffWorkspaceDefinitionsObject,
} from "./model/fields";
import {
  selectTakeoffWorkspaceSchedule,
  setTakeoffWorkspaceDefinitionsFieldsFilter,
  setTakeoffWorkspaceDefinitionsFilter,
} from "./model/session";
import type { TakeoffWorkspaceSessionState } from "./model/session";
import type { TakeoffFieldsFilter, TakeoffObjectsFilter } from "./model/sessionFields";

/**
 * Controller-side Definitioner session handlers. Filters and row selection are
 * session-only: updating them never writes project data and never remounts the
 * section, so search and row focus stay in place.
 */

export interface TakeoffDefinitionsHandlerDeps {
  syncState: () => void;
  getState: () => TakeoffWorkspaceSessionState;
  setState: (state: TakeoffWorkspaceSessionState) => void;
  isDisposed?: () => boolean;
}

/** Applies a deep-link target's schedule/object/field selection by stable id. */
export function applyTakeoffTargetSelection(
  state: TakeoffWorkspaceSessionState,
  target: TakeoffWorkspaceTarget | null,
  project: Project | null,
): TakeoffWorkspaceSessionState {
  const focusId = target?.focusId;
  if (!target || !focusId || !project) return state;
  if (target.view === "schedules") {
    return project.schedules.some((schedule) => schedule.id === focusId)
      ? selectTakeoffWorkspaceSchedule(state, focusId)
      : state;
  }
  if (target.view === "definitions" && target.section === "objects") {
    return definitionerObjectExists(project, focusId)
      ? selectTakeoffWorkspaceDefinitionsObject(state, focusId)
      : state;
  }
  if (target.view === "definitions" && target.section === "fields") {
    return definitionerFieldExists(project, focusId)
      ? selectTakeoffWorkspaceDefinitionsField(state, focusId)
      : state;
  }
  if (target.view === "definitions" && target.section === "cards") {
    return definitionerCardExists(project, focusId)
      ? selectTakeoffWorkspaceDefinitionsCard(state, focusId)
      : state;
  }
  return state;
}

export function createTakeoffDefinitionsShellHandlers(deps: TakeoffDefinitionsHandlerDeps) {
  return {
    onDefinitionsObjectsFilterChange: (filter: TakeoffObjectsFilter): void => {
      if (deps.isDisposed?.() || !store.project) return;
      deps.syncState();
      deps.setState(setTakeoffWorkspaceDefinitionsFilter(deps.getState(), filter));
    },
    onDefinitionsFieldsFilterChange: (filter: TakeoffFieldsFilter): void => {
      if (deps.isDisposed?.() || !store.project) return;
      deps.syncState();
      deps.setState(setTakeoffWorkspaceDefinitionsFieldsFilter(deps.getState(), filter));
    },
    onDefinitionsObjectSelectionChange: (id: string | null): void => {
      if (deps.isDisposed?.() || !store.project) return;
      deps.syncState();
      deps.setState(selectTakeoffWorkspaceDefinitionsObject(deps.getState(), id));
    },
    onDefinitionsFieldSelectionChange: (id: string | null): void => {
      if (deps.isDisposed?.() || !store.project) return;
      deps.syncState();
      deps.setState(selectTakeoffWorkspaceDefinitionsField(deps.getState(), id));
    },
    onDefinitionsCardSelectionChange: (id: string | null): void => {
      if (deps.isDisposed?.() || !store.project) return;
      deps.syncState();
      deps.setState(selectTakeoffWorkspaceDefinitionsCard(deps.getState(), id));
    },
  };
}
