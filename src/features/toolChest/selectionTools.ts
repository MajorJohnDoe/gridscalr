import { makeId } from "../../model/ids";
import { normalizeSha256, type AssetKind } from "../../model/assets";
import type { ContentResource, Project, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { findLocalImageResource } from "./io/localResourceLookup";
import { initializeLocalLibrary, localLibrarySnapshotView } from "./io/localLibrary";
import { addToolToSet, findToolSet, upsertToolSet } from "./model/apply";
import { isUsableImageResource } from "./model/imageTool";
import { projectResourcesByHash } from "./model/resources";
import {
  analyzeSelectionComposition,
  buildSelectionTool,
  selectionSnapshotResourceRefs,
  selectionToolSummary,
} from "./model/selectionTool";
import { createToolSet } from "./model/set";
import type { ToolChestSource } from "./model/sourceFilter";
import { isUsableSvgResource } from "./model/svgTool";
import { nowIso, reportToolChestWriteFailure, selectToolChestSet, withHomeSets } from "./state";

/**
 * Phase 2E selection/composition tool controller: save a validated multi-
 * selection across homes (one project undo step, one confirmed local write,
 * independent copies) with referenced resources added/deduped in the same
 * write, and resolve resources against the tool's owning home for placement.
 */

export interface SaveSelectionToolRequest {
  name: string;
  /** One home, or both (two independent copies). */
  homes: ToolChestSource[];
  /** Existing set per home, or absent to create a new set from `newSetName`. */
  setIds: Partial<Record<ToolChestSource, string>>;
  newSetName?: string;
}

async function ensureLocalReady(home: ToolChestSource): Promise<void> {
  if (home !== "local" || localLibrarySnapshotView().initialized) return;
  await initializeLocalLibrary();
}

function usable(resource: ContentResource | null | undefined, kind: AssetKind): boolean {
  if (!resource || resource.kind !== kind) return false;
  if (!normalizeSha256(resource.sha256)) return false;
  return kind === "svg" ? isUsableSvgResource(resource) : isUsableImageResource(resource);
}

export function projectSelectionResource(
  project: Project | null,
  assetHash: string,
  assetKind: AssetKind,
): ContentResource | null {
  if (!project) return null;
  const resource = projectResourcesByHash(project).get(assetHash);
  return usable(resource, assetKind) ? (resource ?? null) : null;
}

export function localSelectionResource(
  assetHash: string,
  assetKind: AssetKind,
): ContentResource | null {
  const resource = findLocalImageResource(assetHash, assetKind);
  return usable(resource, assetKind) ? resource : null;
}

/** Resolves a selection tool resource in its owning home. */
export function resolveSelectionToolResource(
  tool: ToolChestTool,
  home: ToolChestSource,
  assetHash: string,
  assetKind: AssetKind,
  project: Project | null = store.project,
): ContentResource | null {
  if (tool.type !== "selection") return null;
  return home === "project"
    ? projectSelectionResource(project, assetHash, assetKind)
    : localSelectionResource(assetHash, assetKind);
}

/** True when a valid selection tool references a resource missing from its home. */
export function selectionToolResourceMissing(
  tool: ToolChestTool,
  home: ToolChestSource,
  project: Project | null = store.project,
): boolean {
  if (tool.type !== "selection" || !selectionToolSummary(tool)) return false;
  const snapshot = tool.payload?.selection;
  if (!snapshot) return false;
  return selectionSnapshotResourceRefs(snapshot).some(
    (ref) => !resolveSelectionToolResource(tool, home, ref.assetHash, ref.assetKind, project),
  );
}

/**
 * Saves the current multi-selection as a copy-only selection tool into one or
 * both homes. The source selection is never mutated; every home gets an
 * independent snapshot copy and the referenced resources are added/deduped in
 * the same write. View-only sessions can save to This computer but never write
 * to the project.
 */
export async function saveCompositionAsTool(
  request: SaveSelectionToolRequest,
): Promise<Partial<Record<ToolChestSource, string>> | null> {
  const project = store.project;
  const name = request.name.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!project || !name) return null;
  const analysis = analyzeSelectionComposition(project, store.ui.selection);
  if (!analysis.ok) return null;
  const created: Partial<Record<ToolChestSource, string>> = {};
  const handled = new Set<ToolChestSource>();
  for (const home of request.homes) {
    if (handled.has(home)) continue;
    handled.add(home);
    if (home === "project" && store.readOnly) continue;
    await ensureLocalReady(home);
    const now = nowIso();
    const tool = buildSelectionTool(structuredClone(analysis.composition.snapshot), {
      id: makeId("tool"),
      name,
      now,
    });
    if (!tool) continue;
    let createdSetId: string | undefined;
    const written = withHomeSets(
      home,
      (sets) => {
        let setId = request.setIds[home];
        if (!setId || !findToolSet(sets, setId)) {
          const set = createToolSet(
            { id: makeId("toolset"), name: request.newSetName?.trim().slice(0, 80) || name, now },
            sets.length,
          );
          upsertToolSet(sets, set);
          setId = set.id;
          createdSetId = set.id;
        }
        return addToolToSet(sets, setId, tool, now);
      },
      analysis.composition.resources,
    );
    if (!written.ok) {
      reportToolChestWriteFailure(written.reason);
      continue;
    }
    if (written.value) {
      created[home] = tool.id;
      if (createdSetId) selectToolChestSet({ kind: "set", source: home, setId: createdSetId });
    }
  }
  return Object.keys(created).length ? created : null;
}
