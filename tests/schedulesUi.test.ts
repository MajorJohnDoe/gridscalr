// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  openScheduleBuilder,
  renderSummaryPanel,
  setCategorySummaryRole,
  setCountTypeSummaryRole,
  setSummaryOpen,
  isSummaryOpen,
  clearSummaryFilters,
  type SummaryPanelHost,
} from "../src/features/schedules";
import { closeActiveModal } from "../src/ui/dialogs";
import { t } from "../src/i18n";
import { dragPointer, rect } from "./helpers/pointer";
import { createSpace, emptySpaceDraft } from "../src/features/spaces";
import {
  addItem,
  createProject,
  defaultDocument,
  layersForKind,
  setLayerVisibleOnPage,
  addLayer,
} from "../src/model/layers";
import type { MarkupItem, Project, ScheduleDefinition, Space } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

function makeProject(pages = 2): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", pages)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  return project;
}

function measureLayer(project: Project) {
  return layersForKind(project, "measure")[0];
}

function lengthItem(
  project: Project,
  options: { label: string; meters?: number; page?: number; categoryId?: string; locked?: boolean },
): MarkupItem {
  const item: MarkupItem = {
    id: `item_${options.label.replace(/\s+/g, "_")}`,
    pageId: pageIdFor(options.page ?? 1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: (options.meters ?? 1) * 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    label: options.label,
    ...(options.categoryId ? { categoryId: options.categoryId } : {}),
    ...(options.locked ? { locked: true } : {}),
  };
  addItem(project, measureLayer(project).id, item);
  return item;
}

function areaItem(project: Project, spaceId?: string, categoryId?: string): MarkupItem {
  const item: MarkupItem = {
    id: `item_area_${Math.random().toString(36).slice(2)}`,
    pageId: pageIdFor(1),
    kind: "area",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    ...(spaceId ? { spaceId } : {}),
    ...(categoryId ? { categoryId } : {}),
  };
  addItem(project, measureLayer(project).id, item);
  return item;
}

function space(project: Project, name: string, kind: Space["kind"] = "room"): Space {
  const result = createSpace(project, {
    ...emptySpaceDraft(project.spaces),
    name,
    kind,
  });
  expect(result.problems).toEqual([]);
  return result.space!;
}

function schedule(
  project: Project,
  overrides: Partial<ScheduleDefinition> = {},
): ScheduleDefinition {
  const entry: ScheduleDefinition = {
    id: "sched_ui",
    name: "Walls",
    source: "measurements",
    rowMode: "items",
    columns: [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "value", visible: true, format: "unit" },
      { id: "c3", field: "unit", visible: true },
    ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
  project.schedules.push(entry);
  return entry;
}

function labelled<T extends HTMLElement>(label: string): T | null {
  const byAria = document.querySelector<T>(`[aria-label="${label}"]`);
  if (byAria) return byAria;
  for (const node of document.querySelectorAll("label")) {
    const text = node.querySelector(".field-label")?.textContent?.trim();
    if (text !== label) continue;
    return node.querySelector<T>("input, select, textarea");
  }
  return null;
}

function button(label: string, root: ParentNode = document): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (node) => node.textContent?.trim() === label || node.getAttribute("aria-label") === label,
  );
}

/** Opens the overflow menu; its items live in the body-level popover. */
function openMoreMenu(container: HTMLElement): void {
  container.querySelector<HTMLButtonElement>('[data-summary-focus="more"]')!.click();
}

function menuButton(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>(".popover-item")].find(
    (node) => node.textContent?.trim() === label,
  );
}

function setValue(
  node: HTMLInputElement | HTMLSelectElement,
  value: string,
  event = "change",
): void {
  node.value = value;
  node.dispatchEvent(new Event(event, { bubbles: true }));
}

function mountPanel(hostOverrides: Partial<SummaryPanelHost> = {}) {
  const container = document.createElement("div");
  document.body.append(container);
  const host: SummaryPanelHost = {
    navigateToItem: () => undefined,
    goToPage: () => undefined,
    openSpaces: () => undefined,
    refresh: () => paint(),
    ...hostOverrides,
  };
  function paint() {
    container.replaceChildren(renderSummaryPanel(host));
  }
  paint();
  return { container, host, paint };
}

beforeEach(() => {
  clearSummaryFilters();
  setSummaryOpen(false);
});

afterEach(() => {
  closeActiveModal();
  document.body.replaceChildren();
});

describe("summary panel", () => {
  it("shows the four cards and the built-in table", () => {
    const project = makeProject();
    const room = space(project, "Kitchen");
    areaItem(project, room.id);
    space(project, "Missing");
    const wall = project.categories.find((category) => category.name === "Wall")!;
    setCategorySummaryRole(project, wall.id, "wall");
    lengthItem(project, { label: "Wall A", categoryId: wall.id });
    const door = project.countTypes.find((type) => type.id === "door")!;
    setCountTypeSummaryRole(project, door.id, "door");
    store.setProject(project, null);

    const { container } = mountPanel();
    expect(
      container.querySelector(".schedules-card-rooms .schedules-card-value")?.textContent,
    ).toBe("2");
    expect(container.querySelector(".schedules-card-area .schedules-card-value")?.textContent).toBe(
      "1",
    );
    expect(
      container.querySelector(".schedules-card-wallLength .schedules-card-value")?.textContent,
    ).toBe("1");
    expect(
      container.querySelector(".schedules-card-doors .schedules-card-value")?.textContent,
    ).toBe("0");
    expect(
      container.querySelector(".schedules-card-area .schedules-card-note")?.textContent,
    ).toContain("1");
    expect(container.querySelectorAll(".schedules-table tbody tr").length).toBeGreaterThan(0);
  });

  it("offers Configure when a role is missing", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const calls: Array<[string, string | undefined]> = [];
    const { container } = mountPanel({
      openTakeoffSettings: (tab, focusId) => {
        calls.push([tab, focusId]);
      },
    });
    const wallCard = container.querySelector(".schedules-card-wallLength")!;
    expect(wallCard.querySelector(".schedules-card-value")?.textContent).toBe("0");
    expect(wallCard.textContent).toContain("No category is set as a wall");
    const configure = wallCard.querySelector<HTMLButtonElement>(".schedules-card-configure");
    expect(configure).toBeTruthy();
    configure!.click();
    expect(calls).toEqual([["cards", "wallLength"]]);
  });

  it("switches to a stored schedule and navigates to a row", () => {
    const project = makeProject();
    const first = lengthItem(project, { label: "Wall A" });
    lengthItem(project, { label: "Wall B", page: 2 });
    schedule(project);
    store.setProject(project, null);
    const navigated: string[] = [];
    const { container } = mountPanel({
      navigateToItem: (pageId, layerId, itemId) => navigated.push(`${pageId}:${layerId}:${itemId}`),
    });

    const picker = labelled<HTMLSelectElement>("Takeoff table")!;
    expect(picker.dataset.summaryFocus).toBe("picker");
    setValue(picker, "sched_ui");
    expect(container.querySelector(".schedules-table thead th")?.textContent).toBe("Label");
    const links = [...container.querySelectorAll<HTMLButtonElement>(".schedules-row-link")];
    expect(links.map((link) => link.textContent)).toEqual(["Wall A", "Wall B"]);
    links[0].click();
    expect(navigated).toEqual([`${first.pageId}:${measureLayer(project).id}:${first.id}`]);
  });

  it("narrows the table with the page filter chip", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A", page: 1 });
    lengthItem(project, { label: "Wall B", page: 2 });
    schedule(project);
    store.setProject(project, null);
    const { container } = mountPanel();
    setValue(labelled<HTMLSelectElement>("Takeoff table")!, "sched_ui");
    expect(container.querySelectorAll(".schedules-row-link")).toHaveLength(2);

    const pageChip = [
      ...container.querySelectorAll<HTMLSelectElement>(".schedules-chip-select"),
    ][0];
    expect(pageChip.dataset.summaryFocus).toBe("filter-page");
    setValue(pageChip, pageIdFor(2));
    expect(container.querySelectorAll(".schedules-row-link")).toHaveLength(1);
    expect(container.querySelector(".schedules-row-link")?.textContent).toBe("Wall B");

    button("Clear filters", container)?.click();
    expect(container.querySelectorAll(".schedules-row-link")).toHaveLength(2);
  });

  it("shows a total with no visible column in the dock table foot line", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project, {
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c3", field: "unit", visible: true },
      ],
      totals: [{ field: "value", op: "sum" }],
    });
    store.setProject(project, null);
    const { container } = mountPanel();
    setValue(labelled<HTMLSelectElement>("Takeoff table")!, "sched_ui");

    const foot = container.querySelector(".schedules-foot-row");
    expect(foot?.textContent).toContain("Value (Sum): 1");
  });

  it("keeps a total on the first visible column in the dock foot line", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project, {
      columns: [
        { id: "c1", field: "value", visible: true, format: "unit" },
        { id: "c2", field: "label", visible: true },
      ],
      totals: [{ field: "value", op: "sum" }],
    });
    store.setProject(project, null);
    const { container } = mountPanel();
    setValue(labelled<HTMLSelectElement>("Takeoff table")!, "sched_ui");

    const foot = container.querySelector(".schedules-foot-row");
    expect(foot?.textContent).toContain("Value (Sum): 1");
    expect(container.querySelector(".schedules-total-row")?.textContent).not.toContain(
      "Value (Sum)",
    );
  });

  it("keeps a second total on the same field in the dock foot line", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project, {
      totals: [
        { field: "value", op: "sum" },
        { field: "value", op: "avg" },
      ],
    });
    store.setProject(project, null);
    const { container } = mountPanel();
    setValue(labelled<HTMLSelectElement>("Takeoff table")!, "sched_ui");

    expect(container.querySelector(".schedules-total-row")?.textContent).toContain("1");
    const foot = container.querySelector(".schedules-foot-row");
    expect(foot?.textContent).toContain("Value (Average): 1");
  });

  it("shows the empty state when nothing matches", () => {
    const project = makeProject();
    store.setProject(project, null);
    const { container } = mountPanel();
    expect(container.querySelector(".schedules-empty-title")?.textContent).toBe("No rows yet.");
    expect(button("New takeoff table…", container)).toBeTruthy();
  });

  it("labels the built-in table as a preview and offers both create actions", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const { container } = mountPanel();
    const picker = container.querySelector<HTMLSelectElement>(".schedules-schedule-select")!;
    expect(picker.selectedOptions[0].textContent).toBe("Preview – cannot be placed");
    expect(container.querySelector(".schedules-preview-title")?.textContent).toBe(
      "Preview – cannot be placed",
    );
    const create = container.querySelector<HTMLButtonElement>(
      '[data-summary-focus="preview-create"]',
    )!;
    expect(create.textContent).toBe("Create takeoff table");
    const createPlace = container.querySelector<HTMLButtonElement>(
      '[data-summary-focus="preview-create-place"]',
    )!;
    expect(createPlace.textContent).toBe("Create takeoff table and place…");
    expect(project.schedules).toHaveLength(0);
  });

  it("states why the takeoff actions are disabled", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project);
    store.setProject(project, null);
    const { container, paint } = mountPanel({
      exportScheduleCsv: () => undefined,
      importScheduleCsv: () => undefined,
    });

    // A saved table exists, so the tab opens on the first one with live actions.
    const picker = container.querySelector<HTMLSelectElement>(".schedules-schedule-select")!;
    expect(picker.value).toBe("sched_ui");
    expect(container.querySelector(".schedules-action-reason")).toBeNull();
    // Choosing the built-in preview explicitly restores the disabled reason.
    setValue(picker, "");
    const reason = container.querySelector(".schedules-action-reason")!;
    const noTable = "Select a saved takeoff table to edit, place, export or import it.";
    expect(reason.textContent).toBe(noTable);
    openMoreMenu(container);
    const edit = menuButton("Edit takeoff table…")!;
    expect(edit.disabled).toBe(true);
    expect(edit.title).toBe(noTable);
    menuButton("Export CSV…")?.click();

    setValue(picker, "sched_ui");
    expect(container.querySelector(".schedules-action-reason")).toBeNull();
    openMoreMenu(container);
    const enabledEdit = menuButton("Edit takeoff table…")!;
    expect(enabledEdit.disabled).toBe(false);
    menuButton("Export CSV…")?.click();

    store.setReadOnly(true);
    paint();
    const readOnly = container.querySelector(".schedules-action-reason")!;
    const note = "The session is read-only, so editing, placing and importing are unavailable.";
    expect(readOnly.textContent).toBe(note);
    const place = container.querySelector<HTMLButtonElement>('[data-summary-focus="place"]')!;
    expect(place.disabled).toBe(true);
    expect(place.title).toBe(note);
    expect(place.getAttribute("aria-describedby")).toBe(readOnly.id);
    expect(container.querySelector<HTMLButtonElement>('[data-summary-focus="new"]')?.disabled).toBe(
      true,
    );
    openMoreMenu(container);
    expect(menuButton("Export CSV…")?.disabled).toBe(false);
    store.setReadOnly(false);
  });

  it("splits mixed-unit totals per unit with the warning above the table", () => {
    const project = makeProject();
    const wall = project.categories.find((category) => category.name === "Wall")!;
    const floor = project.categories.find((category) => category.name === "Floor")!;
    lengthItem(project, { label: "Wall A", meters: 2, categoryId: wall.id });
    areaItem(project, undefined, floor.id);
    schedule(project, { totals: [{ field: "value", op: "sum" }] });
    store.setProject(project, null);
    const { container } = mountPanel();

    const warning = container.querySelector(".schedules-mixed-warning")!;
    expect(warning.textContent).toContain("Totals mix units");
    const tableWrap = container.querySelector(".schedules-table-wrap")!;
    expect(
      warning.compareDocumentPosition(tableWrap) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(container.querySelector(".schedules-foot")?.textContent).not.toContain(
      "Totals mix units",
    );

    const totalRows = [
      ...container.querySelectorAll(".schedules-table tfoot .schedules-total-row"),
    ];
    expect(totalRows).toHaveLength(2);
    const texts = totalRows.map((row) => row.textContent ?? "");
    expect(texts.join(" ")).toContain("Total · m");
    expect(texts.join(" ")).toContain("Total · m2");
    expect(texts.join(" ")).toContain("2 m");
    expect(texts.join(" ")).toContain("1 m2");
    // No mixed sum of the two quantities is shown anywhere in the footer.
    expect(texts.join(" ")).not.toContain("3");
    expect(container.querySelector(".schedules-table .is-mixed")).toBeNull();
  });

  it("filters totals with the Category chip to a single unit", () => {
    const project = makeProject();
    const wall = project.categories.find((category) => category.name === "Wall")!;
    const floor = project.categories.find((category) => category.name === "Floor")!;
    lengthItem(project, { label: "Wall A", meters: 2, categoryId: wall.id });
    areaItem(project, undefined, floor.id);
    schedule(project, { totals: [{ field: "value", op: "sum" }] });
    store.setProject(project, null);
    const { container } = mountPanel();

    expect(
      [...container.querySelectorAll(".schedules-chip-label")].map((node) => node.textContent),
    ).toEqual(["Page", "Category", "Space"]);
    expect(container.querySelector(".schedules-mixed-warning")).toBeTruthy();

    const categoryChip = [
      ...container.querySelectorAll<HTMLSelectElement>(".schedules-chip-select"),
    ][1];
    setValue(categoryChip, wall.id);
    expect(
      [...container.querySelectorAll(".schedules-row-link")].map((node) => node.textContent),
    ).toEqual(["Wall A"]);
    expect(container.querySelector(".schedules-mixed-warning")).toBeNull();
    const totalRows = [
      ...container.querySelectorAll(".schedules-table tfoot .schedules-total-row"),
    ];
    expect(totalRows).toHaveLength(1);
    expect(totalRows[0].textContent).toContain("2 m");
  });

  it("shows + Ny beside the picker with the full name and opens the builder", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project);
    store.setProject(project, null);
    const { container } = mountPanel();

    const add = container.querySelector<HTMLButtonElement>('[data-summary-focus="new"]')!;
    expect(add.textContent).toBe("+ Ny");
    expect(add.getAttribute("aria-label")).toBe("+ Ny – New takeoff table");
    expect(add.title).toBe("New takeoff table");
    expect(add.classList.contains("btn-primary")).toBe(false);
    const picker = container.querySelector(".schedules-schedule-select")!;
    expect(picker.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    add.click();
    const dialog = document.querySelector(".dlg")!;
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("New takeoff table");
    button("Close", dialog)?.click();
  });

  it("groups every table action in the overflow menu with today's handlers", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project);
    store.setProject(project, null);
    const exported: string[] = [];
    const imported: string[] = [];
    const settingsCalls: Array<[string, string | undefined]> = [];
    const { container } = mountPanel({
      exportScheduleCsv: (id) => exported.push(id),
      importScheduleCsv: (id) => imported.push(id),
      openTakeoffSettings: (tab, focusId) => {
        settingsCalls.push([tab, focusId]);
      },
    });

    const place = container.querySelector<HTMLButtonElement>('[data-summary-focus="place"]')!;
    expect(place.getAttribute("aria-label")).toBe("Place on drawing…");
    expect(place.textContent?.trim()).toBe("");

    openMoreMenu(container);
    const labels = [...document.querySelectorAll(".popover-item")].map(
      (node) => node.textContent?.trim() ?? "",
    );
    for (const label of [
      "Edit takeoff table…",
      "Place on drawing…",
      "Export CSV…",
      "Import CSV…",
      "Takeoff settings…",
    ]) {
      expect(labels).toContain(label);
    }
    menuButton("Export CSV…")!.click();
    expect(exported).toEqual(["sched_ui"]);

    openMoreMenu(container);
    menuButton("Import CSV…")!.click();
    expect(imported).toEqual(["sched_ui"]);

    openMoreMenu(container);
    menuButton("Takeoff settings…")!.click();
    expect(settingsCalls).toEqual([["objects", undefined]]);

    openMoreMenu(container);
    menuButton("Edit takeoff table…")!.click();
    const dialog = document.querySelector(".dlg")!;
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Edit takeoff table");
    button("Close", dialog)?.click();
  });

  it("omits the Category column when grouped by category and collapses groups", () => {
    const project = makeProject();
    const wall = project.categories.find((category) => category.name === "Wall")!;
    const floor = project.categories.find((category) => category.name === "Floor")!;
    lengthItem(project, { label: "Wall A", meters: 2, categoryId: wall.id });
    areaItem(project, undefined, floor.id);
    schedule(project, {
      groupBy: "category",
      totals: [{ field: "value", op: "sum" }],
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c2", field: "category", visible: true },
        { id: "c3", field: "value", visible: true, format: "unit" },
        { id: "c4", field: "unit", visible: true },
      ],
    });
    store.setProject(project, null);
    const { container } = mountPanel();

    const heads = [...container.querySelectorAll(".schedules-table thead th")].map(
      (node) => node.textContent?.trim() ?? "",
    );
    expect(heads).not.toContain("Category");
    expect(container.querySelectorAll(".schedules-group-row")).toHaveLength(2);
    expect(container.querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(2);
    const groupText = container.querySelector(".schedules-group-row")?.textContent ?? "";
    expect(groupText).toMatch(/2 m|1 m2/);

    const toggle = container.querySelector<HTMLButtonElement>(".schedules-group-toggle")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    toggle.click();
    expect(container.querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(1);
    expect(
      container
        .querySelector<HTMLButtonElement>(".schedules-group-toggle")
        ?.getAttribute("aria-expanded"),
    ).toBe("false");

    container.querySelector<HTMLButtonElement>(".schedules-group-toggle")!.click();
    expect(container.querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(2);
  });

  it("keeps the Category column in items mode without category grouping", () => {
    const project = makeProject();
    const wall = project.categories.find((category) => category.name === "Wall")!;
    lengthItem(project, { label: "Wall A", categoryId: wall.id });
    schedule(project, {
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c2", field: "category", visible: true },
        { id: "c3", field: "value", visible: true, format: "unit" },
        { id: "c4", field: "unit", visible: true },
      ],
    });
    store.setProject(project, null);
    const { container } = mountPanel();

    const heads = [...container.querySelectorAll(".schedules-table thead th")].map(
      (node) => node.textContent?.trim() ?? "",
    );
    expect(heads).toContain("Category");
    expect(container.querySelector(".schedules-table tbody")?.textContent).toContain("Wall");
  });

  it("shows short consistent KPI units beside each value", () => {
    const project = makeProject();
    const room = space(project, "Kitchen");
    areaItem(project, room.id);
    space(project, "Store");
    const wall = project.categories.find((category) => category.name === "Wall")!;
    setCategorySummaryRole(project, wall.id, "wall");
    lengthItem(project, { label: "Wall A", meters: 34, categoryId: wall.id });
    const door = project.countTypes.find((type) => type.id === "door")!;
    setCountTypeSummaryRole(project, door.id, "door");
    store.setProject(project, null);
    const { container } = mountPanel();

    const units = [...container.querySelectorAll(".schedules-card-unit")].map(
      (node) => node.textContent?.trim() ?? "",
    );
    expect(units).toEqual(["pcs", "m²", "m", "pcs"]);
    const row = container.querySelector(".schedules-card-wallLength .schedules-card-value-row")!;
    expect(row.querySelector(".schedules-card-value")?.textContent).toBe("34");
    expect(row.querySelector(".schedules-card-unit")?.textContent).toBe("m");
  });

  it("excludes hidden items from a schedule table", () => {
    const project = makeProject();
    lengthItem(project, { label: "Visible" });
    const hiddenItem = lengthItem(project, { label: "Hidden" });
    hiddenItem.visible = false;
    const layer = addLayer(project, "measure", "Hidden layer");
    setLayerVisibleOnPage(layer, pageIdFor(1), false);
    const hidden: MarkupItem = {
      id: "item_hidden_layer",
      pageId: pageIdFor(1),
      kind: "length",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      scale: { ...SCALE },
      createdAt: NOW,
      updatedAt: NOW,
      label: "Layered",
    };
    addItem(project, layer.id, hidden);
    schedule(project);
    store.setProject(project, null);
    const { container } = mountPanel();
    setValue(labelled<HTMLSelectElement>("Takeoff table")!, "sched_ui");
    const labels = [...container.querySelectorAll(".schedules-row-link")].map(
      (node) => node.textContent,
    );
    expect(labels).toEqual(["Visible"]);
  });
});

describe("schedule builder", () => {
  it("creates a schedule in one undo step", async () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const name = labelled<HTMLInputElement>("Name")!;
    setValue(name, "Doors and walls", "input");
    button("Save")!.click();
    expect(project.schedules).toHaveLength(1);
    expect(project.schedules[0].name).toBe("Doors and walls");
    expect(project.schedules[0].columns.length).toBeGreaterThan(0);
    // Saving keeps the window open, so the test closes it explicitly.
    expect(document.querySelector(".dlg")).toBeTruthy();
    button("Close", document.querySelector(".dlg")!)!.click();
    store.undo();
    expect(store.project!.schedules).toHaveLength(0);
    store.redo();
    expect(store.project!.schedules).toHaveLength(1);
    await done;
  });

  it("adds and reorders a column and shows the preview", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const done = openScheduleBuilder();
    expect(document.querySelector(".schedules-preview-table")).toBeTruthy();
    const fieldNames = (): string[] =>
      [...document.querySelectorAll<HTMLElement>(".schedules-builder-column-field")].map(
        (node) => node.textContent?.trim() ?? "",
      );
    const before = fieldNames();
    button("Choose columns…")!.click();
    const roomItem = [...document.querySelectorAll<HTMLButtonElement>(".popover-item")].find(
      (entry) => entry.textContent?.trim() === "Room",
    );
    expect(roomItem).toBeTruthy();
    roomItem!.click();
    const rows = document.querySelectorAll(".schedules-builder-column");
    expect(rows.length).toBe(before.length + 1);
    expect(fieldNames()).toContain("Room");
    const moveUp = document.querySelector<HTMLButtonElement>(
      '.schedules-builder-column:last-child [aria-label="Move Room up"]',
    );
    expect(moveUp).toBeTruthy();
    moveUp!.click();
    expect(fieldNames()).toContain("Room");
    expect(fieldNames().indexOf("Room")).toBe(fieldNames().length - 2);
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("marks columns already in the table in the add-column popover", () => {
    const project = makeProject();
    store.setProject(project, null);
    const done = openScheduleBuilder();
    button("Choose columns…")!.click();
    const items = [...document.querySelectorAll<HTMLButtonElement>(".popover-item")];
    const firstField = document
      .querySelector<HTMLElement>(".schedules-builder-column-field")
      ?.textContent?.trim();
    const inUse = items.find((entry) => entry.textContent?.includes(firstField ?? "\0"));
    expect(inUse).toBeTruthy();
    expect(inUse!.disabled).toBe(true);
    expect(inUse!.textContent).toContain("(already in the table)");
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("groups the builder into V5 source/name, content and preview blocks", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const blocks = [...document.querySelectorAll<HTMLElement>(".schedules-builder-block")];
    expect(blocks.map((block) => block.querySelector(".d-head-row h3")?.textContent)).toEqual([
      t("schedules.builder.sourceAndName"),
      t("schedules.builder.content"),
    ]);
    const sourceCard = document.querySelector<HTMLElement>(".schedules-builder-source-card");
    expect(sourceCard?.classList.contains("d-card")).toBe(true);
    const rows = [...sourceCard!.querySelectorAll<HTMLElement>(".d-row")];
    expect(rows.map((row) => row.querySelector(".d-row-title")?.textContent)).toEqual([
      t("schedules.builder.source"),
      t("schedules.builder.name"),
    ]);
    expect(rows.map((row) => row.querySelector(".d-row-help")?.textContent)).toEqual([
      t("schedules.builder.sourceHelp"),
      t("schedules.builder.nameHelp"),
    ]);
    expect(
      document.querySelector(".schedules-builder-rowmode .schedules-builder-rowmode-note"),
    ).not.toBeNull();

    const summary = document.querySelector<HTMLElement>(".schedules-builder-summary");
    expect(summary?.textContent).toBe(t("schedules.builder.noGrouping"));
    const groupBy = document.querySelector<HTMLSelectElement>('[aria-label="Group by"]')!;
    const categoryOption = [...groupBy.options].find((option) => option.value === "category")!;
    groupBy.value = categoryOption.value;
    groupBy.dispatchEvent(new Event("change", { bubbles: true }));
    expect(summary?.textContent).toBe(
      t("schedules.builder.summaryGrouped", {
        field: categoryOption.textContent!.trim(),
      }),
    );

    const preview = document.querySelector(".schedules-builder-rail .schedules-builder-preview");
    expect(preview?.classList.contains("d-block")).toBe(true);
    expect(preview?.querySelector(".d-head-row h3")?.textContent).toBe(
      t("schedules.builder.preview"),
    );
    expect(preview?.querySelector(".d-table-wrap .d-table.schedules-preview-table")).not.toBeNull();
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("resets columns, filters, grouping, sort and totals when the source changes", () => {
    const project = makeProject();
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const groupBy = document.querySelector<HTMLSelectElement>('[aria-label="Group by"]')!;
    const groupedCategory = [...groupBy.options].find((option) => option.value === "category")!;
    groupBy.value = groupedCategory.value;
    groupBy.dispatchEvent(new Event("change", { bubbles: true }));
    const categoryFilter = document.querySelector<HTMLSelectElement>('[aria-label="Category"]')!;
    const firstCategory = categoryFilter.options[0];
    firstCategory.selected = true;
    categoryFilter.dispatchEvent(new Event("change", { bubbles: true }));
    button("Add sort")!.click();
    button("Add total")!.click();
    expect(document.querySelector(".schedules-builder-chip")).not.toBeNull();
    expect(document.querySelectorAll(".schedules-builder-rule")).toHaveLength(2);
    expect(document.querySelector(".schedules-builder-summary")?.textContent).toContain("Category");

    const source = document.querySelector<HTMLSelectElement>(".schedules-builder-source")!;
    setValue(source, "spaces");
    expect(document.querySelector(".schedules-builder-chip")).toBeNull();
    expect(document.querySelectorAll(".schedules-builder-rule")).toHaveLength(0);
    expect(document.querySelector(".schedules-builder-summary")?.textContent).toBe(
      t("schedules.builder.noGrouping"),
    );
    expect(document.querySelector(".schedules-builder-column-field")?.textContent).toContain(
      t("schedules.field.number"),
    );
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("keeps the preview in a sticky rail with a focusable region", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const rail = document.querySelector(".schedules-builder-rail");
    expect(rail).toBeTruthy();
    expect(rail!.querySelector(".schedules-preview-table")).toBeTruthy();
    const region = rail!.querySelector<HTMLElement>(".schedules-preview-body");
    expect(region?.tabIndex).toBe(0);
    expect(region?.getAttribute("role")).toBe("region");
    expect(region?.getAttribute("aria-label")).toBe("Preview");
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("toggles a column with the eye without losing its order slot", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const heads = (): string[] =>
      [...document.querySelectorAll(".schedules-preview-table thead th")].map(
        (node) => node.textContent?.trim() ?? "",
      );
    const before = heads();
    const secondRow = document.querySelectorAll(".schedules-builder-column")[1];
    const eye = secondRow.querySelector<HTMLButtonElement>(".schedules-builder-eye")!;
    expect(eye.getAttribute("aria-pressed")).toBe("true");
    eye.click();
    expect(secondRow.classList.contains("is-hidden-column")).toBe(true);
    expect(eye.getAttribute("aria-pressed")).toBe("false");
    expect(heads()).toHaveLength(before.length - 1);
    expect(heads()).not.toContain(before[1]);
    // Showing it again restores it in the same position.
    eye.click();
    expect(heads()).toEqual(before);
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("edits a custom heading inline and updates the preview header live", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const row = document.querySelectorAll(".schedules-builder-column")[0];
    const fieldName = row.querySelector(".schedules-builder-column-field")?.textContent?.trim();
    row.querySelector<HTMLButtonElement>(`[aria-label="Custom heading for ${fieldName}"]`)!.click();
    const input = document.querySelector<HTMLInputElement>(".schedules-builder-column-label");
    expect(input).toBeTruthy();
    input!.value = "My heading";
    input!.dispatchEvent(new Event("input", { bubbles: true }));
    const head = document.querySelector(".schedules-preview-table thead")?.textContent;
    expect(head).toContain("My heading");
    input!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(document.querySelector(".schedules-builder-column-label")).toBeNull();
    expect(
      document
        .querySelectorAll(".schedules-builder-column")[0]
        .querySelector(".schedules-builder-column-field")?.textContent,
    ).toContain("My heading");
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("switches row mode with the segmented control and its note", () => {
    const project = makeProject();
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const note = document.querySelector(".schedules-builder-rowmode-note");
    expect(note?.textContent).toContain("round-trips");
    const grouped = [...document.querySelectorAll<HTMLButtonElement>(".d-seg-btn")].find(
      (entry) => entry.textContent?.trim() === "Grouped",
    )!;
    expect(grouped.getAttribute("aria-pressed")).toBe("false");
    grouped.click();
    expect(grouped.getAttribute("aria-pressed")).toBe("true");
    expect(note?.textContent).toContain("read-only for CSV");
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("shows active filters as chips that clear individually", () => {
    const project = makeProject();
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const select = document.querySelector<HTMLSelectElement>('[aria-label="Category"]')!;
    const firstCategory = project.categories[0];
    expect(firstCategory).toBeTruthy();
    [...select.options].find((entry) => entry.value === firstCategory.id)!.selected = true;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    const chip = document.querySelector(".schedules-builder-chip");
    expect(chip?.textContent).toContain(firstCategory.name);
    document.querySelector<HTMLButtonElement>('[aria-label="Clear the Category filter"]')!.click();
    expect(document.querySelector(".schedules-builder-chip")).toBeNull();
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("puts problems in a strip under the header with a section focus action", () => {
    const project = makeProject();
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const name = labelled<HTMLInputElement>("Name")!;
    setValue(name, "", "input");
    const strip = document.querySelector(".schedules-builder-problems");
    expect(strip).toBeTruthy();
    expect(strip?.textContent).toContain("name");
    // The strip is mounted under the header, outside the scrolling body.
    expect(document.querySelector(".dlg-body")?.contains(strip)).toBe(false);
    const show = strip!.querySelector<HTMLButtonElement>(".schedules-builder-problem-show");
    expect(show).toBeTruthy();
    show!.click();
    expect(document.activeElement).toBe(name);
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("reorders a column by pointer drag as well as the arrow buttons", () => {
    const project = makeProject();
    store.setProject(project, null);
    const done = openScheduleBuilder();
    const rows = [...document.querySelectorAll<HTMLElement>(".schedules-builder-column")];
    expect(rows.length).toBeGreaterThan(2);
    const labels = (): string[] =>
      [...document.querySelectorAll<HTMLElement>(".schedules-builder-column-field")].map(
        (node) => node.textContent?.trim() ?? "",
      );
    const before = labels();
    rows.forEach((row, index) => {
      row.getBoundingClientRect = () => rect(index * 30, 0, 300, 30);
    });
    const list = document.querySelector<HTMLElement>(".schedules-builder-columns")!;
    list.getBoundingClientRect = () => rect(0, 0, 300, rows.length * 30);
    const handle = rows[0].querySelector<HTMLElement>(".schedules-builder-handle")!;
    dragPointer({ target: handle, x: 10, y: 15 }, { x: 10, y: 75 });
    const after = labels();
    expect(after[2]).toBe(before[0]);
    expect(after.slice(0, 2)).toEqual(before.slice(1, 3));
    button("Close", document.querySelector(".dlg")!)?.click();
    void done;
  });

  it("duplicates and deletes an existing schedule", async () => {
    const project = makeProject();
    schedule(project);
    store.setProject(project, null);
    const duplicateDone = openScheduleBuilder("sched_ui");
    button("More actions")!.click();
    button("Duplicate")!.click();
    expect(project.schedules).toHaveLength(2);
    expect(project.schedules[1].name).toContain("Walls");
    // Duplicating keeps the window open on the original draft.
    expect(document.querySelector(".dlg")).toBeTruthy();
    button("Close", document.querySelector(".dlg")!)!.click();
    await duplicateDone;

    const deleteDone = openScheduleBuilder("sched_ui");
    button("More actions")!.click();
    button("Delete")!.click();
    const confirm = document.querySelector<HTMLElement>(".inline-confirm");
    expect(confirm?.hidden).toBe(false);
    confirm!.querySelector<HTMLButtonElement>(".is-danger")!.click();
    expect(project.schedules).toHaveLength(1);
    // A delete closes the builder because the table is gone.
    expect(document.querySelector(".dlg")).toBeNull();
    await deleteDone;
  });

  it("shows a total with no visible column in the foot line without blocking the save", async () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);
    const done = openScheduleBuilder();
    button("Add total")!.click();

    const totalField = labelled<HTMLSelectElement>("Total field")!;
    const fieldLabel = totalField.selectedOptions[0].textContent!.trim();
    const visible = labelled<HTMLButtonElement>(`Hide the ${fieldLabel} column`)!;
    visible.click();

    expect(document.querySelector(".form-warning")?.textContent ?? "").not.toContain(
      "no visible column",
    );
    const foot = document.querySelector(".schedules-foot-row");
    expect(foot?.textContent).toContain(`${fieldLabel} (`);

    // The total is still a valid definition and the computed number is shown.
    button("Save")!.click();
    expect(project.schedules).toHaveLength(1);
    button("Close", document.querySelector(".dlg")!)!.click();
    await done;
  });

  it("refuses to save a schedule with no visible column", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const done = openScheduleBuilder();
    for (const eye of document.querySelectorAll<HTMLButtonElement>(".schedules-builder-eye")) {
      if (eye.getAttribute("aria-pressed") === "true") eye.click();
    }
    button("Save")!.click();
    expect(project.schedules).toHaveLength(0);
    expect(document.querySelector(".schedules-builder-problem")?.textContent).toContain(
      "Add at least one visible column",
    );
    closeActiveModal();
    await done;
  });
});

describe("takeoff settings in the overflow menu", () => {
  it("opens the hub from the overflow menu", () => {
    const project = makeProject();
    store.setProject(project, null);
    const calls: Array<[string, string | undefined]> = [];
    const { container } = mountPanel({
      openTakeoffSettings: (tab, focusId) => {
        calls.push([tab, focusId]);
      },
    });
    openMoreMenu(container);
    const settings = document.querySelector<HTMLButtonElement>(".schedules-settings")!;
    expect(settings).toBeTruthy();
    settings.click();
    expect(calls).toEqual([["objects", undefined]]);
  });

  it("keeps the settings alias available in a view-only session", () => {
    const project = makeProject();
    store.setProject(project, null);
    store.setReadOnly(true);
    const calls: Array<[string, string | undefined]> = [];
    try {
      const { container } = mountPanel({
        openTakeoffSettings: (tab, focusId) => {
          calls.push([tab, focusId]);
        },
      });
      openMoreMenu(container);
      const settings = document.querySelector<HTMLButtonElement>(".schedules-settings")!;
      expect(settings.disabled).toBe(false);
      expect(settings.title).toBe("Takeoff settings");
      settings.click();
      expect(calls).toEqual([["objects", undefined]]);
    } finally {
      store.setReadOnly(false);
    }
  });
});

describe("summary tab state", () => {
  it("toggles without touching the project", () => {
    const project = makeProject();
    store.setProject(project, null);
    expect(isSummaryOpen()).toBe(false);
    setSummaryOpen(true);
    expect(isSummaryOpen()).toBe(true);
    expect(project.schedules).toHaveLength(0);
  });
});
