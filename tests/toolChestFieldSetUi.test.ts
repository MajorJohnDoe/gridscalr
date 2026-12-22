// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  buildFieldSetTool,
  buildFieldSetToolSnapshot,
  createSetForHome,
  flushLocalLibrary,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  initializeLocalLibrary,
  insertToolForHome,
  openFieldSetToolSaveDialog,
  renderToolChestPanel,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { openFieldsDialog } from "../src/features/fields";
import { fieldsSection } from "../src/features/takeoffSettings";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ToolFieldSetSnapshot } from "../src/model/types";
import { store } from "../src/state/store";
import { setLanguagePreference } from "../src/i18n";
import { closeAllDialogs } from "../src/ui/dialogs";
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

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  const category = project.categories[0];
  project.fieldDefinitions = [
    {
      id: "field_fire",
      key: "fire_class",
      label: "Fire class",
      type: "enum",
      scope: "measurement",
      options: [
        { id: "EI30", label: "EI 30" },
        { id: "EI60", label: "EI 60" },
      ],
      defaultValue: "EI30",
      appliesTo: { categoryIds: [category.id] },
      order: 0,
    },
    {
      id: "field_condition",
      key: "condition",
      label: "Condition",
      type: "number",
      scope: "measurement",
      defaultValue: 3,
      order: 1,
    },
  ];
  project.fieldSets = [
    {
      id: "fset_fire",
      name: "Fire",
      scope: "measurement",
      fieldIds: ["field_fire", "field_condition"],
    },
  ];
  const item: MarkupItem = {
    id: "item_ui",
    pageId: pageIdFor(1),
    kind: "area",
    points: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    categoryId: category.id,
    custom: { field_fire: "EI60" },
    createdAt: NOW,
    updatedAt: NOW,
  };
  addItem(project, layersForKind(project, "measure")[0].id, item);
  return project;
}

function fireTool(project: Project, id = "tool_fire") {
  const snapshot = buildFieldSetToolSnapshot(project, "fset_fire")!;
  return buildFieldSetTool(snapshot, { id, name: "Fire tool", now: NOW })!;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

async function waitFor<T>(read: () => T | null | undefined): Promise<T> {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for UI");
}

async function waitForModal(selector = ".dlg"): Promise<HTMLElement> {
  return waitFor(() => {
    const node = document.querySelector<HTMLElement>(selector);
    if (node) expectNoLegacyDom(node);
    return node;
  });
}

function buttonByText(root: ParentNode, text: string): HTMLButtonElement {
  const button = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent?.trim() === text,
  );
  if (!button) throw new Error(`missing button ${text}`);
  return button;
}

function conflictRow(root: ParentNode, key: string): HTMLElement {
  const row = [...root.querySelectorAll<HTMLElement>(".toolchest-fieldset-conflict")].find(
    (entry) => entry.dataset.conflictKey === key,
  );
  if (!row) throw new Error(`missing conflict row ${key}`);
  return row;
}

function radioFor(root: ParentNode, key: string, choice: "existing" | "create"): HTMLInputElement {
  const radio = [...root.querySelectorAll<HTMLInputElement>("input[data-conflict-key]")].find(
    (entry) => entry.dataset.conflictKey === key && entry.dataset.conflictChoice === choice,
  );
  if (!radio) throw new Error(`missing ${choice} radio for ${key}`);
  return radio;
}

function setSelect(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  store.readOnly = false;
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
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
});

afterEach(async () => {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  await flushLocalLibrary().catch(() => undefined);
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.readOnly = false;
  store.closeProject();
});

describe("field-set tiles and save entry points", () => {
  it("shows the type badge, snapshot name/count preview, accessible name and missing snapshot badge", () => {
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Field tools" })!;
    const tool = fireTool(project);
    expect(insertToolForHome("project", set.id, tool)).toBe(true);
    expect(
      insertToolForHome("project", set.id, {
        ...structuredClone(tool),
        id: "tool_missing",
        name: "Broken tool",
        payload: {},
      }),
    ).toBe(true);
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const tiles = [...host.querySelectorAll<HTMLElement>(".toolchest-tile")];
    expect(tiles).toHaveLength(2);
    const tile = tiles.find((entry) => entry.dataset.toolId === "tool_fire")!;
    expect(tile.draggable).toBe(false);
    expect(tile.getAttribute("title")).toContain("Fire tool Apply");
    expect(tile.getAttribute("title")).toContain("Field set");
    expect(tile.getAttribute("title")).toContain("Fire 2 fields");
    expect(tile.querySelector(".toolchest-badge-type")?.getAttribute("title")).toBe("Field set");
    expect(tile.querySelector(".toolchest-tile-fieldset-name")?.textContent).toBe("Fire");
    expect(tile.querySelector(".toolchest-tile-fieldset-count")?.textContent).toBe("2 fields");
    const missing = tiles.find((entry) => entry.dataset.toolId === "tool_missing")!;
    expect(missing.getAttribute("title")).toContain("Invalid field-set snapshot");
    expect(missing.querySelector(".toolchest-badge-missing")?.textContent).toBe(
      "Invalid field-set snapshot",
    );
    expect(
      missing.querySelector<HTMLElement>(".toolchest-tile-preview")?.dataset.fieldSetMissing,
    ).toBe("true");
  });

  it("opens the save dialog from the Fields field-set row and saves one project undo step", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const before = structuredClone(project.fieldDefinitions);
    const fieldsDialog = openFieldsDialog();
    const row = await waitFor(() => document.querySelector<HTMLElement>(".field-set-row"));
    const saveRowButton = row.querySelector<HTMLButtonElement>(".field-set-save-tool-btn")!;
    expect(saveRowButton.textContent?.trim()).toBe("Save as field-set tool…");
    expect(saveRowButton.getAttribute("aria-label")).toBe("Save as field-set tool… Fire");
    saveRowButton.click();
    const dialog = await waitForModal(".toolchest-fieldset-save-dialog");
    await nextFrame();
    const fieldSelect = dialog.querySelector<HTMLSelectElement>("[data-field-set-select]")!;
    expect(fieldSelect.value).toBe("fset_fire");
    const nameInput = dialog.querySelector<HTMLInputElement>("[data-field-set-name]")!;
    expect(nameInput.value).toBe("Fire");
    const toolSetSelect = dialog.querySelector<HTMLSelectElement>("[data-field-set-tool-set]")!;
    expect(toolSetSelect.value).toBe("__new__");
    const newSetInput = dialog.querySelector<HTMLInputElement>("[data-field-set-new-set-name]")!;
    newSetInput.value = "Field tools";
    newSetInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.activeElement?.closest(".dlg")).not.toBeNull();
    buttonByText(dialog, "Save field-set tool").click();
    const set = await waitFor(() =>
      getProjectToolSets().find((entry) => entry.name === "Field tools"),
    );
    expect(set.tools).toHaveLength(1);
    expect(set.tools[0]).toMatchObject({ name: "Fire", type: "fieldSet", mode: "apply" });
    expect(set.tools[0].payload?.fieldSet?.name).toBe("Fire");
    expect(store.project!.fieldDefinitions).toEqual(before);
    expect(store.canUndo).toBe(true);
    closeAllDialogs();
    await fieldsDialog;
  });

  it("offers the save action on a Takeoff settings Fields tab field-set row", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const host = fieldsSection(() => undefined);
    document.body.append(host);
    const saveButton = host.querySelector<HTMLButtonElement>(".field-set-save-tool-btn")!;
    expect(saveButton.textContent?.trim()).toBe("Save as field-set tool…");
    expect(saveButton.getAttribute("aria-label")).toBe("Save as field-set tool… Fire");
    saveButton.click();
    const dialog = await waitForModal(".toolchest-fieldset-save-dialog");
    await nextFrame();
    expect(dialog.textContent).toContain("Save field-set tool");
    expect(dialog.querySelector<HTMLSelectElement>("[data-field-set-select]")?.value).toBe(
      "fset_fire",
    );
    closeAllDialogs();
  });

  it("offers Add field-set tool in the Tool Chest set header and menu and saves into that set", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Site" })!;
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const addButton = host.querySelector<HTMLButtonElement>(".toolchest-set-fieldset-btn")!;
    expect(addButton.getAttribute("aria-label")).toBe("Add field-set tool…");
    const menuButton = [
      ...host.querySelectorAll<HTMLButtonElement>(".toolchest-set-header button"),
    ].find((entry) => entry.getAttribute("aria-label") === "Tool set menu")!;
    menuButton.click();
    expect(document.body.textContent).toContain("Add field-set tool…");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await nextFrame();

    addButton.click();
    const dialog = await waitForModal(".toolchest-fieldset-save-dialog");
    await nextFrame();
    const toolSetSelect = dialog.querySelector<HTMLSelectElement>("[data-field-set-tool-set]")!;
    expect(toolSetSelect.value).toBe(`project:${set.id}`);
    const nameInput = dialog.querySelector<HTMLInputElement>("[data-field-set-name]")!;
    nameInput.value = "Site fire";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    buttonByText(dialog, "Save field-set tool").click();
    await waitFor(() => getProjectToolSets().find((entry) => entry.id === set.id)?.tools.length);
    await nextFrame();
    const saved = getProjectToolSets().find((entry) => entry.id === set.id)!;
    expect(saved.tools[0]).toMatchObject({
      name: "Site fire",
      type: "fieldSet",
      mode: "apply",
    });
    expect(saved.tools[0].payload?.fieldSet?.defaults).toEqual({
      field_fire: "EI30",
      field_condition: 3,
    });
    expect(host.querySelectorAll(".toolchest-tile")).toHaveLength(1);
  });

  it("saves Both as independent copies and offered local-only in view-only", async () => {
    const project = makeProject();
    store.setProject(project, null);
    store.clearHistory();
    const done = openFieldSetToolSaveDialog({ fieldSetId: "fset_fire" });
    const dialog = await waitForModal(".toolchest-fieldset-save-dialog");
    await nextFrame();
    const toolSetSelect = dialog.querySelector<HTMLSelectElement>("[data-field-set-tool-set]")!;
    setSelect(toolSetSelect, "__new__");
    expect(
      dialog.querySelectorAll(
        '.toolchest-home-row .d-choice .d-choice-icon svg[aria-hidden="true"]',
      ),
    ).toHaveLength(2);
    const newSetInput = dialog.querySelector<HTMLInputElement>("[data-field-set-new-set-name]")!;
    newSetInput.value = "Shared";
    newSetInput.dispatchEvent(new Event("input", { bubbles: true }));
    const bothCheck = dialog.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    bothCheck.checked = true;
    buttonByText(dialog, "Save field-set tool").click();
    await done;
    await flushLocalLibrary();
    const projectSet = getProjectToolSets().find((entry) => entry.name === "Shared")!;
    const localSet = getLocalToolSets().find((entry) => entry.name === "Shared")!;
    expect(projectSet.tools[0].id).not.toBe(localSet.tools[0].id);
    expect(projectSet.tools[0].payload?.fieldSet).toEqual(localSet.tools[0].payload?.fieldSet);
    expect(store.canUndo).toBe(true);

    store.readOnly = true;
    const before = JSON.stringify(store.project!.toolChest);
    const beforeFields = JSON.stringify(store.project!.fieldDefinitions);
    const readOnlyDone = openFieldSetToolSaveDialog({ fieldSetId: "fset_fire" });
    const readOnlyDialog = await waitForModal(".toolchest-fieldset-save-dialog");
    await nextFrame();
    expect(readOnlyDialog.textContent).toContain(
      "View-only: the tool can only be saved to This computer.",
    );
    const readOnlySetSelect = readOnlyDialog.querySelector<HTMLSelectElement>(
      "[data-field-set-tool-set]",
    )!;
    setSelect(readOnlySetSelect, "__new__");
    expect(
      readOnlyDialog.querySelectorAll(
        '.toolchest-home-row .d-choice .d-choice-icon svg[aria-hidden="true"]',
      ),
    ).toHaveLength(2);
    const radios = [
      ...readOnlyDialog.querySelectorAll<HTMLInputElement>(
        'input[name="toolchest-fieldset-save-home"]',
      ),
    ];
    expect(radios.find((entry) => entry.value === "project")?.disabled).toBe(true);
    expect(radios.find((entry) => entry.value === "local")?.checked).toBe(true);
    expect(readOnlyDialog.querySelector<HTMLInputElement>('input[type="checkbox"]')?.disabled).toBe(
      true,
    );
    const nameInput = readOnlyDialog.querySelector<HTMLInputElement>("[data-field-set-name]")!;
    nameInput.value = "Local only";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    const newSetInput2 = readOnlyDialog.querySelector<HTMLInputElement>(
      "[data-field-set-new-set-name]",
    )!;
    newSetInput2.value = "Read only local";
    newSetInput2.dispatchEvent(new Event("input", { bubbles: true }));
    buttonByText(readOnlyDialog, "Save field-set tool").click();
    await readOnlyDone;
    await flushLocalLibrary();
    expect(getLocalToolSets().some((entry) => entry.name === "Read only local")).toBe(true);
    expect(JSON.stringify(store.project!.toolChest)).toBe(before);
    expect(JSON.stringify(store.project!.fieldDefinitions)).toBe(beforeFields);
  });
});

describe("field-set apply conflict preview dialog", () => {
  it("previews without mutation, blocks unanswered conflicts, applies choices and undoes in one step", async () => {
    const source = makeProject();
    const tool = fireTool(source);
    const target = structuredClone(source);
    target.fieldDefinitions[0] = {
      ...target.fieldDefinitions[0],
      label: "Existing fire",
      options: [{ id: "EI30", label: "Only 30" }],
      defaultValue: "EI30",
    };
    target.fieldDefinitions.splice(1, 1);
    target.fieldSets[0] = {
      ...target.fieldSets[0],
      fieldIds: ["field_fire"],
      description: "Old set",
    };
    store.setProject(target, null);
    store.clearHistory();
    const set = createSetForHome("project", { name: "Field tools" })!;
    expect(insertToolForHome("project", set.id, tool)).toBe(true);
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const beforeFields = structuredClone(store.project!.fieldDefinitions);
    const beforeSets = structuredClone(store.project!.fieldSets);
    const beforeItem = structuredClone(
      store.project!.layers.flatMap((layer) => layer.items).find((item) => item.id === "item_ui"),
    );

    host.querySelector<HTMLElement>(".toolchest-tile")!.click();
    const dialog = await waitForModal(".toolchest-fieldset-apply-modal");
    await nextFrame();
    expect(dialog.textContent).toContain("Apply field-set tool");
    expect(dialog.textContent).toContain(
      "Preview only. Nothing in the project changes until you apply.",
    );
    const blockers = dialog.querySelector<HTMLElement>(".toolchest-fieldset-blockers");
    expect(blockers?.getAttribute("role")).toBe("alert");
    expect(blockers?.classList.contains("d-notice")).toBe(true);
    expect(blockers?.textContent).toContain("Answer every conflict before applying.");
    expect(dialog.textContent).toContain("Stored snapshot: Fire — 2 fields");
    expect(dialog.textContent).toContain("1 field to create");
    expect(store.project!.fieldDefinitions).toEqual(beforeFields);
    expect(store.project!.fieldSets).toEqual(beforeSets);
    expect(
      store.project!.layers.flatMap((layer) => layer.items).find((item) => item.id === "item_ui"),
    ).toEqual(beforeItem);

    const key = "fieldDefinition:field_fire";
    const conflictRow1 = conflictRow(dialog, key);
    expect(conflictRow1.textContent).toContain("Field");
    expect(conflictRow1.textContent).toContain("Fire class");
    expect(conflictRow1.textContent).toContain("Existing: Existing fire");
    const confirm = dialog.querySelector<HTMLButtonElement>('button[data-action="apply"]')!;
    expect(confirm.disabled).toBe(true);
    expect(radioFor(dialog, key, "existing").checked).toBe(false);
    expect(radioFor(dialog, key, "create").checked).toBe(false);
    expect(document.activeElement).toBe(radioFor(dialog, key, "existing"));

    const existingRadio = radioFor(dialog, key, "existing");
    existingRadio.click();
    await nextFrame();
    expect(confirm.disabled).toBe(true);
    expect(radioFor(dialog, key, "existing").checked).toBe(true);
    expect(document.activeElement).toBe(radioFor(dialog, key, "existing"));
    const setKey = "fieldSet:fset_fire";
    const setRow = conflictRow(dialog, setKey);
    expect(setRow.textContent).toContain("Field set");
    expect(setRow.textContent).toContain("Existing: Fire");
    expect(radioFor(dialog, setKey, "create").checked).toBe(false);

    radioFor(dialog, setKey, "create").click();
    await nextFrame();
    expect(confirm.disabled).toBe(false);
    expect(dialog.textContent).toContain("Reuse field Existing fire");
    expect(dialog.textContent).toContain("Create field Condition");
    expect(dialog.textContent).toContain("Create field set Fire 2");

    confirm.click();
    await waitFor(() => (store.project!.fieldSets.length === 2 ? true : null));
    await nextFrame();
    expect(store.project!.fieldDefinitions[0]).toMatchObject({
      id: "field_fire",
      label: "Existing fire",
      options: [{ id: "EI30", label: "Only 30" }],
    });
    expect(store.project!.fieldDefinitions.find((field) => field.key === "condition")).toBeTruthy();
    expect(store.project!.fieldSets.find((entry) => entry.id === "fset_fire")).toMatchObject({
      description: "Old set",
      fieldIds: ["field_fire"],
    });
    const createdSet = store.project!.fieldSets.find((entry) => entry.name === "Fire 2")!;
    expect(createdSet.fieldIds).toContain("field_fire");
    expect(createdSet.fieldIds).toContain(
      store.project!.fieldDefinitions.find((field) => field.key === "condition")!.id,
    );
    expect(
      store.project!.layers.flatMap((layer) => layer.items).find((item) => item.id === "item_ui"),
    ).toEqual(beforeItem);
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.project!.fieldDefinitions).toEqual(beforeFields);
    expect(store.project!.fieldSets).toEqual(beforeSets);
    store.redo();
    expect(store.project!.fieldDefinitions).toHaveLength(2);
    expect(store.project!.fieldSets).toHaveLength(2);
  });

  it("blocks an invalid snapshot with an explanation, cancels on Escape and refuses view-only", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Field tools" })!;
    const broken = {
      ...fireTool(project, "tool_broken"),
      payload: { fieldSet: { version: 2 } as unknown as ToolFieldSetSnapshot },
    };
    expect(insertToolForHome("project", set.id, broken)).toBe(true);
    store.clearHistory();
    getToolChestState().selection = { kind: "set", source: "project", setId: set.id };
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    const before = structuredClone(store.project!.fieldDefinitions);
    host.querySelector<HTMLElement>(".toolchest-tile")!.click();
    const dialog = await waitForModal(".toolchest-fieldset-apply-modal");
    await nextFrame();
    expect(dialog.textContent).toContain(
      "The stored field-set snapshot is malformed or has an unsupported version.",
    );
    expect(dialog.querySelector<HTMLButtonElement>('button[data-action="apply"]')?.disabled).toBe(
      true,
    );
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await nextFrame();
    expect(document.querySelector(".toolchest-fieldset-apply-modal")).toBeNull();
    expect(store.project!.fieldDefinitions).toEqual(before);
    expect(store.canUndo).toBe(false);

    store.readOnly = true;
    host.querySelector<HTMLElement>(".toolchest-tile")!.click();
    await nextFrame();
    expect(document.querySelector(".toolchest-fieldset-apply-modal")).toBeNull();
    expect(document.querySelector(".toast-stack")?.textContent).toContain("view-only");
    expect(store.project!.fieldDefinitions).toEqual(before);
  });
});
