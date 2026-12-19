import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import type { ContentResource, MarkupItem, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { addToolToSet, findToolSet, updateToolInSet, upsertToolSet } from "./model/apply";
import { preserveToolGroupMembership } from "./model/groups";
import {
  buildImageToolFromItem,
  buildImageToolFromResource,
  findProjectAssetForResource,
} from "./model/imageTool";
import { createToolSet } from "./model/set";
import type { ToolChestSource } from "./model/sourceFilter";
import {
  ingestImageToolInput,
  resourceFromImageAsset,
  type ImageToolInput,
} from "./io/imageToolIntake";
import { localImageResourceExists } from "./io/localResourceLookup";
import { initializeLocalLibrary, localLibrarySnapshotView } from "./io/localLibrary";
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

interface AcceptedImageFile {
  index: number;
  name: string;
  tool: ToolChestTool;
  resource: ContentResource;
  reused: boolean;
}

/**
 * Adds each dropped/picked file to one set, returning one result per file.
 * Intake and validation run first; every accepted tool and newly needed
 * resource is then committed in one write (one project undo step or one local
 * library mutation). If that write fails, every accepted file reports the
 * same failure rather than a partial success.
 */
export async function addImageFilesToSet(
  home: ToolChestSource,
  setId: string,
  inputs: readonly ImageToolInput[],
  options: { groupId?: string } = {},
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
  const results = new Array<ImageToolAddResult | undefined>(inputs.length);
  const accepted: AcceptedImageFile[] = [];
  const seenHashes = new Set<string>();
  const uniqueResources = new Map<string, ContentResource>();
  for (const [index, input] of inputs.entries()) {
    const name = input.name.trim() || t("toolChest.image.defaultName");
    const ingested = await ingestImageToolInput({ ...input, name });
    if (!ingested.ok) {
      results[index] = intakeRejection(input.name || name, ingested.code, ingested.message);
      continue;
    }
    const now = nowIso();
    const tool = buildImageToolFromResource(ingested.resource, {
      id: makeId("tool"),
      name,
      now,
    });
    if (!tool) {
      results[index] = intakeRejection(name, "corrupt", "");
      continue;
    }
    const hash = ingested.resource.sha256;
    const existed =
      home === "project"
        ? Boolean(findProjectAssetForResource(store.project?.assets, ingested.resource))
        : localImageResourceExists(hash, ingested.resource.kind);
    const reused = existed || seenHashes.has(hash);
    seenHashes.add(hash);
    uniqueResources.set(hash, ingested.resource);
    accepted.push({ index, name, tool, resource: ingested.resource, reused });
  }
  if (accepted.length) {
    const currentSet = findToolSet(setsForHome(home), setId);
    if (!currentSet) {
      for (const item of accepted) {
        results[item.index] = rejection(item.name, t("toolChest.noSets"));
      }
    } else {
      const now = nowIso();
      const written = withHomeSets(
        home,
        (sets) => {
          const target = findToolSet(sets, setId);
          const groupId =
            options.groupId && target?.groups?.some((group) => group.id === options.groupId)
              ? options.groupId
              : undefined;
          let added = true;
          for (const item of accepted) {
            if (groupId) item.tool.groupId = groupId;
            else delete item.tool.groupId;
            if (!addToolToSet(sets, setId, item.tool, now)) added = false;
          }
          return added;
        },
        [...uniqueResources.values()],
      );
      if (!written.ok) {
        const message = toolChestWriteFailureMessage(written.reason);
        for (const item of accepted) {
          results[item.index] = rejection(item.name, message);
        }
      } else if (!written.value) {
        for (const item of accepted) {
          results[item.index] = rejection(item.name, t("toolChest.noSets"));
        }
      } else {
        for (const item of accepted) {
          results[item.index] = {
            name: item.name,
            status: item.reused ? "reused" : "added",
            message: t(
              item.reused ? "toolChest.image.resultReused" : "toolChest.image.resultAdded",
              { name: item.name },
            ),
            toolId: item.tool.id,
          };
        }
      }
    }
  }
  return results.map(
    (result, index) =>
      result ?? rejection(inputs[index].name, t("toolChest.image.rejectedCorrupt")),
  );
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
  const set = findToolSet(setsForHome(home), setId);
  const existing = set?.tools.find((entry) => entry.id === toolId);
  if (!set || !existing || existing.type !== "image") return false;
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
  preserveToolGroupMembership(rebuilt, existing, set);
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
  return Boolean(
    asset && asset.kind !== "rawSvg" && asset.kind !== "svg" && asset.mime !== "image/svg+xml",
  );
}
