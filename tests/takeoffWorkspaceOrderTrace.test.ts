import { describe, expect, it } from "vitest";
import {
  buildTakeoffOrderTrace,
  cloneTakeoffWorkspaceSessionState,
  createTakeoffWorkspaceSessionState,
  quantityRowKey,
  revalidateTakeoffOrderKpiTrace,
  sanitizeTakeoffOrderKpiTrace,
  selectTakeoffWorkspaceOrderRow,
  setTakeoffWorkspaceOrderKpiTrace,
  setTakeoffWorkspaceOrderSelection,
  syncTakeoffWorkspaceSession,
  takeoffOrderDrawingAction,
  takeoffOrderKpiTraceFromRequest,
  takeoffOrderObjectAction,
  takeoffOrderTraceActions,
  takeoffOrderTraceRequest,
} from "../src/features/takeoffWorkspace";
import type { QuantityRow } from "../src/model/quantity";
import { calculateQuantities } from "../src/model/quantity";
import type { QuantityFilters } from "../src/model/quantity";
import { makeOrderProject } from "./helpers/takeoffWorkspaceOrder";
import { pageIdFor } from "./helpers/pages";
import { removeItem } from "../src/model/layers";

const ALL: QuantityFilters = {
  page: "all",
  layerIds: null,
  categoryId: null,
  room: "",
  includeHidden: false,
};

function quantityRows(project: ReturnType<typeof makeOrderProject>, filters = ALL) {
  const summary = calculateQuantities(project, filters);
  return { summary, rows: summary.rows };
}

describe("Beställning order trace model", () => {
  it("keys rows by stable derived ids and rebuilds a row trace with exact filters", () => {
    const project = makeOrderProject();
    const { summary, rows } = quantityRows(project);
    const wall = rows.find((row) => row.categoryName === "Wall" && row.room === "Kitchen")!;
    const key = quantityRowKey(wall);
    expect(
      quantityRowKey({
        categoryId: wall.categoryId,
        countTypeId: wall.countTypeId,
        room: "KITCHEN",
        type: wall.type,
      }),
    ).toBe(key);
    const trace = buildTakeoffOrderTrace({
      project,
      summary,
      filters: ALL,
      selectedRowKey: key,
      kpiTrace: null,
    })!;
    expect(trace.scope).toBe("row");
    expect(trace.row).toBe(wall);
    expect(trace.filters).toBe(ALL);
    expect(trace.includedCount).toBe(2);
    expect(trace.trace.breakdown).toMatchObject({ net: 3, order: 3, unit: "m" });
    const byReason = new Map(trace.trace.excluded.map((group) => [group.reason, group]));
    expect(byReason.get("hidden")?.entityIds).toEqual(["item_hidden_wall"]);
    expect(byReason.get("excluded")?.entityIds).toEqual(["item_excluded_wall"]);
    expect(byReason.get("hidden")?.sampleNames.length).toBeGreaterThan(0);
    expect(
      buildTakeoffOrderTrace({
        project,
        summary,
        filters: ALL,
        selectedRowKey: "missing-key",
        kpiTrace: null,
      }),
    ).toBeNull();
  });

  it("maps KPI requests to session-stable scopes and filters its trace", () => {
    const project = makeOrderProject();
    const { summary, rows } = quantityRows(project);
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

  it("sanitizes order trace session state and resets it on project identity", () => {
    const base = createTakeoffWorkspaceSessionState("p1");
    const row = selectTakeoffWorkspaceOrderRow(base, "row-key");
    expect(row.orderSelectedRowKey).toBe("row-key");
    expect(row.orderKpiTrace).toBeNull();
    const kpi = setTakeoffWorkspaceOrderKpiTrace(row, { kind: "areaOrder" });
    expect(kpi.orderSelectedRowKey).toBe("row-key");
    expect(kpi.orderKpiTrace).toEqual({ kind: "areaOrder" });
    const combined = setTakeoffWorkspaceOrderSelection(base, {
      selectedRowKey: "k2",
      kpiTrace: { kind: "typeTotal", type: "area" },
    });
    expect(combined.orderSelectedRowKey).toBe("k2");
    expect(combined.orderKpiTrace).toEqual({ kind: "typeTotal", type: "area" });
    expect(
      cloneTakeoffWorkspaceSessionState({
        ...combined,
        orderSelectedRowKey: 7,
        orderKpiTrace: { kind: "bogus" },
      } as never),
    ).toMatchObject({ orderSelectedRowKey: null, orderKpiTrace: null });
    expect(sanitizeTakeoffOrderKpiTrace({ kind: "typeTotal" })).toBeNull();
    expect(sanitizeTakeoffOrderKpiTrace({ kind: "areaNet", type: "area" })).toEqual({
      kind: "areaNet",
    });
    expect(syncTakeoffWorkspaceSession(combined, "p1").orderSelectedRowKey).toBe("k2");
    expect(syncTakeoffWorkspaceSession(combined, "p2")).toMatchObject({
      orderSelectedRowKey: null,
      orderKpiTrace: null,
    });
  });

  it("resolves drawing/object actions only for one exact live visible unlocked target", () => {
    const project = makeOrderProject();
    const { summary, rows } = quantityRows(project);
    const floor = rows.find((row) => row.categoryName === "Floor" && row.room === "Office")!;
    const floorTrace = buildTakeoffOrderTrace({
      project,
      summary,
      filters: ALL,
      selectedRowKey: quantityRowKey(floor),
      kpiTrace: null,
    })!;
    const actions = takeoffOrderTraceActions(project, floorTrace);
    expect(actions.reveal.enabled).toBe(true);
    expect(actions.reveal.target).toMatchObject({
      pageId: pageIdFor(1),
      itemId: "item_floor_office",
    });
    expect(actions.properties).toEqual(actions.reveal);
    expect(actions.editObject).toMatchObject({
      visible: true,
      enabled: true,
      kind: "category",
      targetId: floor.categoryId,
    });

    const wall = rows.find((row) => row.categoryName === "Wall")!;
    const wallTrace = buildTakeoffOrderTrace({
      project,
      summary,
      filters: ALL,
      selectedRowKey: quantityRowKey(wall),
      kpiTrace: null,
    })!;
    expect(takeoffOrderDrawingAction(project, wallTrace.trace)).toMatchObject({
      enabled: false,
      reason: "multiple",
      target: null,
    });

    const layerId = floorTrace.trace.included[0].layerId;
    expect(
      takeoffOrderDrawingAction(project, { included: [floorTrace.trace.included[0]] }),
    ).toMatchObject({ enabled: true });
    expect(
      takeoffOrderDrawingAction(project, {
        included: [
          { layerId, itemId: "item_floor_office" },
          { layerId, itemId: "missing" },
        ],
      }),
    ).toMatchObject({ enabled: false, reason: "multiple" });
    expect(
      takeoffOrderDrawingAction(project, { included: [{ layerId, itemId: "missing" }] }),
    ).toMatchObject({ enabled: false, reason: "missing" });
    expect(takeoffOrderDrawingAction(project, { included: [] })).toMatchObject({
      enabled: false,
      reason: "missing",
    });

    const item = project.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.id === "item_floor_office")!;
    item.visible = false;
    expect(
      takeoffOrderDrawingAction(project, { included: [floorTrace.trace.included[0]] }),
    ).toMatchObject({ enabled: false, reason: "noVisible" });
    item.visible = true;
    item.locked = true;
    expect(
      takeoffOrderDrawingAction(project, { included: [floorTrace.trace.included[0]] }),
    ).toMatchObject({ enabled: false, reason: "locked" });
    item.locked = false;
    const removed = removeItem(project, layerId, item.id);
    expect(removed).toBeTruthy();
    expect(
      takeoffOrderDrawingAction(project, { included: [floorTrace.trace.included[0]] }),
    ).toMatchObject({ enabled: false, reason: "missing" });
  });

  it("resolves Definitioner object deep-link targets for categories and count types", () => {
    const project = makeOrderProject();
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const categoryAction = takeoffOrderObjectAction(project, {
      type: "area",
      categoryId: floor.id,
      categoryName: floor.name,
    } as QuantityRow);
    expect(categoryAction).toMatchObject({
      visible: true,
      enabled: true,
      kind: "category",
      targetId: floor.id,
      label: "Floor",
    });
    const countRow = {
      type: "count",
      countTypeId: "door",
      countTypeLabel: "",
      categoryId: floor.id,
      categoryName: "Floor",
    } as QuantityRow;
    expect(takeoffOrderObjectAction(project, countRow)).toMatchObject({
      visible: true,
      enabled: true,
      kind: "countType",
      targetId: "door",
    });
    expect(takeoffOrderObjectAction(project, { ...countRow, countTypeId: "gone" })).toMatchObject({
      visible: true,
      enabled: false,
      reason: "staleObject",
    });
    expect(
      takeoffOrderObjectAction(project, {
        ...countRow,
        type: "area",
        categoryId: "cat_gone",
        categoryName: "Gone",
      }),
    ).toMatchObject({ visible: true, enabled: false, reason: "staleObject" });
    expect(takeoffOrderObjectAction(project, null).visible).toBe(false);
    expect(takeoffOrderObjectAction(project, { ...countRow, countTypeId: "" }).visible).toBe(false);
  });
});
