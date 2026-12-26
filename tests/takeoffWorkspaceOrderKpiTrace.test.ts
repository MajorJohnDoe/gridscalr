import { describe, expect, it } from "vitest";
import {
  buildTakeoffOrderTrace,
  quantityRowKey,
  revalidateTakeoffOrderKpiTrace,
  takeoffOrderKpiTraceFromRequest,
  takeoffOrderTraceRequest,
} from "../src/features/takeoffWorkspace";
import type { QuantityFilters } from "../src/model/quantity";
import { calculateQuantities } from "../src/model/quantity";
import { makeOrderProject } from "./helpers/takeoffWorkspaceOrder";

const ALL: QuantityFilters = {
  page: "all",
  layerIds: null,
  categoryId: null,
  room: "",
  includeHidden: false,
};

function summaryFor(project: ReturnType<typeof makeOrderProject>, filters: QuantityFilters = ALL) {
  return calculateQuantities(project, filters);
}

describe("Beställning order KPI traces", () => {
  it("maps KPI requests to session-stable scopes and filters its trace", () => {
    const project = makeOrderProject();
    const summary = summaryFor(project);
    const rows = summary.rows;
    const wall = rows.find((row) => row.categoryName === "Wall")!;
    expect(takeoffOrderKpiTraceFromRequest({ kind: "areaNet" })).toEqual({ kind: "areaNet" });
    expect(takeoffOrderKpiTraceFromRequest({ kind: "rows" })).toEqual({ kind: "rows" });
    expect(takeoffOrderKpiTraceFromRequest({ kind: "row", row: wall })).toBeNull();
    const lengthTotal = summary.totals.find((total) => total.type === "length")!;
    expect(takeoffOrderKpiTraceFromRequest({ kind: "typeTotal", total: lengthTotal })).toEqual({
      kind: "typeTotal",
      type: "length",
    });
    const kpi = buildTakeoffOrderTrace({
      project,
      summary,
      filters: ALL,
      selectedRowKey: quantityRowKey(wall),
      kpiTrace: { kind: "typeTotal", type: "length" },
    })!;
    expect(kpi.scope).toBe("kpi");
    expect(kpi.row).toBeNull();
    expect(kpi.trace.breakdown?.net).toBeCloseTo(lengthTotal.net);
    expect(takeoffOrderTraceRequest(summary, { kind: "areaNet" })).toMatchObject({
      kind: "areaNet",
      total: { type: "area" },
    });
    expect(takeoffOrderTraceRequest(summary, { kind: "typeTotal", type: "volume" })).toBeNull();
    expect(
      revalidateTakeoffOrderKpiTrace(summary, { kind: "typeTotal", type: "volume" }),
    ).toBeNull();
    expect(
      buildTakeoffOrderTrace({
        project,
        summary,
        filters: ALL,
        selectedRowKey: quantityRowKey(wall),
        kpiTrace: { kind: "typeTotal", type: "volume" },
      })?.scope,
    ).toBe("row");
  });

  it("invalidates areaNet and areaOrder when the summary has no area total", () => {
    const project = makeOrderProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const filters: QuantityFilters = { ...ALL, categoryId: wall.id };
    const summary = summaryFor(project, filters);
    expect(summary.totals.some((total) => total.type === "length")).toBe(true);
    expect(summary.totals.some((total) => total.type === "area")).toBe(false);
    expect(summary.rows.every((row) => row.type === "length")).toBe(true);

    for (const kpiTrace of [{ kind: "areaNet" as const }, { kind: "areaOrder" as const }]) {
      expect(revalidateTakeoffOrderKpiTrace(summary, kpiTrace)).toBeNull();
      expect(takeoffOrderTraceRequest(summary, kpiTrace)).toBeNull();
      expect(
        buildTakeoffOrderTrace({
          project,
          summary,
          filters,
          selectedRowKey: null,
          kpiTrace,
        }),
      ).toBeNull();
    }
    expect(revalidateTakeoffOrderKpiTrace(summary, { kind: "lengthOrder" })).toEqual({
      kind: "lengthOrder",
    });
  });

  it("invalidates lengthOrder when the summary has no length total", () => {
    const project = makeOrderProject();
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const filters: QuantityFilters = { ...ALL, categoryId: floor.id };
    const summary = summaryFor(project, filters);
    expect(summary.totals.some((total) => total.type === "area")).toBe(true);
    expect(summary.totals.some((total) => total.type === "length")).toBe(false);

    expect(revalidateTakeoffOrderKpiTrace(summary, { kind: "lengthOrder" })).toBeNull();
    expect(takeoffOrderTraceRequest(summary, { kind: "lengthOrder" })).toBeNull();
    expect(
      buildTakeoffOrderTrace({
        project,
        summary,
        filters,
        selectedRowKey: null,
        kpiTrace: { kind: "lengthOrder" },
      }),
    ).toBeNull();
    expect(revalidateTakeoffOrderKpiTrace(summary, { kind: "areaNet" })).toEqual({
      kind: "areaNet",
    });
  });

  it("falls back to the selected row when a stale KPI lacks its total", () => {
    const project = makeOrderProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const lengthOnlyFilters: QuantityFilters = { ...ALL, categoryId: wall.id };
    const lengthOnly = summaryFor(project, lengthOnlyFilters);
    const wallRow = lengthOnly.rows.find((row) => row.categoryName === "Wall")!;
    const wallKey = quantityRowKey(wallRow);

    for (const kpiTrace of [{ kind: "areaNet" as const }, { kind: "areaOrder" as const }]) {
      const fallback = buildTakeoffOrderTrace({
        project,
        summary: lengthOnly,
        filters: lengthOnlyFilters,
        selectedRowKey: wallKey,
        kpiTrace,
      })!;
      expect(fallback.scope).toBe("row");
      expect(fallback.row).toBe(wallRow);
      expect(fallback.kpiTrace).toBeNull();
      expect(fallback.trace.breakdown).toMatchObject({ unit: "m" });
    }

    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const floorFilters: QuantityFilters = { ...ALL, categoryId: floor.id };
    const floorOnly = summaryFor(project, floorFilters);
    const floorRow = floorOnly.rows.find((row) => row.type === "area")!;
    const floorFallback = buildTakeoffOrderTrace({
      project,
      summary: floorOnly,
      filters: floorFilters,
      selectedRowKey: quantityRowKey(floorRow),
      kpiTrace: { kind: "lengthOrder" },
    })!;
    expect(floorFallback.scope).toBe("row");
    expect(floorFallback.row).toBe(floorRow);
    expect(floorFallback.kpiTrace).toBeNull();
    expect(floorFallback.trace.breakdown).toMatchObject({ unit: "m²" });
  });

  it("keeps rows KPI traces valid without any total", () => {
    const project = makeOrderProject();
    const summary = summaryFor(project);
    const rowsKpi = buildTakeoffOrderTrace({
      project,
      summary,
      filters: ALL,
      selectedRowKey: null,
      kpiTrace: { kind: "rows" },
    })!;
    expect(rowsKpi.scope).toBe("kpi");
    expect(rowsKpi.row).toBeNull();
    expect(rowsKpi.kpiTrace).toEqual({ kind: "rows" });
    expect(rowsKpi.type).toBeNull();
    expect(rowsKpi.includedCount).toBeGreaterThan(0);

    const noTotals = { ...summary, totals: [] };
    expect(revalidateTakeoffOrderKpiTrace(noTotals, { kind: "rows" })).toEqual({ kind: "rows" });
    expect(takeoffOrderTraceRequest(noTotals, { kind: "rows" })).toEqual({ kind: "rows" });
    expect(revalidateTakeoffOrderKpiTrace(noTotals, { kind: "areaNet" })).toBeNull();
    expect(
      buildTakeoffOrderTrace({
        project,
        summary: noTotals,
        filters: ALL,
        selectedRowKey: null,
        kpiTrace: { kind: "rows" },
      })?.scope,
    ).toBe("kpi");
  });
});
