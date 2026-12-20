// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  defaultRawSvgInspectClient,
  defaultRawSvgRasterClient,
  inspectRawSvg,
  rawSvgRasterController,
  type RawSvgRenderOutcome,
} from "../src/features/rawSvgRaster";
import {
  addRawSvgFilesToSet,
  addSvgFilesToSet,
  applyImportedSets,
  armTool,
  assignToolsToGroupForHome,
  buildPlacedSvgItem,
  buildRawSvgToolFromResource,
  contentResourceFromRawSvg,
  contentResourceFromSvg,
  copySetToHome,
  createGroupForHome,
  createSetForHome,
  disarmTool,
  flushLocalLibrary,
  getLocalLibraryResources,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  ingestRawSvgToolInput,
  initializeLocalLibrary,
  itemIsRawSvgAsset,
  parseToolsFile,
  placeToolChestCopy,
  rawSvgRejectionMessage,
  rawSvgResourceFromAsset,
  resetLocalLibraryForTests,
  saveRawSvgSelectionAsTool,
  selectedItemIsRawSvgAsset,
  selectedRawSvgCanBecomeTool,
  selectedSvgCanBecomeTool,
  serializeToolsFile,
  svgToolResourceMissing,
  toolChestGhost,
  updateRawSvgToolFromSelection,
  updateSvgToolFromSelection,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { base64ToBytes, bytesToBase64 } from "../src/io/base64";
import { parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { measureSvgElements } from "../src/model/svgArtwork";
import {
  RAW_SVG_DATA_URL_PREFIX,
  RAW_SVG_MAX_BYTES,
  RAW_SVG_RENDERER_VERSION,
} from "../src/model/rawSvg";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { serializeProject as snapshotText } from "../src/state/snapshot";
import { REAL_PNG_1X1_BASE64 } from "./helpers/rawSvg";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const REAL_PNG = base64ToBytes(REAL_PNG_1X1_BASE64);
const ACCEPTED_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" fill="#e30613"/></svg>`;
const REJECTED_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><text x="1" y="10">Raw fallback</text></svg>`;
const OTHER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 8"><linearGradient id="g"/><rect width="10" height="8" fill="url(#g)"/></svg>`;

function bytesOf(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function sha256Of(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function svgFile(name: string, text: string): File {
  return new File([text], name, { type: "image/svg+xml" });
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  rawSvgRasterController.clear();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "favourites" };
  getToolChestState().recent = [];
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(true);
  vi.spyOn(defaultRawSvgRasterClient, "render").mockResolvedValue(REAL_PNG);
  vi.spyOn(defaultRawSvgInspectClient, "inspect").mockResolvedValue({
    width: 24,
    height: 12,
    renderer: RAW_SVG_RENDERER_VERSION,
  });
});

afterEach(async () => {
  vi.useRealTimers();
  disarmTool();
  await flushLocalLibrary().catch(() => undefined);
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  rawSvgRasterController.clear();
  vi.restoreAllMocks();
});

describe("explicit raw SVG fallback intake", () => {
  it("keeps accepted SVG files on the normalized vector path and only offers rejected files a raw candidate", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "SVG tools" })!;
    const rejected = svgFile("Rejected.svg", REJECTED_SVG);
    const rejectedBytes = new Uint8Array(await rejected.arrayBuffer());
    const results = await addSvgFilesToSet("project", set.id, [
      { name: "Accepted.svg", file: svgFile("Accepted.svg", ACCEPTED_SVG) },
      { name: "Rejected.svg", file: rejected },
    ]);
    expect(results.map((entry) => entry.status)).toEqual(["added", "rejected"]);
    expect(results[0].message).toContain("added as an SVG tool");
    expect(results[0].rawFallback).toBeUndefined();
    expect(results[0].rawResource).toBeUndefined();
    expect(results[1].message).toContain("SVG text elements");
    expect(results[1].rawFallback?.name).toBe("Rejected.svg");
    expect(results[1].rawFallback?.bytes).toEqual(rejectedBytes);
    expect(defaultRawSvgInspectClient.inspect).not.toHaveBeenCalled();

    const tools = getProjectToolSets()[0].tools;
    expect(tools).toHaveLength(1);
    expect(tools[0].payload).toMatchObject({ assetKind: "svg" });
    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({ kind: "svg", mime: "image/svg+xml", data: "" });
    expect(assets[0].svg).toBeDefined();
    expect(await rejected.text()).toBe(REJECTED_SVG);
  });

  it("hashes raw bytes, asks svg_inspect_raw for trusted dimensions and stores an opaque resource", async () => {
    const source = svgFile("Raster.svg", REJECTED_SVG);
    const bytes = bytesOf(REJECTED_SVG);
    const expectedHash = sha256Of(bytes);
    const result = await ingestRawSvgToolInput({ name: "Raster.svg", file: source });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(defaultRawSvgInspectClient.inspect).toHaveBeenCalledTimes(1);
    expect(vi.mocked(defaultRawSvgInspectClient.inspect).mock.calls[0]).toEqual([
      `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(bytes)}`,
      expectedHash,
    ]);
    expect(result.info).toEqual({
      width: 24,
      height: 12,
      renderer: RAW_SVG_RENDERER_VERSION,
    });
    expect(result.resource).toEqual({
      sha256: expectedHash,
      kind: "rawSvg",
      mime: "image/svg+xml",
      name: "Raster.svg",
      width: 24,
      height: 12,
      byteSize: bytes.byteLength,
      data: `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(bytes)}`,
    });
    expect("svg" in result.resource).toBe(false);
    expect(result.previewPng).toEqual(REAL_PNG);
    expect(result.previewColor).toBe("#7aa2f7");
    expect(defaultRawSvgRasterClient.render).toHaveBeenCalledTimes(1);
    expect(vi.mocked(defaultRawSvgRasterClient.render).mock.calls[0][0]).toMatchObject({
      sha256: expectedHash,
      data: result.resource.data,
      targetWidth: 256,
      targetHeight: 256,
      defaultColor: "#7aa2f7",
    });
    expect(await source.text()).toBe(REJECTED_SVG);
  });

  it("rejects over-limit, unsupported, malformed, native-error, timeout and browser-fallback inputs without writing", async () => {
    const tooLarge = new Uint8Array(RAW_SVG_MAX_BYTES + 1);
    expect(await ingestRawSvgToolInput({ name: "Huge.svg", bytes: tooLarge })).toEqual({
      ok: false,
      code: "tooLarge",
    });
    expect(
      await ingestRawSvgToolInput({ name: "notes.txt", file: new File(["x"], "notes.txt") }),
    ).toEqual({ ok: false, code: "unsupportedFile" });
    expect(await ingestRawSvgToolInput({ name: "Empty.svg", bytes: new Uint8Array() })).toEqual({
      ok: false,
      code: "svgInvalidData",
    });
    expect(defaultRawSvgInspectClient.inspect).toHaveBeenCalledTimes(0);

    vi.mocked(defaultRawSvgInspectClient.inspect).mockRejectedValueOnce({
      code: "svgScriptForbidden",
      detail: "script",
    });
    const scriptRejected = await ingestRawSvgToolInput({
      name: "Script.svg",
      bytes: bytesOf("<svg><script>x()</script></svg>"),
    });
    expect(scriptRejected).toEqual({ ok: false, code: "svgScriptForbidden", detail: "script" });
    expect(rawSvgRejectionMessage("svgScriptForbidden", "script")).toContain("script");

    vi.mocked(defaultRawSvgInspectClient.inspect).mockRejectedValueOnce({
      code: "svgComplexityLimit",
      detail: "feTurbulence",
    });
    expect(
      await ingestRawSvgToolInput({
        name: "Complex.svg",
        bytes: bytesOf("<svg/>"),
      }),
    ).toMatchObject({ ok: false, code: "svgComplexityLimit", detail: "feTurbulence" });

    vi.mocked(defaultRawSvgInspectClient.inspect).mockResolvedValueOnce({
      width: 0,
      height: 12,
      renderer: RAW_SVG_RENDERER_VERSION,
    });
    expect(
      await ingestRawSvgToolInput({ name: "BadSize.svg", bytes: bytesOf("<svg/>") }),
    ).toMatchObject({ ok: false, code: "svgInvalidSize" });

    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(false);
    const availableSpy = vi.mocked(defaultRawSvgInspectClient.inspect);
    availableSpy.mockClear();
    expect(await ingestRawSvgToolInput({ name: "Browser.svg", bytes: bytesOf("<svg/>") })).toEqual({
      ok: false,
      code: "rawSvgRendererUnavailable",
    });
    expect(availableSpy).not.toHaveBeenCalled();

    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(true);
    availableSpy.mockRejectedValueOnce({ code: "svgRenderTimeout", detail: "" });
    await expect(
      ingestRawSvgToolInput({ name: "Slow.svg", bytes: bytesOf("<svg/>") }),
    ).resolves.toEqual({ ok: false, code: "svgRenderTimeout" });
    expect(rawSvgRejectionMessage("svgRenderTimeout")).toContain("took too long");
  });

  it("validates the native preview before committing and surfaces render failure or timeout without partial data", async () => {
    store.setProject(makeProject(), null);
    const projectSet = createSetForHome("project", { name: "Preview failures" })!;
    const localSet = createSetForHome("local", { name: "Local preview failures" })!;
    const bytes = bytesOf(REJECTED_SVG);
    const failingPreview = (code: string, detail = ""): (() => Promise<RawSvgRenderOutcome>) => {
      return async () => ({ ok: false, failure: { code, detail } });
    };
    store.clearHistory();

    const projectFailure = await addRawSvgFilesToSet(
      "project",
      projectSet.id,
      [{ name: "Paint.svg", bytes }],
      { renderPreview: failingPreview("svgRenderFailed", "paint") },
    );
    expect(projectFailure[0]).toMatchObject({ status: "rejected", code: "svgRenderFailed" });
    expect(projectFailure[0].message).toContain("The SVG could not be rendered.");
    expect(projectFailure[0].message).toContain("paint");
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    expect(store.canUndo).toBe(false);

    const localFailure = await addRawSvgFilesToSet(
      "local",
      localSet.id,
      [{ name: "LocalPaint.svg", bytes }],
      { renderPreview: failingPreview("svgRenderFailed", "paint") },
    );
    expect(localFailure[0]).toMatchObject({ status: "rejected", code: "svgRenderFailed" });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalToolSets()[0].tools).toEqual([]);
    expect(getLocalLibraryResources()).toEqual([]);

    const timeout = await addRawSvgFilesToSet(
      "project",
      projectSet.id,
      [{ name: "Timeout.svg", bytes }],
      { renderPreview: failingPreview("svgRenderTimeout") },
    );
    expect(timeout[0]).toMatchObject({ status: "rejected", code: "svgRenderTimeout" });
    expect(timeout[0].message).toContain("took too long");
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    expect(store.canUndo).toBe(false);

    const retried = await addRawSvgFilesToSet("project", projectSet.id, [
      { name: "Paint.svg", bytes },
    ]);
    expect(retried[0]).toMatchObject({ status: "added", rawPreviewColor: "#7aa2f7" });
    expect(retried[0].rawPreviewPng).toEqual(REAL_PNG);
    expect(getProjectToolSets()[0].tools).toHaveLength(1);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
  });

  it("keeps inspectRawSvg bounded with a direct structured timeout and browser guard", async () => {
    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(false);
    await expect(
      inspectRawSvg(`${RAW_SVG_DATA_URL_PREFIX}${btoa("<svg/>")}`, "a".repeat(64)),
    ).resolves.toEqual({ ok: false, failure: { code: "rawSvgRendererUnavailable", detail: "" } });
    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(true);
    vi.spyOn(defaultRawSvgInspectClient, "inspect").mockImplementationOnce(
      () => new Promise(() => undefined),
    );
    vi.useFakeTimers();
    const pending = inspectRawSvg(`${RAW_SVG_DATA_URL_PREFIX}${btoa("<svg/>")}`, "b".repeat(64), {
      timeoutMs: 50,
    });
    await vi.advanceTimersByTimeAsync(60);
    await expect(pending).resolves.toEqual({
      ok: false,
      failure: { code: "svgRenderTimeout", detail: "" },
    });
  });
});

describe("confirmed raw fallback tool writes and placement", () => {
  it("writes a project batch as one undo step, dedupes source bytes and never puts raw data in undo snapshots", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "Raw tools" })!;
    store.clearHistory();
    const source = bytesOf(REJECTED_SVG);
    const results = await addRawSvgFilesToSet("project", set.id, [
      { name: "Raw.svg", bytes: source },
      { name: "Copy.svg", bytes: source },
      { name: "Gradient.svg", bytes: bytesOf(OTHER_SVG) },
    ]);
    expect(results.map((entry) => entry.status)).toEqual(["added", "reused", "added"]);
    expect(results[0].message).toContain("raw SVG fallback tool");
    expect(results[0].rawResource?.kind).toBe("rawSvg");
    expect(getProjectToolSets()[0].tools).toHaveLength(3);
    expect(
      getProjectToolSets()[0].tools.every(
        (tool) =>
          tool.type === "svg" &&
          tool.mode === "copy" &&
          tool.payload?.assetKind === "rawSvg" &&
          tool.payload?.widthPt === 18 &&
          tool.payload?.heightPt === 9,
      ),
    ).toBe(true);
    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(2);
    expect(assets.every((asset) => asset.kind === "rawSvg" && asset.svg === undefined)).toBe(true);
    const hashes = assets.map((asset) => asset.sha256);
    expect(hashes).toEqual(
      expect.arrayContaining([sha256Of(source), sha256Of(bytesOf(OTHER_SVG))]),
    );
    const snapshot = snapshotText(store.project!);
    expect(snapshot).not.toContain(RAW_SVG_DATA_URL_PREFIX);
    expect(snapshot).not.toContain("<svg");
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    store.redo();
    expect(getProjectToolSets()[0].tools).toHaveLength(3);
    expect(Object.values(store.project!.assets)).toHaveLength(2);
    expect(new TextDecoder().decode(source)).toBe(REJECTED_SVG);

    const serialized = serializeProject(store.project!);
    const reopened = parseProjectWithReport(serialized).project;
    expect(Object.values(reopened.assets)).toHaveLength(2);
    expect(Object.values(reopened.assets)[0].data).toContain(RAW_SVG_DATA_URL_PREFIX);
    const reopenedSnapshot = snapshotText(reopened);
    expect(reopenedSnapshot).not.toContain(RAW_SVG_DATA_URL_PREFIX);
    expect(reopenedSnapshot).not.toContain("<svg");
  });

  it("stages a local fallback tool, copies it into the project in one placement undo step and refuses hidden/locked or view-only targets", async () => {
    const localSet = createSetForHome("local", { name: "Local raw" })!;
    const bytes = bytesOf(REJECTED_SVG);
    const added = await addRawSvgFilesToSet("local", localSet.id, [
      { name: "LocalRaw.svg", bytes },
    ]);
    expect(added[0].status).toBe("added");
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalToolSets()[0].tools[0].payload).toMatchObject({
      assetKind: "rawSvg",
      assetHash: sha256Of(bytes),
    });
    expect(getLocalLibraryResources()).toHaveLength(1);
    expect(getLocalLibraryResources()[0]).toMatchObject({ kind: "rawSvg", byteSize: bytes.length });
    const localTool = getLocalToolSets()[0].tools[0];
    const cloneSpy = vi.spyOn(globalThis, "structuredClone");
    expect(svgToolResourceMissing(localTool, "local", makeProject())).toBe(false);
    expect(cloneSpy).not.toHaveBeenCalled();
    cloneSpy.mockRestore();

    store.setProject(makeProject(), null);
    store.clearHistory();
    expect(await armTool("local", localSet.id, added[0].toolId!)).toBe(true);
    const ghost = toolChestGhost({ x: 100, y: 100 });
    expect(ghost).toMatchObject({ kind: "toolChestSvg", defaultColor: "#7aa2f7" });
    if (ghost?.kind === "toolChestSvg") {
      expect(ghost.rawSvg).toMatchObject({
        color: "#7aa2f7",
        widthPt: 18,
        heightPt: 9,
        placementKey: `ghost:${added[0].toolId}`,
      });
      expect(ghost.artwork).toBeUndefined();
    }
    expect(placeToolChestCopy({ x: 100, y: 100 })).toBe(true);
    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({
      kind: "rawSvg",
      data: `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(bytes)}`,
    });
    expect(assets[0].svg).toBeUndefined();
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed).toMatchObject({
      kind: "image",
      opacity: 1,
      image: { assetId: assets[0].id, mode: "annotation" },
    });
    expect(placed.points).toEqual([
      { x: 91, y: 95.5 },
      { x: 109, y: 104.5 },
    ]);
    store.undo();
    expect(Object.values(store.project!.assets)).toHaveLength(0);
    expect(store.project!.layers.flatMap((layer) => layer.items)).toHaveLength(0);
    store.redo();
    expect(Object.values(store.project!.assets)).toHaveLength(1);

    const draw = layersForKind(store.project!, "draw")[0];
    store.project!.activeLayerId = draw.id;
    draw.locked = true;
    const countBefore = store.project!.layers.flatMap((layer) => layer.items).length;
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(countBefore);
    draw.locked = false;
    draw.visible = false;
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(true);
    expect(store.project!.layers.flatMap((layer) => layer.items).length).toBe(countBefore);
    draw.visible = true;

    disarmTool();
    store.setReadOnly(true);
    expect(await armTool("local", localSet.id, added[0].toolId!)).toBe(false);
    store.setReadOnly(false);
  });

  it("moves an intake-created raw fallback tool through exchange v2, local home and cross-home copy", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "Exchange raw" })!;
    const bytes = bytesOf(REJECTED_SVG);
    const results = await addRawSvgFilesToSet("project", set.id, [{ name: "Exchange.svg", bytes }]);
    expect(results[0].status).toBe("added");
    const projectSet = getProjectToolSets()[0];
    const asset = Object.values(store.project!.assets)[0];
    const text = await serializeToolsFile([projectSet], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
      resources: [
        {
          sha256: asset.sha256!,
          kind: "rawSvg",
          mime: "image/svg+xml",
          name: asset.name,
          width: asset.width,
          height: asset.height,
          byteSize: asset.byteSize,
          data: asset.data,
        },
      ],
    });
    expect(text).not.toContain(REJECTED_SVG);
    expect(text).not.toContain("Raw fallback");
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.resources[0]).toMatchObject({
      kind: "rawSvg",
      mime: "image/svg+xml",
      data: `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(bytes)}`,
    });
    expect(parsed?.resources[0].svg).toBeUndefined();
    const imported = applyImportedSets(
      "local",
      parsed!.file.sets,
      "copy",
      parsed!.file.exportedAt,
      "project",
      parsed!.resources,
    );
    expect(imported).toHaveLength(1);
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalToolSets()[0].tools[0].payload).toMatchObject({
      assetKind: "rawSvg",
      assetHash: sha256Of(bytes),
    });
    expect(getLocalLibraryResources()[0]).toMatchObject({
      kind: "rawSvg",
      data: `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(bytes)}`,
    });

    const copied = copySetToHome({
      fromHome: "local",
      setId: getLocalToolSets()[0].id,
      toHome: "project",
      choice: "copy",
    });
    expect(copied).not.toBeNull();
    expect(getProjectToolSets()).toHaveLength(2);
    expect(getProjectToolSets()[1].tools[0].payload?.assetKind).toBe("rawSvg");
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(Object.values(store.project!.assets)[0].data).toBe(
      `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(bytes)}`,
    );
  });

  it("rejects native inspection failures in a project write with localized reasons and no partial data", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "Rejected" })!;
    store.clearHistory();
    vi.mocked(defaultRawSvgInspectClient.inspect).mockRejectedValueOnce({
      code: "svgExternalReference",
      detail: "file:///x",
    });
    const results = await addRawSvgFilesToSet("project", set.id, [
      { name: "External.svg", bytes: bytesOf(REJECTED_SVG) },
    ]);
    expect(results[0]).toMatchObject({ status: "rejected", code: "svgExternalReference" });
    expect(results[0].message).toContain("external resource");
    expect(results[0].message).toContain("file:///x");
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    expect(store.canUndo).toBe(false);

    vi.mocked(defaultRawSvgInspectClient.inspect).mockRejectedValueOnce({
      code: "svgTooLarge",
      detail: "input",
    });
    const tooLarge = await addRawSvgFilesToSet("project", set.id, [
      { name: "TooBig.svg", bytes: bytesOf(REJECTED_SVG) },
    ]);
    expect(tooLarge[0].message).toContain("The SVG file is too large to render.");
    expect(tooLarge[0].message).toContain("input");
    expect(store.project!.toolChest?.sets[0]?.tools ?? []).toEqual([]);
    expect(store.canUndo).toBe(false);
  });

  it("saves and updates a placed rawSvg item as a raw tool across homes without mutating the source", async () => {
    const bytes = bytesOf(REJECTED_SVG);
    const resource = await contentResourceFromRawSvg({
      bytes,
      name: "Raw.svg",
      width: 24,
      height: 12,
    });
    const project = makeProject();
    project.assets.img_raw = {
      id: "img_raw",
      name: "Raw.svg",
      kind: "rawSvg",
      mime: "image/svg+xml",
      sha256: resource.sha256,
      width: resource.width,
      height: resource.height,
      byteSize: resource.byteSize,
      data: resource.data!,
    };
    const layer = layersForKind(project, "draw")[0];
    const item = buildPlacedSvgItem({
      assetId: "img_raw",
      anchor: { x: 100, y: 100 },
      pageId: pageIdFor(1),
      now: NOW,
      newId: "item_raw",
      settings: { rotation: 30, opacity: 0.6, widthPt: 48, heightPt: 24 },
      label: "Raw.svg",
    });
    layer.items.push(item);
    store.setProject(project, null);
    store.setSelection({ layerId: layer.id, itemId: item.id });
    expect(itemIsRawSvgAsset(project, item)).toBe(true);
    expect(selectedItemIsRawSvgAsset()).toBe(true);
    expect(selectedRawSvgCanBecomeTool()).toBe(true);
    expect(selectedSvgCanBecomeTool()).toBe(false);

    const saved = await saveRawSvgSelectionAsTool({
      name: "Raw tool",
      homes: ["project", "local"],
      setIds: {},
      newSetName: "Saved raw",
    });
    expect(saved?.project).toBeDefined();
    expect(saved?.local).toBeDefined();
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const projectTool = getProjectToolSets()[0].tools[0];
    expect(projectTool).toMatchObject({ name: "Raw tool", type: "svg", mode: "copy" });
    expect(projectTool.payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "rawSvg",
      widthPt: 48,
      heightPt: 24,
      opacity: 0.6,
      rotation: 30,
    });
    expect(getLocalToolSets()[0].tools[0].payload?.assetKind).toBe("rawSvg");
    expect(getLocalLibraryResources()).toHaveLength(1);
    expect(getLocalLibraryResources()[0].kind).toBe("rawSvg");
    expect(project.assets.img_raw.data).toBe(resource.data);
    expect(project.layers.flatMap((entry) => entry.items)).toHaveLength(1);

    const rawSet = getProjectToolSets()[0];
    const rawGroup = createGroupForHome("project", rawSet.id, "Raw group")!;
    assignToolsToGroupForHome("project", rawSet.id, [projectTool.id], rawGroup.id);
    item.points = [
      { x: 10, y: 20 },
      { x: 60, y: 40 },
    ];
    item.opacity = 0.9;
    expect(
      await updateRawSvgToolFromSelection("project", getProjectToolSets()[0].id, projectTool.id),
    ).toBe(true);
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "rawSvg",
      widthPt: 50,
      heightPt: 20,
      opacity: 0.9,
    });
    expect(getProjectToolSets()[0].tools[0].name).toBe("Raw tool");
    expect(getProjectToolSets()[0].tools[0].groupId).toBe(rawGroup.id);
    expect(project.assets.img_raw.data).toBe(resource.data);
  });

  it("keeps normalized SVG tool updates from overwriting a rawSvg tool id", async () => {
    const rawResource = await contentResourceFromRawSvg({
      bytes: bytesOf(REJECTED_SVG),
      name: "Raw.svg",
      width: 24,
      height: 12,
    });
    const elements = [
      {
        type: "rect" as const,
        x: 0,
        y: 0,
        width: 12,
        height: 12,
        style: { fill: "#ff0000" },
      },
    ];
    const artwork = {
      version: 1 as const,
      viewBox: { x: 0, y: 0, width: 24, height: 24 },
      elements,
      ...measureSvgElements(elements),
    };
    const svgResource = await contentResourceFromSvg({ name: "Vector.svg", artwork });
    const project = makeProject();
    project.toolChest = {
      version: 1,
      sets: [
        {
          id: "set_raw_guard",
          name: "Raw guard",
          icon: "toolbox",
          tags: [],
          favorite: false,
          order: 0,
          revision: 1,
          updatedAt: NOW,
          tools: [
            buildRawSvgToolFromResource(rawResource, {
              id: "tool_raw_guard",
              name: "Raw guard",
              now: NOW,
            })!,
          ],
        },
      ],
    };
    project.assets.img_svg = {
      id: "img_svg",
      name: "Vector.svg",
      kind: "svg",
      mime: "image/svg+xml",
      sha256: svgResource.sha256,
      width: 24,
      height: 24,
      byteSize: svgResource.byteSize,
      data: "",
      svg: artwork,
    };
    const layer = layersForKind(project, "draw")[0];
    const item = buildPlacedSvgItem({
      assetId: "img_svg",
      anchor: { x: 50, y: 50 },
      pageId: pageIdFor(1),
      now: NOW,
      newId: "item_svg_selected",
      settings: { rotation: 0, opacity: 1, widthPt: 24, heightPt: 24 },
      label: "Vector.svg",
    });
    layer.items.push(item);
    store.setProject(project, null);
    store.setSelection({ layerId: layer.id, itemId: item.id });
    expect(await updateSvgToolFromSelection("project", "set_raw_guard", "tool_raw_guard")).toBe(
      false,
    );
    expect(store.project!.toolChest!.sets[0].tools[0].payload).toMatchObject({
      assetHash: rawResource.sha256,
      assetKind: "rawSvg",
    });
  });

  it("treats a missing or dangling rawSvg asset as unusable instead of throwing", async () => {
    expect(rawSvgResourceFromAsset(undefined)).toBeNull();
    expect(rawSvgResourceFromAsset(null)).toBeNull();
    const project = makeProject();
    const layer = layersForKind(project, "draw")[0];
    layer.items.push({
      id: "item_missing_image",
      pageId: pageIdFor(1),
      kind: "image",
      points: [
        { x: 0, y: 0 },
        { x: 20, y: 20 },
      ],
      color: "#7aa2f7",
      strokeWidth: 1,
      opacity: 1,
      image: { assetId: "missing_asset", mode: "annotation" },
      visible: true,
      locked: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    store.setProject(project, null);
    store.setSelection({ layerId: layer.id, itemId: "item_missing_image" });
    expect(selectedItemIsRawSvgAsset()).toBe(false);
    expect(selectedRawSvgCanBecomeTool()).toBe(false);
    expect(selectedSvgCanBecomeTool()).toBe(false);
    await expect(
      saveRawSvgSelectionAsTool({
        name: "Missing raw",
        homes: ["project"],
        setIds: {},
        newSetName: "Missing",
      }),
    ).resolves.toBeNull();
    expect(getProjectToolSets().flatMap((set) => set.tools)).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
  });
});
