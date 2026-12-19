// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as LocalLookup from "../src/features/toolChest/io/localResourceLookup";
import type * as SvgThumbnailsModule from "../src/features/toolChest/io/svgThumbnails";
import { store } from "../src/state/store";
import { createProject, defaultDocument } from "../src/model/layers";
import { measureSvgElements } from "../src/model/svgArtwork";
import type { ContentResource, Project, ToolChestTool, ToolSet } from "../src/model/types";
import { withTestPageIds } from "./helpers/pages";

const lookupCalls = vi.hoisted(() => ({ hashes: [] as string[] }));

vi.mock("../src/features/toolChest/io/localResourceLookup", async (importOriginal) => {
  const actual = await importOriginal<typeof LocalLookup>();
  return {
    ...actual,
    findLocalImageResource: vi.fn((hash: string, kind?: "png" | "jpeg" | "svg") => {
      lookupCalls.hashes.push(`find:${hash}:${kind ?? ""}`);
      return actual.findLocalImageResource(hash, kind);
    }),
    localImageResourceExists: vi.fn((hash: string, kind?: "png" | "jpeg" | "svg") => {
      lookupCalls.hashes.push(`exists:${hash}:${kind ?? ""}`);
      return actual.localImageResourceExists(hash, kind);
    }),
  };
});

vi.mock("../src/features/toolChest/io/svgThumbnails", async (importOriginal) => {
  const actual = await importOriginal<typeof SvgThumbnailsModule>();
  return { ...actual, cachedSvgThumbnail: vi.fn(async () => null) };
});

import {
  armTool,
  createSetForHome,
  disarmTool,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  resetLocalLibraryForTests,
  resolveSvgToolResource,
  svgToolResourceMissing,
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

function artwork(index: number) {
  const elements = [
    {
      type: "rect" as const,
      x: 0,
      y: 0,
      width: 10 + index,
      height: 10,
      style: { fill: "#ff0000" },
    },
  ];
  return {
    version: 1 as const,
    viewBox: { x: 0, y: 0, width: 24, height: 24 },
    elements,
    ...measureSvgElements(elements),
  };
}

function svgResource(index: number): ContentResource {
  return {
    sha256: hashFor(index),
    kind: "svg",
    mime: "image/svg+xml",
    name: `Sign-${index}.svg`,
    width: 24,
    height: 24,
    byteSize: 300,
    svg: artwork(index),
  };
}

function svgTool(index: number): ToolChestTool {
  return {
    id: `tool_svg_${index}`,
    name: `SVG ${index}`,
    type: "svg",
    mode: "copy",
    payload: {
      assetHash: hashFor(index),
      assetKind: "svg",
      widthPt: 24,
      heightPt: 24,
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
    name: "SVG",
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

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  lookupCalls.hashes = [];
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "favourites" };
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

describe("SVG resource lookup split", () => {
  it("keeps project lookups in project.assets and local lookups in the read-only snapshot index", async () => {
    const resource = svgResource(1);
    const tool = svgTool(1);
    const project = makeProject();
    project.assets.img_svg = {
      id: "img_svg",
      name: resource.name,
      kind: "svg",
      mime: "image/svg+xml",
      sha256: resource.sha256,
      width: resource.width,
      height: resource.height,
      byteSize: resource.byteSize,
      data: "",
      svg: resource.svg,
    };
    store.setProject(project, null);
    const projectResolved = resolveSvgToolResource(tool, "project", project);
    expect(projectResolved?.sha256).toBe(resource.sha256);
    expect(projectResolved?.svg).toEqual(resource.svg);
    expect(lookupCalls.hashes).toEqual([]);
    expect(svgToolResourceMissing(tool, "project", project)).toBe(false);

    const localSet = makeSet("set_local_svg", [tool]);
    const repo = {
      kind: () => "indexeddb" as const,
      load: async () => ({
        sets: [localSet],
        resources: [resource],
        droppedSets: 0,
        migrated: false,
        storage: "indexeddb" as const,
      }),
      commit: async () => ({ ok: true as const }),
      removeResources: async () => ({ ok: true as const }),
    };
    resetLocalLibraryForTests();
    await initializeLocalLibrary(repo, { reset: true });
    const set = createSetForHome("local", { name: "Local SVG" });
    if (set) insertToolForHome("local", set.id, tool);
    const localResolved = resolveSvgToolResource(tool, "local", project);
    expect(localResolved?.sha256).toBe(resource.sha256);
    expect(localResolved).not.toBe(resource);
    expect(lookupCalls.hashes).toContain(`find:${resource.sha256}:svg`);

    // A project tool with no project asset never falls through to the local layer.
    const missingProject = makeProject();
    store.setProject(missingProject, null);
    expect(resolveSvgToolResource(tool, "project", missingProject)).toBeNull();
    expect(svgToolResourceMissing(tool, "project", missingProject)).toBe(true);
    expect(lookupCalls.hashes.filter((call) => call.startsWith("find:")).length).toBe(1);

    const cloneSpy = vi.spyOn(globalThis, "structuredClone");
    expect(svgToolResourceMissing(tool, "local", project)).toBe(false);
    expect(cloneSpy).not.toHaveBeenCalled();
    cloneSpy.mockRestore();

    // Local arming uses the matched local record; placing into the project adds it.
    expect(await armTool("local", set!.id, tool.id)).toBe(true);
    expect(getToolChestState().armed?.svg?.resource?.sha256).toBe(resource.sha256);
    expect(getToolChestState().armed?.svg?.artwork?.elements.length).toBe(1);
    expect(Object.values(store.project!.assets)).toHaveLength(0);
  });
});
