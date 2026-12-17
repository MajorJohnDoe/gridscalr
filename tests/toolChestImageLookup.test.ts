// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as LocalLookup from "../src/features/toolChest/io/localResourceLookup";
import type * as ImageThumbnailsModule from "../src/features/toolChest/io/imageThumbnails";
import { store } from "../src/state/store";
import { createProject, defaultDocument } from "../src/model/layers";
import type {
  ContentResource,
  ImageAsset,
  Project,
  ToolChestTool,
  ToolSet,
} from "../src/model/types";
import { withTestPageIds } from "./helpers/pages";

const lookupCalls = vi.hoisted(() => ({ hashes: [] as string[] }));

vi.mock("../src/features/toolChest/io/localResourceLookup", async (importOriginal) => {
  const actual = await importOriginal<typeof LocalLookup>();
  return {
    ...actual,
    findLocalImageResource: vi.fn((hash: string, kind?: "png" | "jpeg" | "svg") => {
      lookupCalls.hashes.push(`find:${hash}`);
      return actual.findLocalImageResource(hash, kind);
    }),
    localImageResourceExists: vi.fn((hash: string, kind?: "png" | "jpeg" | "svg") => {
      lookupCalls.hashes.push(`exists:${hash}`);
      return actual.localImageResourceExists(hash, kind);
    }),
  };
});

vi.mock("../src/features/toolChest/io/imageThumbnails", async (importOriginal) => {
  const actual = await importOriginal<typeof ImageThumbnailsModule>();
  return { ...actual, cachedImageThumbnail: vi.fn(async () => null) };
});

import {
  armTool,
  createSetForHome,
  disarmTool,
  getToolChestState,
  imageToolResourceMissing,
  initializeLocalLibrary,
  insertToolForHome,
  renderToolChestPanel,
  resetLocalLibraryForTests,
  resolveImageToolResource,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";

const NOW = "2026-01-01T00:00:00.000Z";

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function hashFor(index: number): string {
  const hex = index.toString(16).padStart(8, "0");
  return (hex + "abcdef0123456789".repeat(4)).slice(0, 64);
}

function makeResource(index: number, dataChars = 4096): ContentResource {
  return {
    sha256: hashFor(index),
    kind: "png",
    mime: "image/png",
    name: `Decal-${index}.png`,
    width: 2,
    height: 2,
    byteSize: dataChars,
    data: `data:image/png;base64,${"A".repeat(dataChars)}`,
  };
}

function makeTool(index: number): ToolChestTool {
  return {
    id: `tool_image_${index}`,
    name: `Decal ${index}`,
    type: "image",
    mode: "copy",
    payload: {
      assetHash: hashFor(index),
      assetKind: "png",
      widthPt: 30,
      heightPt: 30,
      imageMode: "background",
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
    name: "Media",
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools,
  };
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function isResourceRecord(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { mime?: unknown }).mime === "string" &&
    typeof (value as { sha256?: unknown }).sha256 === "string" &&
    typeof (value as { data?: unknown }).data === "string"
  );
}

interface CloneCalls {
  mock: { calls: unknown[][] };
}

function resourceCloneCalls(spy: CloneCalls): unknown[] {
  return spy.mock.calls
    .map(([value]) => value)
    .filter((value) =>
      Array.isArray(value) ? value.some(isResourceRecord) : isResourceRecord(value),
    );
}

function fullResourceArrayCloneCalls(spy: CloneCalls): unknown[] {
  return spy.mock.calls
    .map(([value]) => value)
    .filter((value) => Array.isArray(value) && value.length > 1 && value.every(isResourceRecord));
}

function repoWith(sets: ToolSet[], resources: ContentResource[]) {
  return {
    kind: () => "indexeddb" as const,
    load: async () => ({
      sets,
      resources,
      droppedSets: 0,
      migrated: false,
      storage: "indexeddb" as const,
    }),
    commit: async () => ({ ok: true as const }),
    removeResources: async () => ({ ok: true as const }),
  };
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  lookupCalls.hashes = [];
  document.body.replaceChildren();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  vi.restoreAllMocks();
});

afterEach(async () => {
  disarmTool();
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  vi.restoreAllMocks();
});

describe("image resource lookup without whole-library cloning", () => {
  it("resolves, checks, renders and arms project tools without reading or cloning local resources", async () => {
    const localResource = makeResource(9, 8192);
    resetLocalLibraryForTests();
    await initializeLocalLibrary(repoWith([makeSet("set_local", [makeTool(9)])], [localResource]), {
      reset: true,
    });
    const resource = await import("../src/features/toolChest").then((module) =>
      module.contentResourceFromBytes({
        bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]),
        kind: "png",
        name: "Project.png",
        width: 2,
        height: 2,
      }),
    );
    const project = makeProject();
    const asset: ImageAsset = {
      id: "img_project",
      name: "Project.png",
      kind: "png",
      mime: "image/png",
      sha256: resource.sha256,
      width: 2,
      height: 2,
      byteSize: resource.byteSize,
      data: resource.data ?? "",
    };
    project.assets[asset.id] = asset;
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Project media" })!;
    const tool: ToolChestTool = {
      ...makeTool(0),
      id: "tool_project",
      payload: { ...makeTool(0).payload, assetHash: resource.sha256 },
    };
    insertToolForHome("project", set.id, tool);
    getToolChestState().sources = { project: true, local: true };
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };

    lookupCalls.hashes = [];
    const cloneSpy = vi.spyOn(globalThis, "structuredClone");
    expect(resolveImageToolResource(tool, "project")?.sha256).toBe(resource.sha256);
    expect(imageToolResourceMissing(tool, "project")).toBe(false);
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    expect(lookupCalls.hashes).toEqual([]);
    expect(resourceCloneCalls(cloneSpy)).toEqual([]);
  });

  it("renders and arms a large local image set without whole-library resource clones", async () => {
    const count = 60;
    const resources = Array.from({ length: count }, (_, index) => makeResource(index, 4096));
    const tools = Array.from({ length: count }, (_, index) => makeTool(index));
    const set = makeSet("set_large_local", tools);
    resetLocalLibraryForTests();
    await initializeLocalLibrary(repoWith([set], resources), { reset: true });
    store.setProject(makeProject(), null);
    getToolChestState().sources = { project: true, local: true };
    getToolChestState().selection = { kind: "set", source: "local", setId: set.id };

    lookupCalls.hashes = [];
    const cloneSpy = vi.spyOn(globalThis, "structuredClone");
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(lookupCalls.hashes.length).toBeGreaterThanOrEqual(count);
    expect(fullResourceArrayCloneCalls(cloneSpy)).toEqual([]);
    const clonedRecords = cloneSpy.mock.calls.filter(([value]) => isResourceRecord(value)).length;
    expect(clonedRecords).toBeLessThanOrEqual(count);

    cloneSpy.mockClear();
    expect(await armTool("local", set.id, tools[0].id)).toBe(true);
    expect(getToolChestState().armed?.image?.resource?.sha256).toBe(hashFor(0));
    expect(fullResourceArrayCloneCalls(cloneSpy)).toEqual([]);
    const armClones = cloneSpy.mock.calls.filter(([value]) => isResourceRecord(value)).length;
    expect(armClones).toBe(1);
  });
});
