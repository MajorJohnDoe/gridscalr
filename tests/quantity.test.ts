import { describe, expect, it } from "vitest";
import {
  addItem,
  addLayer,
  createProject,
  defaultDocument,
  layersForKind,
  setLayerVisibleOnPage,
} from "../src/model/layers";
import { calculateQuantities, calculateQuantitiesByPage } from "../src/model/quantity";
import { setLanguagePreference } from "../src/i18n";
import type { MarkupItem, Project } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  project.settings.lengthUnit = "m";
  return project;
}

function categoryId(project: Project, name: string): string {
  const category = project.categories.find((entry) => entry.name === name);
  if (!category) throw new Error(`Missing category ${name}`);
  return category.id;
}

function measureLayer(project: Project) {
  return layersForKind(project, "measure")[0];
}

function add(
  project: Project,
  item: Partial<MarkupItem> & Pick<MarkupItem, "kind"> & { page?: number },
  layerId = measureLayer(project).id,
): MarkupItem {
  const { page = 1, ...rest } = item;
  const created: MarkupItem = {
    id: `item_${Math.random().toString(36).slice(2)}`,
    pageId: pageIdFor(page),
    points: [
      { x: 10, y: 10 },
      { x: 110, y: 10 },
      { x: 110, y: 110 },
      { x: 10, y: 110 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    ...rest,
  };
  addItem(project, layerId, created);
  return created;
}

function lengthItem(
  project: Project,
  extra: Partial<MarkupItem> & { page?: number } = {},
  layerId?: string,
): MarkupItem {
  return add(
    project,
    {
      kind: "length",
      points: [
        { x: 10, y: 10 },
        { x: 110, y: 10 },
      ],
      ...extra,
    },
    layerId,
  );
}

function areaItem(
  project: Project,
  extra: Partial<MarkupItem> & { page?: number } = {},
  layerId?: string,
): MarkupItem {
  return add(project, { kind: "area", ...extra }, layerId);
}

function countItem(
  project: Project,
  extra: Partial<MarkupItem> & { page?: number } = {},
  layerId?: string,
): MarkupItem {
  return add(
    project,
    {
      kind: "count",
      points: [{ x: 40, y: 40 }],
      scale: null,
      ...extra,
    },
    layerId,
  );
}

describe("quantity rows", () => {
  it("groups by category, room, and type and sorts like the project", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    const wall = categoryId(project, "Wall");

    lengthItem(project, { categoryId: floor, room: "Room B" });
    lengthItem(project, {
      categoryId: floor,
      room: "Room A",
      points: [
        { x: 10, y: 10 },
        { x: 210, y: 10 },
      ],
    });
    areaItem(project, { categoryId: floor, room: "Room A" });
    countItem(project, { categoryId: floor, room: "Room B", countType: "door" });
    countItem(project, { categoryId: floor, room: "Room B", countType: "window" });
    lengthItem(project, { categoryId: wall, room: "Room A" });

    const summary = calculateQuantities(project, { page: "all" });
    expect(summary.rows.map((row) => [row.categoryName, row.room, row.type])).toEqual([
      ["Floor", "Room A", "length"],
      ["Floor", "Room A", "area"],
      ["Floor", "Room B", "length"],
      ["Floor", "Room B", "count"],
      ["Floor", "Room B", "count"],
      ["Wall", "Room A", "length"],
    ]);

    const roomA = summary.categories[0].rooms[0];
    expect(roomA.rows.map((row) => row.net)).toEqual([2, 1]);
    expect(
      summary.categories[0].rooms[1].rows
        .filter((row) => row.type === "count")
        .reduce((sum, row) => sum + row.gross, 0),
    ).toBe(2);

    const floorTotals = summary.categories[0].totals;
    expect(floorTotals.map((total) => total.type)).toEqual(["length", "area", "count"]);
    expect(floorTotals[0].net).toBeCloseTo(3);
    expect(floorTotals[1].net).toBeCloseTo(1);
    expect(floorTotals[2].net).toBe(2);
    expect(floorTotals[2].unit).toBe("pcs");
    expect(summary.totals.find((total) => total.type === "length")?.net).toBeCloseTo(4);
  });

  it("nets deductions only inside the same category and room", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    const wall = categoryId(project, "Wall");

    areaItem(project, { categoryId: floor, room: "Room 101" });
    areaItem(project, {
      categoryId: floor,
      room: "Room 101",
      points: [
        { x: 10, y: 10 },
        { x: 60, y: 10 },
        { x: 60, y: 60 },
        { x: 10, y: 60 },
      ],
      areaMode: "subtract",
    });
    areaItem(project, {
      categoryId: floor,
      room: "Room 102",
      points: [
        { x: 10, y: 10 },
        { x: 73, y: 10 },
        { x: 73, y: 73 },
        { x: 10, y: 73 },
      ],
    });
    areaItem(project, {
      categoryId: floor,
      room: "Room 102",
      areaMode: "subtract",
    });
    areaItem(project, { categoryId: floor, room: "Room 103" });
    areaItem(project, { categoryId: wall, room: "Room 101" });
    areaItem(project, {
      categoryId: wall,
      room: "Room 101",
      points: [
        { x: 10, y: 10 },
        { x: 210, y: 10 },
        { x: 210, y: 210 },
        { x: 10, y: 210 },
      ],
      areaMode: "subtract",
    });
    lengthItem(project, { categoryId: floor, room: "Room 101", areaMode: "subtract" });

    const summary = calculateQuantities(project, { page: "all" });
    const floorRooms = summary.categories[0].rooms;
    const room101 = floorRooms.find((room) => room.room === "Room 101");
    const room102 = floorRooms.find((room) => room.room === "Room 102");
    const room103 = floorRooms.find((room) => room.room === "Room 103");
    const wallRoom = summary.categories[1].rooms[0];

    const room101Area = room101?.rows.find((row) => row.type === "area");
    const room101Length = room101?.rows.find((row) => row.type === "length");
    expect(summary.categories[0].categoryName).toBe("Floor");
    expect(room101Area?.gross).toBeCloseTo(1);
    expect(room101Area?.deduction).toBeCloseTo(0.25);
    expect(room101Area?.net).toBeCloseTo(0.75);
    expect(room101Area?.clamped).toBe(false);
    expect(room101Length?.deduction).toBe(0);

    expect(room102?.rows[0].gross).toBeCloseTo(0.3969);
    expect(room102?.rows[0].net).toBe(0);
    expect(room102?.rows[0].clamped).toBe(true);
    expect(room103?.rows[0].net).toBeCloseTo(1);

    expect(wallRoom?.rows[0].net).toBe(0);
    expect(wallRoom?.rows[0].clamped).toBe(true);

    const floorArea = summary.categories[0].totals.find((total) => total.type === "area");
    expect(floorArea?.gross).toBeCloseTo(2.3969);
    expect(floorArea?.deduction).toBeCloseTo(1.25);
    expect(floorArea?.net).toBeCloseTo(1.75);
    expect(floorArea?.clamped).toBe(true);
  });

  it("excludes hidden measurements and layers but includes locked ones", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    const visible = measureLayer(project);
    visible.locked = true;
    lengthItem(project, { categoryId: floor, room: "A" });
    lengthItem(project, { categoryId: floor, room: "A", visible: false });

    const hiddenLayer = addLayer(project, "measure");
    hiddenLayer.visible = false;
    lengthItem(project, { categoryId: floor, room: "A" }, hiddenLayer.id);

    const off = calculateQuantities(project, { page: "all" });
    expect(off.rows).toHaveLength(1);
    expect(off.rows[0].items).toBe(1);
    expect(off.hiddenExcluded).toBe(2);

    const on = calculateQuantities(project, { page: "all", includeHidden: true });
    expect(on.rows[0].items).toBe(3);
    expect(on.hiddenExcluded).toBe(0);
  });

  it("applies layer visibility separately per page", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    const layer = measureLayer(project);
    setLayerVisibleOnPage(layer, pageIdFor(1), false);
    lengthItem(project, { categoryId: floor, room: "A", page: 1 }, layer.id);
    lengthItem(project, { categoryId: floor, room: "A", page: 2 }, layer.id);

    const summary = calculateQuantities(project, { page: "all" });
    expect(summary.rows).toHaveLength(1);
    expect(summary.rows[0].items).toBe(1);
    expect(summary.rows[0].gross).toBeCloseTo(1);
    expect(summary.hiddenExcluded).toBe(1);

    const all = calculateQuantities(project, { page: "all", includeHidden: true });
    expect(all.rows[0].items).toBe(2);
    expect(all.hiddenExcluded).toBe(0);
  });

  it("applies page, layer, category, and room filters without changing the project", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    const wall = categoryId(project, "Wall");
    const first = measureLayer(project);
    const second = addLayer(project, "measure");

    lengthItem(project, { categoryId: floor, room: "Room A", page: 1 }, first.id);
    lengthItem(project, { categoryId: floor, room: "Room B", page: 1 }, second.id);
    lengthItem(project, { categoryId: wall, room: "Room A", page: 2 }, first.id);
    const before = JSON.stringify(project);

    expect(calculateQuantities(project, { page: pageIdFor(1) }).rows).toHaveLength(2);
    expect(calculateQuantities(project, { page: pageIdFor(2) }).rows[0].categoryName).toBe("Wall");
    expect(calculateQuantities(project, { page: "all", categoryId: floor }).rows).toHaveLength(2);
    expect(calculateQuantities(project, { page: "all", layerIds: [second.id] }).rows).toHaveLength(
      1,
    );
    expect(calculateQuantities(project, { page: "all", layerIds: [] }).rows).toHaveLength(0);
    expect(calculateQuantities(project, { page: "all", room: "room a" }).rows).toHaveLength(2);
    expect(JSON.stringify(project)).toBe(before);
  });

  it("sorts an empty room after named rooms", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    lengthItem(project, { categoryId: floor, room: undefined });
    lengthItem(project, { categoryId: floor, room: "Room A" });

    const summary = calculateQuantities(project, { page: "all" });
    expect(summary.rows.map((row) => row.room)).toEqual(["Room A", ""]);
  });

  it("groups rooms case-insensitively and keeps the first spelling", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    lengthItem(project, { categoryId: floor, room: "Room A" });
    lengthItem(project, { categoryId: floor, room: "room a" });

    const summary = calculateQuantities(project, { page: "all" });
    expect(summary.rows).toHaveLength(1);
    expect(summary.rows[0].room).toBe("Room A");
    expect(summary.rows[0].items).toBe(2);
    expect(summary.rows[0].net).toBeCloseTo(2);
  });

  it("uses the quick-area shape when calculating quantities", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    areaItem(project, {
      categoryId: floor,
      room: "Rect",
      areaShape: "rectangle",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
    });
    areaItem(project, {
      categoryId: floor,
      room: "Ellipse",
      areaShape: "ellipse",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
    });

    const summary = calculateQuantities(project, { page: "all" });
    const rectangle = summary.rows.find((row) => row.room === "Rect");
    const ellipse = summary.rows.find((row) => row.room === "Ellipse");
    expect(rectangle?.net).toBeCloseTo(0.5);
    expect(ellipse?.net).toBeCloseTo((Math.PI * 100 * 50) / 4 / 10000);
  });

  it("uses yd² for area quantities and keeps counts in pcs", () => {
    const project = makeProject();
    project.settings.areaUnit = "yd2";
    const floor = categoryId(project, "Floor");
    areaItem(project, { categoryId: floor, room: "A" });
    countItem(project, { categoryId: floor, room: "A", countType: "fixture" });

    const summary = calculateQuantities(project, { page: "all" });
    const area = summary.rows.find((row) => row.type === "area");
    const count = summary.rows.find((row) => row.type === "count");
    expect(area?.unit).toBe("yd²");
    expect(area?.net).toBeCloseTo(1.1959900463);
    expect(count?.unit).toBe("pcs");
    expect(count?.net).toBe(1);
  });

  it("excludes uncalibrated length and area and reports how many", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    lengthItem(project, { categoryId: floor, room: "A", scale: null });
    areaItem(project, { categoryId: floor, room: "A", scale: null });
    countItem(project, { categoryId: floor, room: "A" });

    const summary = calculateQuantities(project, { page: "all" });
    expect(summary.rows.map((row) => row.type)).toEqual(["count"]);
    expect(summary.uncalibratedExcluded).toBe(2);
  });

  it("applies project waste and rounding defaults", () => {
    const project = makeProject();
    project.settings.quantity.wastePercent = 10;
    project.settings.quantity.roundingStep = 0.5;
    const floor = categoryId(project, "Floor");
    areaItem(project, { categoryId: floor, room: "A" });

    const row = calculateQuantities(project, { page: "all" }).rows[0];
    expect(row.net).toBeCloseTo(1);
    expect(row.wastePercent).toBe(10);
    expect(row.wasteQuantity).toBeCloseTo(0.1);
    expect(row.roundingStep).toBe(0.5);
    expect(row.orderQuantity).toBeCloseTo(1.5);
  });

  it("lets a category override project waste and rounding", () => {
    const project = makeProject();
    project.settings.quantity.wastePercent = 10;
    project.settings.quantity.roundingStep = 0.5;
    const floor = project.categories.find((category) => category.name === "Floor");
    const wall = categoryId(project, "Wall");
    if (!floor) throw new Error("Missing Floor");
    floor.wastePercent = 25;
    floor.roundingStep = 1;
    areaItem(project, { categoryId: floor.id, room: "A" });
    areaItem(project, { categoryId: wall, room: "A" });

    const summary = calculateQuantities(project, { page: "all" });
    const floorRow = summary.rows.find((row) => row.categoryName === "Floor");
    const wallRow = summary.rows.find((row) => row.categoryName === "Wall");
    expect(floorRow?.wastePercent).toBe(25);
    expect(floorRow?.orderQuantity).toBeCloseTo(2);
    expect(wallRow?.wastePercent).toBe(10);
    expect(wallRow?.roundingStep).toBe(0.5);
    expect(wallRow?.orderQuantity).toBeCloseTo(1.5);
    expect(summary.totals.find((total) => total.type === "area")?.orderQuantity).toBeCloseTo(3.5);
  });

  it("always rounds count orders up to whole pieces", () => {
    const project = makeProject();
    project.settings.quantity.wastePercent = 10;
    project.settings.quantity.roundingStep = 5;
    const floor = categoryId(project, "Floor");
    countItem(project, { categoryId: floor, room: "A" });

    const row = calculateQuantities(project, { page: "all" }).rows[0];
    expect(row.net).toBe(1);
    expect(row.wasteQuantity).toBeCloseTo(0.1);
    expect(row.orderQuantity).toBe(2);
  });

  it("tolerates floating-point noise when rounding up", () => {
    const project = makeProject();
    project.settings.quantity.roundingStep = 0.1;
    const floor = categoryId(project, "Floor");
    lengthItem(project, {
      categoryId: floor,
      room: "A",
      points: [
        { x: 10, y: 10 },
        { x: 40, y: 10 },
      ],
    });

    const row = calculateQuantities(project, { page: "all" }).rows[0];
    expect(row.net).toBeCloseTo(0.3);
    expect(row.orderQuantity).toBeCloseTo(0.3);
  });

  it("keeps order quantity equal to net when waste and rounding are off", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    areaItem(project, { categoryId: floor, room: "A" });

    const row = calculateQuantities(project, { page: "all" }).rows[0];
    expect(row.wasteQuantity).toBe(0);
    expect(row.roundingStep).toBe(0);
    expect(row.orderQuantity).toBeCloseTo(row.net);
  });
});

describe("quantity rows by page", () => {
  it("groups the same measurements by page without double counting", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    lengthItem(project, { categoryId: floor, room: "A", page: 1 });
    lengthItem(project, { categoryId: floor, room: "A", page: 2 });
    areaItem(project, { categoryId: floor, room: "A", page: 2 });

    const summary = calculateQuantitiesByPage(project);
    expect(summary.rows).toHaveLength(3);
    expect(summary.pages.map((page) => page.page)).toEqual([1, 2]);
    expect(summary.pages[0].rows[0].type).toBe("length");
    expect(summary.pages[1].rows.map((row) => row.type).sort()).toEqual(["area", "length"]);
    expect(summary.pages[1].totals.find((total) => total.type === "length")?.items).toBe(1);
    expect(summary.pages[0].rows[0].pageName).toBe("Page 1");
  });

  it("uses page names and location labels in the page sections", () => {
    const project = makeProject();
    project.pages[1].state = { name: "Mezzanine", building: "House A", floor: "Level 2" };
    const floor = categoryId(project, "Floor");
    lengthItem(project, { categoryId: floor, room: "A", page: 2 });

    const page = calculateQuantitiesByPage(project).pages[0];
    expect(page.pageName).toBe("Mezzanine");
    expect(page.building).toBe("House A");
    expect(page.floor).toBe("Level 2");
  });

  it("excludes hidden items and uncalibrated measurements like the main report", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    lengthItem(project, { categoryId: floor, room: "A", visible: false });
    areaItem(project, { categoryId: floor, room: "A", scale: null });

    const summary = calculateQuantitiesByPage(project);
    expect(summary.rows).toHaveLength(0);
    expect(summary.hiddenExcluded).toBe(1);
    expect(summary.uncalibratedExcluded).toBe(1);
  });

  it("splits count rows by count type and sums pieces per type", () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    countItem(project, { categoryId: floor, room: "A", countType: "door", countQuantity: 2 });
    countItem(project, { categoryId: floor, room: "A", countType: "door" });
    countItem(project, { categoryId: floor, room: "A", countType: "window", countQuantity: 4 });

    const summary = calculateQuantities(project, { page: "all" });
    const counts = summary.rows.filter((row) => row.type === "count");
    expect(counts).toHaveLength(2);
    expect(counts[0]).toMatchObject({ countTypeLabel: "Door", gross: 3, net: 3, orderQuantity: 3 });
    expect(counts[1]).toMatchObject({
      countTypeLabel: "Window",
      gross: 4,
      net: 4,
      orderQuantity: 4,
    });

    const byPage = calculateQuantitiesByPage(project);
    expect(byPage.rows.filter((row) => row.type === "count")).toHaveLength(2);
  });

  it("localizes built-in count-type labels in count rows", async () => {
    const project = makeProject();
    const floor = categoryId(project, "Floor");
    countItem(project, { categoryId: floor, room: "A", countType: "door" });
    await setLanguagePreference("sv");
    try {
      const counts = calculateQuantities(project, { page: "all" }).rows.filter(
        (row) => row.type === "count",
      );
      expect(counts[0]?.countTypeLabel).toBe("Dörr");
    } finally {
      await setLanguagePreference("en");
    }
  });
});
