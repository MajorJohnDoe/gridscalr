// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { computeSchedule, computeSummary } from "../src/features/schedules";
import type { ScheduleDefinition } from "../src/model/types";
import { createSpace, emptySpaceDraft, spaceArea, spaceMeasurements } from "../src/features/spaces";
import { buildLayerHierarchy } from "../src/model/layerHierarchy";
import {
  addItem,
  createProject,
  defaultDocument,
  itemIsVisible,
  layersForKind,
} from "../src/model/layers";
import { calculateQuantities, calculateQuantitiesByPage } from "../src/model/quantity";
import { isCountedInTakeoff } from "../src/model/takeoff";
import type { MarkupItem, Project } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  const floor = project.categories.find((entry) => entry.name === "Floor")!;
  floor.wastePercent = 100;
  floor.roundingStep = 0;
  const door = project.countTypes.find((entry) => entry.id === "door")!;
  door.summaryRole = "door";
  return project;
}

function floorId(project: Project): string {
  return project.categories.find((entry) => entry.name === "Floor")!.id;
}

function measureLayer(project: Project) {
  return layersForKind(project, "measure")[0];
}

let counter = 0;
function item(
  project: Project,
  overrides: Partial<MarkupItem> & Pick<MarkupItem, "kind">,
): MarkupItem {
  counter += 1;
  const created: MarkupItem = {
    id: `item_excl_${counter}`,
    pageId: pageIdFor(1),
    points: [
      { x: 10, y: 10 },
      { x: 110, y: 10 },
      { x: 110, y: 110 },
      { x: 10, y: 110 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { ...SCALE },
    categoryId: floorId(project),
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
  addItem(project, measureLayer(project).id, created);
  return created;
}

function length(project: Project, excluded = false, meters = 1): MarkupItem {
  return item(project, {
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: meters * 100, y: 0 },
    ],
    ...(excluded ? { excludedFromTakeoff: true } : {}),
  });
}

function area(project: Project, excluded = false, extra: Partial<MarkupItem> = {}): MarkupItem {
  return item(project, {
    kind: "area",
    ...(excluded ? { excludedFromTakeoff: true } : {}),
    ...extra,
  });
}

function count(project: Project, excluded = false, quantity = 2): MarkupItem {
  return item(project, {
    kind: "count",
    points: [{ x: 40, y: 40 }],
    scale: null,
    countType: "door",
    countQuantity: quantity,
    ...(excluded ? { excludedFromTakeoff: true } : {}),
  });
}

describe("takeoff inclusion predicate", () => {
  it("counts missing and false, and excludes only explicit true", () => {
    expect(isCountedInTakeoff({})).toBe(true);
    expect(isCountedInTakeoff({ excludedFromTakeoff: false })).toBe(true);
    expect(isCountedInTakeoff({ excludedFromTakeoff: true })).toBe(false);
  });
});

describe("excluded items in quantity derivation", () => {
  it("keeps excluded items out of quantities and order quantities but in the project", () => {
    const project = makeProject();
    const countedLength = length(project, false, 1);
    const excludedLength = length(project, true, 2);
    const countedArea = area(project);
    const excludedArea = area(project, true);
    const countedCount = count(project, false, 2);
    const excludedCount = count(project, true, 3);

    const summary = calculateQuantities(project, { page: "all" });
    expect(summary.takeoffExcluded).toBe(3);
    expect(summary.hiddenExcluded).toBe(0);
    const byType = new Map(summary.rows.map((row) => [row.type, row]));
    expect(byType.get("length")?.gross).toBe(1);
    expect(byType.get("area")?.gross).toBe(1);
    // Floor waste is 100 %, so the counted 1 m² orders 2 m²; the excluded
    // square metre must not appear in the order either.
    expect(byType.get("area")?.orderQuantity).toBe(2);
    expect(byType.get("count")?.gross).toBe(2);
    // The same 100 % floor waste applies to the counted pieces (2 -> 4);
    // the excluded 3 pieces contribute nothing.
    expect(byType.get("count")?.orderQuantity).toBe(4);

    const byPage = calculateQuantitiesByPage(project);
    expect(byPage.takeoffExcluded).toBe(3);
    expect(byPage.pages[0].totals.find((entry) => entry.type === "count")?.gross).toBe(2);

    // Exclusion is not visibility or locking: the items are still there,
    // still visible, and still hit-test/render data-wise.
    const hierarchy = buildLayerHierarchy(project.layers);
    const layer = measureLayer(project);
    for (const excluded of [excludedLength, excludedArea, excludedCount]) {
      expect(layer.items).toContain(excluded);
      expect(itemIsVisible(excluded, layer, hierarchy)).toBe(true);
      expect(excluded.excludedFromTakeoff).toBe(true);
    }
    expect(layer.items).toContain(countedLength);
    expect(layer.items).toContain(countedArea);
    expect(layer.items).toContain(countedCount);
  });
});

describe("excluded items in schedules and summary cards", () => {
  function definition(overrides: Partial<ScheduleDefinition> = {}): ScheduleDefinition {
    return {
      id: "sched_excl_test",
      name: "Exclusion test",
      source: "measurements",
      rowMode: "items",
      columns: [
        { id: "c_id", field: "id", visible: true },
        { id: "c_value", field: "value", visible: true },
      ],
      filters: {},
      createdAt: NOW,
      updatedAt: NOW,
      ...overrides,
    };
  }

  it("omits excluded measurement and count rows from schedule tables", () => {
    const project = makeProject();
    const countedLength = length(project, false, 1);
    const excludedLength = length(project, true, 2);
    const countedCount = count(project, false, 2);
    const excludedCount = count(project, true, 3);

    const all = computeSchedule(project, definition());
    const ids = all.rows.map((row) => row.entityId);
    expect(ids).toContain(countedLength.id);
    expect(ids).toContain(countedCount.id);
    expect(ids).not.toContain(excludedLength.id);
    expect(ids).not.toContain(excludedCount.id);

    const doors = computeSchedule(project, definition({ filters: { countTypes: ["door"] } }));
    expect(doors.rows.map((row) => row.entityId)).toEqual([countedCount.id]);
  });

  it("omits excluded items from the summary door card and table pieces", () => {
    const project = makeProject();
    count(project, false, 2);
    count(project, true, 3);
    const summary = computeSummary(project);
    expect(summary.cards.find((card) => card.id === "doors")?.value).toBe(2);
    expect(summary.table.totals.pieces).toBe(2);
  });
});

describe("excluded items in derived space area", () => {
  it("does not let an excluded linked area contribute, add or subtract", () => {
    const project = makeProject();
    const room = createSpace(project, {
      ...emptySpaceDraft([]),
      name: "Office Q",
      kind: "room",
    }).space!;
    const counted = area(project, false, { spaceId: room.id });
    const excludedSubtract = area(project, true, { spaceId: room.id, areaMode: "subtract" });

    const links = spaceMeasurements(project).get(room.id) ?? [];
    expect(links).toHaveLength(2);
    expect(links.find((link) => link.itemId === excludedSubtract.id)?.countedInTakeoff).toBe(false);
    expect(links.find((link) => link.itemId === counted.id)?.countedInTakeoff).toBe(true);

    const derived = spaceArea(room, links);
    expect(derived.areaM2).toBeCloseTo(1, 6);
    expect(derived.measurementCount).toBe(1);
    expect(derived.excludedCount).toBe(1);
    expect(derived.warning).toBeNull();
  });

  it("reports an excluded-only link set as missing with its own warning", () => {
    const project = makeProject();
    const room = createSpace(project, {
      ...emptySpaceDraft([]),
      name: "Store Q",
      kind: "room",
    }).space!;
    area(project, true, { spaceId: room.id });

    const derived = spaceArea(room, spaceMeasurements(project).get(room.id) ?? []);
    expect(derived.areaM2).toBeNull();
    expect(derived.source).toBe("missing");
    expect(derived.warning).toBe("excludedOnly");
    expect(derived.excludedCount).toBe(1);
    expect(derived.measurementCount).toBe(0);
  });
});
