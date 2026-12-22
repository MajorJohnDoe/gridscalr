// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { computeSummary, renderSummaryPanel, traceQuantity } from "../src/features/schedules";
import type { SummaryPanelHost } from "../src/features/schedules";
import { openTakeoffSettingsDialog } from "../src/features/takeoffSettings";
import { openTakeoffDialog } from "../src/features/takeoffDialog";
import { parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { compareProjectShape, projectShape, validateProject } from "../src/model/integrity";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { closeActiveModal } from "../src/ui/dialogs";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  return project;
}

function categoryId(project: Project, name: string): string {
  return project.categories.find((entry) => entry.name === name)!.id;
}

function measureLayer(project: Project) {
  return layersForKind(project, "measure")[0];
}

let counter = 0;
function add(
  project: Project,
  overrides: Partial<MarkupItem> & Pick<MarkupItem, "kind">,
): MarkupItem {
  counter += 1;
  const item: MarkupItem = {
    id: `item_custom_${counter}`,
    pageId: pageIdFor(1),
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { ...SCALE },
    categoryId: categoryId(project, "Wall"),
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
  addItem(project, measureLayer(project).id, item);
  return item;
}

function lengthItem(
  project: Project,
  points: number,
  overrides: Partial<MarkupItem> = {},
): MarkupItem {
  return add(project, {
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: points, y: 0 },
    ],
    ...overrides,
  });
}

function windowItem(
  project: Project,
  pieces: number,
  overrides: Partial<MarkupItem> = {},
): MarkupItem {
  return add(project, {
    kind: "count",
    points: [{ x: 10, y: 10 }],
    scale: null,
    countType: "window",
    countQuantity: pieces,
    categoryId: undefined,
    ...overrides,
  });
}

function room(
  project: Project,
  id: string,
  name: string,
  extra: Partial<Project["spaces"][number]> = {},
): void {
  project.spaces.push({
    id,
    kind: "room",
    name,
    areaMode: "measured",
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  });
}

function customCard(project: Project, index = 0) {
  return computeSummary(project).customCards[index];
}

afterEach(() => {
  closeActiveModal();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  store.closeProject();
  store.setReadOnly(false);
});

describe("custom summary card compute", () => {
  it("counts a category card's net length, skipping excluded and warning on uncalibrated", () => {
    const project = makeProject();
    const wall = categoryId(project, "Wall");
    lengthItem(project, 100, { categoryId: wall });
    lengthItem(project, 200, { categoryId: wall });
    lengthItem(project, 500, { categoryId: wall, excludedFromTakeoff: true });
    lengthItem(project, 100, { categoryId: wall, scale: null });
    project.customSummaryCards = [
      {
        id: "customcard_wall",
        name: "Walls test",
        kind: "category",
        sourceId: wall,
        visible: true,
      },
    ];

    const card = customCard(project);
    expect(card.value).toBe(3);
    expect(card.unit).toBe("m");
    expect(card.uncalibratedCount).toBe(1);
    expect(card.sourceMissing).toBe(false);
  });

  it("counts a count-type card's pieces, never excluded items", () => {
    const project = makeProject();
    windowItem(project, 2);
    windowItem(project, 3);
    windowItem(project, 9, { excludedFromTakeoff: true });
    add(project, {
      kind: "count",
      points: [{ x: 20, y: 20 }],
      scale: null,
      countType: "door",
      countQuantity: 4,
      categoryId: undefined,
    });
    project.customSummaryCards = [
      {
        id: "customcard_win",
        name: "Windows",
        kind: "countType",
        sourceId: "window",
        visible: true,
      },
    ];

    const card = customCard(project);
    expect(card.value).toBe(5);
    expect(card.text).toBe("5");
    expect(card.unit).toBe("pcs");
  });

  it("counts register rooms and sums derived room areas", () => {
    const project = makeProject();
    room(project, "space_kitchen", "Kitchen");
    room(project, "space_office", "Office", { areaMode: "manual", areaM2: 2.5 });
    room(project, "space_wc", "WC");
    project.spaces.push({
      id: "space_building",
      kind: "building",
      name: "House",
      areaMode: "measured",
      createdAt: NOW,
      updatedAt: NOW,
    });
    add(project, {
      kind: "area",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      areaShape: "rectangle",
      categoryId: categoryId(project, "Floor"),
      spaceId: "space_kitchen",
    });
    project.customSummaryCards = [
      { id: "customcard_rooms", name: "Rooms test", kind: "spaces", visible: true },
      { id: "customcard_area", name: "Room area test", kind: "spaceArea", visible: true },
    ];

    const summary = computeSummary(project);
    expect(summary.customCards[0].value).toBe(3);
    expect(summary.customCards[1].value).toBe(3.5);
    expect(summary.customCards[1].missingCount).toBe(1);
  });

  it("reports zero with sourceMissing for deleted category and count-type sources", () => {
    const project = makeProject();
    windowItem(project, 4);
    project.customSummaryCards = [
      {
        id: "customcard_gone_cat",
        name: "Gone cat",
        kind: "category",
        sourceId: "cat_gone",
        visible: true,
      },
      {
        id: "customcard_gone_type",
        name: "Gone type",
        kind: "countType",
        sourceId: "gone_type",
        visible: true,
      },
      { id: "customcard_no_source", name: "No source", kind: "category", visible: true },
    ];

    const cards = computeSummary(project).customCards;
    expect(cards.map((card) => [card.value, card.sourceMissing])).toEqual([
      [0, true],
      [0, true],
      [0, true],
    ]);
    const codes = validateProject(project).map((issue) => issue.code);
    expect(codes).toContain("missingCustomSummaryCardCategory");
    expect(codes).toContain("missingCustomSummaryCardCountType");
  });
});

describe("custom summary card persistence", () => {
  it("round-trips, repairs duplicate ids and drops invalid kinds", () => {
    const project = makeProject();
    const wall = categoryId(project, "Wall");
    project.customSummaryCards = [
      { id: "customcard_a", name: "  Walls  ", kind: "category", sourceId: wall, visible: true },
      {
        id: "customcard_a",
        name: "Windows",
        kind: "countType",
        sourceId: "window",
        visible: false,
      },
      { id: "customcard_b", name: "Rooms", kind: "bogus" as never, visible: true },
      {
        id: "customcard_c",
        name: "Dangling",
        kind: "category",
        sourceId: "cat_gone",
        visible: true,
      },
    ];

    const { project: parsed, report } = parseProjectWithReport(serializeProject(project));
    expect(parsed.customSummaryCards).toHaveLength(3);
    expect(parsed.customSummaryCards![0]).toEqual({
      id: "customcard_a",
      name: "Walls",
      kind: "category",
      sourceId: wall,
      visible: true,
    });
    expect(parsed.customSummaryCards![1].id).not.toBe("customcard_a");
    expect(parsed.customSummaryCards![1].visible).toBe(false);
    expect(validateProject(parsed).map((issue) => issue.code)).toContain(
      "missingCustomSummaryCardCategory",
    );
    expect(report.repaired).toContainEqual({ code: "repairedCustomSummaryCardId", count: 1 });
    expect(report.dropped).toContainEqual({ code: "droppedCustomSummaryCard", count: 1 });
    expect(projectShape(parsed)).toMatchObject({ customSummaryCards: 3 });
    expect(
      compareProjectShape(parsed, parseProjectWithReport(serializeProject(parsed)).project),
    ).toEqual([]);
  });

  it("ignores custom cards in pre-29 data and reports them dropped", () => {
    const project = makeProject();
    project.customSummaryCards = [
      {
        id: "customcard_a",
        name: "Walls",
        kind: "category",
        sourceId: categoryId(project, "Wall"),
        visible: true,
      },
    ];
    const raw = JSON.parse(serializeProject(project)) as Record<string, unknown>;
    raw.schemaVersion = 28;

    const { project: parsed, report } = parseProjectWithReport(JSON.stringify(raw));
    expect(parsed.customSummaryCards).toBeUndefined();
    expect(report.dropped).toContainEqual({ code: "droppedCustomSummaryCard", count: 1 });
  });
});

describe("custom summary card trace", () => {
  it("traces a count-type card to counted pieces with the excluded reason", () => {
    const project = makeProject();
    const counted = windowItem(project, 2);
    windowItem(project, 9, { excludedFromTakeoff: true });
    project.customSummaryCards = [
      {
        id: "customcard_win",
        name: "Windows",
        kind: "countType",
        sourceId: "window",
        visible: true,
      },
    ];

    const result = traceQuantity(project, { kind: "customCard", cardId: "customcard_win" });
    expect(result.included).toEqual([{ layerId: measureLayer(project).id, itemId: counted.id }]);
    expect(result.breakdown).toMatchObject({ net: 2, order: 2, unit: "pcs" });
    expect(result.excluded).toEqual([
      expect.objectContaining({ reason: "excluded", entityIds: [expect.any(String)] }),
    ]);
  });

  it("traces a category card through the quantity classification", () => {
    const project = makeProject();
    const wall = categoryId(project, "Wall");
    const counted = lengthItem(project, 100, { categoryId: wall });
    lengthItem(project, 100, { categoryId: wall, scale: null });
    lengthItem(project, 100, { categoryId: wall, excludedFromTakeoff: true });
    project.customSummaryCards = [
      { id: "customcard_wall", name: "Walls", kind: "category", sourceId: wall, visible: true },
    ];

    const result = traceQuantity(project, { kind: "customCard", cardId: "customcard_wall" });
    expect(result.included.map((ref) => ref.itemId)).toEqual([counted.id]);
    expect(result.breakdown).toMatchObject({ net: 1, unit: "m" });
    expect(result.excluded.map((group) => group.reason)).toEqual(["excluded", "missingScale"]);
  });
});

function paintSummary(container: HTMLElement): void {
  const host: SummaryPanelHost = {
    navigateToItem: () => undefined,
    goToPage: () => undefined,
    openSpaces: () => undefined,
    refresh: () => undefined,
  };
  container.replaceChildren(renderSummaryPanel(host));
}

describe("custom summary card editor and surfaces", () => {
  it("adds, hides and deletes a key figure as undo steps in both surfaces", () => {
    const project = makeProject();
    windowItem(project, 2);
    store.setProject(project, null);
    const summary = document.createElement("div");
    document.body.append(summary);

    void openTakeoffSettingsDialog({ tab: "cards" });
    const modal = document.querySelector<HTMLElement>(".takeoff-settings-window")!;
    expect(modal).toBeTruthy();
    const name = modal.querySelector<HTMLInputElement>(".takeoff-custom-card-name")!;
    const kind = modal.querySelector<HTMLSelectElement>(".takeoff-custom-card-kind")!;
    const source = modal.querySelector<HTMLSelectElement>(".takeoff-custom-card-source")!;
    const addButton = modal.querySelector<HTMLButtonElement>(".takeoff-custom-card-add")!;

    addButton.click();
    expect(modal.querySelector(".takeoff-custom-card-error")?.textContent).toBe(
      "Give the key figure a name first.",
    );
    expect(store.project!.customSummaryCards ?? []).toHaveLength(0);

    name.value = "Windows total";
    kind.value = "countType";
    kind.dispatchEvent(new Event("change"));
    source.value = "window";
    addButton.click();

    const stored = store.project!.customSummaryCards!;
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      name: "Windows total",
      kind: "countType",
      sourceId: "window",
      visible: true,
    });
    expect(modal.querySelector(`[data-custom-card-id="${stored[0].id}"]`)).toBeTruthy();

    paintSummary(summary);
    const painted = summary.querySelector(".schedules-card-custom-countType");
    expect(painted?.textContent).toContain("Windows total");
    expect(painted?.textContent).toContain("2");

    const toggle = modal.querySelector<HTMLInputElement>(
      '[aria-label="Show the Windows total key figure"]',
    )!;
    toggle.checked = false;
    toggle.dispatchEvent(new Event("change"));
    expect(store.project!.customSummaryCards![0].visible).toBe(false);
    paintSummary(summary);
    expect(summary.querySelector(".schedules-card-custom")).toBeNull();

    store.undo();
    expect(store.project!.customSummaryCards![0].visible).toBe(true);

    const remove = modal.querySelector<HTMLButtonElement>(
      '[aria-label="Delete the key figure Windows total"]',
    )!;
    remove.click();
    const confirmDelete = modal.querySelector<HTMLButtonElement>(
      ".inline-confirm .d-btn.is-danger",
    )!;
    expect(confirmDelete).toBeTruthy();
    confirmDelete.click();
    expect(store.project!.customSummaryCards).toHaveLength(0);
  });

  it("renders in the takeoff workspace overview and traces on value click", () => {
    const project = makeProject();
    const counted = windowItem(project, 2);
    windowItem(project, 9, { excludedFromTakeoff: true });
    project.customSummaryCards = [
      {
        id: "customcard_win",
        name: "Windows total",
        kind: "countType",
        sourceId: "window",
        visible: true,
      },
    ];
    store.setProject(project, null);

    void openTakeoffDialog();
    const modal = document.querySelector<HTMLElement>(".takeoff-dialog-window")!;
    expect(modal).toBeTruthy();
    const card = modal.querySelector(`[data-custom-card-id="customcard_win"]`)!;
    expect(card.textContent).toContain("Windows total");
    const traceButton = card.querySelector<HTMLButtonElement>(".schedules-card-trace")!;
    expect(traceButton).toBeTruthy();
    traceButton.click();

    const region = modal.querySelector(".takeoff-trace-region")!;
    expect(region.textContent).toContain("Windows total");
    expect(region.textContent).toContain("Outside takeoff");
    expect(store.ui.selection.map((ref) => ref.itemId)).toEqual([counted.id]);

    const cardsTab = modal.querySelector<HTMLButtonElement>('.dlg-tab[data-section="cards"]')!;
    cardsTab.click();
    expect(modal.querySelector('[data-custom-card-id="customcard_win"]')).toBeTruthy();
  });
});
