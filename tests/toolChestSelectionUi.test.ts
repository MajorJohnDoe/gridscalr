// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguagePreference } from "../src/i18n";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, SelectionRef, ToolChestTool } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { selectionSection } from "../src/ui/selectionInspector";
import type { PanelActions } from "../src/ui/panels";
import { showSelectionMenuAt } from "../src/ui/selectionMenu";
import {
  analyzeSelectionComposition,
  buildSelectionTool,
  createSetForHome,
  flushLocalLibrary,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  openSaveToolDialog,
  openSelectionToolSaveDialog,
  contentResourceFromBytes,
  renderToolChestPanel,
  resetLocalLibraryForTests,
  saveDisplayName,
  selectionProblemMessage,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { base64ToBytes } from "../src/io/base64";
import { expectNoLegacyDom } from "./helpers/dialogL3";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function makeProject(pageCount = 1): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", pageCount)));
}

function addDraw(project: Project, id: string, patch: Partial<MarkupItem> = {}): SelectionRef {
  const layer = layersForKind(project, "draw")[0];
  const item: MarkupItem = {
    id,
    pageId: pageIdFor(1),
    kind: "rect",
    points: [
      { x: 10, y: 10 },
      { x: 40, y: 30 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    createdAt: NOW,
    updatedAt: NOW,
    ...patch,
  };
  addItem(project, layer.id, item);
  return { layerId: layer.id, itemId: id };
}

function addMeasure(project: Project, id: string): SelectionRef {
  const layer = layersForKind(project, "measure")[0];
  const item: MarkupItem = {
    id,
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 10, y: 10 },
      { x: 100, y: 10 },
    ],
    color: "#f70808",
    strokeWidth: 2,
    categoryId: project.categories[0].id,
    createdAt: NOW,
    updatedAt: NOW,
  };
  addItem(project, layer.id, item);
  return { layerId: layer.id, itemId: id };
}

function actionsStub(): PanelActions & { refresh: ReturnType<typeof vi.fn> } {
  return {
    refresh: vi.fn(),
    copySelection: vi.fn(),
    cutSelection: vi.fn(),
    duplicateSelection: vi.fn(),
    pasteSelection: vi.fn(),
    deleteSelection: vi.fn(),
    editSelectedText: vi.fn(),
    editRail: vi.fn(),
    connectToChannel: vi.fn(),
    continuePolyline: vi.fn(),
    moveSelectionToLayer: vi.fn(),
    setSelectionVisible: vi.fn(),
    setSelectionLocked: vi.fn(),
    setSelectionCategory: vi.fn(),
    setSelectionRoom: vi.fn(),
    setSelectionTakeoffExcluded: vi.fn(),
    showTakeoffExcludedMarkups: vi.fn(),
    goToPage: vi.fn(),
    navigateToItem: vi.fn(),
    openSpaces: vi.fn(),
    exportScheduleCsv: vi.fn(),
    importScheduleCsv: vi.fn(),
    setSelectionImageMode: vi.fn(),
    setSelectionOpacity: vi.fn(),
    getPageSize: vi.fn(),
  } as unknown as PanelActions & { refresh: ReturnType<typeof vi.fn> };
}

async function waitFor<T>(read: () => T | null | undefined): Promise<T> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for UI");
}

function modal(): HTMLElement | null {
  const dialog = document.querySelector<HTMLElement>(".dialog-layer .dlg");
  if (dialog) expectNoLegacyDom(dialog);
  return dialog;
}

function buttonByText(root: ParentNode, text: string): HTMLButtonElement {
  const button = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent?.trim() === text,
  );
  if (!button) throw new Error(`missing button ${text}`);
  return button;
}

function setInput(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function popoverText(): string {
  return document.querySelector(".popover")?.textContent ?? "";
}

function toolForSnapshot(project: Project, refs: SelectionRef[], name = "Combo"): ToolChestTool {
  const analysis = analyzeSelectionComposition(project, refs);
  if (!analysis.ok) throw new Error(analysis.problem);
  return buildSelectionTool(analysis.composition.snapshot, {
    id: "tool_combo",
    name,
    now: NOW,
  })!;
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  closeAllDialogs();
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "set", source: "project", setId: "" };
  getToolChestState().recent = [];
  await setLanguagePreference("en");
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  saveDisplayName("Anna");
});

afterEach(async () => {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  await flushLocalLibrary().catch(() => undefined);
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.setReadOnly(false);
  store.closeProject();
});

describe("selection tool tile presentation", () => {
  it("shows the selection type badge, kind/count preview, accessible name and invalid/missing badges", () => {
    const project = makeProject();
    const refs = [
      addDraw(project, "item_rect"),
      addDraw(project, "item_text", { kind: "text", text: "Hi", points: [{ x: 20, y: 20 }] }),
    ];
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Compositions" })!;
    const tool = toolForSnapshot(project, refs);
    insertToolForHome("project", set.id, tool);
    insertToolForHome("project", set.id, {
      ...structuredClone(tool),
      id: "tool_invalid",
      name: "Broken",
      payload: {},
    });
    insertToolForHome("project", set.id, {
      ...structuredClone(tool),
      id: "tool_missing_resource",
      name: "Missing media",
      payload: {
        selection: {
          version: 1,
          anchor: { x: 0, y: 0 },
          items: [
            {
              kind: "image",
              points: [
                { x: 0, y: 0 },
                { x: 10, y: 10 },
              ],
              color: "#7aa2f7",
              strokeWidth: 1,
              assetHash: "a".repeat(64),
              assetKind: "png",
            },
            {
              kind: "rect",
              points: [
                { x: 0, y: 0 },
                { x: 5, y: 5 },
              ],
              color: "#e30613",
              strokeWidth: 2,
            },
          ],
        },
      },
    });
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const tiles = [...host.querySelectorAll<HTMLElement>(".toolchest-tile")];
    const combo = tiles.find((tile) => tile.dataset.toolId === "tool_combo")!;
    expect(combo.querySelector(".toolchest-badge-type")?.getAttribute("title")).toBe("Selection");
    expect(combo.querySelector(".toolchest-tile-preview-selection")?.textContent).toContain(
      "Drawing",
    );
    expect(combo.querySelector(".toolchest-tile-preview-selection")?.textContent).toContain(
      "2 items",
    );
    expect(combo.title).toContain("Selection");
    expect(combo.title).toContain("2 items · Drawing");
    expect(combo.querySelector(".toolchest-sr-only")?.textContent).toContain("2 items · Drawing");
    const invalid = tiles.find((tile) => tile.dataset.toolId === "tool_invalid")!;
    expect(
      invalid
        .querySelector(".toolchest-tile-preview-selection")
        ?.getAttribute("data-selection-missing"),
    ).toBe("true");
    expect(invalid.textContent).toContain("Invalid selection snapshot");
    expect(invalid.title).toContain("Invalid selection snapshot");
    const missing = tiles.find((tile) => tile.dataset.toolId === "tool_missing_resource")!;
    expect(missing.textContent).toContain("Composition resource missing");
    expect(missing.title).toContain("Composition resource missing");
  });

  it("shows the measure kind for a measure composition", () => {
    const project = makeProject();
    const refs = [addMeasure(project, "m1"), { ...addMeasure(project, "m2"), itemId: "m2" }];
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Measures" })!;
    insertToolForHome("project", set.id, toolForSnapshot(project, refs, "Measure combo"));
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(host.querySelector(".toolchest-tile-preview-selection")?.textContent).toContain(
      "Measurements",
    );
    expect(host.querySelector<HTMLElement>(".toolchest-tile")?.title).toContain(
      "2 items · Measurements",
    );
  });
});

describe("multi-selection save entry points and dialog", () => {
  it("opens the dialog and saves when a selected image asset is a pre-31 hashless asset", async () => {
    const resource = await contentResourceFromBytes({
      bytes: base64ToBytes(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      ),
      kind: "png",
      name: "Legacy.png",
      width: 1,
      height: 1,
    });
    const project = makeProject();
    project.assets["legacy_png"] = {
      id: "legacy_png",
      name: "Legacy.png",
      mime: "image/png",
      width: 1,
      height: 1,
      byteSize: resource.byteSize,
      data: resource.data ?? "",
    };
    const layer = layersForKind(project, "draw")[0];
    addItem(project, layer.id, {
      id: "item_legacy",
      pageId: pageIdFor(1),
      kind: "image",
      points: [
        { x: 10, y: 10 },
        { x: 30, y: 30 },
      ],
      color: "#7aa2f7",
      strokeWidth: 1,
      image: { assetId: "legacy_png", mode: "annotation" },
      createdAt: NOW,
      updatedAt: NOW,
    });
    const rect = addDraw(project, "item_rect");
    store.setProject(project, null);
    store.setSelectionMany([{ layerId: layer.id, itemId: "item_legacy" }, rect]);
    const pending = openSelectionToolSaveDialog();
    const dialog = await waitFor(modal);
    expect(dialog.textContent).toContain("2 items · Drawing");
    setInput(dialog.querySelector<HTMLInputElement>("[data-selection-name]")!, "Legacy dialog");
    const setSelect = dialog.querySelector<HTMLSelectElement>("[data-selection-tool-set]")!;
    setSelect.value = "__new__";
    setSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(
      dialog.querySelectorAll(
        '.toolchest-home-row .d-choice .d-choice-icon svg[aria-hidden="true"]',
      ),
    ).toHaveLength(2);
    setInput(
      dialog.querySelector<HTMLInputElement>("[data-selection-new-set-name]")!,
      "Legacy dialog sets",
    );
    buttonByText(dialog, "Save selection tool").click();
    await expect(pending).resolves.toBe(true);
    expect(getProjectToolSets()[0].tools[0].name).toBe("Legacy dialog");
    expect(store.project!.assets.legacy_png).toMatchObject({
      sha256: resource.sha256,
      kind: "png",
    });
  });

  it("offers the context-menu action and saves through the dialog with summary, focus and Escape", async () => {
    const project = makeProject();
    const refs = [
      addDraw(project, "item_rect"),
      addDraw(project, "item_text", { kind: "text", text: "Hi", points: [{ x: 20, y: 20 }] }),
    ];
    store.setProject(project, null);
    store.setSelectionMany(refs);
    const actions = actionsStub();
    showSelectionMenuAt(10, 10, actions);
    expect(popoverText()).toContain("Save as selection tool…");
    [...document.querySelectorAll<HTMLButtonElement>(".popover button")]
      .find((button) => button.textContent?.includes("Save as selection tool…"))!
      .click();
    const dialog = await waitFor(modal);
    expect(dialog.textContent).toContain("Save as selection tool");
    expect(dialog.textContent).toContain("2 items · Drawing");
    expect(dialog.textContent).toContain("relative positions");
    expect(dialog.textContent).toContain("1 ×");
    await waitFor(() =>
      document.activeElement && dialog.contains(document.activeElement) ? true : null,
    );
    const nameInput = dialog.querySelector<HTMLInputElement>("[data-selection-name]")!;
    expect(nameInput.value).toBe("Selection");
    setInput(nameInput, "Combo tool");
    const setSelect = dialog.querySelector<HTMLSelectElement>("[data-selection-tool-set]")!;
    setSelect.value = "__new__";
    setSelect.dispatchEvent(new Event("change", { bubbles: true }));
    const newSetInput = dialog.querySelector<HTMLInputElement>("[data-selection-new-set-name]")!;
    expect(newSetInput.closest("label")?.hidden).toBe(false);
    setInput(newSetInput, "Combo sets");
    expect(
      dialog.querySelector<HTMLInputElement>('input[type="radio"][value="project"]')?.checked,
    ).toBe(true);
    buttonByText(dialog, "Save selection tool").click();
    await waitFor(() => getProjectToolSets()[0]?.tools.length);
    expect(getProjectToolSets()[0].name).toBe("Combo sets");
    expect(getProjectToolSets()[0].tools[0]).toMatchObject({
      name: "Combo tool",
      type: "selection",
      mode: "copy",
    });
    expect(actions.refresh).toHaveBeenCalled();
    expect(document.querySelector(".toast-stack")?.textContent).toContain(
      "Saved as a selection tool",
    );

    // Escape cancels without writing.
    store.setSelectionMany(refs);
    const pending = openSelectionToolSaveDialog();
    const second = await waitFor(modal);
    expect(second.textContent).toContain("Save as selection tool");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await expect(pending).resolves.toBe(false);
    await waitFor(() => (modal() ? null : true));
  });

  it("exposes the action in the Properties multi-selection section and allows locked sources", async () => {
    const project = makeProject();
    const refs = [
      addDraw(project, "item_locked", { locked: true }),
      addDraw(project, "item_text", { kind: "text", text: "Hi", points: [{ x: 20, y: 20 }] }),
    ];
    store.setProject(project, null);
    store.setSelectionMany(refs);
    const actions = actionsStub();
    const host = document.createElement("div");
    host.append(selectionSection(project, actions));
    document.body.append(host);
    const save = [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
      button.textContent?.includes("Save as selection tool…"),
    )!;
    expect(save).toBeTruthy();
    expect(save.disabled).toBe(false);
    save.click();
    const dialog = await waitFor(modal);
    expect(dialog.textContent).toContain("Save as selection tool");
    const nameInput = dialog.querySelector<HTMLInputElement>("[data-selection-name]")!;
    setInput(nameInput, "From properties");
    const setSelect = dialog.querySelector<HTMLSelectElement>("[data-selection-tool-set]")!;
    setSelect.value = "__new__";
    setSelect.dispatchEvent(new Event("change", { bubbles: true }));
    setInput(dialog.querySelector<HTMLInputElement>("[data-selection-new-set-name]")!, "Props");
    buttonByText(dialog, "Save selection tool").click();
    await waitFor(() => getProjectToolSets()[0]?.tools.length);
    expect(getProjectToolSets()[0].tools[0].name).toBe("From properties");
    expect(actions.refresh).toHaveBeenCalled();
  });

  it("rejects mixed selections with an explicit explanation and routes fewer than two items to the single-tool dialog", async () => {
    const project = makeProject();
    const draw = addDraw(project, "item_rect");
    const measure = addMeasure(project, "item_length");
    store.setProject(project, null);
    store.setSelectionMany([draw, measure]);
    const actions = actionsStub();
    showSelectionMenuAt(10, 10, actions);
    expect(popoverText()).toContain("Save as selection tool…");
    [...document.querySelectorAll<HTMLButtonElement>(".popover button")]
      .find((button) => button.textContent?.includes("Save as selection tool…"))!
      .click();
    await waitFor(() =>
      document.querySelector(".toast-stack")?.textContent?.includes("mixes measurement and drawing")
        ? true
        : null,
    );
    expect(modal()).toBeNull();
    expect(selectionProblemMessage("mixedKinds")).toContain("Save each layer kind");
    expect(selectionProblemMessage("crossPage")).toContain("more than one page");
    expect(selectionProblemMessage("schedule")).toContain("Placed takeoff tables");

    // A single selected item keeps the existing single-tool path.
    store.setSelection(draw);
    const pending = openSaveToolDialog();
    const singleDialog = await waitFor(modal);
    expect(singleDialog.textContent).toContain("Save as tool");
    expect(singleDialog.textContent).not.toContain("Save as selection tool");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await expect(pending).resolves.toBe(false);
  });

  it("allows local saves in view-only and refuses project writes", async () => {
    const project = makeProject();
    const refs = [
      addDraw(project, "item_rect"),
      addDraw(project, "item_text", { kind: "text", text: "Hi", points: [{ x: 20, y: 20 }] }),
    ];
    store.setProject(project, null);
    store.setSelectionMany(refs);
    store.setReadOnly(true);
    const actions = actionsStub();
    showSelectionMenuAt(10, 10, actions);
    expect(popoverText()).toContain("Save as selection tool…");
    document.querySelector(".popover")?.remove();
    const pending = openSaveToolDialog();
    const dialog = await waitFor(modal);
    expect(dialog.textContent).toContain("View-only: the tool can only be saved to This computer.");
    const projectRadio = dialog.querySelector<HTMLInputElement>(
      'input[type="radio"][value="project"]',
    )!;
    const localRadio = dialog.querySelector<HTMLInputElement>(
      'input[type="radio"][value="local"]',
    )!;
    expect(projectRadio.disabled).toBe(true);
    expect(localRadio.checked).toBe(true);
    setInput(dialog.querySelector<HTMLInputElement>("[data-selection-name]")!, "Local view-only");
    const setSelect = dialog.querySelector<HTMLSelectElement>("[data-selection-tool-set]")!;
    setSelect.value = "__new__";
    setSelect.dispatchEvent(new Event("change", { bubbles: true }));
    setInput(
      dialog.querySelector<HTMLInputElement>("[data-selection-new-set-name]")!,
      "View-only sets",
    );
    buttonByText(dialog, "Save selection tool").click();
    await expect(pending).resolves.toBe(true);
    await flushLocalLibrary();
    expect(getLocalToolSets()[0].tools[0].name).toBe("Local view-only");
    expect(getProjectToolSets()).toHaveLength(0);
  });
});
