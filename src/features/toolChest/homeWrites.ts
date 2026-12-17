import { makeId } from "../../model/ids";
import type { ContentResource, ToolSet } from "../../model/types";
import { store } from "../../state/store";
import type { LocalLibrarySaveFailure } from "./io/localLibrary";
import { getLocalLibraryResources, loadLocalToolSets, mutateLocalLibrary } from "./io/localLibrary";
import { ensureToolChest, projectToolSets } from "./model/apply";
import { addProjectResources } from "./model/homeResources";
import {
  planResourceGc,
  projectResourcesByHash,
  resourceReferenceFailure,
} from "./model/resources";
import type { ToolChestSource } from "./model/sourceFilter";

/**
 * One store mutation or local-library write for a set-list change. Both homes
 * reject malformed or dangling resource references before persisting anything.
 */

export type HomeWriteFailure = LocalLibrarySaveFailure | "project";
export type HomeWriteResult<T> = { ok: true; value: T } | { ok: false; reason: HomeWriteFailure };

export function withHomeSets<T>(
  home: ToolChestSource,
  apply: (sets: ToolSet[]) => T,
  resources: readonly ContentResource[] = [],
): HomeWriteResult<T> {
  if (home === "local") {
    const sets = loadLocalToolSets();
    const value = apply(sets);
    const existing = getLocalLibraryResources();
    const available = [...existing, ...resources];
    const failure = resourceReferenceFailure(sets, available);
    if (failure) return { ok: false, reason: failure };
    const gc = planResourceGc({ sets, resources: available });
    const saved = mutateLocalLibrary({
      sets,
      ...(resources.length ? { addResources: resources } : {}),
      ...(gc.unusedHashes.length ? { removeResourceHashes: gc.unusedHashes } : {}),
    });
    return saved.ok ? { ok: true, value } : { ok: false, reason: saved.reason };
  }
  const project = store.project;
  if (!project) return { ok: false, reason: "project" };
  const existing = structuredClone(projectToolSets(project));
  const value = apply(existing);
  const available = [...projectResourcesByHash(project).values(), ...resources];
  const failure = resourceReferenceFailure(existing, available);
  if (failure) return { ok: false, reason: failure };
  store.mutate((next) => {
    const sets = ensureToolChest(next).sets;
    sets.length = 0;
    sets.push(...structuredClone(existing));
    if (resources.length) addProjectResources(next, resources, () => makeId("img"));
  }, "change");
  return { ok: true, value };
}
