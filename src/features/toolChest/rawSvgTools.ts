import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import type { ContentResource, MarkupItem, ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { addToolToSet, findToolSet, updateToolInSet, upsertToolSet } from "./model/apply";
import { preserveToolGroupMembership } from "./model/groups";
import { createToolSet } from "./model/set";
import type { ToolChestSource } from "./model/sourceFilter";
import {
  buildRawSvgToolFromItem,
  buildRawSvgToolFromResource,
  rawSvgResourceFromAsset,
  rawSvgToolResourceRef,
  type RawSvgFallbackCandidate,
} from "./model/rawSvgTool";
import { ingestRawSvgToolInput, type RawSvgPreviewRenderer } from "./io/rawSvgToolIntake";
import { assetContentHash } from "./io/resourceHash";
import { localImageResourceExists } from "./io/localResourceLookup";
import { initializeLocalLibrary, localLibrarySnapshotView } from "./io/localLibrary";
import { projectHasRawSvgAsset } from "./rawSvgResources";
import { rawSvgRejectionMessage } from "./svgRejection";
import type { SaveSvgToolRequest, SvgToolAddResult } from "./svgTools";
import {
  nowIso,
  reportToolChestWriteFailure,
  selectToolChestSet,
  setsForHome,
  toolChestWriteFailureMessage,
  withHomeSets,
} from "./state";

/**
 * Explicit raw SVG fallback tool controller (ADR 0021, Phase 4). Adds
 * confirmed candidates to one project/local set (one undo step or one library
 * write), saves/updates a placed rawSvg item as a tool across homes and keeps
 * duplicate content-addressed source bytes shared. Nothing here is automatic
 * and no raw markup is parsed or rendered in JS.
 */

function rejection(name: string, code: string, detail?: string): SvgToolAddResult {
  return {
    name,
    status: "rejected",
    message: rawSvgRejectionMessage(code, detail),
    code,
    ...(detail ? { detail } : {}),
  };
}

async function ensureLocalReady(home: ToolChestSource): Promise<void> {
  if (home !== "local" || localLibrarySnapshotView().initialized) return;
  await initializeLocalLibrary();
}

interface AcceptedRawFile {
  index: number;
  name: string;
  tool: ToolChestTool;
  resource: ContentResource;
  previewPng: Uint8Array;
  previewColor: string;
  reused: boolean;
}

export interface RawSvgToolAddOptions {
  /** Optional target subgroup inside the set. */
  groupId?: string;
  /** True once the confirmation dialog was dismissed; aborts before any write. */
  isCancelled?: () => boolean;
  /** Resolved preview colour; defaults to the Phase 3 preview #7aa2f7. */
  previewColor?: string;
  /** Injectable preview renderer (tests); defaults to the shared controller. */
  renderPreview?: RawSvgPreviewRenderer;
}

/** Adds each explicitly confirmed rejected SVG to one set in one write. */
export async function addRawSvgFilesToSet(
  home: ToolChestSource,
  setId: string,
  inputs: readonly RawSvgFallbackCandidate[],
  options: RawSvgToolAddOptions = {},
): Promise<SvgToolAddResult[]> {
  if (!inputs.length) return [];
  if (options.isCancelled?.()) return [];
  if (home === "project") {
    if (!store.project) {
      return inputs.map((input) => rejection(input.name, "projectRequired"));
    }
    if (store.readOnly) {
      return inputs.map((input) => rejection(input.name, "viewOnly"));
    }
  }
  const set = findToolSet(setsForHome(home), setId);
  if (!set) return [];
  await ensureLocalReady(home);
  if (options.isCancelled?.()) return [];
  const results = new Array<SvgToolAddResult | undefined>(inputs.length);
  const accepted: AcceptedRawFile[] = [];
  const seenHashes = new Set<string>();
  const uniqueResources = new Map<string, ContentResource>();
  for (const [index, input] of inputs.entries()) {
    if (options.isCancelled?.()) return [];
    const name = input.name.trim() || t("toolChest.svg.defaultName");
    const ingested = await ingestRawSvgToolInput({
      name,
      bytes: input.bytes,
      isCancelled: options.isCancelled,
      previewColor: options.previewColor,
      renderPreview: options.renderPreview,
    });
    if (options.isCancelled?.()) return [];
    if (!ingested.ok) {
      if (ingested.code === "cancelled") return [];
      results[index] = rejection(input.name || name, ingested.code, ingested.detail);
      continue;
    }
    const tool = buildRawSvgToolFromResource(ingested.resource, {
      id: makeId("tool"),
      name,
      now: nowIso(),
    });
    if (!tool) {
      results[index] = rejection(name, "svgRenderFailed");
      continue;
    }
    const hash = ingested.resource.sha256;
    const existed =
      home === "project"
        ? projectHasRawSvgAsset(store.project, hash)
        : localImageResourceExists(hash, "rawSvg");
    const reused = existed || seenHashes.has(hash);
    seenHashes.add(hash);
    uniqueResources.set(hash, ingested.resource);
    accepted.push({
      index,
      name,
      tool,
      resource: ingested.resource,
      previewPng: ingested.previewPng,
      previewColor: ingested.previewColor,
      reused,
    });
  }
  if (accepted.length) {
    if (options.isCancelled?.()) return [];
    const currentSet = findToolSet(setsForHome(home), setId);
    if (!currentSet) {
      for (const item of accepted) results[item.index] = rejection(item.name, "noSets");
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
          results[item.index] = { name: item.name, status: "rejected", message };
        }
      } else if (!written.value) {
        for (const item of accepted) results[item.index] = rejection(item.name, "noSets");
      } else {
        for (const item of accepted) {
          results[item.index] = {
            name: item.name,
            status: item.reused ? "reused" : "added",
            message: t(
              item.reused ? "toolChest.rawSvg.resultReused" : "toolChest.rawSvg.resultAdded",
              { name: item.name },
            ),
            toolId: item.tool.id,
            rawResource: item.resource,
            rawPreviewPng: item.previewPng,
            rawPreviewColor: item.previewColor,
          };
        }
      }
    }
  }
  return results.map((result, index) => result ?? rejection(inputs[index].name, "svgRenderFailed"));
}

function selectedImageItem(): { item: MarkupItem; assetId: string } | null {
  const project = store.project;
  const selection = store.primarySelection;
  if (!project || !selection) return null;
  const item = project.layers
    .find((layer) => layer.id === selection.layerId)
    ?.items.find((entry) => entry.id === selection.itemId);
  if (!item || item.kind !== "image" || !item.image) return null;
  return { item, assetId: item.image.assetId };
}

/** True when the image item points at a schema 33 rawSvg project asset. */
export function itemIsRawSvgAsset(
  project: { assets: Record<string, { kind?: string }> } | null,
  item: MarkupItem,
): boolean {
  if (!item || item.kind !== "image" || !item.image) return false;
  return project?.assets?.[item.image.assetId]?.kind === "rawSvg";
}

/** True when the selected image item references a rawSvg asset (even if broken). */
export function selectedItemIsRawSvgAsset(): boolean {
  const project = store.project;
  const selected = selectedImageItem();
  if (!project || !selected) return false;
  return project.assets?.[selected.assetId]?.kind === "rawSvg";
}

/** True when the selected placed rawSvg item has a usable opaque resource. */
export function selectedRawSvgCanBecomeTool(): boolean {
  const project = store.project;
  const selected = selectedImageItem();
  if (!project || !selected) return false;
  const asset = project.assets?.[selected.assetId];
  return Boolean(asset && rawSvgResourceFromAsset(asset));
}

async function selectedRawSvgResource(): Promise<{
  item: MarkupItem;
  resource: ContentResource;
} | null> {
  const project = store.project;
  const selected = selectedImageItem();
  if (!project || !selected) return null;
  const asset = project.assets[selected.assetId];
  if (!asset || asset.kind !== "rawSvg") return null;
  let resource = rawSvgResourceFromAsset(asset);
  if (!resource) {
    try {
      const hash = await assetContentHash(asset);
      resource = rawSvgResourceFromAsset(asset, hash);
    } catch {
      resource = null;
    }
  }
  return resource ? { item: selected.item, resource } : null;
}

/** Saves a placed rawSvg item as a raw fallback tool in one or both homes. */
export async function saveRawSvgSelectionAsTool(
  request: SaveSvgToolRequest,
): Promise<Partial<Record<ToolChestSource, string>> | null> {
  const project = store.project;
  if (!project || store.readOnly) return null;
  const selected = await selectedRawSvgResource();
  if (!selected) return null;
  const created: Partial<Record<ToolChestSource, string>> = {};
  for (const home of request.homes) {
    await ensureLocalReady(home);
    const now = nowIso();
    const tool = buildRawSvgToolFromItem(selected.item, selected.resource, {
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

/** Rebuilds one existing rawSvg tool from the current rawSvg selection. */
export async function updateRawSvgToolFromSelection(
  home: ToolChestSource,
  setId: string,
  toolId: string,
): Promise<boolean> {
  if (!store.project || store.readOnly) return false;
  await ensureLocalReady(home);
  const set = findToolSet(setsForHome(home), setId);
  const existing = set?.tools.find((entry) => entry.id === toolId);
  if (!set || !existing || existing.type !== "svg" || !rawSvgToolResourceRef(existing)) {
    return false;
  }
  const selected = await selectedRawSvgResource();
  if (!selected) return false;
  const now = nowIso();
  const rebuilt = buildRawSvgToolFromItem(selected.item, selected.resource, {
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
