import type { ToolSet } from "../../../../model/types";
import { store } from "../../../../state/store";
import { LOCAL_SET_RESOURCE_MAX_BYTES } from "../../../../model/assets";
import type { ContentResource } from "../../../../model/types";
import { toolSetApproxBytes, toolSetForExport } from "../../io/toolsFile";
import { localLibrarySnapshotView, localStorageBudgetSummary } from "../../io/localLibrary";
import { projectResourcesByHash } from "../../model/resources";
import { budgetUsage, setResourceBytes, totalResourceBytes } from "../../model/storageBudget";
import type { LibraryErrorCode, LibraryStorageKind } from "../../model/libraryPort";
import type { ToolChestSource } from "../../model/sourceFilter";
import type { ManagerContext } from "./context";

/**
 * Real storage view data for the manager's Storage tab. Every figure comes
 * from the current project, the local library snapshot and the shared byte
 * budget helpers; the mockup numbers are never copied here.
 */

export interface ManagerStorageSetRow {
  home: ToolChestSource;
  setId: string;
  name: string;
  icon: string;
  color?: string;
  toolCount: number;
  groupCount: number;
  bytes: number;
}

export interface ManagerStorageData {
  initialized: boolean;
  storage: LibraryStorageKind;
  lastError: LibraryErrorCode | null;
  migrated: boolean;
  localBytes: number;
  localBudgetMax: number;
  localRatio: number;
  localSetCount: number;
  setResourceMaxBytes: number;
  projectBytes: number;
  projectRatio: number;
  projectSetCount: number;
  thumbMaxBytes: number;
  rows: ManagerStorageSetRow[];
  maxRowBytes: number;
}

function storageSetBytes(set: ToolSet, resources: readonly ContentResource[]): number {
  return toolSetApproxBytes(toolSetForExport(set).set) + setResourceBytes(set, resources);
}

function storageRow(
  home: ToolChestSource,
  set: ToolSet,
  resources: readonly ContentResource[],
): ManagerStorageSetRow {
  return {
    home,
    setId: set.id,
    name: set.name,
    icon: set.icon,
    color: set.color,
    toolCount: set.tools.length,
    groupCount: (set.groups ?? []).length,
    bytes: storageSetBytes(set, resources),
  };
}

export function buildManagerStorageData(ctx: ManagerContext): ManagerStorageData {
  const view = localLibrarySnapshotView();
  const summary = localStorageBudgetSummary();
  const projectResources = store.project ? [...projectResourcesByHash(store.project).values()] : [];
  const localResources = view.resources;
  const projectSets = ctx.setsFor("project");
  const localSets = ctx.setsFor("local");
  const projectBytes = totalResourceBytes(projectResources);
  const rows = [
    ...projectSets.map((set) => storageRow("project", set, projectResources)),
    ...localSets.map((set) => storageRow("local", set, localResources)),
  ].sort(
    (left, right) =>
      right.bytes - left.bytes ||
      left.name.localeCompare(right.name, undefined, { sensitivity: "base" }) ||
      left.home.localeCompare(right.home) ||
      left.setId.localeCompare(right.setId),
  );
  return {
    initialized: view.initialized,
    storage: summary.storage,
    lastError: summary.lastError,
    migrated: summary.migrated,
    localBytes: summary.resourceBytes,
    localBudgetMax: summary.resourceBudget.maxBytes,
    localRatio: summary.resourceBudget.ratio,
    localSetCount: localSets.length,
    setResourceMaxBytes: summary.setResourceMaxBytes,
    projectBytes,
    projectRatio: budgetUsage(projectBytes, LOCAL_SET_RESOURCE_MAX_BYTES).ratio,
    projectSetCount: projectSets.length,
    thumbMaxBytes: summary.thumbnailMaxBytes,
    rows,
    maxRowBytes: Math.max(1, ...rows.map((row) => row.bytes)),
  };
}
