import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import type { ContentResource, MarkupItem } from "../../model/types";
import { store } from "../../state/store";
import { addToolToSet, findToolSet, updateToolInSet, upsertToolSet } from "./model/apply";
import {
  buildImageToolFromItem,
  buildImageToolFromResource,
  findProjectAssetForResource,
} from "./model/imageTool";
import { resourcesByHash } from "./model/resources";
import { createToolSet } from "./model/set";
import type { ToolChestSource } from "./model/sourceFilter";
import {
  ingestImageToolInput,
  resourceFromImageAsset,
  type ImageToolInput,
} from "./io/imageToolIntake";
import {
  getLocalLibraryResources,
  initializeLocalLibrary,
  localLibrarySnapshotView,
} from "./io/localLibrary";
import {
  nowIso,
  reportToolChestWriteFailure,
  selectToolChestSet,
  setsForHome,
  toolChestWriteFailureMessage,
  withHomeSets,
} from "./state";

/**
 * Phase 2B image-tool controller: content-addressed intake into a set,
 * saving/updating a selected image item as an image tool across homes, and
 * the per-file outcome list for drop and picker results. UI feedback lives in
 * `ui/imageToolDialog.ts`; writes go through `withHomeSets` (one undo step in
 * the project, one app-local write on this computer).
 */

export type ImageToolAddStatus = "added" | "reused" | "rejected";

export interface ImageToolAddResult {
  name: string;
  status: ImageToolAddStatus;
  message: string;
  toolId?: string;
}

export interface SaveImageToolRequest {
  name: string;
  homes: ToolChestSource[];
  setIds: Partial<Record<ToolChestSource, string>>;
  newSetName?: string;
}

function rejection(name: string, message: string): ImageToolAddResult {
  return { name, status: "rejected", message };
}

function intakeRejection(name: string, code: string, message: string): ImageToolAddResult {
  if (code === "unsupported") {
    return rejection(name, t("toolChest.image.rejectedUnsupported"));
  }
  if (code === "tooLarge") {
    return rejection(name, message || t("toolChest.image.rejectedTooLarge"));
  }
  return rejection(name, t("toolChest.image.rejectedCorrupt"));
}

async function ensureLocalReady(home: ToolChestSource): Promise<void> {
  if (home !== "local" || localLibrarySnapshotView().initialized) return;
  await initializeLocalLibrary();
}

/** Adds each dropped/picked file to one set, returning one result per file. */
export async function addImageFilesToSet(
  home: ToolChestSource,
  setId: string,
  inputs: readonly ImageToolInput[],
): Promise<ImageToolAddResult[]> {
  if (!inputs.length) return [];
  if (home === "project") {
    if (!store.project) {
      return inputs.map((input) => rejection(input.name, t("toolChest.projectRequired")));
    }
    if (store.readOnly) {
      return inputs.map((input) => rejection(input.name, t("viewOnly.disabled")));
    }
  }
  const set = findToolSet(setsForHome(home), setId);
  if (!set) return [];
  await ensureLocalReady(home);
  const results: ImageToolAddResult[] = [];
  for (const input of inputs) {
    const name = input.name.trim() || t("toolChest.image.defaultName");
    const ingested = await ingestImageToolInput({ ...input, name });
    if (!ingested.ok) {
      results.push(intakeRejection(input.name || name, ingested.code, ingested.message));
      continue;
    }
    const now = nowIso();
    const tool = buildImageToolFromResource(ingested.resource, {
      id: makeId("tool"),
      name,
      now,
    });
    if (!tool) {
      results.push(intakeRejection(name, "corrupt", ""));
      continue;
    }
    const reused =
      home === "project"
        ? Boolean(findProjectAssetForResource(store.project?.assets, ingested.resource))
        : resourcesByHash(getLocalLibraryResources()).has(ingested.resource.sha256);
    const written = withHomeSets(home, (sets) => addToolToSet(sets, setId, tool, now), [
      ingested.resource,
    ]);
    if (!written.ok) {
      results.push(rejection(name, toolChestWriteFailureMessage(written.reason)));
      continue;
    }
    if (!written.value) {
      results.push(rejection(name, t("toolChest.noSets")));
      continue;
    }
    results.push({
      name,
      status: reused ? "reused" : "added",
      message: t(reused ? "toolChest.image.resultReused" : "toolChest.image.resultAdded", {
        name,
      }),
      toolId: tool.id,
    });
  }
  return results;
}

interface SelectedImageResource {
  item: MarkupItem;
  resource: ContentResource;
}

async function selectedImageResource(): Promise<SelectedImageResource | null> {
  const project = store.project;
  const selection = store.primarySelection;
  if (!project || !selection) return null;
  const item = project.layers
    .find((layer) => layer.id === selection.layerId)
    ?.items.find((entry) => entry.id === selection.itemId);
  if (!item || item.kind !== "image" || !item.image) return null;
  const asset = project.assets[item.image.assetId];
  if (!asset) return null;
  const resource = await resourceFromImageAsset(asset);
  return resource ? { item, resource } : null;
}

/**
 * Saves a selected image item as an image tool in one or both homes. The
 * source item is never mutated; each home gets an independent copy and the
 * referenced resource is added/reused in the same write.
 */
export async function saveImageSelectionAsTool(
  request: SaveImageToolRequest,
): Promise<Partial<Record<ToolChestSource, string>> | null> {
  const project = store.project;
  if (!project || store.readOnly) return null;
  const selected = await selectedImageResource();
  if (!selected) return null;
  const created: Partial<Record<ToolChestSource, string>> = {};
  for (const home of request.homes) {
    await ensureLocalReady(home);
    const now = nowIso();
    const tool = buildImageToolFromItem(selected.item, selected.resource, {
      id: makeId("tool"),
      name: request.name,
      now,
    });
    if (!tool) return null;
    let createdSetId: string | undefined;
    const written = withHomeSets(
      home,
      (sets) => {
        let setId = request.setIds[home];
        if (!setId || !findToolSet(sets, setId)) {
          const set = createToolSet(
            { id: makeId("toolset"), name: request.newSetName ?? request.name, now },
            sets.length,
          );
          upsertToolSet(sets, set);
          setId = set.id;
          createdSetId = set.id;
        }
        return addToolToSet(sets, setId, tool, now);
      },
      [selected.resource],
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

/** Rebuilds one existing image tool from the current image selection. */
export async function updateImageToolFromSelection(
  home: ToolChestSource,
  setId: string,
  toolId: string,
): Promise<boolean> {
  if (!store.project || store.readOnly) return false;
  await ensureLocalReady(home);
  const existing = findToolSet(setsForHome(home), setId)?.tools.find(
    (entry) => entry.id === toolId,
  );
  if (!existing || existing.type !== "image") return false;
  const selected = await selectedImageResource();
  if (!selected) return false;
  const now = nowIso();
  const rebuilt = buildImageToolFromItem(selected.item, selected.resource, {
    id: toolId,
    name: existing.name,
    now,
  });
  if (!rebuilt) return false;
  rebuilt.tags = [...existing.tags];
  rebuilt.favorite = existing.favorite;
  const written = withHomeSets(home, (sets) => updateToolInSet(sets, setId, rebuilt, now), [
    selected.resource,
  ]);
  if (!written.ok) {
    reportToolChestWriteFailure(written.reason);
    return false;
  }
  return written.value;
}

/** True when the selected image item has an asset that an image tool can reference. */
export function selectedImageCanBecomeTool(): boolean {
  const project = store.project;
  const selection = store.primarySelection;
  if (!project || !selection) return false;
  const item = project.layers
    .find((layer) => layer.id === selection.layerId)
    ?.items.find((entry) => entry.id === selection.itemId);
  if (!item || item.kind !== "image" || !item.image) return false;
  const asset = project.assets[item.image.assetId];
  return Boolean(asset && asset.mime !== "image/svg+xml");
}
