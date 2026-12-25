// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  TAKEOFF_SETTINGS_TABS,
  objectKindCounts,
  objectNameMatches,
  openTakeoffSettingsDialog,
} from "../src/features/takeoffSettings";
import { renderSummaryPanel } from "../src/features/schedules";
import type { SummaryPanelHost } from "../src/features/schedules";
import { attachTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { appendMeasurement } from "../src/ui/inspector/measurement";
import type { InspectorContext } from "../src/ui/inspector/context";
import { closeActiveModal } from "../src/ui/dialogs";
import { store } from "../src/state/store";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { countTypeItemCount } from "../src/model/countTypes";
import type { MarkupItem, Project, ScheduleDefinition } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

const root = resolve(__dirname, "..");

function readCss(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

/** The declared body of one CSS rule, so a layout contract can be asserted. */
function declarationBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`\\n${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[1];
}

// The two-column settings layout observes its scroll pane; jsdom has no layout
// engine, so the observer is stubbed for this DOM-only suite.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  project.fieldDefinitions.push({
    id: "field_fire",
    key: "fireClass",
    label: "Fire class",
    type: "text",
    scope: "measurement",
    order: 0,
    appliesTo: { categoryIds: [project.categories.find((entry) => entry.name === "Wall")!.id] },
  });
  project.fieldSets.push({
    id: "fset_fire",
    name: "Fire data",
    scope: "measurement",
    fieldIds: ["field_fire"],
  });
  project.fieldDefinitions.push({
    id: "field_area_only",
    key: "areaOnly",
    label: "Area only",
    type: "text",
    scope: "measurement",
    order: 1,
    appliesTo: { itemKinds: ["area"] },
  });
  project.fieldDefinitions.push({
    id: "field_room_only",
    key: "roomOnly",
    label: "Room only",
    type: "text",
    scope: "space",
    order: 0,
    appliesTo: { spaceKinds: ["room"] },
  });
  return project;
}

function schedule(project: Project, overrides: Partial<ScheduleDefinition> = {}): void {
  project.schedules.push({
    id: "sched_hub",
    name: "Wall table",
    source: "measurements",
    rowMode: "items",
    columns: [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "value", visible: true, format: "unit" },
    ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

function modal(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".takeoff-settings-window");
  if (!node) throw new Error("the Takeoff settings dialog did not open");
  return node;
}

function tabLabel(entry: HTMLElement): string {
  const clone = entry.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".dlg-count").forEach((node) => node.remove());
  return clone.textContent?.trim() ?? "";
}

function tab(label: string): HTMLButtonElement {
  const node = [...modal().querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')].find(
    (entry) => tabLabel(entry) === label,
  );
  if (!node) throw new Error(`missing ${label} tab`);
  return node;
}

function button(label: string, root: ParentNode = modal()): HTMLButtonElement {
  const node = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing button ${label}`);
  return node;
}

function popoverButton(label: string): HTMLButtonElement {
  const node = [...document.querySelectorAll<HTMLButtonElement>(".popover button")].find(
    (entry) => entry.textContent?.trim() === label,
  );
  if (!node) throw new Error(`missing popover button ${label}`);
  return node;
}

function openMore(name: string): void {
  button(`More actions for ${name}`).click();
}

function deleteObject(name: string): void {
  openMore(name);
  popoverButton(`Delete ${name}`).click();
}

function labelled<T extends HTMLElement>(label: string, root: ParentNode = modal()): T {
  const node = [...root.querySelectorAll<HTMLElement>("input, select, textarea")].find(
    (entry) => entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing control ${label}`);
  return node as T;
}

function setValue(control: HTMLInputElement | HTMLSelectElement, value: string): void {
  control.value = value;
  control.dispatchEvent(new Event("change"));
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

afterEach(() => {
  closeActiveModal();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  // The toast module keeps its stack element; keep it attached and empty so a
  // later test's toast is visible instead of appending to a detached node.
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  store.closeProject();
});

describe("takeoff settings hub", () => {
  it("stacks a nested field editor and repaints the hub when it closes", async () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "fields" });
    await nextFrame();
    const before = modal().querySelector(".takeoff-fields");
    expect(before).toBeTruthy();
    expect(modal().classList.contains("dlg")).toBe(true);
    expect(document.querySelectorAll(".modal")).toHaveLength(0);

    button("Manage fields…").click();
    await nextFrame();
    expect(modal().querySelector(".takeoff-fields")).toBeTruthy();
    // The nested field editor is a V5 `.dlg` too, stacked over the hub.
    expect(document.querySelectorAll(".dlg")).toHaveLength(2);
    const editor = document.querySelector<HTMLElement>(".fields-dialog")!;
    expect(editor.classList.contains("dlg")).toBe(true);
    editor.querySelector<HTMLButtonElement>(".dlg-close")!.click();
    await nextFrame();
    expect(document.querySelectorAll(".dlg")).toHaveLength(1);
    expect(document.querySelectorAll(".takeoff-settings-window")).toHaveLength(1);
    expect(modal().querySelector(".takeoff-fields")).not.toBe(before);
  });

  it("opens on Objects and renders every tab", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    expect(TAKEOFF_SETTINGS_TABS).toEqual(["objects", "fields", "tables", "cards"]);
    expect(modal().classList.contains("dlg")).toBe(true);
    expect(modal().classList.contains("a-settings")).toBe(true);
    expect(modal().classList.contains("h-settings")).toBe(true);
    expect(modal().classList.contains("h-workspace")).toBe(false);
    expect(document.querySelector(".modal")).toBeNull();
    const tablist = modal().querySelector(".dlg-tabs");
    expect(tablist?.getAttribute("role")).toBe("tablist");
    expect(tablist?.getAttribute("aria-label")).toBeTruthy();
    expect(modal().querySelector(".d-side-nav")).toBeNull();
    expect(tablist?.textContent).toContain("Objects");
    expect(tab("Objects").getAttribute("aria-selected")).toBe("true");
    expect(tab("Objects").getAttribute("aria-controls")).toBeTruthy();
    expect(modal().querySelectorAll('[role="tabpanel"]')).toHaveLength(4);
    expect(modal().querySelector(".takeoff-objects")).toBeTruthy();
    expect(modal().textContent).toContain(
      "Categories, count types and defaults for takeoff. One row per object.",
    );
    expect(modal().querySelectorAll(".takeoff-object-row").length).toBe(
      project.categories.length + project.countTypes.length,
    );
    const heads = [...modal().querySelectorAll(".takeoff-object-table thead th")].map(
      (node) => node.textContent,
    );
    expect(heads).toEqual(["Object", "Type", "Unit", "Standard", "Used by", "Actions"]);
    expect(
      [...modal().querySelectorAll(".takeoff-object-table thead th")].every(
        (node) => node.getAttribute("scope") === "col",
      ),
    ).toBe(true);
    // Name cells are ordinary cells, so the shared header style never leaks.
    expect(modal().querySelector(".takeoff-object-table tbody th")).toBeNull();
    // One grouped list: measured first, then counted, each under a subhead
    // with a live row count.
    expect(
      [...modal().querySelectorAll(".takeoff-object-group-label")].map((node) => node.textContent),
    ).toEqual(["Measured objects", "Counted objects"]);
    expect(
      [...modal().querySelectorAll(".takeoff-object-group-cell .dlg-count")].map(
        (node) => node.textContent,
      ),
    ).toEqual([String(project.categories.length), String(project.countTypes.length)]);
    expect(modal().querySelector(".takeoff-object-counted .status-chip")).toBeNull();
    expect(modal().querySelectorAll(".takeoff-object-unit")).toHaveLength(
      project.categories.length + project.countTypes.length,
    );
    // Project units are stated once in the defaults strip, never per row.
    expect(modal().textContent?.match(/Units:/g)).toHaveLength(1);
    expect(modal().textContent).toContain("Units: Metres (m) · m² for all measured objects");
    // The compact defaults fields do not inherit the stretched settings-field
    // width, which made the labels overlap their controls.
    expect(modal().querySelector(".takeoff-object-defaults .settings-field")).toBeNull();
    // The delete note states the category and count-type consequences accurately.
    expect(modal().textContent).toContain(
      "Category deletes update the default category and saved markup views; both delete kinds update schedule filters.",
    );
    expect(modal().textContent).not.toContain("counts to Other; quantities are kept");
    // The type segment carries the live counts.
    const segment = [
      ...modal().querySelectorAll<HTMLButtonElement>(".takeoff-object-segment button"),
    ];
    expect(segment.map((node) => node.textContent)).toEqual([
      `All (${project.categories.length + project.countTypes.length})`,
      `Measured (${project.categories.length})`,
      `Counted (${project.countTypes.length})`,
    ]);
    // Applies-to is plain text: the field label itself, with no chip child.
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    expect(modal().querySelector(".takeoff-object-table.d-table")).toBeTruthy();
    expect(modal().querySelector(".takeoff-object-table-wrap.d-table-wrap")).toBeTruthy();
    const wallRow = modal().querySelector<HTMLElement>(`tr[data-object-id="${wall.id}"]`)!;
    const applies = wallRow.querySelector(".takeoff-object-name .takeoff-object-applies")!;
    expect(applies.textContent).toBe("Fire class");
    expect(applies.querySelector(".status-chip")).toBeNull();
    expect(wallRow.querySelector(".takeoff-object-type")?.textContent).toBe("Category");
    // A built-in count type says so in place and explains its disabled delete.
    const doorRow = modal().querySelector<HTMLElement>('tr[data-object-id="door"]')!;
    expect(doorRow.querySelector(".takeoff-object-type")?.textContent).toBe("Count type");
    expect(
      [...doorRow.querySelectorAll(".takeoff-object-name .takeoff-object-meta")].map(
        (node) => node.textContent,
      ),
    ).toEqual(["Built-in", "All fields"]);
    openMore("Door");
    const doorDelete = popoverButton("Delete Door");
    expect(doorDelete.disabled).toBe(true);
    expect(doorDelete.title).toBe("Built-in count types cannot be deleted.");
    document.querySelectorAll(".popover").forEach((node) => node.remove());

    tab("Fields").click();
    expect(modal().querySelector(".takeoff-fields")).toBeTruthy();
    expect(modal().textContent).toContain("Fire class");
    expect(modal().textContent).toContain("Fire data");
    // Every restriction dimension is named, not only categories and count types.
    expect(modal().textContent).toContain("Applies to Wall");
    expect(modal().textContent).toContain("Applies to Area");
    expect(modal().textContent).toContain("Applies to Room");

    tab("Tables").click();
    expect(modal().querySelector(".takeoff-tables")).toBeTruthy();
    expect(modal().textContent).toContain("No takeoff tables yet");

    tab("Key figures").click();
    expect(modal().querySelectorAll(".takeoff-card").length).toBe(4);
    expect(modal().textContent).toContain("Fed by");
    expect(modal().textContent).toContain("Rooms reads the room spaces");
  });

  it("renames and reorders a measured object in one undo step each", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;

    button("Edit Wall").click();
    const editRow = modal().querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`)!;
    expect(editRow.hidden).toBe(false);
    const name = labelled<HTMLInputElement>("Category name: Wall");
    setValue(name, "External wall");
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.name).toBe(
      "External wall",
    );
    store.undo();
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.name).toBe("Wall");

    closeActiveModal();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
    void openTakeoffSettingsDialog();
    const index = store.project!.categories.findIndex((entry) => entry.id === wall.id);
    openMore("Wall");
    popoverButton("Move Wall up").click();
    expect(store.project!.categories.findIndex((entry) => entry.id === wall.id)).toBe(index - 1);
    store.undo();
    expect(store.project!.categories.findIndex((entry) => entry.id === wall.id)).toBe(index);
  });

  it("adds measured and counted objects from one Add object control", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    const name = labelled<HTMLInputElement>("New object name");
    const kind = labelled<HTMLSelectElement>("Object type");
    name.value = "Balcony";
    setValue(kind, "measure");
    button("Add object").click();
    const balcony = store.project!.categories.find((entry) => entry.name === "Balcony")!;
    expect(balcony).toBeTruthy();
    expect(modal().querySelector<HTMLElement>(".takeoff-object-add")!.hidden).toBe(true);
    expect(modal().querySelector<HTMLElement>(`[data-edit-for="${balcony.id}"]`)!.hidden).toBe(
      false,
    );
    expect(document.activeElement).toBe(labelled<HTMLInputElement>("Category name: Balcony"));
    store.undo();
    expect(store.project!.categories.some((entry) => entry.name === "Balcony")).toBe(false);

    button("New object").click();
    expect(modal().querySelector<HTMLElement>(".takeoff-object-add")!.hidden).toBe(false);
    const nextName = labelled<HTMLInputElement>("New object name");
    nextName.value = "Socket";
    setValue(kind, "count");
    button("Add object").click();
    const socket = store.project!.countTypes.find((entry) => entry.label === "Socket")!;
    expect(socket).toBeTruthy();
    expect(socket.glyph).toBe("other");
    expect(modal().querySelector<HTMLElement>(`[data-edit-for="${socket.id}"]`)!.hidden).toBe(
      false,
    );
    expect(document.activeElement).toBe(labelled<HTMLInputElement>("Count type name: Socket"));
    store.undo();
    expect(store.project!.countTypes.some((entry) => entry.label === "Socket")).toBe(false);
  });

  it("filters by search and type segment without losing search focus", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    const search = labelled<HTMLInputElement>("Search objects by name");
    const rows = () =>
      [...modal().querySelectorAll<HTMLElement>(".takeoff-object-row")].map(
        (row) => row.dataset.objectId,
      );
    const wall = project.categories.find((entry) => entry.name === "Wall")!;

    search.focus();
    search.value = "wal";
    search.dispatchEvent(new Event("input"));
    expect(document.activeElement).toBe(search);
    expect(rows()).toEqual([wall.id]);
    expect(modal().querySelectorAll(".takeoff-object-group-cell")).toHaveLength(1);

    search.value = "zzzz";
    search.dispatchEvent(new Event("input"));
    expect(rows()).toEqual([]);
    expect(modal().textContent).toContain("No objects match the current filter.");

    search.value = "";
    search.dispatchEvent(new Event("input"));
    expect(rows()).toHaveLength(project.categories.length + project.countTypes.length);

    const segmentButton = (value: string) =>
      modal().querySelector<HTMLButtonElement>(
        `.takeoff-object-segment button[data-value="${value}"]`,
      )!;
    segmentButton("measured").click();
    expect(rows()).toHaveLength(project.categories.length);
    expect(modal().querySelector(".takeoff-object-counted")).toBeNull();

    segmentButton("counted").click();
    expect(rows()).toHaveLength(project.countTypes.length);
    expect(modal().querySelector(".takeoff-object-measured")).toBeNull();

    segmentButton("all").click();
    expect(rows()).toHaveLength(project.categories.length + project.countTypes.length);
  });

  it("shows short inherited placeholders that read in full", () => {
    const project = makeProject();
    project.settings.quantity.wastePercent = 12.5;
    project.settings.quantity.roundingStep = 0.25;
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    button("Edit Wall").click();
    const waste = labelled<HTMLInputElement>("Waste percentage override for Wall");
    const rounding = labelled<HTMLInputElement>("Rounding step override for Wall");
    expect(waste.placeholder).toBe("Std 12.5 %");
    expect(rounding.placeholder).toBe("Std 0.25");
    expect(waste.placeholder).not.toContain("Standard");
  });

  it("deletes an empty measured object immediately and a used one with its move confirmation", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    const name = labelled<HTMLInputElement>("New object name");
    name.value = "Temp";
    button("Add object").click();
    const temp = store.project!.categories.find((entry) => entry.name === "Temp")!;
    deleteObject("Temp");
    expect(store.project!.categories.some((entry) => entry.id === temp.id)).toBe(false);
    store.undo();
    expect(store.project!.categories.some((entry) => entry.id === temp.id)).toBe(true);

    // The list was rebuilt by the delete, so open it again before the next
    // action uses the restored row.
    closeActiveModal();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
    void openTakeoffSettingsDialog();

    const item: MarkupItem = {
      id: "item_wall",
      pageId: pageIdFor(1),
      kind: "length",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      scale: { pointsPerMeter: 100, sourceUnit: "m" },
      createdAt: NOW,
      updatedAt: NOW,
      categoryId: temp.id,
    };
    addItem(store.project!, layersForKind(store.project!, "measure")[0].id, item);
    const undoBefore = store.canUndo;
    deleteObject("Temp");
    expect(modal().querySelector(".inline-confirm")?.textContent).toContain(
      "contains 1 measurement",
    );
    button("Delete category").click();
    const projectAfter = store.project!;
    expect(projectAfter.categories.some((entry) => entry.id === temp.id)).toBe(false);
    const moved = projectAfter.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.id === item.id);
    expect(moved?.categoryId).not.toBe(temp.id);
    store.undo();
    expect(store.project!.categories.some((entry) => entry.id === temp.id)).toBe(true);
    expect(store.canUndo).toBe(undoBefore);
  });

  it("refuses an inline delete whose object vanished behind the non-modal dialog", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    const name = labelled<HTMLInputElement>("New object name");
    name.value = "Temp";
    button("Add object").click();
    const temp = store.project!.categories.find((entry) => entry.name === "Temp")!;
    const item: MarkupItem = {
      id: "item_temp_wall",
      pageId: pageIdFor(1),
      kind: "length",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      scale: { pointsPerMeter: 100, sourceUnit: "m" },
      createdAt: NOW,
      updatedAt: NOW,
      categoryId: temp.id,
    };
    addItem(store.project!, layersForKind(store.project!, "measure")[0].id, item);
    deleteObject("Temp");
    const confirm = modal().querySelector<HTMLElement>(".inline-confirm")!;
    expect(confirm.hidden).toBe(false);

    // The drawing stays interactive behind the dialog: remove the category
    // elsewhere, then answer the stale confirmation.
    const other = store.project!.categories.find((entry) => entry.id !== temp.id)!;
    store.removeCategory(temp.id, other.id);
    button("Delete category", confirm).click();

    expect(confirm.hidden).toBe(true);
    expect(document.body.textContent).toContain("no longer exists");
    expect(store.project!.categories.some((entry) => entry.id === temp.id)).toBe(false);
    expect(store.project!.categories.some((entry) => entry.id === other.id)).toBe(true);
  });

  it("renames, reglyphs and deletes a counted object in one undo step each", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    const addName = labelled<HTMLInputElement>("New object name");
    const kind = labelled<HTMLSelectElement>("Object type");
    addName.value = "Socket";
    setValue(kind, "count");
    button("Add object").click();
    const socket = store.project!.countTypes.find((entry) => entry.label === "Socket")!;

    const name = labelled<HTMLInputElement>("Count type name: Socket");
    setValue(name, "Power socket");
    expect(store.project!.countTypes.find((entry) => entry.id === socket.id)?.label).toBe(
      "Power socket",
    );
    store.undo();
    expect(store.project!.countTypes.find((entry) => entry.id === socket.id)?.label).toBe("Socket");

    const glyph = labelled<HTMLSelectElement>("Glyph for Power socket");
    setValue(glyph, "fixture");
    expect(store.project!.countTypes.find((entry) => entry.id === socket.id)?.glyph).toBe(
      "fixture",
    );
    store.undo();
    expect(store.project!.countTypes.find((entry) => entry.id === socket.id)?.glyph).toBe("other");

    openMore("Door");
    const builtInDelete = popoverButton("Delete Door");
    expect(builtInDelete.disabled).toBe(true);
    expect(builtInDelete.title).toBe("Built-in count types cannot be deleted.");
    document.querySelectorAll(".popover").forEach((node) => node.remove());
    const builtIn = store.project!.countTypes.find((entry) => entry.id === "door")!;
    expect(countTypeItemCount(store.project!, builtIn.id)).toBe(0);

    deleteObject("Socket");
    expect(store.project!.countTypes.some((entry) => entry.id === socket.id)).toBe(false);
    store.undo();
    expect(store.project!.countTypes.some((entry) => entry.id === socket.id)).toBe(true);
  });

  it("opens one compact edit row per object and toggles it from Edit", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;

    const edit = button("Edit Wall");
    expect(edit.getAttribute("aria-expanded")).toBe("false");
    edit.click();
    const editRow = modal().querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`)!;
    expect(editRow.hidden).toBe(false);
    expect(edit.getAttribute("aria-expanded")).toBe("true");
    expect(edit.getAttribute("aria-controls")).toBe(editRow.id);
    expect(editRow.querySelectorAll("input, select")).toHaveLength(3);
    expect(modal().querySelectorAll(".takeoff-object-edit-row:not([hidden])")).toHaveLength(1);

    // Escape stays with the dialog host so it closes the window as before.
    edit.click();
    expect(editRow.hidden).toBe(true);
    expect(edit.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(edit);
  });

  it("opens counted rows as compact V5 editors with the glyph picker and metadata", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();
    const builtIn = project.countTypes.find((entry) => entry.id === "door")!;
    const row = modal().querySelector<HTMLElement>(`tr[data-object-id="${builtIn.id}"]`)!;

    // V5 row: glyph tile, type pill, unit, standard summary, usage and actions.
    expect(row.querySelector(".takeoff-object-tile svg")).toBeTruthy();
    expect(row.querySelector(".takeoff-object-type")?.textContent).toBe("Count type");
    expect(row.querySelector(".takeoff-object-unit")?.textContent).toBe("pcs");
    expect(row.querySelector(".takeoff-object-standard-main")?.textContent).toBe("Door");
    expect(row.querySelector(".takeoff-object-standard-hint")?.textContent).toBe(
      "Pieces are set on each count.",
    );
    expect(row.querySelector(".takeoff-object-usage")?.textContent).toBe("Unused");
    expect(row.querySelector("input, select")).toBeNull();
    expect(row.lastElementChild?.querySelectorAll("button")).toHaveLength(2);

    const edit = button("Edit Door");
    expect(edit.getAttribute("aria-expanded")).toBe("false");
    edit.click();
    const editRow = modal().querySelector<HTMLElement>(`[data-edit-for="${builtIn.id}"]`)!;
    expect(editRow.hidden).toBe(false);
    expect(editRow.querySelectorAll("input, select")).toHaveLength(2);
    const name = labelled<HTMLInputElement>("Count type name: Door");
    expect(name.readOnly).toBe(true);
    expect(labelled<HTMLSelectElement>("Glyph for Door").value).toBe("door");
    edit.click();
    expect(editRow.hidden).toBe(true);
    expect(document.activeElement).toBe(edit);
  });

  it("cleans schedule filters and moves counts to Other when deleting a used count type", () => {
    const project = makeProject();
    const type = { id: "count_custom", label: "Socket", glyph: "other" as const };
    project.countTypes.push(type);
    project.schedules.push({
      id: "sched_socket",
      name: "Sockets",
      source: "measurements",
      rowMode: "items",
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c2", field: "value", visible: true, format: "unit" },
      ],
      filters: { countTypes: [type.id], categoryIds: [project.categories[0].id] },
      createdAt: NOW,
      updatedAt: NOW,
    });
    const layer = layersForKind(project, "measure")[0];
    const count: MarkupItem = {
      id: "item_socket_count",
      pageId: pageIdFor(1),
      kind: "count",
      points: [{ x: 10, y: 10 }],
      color: "#e30613",
      strokeWidth: 2,
      countType: type.id,
      categoryId: project.categories[0].id,
      createdAt: NOW,
      updatedAt: NOW,
    };
    addItem(project, layer.id, count);
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    deleteObject("Socket");
    expect(modal().querySelector(".inline-confirm")?.textContent).toContain("is used by 1 count");
    button("Delete count type").click();
    expect(store.project!.countTypes.some((entry) => entry.id === type.id)).toBe(false);
    expect(store.project!.layers.flatMap((entry) => entry.items)).toContainEqual(
      expect.objectContaining({ id: count.id, countType: "other" }),
    );
    expect(store.project!.schedules[0].filters.countTypes).toBeUndefined();
    expect(store.project!.schedules[0].filters.categoryIds).toEqual([project.categories[0].id]);
    store.undo();
    expect(store.project!.countTypes.some((entry) => entry.id === type.id)).toBe(true);
    expect(store.project!.schedules[0].filters.countTypes).toEqual([type.id]);
  });
});

describe("takeoff settings Objects layout", () => {
  it("keeps the Actions column last on every row and header", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog();

    const head = modal().querySelector<HTMLTableRowElement>(".takeoff-object-table thead tr")!;
    expect(head.lastElementChild?.textContent).toBe("Actions");
    const rows = [...modal().querySelectorAll<HTMLTableRowElement>(".takeoff-object-row")];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const cell = row.lastElementChild as HTMLElement;
      expect(cell.classList.contains("takeoff-object-actions")).toBe(true);
      // V5 rows keep the Edit action and the overflow menu in the last cell.
      const buttons = [...cell.querySelectorAll("button")];
      expect(buttons).toHaveLength(2);
      expect(buttons[0].getAttribute("data-object-control")).toBe("edit");
      expect(buttons[1].getAttribute("data-object-control")).toBe("more");
      // Both kinds render their inputs only inside the compact edit row.
      expect(row.querySelector("input, select")).toBeNull();
    }
    expect(modal().querySelectorAll(".takeoff-object-edit-row")).toHaveLength(rows.length);
  });

  it("uses the V5 settings window with a non-sticky Objects table (v8/#649)", () => {
    // The hub is a 1000 × 640 V5 settings window; the takeoff width token is
    // 1080 px, and the table wrapper/table use the shared bordered V5 table.
    const primitives = readCss("src/styles/dialogPrimitives.css");
    expect(declarationBlock(primitives, ".dlg.a-settings")).toContain(
      "var(--dialog-width-settings)",
    );
    expect(declarationBlock(primitives, ".dlg.h-settings")).toContain(
      "var(--dialog-height-settings)",
    );
    const cards = readCss("src/styles/dialogCards.css");
    expect(declarationBlock(cards, ".d-table-wrap")).toContain(
      "border: 1px solid var(--dialog-border)",
    );
    expect(declarationBlock(cards, ".d-table-wrap")).toContain("border-radius: var(--radius-card)");
    expect(declarationBlock(cards, ".d-table th")).toContain("background: var(--dialog-head)");
    const hub = readCss("src/styles/takeoffSettings.css");
    // No old sticky card, local table-header override or counted CSS bridges;
    // V5 hover/focus tokens and shared row families instead.
    expect(hub).not.toContain("takeoff-object-sticky");
    expect(hub).not.toContain("position: sticky");
    expect(hub).not.toContain(".takeoff-object-table thead th");
    expect(hub).not.toContain(".takeoff-object-glyph");
    expect(hub).not.toContain(".takeoff-object-symbol");
    expect(hub).not.toContain("category-action");
    expect(declarationBlock(hub, ".takeoff-object-actions")).toContain("text-align: right");
    expect(declarationBlock(hub, ".takeoff-object-actions")).toContain("white-space: nowrap");
    expect(declarationBlock(hub, ".takeoff-object-standard")).toContain("min-width: 120px");
    expect(declarationBlock(hub, ".takeoff-object-standard-hint")).toContain("font-size: 10px");
    expect(declarationBlock(hub, ".takeoff-object-edit-glyph")).toContain("flex: 0 1 150px");
    expect(declarationBlock(hub, ".takeoff-object-group-label")).toContain("display: inline");
    expect(declarationBlock(hub, ".takeoff-object-group-cell .help-tip")).toContain(
      "margin-left: 4px",
    );
    expect(declarationBlock(hub, ".takeoff-object-table-wrap")).toContain("overflow-x: auto");
    expect(
      declarationBlock(hub, ".takeoff-object-table tbody tr.takeoff-object-row:hover"),
    ).toContain("background: var(--dialog-hover)");
    expect(
      declarationBlock(hub, ".takeoff-object-table tbody tr.takeoff-object-row:focus-within"),
    ).toContain("background: var(--dialog-accent-soft)");
    expect(declarationBlock(hub, ".takeoff-object-add .input-row")).toContain("flex-wrap: wrap");
    expect(declarationBlock(hub, ".takeoff-object-add[hidden]")).toContain("display: none");
    const defaults = declarationBlock(hub, ".takeoff-object-defaults");
    expect(defaults).toContain("border: 1px solid var(--dialog-border)");
    expect(defaults).toContain("background: var(--dialog-inset)");
    expect(defaults).not.toContain("position: sticky");
    expect(declarationBlock(hub, ".takeoff-object-edit-row[hidden]")).toContain("display: none");
    // The compact edit row opens under its object row and wraps its fields.
    expect(declarationBlock(hub, ".takeoff-object-edit")).toContain("display: flex");
    expect(declarationBlock(hub, ".takeoff-object-edit")).toContain("flex-wrap: wrap");
    // Editable name inputs wear the same inset surface as every other
    // dialog input at rest, hover and focus; only the border changes.
    // A read-only built-in name stays transparent text with no chrome.
    const nameRest = declarationBlock(hub, ".takeoff-object-name .category-name");
    expect(nameRest).toContain("background: var(--dialog-inset)");
    expect(nameRest).toContain("border-color: var(--dialog-border)");
    expect(nameRest).not.toContain("background: transparent");
    const nameReadOnly = declarationBlock(hub, ".takeoff-object-name .category-name:read-only");
    expect(nameReadOnly).toContain("background: transparent");
    expect(nameReadOnly).toContain("border-color: transparent");
    const nameHover = declarationBlock(
      hub,
      ".takeoff-object-name .category-name:not(:read-only):not(:disabled):hover",
    );
    expect(nameHover).toContain("background: var(--dialog-inset)");
    expect(nameHover).toContain("border-color: var(--dialog-border-strong)");
    const nameFocus = declarationBlock(
      hub,
      ".takeoff-object-name .category-name:not(:read-only):focus",
    );
    expect(nameFocus).toContain("background: var(--dialog-inset)");
    // The dark-palette chrome override must not repaint hover/focus with
    // the lighter --dialog-head band, and must spare read-only names.
    const chrome = readCss("src/styles/themes/chrome.css");
    const chromeName = chrome.slice(chrome.indexOf(".takeoff-object-name\n  .category-name"));
    expect(chromeName).toContain("background: var(--dialog-inset)");
    expect(chromeName).not.toContain("background: var(--dialog-head)");
    expect(chrome.slice(chrome.indexOf(".takeoff-object-name\n  .category-name"))).toContain(
      ".category-name:not(:read-only):focus",
    );
    // Override inputs are wide enough for the inherited placeholder.
    expect(
      declarationBlock(hub, ".takeoff-object-edit-control .category-override-input"),
    ).toContain("width: 104px");
    // Applies-to is plain muted text, never a pill or chip.
    const appliesBlock = declarationBlock(hub, ".takeoff-object-applies");
    expect(appliesBlock).toContain("color: var(--dialog-text-3)");
    expect(appliesBlock).not.toContain("border-radius");
    // Unboxed sections (v8, #565): the shared section is transparent with a
    // sentence-case heading, and the Mängd overview KPI grid is four across.
    const settings = readCss("src/styles/settings.css");
    expect(declarationBlock(settings, ".settings-section")).toContain("background: transparent");
    expect(declarationBlock(settings, ".settings-section")).toContain("border: 0");
    expect(declarationBlock(settings, ".settings-section h3")).toContain("text-transform: none");
    const dialog = readCss("src/styles/takeoffDialog.css");
    expect(declarationBlock(dialog, ".takeoff-dialog-overview .schedules-cards")).toContain(
      "grid-template-columns: repeat(4, minmax(0, 1fr))",
    );
    // Fed-by pill toggles: a real covering checkbox, accent wash when on.
    expect(declarationBlock(hub, ".chip-toggle input")).toContain("position: absolute");
    expect(declarationBlock(hub, ".chip-toggle input")).toContain("opacity: 0");
    expect(declarationBlock(hub, ".chip-toggle:has(input:checked) span")).toContain(
      "background: var(--accent-soft)",
    );
    // The custom key-figure form carries no outer container (v8, #565).
    expect(declarationBlock(hub, ".takeoff-custom-card-form")).toContain("border: 0");
    expect(declarationBlock(hub, ".takeoff-custom-card-form")).toContain("background: transparent");
  });

  it("derives segment counts and search matching from the stored lists", () => {
    const project = makeProject();
    expect(objectKindCounts(project)).toEqual({
      all: project.categories.length + project.countTypes.length,
      measured: project.categories.length,
      counted: project.countTypes.length,
    });
    expect(objectNameMatches("Wall", " wal ")).toBe(true);
    expect(objectNameMatches("Wall", "")).toBe(true);
    expect(objectNameMatches("Wall", "door")).toBe(false);
  });
});

describe("takeoff settings tables", () => {
  it("lists, duplicates and deletes saved tables", () => {
    const project = makeProject();
    schedule(project);
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "tables" });

    expect(modal().querySelector(".takeoff-table-list")?.textContent).toContain("Wall table");
    button("Duplicate").click();
    expect(store.project!.schedules).toHaveLength(2);
    store.undo();
    expect(store.project!.schedules).toHaveLength(1);

    button("Delete").click();
    expect(modal().querySelector(".inline-confirm")?.textContent).toContain("Wall table");
    button("Delete", modal().querySelector(".inline-confirm")!).click();
    expect(store.project!.schedules).toHaveLength(0);
    store.undo();
    expect(store.project!.schedules).toHaveLength(1);
  });
});

describe("takeoff settings cards", () => {
  it("toggles visibility and feeds Walls and Doors from object checkboxes", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "cards" });

    const doorsVisible = labelled<HTMLInputElement>("Show the Doors key figure");
    doorsVisible.checked = false;
    doorsVisible.dispatchEvent(new Event("change"));
    expect(
      store.project!.settings.summary.cards.find((entry) => entry.id === "doors")?.visible,
    ).toBe(false);
    store.undo();
    expect(
      store.project!.settings.summary.cards.find((entry) => entry.id === "doors")?.visible,
    ).toBe(true);

    const wall = store.project!.categories.find((entry) => entry.name === "Wall")!;
    const wallFeed = labelled<HTMLInputElement>("Feed the Walls key figure from Wall");
    expect(wallFeed.checked).toBe(false);
    wallFeed.checked = true;
    wallFeed.dispatchEvent(new Event("change"));
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.summaryRole).toBe(
      "wall",
    );
    store.undo();
    expect(
      store.project!.categories.find((entry) => entry.id === wall.id)?.summaryRole,
    ).toBeUndefined();

    const door = store.project!.countTypes.find((entry) => entry.id === "door")!;
    const doorFeed = labelled<HTMLInputElement>("Feed the Doors key figure from Door");
    doorFeed.checked = true;
    doorFeed.dispatchEvent(new Event("change"));
    expect(store.project!.countTypes.find((entry) => entry.id === door.id)?.summaryRole).toBe(
      "door",
    );
  });

  it("renders fed-by sources as chip toggles and a flat custom-card form (v8, #565)", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "cards" });

    // The fed-by line is always shown, ticked or not, as in the prototype.
    expect(modal().textContent).toContain("Fed by — Tick the categories that count as walls.");
    expect(modal().textContent).toContain("Fed by — Tick the count types that count as doors.");
    const wallFeed = labelled<HTMLInputElement>("Feed the Walls key figure from Wall");
    const chip = wallFeed.closest("label");
    expect(chip?.classList.contains("chip-toggle")).toBe(true);
    expect(wallFeed.type).toBe("checkbox");
    wallFeed.checked = true;
    wallFeed.dispatchEvent(new Event("change"));
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.summaryRole).toBe(
      "wall",
    );
    store.undo();

    // The add row is a flat field grid plus a checkbox/button row.
    const fields = modal().querySelector(".takeoff-custom-card-fields");
    expect(fields?.querySelector(".takeoff-custom-card-name")).toBeTruthy();
    expect(fields?.querySelector(".takeoff-custom-card-kind")).toBeTruthy();
    expect(fields?.querySelector(".takeoff-custom-card-source")).toBeTruthy();
    expect(
      modal()
        .querySelector<HTMLInputElement>(".takeoff-custom-card-name")
        ?.classList.contains("d-input"),
    ).toBe(true);
    const actions = modal().querySelector(".takeoff-custom-card-actions");
    expect(actions?.querySelector(".takeoff-custom-card-visible")).toBeTruthy();
    const add = modal().querySelector<HTMLButtonElement>(".takeoff-custom-card-add");
    expect(add?.classList.contains("d-btn")).toBe(true);
    expect(add?.classList.contains("is-primary")).toBe(true);
    expect(add?.classList.contains("is-small")).toBe(true);
    expect(add?.classList.contains("btn-primary")).toBe(false);
  });

  it("keeps a stored source that no card uses out of the interface", () => {
    const project = makeProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const roof = project.categories.find((entry) => entry.name === "Roof")!;
    wall.summaryRole = "wall";
    roof.summaryRole = "roof";
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "cards" });

    const roofFeed = labelled<HTMLInputElement>("Feed the Walls key figure from Roof");
    expect(roofFeed.checked).toBe(false);
    expect(modal().querySelector(".schedules-role-select")).toBeNull();
    expect(modal().textContent).not.toContain("No source");
    expect(store.project!.categories.find((entry) => entry.id === roof.id)?.summaryRole).toBe(
      "roof",
    );

    wallFeedCheck();
    expect(store.project!.categories.find((entry) => entry.id === roof.id)?.summaryRole).toBe(
      "roof",
    );
  });
});

/** Unchecks and rechecks the wall source so the list repaints. */
function wallFeedCheck(): void {
  const wallFeed = labelled<HTMLInputElement>("Feed the Walls key figure from Wall");
  wallFeed.checked = false;
  wallFeed.dispatchEvent(new Event("change"));
}

describe("takeoff settings deep links", () => {
  it("opens Cards on the requested card and focuses it", async () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "cards", focusId: "doors" });
    await nextFrame();
    expect(tab("Key figures").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement?.getAttribute("data-card-id")).toBe("doors");
  });

  it("opens Objects on the requested row and focuses its name", async () => {
    const project = makeProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "objects", focusId: wall.id });
    await nextFrame();
    expect(modal().querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`)!.hidden).toBe(false);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Category name: Wall");
  });

  it("opens Objects from the inspector category action", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "measure")[0];
    const item: MarkupItem = {
      id: "item_inspector",
      pageId: pageIdFor(1),
      kind: "length",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      scale: { pointsPerMeter: 100, sourceUnit: "m" },
      createdAt: NOW,
      updatedAt: NOW,
      categoryId: project.categories.find((entry) => entry.name === "Wall")!.id,
    };
    addItem(project, layer.id, item);
    store.setProject(project, null);
    const section = document.createElement("section");
    document.body.append(section);
    appendMeasurement(section, {
      project,
      selection: { layerId: layer.id, itemId: item.id },
      item,
      layer,
      actions: {} as InspectorContext["actions"],
      locked: false,
      hidden: false,
      metrics: {} as InspectorContext["metrics"],
      section,
    });
    const edit = [...section.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
      entry.getAttribute("aria-label")?.includes("Edit object"),
    )!;
    const host = document.createElement("div");
    document.body.append(host);
    const controller = attachTakeoffWorkspace({ host });
    try {
      edit.click();
      await nextFrame();
      expect(host.hidden).toBe(false);
      expect(
        host
          .querySelector<HTMLButtonElement>('[data-tws-tab="definitions"]')
          ?.getAttribute("aria-selected"),
      ).toBe("true");
      expect(host.querySelector<HTMLElement>(".tws-view-definitions")?.hidden).toBe(false);
      expect(
        host.querySelector('[data-defs-section="objects"]')?.getAttribute("aria-pressed"),
      ).toBe("true");
      expect(document.querySelector(".takeoff-settings-window")).toBeNull();
      expect(document.activeElement?.getAttribute("aria-label")).toBe("Category name: Wall");
    } finally {
      controller.dispose();
    }
  });
});

describe("takeoff settings read-only", () => {
  it("refuses the hub and every editing entry point in a view-only session", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "measure")[0];
    const item: MarkupItem = {
      id: "item_readonly",
      pageId: pageIdFor(1),
      kind: "length",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      scale: { pointsPerMeter: 100, sourceUnit: "m" },
      createdAt: NOW,
      updatedAt: NOW,
      categoryId: project.categories.find((entry) => entry.name === "Wall")!.id,
    };
    addItem(project, layer.id, item);
    store.setProject(project, null);
    store.setReadOnly(true);
    try {
      const categories = store.project!.categories.length;
      const countTypes = store.project!.countTypes.length;

      await openTakeoffSettingsDialog();
      expect(document.querySelector(".takeoff-settings-window")).toBeNull();
      expect(document.querySelector(".modal")).toBeNull();
      expect(document.body.textContent).toContain("Editing disabled (view-only)");

      // An empty card's Configure goes through the same guard.
      const container = document.createElement("div");
      document.body.append(container);
      const host: SummaryPanelHost = {
        navigateToItem: () => undefined,
        goToPage: () => undefined,
        openSpaces: () => undefined,
        refresh: () => undefined,
        openTakeoffSettings: (tab, focusId) => {
          void openTakeoffSettingsDialog({ tab, focusId });
        },
      };
      container.replaceChildren(renderSummaryPanel(host));
      expect(container.querySelector(".schedules-card-configure")).toBeNull();
      expect(container.querySelector(".schedules-preview")).toBeNull();
      expect(
        container.querySelector(".schedules-card-wallLength .schedules-card-note"),
      ).toBeTruthy();
      const gear = container.querySelector<HTMLButtonElement>(".schedules-dock-settings")!;
      expect(gear.disabled).toBe(false);
      gear.click();
      expect(document.querySelector(".takeoff-settings-window")).toBeNull();
      expect(document.querySelector(".modal")).toBeNull();

      // The inspector action is disabled with the localized reason.
      const section = document.createElement("section");
      document.body.append(section);
      appendMeasurement(section, {
        project,
        selection: { layerId: layer.id, itemId: item.id },
        item,
        layer,
        actions: {} as InspectorContext["actions"],
        locked: false,
        hidden: false,
        metrics: {} as InspectorContext["metrics"],
        section,
      });
      const edit = [...section.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
        entry.getAttribute("aria-label")?.includes("Edit object"),
      )!;
      expect(edit.disabled).toBe(true);
      expect(edit.title).toBe("Editing disabled (view-only)");

      expect(store.project!.categories).toHaveLength(categories);
      expect(store.project!.countTypes).toHaveLength(countTypes);
    } finally {
      store.setReadOnly(false);
    }
  });
});
