// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RAW_SVG_RENDERER_VERSION, rawSvgRasterController } from "../src/features/rawSvgRaster";
import { defaultRawSvgRasterClient } from "../src/features/rawSvgRaster/ipc";
import {
  buildRawSvgToolFromResource,
  disarmTool,
  rawSvgResourceFromAsset,
} from "../src/features/toolChest";
import type {
  ThumbnailCachePort,
  ThumbnailRecord,
} from "../src/features/toolChest/model/libraryPort";
import {
  cachedRawSvgThumbnail,
  clearRawSvgThumbnailMemoryForTests,
  generateRawSvgThumbnail,
} from "../src/features/toolChest/io/rawSvgThumbnails";
import { IndexedDbThumbnailCache } from "../src/features/toolChest/io/thumbnailCache";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { toolPreviewElement } from "../src/features/toolChest/ui/thumbnails";
import { base64ToBytes } from "../src/io/base64";
import { createProject, defaultDocument } from "../src/model/layers";
import type { ContentResource, Project } from "../src/model/types";
import { store } from "../src/state/store";
import { withTestPageIds } from "./helpers/pages";
import { RAW_SVG_HASH, REAL_PNG_1X1_BASE64, rawSvgAsset } from "./helpers/rawSvg";

const NOW = "2026-01-01T00:00:00.000Z";
const REAL_PNG = base64ToBytes(REAL_PNG_1X1_BASE64);

function rawResource(overrides: Partial<ContentResource> = {}): ContentResource {
  const asset = rawSvgAsset();
  return {
    sha256: asset.sha256!,
    kind: "rawSvg",
    mime: "image/svg+xml",
    name: asset.name,
    width: asset.width,
    height: asset.height,
    byteSize: asset.byteSize,
    data: asset.data,
    ...overrides,
  };
}

function fakeCache(initial: ThumbnailRecord[] = []) {
  const records = new Map(initial.map((record) => [record.assetHash, record]));
  const cache: ThumbnailCachePort = {
    get: vi.fn(async (hash) => records.get(hash) ?? null),
    put: vi.fn(async (record) => {
      records.set(record.assetHash, record);
      return { ok: true as const };
    }),
    list: vi.fn(async () => [...records.values()]),
    remove: vi.fn(async (hashes) => {
      for (const hash of hashes) records.delete(hash);
      return { ok: true as const };
    }),
  };
  return { cache, records };
}

function stubCanvas(dataUrl = "data:image/png;base64,THUMB") {
  const sizes: Array<{ width: number; height: number }> = [];
  const context = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    drawImage: vi.fn(),
  };
  const getContext = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(function (this: HTMLCanvasElement) {
      sizes.push({ width: this.width, height: this.height });
      return context as unknown as CanvasRenderingContext2D;
    });
  const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(dataUrl);
  return { context, sizes, getContext, toDataURL };
}

function rawProject(assetId = "asset_raw", hash = RAW_SVG_HASH): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  project.assets[assetId] = rawSvgAsset({ id: assetId, sha256: hash });
  return project;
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
  document.body.replaceChildren();
  await deleteToolLibraryDb();
  localStorage.clear();
  clearRawSvgThumbnailMemoryForTests();
  rawSvgRasterController.clear();
  store.closeProject();
  disarmTool();
});

afterEach(async () => {
  document.body.replaceChildren();
  rawSvgRasterController.clear();
  clearRawSvgThumbnailMemoryForTests();
  store.closeProject();
  disarmTool();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await deleteToolLibraryDb();
});

describe("raw SVG thumbnails", () => {
  it("generates a 96 px PNG from the 256 px preview bitmap without touching raw markup", async () => {
    const canvas = stubCanvas("data:image/png;base64,THUMB");
    const bitmap = { width: 256, height: 128 };
    const render = vi.fn(async () => bitmap as unknown as CanvasImageSource);
    const result = await generateRawSvgThumbnail(rawResource(), { render });
    expect(render).toHaveBeenCalledWith(rawResource());
    expect(result).toBe("data:image/png;base64,THUMB");
    expect(canvas.sizes).toEqual([{ width: 96, height: 48 }]);
    expect(canvas.context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 96, 48);
    expect(canvas.toDataURL).toHaveBeenCalledWith("image/png");

    expect(await generateRawSvgThumbnail(rawResource(), { render: async () => null })).toBeNull();
    expect(
      await generateRawSvgThumbnail(rawResource({ kind: "svg", data: "" }), { render }),
    ).toBeNull();
    expect(await generateRawSvgThumbnail({ ...rawResource(), byteSize: 1 }, { render })).toBeNull();
  });

  it("treats a missing or mismatched renderer as a cache miss and stores the current renderer", async () => {
    const { cache, records } = fakeCache();
    const thumb = "data:image/png;base64,THUMB_NEW";
    const generate = vi.fn(async () => thumb);
    const resource = rawResource();
    const first = await cachedRawSvgThumbnail(resource, { cache, generate, now: () => NOW });
    expect(first).toBe(thumb);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(records.get(RAW_SVG_HASH)).toMatchObject({
      assetHash: RAW_SVG_HASH,
      dataUrl: thumb,
      lastUsedAt: NOW,
      renderer: RAW_SVG_RENDERER_VERSION,
    });
    expect(records.get(RAW_SVG_HASH)!.byteSize).toBeGreaterThan(0);

    const secondGenerate = vi.fn(async () => "data:image/png;base64,OTHER");
    expect(await cachedRawSvgThumbnail(resource, { cache, generate: secondGenerate })).toBe(thumb);
    expect(secondGenerate).not.toHaveBeenCalled();

    clearRawSvgThumbnailMemoryForTests();
    const thirdGenerate = vi.fn(async () => "data:image/png;base64,THIRD");
    expect(await cachedRawSvgThumbnail(resource, { cache, generate: thirdGenerate })).toBe(thumb);
    expect(thirdGenerate).not.toHaveBeenCalled();

    records.set(RAW_SVG_HASH, {
      assetHash: RAW_SVG_HASH,
      dataUrl: "data:image/png;base64,OLD",
      byteSize: 10,
      lastUsedAt: NOW,
      useSeq: 1,
      renderer: "old-renderer",
    });
    clearRawSvgThumbnailMemoryForTests();
    expect(await cachedRawSvgThumbnail(resource, { cache, generate, now: () => NOW })).toBe(thumb);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(records.get(RAW_SVG_HASH)!.renderer).toBe(RAW_SVG_RENDERER_VERSION);

    records.set(RAW_SVG_HASH, {
      assetHash: RAW_SVG_HASH,
      dataUrl: "data:image/png;base64,PLAIN",
      byteSize: 10,
      lastUsedAt: NOW,
      useSeq: 2,
    });
    clearRawSvgThumbnailMemoryForTests();
    expect(await cachedRawSvgThumbnail(resource, { cache, generate, now: () => NOW })).toBe(thumb);
    expect(generate).toHaveBeenCalledTimes(3);
    expect(records.get(RAW_SVG_HASH)!.renderer).toBe(RAW_SVG_RENDERER_VERSION);
  });

  it("uses the shared controller preview colour for the default generation path", async () => {
    const canvas = stubCanvas("data:image/png;base64,THUMB");
    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(true);
    vi.spyOn(defaultRawSvgRasterClient, "render").mockResolvedValue(REAL_PNG);
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() })),
    );
    const { cache, records } = fakeCache();
    const result = await cachedRawSvgThumbnail(rawResource(), { cache, now: () => NOW });
    expect(result).toBe("data:image/png;base64,THUMB");
    expect(vi.mocked(defaultRawSvgRasterClient.render).mock.calls[0][0]).toMatchObject({
      targetWidth: 256,
      targetHeight: 256,
      defaultColor: "#7aa2f7",
      sha256: RAW_SVG_HASH,
    });
    expect(canvas.context.drawImage).toHaveBeenCalled();
    expect(records.get(RAW_SVG_HASH)?.renderer).toBe(RAW_SVG_RENDERER_VERSION);

    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(false);
    rawSvgRasterController.clear();
    clearRawSvgThumbnailMemoryForTests();
    const unavailable = await cachedRawSvgThumbnail(rawResource({ sha256: "b".repeat(64) }), {
      cache: fakeCache().cache,
    });
    expect(unavailable).toBeNull();
  });

  it("returns null without storing when generation fails", async () => {
    const { cache } = fakeCache();
    const generate = vi.fn(async () => null);
    expect(await cachedRawSvgThumbnail(rawResource(), { cache, generate })).toBeNull();
    expect(generate).toHaveBeenCalledTimes(1);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("persists the optional renderer field in the IndexedDB thumbnail cache and keeps plain records valid", async () => {
    const cache = new IndexedDbThumbnailCache();
    const withRenderer: ThumbnailRecord = {
      assetHash: "a".repeat(64),
      dataUrl: "data:image/png;base64,AA",
      byteSize: 26,
      lastUsedAt: NOW,
      useSeq: 1,
      renderer: "resvg-test",
    };
    expect(await cache.put(withRenderer)).toEqual({ ok: true });
    expect(await cache.get(withRenderer.assetHash)).toEqual(withRenderer);
    const plain: ThumbnailRecord = {
      assetHash: "b".repeat(64),
      dataUrl: "data:image/png;base64,BB",
      byteSize: 26,
      lastUsedAt: NOW,
      useSeq: 2,
    };
    expect(await cache.put(plain)).toEqual({ ok: true });
    expect(await cache.get(plain.assetHash)).toEqual(plain);
    expect(
      await cache.put({ ...plain, assetHash: "c".repeat(64), renderer: 42 as unknown as string }),
    ).toEqual({ ok: false, reason: "corrupt" });
  });
});

describe("raw SVG tile previews", () => {
  it("shows a placeholder until a native raster thumbnail loads and never writes raw markup", async () => {
    stubCanvas("data:image/png;base64,THUMB");
    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(true);
    vi.spyOn(defaultRawSvgRasterClient, "render").mockResolvedValue(REAL_PNG);
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() })),
    );
    const project = rawProject();
    store.setProject(project, null);
    const resource = rawSvgResourceFromAsset(project.assets.asset_raw)!;
    const tool = buildRawSvgToolFromResource(resource, {
      id: "tool_raw",
      name: "Raw tool",
      now: NOW,
      widthPt: 36,
      heightPt: 30,
    })!;
    const wrap = toolPreviewElement(tool, "project");
    document.body.append(wrap);
    expect(wrap.querySelector(".toolchest-tile-thumb")).toBeNull();
    expect(wrap.querySelector(".toolchest-tile-thumb-placeholder")).not.toBeNull();
    for (let attempt = 0; attempt < 80; attempt += 1) {
      if (wrap.querySelector(".toolchest-tile-thumb")) break;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    const image = wrap.querySelector<HTMLImageElement>(".toolchest-tile-thumb");
    expect(image).not.toBeNull();
    expect(image!.getAttribute("aria-hidden")).toBe("true");
    expect(image!.src).toBe("data:image/png;base64,THUMB");
    expect(wrap.innerHTML).not.toContain("<svg");
    expect(wrap.innerHTML).not.toContain("data:image/svg+xml");
  });

  it("keeps the placeholder when the native renderer is unavailable", async () => {
    clearRawSvgThumbnailMemoryForTests();
    rawSvgRasterController.clear();
    vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(false);
    const render = vi.spyOn(defaultRawSvgRasterClient, "render");
    const project = rawProject();
    store.setProject(project, null);
    const resource = rawSvgResourceFromAsset(project.assets.asset_raw)!;
    const tool = buildRawSvgToolFromResource(resource, {
      id: "tool_raw",
      name: "Raw tool",
      now: NOW,
    })!;
    const wrap = toolPreviewElement(tool, "project");
    document.body.append(wrap);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(wrap.querySelector(".toolchest-tile-thumb")).toBeNull();
    expect(wrap.querySelector(".toolchest-tile-thumb-placeholder")).not.toBeNull();
    expect(render).not.toHaveBeenCalled();
    expect(wrap.innerHTML).not.toContain("data:image/svg+xml");
    expect(wrap.innerHTML).not.toContain("<rect");
  });
});
