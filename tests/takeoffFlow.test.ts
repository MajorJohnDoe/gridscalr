import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  createQuantityFilterState,
  emptyQuantitySummaryCache,
  quantityExportFiltersFor,
  resolveQuantitySummary,
  takeoffPipeline,
} from "../src/features/quantities";
import {
  applyStandardCardSources,
  computeSummary,
  standardCardSourceIds,
} from "../src/features/schedules";
import { roomLinkStatus, spacePickerOptions } from "../src/features/spaces";
import { parseProject } from "../src/io/projectFile";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { calculateQuantities, calculateQuantitiesByPage } from "../src/model/quantity";
import type { MarkupItem, Project } from "../src/model/types";
import { buildQuantityReport } from "../src/report/reportModel";
import { serializeQuantityCsv } from "../src/report/csv";
import { exportQuantityWorkbook } from "../src/report/xlsx";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  return project;
}

let counter = 0;
function add(project: Project, item: Partial<MarkupItem> & Pick<MarkupItem, "kind">): MarkupItem {
  counter += 1;
  const created: MarkupItem = {
    id: `item_flow_${counter}`,
    pageId: pageIdFor(1),
    points: [
      { x: 10, y: 10 },
      { x: 110, y: 10 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    ...item,
  };
  addItem(project, layersForKind(project, "measure")[0].id, created);
  return created;
}

function categoryId(project: Project, name: string): string {
  const category = project.categories.find((entry) => entry.name === name);
  if (!category) throw new Error(`Missing category ${name}`);
  return category.id;
}

/**
 * One project exercising every exclusion: a clamped deduction row in one
 * room, a hidden measurement, a measurement without a page scale, and a
 * second page, with waste and rounding on the category.
 */
function flowProject(): Project {
  const project = makeProject();
  const floor = categoryId(project, "Floor");
  const category = project.categories.find((entry) => entry.id === floor)!;
  category.wastePercent = 10;
  category.roundingStep = 0.5;
  // Gross 1 m² and a 4 m² deduction in the same category+room: clamped.
  add(project, {
    kind: "area",
    categoryId: floor,
    room: "Office",
    areaMode: "add",
    points: [
      { x: 10, y: 10 },
      { x: 110, y: 10 },
      { x: 110, y: 110 },
      { x: 10, y: 110 },
    ],
  });
  add(project, {
    kind: "area",
    categoryId: floor,
    room: "Office",
    areaMode: "subtract",
    points: [
      { x: 10, y: 10 },
      { x: 210, y: 10 },
      { x: 210, y: 210 },
      { x: 10, y: 210 },
    ],
  });
  // Visible length on page 2 with no scale anywhere on that page.
  add(project, {
    kind: "length",
    categoryId: floor,
    room: "Office",
    pageId: pageIdFor(2),
    scale: null,
  });
  // Hidden length: excluded from quantities, named by the pipeline.
  add(project, { kind: "length", categoryId: floor, room: "Office", visible: false });
  // A categorized length with waste + rounding, for the order maths.
  add(project, { kind: "length", categoryId: floor, room: "Hall" });
  // A calibrated page-2 area in its own room: only the all-pages scope sees it.
  add(project, {
    kind: "area",
    categoryId: floor,
    room: "Archive",
    pageId: pageIdFor(2),
    areaMode: "add",
    points: [
      { x: 10, y: 10 },
      { x: 110, y: 10 },
      { x: 110, y: 110 },
      { x: 10, y: 110 },
    ],
  });
  return project;
}

describe("takeoff pipeline counts", () => {
  it("names every exclusion in words", () => {
    const pipeline = takeoffPipeline(flowProject(), 2);
    expect(pipeline.visibleMeasurements).toBe(5);
    expect(pipeline.categorized).toBe(5);
    expect(pipeline.hiddenExcluded).toBe(1);
    expect(pipeline.withoutScale).toBe(1);
    expect(pipeline.firstUncalibratedPageId).toBe(pageIdFor(2));
    expect(pipeline.clampedRows).toBe(1);
    expect(pipeline.spacesWithoutArea).toBe(2);
    expect(pipeline.quantityRows).toBeGreaterThan(0);
  });

  it("separates categorized, free-text-room-only and bare measurements", () => {
    const project = makeProject();
    const wall = categoryId(project, "Wall");
    add(project, { kind: "length", categoryId: wall, room: "Office" });
    add(project, { kind: "length", room: "Office" });
    add(project, { kind: "length" });
    const pipeline = takeoffPipeline(project);
    expect(pipeline.categorized).toBe(1);
    expect(pipeline.onlyRoom).toBe(1);
    expect(pipeline.uncategorized).toBe(1);
  });
});

describe("one quantity engine behind tab, dialog and exports", () => {
  it("gives byte-identical rows through the panel resolver and the export scope", () => {
    const project = flowProject();
    const filters = createQuantityFilterState();
    filters.page = "all";
    const resolved = resolveQuantitySummary({
      project,
      revision: 1,
      currentPage: pageIdFor(1),
      filters,
      cache: emptyQuantitySummaryCache(),
    });
    const direct = calculateQuantities(project, { page: "all", includeHidden: false });
    expect(JSON.stringify(resolved.summary?.rows)).toBe(JSON.stringify(direct.rows));

    // Scope "shown" with the panel on all pages is the same complete report.
    const shown = quantityExportFiltersFor(pageIdFor(1), filters, "shown");
    const report = buildQuantityReport(project, { filters: shown });
    expect(JSON.stringify(report.summary.rows)).toBe(JSON.stringify(direct.rows));

    const clamped = direct.rows.find((row) => row.clamped)!;
    expect(clamped.net).toBe(0);
    const lengthRow = direct.rows.find((row) => row.type === "length")!;
    expect(lengthRow.gross).toBeCloseTo(1, 6);
    expect(lengthRow.wasteQuantity).toBeCloseTo(0.1, 6);
    expect(lengthRow.orderQuantity).toBeCloseTo(1.5, 6);
  });

  it("honours the shown scope in CSV, by-page rows and the XLSX workbook", () => {
    const project = flowProject();
    const filters = createQuantityFilterState();
    filters.page = "current";
    const shown = quantityExportFiltersFor(pageIdFor(1), filters, "shown");
    expect(shown.page).toBe(pageIdFor(1));

    const csv = serializeQuantityCsv(buildQuantityReport(project, { filters: shown }));
    expect(csv).toContain("Office");
    expect(csv).not.toContain("Archive");
    const byPageShown = calculateQuantitiesByPage(project, shown);
    expect(byPageShown.rows.every((row) => row.pageId === pageIdFor(1))).toBe(true);
    const byPageAll = calculateQuantitiesByPage(
      project,
      quantityExportFiltersFor(pageIdFor(1), filters, "all"),
    );
    expect(byPageAll.rows.some((row) => row.pageId === pageIdFor(2))).toBe(true);
    expect(byPageAll.rows.length).toBe(byPageShown.rows.length + 1);

    const files = unzipSync(
      exportQuantityWorkbook(project, buildQuantityReport(project, { filters: shown }), shown),
    );
    // The by-page and by-room sheets both honour the shown scope; the
    // page-2 "Archive" room appears in neither, while page-1 rows remain.
    expect(strFromU8(files["xl/worksheets/sheet4.xml"])).not.toContain("Archive");
    expect(strFromU8(files["xl/worksheets/sheet4.xml"])).toContain("Hall");
    expect(strFromU8(files["xl/worksheets/sheet3.xml"])).not.toContain("Archive");
    expect(strFromU8(files["xl/worksheets/sheet3.xml"])).toContain("Hall");
  });

  it("keeps the complete report for the all-pages scope regardless of filters", () => {
    const project = flowProject();
    const filters = createQuantityFilterState();
    filters.page = "current";
    filters.room = "Office";
    const all = quantityExportFiltersFor(pageIdFor(1), filters, "all");
    expect(all).toEqual({
      page: "all",
      layerIds: null,
      categoryId: null,
      room: "",
      includeHidden: false,
    });
    const report = buildQuantityReport(project, { filters: all });
    expect(report.summary.rows.some((row) => row.room === "Hall")).toBe(true);
  });
});

describe("card standard sources", () => {
  it("never infers silently on load, but assigns on the explicit action", () => {
    const project = makeProject();
    for (const category of project.categories) delete category.summaryRole;
    for (const type of project.countTypes) delete type.summaryRole;
    expect(
      computeSummary(project).cards.find((card) => card.id === "wallLength")!.roleMissing,
    ).toBe(true);
    expect(standardCardSourceIds(project, "wallLength")).toHaveLength(1);
    expect(applyStandardCardSources(project, "wallLength")).toBe(1);
    expect(applyStandardCardSources(project, "doors")).toBe(1);
    const summary = computeSummary(project);
    expect(summary.cards.find((card) => card.id === "wallLength")!.sourceNames).toEqual(["Wall"]);
    expect(summary.cards.find((card) => card.id === "wallLength")!.roleMissing).toBe(false);
  });

  it("gives a brand-new project the standard Wall and Door sources", () => {
    const project = makeProject();
    expect(project.categories.find((entry) => entry.name === "Wall")?.summaryRole).toBe("wall");
    expect(project.countTypes.find((entry) => entry.id === "door")?.summaryRole).toBe("door");
  });
});

describe("inspector room status", () => {
  it("distinguishes linked, free-text and empty rooms without migrating", () => {
    const project = makeProject();
    project.spaces.push({
      id: "space_office",
      kind: "room",
      number: "101",
      name: "Office",
      areaMode: "measured",
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(spacePickerOptions(project).map((option) => option.label)).toContain("101 Office");
    const linked = add(project, { kind: "area", spaceId: "space_office", room: "Office" });
    const freeText = add(project, { kind: "length", room: "Office" });
    const bare = add(project, { kind: "length" });
    expect(roomLinkStatus(project, linked)).toMatchObject({ kind: "linked" });
    expect(roomLinkStatus(project, freeText).kind).toBe("freeText");
    expect(roomLinkStatus(project, bare).kind).toBe("none");
    expect(linked.spaceId).toBe("space_office");
    expect(freeText.spaceId).toBeUndefined();
  });
});

describe("demo project", () => {
  it("shows a non-zero Walls card out of the box", () => {
    const project = parseProject(
      readFileSync(new URL("../fixtures/demo-project.gridscalr", import.meta.url), "utf8"),
    );
    const summary = computeSummary(project);
    const walls = summary.cards.find((card) => card.id === "wallLength")!;
    expect(walls.roleMissing).toBe(false);
    expect(walls.sourceNames).toContain("Wall");
    expect(walls.value).toBeGreaterThan(0);
  });
});
