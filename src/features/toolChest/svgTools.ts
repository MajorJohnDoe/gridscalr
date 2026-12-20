import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import type { ContentResource, MarkupItem, ToolChestTool } from "../../model/types";
import type { SvgArtwork } from "../../model/svgArtwork";
import { store } from "../../state/store";
import { svgRejectionMessage } from "./svgRejection";
import { addToolToSet, findToolSet, updateToolInSet, upsertToolSet } from "./model/apply";
import { preserveToolGroupMembership } from "./model/groups";
import { createToolSet } from "./model/set";
import type { ToolChestSource } from "./model/sourceFilter";
import {
  buildSvgToolFromItem,
  buildSvgToolFromResource,
  findProjectAssetForResource,
  isNormalizedSvgAsset,
  svgArtworkFromAsset,
  svgResourceFromAsset,
} from "./model/svgTool";
import {
  isRawSvgFallbackCode,
  isRawSvgTool,
  rawSvgFallbackCandidate,
  type RawSvgFallbackCandidate,
} from "./model/rawSvgTool";
import {
  ingestSvgToolBytes,
  normalizeSvgToolName,
  readSvgToolInput,
  type SvgToolInput,
} from "./io/svgToolIntake";
import { localImageResourceExists } from "./io/localResourceLookup";
import { initializeLocalLibrary, localLibrarySnapshotView } from "./io/localLibrary";
import { contentResourceFromSvg } from "./io/resourceHash";
import {
  nowIso,
  reportToolChestWriteFailure,
  selectToolChestSet,
  setsForHome,
  toolChestWriteFailureMessage,
  withHomeSets,
} from "./state";

/**
 * Phase 2C SVG tool controller (ADR 0020): content-addressed intake into a
 * set with per-file reasons, saving/updating a selected SVG item as an SVG
 * tool across homes, and deterministic one-step writes (one project undo
 * step or one local library mutation). Source `.svg` files are read once and
 * never modified or referenced.
 */

export type SvgToolAddStatus = "added" | "reused" | "rejected";

export interface SvgToolAddResult {
  name: string;
  status: SvgToolAddStatus;
  message: string;
  code?: string;
  detail?: string;
  toolId?: string;
  artwork?: SvgArtwork;
  /** In-memory source bytes of a sanitizer-rejected SVG eligible for raw fallback. */
  rawFallback?: RawSvgFallbackCandidate;
  /** Opaque rawSvg resource of a confirmed raw fallback tool. */
  rawResource?: ContentResource;
  /** Native-rendered 256 px preview PNG produced before the confirmed write. */
  rawPreviewPng?: Uint8Array;
  /** Lowercase `#rrggbb` default colour used for the preview render. */
  rawPreviewColor?: string;
}

export interface SaveSvgToolRequest {
  name: string;
  homes: ToolChestSource[];
  setIds: Partial<Record<ToolChestSource, string>>;
  newSetName?: string;
}

function rejection(name: string, code: string, detail?: string): SvgToolAddResult {
  return {
    name,
    status: "rejected",
    message: svgRejectionMessage(code, detail),
    code,
    ...(detail ? { detail } : {}),
  };
}

async function ensureLocalReady(home: ToolChestSource): Promise<void> {
  if (home !== "local" || localLibrarySnapshotView().initialized) return;
  await initializeLocalLibrary();
}

interface AcceptedSvgFile {
  index: number;
  name: string;
  tool: ToolChestTool;
  resource: ContentResource;
  artwork: SvgArtwork;
  reused: boolean;
}

/** Adds each picked/dropped SVG to one set in one project/local write. */
export async function addSvgFilesToSet(
  home: ToolChestSource,
  setId: string,
  inputs: readonly SvgToolInput[],
  options: { groupId?: string } = {},
): Promise<SvgToolAddResult[]> {
  if (!inputs.length) return [];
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
  const results = new Array<SvgToolAddResult | undefined>(inputs.length);
  const accepted: AcceptedSvgFile[] = [];
  const seenHashes = new Set<string>();
  const uniqueResources = new Map<string, ContentResource>();
  for (const [index, input] of inputs.entries()) {
    const name = input.name.trim() || t("toolChest.svg.defaultName");
    const normalizedInput = { ...input, name };
    const read = await readSvgToolInput(normalizedInput);
    if (!read.ok) {
      results[index] = rejection(input.name || name, read.code);
      continue;
    }
    const ingested = await ingestSvgToolBytes(normalizedInput, read.bytes);
    if (!ingested.ok) {
      const result = rejection(input.name || name, ingested.code, ingested.detail);
      if (isRawSvgFallbackCode(ingested.code)) {
        const candidate = rawSvgFallbackCandidate(
          normalizeSvgToolName(input.name || name),
          read.bytes,
        );
        if (candidate) result.rawFallback = candidate;
      }
      results[index] = result;
      continue;
    }
    const tool = buildSvgToolFromResource(ingested.resource, {
      id: makeId("tool"),
      name,
      now: nowIso(),
    });
    if (!tool) {
      results[index] = rejection(name, "invalidArtwork");
      continue;
    }
    const hash = ingested.resource.sha256;
    const existed =
      home === "project"
        ? Boolean(findProjectAssetForResource(store.project?.assets, ingested.resource))
        : localImageResourceExists(hash, "svg");
    const reused = existed || seenHashes.has(hash);
    seenHashes.add(hash);
    uniqueResources.set(hash, ingested.resource);
    accepted.push({
      index,
      name,
      tool,
      resource: ingested.resource,
      artwork: ingested.artwork,
      reused,
    });
  }
  if (accepted.length) {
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
            message: t(item.reused ? "toolChest.svg.resultReused" : "toolChest.svg.resultAdded", {
              name: item.name,
            }),
            toolId: item.tool.id,
            artwork: item.artwork,
          };
        }
      }
    }
  }
  return results.map((result, index) => result ?? rejection(inputs[index].name, "invalidArtwork"));
}

function selectedSvgItem(): { item: MarkupItem; assetId: string } | null {
  const project = store.project;
  const selection = store.primarySelection;
  if (!project || !selection) return null;
  const item = project.layers
    .find((layer) => layer.id === selection.layerId)
    ?.items.find((entry) => entry.id === selection.itemId);
  if (!item || item.kind !== "image" || !item.image) return null;
  return { item, assetId: item.image.assetId };
}

/** True when the selected image item points at a normalized SVG project asset. */
export function itemIsSvgAsset(
  project: { assets: Record<string, { mime?: string; kind?: string }> } | null,
  item: MarkupItem,
): boolean {
  if (!item || item.kind !== "image" || !item.image) return false;
  return isNormalizedSvgAsset(project?.assets?.[item.image.assetId]);
}

/** True when the selected placed SVG item has valid artwork to become a tool. */
export function selectedSvgCanBecomeTool(): boolean {
  const project = store.project;
  const selected = selectedSvgItem();
  if (!project || !selected) return false;
  const asset = project.assets[selected.assetId];
  return Boolean(svgArtworkFromAsset(asset));
}

/** True when the selected image item references a normalized SVG asset (even if broken). */
export function selectedItemIsSvgAsset(): boolean {
  const project = store.project;
  const selected = selectedSvgItem();
  if (!project || !selected) return false;
  return isNormalizedSvgAsset(project.assets[selected.assetId]);
}

async function selectedSvgResource(): Promise<{
  item: MarkupItem;
  resource: ContentResource;
} | null> {
  const project = store.project;
  const selected = selectedSvgItem();
  if (!project || !selected) return null;
  const asset = project.assets[selected.assetId];
  const artwork = svgArtworkFromAsset(asset);
  if (!asset || !artwork) return null;
  const resource =
    svgResourceFromAsset(asset) ?? (await contentResourceFromSvg({ name: asset.name, artwork }));
  return { item: selected.item, resource };
}

/** Saves a selected SVG item as an SVG tool in one or both homes. */
export async function saveSvgSelectionAsTool(
  request: SaveSvgToolRequest,
): Promise<Partial<Record<ToolChestSource, string>> | null> {
  const project = store.project;
  if (!project || store.readOnly) return null;
  const selected = await selectedSvgResource();
  if (!selected) return null;
  const created: Partial<Record<ToolChestSource, string>> = {};
  for (const home of request.homes) {
    await ensureLocalReady(home);
    const now = nowIso();
    const tool = buildSvgToolFromItem(selected.item, selected.resource, {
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

/** Rebuilds one existing SVG tool from the current SVG selection. */
export async function updateSvgToolFromSelection(
  home: ToolChestSource,
  setId: string,
  toolId: string,
): Promise<boolean> {
  if (!store.project || store.readOnly) return false;
  await ensureLocalReady(home);
  const set = findToolSet(setsForHome(home), setId);
  const existing = set?.tools.find((entry) => entry.id === toolId);
  if (!set || !existing || existing.type !== "svg" || isRawSvgTool(existing)) return false;
  const selected = await selectedSvgResource();
  if (!selected) return false;
  const now = nowIso();
  const rebuilt = buildSvgToolFromItem(selected.item, selected.resource, {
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
