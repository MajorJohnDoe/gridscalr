// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  createSchedule,
  openPlacementDialog,
  resolvePlacementWidthMm,
  standardScheduleDraft,
  traceQuantity,
} from "../src/features/schedules";
import { openTakeoffDialog } from "../src/features/takeoffDialog";
import { applyFieldSetDefaults } from "../src/features/fields";
import {
  appendSpaceSuggestionChip,
  createSpace,
  emptySpaceDraft,
  linkMeasurement,
  suggestedSpaceForItem,
  suggestedSpaceForPoint,
} from "../src/features/spaces";
import { createItemInStore } from "../src/canvas/pointer/itemFactory";
import { closeActiveModal } from "../src/ui/dialogs";
import { store } from "../src/state/store";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { calculateQuantities } from "../src/model/quantity";
import type { MarkupItem, Project, ScheduleDefinition } from "../src/model/types";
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
  const floor = project.categories.find((entry) => entry.name === "Floor")!;
  floor.wastePercent = 5;
  floor.roundingStep = 2.5;
  project.countTypes.find((entry) => entry.id === "door")!.summaryRole = "door";
  return project;
}

function measureLayer(project: Project) {
  return layersForKind(project, "measure")[0];
}

function floorId(project: Project): string {
  return project.categories.find((entry) => entry.name === "Floor")!.id;
}

let counter = 0;
function add(
  project: Project,
  overrides: Partial<MarkupItem> & Pick<MarkupItem, "kind">,
): MarkupItem {
  counter += 1;
  const item: MarkupItem = {
    id: `item_trace_${counter}`,
    pageId: pageIdFor(1),
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 100 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { ...SCALE },
    categoryId: floorId(project),
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
  addItem(project, measureLayer(project).id, item);
  return item;
}

function areaItem(
  project: Project,
  width: number,
  height: number,
  overrides: Partial<MarkupItem> = {},
): MarkupItem {
  return add(project, {
    kind: "area",
    points: [
      { x: 0, y: 0 },
      { x: width, y: height },
    ],
    areaShape: "rectangle",
    room: "Office",
    ...overrides,
  });
}

function doorItem(project: Project, overrides: Partial<MarkupItem> = {}): MarkupItem {
  return add(project, {
    kind: "count",
    points: [{ x: 40, y: 40 }],
    scale: null,
    countType: "door",
    countQuantity: 7,
    categoryId: undefined,
    ...overrides,
  });
}

afterEach(() => {
  closeActiveModal();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) child.remove();
  store.closeProject();
  store.setReadOnly(false);
});

describe("traceQuantity order breakdown", () => {
  it("breaks an order row into gross, deduction, net, waste and rounded order", () => {
    const project = makeProject();
    const gross = areaItem(project, 4870, 100); // 48.70 m²
    const deduction = areaItem(project, 200, 100, { areaMode: "subtract" }); // 2.00 m²

    const summary = calculateQuantities(project, { page: "all" });
    const row = summary.rows.find((entry) => entry.type === "area")!;
    expect(row).toBeTruthy();
    expect(row.net).toBeCloseTo(46.7, 6);
    expect(row.orderQuantity).toBeCloseTo(50, 6);

    const trace = traceQuantity(project, {
      kind: "orderRow",
      row,
      filters: { page: "all" },
    });
    expect(trace.included.map((ref) => ref.itemId).sort()).toEqual([gross.id, deduction.id].sort());
    expect(trace.breakdown?.gross).toBeCloseTo(48.7, 6);
    expect(trace.breakdown?.deduction).toBeCloseTo(2, 6);
    expect(trace.breakdown?.net).toBeCloseTo(46.7, 6);
    expect(trace.breakdown?.wastePct).toBe(5);
    expect(trace.breakdown?.roundingStep).toBe(2.5);
    expect(trace.breakdown?.order).toBeCloseTo(50, 6);
  });

  it("classifies a clamped deduction after inclusion, once per item", () => {
    const project = makeProject();
    areaItem(project, 100, 100); // 1 m² gross in Office
    const subtract = areaItem(project, 300, 100, { areaMode: "subtract" }); // 3 m² deduction

    const row = calculateQuantities(project, { page: "all" }).rows.find(
      (entry) => entry.type === "area",
    )!;
    expect(row.clamped).toBe(true);
    expect(row.net).toBe(0);

    const trace = traceQuantity(project, { kind: "orderRow", row, filters: { page: "all" } });
    const clamp = trace.excluded.find((group) => group.reason === "clamped")!;
    expect(clamp.entityIds).toEqual([subtract.id]);
    // The subtract area still fed the row, so it is also included.
    expect(trace.included.map((ref) => ref.itemId)).toContain(subtract.id);
    expect(trace.breakdown?.net).toBe(0);
  });
});

describe("traceQuantity reason precedence", () => {
  it("puts hidden above excluded above filtered above missing scale", () => {
    const project = makeProject();
    // Hidden AND excluded AND (for the row) filtered by page: hidden wins.
    const hiddenExcluded = doorItem(project, {
      id: "item_hidden_excluded_door",
      visible: false,
      excludedFromTakeoff: true,
      pageId: pageIdFor(2),
    });
    const excludedOnly = doorItem(project, {
      id: "item_excluded_door",
      excludedFromTakeoff: true,
    });
    const counted = doorItem(project, { id: "item_counted_door" });
    const otherPage = doorItem(project, {
      id: "item_other_page_door",
      pageId: pageIdFor(2),
    });

    const cardTrace = traceQuantity(project, { kind: "card", cardId: "doors" });
    expect(cardTrace.includedEntityIds).toContain(counted.id);
    expect(cardTrace.includedEntityIds).toContain(otherPage.id);
    const byReason = new Map(cardTrace.excluded.map((group) => [group.reason, group.entityIds]));
    expect(byReason.get("hidden")).toEqual([hiddenExcluded.id]);
    expect(byReason.get("excluded")).toEqual([excludedOnly.id]);
    // Precedence order is the group order.
    expect(cardTrace.excluded.map((group) => group.reason)).toEqual(["hidden", "excluded"]);

    // The same items under a page-1 quantity filter: the other-page door is
    // filtered, the hidden one stays hidden (not filtered).
    const summary = calculateQuantities(project, { page: pageIdFor(1) });
    const row = summary.rows.find((entry) => entry.type === "count")!;
    const rowTrace = traceQuantity(project, {
      kind: "orderRow",
      row,
      filters: { page: pageIdFor(1) },
    });
    const rowByReason = new Map(rowTrace.excluded.map((group) => [group.reason, group.entityIds]));
    expect(rowByReason.get("hidden")).toEqual([hiddenExcluded.id]);
    expect(rowByReason.get("excluded")).toEqual([excludedOnly.id]);
    expect(rowByReason.get("filtered")).toEqual([otherPage.id]);
  });

  it("reports a missing page scale below the filters", () => {
    const project = makeProject();
    const unscaled = areaItem(project, 100, 100, { id: "item_unscaled_area", scale: null });
    const scaled = areaItem(project, 100, 100, { id: "item_scaled_area" });
    const summary = calculateQuantities(project, { page: "all" });
    const row = summary.rows.find((entry) => entry.type === "area")!;
    const trace = traceQuantity(project, { kind: "orderRow", row, filters: { page: "all" } });
    expect(trace.includedEntityIds).toEqual([scaled.id]);
    expect(trace.excluded.find((group) => group.reason === "missingScale")?.entityIds).toEqual([
      unscaled.id,
    ]);
  });

  it("reports a card with no feeding role as missingSource with no items", () => {
    const project = makeProject();
    for (const type of project.countTypes) delete type.summaryRole;
    doorItem(project);
    const trace = traceQuantity(project, { kind: "card", cardId: "doors" });
    expect(trace.roleMissing).toBe(true);
    expect(trace.includedEntityIds).toEqual([]);
    const group = trace.excluded.find((entry) => entry.reason === "missingSource")!;
    expect(group.entityIds).toEqual([]);
    expect(group.refs).toEqual([]);
  });

  it("traces a schedule table through the same filter predicates as its rows", () => {
    const project = makeProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const floorArea = areaItem(project, 100, 100, { id: "item_floor_area" });
    const wallLength = add(project, {
      kind: "length",
      id: "item_wall_length",
      categoryId: wall.id,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    });
    const definition: ScheduleDefinition = {
      id: "sched_trace",
      name: "Trace test",
      source: "measurements",
      rowMode: "items",
      columns: [{ id: "c1", field: "id", visible: true }],
      filters: { categoryIds: [floorId(project)] },
      createdAt: NOW,
      updatedAt: NOW,
    };
    const trace = traceQuantity(project, { kind: "schedule", definition });
    expect(trace.includedEntityIds).toEqual([floorArea.id]);
    expect(trace.excluded.find((group) => group.reason === "filtered")?.entityIds).toContain(
      wallLength.id,
    );
  });
});

describe("trace click in the takeoff dialog", () => {
  it("selects the counted sources as session state and restores excluded ones in one undo", () => {
    const project = makeProject();
    const first = doorItem(project, { id: "item_door_a" });
    const second = doorItem(project, { id: "item_door_b" });
    const excluded = doorItem(project, { id: "item_door_excluded", excludedFromTakeoff: true });
    store.setProject(project, null);
    const shownExcluded = { called: 0 };
    void openTakeoffDialog({
      onShowTakeoffExcluded: () => {
        shownExcluded.called += 1;
      },
    });
    const modal = document.querySelector<HTMLElement>(".takeoff-dialog-window")!;
    expect(modal).toBeTruthy();
    expect(modal).toBeTruthy();
    const revision = store.revision;
    const button = [...modal.querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.getAttribute("aria-label") === "14 pcs — trace sources for Doors",
    );
    expect(button).toBeTruthy();
    button!.click();

    expect(store.revision).toBe(revision);
    expect(store.dirty).toBe(false);
    expect(store.ui.selection.map((ref) => ref.itemId).sort()).toEqual(
      [first.id, second.id].sort(),
    );
    const region = modal.querySelector<HTMLElement>(".takeoff-trace-region")!;
    expect(region.hidden).toBe(false);
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(region.textContent).toContain("2 measurements counted");
    expect(region.textContent).toContain("Outside takeoff");
    expect(region.textContent).toContain("1 measurement");

    const restore = [...region.querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.textContent?.trim() === "Put back in takeoff",
    )!;
    restore.click();
    expect(
      store.project!.layers.flatMap((layer) => layer.items).find((item) => item.id === excluded.id)
        ?.excludedFromTakeoff,
    ).toBeUndefined();
    store.undo();
    expect(
      store.project!.layers.flatMap((layer) => layer.items).find((item) => item.id === excluded.id)
        ?.excludedFromTakeoff,
    ).toBe(true);
    expect(shownExcluded.called).toBe(0);
  });
});

describe("one-click place prefill", () => {
  it("resolves the stored table width and falls back to the dialog default", () => {
    const project = makeProject();
    expect(resolvePlacementWidthMm(project)).toBe(200);
    project.settings.quantity.tableWidthMm = 180;
    expect(resolvePlacementWidthMm(project)).toBe(180);
    project.settings.quantity.tableWidthMm = 5000;
    expect(resolvePlacementWidthMm(project)).toBe(2000);
  });

  it("prefills the placement dialog width from the project setting", async () => {
    const project = makeProject();
    project.settings.quantity.tableWidthMm = 180;
    add(project, {
      kind: "length",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    });
    const schedule = createSchedule(project, standardScheduleDraft(project)).schedule!;
    store.setProject(project, null);
    void openPlacementDialog(schedule.id);
    const width = document.querySelector<HTMLInputElement>('input[aria-label="Width (mm)"]')!;
    expect(width).toBeTruthy();
    expect(width.value).toBe("180");
  });
});

describe("room suggestion assist", () => {
  function linkedArea(
    project: Project,
    spaceId: string,
    overrides: Partial<MarkupItem> = {},
  ): MarkupItem {
    return areaItem(project, 1000, 1000, { spaceId, ...overrides });
  }

  it("suggests the room of a strictly-inside linked area, even when locked", () => {
    const project = makeProject();
    const room = createSpace(project, {
      ...emptySpaceDraft([]),
      name: "Office 1",
      kind: "room",
    }).space!;
    linkedArea(project, room.id, { locked: true });
    const suggestion = suggestedSpaceForPoint(project, pageIdFor(1), { x: 500, y: 500 });
    expect(suggestion?.spaceId).toBe(room.id);
    expect(suggestion?.spaceName).toBe("Office 1");
  });

  it("suggests nothing on the boundary, with no hit, when ambiguous, hidden, or explicit", () => {
    const project = makeProject();
    const roomA = createSpace(project, {
      ...emptySpaceDraft([]),
      name: "Room A",
      kind: "room",
    }).space!;
    const roomB = createSpace(project, {
      ...emptySpaceDraft([]),
      name: "Room B",
      kind: "room",
    }).space!;
    linkedArea(project, roomA.id);
    expect(suggestedSpaceForPoint(project, pageIdFor(1), { x: 0, y: 500 })).toBeNull();
    expect(suggestedSpaceForPoint(project, pageIdFor(1), { x: 5000, y: 5000 })).toBeNull();
    expect(
      suggestedSpaceForPoint(
        project,
        pageIdFor(1),
        { x: 500, y: 500 },
        { explicitSpaceId: roomB.id },
      ),
    ).toBeNull();
    linkedArea(project, roomB.id); // same footprint: overlapping rooms
    expect(suggestedSpaceForPoint(project, pageIdFor(1), { x: 500, y: 500 })).toBeNull();
  });

  it("keeps an explicit link and refuses to link a locked area", () => {
    const project = makeProject();
    const room = createSpace(project, {
      ...emptySpaceDraft([]),
      name: "Office 2",
      kind: "room",
    }).space!;
    linkedArea(project, room.id);
    const own = areaItem(project, 100, 100, { spaceId: room.id });
    expect(suggestedSpaceForItem(project, own, { x: 50, y: 50 })).toBeNull();

    const lockedOwn = areaItem(project, 100, 100, { locked: true });
    const result = linkMeasurement(project, room.id, {
      layerId: measureLayer(project).id,
      itemId: lockedOwn.id,
    });
    expect(result.linked).toBe(false);
    expect(result.problem).toBe("measurementLocked");
  });

  it("offers the chip in the inspector surface and links as one undo step", () => {
    const project = makeProject();
    const room = createSpace(project, {
      ...emptySpaceDraft([]),
      name: "Office 3",
      kind: "room",
    }).space!;
    linkedArea(project, room.id);
    const own = areaItem(project, 200, 200);
    store.setProject(project, null);
    const section = document.createElement("div");
    appendSpaceSuggestionChip(section, {
      project: store.project!,
      item: own,
      selection: { layerId: measureLayer(project).id, itemId: own.id },
      locked: false,
    });
    const link = section.querySelector<HTMLButtonElement>(".spaces-suggestion-link")!;
    expect(link.textContent).toContain("Office 3");
    link.click();
    const linked = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((item) => item.id === own.id);
    expect(linked?.spaceId).toBe(room.id);
    store.undo();
    expect(
      store.project!.layers.flatMap((layer) => layer.items).find((item) => item.id === own.id)
        ?.spaceId,
    ).toBeUndefined();
  });
});

describe("field-set defaults at creation", () => {
  function withFieldSet(project: Project): void {
    project.fieldDefinitions.push({
      id: "field_fire",
      key: "fireClass",
      label: "Fire class",
      type: "text",
      scope: "measurement",
      order: 0,
      defaultValue: "EI30",
      appliesTo: { itemKinds: ["count"] },
    });
    project.fieldSets.push({
      id: "set_fire",
      name: "Fire doors",
      scope: "measurement",
      fieldIds: ["field_fire"],
    });
  }

  it("fills empty fields only and never overwrites a typed value", () => {
    const project = makeProject();
    withFieldSet(project);
    const empty = doorItem(project, { id: "item_field_empty" });
    expect(applyFieldSetDefaults(project, empty)).toEqual(["field_fire"]);
    expect(empty.custom?.field_fire).toBe("EI30");

    const typed = doorItem(project, {
      id: "item_field_typed",
      custom: { field_fire: "EI45" },
    });
    expect(applyFieldSetDefaults(project, typed)).toEqual([]);
    expect(typed.custom?.field_fire).toBe("EI45");

    const blank = doorItem(project, { id: "item_field_blank", custom: { field_fire: "" } });
    expect(applyFieldSetDefaults(project, blank)).toEqual(["field_fire"]);
    expect(blank.custom?.field_fire).toBe("EI30");

    const notApplicable = areaItem(project, 100, 100, { id: "item_field_area" });
    expect(applyFieldSetDefaults(project, notApplicable)).toEqual([]);
    expect(notApplicable.custom?.field_fire).toBeUndefined();
  });

  it("fills defaults as part of the single creation undo step", () => {
    const project = makeProject();
    withFieldSet(project);
    store.setProject(project, null);
    const created = createItemInStore("count", [{ x: 10, y: 10 }], {}, pageIdFor(1));
    expect(created).toBeTruthy();
    const item = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((entry) => entry.id === created!.itemId)!;
    expect(item.custom?.field_fire).toBe("EI30");
    store.undo();
    expect(
      store
        .project!.layers.flatMap((layer) => layer.items)
        .some((entry) => entry.id === created!.itemId),
    ).toBe(false);
  });
});
