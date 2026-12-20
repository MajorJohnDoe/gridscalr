// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../src/state/store";
import { serializeProject as snapshotText } from "../src/state/snapshot";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { ImageAsset, MarkupItem, Project } from "../src/model/types";
import {
  measureSvgElements,
  type SvgArtwork,
  type SvgPathCommand,
  type SvgPrimitive,
} from "../src/model/svgArtwork";
import { canonicalJson } from "../src/model/assets";
import {
  addSvgFilesToSet,
  armTool,
  armedOverrideKeys,
  assignToolsToGroupForHome,
  buildPlacedSvgItem,
  buildSvgToolFromResource,
  contentResourceFromSvg,
  createGroupForHome,
  createSetForHome,
  disarmTool,
  dropToolChestTool,
  flushLocalLibrary,
  getLocalLibraryResources,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  ingestSvgToolInput,
  initializeLocalLibrary,
  insertToolForHome,
  mutateLocalLibrary,
  parseToolsFile,
  placeToolChestCopy,
  resetArmedOverrides,
  resetLocalLibraryForTests,
  saveSvgSelectionAsTool,
  selectedSvgCanBecomeTool,
  serializeToolsFile,
  setArmedSvgOpacity,
  setArmedSvgRotation,
  setArmedSvgSize,
  setArmedRepeat,
  svgOverrideKeys,
  svgToolResourceMissing,
  toolChestGhost,
  updateSvgToolFromSelection,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { selectionHandles } from "../src/canvas/selectionHandles";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g><rect x="2" y="2" width="20" height="20" rx="3" fill="#e30613"/><circle cx="12" cy="12" r="5" fill="#ffffff" fill-opacity="0.5"/></g></svg>`;
const SVG_TWO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><polygon points="0,0 10,0 5,9" fill="blue"/></svg>`;
const INKSCAPE_SVG = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   width="200" height="200" version="1.0" sodipodi:docname="Sign.svg" inkscape:version="1.0">
  <defs id="defs26" />
  <sodipodi:namedview inkscape:zoom="1" inkscape:pageopacity="0" />
  <rect style="enable-background:accumulate;color:#000000;" x="10" y="10" width="20" height="20" fill="#9B2423" id="rect1" />
</svg>`;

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

function svgFile(name: string, text: string): File {
  return new File([text], name, { type: "image/svg+xml" });
}

function artworkRect(id: string): SvgArtwork {
  const commands: SvgPathCommand[] = [
    { op: "M", points: [{ x: 1, y: 1 }] },
    { op: "L", points: [{ x: 20, y: 12 }] },
  ];
  const elements: SvgPrimitive[] = [
    { type: "rect", id, x: 0, y: 0, width: 24, height: 16, style: { fill: "#ff0000" } },
    {
      type: "path",
      commands,
      style: { stroke: "#0000ff", strokeWidth: 2 },
    },
  ];
  return {
    version: 1,
    viewBox: { x: 0, y: 0, width: 24, height: 16 },
    elements,
    ...measureSvgElements(elements),
  };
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
  vi.unstubAllGlobals();
});

describe("SVG tool intake, dedup and batch writes", () => {
  it("ingests SVGs with content hash dedup, specific rejection reasons and unchanged source bytes", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "SVG tools" })!;
    const before = SVG;
    const results = await addSvgFilesToSet("project", set.id, [
      { name: "Sign.svg", file: svgFile("Sign.svg", SVG) },
      { name: "Sign copy.svg", file: svgFile("Sign copy.svg", SVG) },
      { name: "Second.svg", file: svgFile("Second.svg", SVG_TWO) },
      {
        name: "Text.svg",
        file: svgFile("Text.svg", '<svg viewBox="0 0 10 10"><text>Nope</text></svg>'),
      },
      {
        name: "Gradient.svg",
        file: svgFile("Gradient.svg", '<svg viewBox="0 0 10 10"><linearGradient id="g"/></svg>'),
      },
      { name: "Broken.svg", file: svgFile("Broken.svg", "<svg><rect></svg>") },
      {
        name: "Script.svg",
        file: svgFile(
          "Script.svg",
          '<svg viewBox="0 0 10 10"><script>x()</script><rect width="1" height="1"/></svg>',
        ),
      },
      {
        name: "Css.svg",
        file: svgFile(
          "Css.svg",
          '<svg viewBox="0 0 10 10"><rect width="1" height="1" style="fill:url(#g)"/></svg>',
        ),
      },
      { name: "notes.txt", file: new File(["hello"], "notes.txt", { type: "text/plain" }) },
    ]);
    expect(results.map((entry) => entry.status)).toEqual([
      "added",
      "reused",
      "added",
      "rejected",
      "rejected",
      "rejected",
      "rejected",
      "rejected",
      "rejected",
    ]);
    expect(results[3].message).toContain("text elements");
    expect(results[4].message).toContain("gradients");
    expect(results[5].message).toContain("well-formed XML");
    expect(results[6].message).toContain("scripts");
    expect(results[7].message).toContain("url()");
    expect(results[8].message).toContain("Not an SVG file");
    expect(results[0].artwork?.viewBox).toEqual({ x: 0, y: 0, width: 24, height: 24 });

    const tools = getProjectToolSets()[0].tools;
    expect(tools).toHaveLength(3);
    expect(tools.every((tool) => tool.type === "svg" && tool.mode === "copy")).toBe(true);
    expect(tools[0].payload).toMatchObject({
      assetKind: "svg",
      widthPt: 18,
      heightPt: 18,
    });
    expect(tools[0].payload?.assetHash).toMatch(/^[0-9a-f]{64}$/);
    expect(tools[0].payload?.imageMode).toBeUndefined();
    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(2);
    expect(assets.every((asset) => asset.kind === "svg" && asset.mime === "image/svg+xml")).toBe(
      true,
    );
    expect(assets.every((asset) => asset.data === "" && asset.svg !== undefined)).toBe(true);
    expect(assets.map((asset) => asset.sha256)).toEqual(
      expect.arrayContaining([tools[0].payload?.assetHash, tools[2].payload?.assetHash]),
    );
    expect(assets.map((asset) => asset.sha256).sort()).toEqual(
      [tools[0].payload!.assetHash!, tools[2].payload!.assetHash!].sort(),
    );
    expect(SVG).toBe(before);
  });

  it("ingests Inkscape/Wikimedia editor metadata as a normalized SVG resource", async () => {
    const result = await ingestSvgToolInput({
      name: "Sign.svg",
      file: svgFile("Sign.svg", INKSCAPE_SVG),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.artwork.viewBox).toEqual({ x: 0, y: 0, width: 200, height: 200 });
    expect(result.artwork.elements).toHaveLength(1);
    expect(result.artwork.elements[0]).toMatchObject({
      type: "rect",
      id: "rect1",
      style: { fill: "#9b2423" },
    });
    expect(result.resource).toMatchObject({
      kind: "svg",
      mime: "image/svg+xml",
      width: 200,
      height: 200,
    });
    expect(canonicalJson(result.resource.svg)).toBe(canonicalJson(result.artwork));
    expect(canonicalJson(result.resource.svg)).not.toMatch(
      /namedview|defs|inkscape|sodipodi|http:\/\/|enable-background/i,
    );
  });

  it("commits a project batch as one undo step and a local batch as one library write", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Batch" })!;
    store.clearHistory();
    const results = await addSvgFilesToSet("project", set.id, [
      { name: "A.svg", file: svgFile("A.svg", SVG) },
      { name: "B.svg", file: svgFile("B.svg", SVG_TWO) },
      { name: "Copy.svg", file: svgFile("Copy.svg", SVG) },
      { name: "Bad.svg", file: svgFile("Bad.svg", "<svg>") },
    ]);
    expect(results.map((entry) => entry.status)).toEqual(["added", "added", "reused", "rejected"]);
    expect(getProjectToolSets()[0].tools).toHaveLength(3);
    expect(Object.values(store.project!.assets)).toHaveLength(2);
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(store.project!.assets).toEqual({});
    store.redo();
    expect(getProjectToolSets()[0].tools).toHaveLength(3);
    expect(Object.values(store.project!.assets)).toHaveLength(2);

    const localSet = createSetForHome("local", { name: "Local SVG" })!;
    await flushLocalLibrary();
    const localResults = await addSvgFilesToSet("local", localSet.id, [
      { name: "A.svg", file: svgFile("A.svg", SVG) },
      { name: "B.svg", file: svgFile("B.svg", SVG_TWO) },
    ]);
    expect(localResults.map((entry) => entry.status)).toEqual(["added", "added"]);
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalToolSets()[0].tools).toHaveLength(2);
    expect(getLocalToolSets()[0].tools.every((tool) => tool.type === "svg")).toBe(true);
    expect(getLocalLibraryResources().map((resource) => resource.kind)).toEqual(["svg", "svg"]);
    expect(
      getLocalLibraryResources().every(
        (resource) => resource.data === undefined && resource.svg !== undefined,
      ),
    ).toBe(true);
  });

  it("rejects overflowing transform products with a specific localized reason", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "SVG overflow" })!;
    const thirty = Array.from({ length: 30 }, () => "scale(1000000)").join(" ");
    const overflow = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g transform="${thirty}"><g transform="${thirty}"><rect width="1" height="1" fill="#ff0000"/></g></g></svg>`;
    const results = await addSvgFilesToSet("project", set.id, [
      { name: "Overflow.svg", file: svgFile("Overflow.svg", overflow) },
    ]);
    expect(results[0].status).toBe("rejected");
    expect(results[0].message).toBe("Invalid SVG attribute value: transform.");
    expect(results[0].message).not.toContain("could not be imported");
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
  });

  it("ingests a native path input once and rejects over-limit raw bytes before parsing", async () => {
    const huge = new File(
      [`<svg viewBox="0 0 1 1">${" ".repeat(2 * 1024 * 1024)}</svg>`],
      "Huge.svg",
      {
        type: "image/svg+xml",
      },
    );
    const result = await ingestSvgToolInput({ name: huge.name, file: huge });
    expect(result).toMatchObject({ ok: false, code: "tooLarge" });
    const unsupported = await ingestSvgToolInput({
      name: "pic.png",
      file: new File([new Uint8Array([1, 2])], "pic.png", { type: "image/png" }),
    });
    expect(unsupported).toMatchObject({ ok: false, code: "unsupportedFile" });
    const ok = await ingestSvgToolInput({ name: "Sign.svg", file: svgFile("Sign.svg", SVG) });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(await contentResourceFromSvg({ name: "Sign.svg", artwork: ok.artwork })).toEqual(
        ok.resource,
      );
    }
  });
});

describe("SVG tool placement and edit independence", () => {
  async function projectWithSvgTool() {
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "SVG tools" })!;
    const results = await addSvgFilesToSet("project", set.id, [
      { name: "Sign.svg", file: svgFile("Sign.svg", SVG) },
    ]);
    expect(results[0].status).toBe("added");
    return { set: set.id, toolId: results[0].toolId! };
  }

  it("arms with a vector ghost, places an annotation image item in one undo step and reuses the asset", async () => {
    const { set, toolId } = await projectWithSvgTool();
    const asset = Object.values(store.project!.assets)[0];
    store.clearHistory();
    expect(await armTool("project", set, toolId)).toBe(true);
    expect(store.ui.activeTool).toBe("image");
    const ghost = toolChestGhost({ x: 100, y: 100 });
    expect(ghost).toMatchObject({ kind: "toolChestSvg", opacity: 1, rotation: 0 });
    if (ghost?.kind === "toolChestSvg") {
      expect(ghost.artwork).toBeDefined();
      expect(ghost.points).toEqual([
        { x: 91, y: 91 },
        { x: 109, y: 109 },
      ]);
    }
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed).toMatchObject({
      kind: "image",
      points: [
        { x: 91, y: 91 },
        { x: 109, y: 109 },
      ],
      opacity: 1,
      image: { assetId: asset.id, mode: "annotation" },
    });
    expect(
      selectionHandles(placed, (point) => point).some((handle) => handle.role === "rotate"),
    ).toBe(true);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      assetHash: asset.sha256,
      assetKind: "svg",
      widthPt: 18,
      heightPt: 18,
    });

    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    store.redo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(1);

    expect(placeToolChestCopy({ x: 200, y: 200 })).toBe(true);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(2);
  });

  it("applies temporary rotation, opacity and size overrides without writing the tool", async () => {
    const { set, toolId } = await projectWithSvgTool();
    expect(await armTool("project", set, toolId)).toBe(true);
    setArmedSvgRotation(45);
    setArmedSvgOpacity(0.25);
    setArmedSvgSize("width", 40);
    const armed = getToolChestState().armed!;
    expect(armedOverrideKeys(armed)).toEqual(
      expect.arrayContaining(["svgRotation", "svgOpacity", "svgSize"]),
    );
    expect(svgOverrideKeys(armed)).toEqual(
      expect.arrayContaining(["svgRotation", "svgOpacity", "svgSize"]),
    );
    const ghost = toolChestGhost({ x: 0, y: 0 });
    if (ghost?.kind === "toolChestSvg") {
      expect(ghost).toMatchObject({ opacity: 0.25, rotation: 45 });
      expect(ghost.points).toEqual([
        { x: -20, y: -20 },
        { x: 20, y: 20 },
      ]);
    }
    expect(placeToolChestCopy({ x: 0, y: 0 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed).toMatchObject({
      opacity: 0.25,
      rotation: 45,
      points: [
        { x: -20, y: -20 },
        { x: 20, y: 20 },
      ],
      image: { mode: "annotation" },
    });
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      widthPt: 18,
      heightPt: 18,
    });
    expect(getProjectToolSets()[0].tools[0].payload?.rotation).toBeUndefined();
    expect(armedOverrideKeys(getToolChestState().armed)).toEqual([]);
    resetArmedOverrides(getToolChestState().armed);
    setArmedRepeat(false);
    expect(placeToolChestCopy({ x: 50, y: 50 })).toBe(true);
    expect(getToolChestState().armed).toBeNull();
  });

  it("places a local tool into the project and removes the new asset with undo", async () => {
    const ingested = await ingestSvgToolInput({
      name: "Local.svg",
      file: svgFile("Local.svg", SVG),
    });
    expect(ingested.ok).toBe(true);
    if (!ingested.ok) return;
    const localSet = {
      id: "set_local_svg",
      name: "Local SVG",
      icon: "toolbox",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [
        buildSvgToolFromResource(ingested.resource, {
          id: "tool_local_svg",
          name: "Local",
          now: NOW,
        })!,
      ],
    };
    expect(mutateLocalLibrary({ sets: [localSet], addResources: [ingested.resource] })).toEqual({
      ok: true,
    });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const project = makeProject();
    store.setProject(project, null);
    store.clearHistory();
    expect(await armTool("local", localSet.id, "tool_local_svg")).toBe(true);
    expect(placeToolChestCopy({ x: 40, y: 50 })).toBe(true);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(Object.values(store.project!.assets)[0]).toMatchObject({
      kind: "svg",
      mime: "image/svg+xml",
    });
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.kind).toBe("image");
    expect(placed.image?.mode).toBe("annotation");
    store.undo();
    expect(Object.values(store.project!.assets)).toHaveLength(0);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
  });

  it("supports tile drop and refuses hidden/locked layers, view-only sessions and missing resources", async () => {
    const { set, toolId } = await projectWithSvgTool();
    expect(
      await dropToolChestTool({ source: "project", setId: set, toolId }, { x: 220, y: 180 }),
    ).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.points).toEqual([
      { x: 211, y: 171 },
      { x: 229, y: 189 },
    ]);

    disarmTool();
    await armTool("project", set, toolId);
    const draw = layersForKind(store.project!, "draw")[0];
    store.project!.activeLayerId = draw.id;
    const before = store.project!.layers.flatMap((layer) => layer.items).length;
    draw.locked = true;
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before);
    draw.locked = false;
    draw.visible = false;
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(before);
    draw.visible = true;

    disarmTool();
    store.setReadOnly(true);
    expect(await armTool("project", set, toolId)).toBe(false);
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(false);
    store.setReadOnly(false);

    disarmTool();
    const missingProject = makeProject();
    store.setProject(missingProject, null);
    const missingSet = createSetForHome("project", { name: "Missing" })!;
    const missingTool = buildSvgToolFromResource(
      await contentResourceFromSvg({ name: "M.svg", artwork: artworkRect("m") }),
      { id: "tool_missing", name: "Missing", now: NOW },
    )!;
    insertToolForHome("project", missingSet.id, missingTool);
    expect(svgToolResourceMissing(missingTool, "project")).toBe(true);
    expect(await armTool("project", missingSet.id, missingTool.id)).toBe(true);
    expect(toolChestGhost({ x: 0, y: 0 })?.kind).toBe("toolChestSvg");
    expect(placeToolChestCopy({ x: 10, y: 10 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(() => toolChestGhost({ x: 0, y: 0 })).not.toThrow();
  });

  it("saves and updates a placed SVG item as a tool across homes without mutating the item or tool", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const resource = await contentResourceFromSvg({
      name: "Mark.svg",
      artwork: artworkRect("mark"),
    });
    const asset: ImageAsset = {
      id: "img_mark",
      name: "Mark.svg",
      kind: "svg",
      mime: "image/svg+xml",
      sha256: resource.sha256,
      width: resource.width,
      height: resource.height,
      byteSize: resource.byteSize,
      data: "",
      svg: structuredClone(resource.svg!),
    };
    project.assets[asset.id] = asset;
    const layer = layersForKind(project, "draw")[0];
    const item: MarkupItem = buildPlacedSvgItem({
      assetId: asset.id,
      anchor: { x: 100, y: 100 },
      pageId: project.pages[0].id,
      now: NOW,
      newId: "item_svg",
      settings: { rotation: 30, opacity: 0.6, widthPt: 80, heightPt: 40 },
      label: "Mark.svg",
    });
    layer.items.push(item);
    store.setSelection({ layerId: layer.id, itemId: item.id });
    expect(selectedSvgCanBecomeTool()).toBe(true);

    const saved = await saveSvgSelectionAsTool({
      name: "Mark tool",
      homes: ["project", "local"],
      setIds: {},
      newSetName: "Saved SVG",
    });
    expect(saved?.project).toBeDefined();
    expect(saved?.local).toBeDefined();
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const projectTool = getProjectToolSets()[0].tools[0];
    expect(projectTool).toMatchObject({ name: "Mark tool", type: "svg", mode: "copy" });
    expect(projectTool.payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "svg",
      widthPt: 80,
      heightPt: 40,
      opacity: 0.6,
      rotation: 30,
    });
    expect(project.layers.flatMap((entry) => entry.items)).toHaveLength(1);
    expect(getLocalToolSets()[0].tools[0].type).toBe("svg");
    expect(getLocalLibraryResources()).toHaveLength(1);

    const placedPayloadBefore = structuredClone(projectTool.payload);
    const projectSvgSet = getProjectToolSets()[0];
    const svgGroup = createGroupForHome("project", projectSvgSet.id, "Marks")!;
    assignToolsToGroupForHome("project", projectSvgSet.id, [projectTool.id], svgGroup.id);
    item.points = [
      { x: 10, y: 20 },
      { x: 60, y: 40 },
    ];
    item.opacity = 0.9;
    expect(
      await updateSvgToolFromSelection("project", getProjectToolSets()[0].id, projectTool.id),
    ).toBe(true);
    const updated = getProjectToolSets()[0].tools[0];
    expect(updated.payload).toMatchObject({ widthPt: 50, heightPt: 20, opacity: 0.9 });
    expect(updated.payload?.assetHash).toBe(placedPayloadBefore?.assetHash);
    expect(updated.groupId).toBe(svgGroup.id);
    expect(project.layers.flatMap((entry) => entry.items)[0].opacity).toBe(0.9);
    expect(projectTool.payload?.widthPt).toBe(80);
  });

  it("exports and imports an SVG tool set through v2 exchange without raw markup or source changes", async () => {
    const { set } = await projectWithSvgTool();
    const fullSet = getProjectToolSets().find((entry) => entry.id === set)!;
    const resources = Object.values(store.project!.assets).map((asset) => ({
      sha256: asset.sha256!,
      kind: "svg" as const,
      mime: "image/svg+xml" as const,
      name: asset.name,
      width: asset.width,
      height: asset.height,
      byteSize: asset.byteSize,
      svg: asset.svg,
    }));
    const text = await serializeToolsFile([fullSet], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
      resources,
    });
    expect(JSON.parse(text).formatVersion).toBe(2);
    expect(text).not.toContain("<svg");
    expect(text).not.toContain("script");
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.resources).toHaveLength(1);
    expect(parsed?.resources[0].kind).toBe("svg");
    expect(parsed?.resources[0].data).toBeUndefined();
    expect(parsed?.resources[0].svg?.elements.length).toBeGreaterThan(0);
  });
});

describe("SVG tool history and large-set performance", () => {
  it("omits SVG artwork payloads from undo snapshots while undo/redo restores them", async () => {
    const artwork = artworkRect("a");
    const resource = await contentResourceFromSvg({ name: "Large.svg", artwork });
    const project = makeProject();
    project.assets.img_svg = {
      id: "img_svg",
      name: "Large.svg",
      kind: "svg",
      mime: "image/svg+xml",
      sha256: resource.sha256,
      width: resource.width,
      height: resource.height,
      byteSize: resource.byteSize,
      data: "",
      svg: structuredClone(artwork),
    };
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "SVG" })!;
    insertToolForHome(
      "project",
      set.id,
      buildSvgToolFromResource(resource, { id: "tool_svg", name: "SVG", now: NOW })!,
    );
    store.clearHistory();
    expect(await armTool("project", set.id, "tool_svg")).toBe(true);
    expect(placeToolChestCopy({ x: 50, y: 50 })).toBe(true);
    const snapshot = snapshotText(store.project!);
    expect(snapshot).not.toContain('"elements"');
    expect(snapshot).not.toContain('"viewBox"');
    expect(snapshot).toContain(resource.sha256);
    expect(snapshot.length).toBeLessThan(7000);
    expect(snapshot.length).toBeLessThan(canonicalJson(artwork).length + 5000);
    store.undo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    expect(store.project!.assets.img_svg.svg).toEqual(artwork);
    store.redo();
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(1);
    expect(store.project!.assets.img_svg.svg).toEqual(artwork);
  });

  it("keeps a large SVG set and its history edits within the performance gate", async () => {
    const assets: Record<string, ImageAsset> = {};
    const tools: ReturnType<typeof buildSvgToolFromResource>[] = [];
    for (let index = 0; index < 24; index += 1) {
      const commands: SvgPathCommand[] = Array.from({ length: 60 }, (_, point) =>
        point === 0
          ? { op: "M", points: [{ x: point, y: point }] }
          : { op: "L", points: [{ x: point, y: point + 1 }] },
      );
      const elements: SvgPrimitive[] = [
        {
          type: "path",
          id: `shape_${index}`,
          commands,
          style: { stroke: "#123456", strokeWidth: 1, fill: "none" },
        },
      ];
      const artwork: SvgArtwork = {
        version: 1,
        viewBox: { x: 0, y: 0, width: 64, height: 64 },
        elements,
        ...measureSvgElements(elements),
      };
      const resource = await contentResourceFromSvg({ name: `Shape-${index}.svg`, artwork });
      assets[`img_${index}`] = {
        id: `img_${index}`,
        name: resource.name,
        kind: "svg",
        mime: "image/svg+xml",
        sha256: resource.sha256,
        width: resource.width,
        height: resource.height,
        byteSize: resource.byteSize,
        data: "",
        svg: artwork,
      };
      for (let copy = 0; copy < 5; copy += 1) {
        tools.push(
          buildSvgToolFromResource(resource, {
            id: `tool_${index}_${copy}`,
            name: `Shape ${index}`,
            now: NOW,
          })!,
        );
      }
    }
    const project = makeProject();
    project.assets = assets;
    project.toolChest = {
      version: 1,
      sets: [
        {
          id: "set_svg_large",
          name: "Large SVG",
          icon: "toolbox",
          tags: [],
          favorite: false,
          order: 0,
          revision: 1,
          updatedAt: NOW,
          tools: tools.filter((tool): tool is NonNullable<typeof tool> => Boolean(tool)),
        },
      ],
    };
    const artworkBytes = Object.values(assets).reduce(
      (total, asset) => total + canonicalJson(asset.svg).length,
      0,
    );
    store.setProject(project, null);
    store.clearHistory();
    const samples: number[] = [];
    for (let index = 0; index < 20; index += 1) {
      const started = performance.now();
      store.mutate((next) => {
        const tool = next.toolChest?.sets[0]?.tools[index % tools.length];
        if (tool) tool.name = `Shape ${index}`;
      });
      samples.push(performance.now() - started);
    }
    samples.sort((left, right) => left - right);
    const p95 = samples[Math.floor(samples.length * 0.95)];
    const snapshot = snapshotText(store.project!);
    expect(snapshot.length).toBeLessThan(artworkBytes);
    expect(snapshot).not.toContain('"elements"');
    expect(snapshot).not.toContain('"viewBox"');
    expect(p95).toBeLessThan(100);
  });
});
