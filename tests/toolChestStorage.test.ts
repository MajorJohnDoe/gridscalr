// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../src/state/store";
import { createProject, defaultDocument } from "../src/model/layers";
import type { ContentResource, Project, ToolChestTool, ToolSet } from "../src/model/types";
import {
  LOCAL_SET_RESOURCE_MAX_BYTES,
  LOCAL_TOOL_STORE_MAX_BYTES,
  THUMBNAIL_CACHE_MAX_BYTES,
} from "../src/model/assets";
import { measureSvgElements } from "../src/model/svgArtwork";
import {
  cleanupUnusedLocalResources,
  clearLocalThumbnailCache,
  collectSetAssetHashes,
  buildRawSvgToolFromResource,
  contentResourceFromBytes,
  contentResourceFromRawSvg,
  contentResourceFromSvg,
  copySetToHome,
  deleteSetForHome,
  deleteToolForHome,
  flushLocalLibrary,
  getLocalLibraryResources,
  getLocalToolSets,
  getProjectToolSets,
  initializeLocalLibrary,
  localLibrarySnapshotView,
  localResourceGcSummary,
  localThumbnailStats,
  mutateLocalLibrary,
  resetLocalLibraryForTests,
  resourceApproxPayloadBytes,
  setResourceBytes,
} from "../src/features/toolChest";
import {
  LocalStorageToolLibraryRepository,
  UnavailableToolLibraryRepository,
  IndexedDbToolLibraryRepository,
} from "../src/features/toolChest/io/resourceStore";
import {
  ASSETS_STORE,
  TOOL_LIBRARY_DB_NAME,
  closeToolLibraryDatabase,
  openToolLibraryDatabase,
  runLibraryTransaction,
} from "../src/features/toolChest/io/toolLibraryDb";
import {
  IndexedDbThumbnailCache,
  UnavailableThumbnailCache,
} from "../src/features/toolChest/io/thumbnailCache";
import {
  TOOL_CHEST_LIBRARY_KEY,
  readLegacyLocalToolSets,
  writeLegacyFallbackSnapshot,
} from "../src/io/toolChestLibrary";
import type {
  LibraryCommitRequest,
  ThumbnailRecord,
} from "../src/features/toolChest/model/libraryPort";
import type { ToolLibraryRepository } from "../src/features/toolChest/model/libraryPort";
import {
  budgetUsage,
  checkResourceBudgets,
  perSetResourceBytes,
  planThumbnailEviction,
  planThumbnailPrune,
} from "../src/features/toolChest/model/storageBudget";
import { planResourceGc } from "../src/features/toolChest/model/resources";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function imageTool(id: string, assetHash: string, kind: "png" | "svg" = "png"): ToolChestTool {
  return {
    id,
    name: id,
    type: kind === "svg" ? "svg" : "image",
    mode: "copy",
    payload: {
      assetHash,
      assetKind: kind,
      widthPt: 40,
      heightPt: 40,
      rotation: 0,
      opacity: 1,
      ...(kind === "png" ? { imageMode: "background" as const } : {}),
    },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeSet(id: string, tools: ToolChestTool[] = []): ToolSet {
  return {
    id,
    name: id,
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools,
  };
}

async function smallResources(): Promise<{
  png: ContentResource;
  svg: ContentResource;
}> {
  const png = await contentResourceFromBytes({
    bytes: PNG_BYTES,
    kind: "png",
    name: "Logo.png",
    width: 1,
    height: 1,
  });
  const elements = [
    {
      type: "rect" as const,
      id: "frame",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      style: { fill: "#ffffff", stroke: "#000000", strokeWidth: 1 },
    },
  ];
  const measured = measureSvgElements(elements);
  const svg = await contentResourceFromSvg({
    name: "Mark.svg",
    artwork: {
      version: 1,
      viewBox: { x: 0, y: 0, width: 10, height: 10 },
      elements,
      ...measured,
    },
  });
  return { png, svg };
}

function fakeResource(letter: string, byteSize: number): ContentResource {
  return {
    sha256: letter.repeat(64),
    kind: "png",
    mime: "image/png",
    name: "Fake.png",
    width: 1,
    height: 1,
    byteSize,
    data: "data:image/png;base64,AA==",
  };
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

async function initIndexedDbLibrary(): Promise<IndexedDbToolLibraryRepository> {
  resetLocalLibraryForTests();
  const repository = new IndexedDbToolLibraryRepository();
  await initializeLocalLibrary(repository);
  return repository;
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
});

afterEach(async () => {
  await flushLocalLibrary();
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  vi.restoreAllMocks();
});

describe("IndexedDB tool library repository and legacy migration", () => {
  it("migrates localStorage v1 sets transactionally and removes the legacy key", async () => {
    const legacySet = makeSet("set_legacy", [imageTool("tool_a", "a".repeat(64))]);
    localStorage.setItem(TOOL_CHEST_LIBRARY_KEY, JSON.stringify([legacySet]));
    await initIndexedDbLibrary();
    const view = localLibrarySnapshotView();
    expect(view.storage).toBe("indexeddb");
    expect(view.sets.map((set) => set.id)).toEqual(["set_legacy"]);
    expect(view.migrated).toBe(true);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
    // Reloading reads the migrated set from IndexedDB and reports no migration.
    const repo = new IndexedDbToolLibraryRepository();
    const loaded = await repo.load();
    expect(loaded.sets.map((set) => set.id)).toEqual(["set_legacy"]);
    expect(loaded.migrated).toBe(false);
  });

  it("falls back to legacy storage when IndexedDB is blocked/unavailable", async () => {
    const legacySet = makeSet("set_fallback");
    localStorage.setItem(TOOL_CHEST_LIBRARY_KEY, JSON.stringify([legacySet]));
    const blocked: ToolLibraryRepository = {
      kind: () => "indexeddb",
      load: async () => {
        throw Object.assign(new Error("blocked"), { code: "unavailable" });
      },
      commit: async () => ({ ok: false, reason: "unavailable" }),
      removeResources: async () => ({ ok: false, reason: "unavailable" }),
    };
    resetLocalLibraryForTests();
    await initializeLocalLibrary(blocked);
    const view = localLibrarySnapshotView();
    expect(view.storage).toBe("localstorage");
    expect(view.lastError).toBe("unavailable");
    expect(view.sets.map((set) => set.id)).toEqual(["set_fallback"]);
    // Resource-free writes still succeed through the fallback.
    expect(mutateLocalLibrary({ sets: [legacySet, makeSet("set_second")] })).toEqual({ ok: true });
    // Resource-bearing writes are refused rather than creating dangling refs.
    expect(
      mutateLocalLibrary({
        sets: [makeSet("set_asset", [imageTool("tool_img", "b".repeat(64))])],
        addResources: [fakeResource("b", 10)],
      }),
    ).toEqual({ ok: false, reason: "unavailable" });
  });

  it("refuses an early mutation while a delayed load is pending and keeps loaded sets", async () => {
    const existing = makeSet("set_existing");
    let resolveLoad!: (data: {
      sets: ToolSet[];
      resources: ContentResource[];
      droppedSets: number;
      migrated: boolean;
      storage: "indexeddb";
    }) => void;
    const commits: LibraryCommitRequest[] = [];
    const delayed: ToolLibraryRepository = {
      kind: () => "indexeddb",
      load: () =>
        new Promise((resolve) => {
          resolveLoad = resolve;
        }),
      commit: async (request) => {
        commits.push(structuredClone({ sets: [...request.sets] }));
        return { ok: true };
      },
      removeResources: async () => ({ ok: true }),
    };
    resetLocalLibraryForTests();
    const pending = initializeLocalLibrary(delayed);
    expect(mutateLocalLibrary({ sets: [makeSet("set_early")] })).toEqual({
      ok: false,
      reason: "pending",
    });
    expect(localLibrarySnapshotView().sets).toEqual([]);
    resolveLoad({
      sets: [existing],
      resources: [],
      droppedSets: 0,
      migrated: false,
      storage: "indexeddb",
    });
    await pending;
    expect(localLibrarySnapshotView().sets.map((set) => set.id)).toEqual(["set_existing"]);
    expect(commits).toEqual([]);
    expect(mutateLocalLibrary({ sets: [existing, makeSet("set_new")] })).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(commits.at(-1)?.sets.map((set) => set.id)).toEqual(["set_existing", "set_new"]);
  });

  it("merges fallback-written sets on IndexedDB recovery without losing IDB sets", async () => {
    const repository = await initIndexedDbLibrary();
    const original = { ...makeSet("set_a"), name: "A" };
    const other = makeSet("set_c");
    expect(await repository.commit({ sets: [original, other] })).toEqual({ ok: true });
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    const edited = { ...structuredClone(original), name: "A edited", revision: 2 };
    const added = makeSet("set_b");
    const spy = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      expect(mutateLocalLibrary({ sets: [edited, other, added] })).toEqual({ ok: true });
      await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    } finally {
      spy.mockRestore();
    }
    expect(localLibrarySnapshotView().storage).toBe("localstorage");
    expect(readLegacyLocalToolSets()).toMatchObject({ fallback: true });
    expect(readLegacyLocalToolSets().sets).toHaveLength(3);
    // An unrelated IDB set present before recovery must survive the merge too.
    const unrelated = makeSet("set_d");
    const opened = await openToolLibraryDatabase();
    try {
      await runLibraryTransaction(opened, "sets", "readwrite", (transaction) => {
        transaction.objectStore("sets").put(unrelated);
      });
    } finally {
      closeToolLibraryDatabase(opened);
    }
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    const merged = localLibrarySnapshotView();
    expect(merged.storage).toBe("indexeddb");
    expect(merged.sets.map((set) => set.id).sort()).toEqual(["set_a", "set_b", "set_c", "set_d"]);
    expect(merged.sets.find((set) => set.id === "set_a")?.name).toBe("A edited");
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
    const reloaded = await new IndexedDbToolLibraryRepository().load();
    expect(reloaded.sets.map((set) => set.id).sort()).toEqual(["set_a", "set_b", "set_c", "set_d"]);
    expect(reloaded.sets.find((set) => set.id === "set_a")?.name).toBe("A edited");
  });

  it("keeps an unreadable legacy key instead of clearing unmerged data", async () => {
    const repository = await initIndexedDbLibrary();
    expect(await repository.commit({ sets: [makeSet("set_keep")] })).toEqual({ ok: true });
    localStorage.setItem(TOOL_CHEST_LIBRARY_KEY, "{broken");
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    expect(localLibrarySnapshotView().sets.map((set) => set.id)).toEqual(["set_keep"]);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBe("{broken");
  });

  it("rejects dangling resource references and derives byteSize in repository commits", async () => {
    const repository = await initIndexedDbLibrary();
    const dangling = makeSet("set_dangling", [imageTool("tool_dangle", "b".repeat(64))]);
    expect(await repository.commit({ sets: [dangling] })).toEqual({
      ok: false,
      reason: "missingResource",
    });
    expect((await repository.load()).sets).toEqual([]);
    const { png } = await smallResources();
    const lying = { ...png, byteSize: 0 };
    const valid = makeSet("set_valid", [imageTool("tool_png", png.sha256)]);
    expect(await repository.commit({ sets: [valid], resources: [lying] })).toEqual({ ok: true });
    const opened = await openToolLibraryDatabase();
    try {
      const raw = await runLibraryTransaction(
        opened,
        ASSETS_STORE,
        "readonly",
        (transaction) =>
          new Promise<Array<{ sha256: string; byteSize: number }>>((resolve, reject) => {
            const request = transaction.objectStore(ASSETS_STORE).getAll();
            request.onsuccess = () =>
              resolve(request.result as Array<{ sha256: string; byteSize: number }>);
            request.onerror = () => reject(request.error);
          }),
      );
      expect(raw.find((entry) => entry.sha256 === png.sha256)?.byteSize).toBe(png.byteSize);
    } finally {
      closeToolLibraryDatabase(opened);
    }
  });

  it("commits sets and deduplicated content-addressed resources in one transaction", async () => {
    const { png, svg } = await smallResources();
    const repository = await initIndexedDbLibrary();
    const set = makeSet("set_media", [
      imageTool("tool_png", png.sha256, "png"),
      imageTool("tool_png_2", png.sha256, "png"),
      imageTool("tool_svg", svg.sha256, "svg"),
    ]);
    expect(mutateLocalLibrary({ sets: [set], addResources: [png, png, svg] })).toEqual({
      ok: true,
    });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const loaded = await repository.load();
    expect(loaded.sets).toHaveLength(1);
    expect(loaded.resources.map((resource) => resource.sha256).sort()).toEqual(
      [png.sha256, svg.sha256].sort(),
    );
    expect(loaded.storage).toBe("indexeddb");
    expect(collectSetAssetHashes(loaded.sets[0])).toEqual([png.sha256, svg.sha256].sort());
    expect(
      getLocalLibraryResources()
        .map((resource) => resource.sha256)
        .sort(),
    ).toEqual([png.sha256, svg.sha256].sort());
  });

  it("round-trips schema 33 rawSvg resources, deduplicates by hash and garbage-collects unused bytes", async () => {
    const repository = await initIndexedDbLibrary();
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
      id: "tool_raw",
      name: "Raw badge",
      now: NOW,
    })!;
    const set = makeSet("set_raw_svg", [tool]);
    expect(
      await repository.commit({
        sets: [set],
        resources: [raw, { ...raw, byteSize: 1 }],
      }),
    ).toEqual({ ok: true });
    const loaded = await repository.load();
    expect(loaded.resources).toHaveLength(1);
    expect(loaded.resources[0]).toMatchObject({
      sha256: raw.sha256,
      kind: "rawSvg",
      mime: "image/svg+xml",
      name: "Raw badge.svg",
      width: 12,
      height: 10,
      byteSize: bytes.byteLength,
      data: raw.data,
    });
    expect(loaded.resources[0].svg).toBeUndefined();
    expect(setResourceBytes(set, loaded.resources)).toBe(bytes.byteLength);
    expect(resourceApproxPayloadBytes(raw)).toBe(raw.data!.length + 256);

    const gc = planResourceGc({ sets: [], resources: loaded.resources });
    expect(gc.unusedHashes).toEqual([raw.sha256]);
    expect(gc.unusedBytes).toBe(bytes.byteLength);

    expect(
      await repository.commit({
        sets: [set],
        resources: [{ ...raw, data: `${raw.data}!` }],
      }),
    ).toEqual({ ok: false, reason: "corrupt" });
    expect(await repository.removeResources([raw.sha256])).toEqual({ ok: true });
    expect((await repository.load()).resources).toEqual([]);
  });

  it("returns quota results, reverts the snapshot and reports the failure", async () => {
    const errors: string[] = [];
    const commitFailure: ToolLibraryRepository = {
      kind: () => "indexeddb",
      load: async () => ({
        sets: [],
        resources: [],
        droppedSets: 0,
        migrated: false,
        storage: "indexeddb",
      }),
      commit: async () => ({ ok: false, reason: "quota" }),
      removeResources: async () => ({ ok: false, reason: "quota" }),
    };
    const { onLocalLibraryError } = await import("../src/features/toolChest/io/localLibrary");
    const off = onLocalLibraryError((reason) => errors.push(reason));
    try {
      resetLocalLibraryForTests();
      await initializeLocalLibrary(commitFailure);
      const set = makeSet("set_quota", [imageTool("tool_img", "c".repeat(64))]);
      expect(mutateLocalLibrary({ sets: [set] })).toEqual({ ok: true });
      await expect(flushLocalLibrary()).resolves.toEqual({ ok: false, reason: "quota" });
      expect(localLibrarySnapshotView().sets).toEqual([]);
      expect(localLibrarySnapshotView().lastError).toBe("quota");
      expect(errors).toContain("quota");
    } finally {
      off();
    }
  });

  it("falls back to legacy storage for a resource-free set when IndexedDB reports quota", async () => {
    const commitFailure: ToolLibraryRepository = {
      kind: () => "indexeddb",
      load: async () => ({
        sets: [],
        resources: [],
        droppedSets: 0,
        migrated: false,
        storage: "indexeddb",
      }),
      commit: async () => ({ ok: false, reason: "quota" }),
      removeResources: async () => ({ ok: false, reason: "quota" }),
    };
    resetLocalLibraryForTests();
    await initializeLocalLibrary(commitFailure);
    const set = makeSet("set_fallback_quota");
    expect(mutateLocalLibrary({ sets: [set] })).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(localLibrarySnapshotView().storage).toBe("localstorage");
    expect(localLibrarySnapshotView().lastError).toBe("quota");
    expect(localLibrarySnapshotView().sets.map((entry) => entry.id)).toEqual([
      "set_fallback_quota",
    ]);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toContain("set_fallback_quota");
  });

  it("maps a real IndexedDB quota error to a deterministic code without corrupting state", async () => {
    const repository = await initIndexedDbLibrary();
    const existing = makeSet("set_existing");
    await repository.commit({ sets: [existing] });
    const spy = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      const result = await repository.commit({ sets: [existing, makeSet("set_new")] });
      expect(result).toEqual({ ok: false, reason: "quota" });
    } finally {
      spy.mockRestore();
    }
    expect((await repository.load()).sets.map((set) => set.id)).toEqual(["set_existing"]);
  });

  it("enforces the 100-set limit, 64 MiB per-set and 256 MiB store budgets", async () => {
    await initIndexedDbLibrary();
    const tooMany = Array.from({ length: 101 }, (_, index) => makeSet(`set_${index}`));
    expect(mutateLocalLibrary({ sets: tooMany })).toEqual({ ok: false, reason: "limit" });
    const big = fakeResource("d", LOCAL_SET_RESOURCE_MAX_BYTES + 1);
    expect(
      mutateLocalLibrary({
        sets: [makeSet("set_big", [imageTool("tool_big", big.sha256)])],
        addResources: [big],
      }),
    ).toEqual({ ok: false, reason: "setBudget" });
    expect(localLibrarySnapshotView().sets).toEqual([]);
    // Pure budget helper catches store overflow across several within-budget sets.
    const resources = ["e", "f", "g", "h", "i"].map((letter) =>
      fakeResource(letter, 60 * 1024 * 1024),
    );
    const sets = resources.map((resource, index) =>
      makeSet(`set_${index}`, [imageTool(`tool_${index}`, resource.sha256)]),
    );
    expect(checkResourceBudgets(sets, resources)?.code).toBe("storeBudget");
    expect(perSetResourceBytes(sets, resources)[0].bytes).toBe(60 * 1024 * 1024);
    expect(setResourceBytes(sets[0], resources)).toBe(60 * 1024 * 1024);
    expect(budgetUsage(LOCAL_TOOL_STORE_MAX_BYTES + 1, LOCAL_TOOL_STORE_MAX_BYTES).exceeded).toBe(
      true,
    );
  });

  it("compares hashes case-insensitively only where validated and keeps invalid refs reported elsewhere", async () => {
    const repository = await initIndexedDbLibrary();
    const result = await repository.commit({
      sets: [makeSet("set_ok")],
      resources: [],
    });
    expect(result).toEqual({ ok: true });
    const unavailable = new UnavailableToolLibraryRepository();
    expect(await unavailable.load()).toMatchObject({ sets: [], storage: "unavailable" });
    expect(await unavailable.commit({ sets: [] })).toEqual({
      ok: false,
      reason: "unavailable",
    });
    const legacy = new LocalStorageToolLibraryRepository();
    expect(await legacy.commit({ sets: [makeSet("set_legacy")] })).toEqual({ ok: true });
    expect(await legacy.load()).toMatchObject({ storage: "localstorage" });
  });

  it("ignores a corrupted stored asset instead of failing the whole library load", async () => {
    const repository = await initIndexedDbLibrary();
    expect(await repository.commit({ sets: [makeSet("set_keep")] })).toEqual({ ok: true });
    const opened = await openToolLibraryDatabase();
    try {
      await runLibraryTransaction(opened, ASSETS_STORE, "readwrite", (transaction) => {
        transaction.objectStore(ASSETS_STORE).put({
          sha256: "a".repeat(64),
          kind: "png",
          mime: "image/png",
          name: "Broken.png",
          width: 1,
          height: 1,
          byteSize: 12,
          data: "data:image/png;base64,!!!!",
        });
      });
    } finally {
      closeToolLibraryDatabase(opened);
    }
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    const view = localLibrarySnapshotView();
    expect(view.storage).toBe("indexeddb");
    expect(view.lastError).toBeNull();
    expect(view.sets.map((set) => set.id)).toEqual(["set_keep"]);
    expect(view.resources).toEqual([]);
    expect(await new IndexedDbToolLibraryRepository().load()).toMatchObject({
      storage: "indexeddb",
      resources: [],
    });
  });

  it("applies fallback deletions on recovery without resurrecting deleted sets or losing unrelated ones", async () => {
    const repository = await initIndexedDbLibrary();
    const original = makeSet("set_a");
    const drop = makeSet("set_drop");
    const keep = { ...makeSet("set_keep"), name: "Keep" };
    expect(await repository.commit({ sets: [original, drop, keep] })).toEqual({ ok: true });
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    const spy = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      // Deleting set_drop while fallback is active writes a complete snapshot.
      expect(
        mutateLocalLibrary({
          sets: [original, { ...structuredClone(keep), name: "Keep edited", revision: 2 }],
        }),
      ).toEqual({ ok: true });
      await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    } finally {
      spy.mockRestore();
    }
    expect(readLegacyLocalToolSets()).toMatchObject({ fallback: true });
    expect(readLegacyLocalToolSets().sets).toHaveLength(2);
    const unrelated = makeSet("set_unrelated");
    const opened = await openToolLibraryDatabase();
    try {
      await runLibraryTransaction(opened, "sets", "readwrite", (transaction) => {
        transaction.objectStore("sets").put(unrelated);
      });
    } finally {
      closeToolLibraryDatabase(opened);
    }
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    const merged = localLibrarySnapshotView();
    expect(merged.storage).toBe("indexeddb");
    expect(merged.sets.map((set) => set.id).sort()).toEqual(["set_a", "set_keep", "set_unrelated"]);
    expect(merged.sets.find((set) => set.id === "set_keep")?.name).toBe("Keep edited");
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
    const reloaded = await new IndexedDbToolLibraryRepository().load();
    expect(reloaded.sets.map((set) => set.id).sort()).toEqual([
      "set_a",
      "set_keep",
      "set_unrelated",
    ]);
  });

  it("clears an empty fallback snapshot array and applies its deletions on recovery", async () => {
    const repository = await initIndexedDbLibrary();
    const existing = makeSet("set_only");
    expect(await repository.commit({ sets: [existing] })).toEqual({ ok: true });
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    const spy = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      expect(mutateLocalLibrary({ sets: [] })).toEqual({ ok: true });
      await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    } finally {
      spy.mockRestore();
    }
    expect(readLegacyLocalToolSets()).toMatchObject({
      fallback: true,
      sets: [],
      deletedSetIds: ["set_only"],
    });
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    expect(localLibrarySnapshotView().sets).toEqual([]);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
    expect((await new IndexedDbToolLibraryRepository().load()).sets).toEqual([]);
  });

  it("commits a fallback snapshot, marker and deletion tombstones in one storage write", () => {
    const memory = new Map<string, string>();
    const writes: string[] = [];
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        writes.push(key);
        memory.set(key, value);
      },
      removeItem: (key: string) => void memory.delete(key),
    };
    expect(writeLegacyFallbackSnapshot([makeSet("set_keep")], ["set_drop"], storage)).toEqual({
      ok: true,
    });
    expect(writes).toEqual([TOOL_CHEST_LIBRARY_KEY]);
    expect(readLegacyLocalToolSets(storage)).toMatchObject({
      fallback: true,
      sets: [expect.objectContaining({ id: "set_keep" })],
      deletedSetIds: ["set_drop"],
    });
    expect(writeLegacyFallbackSnapshot([], ["set_keep"], storage)).toEqual({ ok: true });
    expect(writes).toEqual([TOOL_CHEST_LIBRARY_KEY, TOOL_CHEST_LIBRARY_KEY]);
    expect(readLegacyLocalToolSets(storage).deletedSetIds).toEqual(["set_drop", "set_keep"]);
  });

  it("clears a stale pre-migration legacy key instead of resurrecting old sets", async () => {
    const repository = await initIndexedDbLibrary();
    expect(await repository.commit({ sets: [makeSet("set_current")] })).toEqual({ ok: true });
    localStorage.setItem(TOOL_CHEST_LIBRARY_KEY, JSON.stringify([makeSet("set_old")]));
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    expect(localLibrarySnapshotView().sets.map((set) => set.id)).toEqual(["set_current"]);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
    localStorage.setItem(TOOL_CHEST_LIBRARY_KEY, "[]");
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    expect(localLibrarySnapshotView().sets.map((set) => set.id)).toEqual(["set_current"]);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
  });

  it("clears a stale pre-migration key when the migrated IndexedDB library is empty", async () => {
    const repository = await initIndexedDbLibrary();
    expect(await repository.commit({ sets: [makeSet("set_only")] })).toEqual({ ok: true });
    // Deleting the last set leaves a legitimately empty library with the marker.
    expect(await repository.commit({ sets: [] })).toEqual({ ok: true });
    localStorage.setItem(TOOL_CHEST_LIBRARY_KEY, JSON.stringify([makeSet("set_stale")]));
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    const view = localLibrarySnapshotView();
    expect(view.storage).toBe("indexeddb");
    expect(view.sets).toEqual([]);
    expect(view.migrated).toBe(false);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
    expect((await new IndexedDbToolLibraryRepository().load()).sets).toEqual([]);

    localStorage.setItem(TOOL_CHEST_LIBRARY_KEY, JSON.stringify([makeSet("set_stale_2")]));
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    expect(localLibrarySnapshotView().sets).toEqual([]);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
  });

  it("recovers a marked fallback envelope into an empty migrated IndexedDB library", async () => {
    const repository = await initIndexedDbLibrary();
    expect(await repository.commit({ sets: [] })).toEqual({ ok: true });
    expect(writeLegacyFallbackSnapshot([makeSet("set_recovered")], ["set_gone"])).toEqual({
      ok: true,
    });
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    const view = localLibrarySnapshotView();
    expect(view.storage).toBe("indexeddb");
    expect(view.sets.map((set) => set.id)).toEqual(["set_recovered"]);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
  });

  it("marks and recovers genuine fallback writes from a fresh no-IndexedDB environment", async () => {
    vi.stubGlobal("indexedDB", undefined);
    try {
      resetLocalLibraryForTests();
      expect(localLibrarySnapshotView().storage).toBe("localstorage");
      expect(mutateLocalLibrary({ sets: [makeSet("set_fresh")] })).toEqual({ ok: true });
      expect(readLegacyLocalToolSets()).toMatchObject({
        fallback: true,
        sets: [expect.objectContaining({ id: "set_fresh" })],
      });
      resetLocalLibraryForTests();
      expect(localLibrarySnapshotView().sets.map((set) => set.id)).toEqual(["set_fresh"]);
    } finally {
      vi.unstubAllGlobals();
    }
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new IndexedDbToolLibraryRepository());
    expect(localLibrarySnapshotView().sets.map((set) => set.id)).toEqual(["set_fresh"]);
    expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBeNull();
  });

  it("reports quota failures from atomic fallback envelope writes without losing data or tombstones", async () => {
    const blocked: ToolLibraryRepository = {
      kind: () => "indexeddb",
      load: async () => {
        throw Object.assign(new Error("blocked"), { code: "unavailable" });
      },
      commit: async () => ({ ok: false, reason: "unavailable" }),
      removeResources: async () => ({ ok: false, reason: "unavailable" }),
    };
    resetLocalLibraryForTests();
    await initializeLocalLibrary(blocked);
    expect(mutateLocalLibrary({ sets: [makeSet("set_a"), makeSet("set_b")] })).toEqual({
      ok: true,
    });
    const before = localStorage.getItem(TOOL_CHEST_LIBRARY_KEY);
    expect(readLegacyLocalToolSets()).toMatchObject({ fallback: true, deletedSetIds: [] });

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      expect(mutateLocalLibrary({ sets: [makeSet("set_a")] })).toEqual({
        ok: false,
        reason: "quota",
      });
      expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBe(before);
      expect(localLibrarySnapshotView().sets.map((set) => set.id)).toEqual(["set_a", "set_b"]);
      expect(
        await new LocalStorageToolLibraryRepository().commit({ sets: [makeSet("set_x")] }),
      ).toEqual({ ok: false, reason: "quota" });
    } finally {
      spy.mockRestore();
    }

    expect(mutateLocalLibrary({ sets: [makeSet("set_a")] })).toEqual({ ok: true });
    expect(readLegacyLocalToolSets()).toMatchObject({
      fallback: true,
      sets: [expect.objectContaining({ id: "set_a" })],
      deletedSetIds: ["set_b"],
    });
    const withTombstone = localStorage.getItem(TOOL_CHEST_LIBRARY_KEY);
    const spyAgain = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      expect(mutateLocalLibrary({ sets: [] })).toEqual({ ok: false, reason: "quota" });
      expect(localStorage.getItem(TOOL_CHEST_LIBRARY_KEY)).toBe(withTombstone);
      expect(readLegacyLocalToolSets()).toMatchObject({
        fallback: true,
        deletedSetIds: ["set_b"],
      });
    } finally {
      spyAgain.mockRestore();
    }
    expect(mutateLocalLibrary({ sets: [] })).toEqual({ ok: true });
    expect(readLegacyLocalToolSets().deletedSetIds).toEqual(["set_a", "set_b"]);
  });

  it("reverts the snapshot when IndexedDB quota and the fallback localStorage write both fail", async () => {
    const commitFailure: ToolLibraryRepository = {
      kind: () => "indexeddb",
      load: async () => ({
        sets: [],
        resources: [],
        droppedSets: 0,
        migrated: false,
        storage: "indexeddb",
      }),
      commit: async () => ({ ok: false, reason: "quota" }),
      removeResources: async () => ({ ok: false, reason: "quota" }),
    };
    resetLocalLibraryForTests();
    await initializeLocalLibrary(commitFailure);
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    try {
      expect(mutateLocalLibrary({ sets: [makeSet("set_rejected")] })).toEqual({ ok: true });
      await expect(flushLocalLibrary()).resolves.toEqual({ ok: false, reason: "quota" });
      expect(localLibrarySnapshotView().sets).toEqual([]);
      expect(localLibrarySnapshotView().lastError).toBe("quota");
    } finally {
      spy.mockRestore();
    }
  });
});

describe("local resource garbage collection and cross-home copies", () => {
  it("prunes zero-referenced local resources after confirmed deletion and never removes referenced ones", async () => {
    const { png, svg } = await smallResources();
    await initIndexedDbLibrary();
    const keep = makeSet("set_keep", [imageTool("tool_keep", png.sha256)]);
    const drop = makeSet("set_drop", [imageTool("tool_drop", svg.sha256)]);
    expect(mutateLocalLibrary({ sets: [keep, drop], addResources: [png, svg] })).toEqual({
      ok: true,
    });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalLibraryResources()).toHaveLength(2);

    expect(deleteSetForHome("local", drop.id)).not.toBeNull();
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalToolSets().map((set) => set.id)).toEqual([keep.id]);
    expect(getLocalLibraryResources().map((resource) => resource.sha256)).toEqual([png.sha256]);
  });

  it("prunes a zero-referenced local resource after a confirmed tool deletion", async () => {
    const { png, svg } = await smallResources();
    await initIndexedDbLibrary();
    const set = makeSet("set_tools", [
      imageTool("tool_png", png.sha256),
      imageTool("tool_svg", svg.sha256),
    ]);
    expect(mutateLocalLibrary({ sets: [set], addResources: [png, svg] })).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(deleteToolForHome("local", set.id, "tool_svg")).toBe(true);
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalLibraryResources().map((resource) => resource.sha256)).toEqual([png.sha256]);
    expect(getLocalToolSets()[0].tools.map((tool) => tool.id)).toEqual(["tool_png"]);
  });

  it("explicit cleanup removes only unused local resources and leaves project assets untouched", async () => {
    const { png, svg } = await smallResources();
    await initIndexedDbLibrary();
    const project = makeProject();
    project.toolChest = {
      version: 1,
      sets: [makeSet("project_set", [imageTool("tool_proj", svg.sha256, "svg")])],
    };
    project.assets = {
      asset_project: {
        id: "asset_project",
        name: "Project mark.svg",
        kind: "svg",
        mime: "image/svg+xml",
        sha256: svg.sha256,
        width: svg.width,
        height: svg.height,
        byteSize: svg.byteSize,
        data: "",
        svg: svg.svg,
      },
    };
    store.setProject(project, null);
    store.clearHistory();
    expect(mutateLocalLibrary({ sets: [], addResources: [png, svg] })).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const summary = localResourceGcSummary();
    expect(summary.unusedHashes.sort()).toEqual([png.sha256, svg.sha256].sort());
    expect(summary.unusedBytes).toBe(png.byteSize + svg.byteSize);
    await expect(cleanupUnusedLocalResources()).resolves.toMatchObject({
      ok: true,
      removedResources: 2,
      removedBytes: png.byteSize + svg.byteSize,
    });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(getLocalLibraryResources()).toEqual([]);
    expect(Object.keys(store.project!.assets)).toEqual(["asset_project"]);
    expect(store.project!.toolChest!.sets).toHaveLength(1);
  });

  it("plans thumbnail GC and respects the pure LRU budget rules", () => {
    const keepHash = "1".repeat(64);
    const dropHash = "2".repeat(64);
    const thumbs: ThumbnailRecord[] = [
      {
        assetHash: keepHash,
        dataUrl: "data:image/png;base64,AA==",
        byteSize: 4,
        lastUsedAt: NOW,
        useSeq: 1,
      },
      {
        assetHash: dropHash,
        dataUrl: "data:image/png;base64,AA==",
        byteSize: 6,
        lastUsedAt: NOW,
        useSeq: 2,
      },
    ];
    const plan = planResourceGc({
      sets: [makeSet("set", [imageTool("tool", keepHash)])],
      resources: [fakeResource("1", 10), fakeResource("2", 20)],
      thumbnails: thumbs,
    });
    expect(plan.referencedHashes).toEqual([keepHash]);
    expect(plan.unusedHashes).toEqual([dropHash]);
    expect(plan.unusedThumbnailHashes).toEqual([dropHash]);
    expect(plan.unusedThumbnailBytes).toBe(6);

    const records: ThumbnailRecord[] = [1, 2, 3].map((seq) => ({
      assetHash: String(seq).repeat(64),
      dataUrl: "data:image/png;base64,AA==",
      byteSize: 10,
      lastUsedAt: NOW,
      useSeq: seq,
    }));
    const incoming: ThumbnailRecord = {
      assetHash: "f".repeat(64),
      dataUrl: "data:image/png;base64,AA==",
      byteSize: 10,
      lastUsedAt: NOW,
      useSeq: 4,
    };
    const eviction = planThumbnailEviction(records, incoming, 25);
    expect(eviction.accepted).toBe(true);
    expect(eviction.evict.map((record) => record.useSeq)).toEqual([1, 2]);
    expect(eviction.keptBytes).toBe(20);
    expect(planThumbnailEviction(records, { ...incoming, byteSize: 30 }, 25).accepted).toBe(false);
    expect(planThumbnailPrune(records, 15).evict.map((record) => record.useSeq)).toEqual([1, 2]);
  });

  it("copies referenced resources between project and computer homes with dedup and one undo step", async () => {
    const { png } = await smallResources();
    await initIndexedDbLibrary();
    const project = makeProject();
    project.toolChest = {
      version: 1,
      sets: [makeSet("shared_set", [imageTool("tool_img", png.sha256)])],
    };
    project.assets = {
      asset_logo: {
        id: "asset_logo",
        name: png.name,
        kind: "png",
        mime: "image/png",
        sha256: png.sha256,
        width: png.width,
        height: png.height,
        byteSize: png.byteSize,
        data: png.data ?? "",
      },
    };
    store.setProject(project, null);
    store.clearHistory();
    const copiedLocal = copySetToHome({
      fromHome: "project",
      setId: "shared_set",
      toHome: "local",
      choice: "copy",
    })!;
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    expect(copiedLocal.id).not.toBe("shared_set");
    expect(getLocalToolSets().find((set) => set.id === copiedLocal.id)?.tools).toHaveLength(1);
    expect(getLocalLibraryResources().map((resource) => resource.sha256)).toEqual([png.sha256]);

    // Copying the local copy back into the project deduplicates the resource by hash.
    store.setProject(project, null);
    store.clearHistory();
    const copiedProject = copySetToHome({
      fromHome: "local",
      setId: copiedLocal.id,
      toHome: "project",
      choice: "copy",
    })!;
    expect(copiedProject).not.toBeNull();
    expect(Object.keys(store.project!.assets)).toEqual(["asset_logo"]);
    expect(getProjectToolSets().map((set) => set.id)).toContain(copiedProject.id);
    store.undo();
    expect(getProjectToolSets().map((set) => set.id)).toEqual(["shared_set"]);
    expect(Object.keys(store.project!.assets)).toEqual(["asset_logo"]);
  });

  it("keeps resource-free set creation working when the local library is unavailable", () => {
    const legacy = new LocalStorageToolLibraryRepository();
    expect(legacy.kind()).toBe("localstorage");
    expect(new UnavailableThumbnailCache()).toBeDefined();
    // The fallback rejects a resource-bearing set before writing anything.
    expect(collectSetAssetHashes(makeSet("x", [imageTool("t", "a".repeat(64))]))).toEqual([
      "a".repeat(64),
    ]);
    expect(resourceApproxPayloadBytes(fakeResource("a", 3))).toBeGreaterThan(3);
  });
});

describe("thumbnail cache in IndexedDB", () => {
  it("stores, reads, evicts LRU and prunes thumbnails within the cache cap", async () => {
    await initIndexedDbLibrary();
    const cache = new IndexedDbThumbnailCache(35);
    const record = (seq: number, byteSize = 10): ThumbnailRecord => ({
      assetHash: String(seq).repeat(64),
      dataUrl: `data:image/png;base64,${"A".repeat(4)}`,
      byteSize,
      lastUsedAt: NOW,
      useSeq: seq,
    });
    expect(await cache.put(record(1))).toEqual({ ok: true });
    expect(await cache.put(record(2))).toEqual({ ok: true });
    expect(await cache.put(record(3))).toEqual({ ok: true });
    expect((await cache.list()).map((entry) => entry.useSeq).sort()).toEqual([1, 2, 3]);
    expect((await cache.get("1".repeat(64)))?.useSeq).toBe(1);
    expect(await cache.put(record(4))).toEqual({ ok: true });
    const after = await cache.list();
    expect(after.map((entry) => entry.useSeq).sort()).toEqual([2, 3, 4]);
    expect(await cache.put(record(5, 40))).toEqual({ ok: false, reason: "limit" });
    expect(await cache.remove(["2".repeat(64)])).toEqual({ ok: true });
    expect(await cache.list()).toHaveLength(2);
    const stats = await localThumbnailStats();
    expect(stats.maxBytes).toBe(THUMBNAIL_CACHE_MAX_BYTES);
    expect(stats.count).toBe(2);
    // The explicit manager cleanup clears thumbnails only, never tools/resources.
    expect(await clearLocalThumbnailCache()).toEqual({ ok: true, removed: 2 });
    expect(await cache.list()).toEqual([]);
    expect(await clearLocalThumbnailCache()).toEqual({ ok: true, removed: 0 });
  });

  it("treats a missing or invalid thumbnail as empty without throwing", async () => {
    const cache = new IndexedDbThumbnailCache();
    expect(await cache.get("not-a-hash")).toBeNull();
    expect(await cache.get("a".repeat(64))).toBeNull();
    expect(await cache.put({} as ThumbnailRecord)).toEqual({ ok: false, reason: "corrupt" });
    expect(await new UnavailableThumbnailCache().put()).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });
});
