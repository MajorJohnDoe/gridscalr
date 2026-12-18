// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../src/state/store";
import { serializeProject as snapshotText } from "../src/state/snapshot";
import { createProject, defaultDocument } from "../src/model/layers";
import type {
  ContentResource,
  ImageAsset,
  Project,
  ToolChestTool,
  ToolSet,
} from "../src/model/types";
import {
  armTool,
  createSetForHome,
  disarmTool,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  placeToolChestCopy,
  renderToolChestPanel,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { withTestPageIds } from "./helpers/pages";
import type * as ImageThumbnailsModule from "../src/features/toolChest/io/imageThumbnails";

vi.mock("../src/features/toolChest/io/imageThumbnails", async (importOriginal) => {
  const actual = await importOriginal<typeof ImageThumbnailsModule>();
  return { ...actual, cachedImageThumbnail: vi.fn(async () => null) };
});

const NOW = "2026-01-01T00:00:00.000Z";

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

function hashFor(index: number): string {
  const hex = index.toString(16).padStart(8, "0");
  return (hex + "abcdef0123456789".repeat(4)).slice(0, 64);
}

/** One content-addressed image asset with a deliberately large data URL. */
function largeAsset(index: number, payloadChars: number): ImageAsset {
  const body = btoa(`image-${index}:`.padEnd(payloadChars, "x"));
  const hash = hashFor(index);
  return {
    id: `img_${index}`,
    name: `Decal-${index}.png`,
    kind: "png",
    mime: "image/png",
    sha256: hash,
    width: 640,
    height: 480,
    byteSize: Math.ceil((body.length * 3) / 4),
    data: `data:image/png;base64,${body}`,
  };
}

/** One schema 33 rawSvg asset with a deliberately large raw data URL. */
function largeRawSvgAsset(index: number, payloadChars: number): ImageAsset {
  const body = btoa(
    `<svg xmlns="http://www.w3.org/2000/svg"><text>${"x".repeat(payloadChars)}</text></svg>`,
  );
  return {
    id: `raw_${index}`,
    name: `Raw-${index}.svg`,
    kind: "rawSvg",
    mime: "image/svg+xml",
    sha256: hashFor(index),
    width: 640,
    height: 480,
    byteSize: Math.ceil((body.length * 3) / 4),
    data: `data:image/svg+xml;base64,${body}`,
  };
}

function imageTool(index: number): ToolChestTool {
  return {
    id: `tool_image_${index}`,
    name: `Decal ${index}`,
    type: "image",
    mode: "copy",
    payload: {
      assetHash: hashFor(index),
      assetKind: "png",
      widthPt: 60,
      heightPt: 45,
      imageMode: "background",
      opacity: 0.8,
      rotation: 0,
    },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeSet(tools: ToolChestTool[]): ToolSet {
  return {
    id: "set_large",
    name: "Large image set",
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools,
  };
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
});

afterEach(async () => {
  disarmTool();
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
});

describe("image tool history and memory", () => {
  it("omits image resource payloads from undo snapshots while undo/redo restores them", async () => {
    const asset = largeAsset(1, 4096);
    const project = makeProject();
    project.assets[asset.id] = asset;
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    insertToolForHome("project", set.id, imageTool(1));
    store.clearHistory();

    expect(await armTool("project", set.id, "tool_image_1")).toBe(true);
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    const snapshot = snapshotText(store.project!);
    expect(snapshot).not.toContain("data:image");
    expect(snapshot).not.toContain(asset.data.slice(30, 80));
    expect(snapshot).toContain(asset.sha256);
    expect(snapshot.length).toBeLessThan(asset.data.length);

    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(store.project!.assets[asset.id].data).toBe(asset.data);
    store.redo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(1);
    expect(store.project!.assets[asset.id].data).toBe(asset.data);
  });

  it("keeps a large image set and its history edits within the performance gate", () => {
    const assets: Record<string, ImageAsset> = {};
    const tools: ToolChestTool[] = [];
    for (let index = 0; index < 24; index += 1) {
      const asset = largeAsset(index, 160 * 1024);
      assets[asset.id] = asset;
      for (let copy = 0; copy < 5; copy += 1) tools.push(imageTool(index));
    }
    const raw = largeRawSvgAsset(99, 160 * 1024);
    assets[raw.id] = raw;
    tools.forEach((tool, index) => {
      tool.id = `tool_image_${index}`;
      tool.name = `Decal ${index}`;
    });
    const project = makeProject();
    project.assets = assets;
    project.toolChest = { version: 1, sets: [makeSet(tools)] };
    const payloadBytes = Object.values(assets).reduce(
      (total, asset) => total + asset.data.length,
      0,
    );
    store.setProject(project, null);
    store.clearHistory();

    const samples: number[] = [];
    for (let index = 0; index < 20; index += 1) {
      const started = performance.now();
      store.mutate((next) => {
        const tool = next.toolChest?.sets[0]?.tools[index % tools.length];
        if (tool) tool.name = `Decal ${index}`;
      });
      samples.push(performance.now() - started);
    }
    samples.sort((left, right) => left - right);
    const p95 = samples[Math.floor(samples.length * 0.95)];
    const snapshot = snapshotText(store.project!);
    const measurements = {
      tools: tools.length,
      assets: Object.keys(assets).length,
      payloadKb: Math.round(payloadBytes / 1024),
      snapshotKb: Math.round(snapshot.length / 1024),
      p95Ms: Number(p95.toFixed(2)),
    };
    expect(measurements.snapshotKb).toBeLessThan(measurements.payloadKb / 4);
    expect(measurements.p95Ms).toBeLessThan(100);
    expect(snapshot).not.toContain("data:image");
    expect(snapshot).not.toContain("svg+xml;base64");
  });

  it("renders and arms a 120-tile local image set without cloning the resource layer per tile", async () => {
    const resources: ContentResource[] = [];
    const tools: ToolChestTool[] = [];
    for (let index = 0; index < 24; index += 1) {
      const asset = largeAsset(index, 160 * 1024);
      resources.push({
        sha256: asset.sha256!,
        kind: "png",
        mime: "image/png",
        name: asset.name,
        width: asset.width,
        height: asset.height,
        byteSize: asset.byteSize,
        data: asset.data,
      });
      for (let copy = 0; copy < 5; copy += 1) tools.push(imageTool(index));
    }
    tools.forEach((tool, index) => {
      tool.id = `tool_local_${index}`;
      tool.name = `Local decal ${index}`;
    });
    const localSet = makeSet(tools);
    localSet.id = "set_large_local";
    const repo = {
      kind: () => "indexeddb" as const,
      load: async () => ({
        sets: [localSet],
        resources,
        droppedSets: 0,
        migrated: false,
        storage: "indexeddb" as const,
      }),
      commit: async () => ({ ok: true as const }),
      removeResources: async () => ({ ok: true as const }),
    };
    resetLocalLibraryForTests();
    await initializeLocalLibrary(repo, { reset: true });
    store.setProject(makeProject(), null);
    getToolChestState().sources = { project: true, local: true };
    getToolChestState().selection = { kind: "set", source: "local", setId: localSet.id };
    const host = document.createElement("div");
    document.body.append(host);
    const renderStarted = performance.now();
    renderToolChestPanel(host);
    const renderMs = performance.now() - renderStarted;
    const armStarted = performance.now();
    expect(await armTool("local", localSet.id, tools[0].id)).toBe(true);
    const armMs = performance.now() - armStarted;
    expect(host.querySelectorAll(".toolchest-tile")).toHaveLength(tools.length);
    expect(getToolChestState().armed?.image?.resource?.sha256).toBe(hashFor(0));
    expect(renderMs + armMs).toBeLessThan(1000);
    document.body.replaceChildren();
  });
});
