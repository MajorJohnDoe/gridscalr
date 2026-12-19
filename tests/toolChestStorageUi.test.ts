// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLanguagePreference } from "../src/i18n";
import type { ContentResource, ToolChestTool, ToolSet } from "../src/model/types";
import {
  contentResourceFromBytes,
  flushLocalLibrary,
  initializeLocalLibrary,
  localResourceGcSummary,
  mutateLocalLibrary,
  openToolChestManagerDialog,
  renderStoragePanel,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { UnavailableToolLibraryRepository } from "../src/features/toolChest/io/resourceStore";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { closeAllDialogs } from "../src/ui/dialogs";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 2, 2]);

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
      '.mgr-tabs button[data-tab="storage"]',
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
});
