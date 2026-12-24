// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLanguagePreference } from "../src/i18n";
import { formatBytes } from "../src/io/platform";
import { createProject, defaultDocument } from "../src/model/layers";
import type { ContentResource, ToolChestTool, ToolSet } from "../src/model/types";
import {
  contentResourceFromBytes,
  createSetForHome,
  flushLocalLibrary,
  getProjectToolSets,
  initializeLocalLibrary,
  insertToolForHome,
  localResourceGcSummary,
  localStorageBudgetSummary,
  mutateLocalLibrary,
  openToolChestManagerDialog,
  renderStoragePanel,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { UnavailableToolLibraryRepository } from "../src/features/toolChest/io/resourceStore";
import { selectThumbnailCache } from "../src/features/toolChest/io/thumbnailCache";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 2, 2]);

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function waitFor<T>(read: () => T | null | undefined): Promise<T> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const value = read();
      if (value) {
        resolve(value);
        return;
      }
      if (Date.now() - started > 1500) {
        reject(new Error("timed out waiting for condition"));
        return;
      }
      setTimeout(tick, 10);
    };
    tick();
  });
}

function measureTool(id: string, name: string): ToolChestTool {
  return {
    id,
    name,
    type: "measure",
    mode: "properties",
    payload: { measurementKind: "length", color: "#e30613", strokeWidth: 2 },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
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
    payload: { assetHash: hash, assetKind: "png", widthPt: 20, heightPt: 20 },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function mediaSet(id: string, name: string, hash: string, tools = 2): ToolSet {
  return {
    id,
    name,
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools: Array.from({ length: tools }, (_, index) => imageTool(`${id}_${index}`, hash)),
  };
}

async function resource(bytes: Uint8Array, name: string): Promise<ContentResource> {
  return contentResourceFromBytes({
    bytes,
    kind: "png",
    name,
    width: 2,
    height: 2,
  });
}

function modalButton(text: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>(".dialog-layer button")].find(
    (button) => button.textContent?.trim() === text,
  );
}

beforeEach(async () => {
  localStorage.clear();
  await setLanguagePreference("en");
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
});

afterEach(async () => {
  await flushLocalLibrary();
  await setLanguagePreference("en");
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("Tool Chest storage manager view", () => {
  it("shows budgets, per-set sizes and the unavailable-storage state in English and Swedish", async () => {
    const used = await resource(PNG_BYTES, "Logo.png");
    const unused = await resource(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 3, 4]), "Old.png");
    expect(
      mutateLocalLibrary({
        sets: [mediaSet("set_a", "Site media", used.sha256, 2)],
        addResources: [used, unused],
      }),
    ).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });

    const host = document.createElement("div");
    document.body.append(host);
    renderStoragePanel(host);
    expect(host.textContent).toContain("separate local database");
    expect(host.textContent).toContain("Storage: On-device database");
    expect(host.textContent).toContain("used · 2 stored resources");
    expect(host.textContent).toContain("Site media · 2 tools ·");
    expect(host.textContent).toContain("1 unused local resource can be removed");
    const cleanup = host.querySelector<HTMLButtonElement>(".toolchest-storage-cleanup-btn")!;
    expect(cleanup.textContent).toBe("Clean up unused image resources…");
    expect(localResourceGcSummary().unusedHashes).toEqual([unused.sha256]);

    await setLanguagePreference("sv");
    renderStoragePanel(host);
    expect(host.textContent).toContain("Lagring: Lokal databas");
    expect(host.textContent).toContain("Oanvända bildresurser");
    expect(host.querySelector(".toolchest-storage-cleanup-btn")?.textContent).toBe(
      "Rensa oanvända bildresurser…",
    );
    await setLanguagePreference("en");
  });

  it("confirms the explicit cleanup, removes only unused resources and refreshes the view", async () => {
    const used = await resource(PNG_BYTES, "Logo.png");
    const unused = await resource(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 3, 4]), "Old.png");
    expect(
      mutateLocalLibrary({
        sets: [mediaSet("set_a", "Site media", used.sha256, 1)],
        addResources: [used, unused],
      }),
    ).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    let changed = 0;
    const host = document.createElement("div");
    document.body.append(host);
    renderStoragePanel(host, () => {
      changed += 1;
      renderStoragePanel(host, () => (changed += 1));
    });
    const cleanup = host.querySelector<HTMLButtonElement>(".toolchest-storage-cleanup-btn")!;
    cleanup.click();
    await nextFrame();
    expect(document.body.textContent).toContain("Clean up unused image resources?");
    expect(document.body.textContent).toContain(
      "Referenced resources and project assets stay untouched.",
    );
    modalButton("Clean up unused image resources…")?.click();
    await nextFrame();
    await nextFrame();
    expect(changed).toBeGreaterThan(0);
    expect(localResourceGcSummary().unusedHashes).toEqual([]);
    expect(host.textContent).toContain("No unused local resources.");
    expect(host.textContent).toContain("1 stored resource");
  });

  it("shows the unavailable state and no-resources cleanup message safely", async () => {
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new UnavailableToolLibraryRepository());
    const host = document.createElement("div");
    document.body.append(host);
    renderStoragePanel(host);
    expect(host.textContent).toContain("Storage: Unavailable");
    expect(host.textContent).toContain("Local tool storage is unavailable.");
    expect(host.textContent).toContain("No unused local resources.");
    expect(host.querySelector(".toolchest-storage-cleanup-btn")).toBeNull();
  });

  it("is reachable as the Storage tab of the manager dialog", async () => {
    openToolChestManagerDialog();
    await nextFrame();
    const storageTab = document.querySelector<HTMLButtonElement>(
      '.dlg-tabs .dlg-tab[data-tab="storage"]',
    )!;
    expect(storageTab).toBeDefined();
    storageTab.click();
    await nextFrame();
    expect(document.querySelector('[role="tabpanel"]#mgr-panel-storage')?.textContent).toContain(
      "Storage: On-device database",
    );
    expect(
      document.querySelector<HTMLButtonElement>(".toolchest-storage-thumbnail-clear-btn"),
    ).not.toBeNull();
  });

  it("renders the v7 Storage tab cards, sorted set table, summary and thumbnail stats from real data", async () => {
    store.closeProject();
    const used = await resource(PNG_BYTES, "Logo.png");
    const unused = await resource(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 3, 4]), "Old.png");
    expect(
      mutateLocalLibrary({
        sets: [mediaSet("set_a", "Site media", used.sha256, 5)],
        addResources: [used, unused],
      }),
    ).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
    store.setProject(project, null);
    const projectSet = createSetForHome("project", { name: "Project small" })!;
    insertToolForHome("project", projectSet.id, measureTool("t_project", "Measure"));
    expect(getProjectToolSets()).toHaveLength(1);
    await selectThumbnailCache().put({
      assetHash: "b".repeat(64),
      dataUrl: "data:image/png;base64,AAAA",
      byteSize: 4096,
      lastUsedAt: NOW,
      useSeq: 1,
    });

    openToolChestManagerDialog();
    await nextFrame();
    document.querySelector<HTMLButtonElement>('.dlg-tabs .dlg-tab[data-tab="storage"]')!.click();
    await waitFor(() =>
      document.querySelector("#mgr-panel-storage")?.textContent?.includes("4.0 KB") ? true : null,
    );
    const panel = document.querySelector<HTMLElement>("#mgr-panel-storage")!;
    expect(panel.classList.contains("secondary-panel")).toBe(true);
    expect(panel.querySelector(".mgr-storage-head .d-section-title")?.textContent).toBe("Storage");
    expect(panel.querySelector(".secondary-intro")?.classList.contains("d-lead")).toBe(true);
    expect(panel.querySelector(".secondary-intro")?.textContent).toContain(
      "separate local database",
    );
    expect(panel.querySelector(".secondary-intro")?.textContent).toContain("content-addressed");
    const backend = panel.querySelector<HTMLElement>(".mgr-storage-backend")!;
    expect(backend.classList.contains("d-pill")).toBe(true);
    expect(backend.classList.contains("is-accent")).toBe(true);
    expect(backend.dataset.storage).toBe("indexeddb");

    const cards = [...panel.querySelectorAll<HTMLElement>(".storage-grid .storage-card")];
    expect(cards).toHaveLength(3);
    expect(cards.every((card) => card.classList.contains("d-kpi"))).toBe(true);
    expect(cards[0].querySelector(".sc-k")?.textContent).toContain("This computer");
    expect(cards[0].querySelector(".sc-k")?.classList.contains("d-kpi-label")).toBe(true);
    expect(cards[0].textContent).toContain(formatBytes(localStorageBudgetSummary().resourceBytes));
    expect(cards[0].textContent).toContain("256.0 MB");
    expect(cards[0].textContent).toContain("1 local set");
    expect(cards[0].textContent).toContain("64.0 MB");
    expect(cards[1].querySelector(".sc-k")?.textContent).toContain("Project resources");
    expect(cards[1].textContent).toContain("in the project file");
    expect(cards[1].textContent).toContain("1 project set");
    expect(cards[2].querySelector(".sc-k")?.textContent).toContain("Thumbnail cache");
    expect(cards[2].textContent).toContain("4.0 KB");
    expect(cards[2].textContent).toContain("32.0 MB");
    expect(cards[2].textContent).toContain("LRU cache");
    expect(panel.querySelectorAll(".storage-grid .progress")).toHaveLength(3);
    expect(panel.querySelectorAll(".storage-grid .d-progress")).toHaveLength(3);
    const thumbClear = panel.querySelector<HTMLButtonElement>(
      ".toolchest-storage-thumbnail-clear-btn",
    )!;
    expect(thumbClear.textContent).toBe("Clear thumbnail cache…");
    expect(thumbClear.classList.contains("d-btn")).toBe(true);

    const table = panel.querySelector<HTMLTableElement>(".mgr-storage-table")!;
    expect(table.classList.contains("d-table")).toBe(true);
    expect(panel.querySelector(".mgr-storage-table-wrap")?.classList.contains("d-table-wrap")).toBe(
      true,
    );
    const headers = [...table.querySelectorAll<HTMLTableCellElement>("thead th")];
    expect(headers.every((th) => th.scope === "col")).toBe(true);
    expect(headers.map((th) => th.textContent)).toEqual(["Set", "Home", "Tools", "Resource size"]);
    const rows = [...table.querySelectorAll<HTMLTableRowElement>("tbody tr")];
    expect(rows.map((row) => row.querySelector("strong")?.textContent)).toEqual([
      "Site media",
      "Project small",
    ]);
    expect(rows[0].textContent).toContain("0 groups");
    expect(rows[0].textContent).toContain("This computer");
    expect(rows[1].textContent).toContain("Project");
    expect(table.querySelectorAll(".set-cell")).toHaveLength(2);
    expect(table.querySelectorAll(".size-bar")).toHaveLength(2);
    expect(table.querySelector<HTMLElement>(".size-bar i")?.style.width).toMatch(/%$/);

    const summary = panel.querySelector<HTMLElement>(".summary-line")!;
    expect(summary.classList.contains("d-notice")).toBe(true);
    expect(summary.textContent).toContain("1 unused local resource can be removed.");
    expect(summary.textContent).toContain(
      "Referenced resources and project resources are never deleted automatically.",
    );
    const cleanup = panel.querySelector<HTMLButtonElement>(".toolchest-storage-cleanup-btn")!;
    expect(cleanup.textContent).toBe("Clean up unused image resources…");
    expect(cleanup.classList.contains("d-btn")).toBe(true);
    expect(cleanup.classList.contains("is-danger")).toBe(true);
  });

  it("confirms cleanup and thumbnail clearing from the new Storage tab", async () => {
    const used = await resource(PNG_BYTES, "Logo.png");
    const unused = await resource(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 3, 4]), "Old.png");
    expect(
      mutateLocalLibrary({
        sets: [mediaSet("set_a", "Site media", used.sha256, 1)],
        addResources: [used, unused],
      }),
    ).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    await selectThumbnailCache().put({
      assetHash: "c".repeat(64),
      dataUrl: "data:image/png;base64,AAAA",
      byteSize: 2048,
      lastUsedAt: NOW,
      useSeq: 1,
    });
    openToolChestManagerDialog();
    await nextFrame();
    document.querySelector<HTMLButtonElement>('.dlg-tabs .dlg-tab[data-tab="storage"]')!.click();
    await waitFor(() =>
      document.querySelector("#mgr-panel-storage")?.textContent?.includes("2.0 KB") ? true : null,
    );

    document.querySelector<HTMLButtonElement>(".toolchest-storage-thumbnail-clear-btn")!.click();
    await nextFrame();
    expect(document.body.textContent).toContain("Clear thumbnail cache?");
    modalButton("Clear thumbnail cache…")?.click();
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if ((await selectThumbnailCache().list()).length === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await nextFrame();
    expect((await selectThumbnailCache().list()).length).toBe(0);
    expect(document.querySelector("#mgr-panel-storage")?.textContent).toContain("0 B");

    document.querySelector<HTMLButtonElement>(".toolchest-storage-cleanup-btn")!.click();
    await nextFrame();
    expect(document.body.textContent).toContain("Clean up unused image resources?");
    modalButton("Clean up unused image resources…")?.click();
    await nextFrame();
    await nextFrame();
    expect(localResourceGcSummary().unusedHashes).toEqual([]);
    expect(document.querySelector("#mgr-panel-storage")?.textContent).toContain(
      "No unused local resources were found.",
    );
    expect(document.querySelector("#mgr-panel-storage")?.textContent).toContain(
      "Referenced resources and project resources are never deleted automatically.",
    );
  });

  it("keeps the unavailable state and empty sets in the new Storage tab", async () => {
    resetLocalLibraryForTests();
    await initializeLocalLibrary(new UnavailableToolLibraryRepository());
    openToolChestManagerDialog();
    await nextFrame();
    document.querySelector<HTMLButtonElement>('.dlg-tabs .dlg-tab[data-tab="storage"]')!.click();
    await nextFrame();
    const panel = document.querySelector<HTMLElement>("#mgr-panel-storage")!;
    expect(panel.textContent).toContain("Storage: Unavailable");
    expect(panel.textContent).toContain("Local tool storage is unavailable.");
    const backend = panel.querySelector<HTMLElement>(".mgr-storage-backend")!;
    expect(backend.classList.contains("is-warn")).toBe(true);
    expect(backend.dataset.storage).toBe("unavailable");
    expect(panel.querySelector(".mgr-storage-state .d-notice.is-warn")?.textContent).toContain(
      "Local tool storage is unavailable.",
    );
    expect(panel.querySelectorAll(".storage-card")).toHaveLength(3);
    const empty = panel.querySelector<HTMLElement>(".mgr-storage-table-card .d-empty")!;
    expect(empty.textContent).toContain("No sets to measure yet.");
    expect(panel.querySelector(".summary-line")?.classList.contains("d-notice")).toBe(true);
    expect(panel.textContent).toContain("No unused local resources were found.");
    expect(panel.querySelector(".toolchest-storage-cleanup-btn")).toBeNull();
  });

  it("opens the V5 cleanup confirmation and preserves cancel as a no-op", async () => {
    const used = await resource(PNG_BYTES, "Logo.png");
    const unused = await resource(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 3, 4]), "Old.png");
    expect(
      mutateLocalLibrary({
        sets: [mediaSet("set_a", "Site media", used.sha256, 1)],
        addResources: [used, unused],
      }),
    ).toEqual({ ok: true });
    await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
    const host = document.createElement("div");
    document.body.append(host);
    let changed = 0;
    renderStoragePanel(host, () => {
      changed += 1;
    });
    host.querySelector<HTMLButtonElement>(".toolchest-storage-cleanup-btn")!.click();
    await nextFrame();
    const confirm = document.querySelector<HTMLElement>(".dialog-layer .dlg.a-prompt")!;
    expect(confirm).not.toBeNull();
    expect(confirm.querySelector(".dlg-sub")?.textContent).toContain("unused local resource");
    expect(confirm.querySelector(".d-btn.is-solid-danger")?.textContent).toBe(
      "Clean up unused image resources…",
    );
    modalButton("Cancel")?.click();
    await nextFrame();
    expect(document.querySelector(".dialog-layer .dlg.a-prompt")).toBeNull();
    expect(changed).toBe(0);
    expect(localResourceGcSummary().unusedHashes).toEqual([unused.sha256]);
  });
});
