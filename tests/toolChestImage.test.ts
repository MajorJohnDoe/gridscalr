// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../src/state/store";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { ContentResource, ImageAsset, MarkupItem, Project } from "../src/model/types";
import {
  addImageFilesToSet,
  assignToolsToGroupForHome,
  cachedImageThumbnail,
  clearImageThumbnailMemoryForTests,
  buildImageToolFromItem,
  buildImageToolFromResource,
  contentResourceFromBytes,
  createGroupForHome,
  createSetForHome,
  flushLocalLibrary,
  getLocalLibraryResources,
  getLocalToolSets,
  getProjectToolSets,
  imagePayloadFromItem,
  initializeLocalLibrary,
  isUsableImageResource,
  parseToolsFile,
  resetLocalLibraryForTests,
  saveImageSelectionAsTool,
  serializeToolsFile,
  updateImageToolFromSelection,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { IndexedDbThumbnailCache } from "../src/features/toolChest/io/thumbnailCache";
import { parseProject, serializeProject as serializeProjectFile } from "../src/io/projectFile";
import { base64ToBytes } from "../src/io/base64";
import { validateProject } from "../src/model/integrity";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_DATA =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 4, 5, 6, 7]);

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

function imageAsset(project: Project): ImageAsset {
  const asset: ImageAsset = {
    id: "img_legacy",
    name: "Decal.png",
    mime: "image/png",
    width: 1,
    height: 1,
    byteSize: 68,
    data: PNG_DATA,
  };
  project.assets[asset.id] = asset;
  return asset;
}

function selectedImage(
  project: Project,
  assetId = "img_legacy",
  options: Partial<MarkupItem> = {},
): { layerId: string; itemId: string } {
  const layer = layersForKind(project, "draw")[0];
  const item: MarkupItem = {
    id: "item_image",
    pageId: pageIdFor(1),
    kind: "image",
    points: [
      { x: 10, y: 20 },
      { x: 110, y: 80 },
    ],
    color: "#7aa2f7",
    strokeWidth: 1,
    opacity: 0.6,
    rotation: 30,
    image: { assetId, mode: "annotation" },
    label: "Decal.png",
    visible: true,
    locked: false,
    createdAt: NOW,
    updatedAt: NOW,
    ...options,
  };
  layer.items.push(item);
  return { layerId: layer.id, itemId: item.id };
}

function fileFromBytes(name: string, bytes: Uint8Array, type?: string): File {
  return new File([new Uint8Array(bytes).buffer], name, {
    type: type ?? (name.endsWith(".png") ? "image/png" : "text/plain"),
  });
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  closeDialogs();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  vi.restoreAllMocks();
});

afterEach(async () => {
  await flushLocalLibrary().catch(() => undefined);
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  vi.unstubAllGlobals();
});

function closeDialogs(): void {
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
}

describe("image tool model and intake", () => {
  it("builds a copy-only image tool payload from a resource and selected item", async () => {
    const resource = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Logo.png",
      width: 8,
      height: 4,
    });
    const built = buildImageToolFromResource(resource, {
      id: "tool_img",
      name: "Logo",
      now: NOW,
      imageMode: "annotation",
      opacity: 0.5,
      rotation: 45,
    })!;
    expect(built).toMatchObject({ type: "image", mode: "copy" });
    expect(built.payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "png",
      widthPt: 6,
      heightPt: 3,
      imageMode: "annotation",
      opacity: 0.5,
      rotation: 45,
    });
    expect(isUsableImageResource(resource)).toBe(true);

    const item = {
      id: "item",
      pageId: pageIdFor(1),
      kind: "image",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
      color: "#7aa2f7",
      strokeWidth: 1,
      opacity: 0.4,
      rotation: 15,
      image: { assetId: "img", mode: "background" },
      createdAt: NOW,
      updatedAt: NOW,
    } as MarkupItem;
    expect(imagePayloadFromItem(item, resource)).toMatchObject({
      assetHash: resource.sha256,
      widthPt: 100,
      heightPt: 50,
      imageMode: "background",
      opacity: 0.4,
      rotation: 15,
    });
    const fromItem = buildImageToolFromItem(item, resource, {
      id: "tool_item",
      name: "From item",
      now: NOW,
    })!;
    expect(fromItem.payload?.itemTemplate).toBeUndefined();
    expect(fromItem.payload?.assetHash).toBe(resource.sha256);
  });

  it("ingests dropped files with content-hash dedup, clear rejections and unchanged source bytes", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async (blob: Blob) => {
        if (blob.size === 4) throw new Error("corrupt");
        return { width: 2, height: 2, close: () => undefined } as unknown as ImageBitmap;
      }),
    );
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    const file = fileFromBytes("Logo.png", PNG_BYTES);
    const before = JSON.stringify([...PNG_BYTES]);

    const results = await addImageFilesToSet("project", set.id, [
      { name: file.name, file },
      { name: "notes.txt", file: fileFromBytes("notes.txt", new Uint8Array([1, 2, 3])) },
      {
        name: "broken.png",
        file: fileFromBytes("broken.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47])),
      },
    ]);
    expect(results.map((entry) => entry.status)).toEqual(["added", "rejected", "rejected"]);
    expect(results[1].message).toContain("PNG");
    expect(results[2].message.toLowerCase()).toContain("read");
    const tools = getProjectToolSets()[0].tools;
    expect(tools).toHaveLength(1);
    expect(tools[0].type).toBe("image");
    expect(tools[0].mode).toBe("copy");
    expect(tools[0].payload?.assetHash).toMatch(/^[0-9a-f]{64}$/);
    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(1);
    expect(assets[0].sha256).toBe(tools[0].payload?.assetHash);
    expect(assets[0].kind).toBe("png");
    expect(JSON.stringify([...PNG_BYTES])).toBe(before);

    const again = await addImageFilesToSet("project", set.id, [{ name: "Logo copy.png", file }]);
    expect(again[0].status).toBe("reused");
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(getProjectToolSets()[0].tools).toHaveLength(2);

    const localSet = createSetForHome("local", { name: "Local media" })!;
    const localResult = await addImageFilesToSet("local", localSet.id, [
      { name: "Logo.png", file },
    ]);
    expect(localResult[0].status).toBe("added");
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalLibraryResources().map((entry) => entry.sha256)).toEqual([
      tools[0].payload?.assetHash,
    ]);
    expect(getLocalToolSets()[0].tools).toHaveLength(1);
  });

  it("commits a multi-file project batch as one undo step with duplicates and rejections", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(
        async () => ({ width: 2, height: 2, close: () => undefined }) as unknown as ImageBitmap,
      ),
    );
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Batch" })!;
    store.clearHistory();
    const first = fileFromBytes("First.png", PNG_BYTES);
    const second = fileFromBytes("Second.png", new Uint8Array([...PNG_BYTES, 9]));
    const results = await addImageFilesToSet("project", set.id, [
      { name: first.name, file: first },
      { name: "Copy.png", file: first },
      { name: "Second.png", file: second },
      { name: "notes.txt", file: fileFromBytes("notes.txt", new Uint8Array([1, 2])) },
    ]);
    expect(results.map((entry) => entry.status)).toEqual(["added", "reused", "added", "rejected"]);
    expect(getProjectToolSets()[0].tools).toHaveLength(3);
    expect(Object.values(store.project!.assets)).toHaveLength(2);
    expect(store.canUndo).toBe(true);

    store.undo();
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(store.project!.assets).toEqual({});
    expect(store.canUndo).toBe(false);
    store.redo();
    expect(getProjectToolSets()[0].tools).toHaveLength(3);
    expect(Object.values(store.project!.assets)).toHaveLength(2);
    expect(store.canUndo).toBe(true);
  });

  it("commits a multi-file local batch as one library mutation", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(
        async () => ({ width: 2, height: 2, close: () => undefined }) as unknown as ImageBitmap,
      ),
    );
    const set = {
      id: "set_batch_local",
      name: "Batch local",
      icon: "toolbox",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [],
    };
    const commits: Array<{
      sets: readonly { tools: unknown[] }[];
      resources?: readonly unknown[];
    }> = [];
    const repo = {
      kind: () => "indexeddb" as const,
      load: async () => ({
        sets: [set],
        resources: [],
        droppedSets: 0,
        migrated: false,
        storage: "indexeddb" as const,
      }),
      commit: async (request: {
        sets: readonly { tools: unknown[] }[];
        resources?: readonly unknown[];
      }) => {
        commits.push(structuredClone(request));
        return { ok: true as const };
      },
      removeResources: async () => ({ ok: true as const }),
    };
    resetLocalLibraryForTests();
    await initializeLocalLibrary(repo, { reset: true });
    const first = fileFromBytes("First.png", PNG_BYTES);
    const second = fileFromBytes("Second.png", new Uint8Array([...PNG_BYTES, 7]));
    const results = await addImageFilesToSet("local", set.id, [
      { name: first.name, file: first },
      { name: second.name, file: second },
    ]);
    expect(results.map((entry) => entry.status)).toEqual(["added", "added"]);
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(commits).toHaveLength(1);
    expect(commits[0].sets[0].tools).toHaveLength(2);
    expect(commits[0].resources).toHaveLength(2);
    expect(getLocalToolSets()[0].tools).toHaveLength(2);
    expect(getLocalLibraryResources()).toHaveLength(2);
  });

  it("maps local budget rejection to a clear per-file reason", async () => {
    const huge: ContentResource = {
      sha256: "a".repeat(64),
      kind: "png",
      mime: "image/png",
      name: "Huge.png",
      width: 1,
      height: 1,
      byteSize: 64 * 1024 * 1024,
      data: "data:image/png;base64,AA==",
    };
    const fullSet = {
      id: "set_full",
      name: "Full",
      icon: "toolbox",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [
        {
          id: "tool_huge",
          name: "Huge",
          type: "image" as const,
          mode: "copy" as const,
          payload: {
            assetHash: huge.sha256,
            assetKind: "png" as const,
            widthPt: 10,
            heightPt: 10,
            imageMode: "background" as const,
          },
          tags: [],
          favorite: false,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    };
    const repo = {
      kind: () => "indexeddb" as const,
      load: async () => ({
        sets: [fullSet],
        resources: [huge],
        droppedSets: 0,
        migrated: false,
        storage: "indexeddb" as const,
      }),
      commit: async () => ({ ok: true as const }),
      removeResources: async () => ({ ok: true as const }),
    };
    resetLocalLibraryForTests();
    await initializeLocalLibrary(repo, { reset: true });
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(
        async () => ({ width: 2, height: 2, close: () => undefined }) as unknown as ImageBitmap,
      ),
    );
    const results = await addImageFilesToSet("local", fullSet.id, [
      { name: "Logo.png", file: fileFromBytes("Logo.png", PNG_BYTES) },
      {
        name: "Other.png",
        file: fileFromBytes("Other.png", new Uint8Array([...PNG_BYTES, 3])),
      },
    ]);
    expect(results.map((entry) => entry.status)).toEqual(["rejected", "rejected"]);
    for (const result of results) {
      expect(result.message).toBe(
        "This set exceeds the 64 MiB local resource budget. Remove a resource or split the set.",
      );
    }
    expect(getLocalToolSets()[0].tools).toHaveLength(1);
  });
});

describe("image tool thumbnail cache", () => {
  it("generates a small thumbnail lazily, stores it in the evictable thumbnail store and reuses it", async () => {
    const resource = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Logo.png",
      width: 2,
      height: 2,
    });
    clearImageThumbnailMemoryForTests();
    const thumb = "data:image/png;base64,VFVMQg==";
    const generate = vi.fn(async () => thumb);
    await expect(cachedImageThumbnail(resource, { generate, now: () => NOW })).resolves.toBe(thumb);
    expect(generate).toHaveBeenCalledTimes(1);
    const records = await new IndexedDbThumbnailCache().list();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      assetHash: resource.sha256,
      dataUrl: thumb,
      lastUsedAt: NOW,
    });
    expect(records[0].byteSize).toBeGreaterThan(0);

    clearImageThumbnailMemoryForTests();
    const failing = vi.fn(async () => {
      throw new Error("should not generate");
    });
    await expect(cachedImageThumbnail(resource, { generate: failing })).resolves.toBe(thumb);
    expect(failing).not.toHaveBeenCalled();
  });
});

describe("save image selection across homes", () => {
  it("saves to project and computer, backfills a pre-31 hash without duplicate assets, and undoes in one step", async () => {
    const project = makeProject();
    const asset = imageAsset(project);
    const selected = selectedImage(project);
    store.setProject(project, null);
    store.setSelection(selected);
    store.clearHistory();

    const resource = await contentResourceFromBytes({
      bytes: base64ToBytes(PNG_DATA),
      kind: "png",
      name: "Decal.png",
      width: 1,
      height: 1,
    });
    const saved = (await saveImageSelectionAsTool({
      name: "Decal",
      homes: ["project", "local"],
      setIds: {},
      newSetName: "Media",
    }))!;
    expect(Object.keys(saved).sort()).toEqual(["local", "project"]);
    expect(getProjectToolSets()[0].name).toBe("Media");
    expect(getLocalToolSets()[0].name).toBe("Media");
    const projectTool = getProjectToolSets()[0].tools[0];
    const localTool = getLocalToolSets()[0].tools[0];
    expect(projectTool.id).not.toBe(localTool.id);
    expect(projectTool.payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "png",
      widthPt: 100,
      heightPt: 60,
      imageMode: "annotation",
      opacity: 0.6,
      rotation: 30,
    });
    expect(asset.sha256).toBe(resource.sha256);
    expect(asset.kind).toBe("png");
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(Object.values(store.project!.assets)[0].id).toBe("img_legacy");
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalLibraryResources().map((entry) => entry.sha256)).toEqual([resource.sha256]);
    expect(
      store.project!.layers.find((layer) => layer.id === selected.layerId)!.items[0].image,
    ).toEqual({
      assetId: "img_legacy",
      mode: "annotation",
    });

    store.undo();
    expect(store.project!.toolChest).toBeUndefined();
    expect(Object.values(store.project!.assets)[0].sha256).toBeUndefined();
    store.redo();
    expect(store.project!.toolChest?.sets).toHaveLength(1);
    expect(Object.values(store.project!.assets)[0].sha256).toBe(resource.sha256);

    // A second save reuses both the project hash and the local resource.
    const second = (await saveImageSelectionAsTool({
      name: "Decal 2",
      homes: ["project"],
      setIds: { project: getProjectToolSets()[0].id },
    }))!;
    expect(second.project).toBeDefined();
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(getProjectToolSets()[0].tools).toHaveLength(2);
  });

  it("updates an existing image tool from a new selection and round-trips schema 31", async () => {
    const project = makeProject();
    imageAsset(project);
    const selected = selectedImage(project);
    store.setProject(project, null);
    store.setSelection(selected);
    const saved = (await saveImageSelectionAsTool({
      name: "Decal",
      homes: ["project"],
      setIds: {},
      newSetName: "Media",
    }))!;
    const imageSet = getProjectToolSets()[0];
    const imageGroup = createGroupForHome("project", imageSet.id, "Media group")!;
    assignToolsToGroupForHome("project", imageSet.id, [saved.project!], imageGroup.id);
    const item = store.project!.layers.flatMap((layer) => layer.items)[0];
    item.image = { assetId: "img_legacy", mode: "background" };
    item.opacity = 0.25;
    expect(
      await updateImageToolFromSelection("project", getProjectToolSets()[0].id, saved.project!),
    ).toBe(true);
    const updated = getProjectToolSets()[0].tools[0];
    expect(updated.payload).toMatchObject({ imageMode: "background", opacity: 0.25 });
    expect(updated.groupId).toBe(imageGroup.id);

    const text = serializeProjectFile(store.project!);
    const parsed = parseProject(text);
    expect(parsed.schemaVersion).toBe(34);
    expect(parsed.toolChest?.sets[0].tools[0].type).toBe("image");
    expect(parsed.toolChest?.sets[0].tools[0].payload?.assetHash).toBe(updated.payload?.assetHash);
    expect(validateProject(parsed).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(text).not.toContain("<script");

    const set = structuredClone(parsed.toolChest!.sets[0]);
    const exported = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
      resources: await parsedResources(parsed),
    });
    const imported = await parseToolsFile(exported);
    expect(imported?.checksumOk).toBe(true);
    expect(imported?.resources).toHaveLength(1);
    expect(imported?.file.sets[0].tools[0].type).toBe("image");
  });
});

async function parsedResources(project: Project): Promise<ContentResource[]> {
  const asset = Object.values(project.assets)[0];
  return [
    {
      sha256: asset.sha256!,
      kind: asset.kind!,
      mime: asset.mime,
      name: asset.name,
      width: asset.width,
      height: asset.height,
      byteSize: asset.byteSize,
      data: asset.data,
    },
  ];
}
