// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bytesToBase64 } from "../src/io/base64";
import { parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { validateProject } from "../src/model/integrity";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { RAW_SVG_DATA_URL_PREFIX, RAW_SVG_MAX_BYTES } from "../src/model/rawSvg";
import { SVG_MAX_BYTES } from "../src/model/svgArtwork";
import type {
  ContentResource,
  ImageAsset,
  MarkupItem,
  Project,
  SelectionRef,
  ToolChestTool,
  ToolSet,
} from "../src/model/types";
import { store } from "../src/state/store";
import { serializeProject as snapshotText } from "../src/state/snapshot";
import {
  analyzeSelectionComposition,
  armTool,
  buildRawSvgToolFromResource,
  buildSelectionTool,
  contentResourceFromRawSvg,
  disarmTool,
  flushLocalLibrary,
  getToolChestState,
  initializeLocalLibrary,
  isUsableRawSvgResource,
  isUsableSvgResource,
  mutateLocalLibrary,
  placeToolChestCopy,
  rawSvgPayloadFromItem,
  rawSvgResourceDefaultSize,
  rawSvgResourceFromAsset,
  rawSvgToolResourceRef,
  resetLocalLibraryForTests,
  resolveSvgToolResource,
  svgArtworkFromAsset,
  svgResourceFromAsset,
  svgToolResourceMissing,
  svgToolResourceRef,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCHEMA_33 = readFileSync(resolve("fixtures/legacy/schema-33.gridscalr"), "utf8");
const RAW_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 10"><text x="1" y="9">Raw</text></svg>`;
const RAW_BYTES = new TextEncoder().encode(RAW_SOURCE);
const RAW_DATA = `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(RAW_BYTES)}`;
const RAW_SHA = createHash("sha256").update(RAW_BYTES).digest("hex");

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function rawAsset(id: string, data = RAW_DATA, byteSize = RAW_BYTES.length): ImageAsset {
  return {
    id,
    name: "Raw badge.svg",
    kind: "rawSvg",
    mime: "image/svg+xml",
    sha256: RAW_SHA,
    width: 12,
    height: 10,
    byteSize,
    data,
  };
}

function rawTool(id: string, hash = RAW_SHA, widthPt = 36, heightPt = 30): ToolChestTool {
  return {
    id,
    name: "Raw SVG tool",
    type: "svg",
    mode: "copy",
    payload: {
      assetHash: hash,
      assetKind: "rawSvg",
      widthPt,
      heightPt,
      opacity: 0.75,
      rotation: 15,
    },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeSet(id: string, tools: ToolChestTool[]): ToolSet {
  return {
    id,
    name: "Raw SVG set",
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools,
  };
}

function addDraw(project: Project, item: Partial<MarkupItem> & { id: string }): SelectionRef {
  const layer = layersForKind(project, "draw")[0];
  const full: MarkupItem = {
    pageId: pageIdFor(1),
    kind: "text",
    points: [{ x: 10, y: 10 }],
    color: "#e30613",
    strokeWidth: 2,
    createdAt: NOW,
    updatedAt: NOW,
    ...item,
  };
  addItem(project, layer.id, full);
  return { layerId: layer.id, itemId: item.id };
}

function fixtureProject(): Project {
  return parseProjectWithReport(SCHEMA_33).project;
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "favourites" };
  getToolChestState().recent = [];
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
});

afterEach(async () => {
  disarmTool();
  await flushLocalLibrary().catch(() => undefined);
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
});

describe("schema 33 rawSvg project storage", () => {
  it("preserves raw bytes, hash, size, name and dimensions on save/open while normalized SVG data is stripped", () => {
    const project = fixtureProject();
    project.assets.asset_svg_mark.data = "<svg><script>alert(1)</script></svg>";
    const serialized = serializeProject(project);
    expect(serialized).toContain(RAW_DATA);
    expect(serialized).not.toContain("alert(1)");

    const { project: reopened, report } = parseProjectWithReport(serialized);
    const raw = reopened.assets.asset_raw_svg_badge;
    expect(raw).toMatchObject({
      kind: "rawSvg",
      mime: "image/svg+xml",
      sha256: RAW_SHA,
      width: 12,
      height: 10,
      byteSize: RAW_BYTES.length,
      data: RAW_DATA,
    });
    expect(raw.svg).toBeUndefined();
    expect(reopened.assets.asset_svg_mark.data).toBe("");
    expect(reopened.assets.asset_svg_mark.svg?.elements).toHaveLength(1);
    expect(report.dropped).toEqual([]);
    expect(report.repaired).toEqual([]);
    expect(validateProject(reopened).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(serializeProject(reopened)).toContain(RAW_DATA);
  });

  it("omits rawSvg payloads from undo snapshots and restores them through the runtime map", () => {
    const largeSource = `<svg xmlns="http://www.w3.org/2000/svg"><text>${"x".repeat(160 * 1024)}</text></svg>`;
    const largeBytes = new TextEncoder().encode(largeSource);
    const largeData = `data:image/svg+xml;base64,${bytesToBase64(largeBytes)}`;
    const largeHash = createHash("sha256").update(largeBytes).digest("hex");
    const project = fixtureProject();
    project.assets.asset_raw_large = {
      ...rawAsset("asset_raw_large", largeData, largeBytes.length),
      sha256: largeHash,
    };
    store.setProject(project, null);
    store.clearHistory();

    store.mutate((next) => {
      const tool = next.toolChest?.sets[0]?.tools.find(
        (entry) => entry.id === "tool_raw_svg_badge",
      );
      if (tool) tool.name = "Renamed raw";
    });
    const snapshot = snapshotText(store.project!);
    expect(snapshot).not.toContain(RAW_DATA);
    expect(snapshot).not.toContain(largeData.slice(0, 80));
    expect(snapshot).not.toContain(RAW_SVG_DATA_URL_PREFIX);
    expect(snapshot).toContain(largeHash);
    expect(snapshot.length).toBeLessThan(largeData.length);
    store.undo();
    expect(store.project!.assets.asset_raw_svg_badge.data).toBe(RAW_DATA);
    expect(store.project!.assets.asset_raw_large.data).toBe(largeData);
    store.redo();
    expect(store.project!.assets.asset_raw_large.data).toBe(largeData);

    store.mutate((next) => {
      delete next.assets.asset_raw_svg_badge;
    });
    expect(store.project!.assets.asset_raw_svg_badge).toBeUndefined();
    store.undo();
    expect(store.project!.assets.asset_raw_svg_badge.data).toBe(RAW_DATA);
    expect(store.project!.assets.asset_raw_svg_badge.svg).toBeUndefined();
    store.redo();
    expect(store.project!.assets.asset_raw_svg_badge).toBeUndefined();
    store.undo();
    expect(store.project!.assets.asset_raw_svg_badge.data).toBe(RAW_DATA);
  });

  it("removes a local rawSvg placement and its copied project asset in one undo step", async () => {
    const resource = await contentResourceFromRawSvg({
      bytes: RAW_BYTES,
      name: "Local raw.svg",
      width: 12,
      height: 10,
    });
    expect(resource.kind).toBe("rawSvg");
    expect(resource.data).toBe(RAW_DATA);
    expect(resource.svg).toBeUndefined();
    const tool = buildRawSvgToolFromResource(resource, {
      id: "tool_local_raw_svg",
      name: "Local raw",
      now: NOW,
      widthPt: 36,
      heightPt: 30,
      opacity: 0.75,
      rotation: 15,
    })!;
    const localSet = makeSet("set_local_raw_svg", [tool]);
    expect(mutateLocalLibrary({ sets: [localSet], addResources: [resource] })).toEqual({
      ok: true,
    });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });

    store.setProject(makeProject(), null);
    store.clearHistory();
    expect(await armTool("local", localSet.id, tool.id)).toBe(true);
    expect(getToolChestState().armed?.svg?.resource?.kind).toBe("rawSvg");
    expect(getToolChestState().armed?.svg?.artwork).toBeUndefined();
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({
      kind: "rawSvg",
      mime: "image/svg+xml",
      sha256: RAW_SHA,
      data: RAW_DATA,
      width: 12,
      height: 10,
    });
    expect(assets[0].svg).toBeUndefined();
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed).toMatchObject({
      kind: "image",
      points: [
        { x: 82, y: 85 },
        { x: 118, y: 115 },
      ],
      opacity: 0.75,
      rotation: 15,
      image: { assetId: assets[0].id, mode: "annotation" },
    });
    expect(snapshotText(store.project!)).not.toContain(RAW_DATA);

    store.undo();
    expect(Object.values(store.project!.assets)).toHaveLength(0);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    store.redo();
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(1);
  });

  it("places a project rawSvg tool, reuses the asset, respects locked layers and refuses missing resources", async () => {
    const project = makeProject();
    project.assets.asset_raw = rawAsset("asset_raw");
    project.toolChest = {
      version: 1,
      sets: [makeSet("set_raw", [rawTool("tool_raw")])],
    };
    store.setProject(project, null);
    store.clearHistory();
    expect(await armTool("project", "set_raw", "tool_raw")).toBe(true);
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed).toMatchObject({
      kind: "image",
      image: { assetId: "asset_raw", mode: "annotation" },
      opacity: 0.75,
      rotation: 15,
    });
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    store.redo();
    expect(placeToolChestCopy({ x: 200, y: 200 })).toBe(true);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(2);

    const locked = makeProject();
    locked.assets.asset_raw = rawAsset("asset_raw");
    locked.toolChest = { version: 1, sets: [makeSet("set_raw", [rawTool("tool_raw")])] };
    store.setProject(locked, null);
    store.clearHistory();
    expect(await armTool("project", "set_raw", "tool_raw")).toBe(true);
    const draw = store.project!.layers.find((layer) => layer.kind === "draw")!;
    store.project!.activeLayerId = draw.id;
    const before = store.project!.layers.flatMap((layer) => layer.items).length;
    draw.locked = true;
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(before);
    expect(store.canUndo).toBe(false);
    draw.locked = false;
    draw.visible = false;
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(before);
    draw.visible = true;

    const missing = makeProject();
    missing.toolChest = {
      version: 1,
      sets: [makeSet("set_raw", [rawTool("tool_missing", "f".repeat(64))])],
    };
    store.setProject(missing, null);
    store.clearHistory();
    expect(await armTool("project", "set_raw", "tool_missing")).toBe(true);
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(store.project!.assets).toEqual({});
  });

  it("keeps rawSvg resources in selection compositions and places them annotation-only", async () => {
    const project = makeProject();
    project.assets.asset_raw = rawAsset("asset_raw");
    const image = addDraw(project, {
      id: "item_raw_image",
      kind: "image",
      points: [
        { x: 10, y: 10 },
        { x: 40, y: 35 },
      ],
      image: { assetId: "asset_raw", mode: "annotation" },
    });
    const note = addDraw(project, {
      id: "item_note",
      kind: "text",
      points: [{ x: 12, y: 8 }],
      text: "Raw source",
    });
    const analysis = analyzeSelectionComposition(project, [image, note]);
    expect(analysis.ok).toBe(true);
    if (!analysis.ok) return;
    expect(analysis.composition.resources).toHaveLength(1);
    expect(analysis.composition.resources[0]).toMatchObject({
      kind: "rawSvg",
      sha256: RAW_SHA,
      data: RAW_DATA,
    });
    expect(analysis.composition.resources[0].svg).toBeUndefined();
    const imageTemplate = analysis.composition.snapshot.items.find(
      (item) => item.kind === "image",
    )!;
    expect(imageTemplate.assetKind).toBe("rawSvg");
    expect(imageTemplate.assetHash).toBe(RAW_SHA);
    const selectionTool = buildSelectionTool(analysis.composition.snapshot, {
      id: "tool_selection_raw",
      name: "Raw composition",
      now: NOW,
    })!;
    expect(selectionTool.type).toBe("selection");
    project.toolChest = {
      version: 1,
      sets: [makeSet("set_selection_raw", [selectionTool])],
    };
    store.setProject(project, null);
    store.clearHistory();
    expect(await armTool("project", "set_selection_raw", selectionTool.id)).toBe(true);
    expect(placeToolChestCopy({ x: 200, y: 200 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).slice(-2);
    const placedImage = placed.find((item) => item.kind === "image")!;
    expect(placedImage).toMatchObject({
      kind: "image",
      image: { assetId: "asset_raw", mode: "annotation" },
    });
    expect(Object.values(store.project!.assets)).toHaveLength(1);
  });

  it("copies a local rawSvg selection resource into the project in one undo step", async () => {
    const resource = await contentResourceFromRawSvg({
      bytes: RAW_BYTES,
      name: "Local raw.svg",
      width: 12,
      height: 10,
    });
    const tool = buildSelectionTool(
      {
        version: 1,
        anchor: { x: 0, y: 0 },
        items: [
          {
            kind: "image",
            points: [
              { x: 0, y: 0 },
              { x: 10, y: 10 },
            ],
            color: "#7aa2f7",
            strokeWidth: 1,
            label: "Raw badge.svg",
            assetHash: RAW_SHA,
            assetKind: "rawSvg",
          },
          {
            kind: "text",
            points: [{ x: 2, y: 4 }],
            color: "#1a2024",
            strokeWidth: 1,
            text: "Note",
          },
        ],
      },
      { id: "tool_local_selection_raw", name: "Local raw composition", now: NOW },
    )!;
    const localSet = makeSet("set_local_selection_raw", [tool]);
    expect(mutateLocalLibrary({ sets: [localSet], addResources: [resource] })).toEqual({
      ok: true,
    });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });

    store.setProject(makeProject(), null);
    store.clearHistory();
    expect(await armTool("local", localSet.id, tool.id)).toBe(true);
    expect(placeToolChestCopy({ x: 80, y: 80 })).toBe(true);
    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({
      kind: "rawSvg",
      mime: "image/svg+xml",
      sha256: RAW_SHA,
      data: RAW_DATA,
    });
    expect(assets[0].svg).toBeUndefined();
    const items = store.project!.layers.flatMap((layer) => layer.items);
    expect(items).toHaveLength(2);
    expect(items.find((item) => item.kind === "image")).toMatchObject({
      image: { assetId: assets[0].id, mode: "annotation" },
    });
    store.undo();
    expect(Object.values(store.project!.assets)).toHaveLength(0);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    store.redo();
    expect(Object.values(store.project!.assets)).toHaveLength(1);
  });

  it("keeps rawSvg tools and images separate from normalized SVG helpers, payloads and image tools", () => {
    expect(RAW_SVG_MAX_BYTES).toBe(SVG_MAX_BYTES);
    const asset = rawAsset("asset_raw");
    const resource: ContentResource = {
      sha256: RAW_SHA,
      kind: "rawSvg",
      mime: "image/svg+xml",
      name: "Raw badge.svg",
      width: 12,
      height: 10,
      byteSize: RAW_BYTES.length,
      data: RAW_DATA,
    };
    expect(svgArtworkFromAsset(asset)).toBeNull();
    expect(svgResourceFromAsset(asset)).toBeNull();
    expect(isUsableSvgResource(resource)).toBe(false);
    expect(isUsableRawSvgResource(resource)).toBe(true);
    expect(rawSvgResourceFromAsset(asset)).toEqual(resource);
    expect(rawSvgResourceDefaultSize(resource)).toEqual({ widthPt: 9, heightPt: 7.5 });
    expect(svgToolResourceRef(rawTool("tool_raw"))).toBeNull();
    expect(rawSvgToolResourceRef(rawTool("tool_raw"))).toEqual({
      assetHash: RAW_SHA,
      assetKind: "rawSvg",
    });
    expect(
      buildRawSvgToolFromResource(resource, { id: "t", name: "Raw", now: NOW }),
    ).not.toBeNull();

    const project = makeProject();
    project.assets.asset_raw = asset;
    project.toolChest = { version: 1, sets: [makeSet("set_raw", [rawTool("tool_raw")])] };
    expect(resolveSvgToolResource(rawTool("tool_raw"), "project", project)).toMatchObject({
      kind: "rawSvg",
      sha256: RAW_SHA,
    });
    expect(svgToolResourceMissing(rawTool("tool_raw"), "project", project)).toBe(false);

    const item: MarkupItem = {
      id: "item_raw",
      pageId: pageIdFor(1),
      kind: "image",
      points: [
        { x: 0, y: 0 },
        { x: 24, y: 20 },
      ],
      color: "#7aa2f7",
      strokeWidth: 1,
      image: { assetId: "asset_raw", mode: "annotation" },
      createdAt: NOW,
      updatedAt: NOW,
    };
    expect(rawSvgPayloadFromItem(item, resource)).toMatchObject({
      assetHash: RAW_SHA,
      assetKind: "rawSvg",
      widthPt: 24,
      heightPt: 20,
    });
  });
});
