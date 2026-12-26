// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  computeSchedule,
  DOCK_PREVIEW_ROW_LIMIT,
  openScheduleBuilder,
  panelTable,
  renderSummaryPanel,
  scheduleDisplayEntries,
  setSummaryOpen,
  setSummarySelectedScheduleId,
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
import { addCategory } from "../src/model/categories";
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
  setSummarySelectedScheduleId(null);
  setSummaryOpen(false);
});

afterEach(() => {
  closeActiveModal();
  document.body.replaceChildren();
});

describe("summary panel compact dock", () => {
  it("shows the four KPI cards and notes without Configure controls", () => {
    const project = makeProject();
    const room = space(project, "Kitchen");
    areaItem(project, room.id);
    space(project, "Missing");
    lengthItem(project, { label: "Wall A" });
    store.setProject(project, null);

    const { container } = mountPanel();
    expect(container.querySelector(".schedules-panel")).toBeTruthy();
    expect(container.querySelector(".schedules-dock-header h2")?.textContent).toBe(
      t("schedules.title"),
    );
    expect(
      container.querySelector(".schedules-card-rooms .schedules-card-value")?.textContent,
    ).toBe("2");
    expect(container.querySelector(".schedules-card-area .schedules-card-value")?.textContent).toBe(
      "1",
    );
    expect(
      container.querySelector(".schedules-card-wallLength .schedules-card-value")?.textContent,
    ).toBe("0");
    expect(
      container.querySelector(".schedules-card-doors .schedules-card-value")?.textContent,
    ).toBe("0");
    expect(
      container.querySelector(".schedules-card-wallLength .schedules-card-note")?.textContent,
    ).toContain("No category is set as a wall");
    expect(
      container.querySelector(".schedules-card-area .schedules-card-note")?.textContent,
    ).toContain("1");
    expect(container.querySelector(".schedules-card-configure")).toBeNull();
    expect(container.querySelector(".schedules-card-trace")).toBeNull();
  });

  it("opens Definitions · Objects from the gear and the workspace from the primary button", () => {
    const project = makeProject();
    store.setProject(project, null);
    const settings: Array<[string, string | undefined]> = [];
    let workspaceOpens = 0;
    const { container } = mountPanel({
      openTakeoffSettings: (tab, focusId) => {
        settings.push([tab, focusId]);
      },
      openTakeoffDialog: () => {
        workspaceOpens += 1;
      },
    });
    const gear = container.querySelector<HTMLButtonElement>(".schedules-dock-settings")!;
    expect(gear).toBeTruthy();
    expect(gear.title).toBe(t("schedules.dock.settings"));
    expect(gear.getAttribute("aria-label")).toBe(t("schedules.dock.settings"));
    expect(gear.innerHTML).toContain("<svg");
    gear.click();
    expect(settings).toEqual([["objects", undefined]]);

    const open = container.querySelector<HTMLButtonElement>(".schedules-takeoff-workspace")!;
    expect(open).toBeTruthy();
    expect(open.textContent?.trim()).toBe(t("schedules.dock.open"));
    expect(open.title).toBe(t("schedules.dock.openTitle"));
    expect(open.classList.contains("btn-primary")).toBe(true);
    open.click();
    expect(workspaceOpens).toBe(1);
  });

  it("lists only saved schedules, defaults to the first and switches session-only", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    lengthItem(project, { label: "Wall B", page: 2 });
    schedule(project, { id: "sched_first", name: "Walls" });
    schedule(project, {
      id: "sched_second",
      name: "Floors",
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c2", field: "unit", visible: true },
      ],
    });
    store.setProject(project, null);
    const before = JSON.stringify(store.project);
    const revision = store.revision;
    const { container, paint } = mountPanel();

    const picker = container.querySelector<HTMLSelectElement>(".schedules-schedule-select")!;
    expect(picker.dataset.summaryFocus).toBe("picker");
    expect(picker.getAttribute("aria-label")).toBe(t("schedules.pickerAria"));
    expect([...picker.options].map((entry) => entry.value)).toEqual([
      "sched_first",
      "sched_second",
    ]);
    expect([...picker.options].map((entry) => entry.textContent)).toEqual(["Walls", "Floors"]);
    expect(picker.value).toBe("sched_first");
    expect(container.textContent).not.toContain(t("schedules.builtInTable"));
    expect(container.querySelector(".schedules-built-in")).toBeNull();

    setValue(picker, "sched_second");
    expect(container.querySelector<HTMLSelectElement>(".schedules-schedule-select")?.value).toBe(
      "sched_second",
    );
    expect(container.querySelector(".schedules-table thead")?.textContent).not.toContain("Value");
    expect(container.querySelector(".schedules-dock-hint")?.textContent).toBe(
      t("schedules.dock.hint"),
    );

    // Switching in the dock is session selection only.
    expect(JSON.stringify(store.project)).toBe(before);
    expect(store.revision).toBe(revision);
    expect(store.dirty).toBe(false);
    expect(store.canUndo).toBe(false);
    paint();
  });

  it("shows a disabled selector and a limited built-in preview with no saved schedules", () => {
    const project = makeProject();
    for (let index = 0; index < 8; index += 1) {
      const category = addCategory(project, `Zone ${index + 1}`)!;
      lengthItem(project, { label: `Wall ${index + 1}`, categoryId: category.id });
    }
    store.setProject(project, null);
    const { container } = mountPanel();

    const picker = container.querySelector<HTMLSelectElement>(".schedules-schedule-select")!;
    expect(picker.disabled).toBe(true);
    expect([...picker.options].map((entry) => entry.textContent)).toEqual([
      t("schedules.dock.noSchedules"),
    ]);
    const rows = [...container.querySelectorAll(".schedules-built-in tbody tr")];
    expect(rows).toHaveLength(DOCK_PREVIEW_ROW_LIMIT);
    expect(container.querySelector(".schedules-built-in tbody")?.children).toHaveLength(
      DOCK_PREVIEW_ROW_LIMIT,
    );
    expect(container.querySelector(".schedules-dock-limit")?.textContent).toBe(
      t("schedules.dock.limited", { shown: DOCK_PREVIEW_ROW_LIMIT, total: 8 }),
    );
    expect(container.querySelector(".schedules-dock-hint")?.textContent).toBe(
      t("schedules.dock.previewHint"),
    );
    expect(container.querySelector(".schedules-card-configure")).toBeNull();
    expect(container.querySelector(".schedules-more")).toBeNull();
    expect(container.querySelector(".schedules-new-schedule")).toBeNull();
    expect(container.querySelector(".schedules-place")).toBeNull();
    expect(container.querySelector(".schedules-chips")).toBeNull();
    expect(container.querySelector(".schedules-preview")).toBeNull();
  });

  it("shows the shared read-only empty state for an empty built-in preview", () => {
    const project = makeProject();
    store.setProject(project, null);
    const { container } = mountPanel();
    expect(container.querySelector(".schedules-empty-title")?.textContent).toBe(
      t("schedules.empty"),
    );
    expect(container.querySelector(".schedules-empty button")).toBeNull();
    expect(container.querySelector(".schedules-dock-hint")?.textContent).toBe(
      t("schedules.dock.previewHint"),
    );
  });

  it("renders a limited read-only preview table with no dock editing controls", () => {
    const project = makeProject();
    for (let index = 0; index < 8; index += 1) {
      lengthItem(project, { label: `Wall ${index + 1}` });
    }
    schedule(project);
    store.setProject(project, null);
    const { container } = mountPanel();

    const rows = [
      ...container.querySelectorAll<HTMLElement>(".schedules-dock-table tbody tr.schedules-row"),
    ];
    expect(rows).toHaveLength(DOCK_PREVIEW_ROW_LIMIT);
    expect(container.querySelector(".schedules-dock-limit")?.textContent).toBe(
      t("schedules.dock.limited", { shown: DOCK_PREVIEW_ROW_LIMIT, total: 8 }),
    );
    expect(container.querySelector(".schedules-table-wrap.schedules-dock-table-wrap")).toBeTruthy();
    expect(container.querySelector(".schedules-row-link")).toBeNull();
    expect(container.querySelectorAll(".schedules-dock-table button")).toHaveLength(0);
    expect(rows[0].querySelector("button, a")).toBeNull();
    for (const row of rows) {
      expect(row.classList.contains("is-interactive")).toBe(false);
      expect(row.getAttribute("tabindex")).toBeNull();
      expect(row.getAttribute("aria-selected")).toBeNull();
      expect(row.dataset.rowId).toBeUndefined();
    }
    expect(container.querySelector(".schedules-dock-hint")?.textContent).toBe(
      t("schedules.dock.hint"),
    );
    for (const selector of [
      ".schedules-more",
      ".schedules-new-schedule",
      ".schedules-place",
      ".schedules-chips",
      ".schedules-preview",
      ".schedules-action-reason",
      ".schedules-new-job",
      ".schedules-save-template",
      ".schedules-card-configure",
      ".schedules-foot",
    ]) {
      expect(container.querySelector(selector), selector).toBeNull();
    }
  });

  it("shows the read-only empty state when a saved schedule has no rows", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project, { filters: { itemKinds: ["count"] } });
    store.setProject(project, null);
    const { container } = mountPanel();
    expect(container.querySelector(".schedules-empty-title")?.textContent).toBe(
      t("schedules.empty"),
    );
    expect(container.querySelector(".schedules-empty button")).toBeNull();
    expect(container.querySelector(".schedules-table")).toBeNull();
    expect(container.querySelector(".schedules-dock-hint")?.textContent).toBe(
      t("schedules.dock.hint"),
    );
  });

  it("omits the Category column in category grouping with plain read-only group rows", () => {
    const project = makeProject();
    const wall = project.categories.find((category) => category.name === "Wall")!;
    const floor = project.categories.find((category) => category.name === "Floor")!;
    lengthItem(project, { label: "Wall A", meters: 2, categoryId: wall.id });
    areaItem(project, undefined, floor.id);
    schedule(project, {
      groupBy: "category",
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c2", field: "category", visible: true },
        { id: "c3", field: "value", visible: true, format: "unit" },
        { id: "c4", field: "unit", visible: true },
      ],
    });
    store.setProject(project, null);
    const { container } = mountPanel();

    const heads = [...container.querySelectorAll(".schedules-dock-table thead th")].map(
      (node) => node.textContent?.trim() ?? "",
    );
    expect(heads).not.toContain(t("schedules.field.category"));
    expect(container.querySelectorAll(".schedules-group-row").length).toBeGreaterThan(0);
    expect(container.querySelector(".schedules-group-toggle")).toBeNull();
    expect(container.querySelector(".schedules-group-row button")).toBeNull();
  });

  it("keeps navigation and the selector usable in view-only without project writes", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project, { id: "sched_first", name: "Walls" });
    schedule(project, { id: "sched_second", name: "Floors" });
    store.setProject(project, null);
    store.setReadOnly(true);
    try {
      const before = JSON.stringify(store.project);
      const revision = store.revision;
      const settings: string[] = [];
      let workspaceOpens = 0;
      const { container } = mountPanel({
        openTakeoffSettings: (tab) => {
          settings.push(tab);
        },
        openTakeoffDialog: () => {
          workspaceOpens += 1;
        },
      });
      const gear = container.querySelector<HTMLButtonElement>(".schedules-dock-settings")!;
      const open = container.querySelector<HTMLButtonElement>(".schedules-takeoff-workspace")!;
      const picker = container.querySelector<HTMLSelectElement>(".schedules-schedule-select")!;
      expect(gear.disabled).toBe(false);
      expect(open.disabled).toBe(false);
      expect(picker.disabled).toBe(false);
      gear.click();
      open.click();
      setValue(picker, "sched_second");
      expect(settings).toEqual(["objects"]);
      expect(workspaceOpens).toBe(1);
      expect(container.querySelector(".schedules-card-configure")).toBeNull();
      expect(JSON.stringify(store.project)).toBe(before);
      expect(store.revision).toBe(revision);
      expect(store.dirty).toBe(false);
      expect(store.canUndo).toBe(false);
    } finally {
      store.setReadOnly(false);
    }
  });

  it("excludes hidden items and hidden layers from the preview table", () => {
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
    const bodyText = container.querySelector(".schedules-dock-table tbody")?.textContent ?? "";
    expect(bodyText).toContain("Visible");
    expect(bodyText).not.toContain("Hidden");
    expect(bodyText).not.toContain("Layered");
  });
});

describe("live panel table", () => {
  function renderLiveTable(project: Project, scheduleId: string): HTMLElement {
    const entry = project.schedules.find((candidate) => candidate.id === scheduleId)!;
    const result = computeSchedule(project, entry);
    const container = document.createElement("div");
    container.append(
      panelTable({
        columns: result.columns,
        entries: scheduleDisplayEntries(result),
        totals: result.totals,
        rows: result.rows,
        caption: entry.name,
      }),
    );
    return container;
  }

  it("shows a total with no visible column in the panel table foot line", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project, {
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c3", field: "unit", visible: true },
      ],
      totals: [{ field: "value", op: "sum" }],
    });

    const container = renderLiveTable(project, "sched_ui");
    const foot = container.querySelector(".schedules-foot-row");
    expect(foot?.textContent).toContain("Value (Sum): 1");
    const row = container.querySelector<HTMLElement>(".schedules-row")!;
    expect(row.classList.contains("is-interactive")).toBe(false);
    expect(row.getAttribute("tabindex")).toBeNull();
    expect(row.getAttribute("aria-selected")).toBeNull();
    expect(container.querySelector(".schedules-row-link")).toBeNull();
  });

  it("keeps a total on the first visible column in the panel table foot line", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project, {
      columns: [
        { id: "c1", field: "value", visible: true, format: "unit" },
        { id: "c2", field: "label", visible: true },
      ],
      totals: [{ field: "value", op: "sum" }],
    });

    const container = renderLiveTable(project, "sched_ui");
    const foot = container.querySelector(".schedules-foot-row");
    expect(foot?.textContent).toContain("Value (Sum): 1");
    expect(container.querySelector(".schedules-total-row")?.textContent).not.toContain(
      "Value (Sum)",
    );
  });

  it("keeps a second total on the same field in the panel table foot line", () => {
    const project = makeProject();
    lengthItem(project, { label: "Wall A" });
    schedule(project, {
      totals: [
        { field: "value", op: "sum" },
        { field: "value", op: "avg" },
      ],
    });

    const container = renderLiveTable(project, "sched_ui");
    expect(container.querySelector(".schedules-total-row")?.textContent).toContain("1");
    const foot = container.querySelector(".schedules-foot-row");
    expect(foot?.textContent).toContain("Value (Average): 1");
  });

  it("splits mixed-unit totals per unit in the panel table footer", () => {
    const project = makeProject();
    const wall = project.categories.find((category) => category.name === "Wall")!;
    const floor = project.categories.find((category) => category.name === "Floor")!;
    lengthItem(project, { label: "Wall A", meters: 2, categoryId: wall.id });
    areaItem(project, undefined, floor.id);
    schedule(project, { totals: [{ field: "value", op: "sum" }] });

    const container = renderLiveTable(project, "sched_ui");
    const totalRows = [
      ...container.querySelectorAll(".schedules-table tfoot .schedules-total-row"),
    ];
    expect(totalRows).toHaveLength(2);
    const texts = totalRows.map((row) => row.textContent ?? "");
    expect(texts.join(" ")).toContain("Total · m");
    expect(texts.join(" ")).toContain("Total · m2");
    expect(texts.join(" ")).toContain("2 m");
    expect(texts.join(" ")).toContain("1 m2");
    expect(texts.join(" ")).not.toContain("3");
    expect(container.querySelector(".schedules-table .is-mixed")).toBeNull();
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
    const previewRows = [
      ...preview!.querySelectorAll<HTMLElement>(".schedules-preview-table tbody .schedules-row"),
    ];
    expect(previewRows.length).toBeGreaterThan(0);
    for (const row of previewRows) {
      expect(row.classList.contains("is-interactive")).toBe(false);
      expect(row.getAttribute("tabindex")).toBeNull();
      expect(row.getAttribute("aria-selected")).toBeNull();
      expect(row.dataset.rowId).toBeUndefined();
      expect(row.querySelector("button, a")).toBeNull();
    }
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
