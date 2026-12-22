// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as PlatformModule from "../src/io/platform";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { RAW_SVG_DATA_URL_PREFIX, RAW_SVG_RENDERER_VERSION } from "../src/model/rawSvg";
import type { Project, ToolChestTool } from "../src/model/types";
import { store } from "../src/state/store";
import { setLanguagePreference } from "../src/i18n";
import { closeAllDialogs } from "../src/ui/dialogs";
import {
  addRawSvgFilesToSet,
  buildPlacedSvgItem,
  contentResourceFromRawSvg,
  createSetForHome,
  disarmTool,
  flushLocalLibrary,
  getLocalLibraryResources,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  openSaveToolDialog,
  openUpdateToolDialog,
  renderToolChestPanel,
  resetLocalLibraryForTests,
  selectedRawSvgCanBecomeTool,
  setToolChestSearch,
} from "../src/features/toolChest";
import { clearRawSvgThumbnailMemoryForTests } from "../src/features/toolChest/io/rawSvgThumbnails";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import {
  defaultRawSvgInspectClient,
  defaultRawSvgRasterClient,
  rawSvgRasterController,
} from "../src/features/rawSvgRaster";
import { base64ToBytes } from "../src/io/base64";
import { REAL_PNG_1X1_BASE64 } from "./helpers/rawSvg";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const platformMock = vi.hoisted(() => ({ picked: [] as File[] }));
vi.mock("../src/io/platform", async (importOriginal) => {
  const actual = await importOriginal<typeof PlatformModule>();
  return { ...actual, pickSvgs: vi.fn(async () => platformMock.picked) };
});

const NOW = "2026-01-01T00:00:00.000Z";
const REAL_PNG = base64ToBytes(REAL_PNG_1X1_BASE64);
const GOOD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" fill="#e30613"/></svg>`;
const BAD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><text x="1" y="10">SECRET_SOURCE_MARKER</text></svg>`;
const BAD_BYTES = new TextEncoder().encode(BAD_SVG);
const BAD_HASH = createHash("sha256").update(BAD_BYTES).digest("hex");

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

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function waitFor<T>(read: () => T | null | undefined): Promise<T> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for UI");
}

async function waitForModals(count = 1): Promise<HTMLElement> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const layers = [...document.querySelectorAll<HTMLElement>(".dialog-layer")];
    if (layers.length >= count) {
      const top = layers.find((layer) => layer.classList.contains("is-top")) ?? layers[0];
      const modal = top.querySelector<HTMLElement>(".dlg, .modal");
      if (modal) return modal;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`missing dialog (expected ${count})`);
}

async function waitForModalCount(count: number): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (document.querySelectorAll(".dialog-layer").length === count) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(
    `unexpected dialog count: ${document.querySelectorAll(".dialog-layer").length}, expected ${count}`,
  );
}

function clearDocumentBody(): void {
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function flushPromises(): Promise<void> {
  for (let index = 0; index < 40; index += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

async function waitForInspectCall(): Promise<void> {
  await waitFor(() =>
    vi.mocked(defaultRawSvgInspectClient.inspect).mock.calls.length > 0 ? true : null,
  );
}

function modalButton(modal: HTMLElement, text: string): HTMLButtonElement {
  const button = [...modal.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
    (entry.textContent ?? "").includes(text),
  );
  if (!button) throw new Error(`missing dialog button ${text}`);
  return button;
}

function acceptRawConsent(modal: HTMLElement): void {
  const box = modal.querySelector<HTMLInputElement>(".raw-svg-consent input[type='checkbox']")!;
  expect(box).not.toBeNull();
  if (!box.checked) box.click();
}

function stubCanvasThumbnail(dataUrl = "data:image/png;base64,THUMB") {
  const context = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    drawImage: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(dataUrl);
}

async function openPicker(
  home: "project" | "local" = "project",
): Promise<{ host: HTMLElement; set: ReturnType<typeof createSetForHome> }> {
  store.setProject(makeProject(), null);
  const set = createSetForHome(home, { name: "SVG tools" })!;
  getToolChestState().selection = { kind: "set", source: home, setId: set.id };
  const host = document.createElement("div");
  document.body.append(host);
  renderToolChestPanel(host);
  const button = host.querySelector<HTMLButtonElement>(".toolchest-set-svg-btn")!;
  button.click();
  return { host, set };
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  clearDocumentBody();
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
  rawSvgRasterController.clear();
  clearRawSvgThumbnailMemoryForTests();
  vi.spyOn(defaultRawSvgRasterClient, "available").mockReturnValue(true);
  vi.spyOn(defaultRawSvgInspectClient, "inspect").mockResolvedValue({
    width: 24,
    height: 12,
    renderer: RAW_SVG_RENDERER_VERSION,
  });
  vi.spyOn(defaultRawSvgRasterClient, "render").mockResolvedValue(REAL_PNG);
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() }) as unknown as ImageBitmap),
  );
});

afterEach(async () => {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  clearDocumentBody();
  disarmTool();
  await flushLocalLibrary().catch(() => undefined);
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
  rawSvgRasterController.clear();
  clearRawSvgThumbnailMemoryForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("raw SVG fallback result dialog and confirmation", () => {
  it("disables the raw action in the browser fallback with a visible explanation while accepted SVGs still import", async () => {
    vi.mocked(defaultRawSvgRasterClient.available).mockReturnValue(false);
    platformMock.picked = [svgFile("Good.svg", GOOD_SVG), svgFile("Complex.svg", BAD_SVG)];
    const { host } = await openPicker();
    const dialog = await waitForModals(1);
    await nextFrame();
    expect(dialog.textContent).toContain("1 added, 1 rejected");
    expect(dialog.querySelectorAll(".toolchest-svg-result")).toHaveLength(2);
    const rawButton = dialog.querySelector<HTMLButtonElement>(".toolchest-raw-fallback-btn")!;
    expect(rawButton).not.toBeNull();
    expect(rawButton.disabled).toBe(true);
    expect(rawButton.textContent).toBe("Use raw raster fallback…");
    const noteId = rawButton.getAttribute("aria-describedby");
    expect(noteId).toBeTruthy();
    const note = dialog.querySelector<HTMLElement>(`#${noteId}`);
    expect(note?.textContent).toContain("desktop app's native renderer");
    expect(note?.textContent).toContain("Supported SVG files still import as vectors");
    expect(defaultRawSvgInspectClient.inspect).not.toHaveBeenCalled();
    expect(getProjectToolSets()[0].tools).toHaveLength(1);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(Object.values(store.project!.assets)[0]).toMatchObject({
      kind: "svg",
      data: "",
    });
    expect(document.body.innerHTML).not.toContain("SECRET_SOURCE_MARKER");
    rawButton.click();
    await nextFrame();
    expect(document.querySelectorAll(".dialog-layer")).toHaveLength(1);
    modalButton(dialog, "Close").click();
    await nextFrame();
    await nextFrame();
    expect(host.querySelectorAll(".toolchest-tile")).toHaveLength(1);
  });

  it("opens a confirmation naming exactly the file and warnings; Cancel stores nothing", async () => {
    platformMock.picked = [svgFile("Complex.svg", BAD_SVG)];
    const { host } = await openPicker();
    store.clearHistory();
    const dialog = await waitForModals(1);
    await nextFrame();
    expect(dialog.textContent).toContain("SVG text elements are not supported yet.");
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    expect(store.canUndo).toBe(false);
    const rawButton = dialog.querySelector<HTMLButtonElement>(".toolchest-raw-fallback-btn")!;
    expect(rawButton.disabled).toBe(false);
    expect(rawButton.getAttribute("aria-label")).toBe("Use raw raster fallback for Complex.svg…");

    rawButton.click();
    const confirm = await waitForModals(2);
    expect(confirm.querySelector("h2")?.textContent).toBe("Use raw SVG fallback?");
    const files = confirm.querySelectorAll(".toolchest-raw-file-item");
    expect(files).toHaveLength(1);
    expect(files[0].textContent).toContain("Complex.svg");
    expect(files[0].querySelector(".toolchest-raw-file-name")?.textContent).toBe("Complex.svg");
    expect(modalButton(confirm, "Use raw raster fallback").disabled).toBe(true);
    acceptRawConsent(confirm);
    expect(modalButton(confirm, "Use raw raster fallback").disabled).toBe(false);
    const text = confirm.textContent ?? "";
    expect(text).toContain("up to 2 MiB");
    expect(text).toContain("content-addressed");
    expect(text).toContain("bundled Liberation Sans font only");
    expect(text).toContain("feTurbulence");
    expect(text).toContain("embedded-image cloning");
    expect(text).toContain("item or layer colour");
    expect(text).toContain("authored paints, including black, are kept");
    expect(text).toContain("4096 px");
    expect(text).toContain("16 megapixels");
    expect(text).toContain("300 DPI");
    expect(text).toContain("browser fallback cannot display or export it");
    expect(text).toContain("Cancel stores nothing.");
    expect(document.activeElement?.closest(".dlg, .modal")).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await waitForModalCount(1);
    expect(document.querySelectorAll(".dialog-layer")).toHaveLength(1);
    expect(defaultRawSvgInspectClient.inspect).not.toHaveBeenCalled();
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    expect(store.canUndo).toBe(false);
    expect(host.querySelectorAll(".toolchest-tile")).toHaveLength(0);
  });

  it("creates the raw project tool only after confirmation with one undo step and a native raster preview", async () => {
    const parserSpy = vi.fn(() => {
      throw new Error("DOMParser must not receive raw SVG");
    });
    const imageSpy = vi.fn(() => {
      throw new Error("Image must not receive raw SVG");
    });
    vi.stubGlobal("DOMParser", parserSpy);
    vi.stubGlobal("Image", imageSpy);
    const objectUrlSpy = vi.spyOn(URL, "createObjectURL");
    platformMock.picked = [svgFile("Complex.svg", BAD_SVG)];
    const { host } = await openPicker();
    store.clearHistory();
    const dialog = await waitForModals(1);
    await nextFrame();
    dialog.querySelector<HTMLButtonElement>(".toolchest-raw-fallback-btn")!.click();
    const confirm = await waitForModals(2);
    acceptRawConsent(confirm);
    modalButton(confirm, "Use raw raster fallback").click();
    await waitForModalCount(1);
    await waitFor(async () => {
      const row = dialog.querySelector<HTMLElement>(".toolchest-svg-result.is-raw-added");
      return row && row.querySelector<HTMLImageElement>(".toolchest-raw-preview-img") ? row : null;
    });
    const summary = dialog.querySelector<HTMLElement>(".toolchest-svg-results-summary");
    expect(summary?.textContent).toBe("1 added, 0 rejected");
    expect(summary?.getAttribute("role")).toBe("status");
    expect(summary?.getAttribute("aria-live")).toBe("polite");
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.closest(".dlg")).not.toBeNull();
    expect(dialog.querySelector(".toolchest-svg-result-text")?.textContent).toContain(
      "raw SVG fallback tool",
    );
    expect(vi.mocked(defaultRawSvgInspectClient.inspect).mock.calls).toHaveLength(1);
    const [dataArg, hashArg] = vi.mocked(defaultRawSvgInspectClient.inspect).mock.calls[0];
    expect(dataArg).toBe(`${RAW_SVG_DATA_URL_PREFIX}${btoa(String.fromCharCode(...BAD_BYTES))}`);
    expect(hashArg).toBe(BAD_HASH);
    const preview = dialog.querySelector<HTMLImageElement>(".toolchest-raw-preview-img")!;
    expect(preview.closest(".toolchest-raw-preview.d-result-preview")).not.toBeNull();
    expect(preview.src).toBe(`data:image/png;base64,${REAL_PNG_1X1_BASE64}`);
    expect(preview.src).not.toContain("image/svg+xml");
    expect(document.body.innerHTML).not.toContain("SECRET_SOURCE_MARKER");
    expect(document.body.innerHTML).not.toContain("data:image/svg+xml");
    expect(document.querySelectorAll("object, iframe")).toHaveLength(0);
    for (const element of document.querySelectorAll("*")) {
      for (const attribute of ["src", "href", "style", "title", "aria-label"]) {
        expect(element.getAttribute(attribute) ?? "").not.toContain("data:image/svg+xml");
      }
    }
    expect(parserSpy).not.toHaveBeenCalled();
    expect(imageSpy).not.toHaveBeenCalled();
    expect(objectUrlSpy).not.toHaveBeenCalled();
    expect(defaultRawSvgRasterClient.render).toHaveBeenCalledTimes(1);
    const renderCall = vi.mocked(defaultRawSvgRasterClient.render).mock.calls.at(-1)?.[0];
    expect(renderCall).toMatchObject({
      defaultColor: "#7aa2f7",
      targetWidth: 256,
      targetHeight: 256,
    });

    const assets = Object.values(store.project!.assets);
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({
      kind: "rawSvg",
      mime: "image/svg+xml",
      sha256: BAD_HASH,
      width: 24,
      height: 12,
      byteSize: BAD_BYTES.byteLength,
      data: `${RAW_SVG_DATA_URL_PREFIX}${btoa(String.fromCharCode(...BAD_BYTES))}`,
    });
    expect(assets[0].svg).toBeUndefined();
    const tool = getProjectToolSets()[0].tools[0];
    expect(tool.payload).toMatchObject({
      assetHash: BAD_HASH,
      assetKind: "rawSvg",
      widthPt: 18,
      heightPt: 9,
    });
    expect(store.canUndo).toBe(true);

    modalButton(dialog, "Close").click();
    await nextFrame();
    await nextFrame();
    await waitFor(() => host.querySelector(".toolchest-tile"));
    expect(host.querySelector(".toolchest-badge-raw")?.textContent).toBe("Raw");
    store.undo();
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
  });

  it("shows the localized native rejection in the dialog, creates nothing and retries successfully", async () => {
    vi.mocked(defaultRawSvgInspectClient.inspect).mockRejectedValueOnce({
      code: "svgComplexityLimit",
      detail: "feTurbulence",
    });
    platformMock.picked = [svgFile("Complex.svg", BAD_SVG)];
    await openPicker();
    store.clearHistory();
    const dialog = await waitForModals(1);
    await nextFrame();
    dialog.querySelector<HTMLButtonElement>(".toolchest-raw-fallback-btn")!.click();
    const confirm = await waitForModals(2);
    acceptRawConsent(confirm);
    modalButton(confirm, "Use raw raster fallback").click();
    const error = await waitFor(() => confirm.querySelector<HTMLElement>(".d-error"));
    expect(error.getAttribute("role")).toBe("alert");
    expect(error.textContent).toContain("too complex to render within the limits");
    expect(error.textContent).toContain("feTurbulence");
    expect(document.querySelectorAll(".dialog-layer")).toHaveLength(2);
    expect(document.querySelectorAll(".dialog-layer .dlg")).toHaveLength(2);
    expect(document.querySelectorAll(".dialog-layer .modal")).toHaveLength(0);
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    expect(store.canUndo).toBe(false);
    expect(defaultRawSvgRasterClient.render).not.toHaveBeenCalled();
    vi.mocked(defaultRawSvgInspectClient.inspect).mockResolvedValueOnce({
      width: 24,
      height: 12,
      renderer: RAW_SVG_RENDERER_VERSION,
    });
    acceptRawConsent(confirm);
    modalButton(confirm, "Use raw raster fallback").click();
    await waitForModalCount(1);
    await waitFor(() => dialog.querySelector(".toolchest-svg-result.is-raw-added"));
    expect(getProjectToolSets()[0].tools).toHaveLength(1);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(vi.mocked(defaultRawSvgInspectClient.inspect)).toHaveBeenCalledTimes(2);
    expect(defaultRawSvgRasterClient.render).toHaveBeenCalledTimes(1);
  });

  it.each([
    { mode: "cancel", home: "project" },
    { mode: "escape", home: "project" },
    { mode: "close", home: "project" },
    { mode: "cancel", home: "local" },
  ] as const)(
    "aborts without writing when $mode dismisses a pending inspection ($home home)",
    async ({ mode, home }) => {
      const pending = deferred<{ width: number; height: number; renderer: string }>();
      vi.mocked(defaultRawSvgInspectClient.inspect).mockImplementationOnce(() => pending.promise);
      platformMock.picked = [svgFile("Complex.svg", BAD_SVG)];
      await openPicker(home);
      store.clearHistory();
      const dialog = await waitForModals(1);
      await nextFrame();
      dialog.querySelector<HTMLButtonElement>(".toolchest-raw-fallback-btn")!.click();
      const confirm = await waitForModals(2);
      await nextFrame();
      acceptRawConsent(confirm);
      modalButton(confirm, "Use raw raster fallback").click();
      await waitForInspectCall();
      expect(defaultRawSvgInspectClient.inspect).toHaveBeenCalledTimes(1);
      if (mode === "cancel") modalButton(confirm, "Cancel").click();
      else if (mode === "escape") {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      } else {
        confirm.querySelector<HTMLButtonElement>(".dlg-close")!.click();
      }
      await waitForModalCount(1);
      pending.resolve({ width: 24, height: 12, renderer: RAW_SVG_RENDERER_VERSION });
      await flushPromises();
      expect(defaultRawSvgInspectClient.inspect).toHaveBeenCalledTimes(1);
      expect(defaultRawSvgRasterClient.render).not.toHaveBeenCalled();
      expect(getProjectToolSets().flatMap((set) => set.tools)).toEqual([]);
      expect(Object.values(store.project!.assets)).toEqual([]);
      expect(store.canUndo).toBe(false);
      expect(document.querySelector(".toolchest-raw-fallback-btn")).not.toBeNull();
      if (home === "local") {
        await expect(flushLocalLibrary()).resolves.toEqual({ ok: true });
        expect(getLocalToolSets().flatMap((set) => set.tools)).toEqual([]);
        expect(getLocalLibraryResources()).toEqual([]);
      }
      expect(document.querySelector(".toolchest-svg-result.is-raw-added")).toBeNull();
    },
  );

  it("shows a localized preview render timeout without writing, then retries once", async () => {
    vi.mocked(defaultRawSvgRasterClient.render).mockRejectedValueOnce({
      code: "svgRenderTimeout",
      detail: "",
    });
    platformMock.picked = [svgFile("Complex.svg", BAD_SVG)];
    await openPicker();
    store.clearHistory();
    const dialog = await waitForModals(1);
    await nextFrame();
    dialog.querySelector<HTMLButtonElement>(".toolchest-raw-fallback-btn")!.click();
    const confirm = await waitForModals(2);
    acceptRawConsent(confirm);
    modalButton(confirm, "Use raw raster fallback").click();
    const error = await waitFor(() => confirm.querySelector<HTMLElement>(".d-error"));
    expect(error.getAttribute("role")).toBe("alert");
    expect(error.textContent).toContain("Rendering the SVG took too long.");
    expect(document.querySelectorAll(".dialog-layer")).toHaveLength(2);
    expect(document.querySelectorAll(".dialog-layer .dlg")).toHaveLength(2);
    expect(document.querySelectorAll(".dialog-layer .modal")).toHaveLength(0);
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    expect(store.canUndo).toBe(false);
    expect(dialog.querySelector(".toolchest-raw-fallback-btn")).not.toBeNull();
    expect(vi.mocked(defaultRawSvgInspectClient.inspect)).toHaveBeenCalledTimes(1);
    expect(defaultRawSvgRasterClient.render).toHaveBeenCalledTimes(1);

    vi.mocked(defaultRawSvgRasterClient.render).mockResolvedValueOnce(REAL_PNG);
    acceptRawConsent(confirm);
    modalButton(confirm, "Use raw raster fallback").click();
    await waitForModalCount(1);
    const row = await waitFor(() =>
      dialog.querySelector<HTMLElement>(".toolchest-svg-result.is-raw-added"),
    );
    expect(row.querySelector<HTMLImageElement>(".toolchest-raw-preview-img")?.src).toBe(
      `data:image/png;base64,${REAL_PNG_1X1_BASE64}`,
    );
    expect(vi.mocked(defaultRawSvgInspectClient.inspect)).toHaveBeenCalledTimes(2);
    expect(defaultRawSvgRasterClient.render).toHaveBeenCalledTimes(2);
    expect(getProjectToolSets()[0].tools).toHaveLength(1);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(store.canUndo).toBe(true);
  });

  it("offers a separate raw action per rejected dropped file with no batch conversion default", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "Drop raw" })!;
    store.clearHistory();
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const rail = host.querySelector<HTMLButtonElement>(
      `.toolchest-setrail-btn[data-toolchest-set="${set.id}"]`,
    )!;
    const files = [
      svgFile("First.svg", BAD_SVG),
      svgFile("Second.svg", BAD_SVG.replace("SECRET_SOURCE_MARKER", "SECOND_MARKER")),
    ];
    const drop = new Event("drop", { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(drop, "dataTransfer", {
      value: { types: ["Files"], files, dropEffect: "" },
    });
    rail.dispatchEvent(drop);
    await waitForModals(1);
    await nextFrame();
    const dialog = await waitForModals(1);
    const buttons = [...dialog.querySelectorAll<HTMLButtonElement>(".toolchest-raw-fallback-btn")];
    expect(buttons).toHaveLength(2);
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Use raw raster fallback for First.svg…",
      "Use raw raster fallback for Second.svg…",
    ]);
    expect(defaultRawSvgInspectClient.inspect).not.toHaveBeenCalled();
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);

    buttons[0].click();
    const confirm = await waitForModals(2);
    expect(
      [...confirm.querySelectorAll(".toolchest-raw-file-name")].map((node) => node.textContent),
    ).toEqual(["First.svg"]);
    acceptRawConsent(confirm);
    modalButton(confirm, "Use raw raster fallback").click();
    await waitForModalCount(1);
    await waitFor(() => dialog.querySelector(".toolchest-svg-result.is-raw-added"));
    expect(defaultRawSvgInspectClient.inspect).toHaveBeenCalledTimes(1);
    expect(getProjectToolSets()[0].tools).toHaveLength(1);
    expect(Object.values(store.project!.assets)).toHaveLength(1);
    expect(dialog.querySelectorAll(".toolchest-raw-fallback-btn")).toHaveLength(1);
    expect(document.body.innerHTML).not.toContain("SECOND_MARKER");
  });

  it("uses Swedish labels and disabled explanation for the fallback action and confirmation", async () => {
    await setLanguagePreference("sv");
    vi.mocked(defaultRawSvgRasterClient.available).mockReturnValue(false);
    platformMock.picked = [svgFile("Complex.svg", BAD_SVG)];
    await openPicker();
    const dialog = await waitForModals(1);
    await nextFrame();
    expect(dialog.textContent).toContain("SVG-textelement stöds inte än.");
    const rawButton = dialog.querySelector<HTMLButtonElement>(".toolchest-raw-fallback-btn")!;
    expect(rawButton.textContent).toBe("Använd rå rasterfallback…");
    expect(rawButton.disabled).toBe(true);
    const note = dialog.querySelector<HTMLElement>(".toolchest-raw-disabled-note")!;
    expect(note.textContent).toContain("kräver skrivbordsappens inbyggda renderare");
    modalButton(dialog, "Stäng").click();
    await nextFrame();
    await nextFrame();

    vi.mocked(defaultRawSvgRasterClient.available).mockReturnValue(true);
    platformMock.picked = [svgFile("Complex.svg", BAD_SVG)];
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    host.querySelector<HTMLButtonElement>(".toolchest-set-svg-btn")!.click();
    const second = await waitForModals(1);
    await nextFrame();
    second.querySelector<HTMLButtonElement>(".toolchest-raw-fallback-btn")!.click();
    const confirm = await waitForModals(2);
    expect(confirm.querySelector("h2")?.textContent).toBe("Använd rå SVG-fallback?");
    vi.mocked(defaultRawSvgRasterClient.render).mockRejectedValueOnce({
      code: "svgRenderTimeout",
      detail: "",
    });
    acceptRawConsent(confirm);
    modalButton(confirm, "Använd rå rasterfallback").click();
    const error = await waitFor(() => confirm.querySelector<HTMLElement>(".d-error"));
    expect(error.textContent).toContain("Det tog för lång tid att rendera SVG-filen.");
    expect(getProjectToolSets()[0].tools).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
    modalButton(confirm, "Avbryt").click();
    await waitForModalCount(1);
    expect(getProjectToolSets()[0].tools).toEqual([]);
  });
});

describe("raw fallback tiles, previews and save flow", () => {
  it("shows a raw badge, tooltip, native raster thumbnail and raw missing-resource label", async () => {
    store.setProject(makeProject(), null);
    const set = createSetForHome("project", { name: "Raw tools" })!;
    const results = await addRawSvgFilesToSet("project", set.id, [
      { name: "Raw.svg", bytes: BAD_BYTES },
    ]);
    expect(results[0].status).toBe("added");
    const tool = getProjectToolSets()[0].tools[0];
    const missing: ToolChestTool = {
      ...structuredClone(tool),
      id: "tool_missing_raw",
      name: "Missing raw",
      payload: { ...tool.payload, assetHash: "f".repeat(64) },
    };
    insertToolForHome("project", set.id, missing);
    stubCanvasThumbnail();
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const tile = await waitFor(() =>
      host.querySelector<HTMLElement>(`.toolchest-tile[data-tool-id="${tool.id}"]`),
    );
    const badge = tile.querySelector<HTMLElement>(".toolchest-badge-raw")!;
    expect(badge.textContent).toBe("Raw");
    expect(badge.title).toContain("Raw SVG fallback");
    expect(tile.title).toContain("Raw SVG fallback: stored as the original source");
    const thumb = await waitFor(() =>
      tile.querySelector<HTMLImageElement>(".toolchest-tile-thumb"),
    );
    expect(thumb.src.startsWith("data:image/png;base64,")).toBe(true);
    expect(thumb.src).not.toContain("image/svg+xml");
    expect(document.body.innerHTML).not.toContain("SECRET_SOURCE_MARKER");

    const missingTile = host.querySelector<HTMLElement>(
      '.toolchest-tile[data-tool-id="tool_missing_raw"]',
    )!;
    expect(missingTile.title).toContain("Raw SVG resource missing");
    expect(missingTile.querySelector(".toolchest-badge-missing")?.textContent).toBe(
      "Raw SVG resource missing",
    );
    expect(
      missingTile.querySelector<HTMLElement>(".toolchest-tile-preview")?.dataset.rawSvgMissing,
    ).toBe("true");
  });

  it("saves a placed rawSvg item through the existing dialog and updates the raw tool", async () => {
    const resource = await contentResourceFromRawSvg({
      bytes: BAD_BYTES,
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
      data: resource.data ?? "",
    };
    const layer = layersForKind(project, "draw")[0];
    const item = buildPlacedSvgItem({
      assetId: "img_raw",
      anchor: { x: 80, y: 60 },
      pageId: pageIdFor(1),
      now: NOW,
      newId: "item_raw",
      settings: { rotation: 20, opacity: 0.7, widthPt: 80, heightPt: 40 },
      label: "Raw.svg",
    });
    layer.items.push(item);
    store.setProject(project, null);
    store.setSelection({ layerId: layer.id, itemId: item.id });

    const pending = openSaveToolDialog();
    const dialog = await waitForModals(1);
    expect(dialog.querySelector("h2")?.textContent).toBe("Save as raw SVG tool");
    expect(dialog.textContent).toContain(
      "Raw SVG fallback tools always store the original source and render as raster on a drawing layer.",
    );
    expect(dialog.querySelectorAll(".toolchest-mode-row button")).toHaveLength(0);
    const textInputs = [...dialog.querySelectorAll<HTMLInputElement>('input[type="text"]')];
    textInputs.find((input) => input.maxLength === 120)!.value = "Raw tool";
    textInputs.find((input) => input.placeholder === "New set name")!.value = "Saved raw";
    modalButton(dialog, "Save as raw SVG tool").click();
    await expect(pending).resolves.toBe(true);
    const projectTool = getProjectToolSets()[0].tools[0];
    expect(projectTool).toMatchObject({ name: "Raw tool", type: "svg", mode: "copy" });
    expect(projectTool.payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "rawSvg",
      widthPt: 80,
      heightPt: 40,
      opacity: 0.7,
      rotation: 20,
    });

    item.points = [
      { x: 10, y: 20 },
      { x: 70, y: 50 },
    ];
    item.opacity = 0.9;
    const update = openUpdateToolDialog("project", getProjectToolSets()[0].id, projectTool);
    const updateDialog = await waitForModals(1);
    modalButton(updateDialog, "Update tool from selection").click();
    await expect(update).resolves.toBe(true);
    expect(getProjectToolSets()[0].tools[0].payload).toMatchObject({
      assetHash: resource.sha256,
      assetKind: "rawSvg",
      widthPt: 60,
      heightPt: 30,
      opacity: 0.9,
    });
    expect(project.assets.img_raw.data).toBe(resource.data);
  });

  it("refuses to save an image selection with a missing asset using the localized message", async () => {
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
    createSetForHome("project", { name: "Media" });
    store.setSelection({ layerId: layer.id, itemId: "item_missing_image" });
    expect(selectedRawSvgCanBecomeTool()).toBe(false);
    await expect(openSaveToolDialog()).resolves.toBe(false);
    expect(document.querySelector(".dialog-layer")).toBeNull();
    expect(document.querySelector(".toast-stack")?.textContent).toContain("Image resource missing");
    expect(getProjectToolSets().flatMap((set) => set.tools)).toEqual([]);
    expect(Object.values(store.project!.assets)).toEqual([]);
  });
});
