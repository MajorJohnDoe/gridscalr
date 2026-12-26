import { store } from "../../state/store";
import {
  setTakeoffWorkspaceDefinitionsFieldsFilter,
  setTakeoffWorkspaceDefinitionsFilter,
} from "./model/session";
import type { TakeoffWorkspaceSessionState } from "./model/session";
import type { TakeoffFieldsFilter, TakeoffObjectsFilter } from "./model/sessionFields";

/**
 * Controller-side Definitioner session handlers. Filters are session-only:
 * updating them never writes project data and never remounts the section, so
 * search focus stays in place while the workspace session keeps the values.
 */

export interface TakeoffDefinitionsHandlerDeps {
  syncState: () => void;
  getState: () => TakeoffWorkspaceSessionState;
  setState: (state: TakeoffWorkspaceSessionState) => void;
  isDisposed?: () => boolean;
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
  };
}
