// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as PlatformModule from "../src/io/platform";
import type { Project } from "../src/model/types";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { store } from "../src/state/store";
import { setLanguagePreference } from "../src/i18n";
import { closeAllDialogs } from "../src/ui/dialogs";
import {
  armedOverrideKeys,
  buildImageToolFromResource,
  contentResourceFromBytes,
  createSetForHome,
  disarmTool,
  flushLocalLibrary,
  getProjectToolSets,
  getToolChestState,
  imageOverrideControls,
  initializeLocalLibrary,
  insertToolForHome,
  openSaveToolDialog,
  renderToolChestPanel,
  resetLocalLibraryForTests,
  setArmedRepeat,
  setToolChestSearch,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import { expectNoLegacyDom } from "./helpers/dialogL3";

const platformMock = vi.hoisted(() => ({ picked: [] as File[] }));
vi.mock("../src/io/platform", async (importOriginal) => {
  const actual = await importOriginal<typeof PlatformModule>();
  return {
    ...actual,
    pickImages: vi.fn(async () => platformMock.picked),
  };
});

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 2, 4, 6]);
const PNG_DATA = `data:image/png;base64,${btoa(String.fromCharCode(...PNG_BYTES))}`;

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

function pngFile(name = "Logo.png"): File {
  return new File([new Uint8Array(PNG_BYTES).buffer], name, { type: "image/png" });
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function waitFor<T>(read: () => T | null): Promise<T> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for UI");
}

async function waitForModal(): Promise<HTMLElement> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const node = document.querySelector<HTMLElement>(".dialog-layer .dlg");
    if (node) {
      expectNoLegacyDom(node);
      return node;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("missing dialog");
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  closeAllDialogs();
  document.body.replaceChildren();
  platformMock.picked = [];
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "set", source: "project", setId: "" };
  getToolChestState().recent = [];
  setToolChestSearch("");
  disarmTool();
  await setLanguagePreference("en");
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width: 2, height: 2, close: () => undefined }) as unknown as ImageBitmap),
  );
});

afterEach(async () => {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
  disarmTool();
  await flushLocalLibrary().catch(() => undefined);
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
  vi.unstubAllGlobals();
});

describe("image tool tiles and entry points", () => {
  it("renders the image badge, thumbnail, accessible name and missing-resource badge lazily", async () => {
    const resource = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Logo.png",
      width: 2,
      height: 2,
    });
    const project = makeProject();
    project.assets.img_logo = {
      id: "img_logo",
      name: "Logo.png",
      kind: "png",
      mime: "image/png",
      sha256: resource.sha256,
      width: 2,
      height: 2,
      byteSize: PNG_BYTES.length,
      data: PNG_DATA,
    };
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    const tool = buildImageToolFromResource(resource, {
      id: "tool_logo",
      name: "Logo",
      now: NOW,
      widthPt: 40,
      heightPt: 20,
    })!;
    insertToolForHome("project", set.id, tool);
    insertToolForHome("project", set.id, {
      ...tool,
      id: "tool_missing",
      name: "Missing",
      payload: { ...tool.payload, assetHash: "f".repeat(64) },
    });
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);

    renderToolChestPanel(host);
    const tiles = [...host.querySelectorAll<HTMLElement>(".toolchest-tile")];
    expect(tiles).toHaveLength(2);
    const logo = tiles.find((tile) => tile.dataset.toolId === "tool_logo")!;
    expect(logo.getAttribute("title")).toContain("Logo Copy, Image, Project, Media");
    expect(logo.querySelector(".toolchest-badge-type")?.getAttribute("title")).toBe("Image");
    expect(logo.querySelector(".toolchest-tile-thumb-placeholder")).not.toBeNull();
    const thumb = await waitFor(() =>
      logo.querySelector<HTMLImageElement>(".toolchest-tile-thumb"),
    );
    expect(thumb.getAttribute("aria-hidden")).toBe("true");
    expect(thumb.src).toBe(PNG_DATA);
    expect(thumb.alt).toBe("");

    const missing = tiles.find((tile) => tile.dataset.toolId === "tool_missing")!;
    expect(missing.getAttribute("title")).toContain("Image resource missing");
    expect(missing.querySelector(".toolchest-badge-missing")?.textContent).toBe(
      "Image resource missing",
    );
    expect(
      missing.querySelector<HTMLElement>(".toolchest-tile-preview")?.dataset.imageMissing,
    ).toBe("true");
  });

  it("adds an image tool through the panel button and picker dialog with keyboard focus", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "Media" })!;
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const addButton = host.querySelector<HTMLButtonElement>(".toolchest-set-image-btn")!;
    expect(addButton.getAttribute("aria-label")).toBe("Add image tool…");
    platformMock.picked = [
      pngFile("Logo.png"),
      new File(["notes"], "notes.txt", { type: "text/plain" }),
    ];
    addButton.click();
    const dialog = await waitForModal();
    await nextFrame();
    expect(dialog.textContent).toContain("Image tool results");
    expect(dialog.textContent).toContain("1 added, 1 rejected");
    expect(dialog.textContent).toContain("Logo.png — added as an image tool.");
    expect(dialog.textContent).toContain("Not a PNG or JPEG image.");
    expect(dialog.querySelectorAll(".toolchest-image-result")).toHaveLength(2);
    expect(document.activeElement?.closest(".dlg")).not.toBeNull();
    const close = [...dialog.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
      button.textContent?.includes("Close"),
    )!;
    close.click();
    await nextFrame();
    await nextFrame();
    expect(host.querySelectorAll(".toolchest-tile")).toHaveLength(1);
    expect(getProjectToolSets()[0].tools[0]).toMatchObject({ type: "image", mode: "copy" });
  });

  it("exposes Add image tool in the set menu and accepts PNG/JPEG drops on a set icon", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "Media" })!;
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const menuButton = [
      ...host.querySelectorAll<HTMLButtonElement>(".toolchest-set-header button"),
    ].find((button) => button.getAttribute("aria-label") === "Tool set menu")!;
    menuButton.click();
    expect(document.body.textContent).toContain("Add image tool…");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await nextFrame();

    const railButton = host.querySelector<HTMLButtonElement>(
      '.toolchest-setrail-btn[data-toolchest-set="' + set.id + '"]',
    )!;
    expect(railButton).not.toBeNull();
    const file = pngFile("Dropped.png");
    const before = JSON.stringify([...PNG_BYTES]);
    const drop = new Event("drop", { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(drop, "dataTransfer", {
      value: { types: ["Files"], files: [file], dropEffect: "" },
    });
    railButton.dispatchEvent(drop);
    await nextFrame();
    expect(drop.defaultPrevented).toBe(true);
    const dialog = await waitForModal();
    expect(dialog.textContent).toContain("Dropped.png — added as an image tool.");
    dialog.querySelector<HTMLButtonElement>("button.is-primary")?.click();
    await nextFrame();
    await nextFrame();
    expect(JSON.stringify([...PNG_BYTES])).toBe(before);
    expect(getProjectToolSets()[0].tools[0].name).toBe("Dropped.png");
    expect(Object.values(store.project!.assets)).toHaveLength(1);

    // An internal tile drag is not a file drop and must not open the dialog.
    closeAllDialogs();
    const tileDrag = new Event("drop", { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(tileDrag, "dataTransfer", {
      value: { types: ["application/x-gridscalr-tool"], files: [], dropEffect: "" },
    });
    railButton.dispatchEvent(tileDrag);
    await nextFrame();
    expect(document.querySelector(".dialog-layer")).toBeNull();
  });

  it("saves a selected image item through the existing save dialog as a copy-only image tool", async () => {
    const resource = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Logo.png",
      width: 2,
      height: 2,
    });
    const project = makeProject();
    project.assets.img_logo = {
      id: "img_logo",
      name: "Logo.png",
      kind: "png",
      mime: "image/png",
      sha256: resource.sha256,
      width: 2,
      height: 2,
      byteSize: PNG_BYTES.length,
      data: PNG_DATA,
    };
    const layer = layersForKind(project, "draw")[0];
    layer.items.push({
      id: "item_image",
      pageId: pageIdFor(1),
      kind: "image",
      points: [
        { x: 0, y: 0 },
        { x: 80, y: 40 },
      ],
      color: "#7aa2f7",
      strokeWidth: 1,
      opacity: 0.7,
      image: { assetId: "img_logo", mode: "annotation" },
      visible: true,
      locked: false,
      createdAt: NOW,
      updatedAt: NOW,
    });
    store.setProject(project, null);
    store.setSelection({ layerId: layer.id, itemId: "item_image" });
    const pending = openSaveToolDialog();
    const dialog = await waitForModal();
    expect(dialog.textContent).toContain("Save as image tool");
    expect(dialog.textContent).toContain("Image tools are always placed as a copy.");
    expect(dialog.querySelectorAll(".toolchest-mode-row button")).toHaveLength(0);
    const textInputs = [...dialog.querySelectorAll<HTMLInputElement>('input[type="text"]')];
    const nameInput = textInputs.find((input) => input.maxLength === 120)!;
    nameInput.value = "Image decal";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    const newSetInput = textInputs.find((input) => input.placeholder === "New set name")!;
    newSetInput.value = "Media";
    newSetInput.dispatchEvent(new Event("input", { bubbles: true }));
    [...dialog.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("Save as image tool"))!
      .click();
    await expect(pending).resolves.toBe(true);
    expect(getProjectToolSets()[0].tools[0]).toMatchObject({
      name: "Image decal",
      type: "image",
      mode: "copy",
    });
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "png",
      widthPt: 80,
      heightPt: 40,
      imageMode: "annotation",
      opacity: 0.7,
    });
  });

  it("shows temporary image override controls, updates session overrides and resets without writing the tool", async () => {
    const resource = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Logo.png",
      width: 2,
      height: 2,
    });
    const project = makeProject();
    project.assets.img_logo = {
      id: "img_logo",
      name: "Logo.png",
      kind: "png",
      mime: "image/png",
      sha256: resource.sha256,
      width: 2,
      height: 2,
      byteSize: PNG_BYTES.length,
      data: PNG_DATA,
    };
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Media" })!;
    const tool = buildImageToolFromResource(resource, {
      id: "tool_logo",
      name: "Logo",
      now: NOW,
      widthPt: 40,
      heightPt: 20,
    })!;
    insertToolForHome("project", set.id, tool);
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(
      await import("../src/features/toolChest").then((module) =>
        module.armTool("project", set.id, tool.id),
      ),
    ).toBe(true);

    const controls = imageOverrideControls()!;
    expect(controls.getAttribute("role")).toBe("group");
    expect(controls.getAttribute("aria-label")).toBe("Temporary image settings");
    const inputs = [...controls.querySelectorAll<HTMLInputElement>('input[type="number"]')];
    expect(inputs.map((input) => input.getAttribute("aria-label"))).toEqual([
      "Rotation (°)",
      "Opacity (%)",
      "Width (pt)",
      "Height (pt)",
    ]);
    const mode = controls.querySelector<HTMLSelectElement>("select")!;
    expect(mode.getAttribute("aria-label")).toBe("Mode");
    inputs[0].value = "45";
    inputs[0].dispatchEvent(new Event("change"));
    mode.value = "annotation";
    mode.dispatchEvent(new Event("change"));
    inputs[2].value = "80";
    inputs[2].dispatchEvent(new Event("change"));
    const armed = getToolChestState().armed!;
    expect(armedOverrideKeys(armed)).toEqual(
      expect.arrayContaining(["imageRotation", "imageMode", "imageSize"]),
    );
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      widthPt: 40,
      heightPt: 20,
      imageMode: "background",
    });
    setArmedRepeat(true);
    expect(getToolChestState().armed?.repeat).toBe(true);

    renderToolChestPanel(host);
    const reset = host.querySelector<HTMLButtonElement>(".toolchest-reset-overrides");
    expect(reset).not.toBeNull();
    reset!.click();
    expect(armedOverrideKeys(getToolChestState().armed)).toEqual([]);
    expect(getProjectToolSets()[0].tools[0].payload?.rotation).toBeUndefined();
  });
});
