// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeAllDialogs } from "../src/ui/dialogs";
import { store } from "../src/state/store";
import { createProject, defaultDocument } from "../src/model/layers";
import type { ContentResource, Project, ToolChestTool, ToolSet } from "../src/model/types";
import { measureSvgElements } from "../src/model/svgArtwork";
import {
  PACKAGE_WARNING_LOCAL_SET_BYTES,
  PACKAGE_WARNING_TOTAL_BYTES,
  estimatePackageBytes,
  portableProjectJson,
  validatePackagedProjectJson,
} from "../src/features/projectPackage/model";
import {
  localToolSetBytes,
  localToolSetOptions,
  buildToolSetExports,
} from "../src/features/projectPackage/toolSets";
import {
  applyImportedSets,
  buildRawSvgToolFromResource,
  contentResourceFromBytes,
  contentResourceFromRawSvg,
  contentResourceFromSvg,
  flushLocalLibrary,
  getLocalLibraryResources,
  getLocalToolSets,
  initializeLocalLibrary,
  mutateLocalLibrary,
  parseToolsFile,
  promptForPackagedToolSets,
  resetLocalLibraryForTests,
  serializeToolsFile,
  toolSetApproxBytes,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { DEFAULT_PACKAGE_OPTIONS } from "../src/features/projectPackage/model";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7, 8]);

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function imageTool(id: string, hash: string): ToolChestTool {
  return {
    id,
    name: id,
    type: "image",
    mode: "copy",
    payload: {
      assetHash: hash,
      assetKind: "png",
      widthPt: 30,
      heightPt: 20,
      imageMode: "background",
    },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function mediaSet(id: string, name: string, hash: string): ToolSet {
  return {
    id,
    name,
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools: [imageTool(`${id}_a`, hash), imageTool(`${id}_b`, hash)],
  };
}

async function pngResource(): Promise<ContentResource> {
  return contentResourceFromBytes({
    bytes: PNG_BYTES,
    kind: "png",
    name: "Site logo.png",
    width: 2,
    height: 2,
  });
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
});

afterEach(async () => {
  await flushLocalLibrary();
  closeAllDialogs();
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  vi.restoreAllMocks();
});

describe("package resources for local sets and project assets", () => {
  it("estimates resource bytes, writes v2 per-set exports with resources once and parses them", async () => {
    const resource = await pngResource();
    const set = mediaSet("set_media", "Site media", resource.sha256);
    expect(mutateLocalLibrary({ sets: [set], addResources: [resource] })).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const options = localToolSetOptions();
    expect(options).toHaveLength(1);
    expect(options[0].name).toBe("Site media");
    expect(options[0].toolCount).toBe(2);
    expect(options[0].sizeBytes).toBeGreaterThan(toolSetApproxBytes(set));
    expect(
      localToolSetBytes({
        ...DEFAULT_PACKAGE_OPTIONS,
        includeLocalToolSets: true,
        localToolSetIds: ["set_media"],
      }),
    ).toBe(options[0].sizeBytes);
    expect(localToolSetBytes(DEFAULT_PACKAGE_OPTIONS)).toBe(0);

    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_media"],
    });
    expect(exports).toHaveLength(1);
    expect(exports[0].archivePath).toBe("exports/tool-site-media.gridscalr-tools");
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(exports[0].dataBase64), (char) => char.charCodeAt(0)),
    );
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.file.formatVersion).toBe(2);
    expect(parsed?.resources.map((entry) => entry.sha256)).toEqual([resource.sha256]);
    expect(parsed?.file.sets[0].tools).toHaveLength(2);
  });

  it("keeps project-set resources inside the project file automatically without absolute paths", async () => {
    const resource = await pngResource();
    const project = makeProject();
    project.toolChest = {
      version: 1,
      sets: [mediaSet("set_project", "Project media", resource.sha256)],
    };
    project.assets = {
      asset_logo: {
        id: "asset_logo",
        name: resource.name,
        kind: "png",
        mime: "image/png",
        sha256: resource.sha256,
        width: resource.width,
        height: resource.height,
        byteSize: resource.byteSize,
        data: resource.data ?? "",
      },
    };
    const json = portableProjectJson(project, new Map());
    const raw = JSON.parse(json) as {
      assets: Record<string, { sha256?: string; kind?: string; data?: string }>;
    };
    expect(raw.assets.asset_logo.sha256).toBe(resource.sha256);
    expect(raw.assets.asset_logo.kind).toBe("png");
    expect(json).not.toContain("/home/");
    expect(() => validatePackagedProjectJson(json)).not.toThrow();
    const withAsset = estimatePackageBytes(project, DEFAULT_PACKAGE_OPTIONS, 0);
    const stripped = structuredClone(project);
    stripped.assets = {};
    expect(withAsset).toBeGreaterThan(estimatePackageBytes(stripped, DEFAULT_PACKAGE_OPTIONS, 0));
  });

  it("imports v2 resources into the local home with dedup and independent copies", async () => {
    const resource = await pngResource();
    const sourceSet = mediaSet("set_source", "Shared media", resource.sha256);
    const text = await serializeToolsFile([sourceSet], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "local",
      resources: [resource],
    });
    const parsed = (await parseToolsFile(text))!;
    const imported = applyImportedSets(
      "local",
      parsed.file.sets,
      "copy",
      parsed.file.exportedAt,
      "local",
      parsed.resources,
    );
    expect(imported).toHaveLength(1);
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalToolSets().map((set) => set.id)).toEqual([imported[0].id]);
    expect(getLocalLibraryResources().map((entry) => entry.sha256)).toEqual([resource.sha256]);
    // Importing the same file again creates another independent set but dedups the resource.
    const second = applyImportedSets(
      "local",
      parsed.file.sets,
      "copy",
      parsed.file.exportedAt,
      "local",
      parsed.resources,
    );
    expect(second[0].name).toBe("Shared media (2)");
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalToolSets()).toHaveLength(2);
    expect(getLocalLibraryResources()).toHaveLength(1);
    expect(parsed.resources[0].sha256).toBe(resource.sha256);
  });

  it("removes imported project resources and sets together on undo", async () => {
    const resource = await pngResource();
    const text = await serializeToolsFile([mediaSet("set_undo", "Undo media", resource.sha256)], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "local",
      resources: [resource],
    });
    const parsed = (await parseToolsFile(text))!;
    const project = makeProject();
    store.setProject(project, null);
    store.clearHistory();
    const imported = applyImportedSets(
      "project",
      parsed.file.sets,
      "copy",
      parsed.file.exportedAt,
      "local",
      parsed.resources,
    );
    expect(imported).toHaveLength(1);
    expect(Object.keys(store.project!.assets)).toHaveLength(1);
    store.undo();
    expect(store.project!.toolChest).toBeUndefined();
    expect(Object.keys(store.project!.assets)).toEqual([]);
    store.redo();
    expect(store.project!.toolChest?.sets).toHaveLength(1);
    expect(Object.keys(store.project!.assets)).toHaveLength(1);
  });

  it("reaches the recipient prompt with a v2 packaged set and imports its resource", async () => {
    const resource = await pngResource();
    const set = mediaSet("set_prompt", "Prompt media", resource.sha256);
    expect(mutateLocalLibrary({ sets: [set], addResources: [resource] })).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_prompt"],
    });
    expect(exports).toHaveLength(1);
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(exports[0].dataBase64), (char) => char.charCodeAt(0)),
    );
    // Seed the local home with the resource so the prompt import deduplicates it.
    await deleteToolLibraryDb();
    resetLocalLibraryForTests();
    await initializeLocalLibrary();
    const pending = promptForPackagedToolSets([text]);
    await nextFrame();
    const house = [...document.querySelectorAll<HTMLButtonElement>(".dialog-layer button")].find(
      (button) => button.textContent?.includes("Import to computer library"),
    )!;
    house.click();
    await expect(pending).resolves.toBe(1);
    await flushLocalLibrary();
    const imported = getLocalToolSets()[0];
    expect(imported.name).toBe("Prompt media");
    expect(imported.copiedFrom).toMatchObject({ store: "local", setId: "set_prompt" });
    expect(imported.id).not.toBe("set_prompt");
    expect(getLocalLibraryResources().map((entry) => entry.sha256)).toEqual([resource.sha256]);
    expect(imported.tools.map((tool) => tool.type)).toEqual(["image", "image"]);
  });

  it("exposes package warning thresholds above 100 MiB total and 50 MiB per selected local set", () => {
    expect(PACKAGE_WARNING_TOTAL_BYTES).toBe(100 * 1024 * 1024);
    expect(PACKAGE_WARNING_LOCAL_SET_BYTES).toBe(50 * 1024 * 1024);
  });
  it("includes SVG tool resources once in local-set packages without raw markup and imports deduped", async () => {
    const elements = [
      { type: "rect" as const, x: 0, y: 0, width: 20, height: 10, style: { fill: "#e30613" } },
    ];
    const svg = await contentResourceFromSvg({
      name: "Sign.svg",
      artwork: {
        version: 1,
        viewBox: { x: 0, y: 0, width: 20, height: 10 },
        elements,
        ...measureSvgElements(elements),
      },
    });
    const tool: ToolChestTool = {
      id: "tool_svg_pkg",
      name: "Sign",
      type: "svg",
      mode: "copy",
      payload: { assetHash: svg.sha256, assetKind: "svg", widthPt: 15, heightPt: 7.5 },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const set: ToolSet = {
      id: "set_svg_pkg",
      name: "SVG package",
      icon: "toolbox",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [tool, { ...tool, id: "tool_svg_pkg_2", name: "Sign two" }],
    };
    expect(mutateLocalLibrary({ sets: [set], addResources: [svg] })).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const options = localToolSetOptions();
    expect(options[0].sizeBytes).toBeGreaterThan(toolSetApproxBytes(set));
    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_svg_pkg"],
    });
    expect(exports).toHaveLength(1);
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(exports[0].dataBase64), (char) => char.charCodeAt(0)),
    );
    expect(text).not.toContain("<svg");
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.file.formatVersion).toBe(2);
    expect(parsed?.resources).toHaveLength(1);
    expect(parsed?.resources[0]).toMatchObject({
      kind: "svg",
      mime: "image/svg+xml",
      sha256: svg.sha256,
    });
    expect(parsed?.resources[0].data).toBeUndefined();
    expect(parsed?.resources[0].svg?.elements).toHaveLength(1);

    const project = makeProject();
    store.setProject(project, null);
    const imported = applyImportedSets(
      "project",
      parsed!.file.sets,
      "copy",
      parsed!.file.exportedAt,
      "local",
      parsed!.resources,
    );
    expect(imported).toHaveLength(1);
    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({ kind: "svg", mime: "image/svg+xml", data: "" });
    expect(assets[0].svg?.elements).toHaveLength(1);
  });

  it("includes rawSvg resources in local-set exports and project packages with decoded byte accounting", async () => {
    const bytes = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 10"><text>Raw</text></svg>',
    );
    const raw = await contentResourceFromRawSvg({
      bytes,
      name: "Raw badge.svg",
      width: 12,
      height: 10,
    });
    const tool = buildRawSvgToolFromResource(raw, {
      id: "tool_raw_pkg",
      name: "Raw badge",
      now: NOW,
    })!;
    const set = mediaSet("set_raw_pkg", "Raw package", raw.sha256);
    set.tools = [tool, { ...tool, id: "tool_raw_pkg_2", name: "Raw badge 2" }];
    expect(mutateLocalLibrary({ sets: [set], addResources: [raw] })).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const options = localToolSetOptions();
    expect(options[0].sizeBytes).toBeGreaterThan(toolSetApproxBytes(set));
    expect(options[0].sizeBytes).toBeGreaterThanOrEqual(raw.data!.length);

    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_raw_pkg"],
    });
    expect(exports).toHaveLength(1);
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(exports[0].dataBase64), (char) => char.charCodeAt(0)),
    );
    expect(text).not.toContain("<svg");
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.file.formatVersion).toBe(2);
    expect(parsed?.resources[0]).toMatchObject({
      kind: "rawSvg",
      mime: "image/svg+xml",
      sha256: raw.sha256,
      byteSize: bytes.byteLength,
      data: raw.data,
    });
    expect(parsed?.resources[0].svg).toBeUndefined();

    const project = makeProject();
    project.toolChest = { version: 1, sets: [set] };
    project.assets = {
      asset_raw_pkg: {
        id: "asset_raw_pkg",
        name: raw.name,
        kind: "rawSvg",
        mime: "image/svg+xml",
        sha256: raw.sha256,
        width: raw.width,
        height: raw.height,
        byteSize: raw.byteSize,
        data: raw.data ?? "",
      },
    };
    const json = portableProjectJson(project, new Map());
    const packaged = JSON.parse(json) as {
      assets: Record<string, { kind?: string; data?: string; svg?: unknown }>;
    };
    expect(packaged.assets.asset_raw_pkg).toMatchObject({
      kind: "rawSvg",
      data: raw.data,
    });
    expect(packaged.assets.asset_raw_pkg.svg).toBeUndefined();
    expect(() => validatePackagedProjectJson(json)).not.toThrow();
    const withAsset = estimatePackageBytes(project, DEFAULT_PACKAGE_OPTIONS, 0);
    const stripped = structuredClone(project);
    stripped.assets = {};
    expect(withAsset).toBeGreaterThan(estimatePackageBytes(stripped, DEFAULT_PACKAGE_OPTIONS, 0));

    store.setProject(project, null);
    const imported = applyImportedSets(
      "project",
      parsed!.file.sets,
      "copy",
      parsed!.file.exportedAt,
      "local",
      parsed!.resources,
    );
    expect(imported).toHaveLength(1);
    const assets = Object.values(store.project!.assets);
    expect(assets.find((asset) => asset.id !== "asset_raw_pkg")).toBeUndefined();
    expect(store.project!.assets.asset_raw_pkg.data).toBe(raw.data);
  });
});
