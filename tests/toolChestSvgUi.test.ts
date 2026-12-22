// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as PlatformModule from "../src/io/platform";
import type { Project } from "../src/model/types";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { measureSvgElements } from "../src/model/svgArtwork";
import { store } from "../src/state/store";
import { setLanguagePreference } from "../src/i18n";
import { closeAllDialogs } from "../src/ui/dialogs";
import {
  addSvgFilesToSet,
  armTool,
  armedOverrideKeys,
  buildSvgToolFromResource,
  buildPlacedSvgItem,
  contentResourceFromSvg,
  createSetForHome,
  disarmTool,
  flushLocalLibrary,
  getProjectToolSets,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  openSaveToolDialog,
  renderToolChestPanel,
  resetLocalLibraryForTests,
  setArmedRepeat,
  setToolChestSearch,
  svgOverrideControls,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import { expectNoLegacyDom } from "./helpers/dialogL3";

const platformMock = vi.hoisted(() => ({ picked: [] as File[] }));
vi.mock("../src/io/platform", async (importOriginal) => {
  const actual = await importOriginal<typeof PlatformModule>();
  return { ...actual, pickSvgs: vi.fn(async () => platformMock.picked) };
});

const NOW = "2026-01-01T00:00:00.000Z";
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" fill="#e30613"/></svg>`;
const BAD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text>No</text></svg>`;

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

function svgFile(name: string, text = SVG): File {
  return new File([text], name, { type: "image/svg+xml" });
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function waitFor<T>(read: () => T | null): Promise<T> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for UI");
}

async function waitForModal(): Promise<HTMLElement> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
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

describe("SVG tool tiles and entry points", () => {
  it("renders the SVG badge, lazy sanitized thumbnail and missing-resource badge", async () => {
    const resource = await contentResourceFromSvg({
      name: "Sign.svg",
      artwork: (() => {
        const elements = [
          { type: "rect" as const, x: 0, y: 0, width: 20, height: 20, style: { fill: "#e30613" } },
        ];
        return {
          version: 1 as const,
          viewBox: { x: 0, y: 0, width: 20, height: 20 },
          elements,
          ...measureSvgElements(elements),
        };
      })(),
    });
    const project = makeProject();
    project.assets.img_sign = {
      id: "img_sign",
      name: "Sign.svg",
      kind: "svg",
      mime: "image/svg+xml",
      sha256: resource.sha256,
      width: 20,
      height: 20,
      byteSize: resource.byteSize,
      data: "",
      svg: resource.svg,
    };
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "SVG tools" })!;
    const tool = buildSvgToolFromResource(resource, {
      id: "tool_sign",
      name: "Sign",
      now: NOW,
      widthPt: 24,
      heightPt: 24,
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
    const sign = tiles.find((tile) => tile.dataset.toolId === "tool_sign")!;
    expect(sign.getAttribute("title")).toContain("Sign Copy, SVG, Project, SVG tools");
    expect(sign.querySelector(".toolchest-badge-type")?.getAttribute("title")).toBe("SVG");
    const thumb = await waitFor(() =>
      sign.querySelector<HTMLImageElement>(".toolchest-tile-thumb"),
    );
    expect(thumb.getAttribute("aria-hidden")).toBe("true");
    expect(
      thumb.src.startsWith("data:image/png;base64,") || thumb.src.startsWith("data:image/svg+xml"),
    ).toBe(true);
    const missing = tiles.find((tile) => tile.dataset.toolId === "tool_missing")!;
    expect(missing.getAttribute("title")).toContain("SVG resource missing");
    expect(missing.querySelector(".toolchest-badge-missing")?.textContent).toBe(
      "SVG resource missing",
    );
    expect(missing.querySelector<HTMLElement>(".toolchest-tile-preview")?.dataset.svgMissing).toBe(
      "true",
    );
  });

  it("adds an SVG tool through the set header button and picker dialog with previews and focus", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "SVG tools" })!;
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const addButton = host.querySelector<HTMLButtonElement>(".toolchest-set-svg-btn")!;
    expect(addButton.getAttribute("aria-label")).toBe("Add SVG tool…");
    platformMock.picked = [svgFile("Sign.svg"), svgFile("Text.svg", BAD_SVG)];
    addButton.click();
    const dialog = await waitForModal();
    await nextFrame();
    expect(dialog.textContent).toContain("SVG tool results");
    expect(dialog.textContent).toContain("1 added, 1 rejected");
    expect(dialog.textContent).toContain("Sign.svg — added as an SVG tool.");
    expect(dialog.textContent).toContain("SVG text elements are not supported yet.");
    expect(dialog.querySelectorAll(".toolchest-svg-result")).toHaveLength(2);
    expect(dialog.querySelectorAll(".toolchest-svg-preview-img")).toHaveLength(1);
    expect(
      dialog.querySelector(".toolchest-svg-preview.d-result-preview .toolchest-svg-preview-img"),
    ).not.toBeNull();
    expect(dialog.querySelector<HTMLImageElement>(".toolchest-svg-preview-img")?.src).toContain(
      "data:image/",
    );
    expect(document.activeElement?.closest(".dlg")).not.toBeNull();
    [...dialog.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("Close"))!
      .click();
    await nextFrame();
    await nextFrame();
    expect(host.querySelectorAll(".toolchest-tile")).toHaveLength(1);
    expect(getProjectToolSets()[0].tools[0]).toMatchObject({ type: "svg", mode: "copy" });
  });

  it("exposes Add SVG tool in the set menu and accepts SVG drops on a set icon", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "SVG tools" })!;
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const menuButton = [
      ...host.querySelectorAll<HTMLButtonElement>(".toolchest-set-header button"),
    ].find((button) => button.getAttribute("aria-label") === "Tool set menu")!;
    menuButton.click();
    expect(document.body.textContent).toContain("Add SVG tool…");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await nextFrame();
    const railButton = host.querySelector<HTMLButtonElement>(
      '.toolchest-setrail-btn[data-toolchest-set="' + set.id + '"]',
    )!;
    const file = svgFile("Dropped.svg");
    const before = await file.text();
    const drop = new Event("drop", { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(drop, "dataTransfer", {
      value: { types: ["Files"], files: [file], dropEffect: "" },
    });
    railButton.dispatchEvent(drop);
    await nextFrame();
    expect(drop.defaultPrevented).toBe(true);
    const dialog = await waitForModal();
    expect(dialog.textContent).toContain("Dropped.svg — added as an SVG tool.");
    expect(dialog.querySelectorAll(".toolchest-svg-result")).toHaveLength(1);
    dialog.querySelector<HTMLButtonElement>("button.is-primary")?.click();
    await nextFrame();
    await nextFrame();
    expect(await file.text()).toBe(before);
    expect(getProjectToolSets()[0].tools[0].name).toBe("Dropped.svg");
    expect(Object.values(store.project!.assets)).toHaveLength(1);
  });

  it("saves a selected placed SVG item through the existing save dialog", async () => {
    const artwork = (() => {
      const elements = [
        { type: "rect" as const, x: 0, y: 0, width: 20, height: 10, style: { fill: "#ff0000" } },
      ];
      return {
        version: 1 as const,
        viewBox: { x: 0, y: 0, width: 20, height: 10 },
        elements,
        ...measureSvgElements(elements),
      };
    })();
    const resource = await contentResourceFromSvg({ name: "Mark.svg", artwork });
    const project = makeProject();
    project.assets.img_mark = {
      id: "img_mark",
      name: "Mark.svg",
      kind: "svg",
      mime: "image/svg+xml",
      sha256: resource.sha256,
      width: 20,
      height: 10,
      byteSize: resource.byteSize,
      data: "",
      svg: artwork,
    };
    const layer = layersForKind(project, "draw")[0];
    const item = buildPlacedSvgItem({
      assetId: "img_mark",
      anchor: { x: 80, y: 60 },
      pageId: pageIdFor(1),
      now: NOW,
      newId: "item_svg",
      settings: { rotation: 20, opacity: 0.7, widthPt: 80, heightPt: 40 },
      label: "Mark.svg",
    });
    layer.items.push(item);
    store.setProject(project, null);
    store.setSelection({ layerId: layer.id, itemId: item.id });
    const pending = openSaveToolDialog();
    const dialog = await waitForModal();
    expect(dialog.textContent).toContain("Save as SVG tool");
    expect(dialog.textContent).toContain(
      "SVG tools are always placed as a copy on a drawing layer.",
    );
    expect(dialog.querySelectorAll(".toolchest-mode-row button")).toHaveLength(0);
    const textInputs = [...dialog.querySelectorAll<HTMLInputElement>('input[type="text"]')];
    textInputs.find((input) => input.maxLength === 120)!.value = "Mark tool";
    textInputs.find((input) => input.placeholder === "New set name")!.value = "Saved SVG";
    [...dialog.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("Save as SVG tool"))!
      .click();
    await expect(pending).resolves.toBe(true);
    expect(getProjectToolSets()[0].tools[0]).toMatchObject({
      name: "Mark tool",
      type: "svg",
      mode: "copy",
    });
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "svg",
      widthPt: 80,
      heightPt: 40,
      opacity: 0.7,
      rotation: 20,
    });
  });

  it("shows SVG override controls without a mode toggle, resets overrides without writing the tool", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "SVG tools" })!;
    const result = await addSvgFilesToSet("project", set.id, [
      { name: "Sign.svg", file: svgFile("Sign.svg") },
    ]);
    const toolId = result[0].toolId!;
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(await armTool("project", set.id, toolId)).toBe(true);
    const controls = svgOverrideControls()!;
    expect(controls.getAttribute("role")).toBe("group");
    expect(controls.getAttribute("aria-label")).toBe("Temporary SVG settings");
    expect(controls.querySelector("select")).toBeNull();
    const inputs = [...controls.querySelectorAll<HTMLInputElement>('input[type="number"]')];
    expect(inputs.map((input) => input.getAttribute("aria-label"))).toEqual([
      "Rotation (°)",
      "Opacity (%)",
      "Width (pt)",
      "Height (pt)",
    ]);
    inputs[0].value = "45";
    inputs[0].dispatchEvent(new Event("change"));
    inputs[1].value = "30";
    inputs[1].dispatchEvent(new Event("change"));
    inputs[2].value = "36";
    inputs[2].dispatchEvent(new Event("change"));
    const armed = getToolChestState().armed!;
    expect(armedOverrideKeys(armed)).toEqual(
      expect.arrayContaining(["svgRotation", "svgOpacity", "svgSize"]),
    );
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({ widthPt: 18, heightPt: 18 });
    expect(getProjectToolSets()[0].tools[0].payload?.rotation).toBeUndefined();
    setArmedRepeat(true);
    renderToolChestPanel(host);
    const reset = host.querySelector<HTMLButtonElement>(".toolchest-reset-overrides");
    expect(reset).not.toBeNull();
    reset!.click();
    expect(armedOverrideKeys(getToolChestState().armed)).toEqual([]);
  });
});
