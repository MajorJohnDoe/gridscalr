import type { ContentResource, ToolSet } from "../../model/types";
import { makeId } from "../../model/ids";
import { store } from "../../state/store";
import {
  copySetPlan,
  findCopyConflict,
  resolveConflictName,
  type CopyConflictChoice,
} from "./model/copyPlan";
import { resourcesForImportedSets, resourcesForSetInHome } from "./model/homeResources";
import { collectSetAssetHashes, resourcesForHashes } from "./model/resources";
import type { ToolChestSource } from "./model/sourceFilter";
import { getLocalLibraryResources } from "./io/localLibrary";
import { nowIso, reportToolChestWriteFailure, setsForHome, withHomeSets } from "./state";

/**
 * Resource-aware exchange and copy plumbing for the Tool Chest (ADR 0019).
 * Split from `flows.ts` and `state.ts` so those files stay within the 400-line
 * budget: cross-home copies and imports bring referenced content-addressed
 * resources into the target home with dedup, while v1 resource-free sets keep
 * their old behaviour unchanged.
 */

/** Resources referenced by a set in its home, ready for a v2 export or copy. */
export function resourcesForExport(home: ToolChestSource, set: ToolSet): ContentResource[] {
  return resourcesForSetInHome(home, set, store.project, getLocalLibraryResources());
}

export interface ResourcePreviewSummary {
  count: number;
  bytes: number;
}

/** Preview counts for resources referenced by a set (missing ones are not counted). */
export function resourcePreviewSummary(
  set: ToolSet,
  resources: readonly ContentResource[],
): ResourcePreviewSummary {
  const referenced = resourcesForHashes(collectSetAssetHashes(set), resources);
  return {
    count: referenced.length,
    bytes: referenced.reduce((total, resource) => total + Math.max(0, resource.byteSize), 0),
  };
}

export function importedResourceSummary(
  resources: readonly ContentResource[],
): ResourcePreviewSummary {
  return {
    count: resources.length,
    bytes: resources.reduce((total, resource) => total + Math.max(0, resource.byteSize), 0),
  };
}

/**
 * Plans and applies an imported set list into one home in a single write, so
 * a multi-set `.gridscalr-tools` import is one project undo step (and one
 * local-library save). Conflicts inside the target home resolve against the
 * simulated target list deterministically. Referenced resources are merged by
 * content hash in the same write; v1/resource-free imports pass none.
 */
export function applyImportedSets(
  toHome: ToolChestSource,
  importedSets: readonly ToolSet[],
  choice: CopyConflictChoice,
  exportedAt: string,
  sourceHome: "project" | "local" = "local",
  resources: readonly ContentResource[] = [],
): ToolSet[] {
  if (!importedSets.length) return [];
  const working = setsForHome(toHome).map((set) => structuredClone(set));
  const plans: ToolSet[] = [];
  const now = nowIso();
  for (const imported of importedSets) {
    const plan = copySetPlan(imported, {
      fromStore: sourceHome,
      newSetId: makeId("toolset"),
      createId: (prefix) => makeId(prefix),
      now,
      exportedAt: exportedAt || undefined,
    });
    const conflict = findCopyConflict(plan.set, working);
    if (conflict) {
      if (choice === "skip") continue;
      if (choice === "replace") {
        plan.set.id = conflict.existing.id;
        plan.set.name = conflict.existing.name;
      } else {
        plan.set.name = resolveConflictName(plan.set.name, working, "copy");
      }
    }
    const replaced = working.findIndex((entry) => entry.id === plan.set.id);
    if (replaced >= 0) working[replaced] = structuredClone(plan.set);
    else working.push(structuredClone(plan.set));
    plans.push(plan.set);
  }
  if (!plans.length) return [];
  const neededResources = resourcesForImportedSets(plans, resources);
  const result = withHomeSets(
    toHome,
    (sets) => {
      for (const plan of plans) {
        const index = sets.findIndex((entry) => entry.id === plan.id);
        if (index >= 0) sets[index] = plan;
        else sets.push(plan);
      }
      return plans;
    },
    neededResources,
  );
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return [];
  }
  return result.value;
}
