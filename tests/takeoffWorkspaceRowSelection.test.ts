import { describe, expect, it } from "vitest";
import {
  applyTakeoffScheduleSessionChange,
  applyTakeoffWorkspaceTarget,
  createTakeoffWorkspaceSessionState,
  resolveTakeoffWorkspaceRowSelection,
  selectTakeoffWorkspaceRow,
  selectTakeoffWorkspaceRows,
  selectTakeoffWorkspaceSchedule,
  syncTakeoffWorkspaceSession,
  takeoffWorkspaceSelectableRowIds,
} from "../src/features/takeoffWorkspace";
import type { ScheduleDisplayEntry, ScheduleRow } from "../src/features/schedules";

function row(rowId: string): ScheduleRow {
  return { rowId, entityId: rowId, cells: [], values: {}, groupPath: [] };
}

function rowEntry(rowId: string): ScheduleDisplayEntry {
  return { type: "row", row: row(rowId) };
}

function groupEntries(key: string, rowIds: string[]): ScheduleDisplayEntry[] {
  return [
    { type: "group", group: { key, label: key, rows: rowIds.map(row), subtotals: [] } },
    ...rowIds.map(rowEntry),
  ];
}

describe("takeoff workspace row selection resolution", () => {
  it("returns selectable data row ids only and respects collapsed groups", () => {
    const entries: ScheduleDisplayEntry[] = [
      ...groupEntries("category:wall", ["row_a", "row_b"]),
      ...groupEntries("category:floor", ["row_c"]),
    ];
    expect(takeoffWorkspaceSelectableRowIds(entries)).toEqual(["row_a", "row_b", "row_c"]);
    expect(takeoffWorkspaceSelectableRowIds(entries, ["category:wall"])).toEqual(["row_c"]);
    expect(takeoffWorkspaceSelectableRowIds(entries, new Set(["category:floor"]))).toEqual([
      "row_a",
      "row_b",
    ]);
    expect(takeoffWorkspaceSelectableRowIds([rowEntry("row_x"), rowEntry("row_x")])).toEqual([
      "row_x",
    ]);
    // A collapsed-mode grouped-row schedule emits only groups; no header is selectable.
    const groupedOnly: ScheduleDisplayEntry[] = [
      {
        type: "group",
        group: { key: "category:wall", label: "Wall", rows: [row("row_a")], subtotals: [] },
      },
    ];
    expect(takeoffWorkspaceSelectableRowIds(groupedOnly)).toEqual([]);
    expect(takeoffWorkspaceSelectableRowIds(null)).toEqual([]);
    expect(takeoffWorkspaceSelectableRowIds([null, { type: "group" }] as never)).toEqual([]);
  });

  it("keeps a valid selection and falls back to the first visible data row", () => {
    const entries: ScheduleDisplayEntry[] = [
      ...groupEntries("wall", ["row_a", "row_b"]),
      ...groupEntries("floor", ["row_c"]),
    ];
    expect(resolveTakeoffWorkspaceRowSelection(entries, ["row_b"])).toBe("row_b");
    expect(resolveTakeoffWorkspaceRowSelection(entries, [])).toBe("row_a");
    expect(resolveTakeoffWorkspaceRowSelection(entries, null)).toBe("row_a");
    expect(resolveTakeoffWorkspaceRowSelection(entries, "row_c")).toBe("row_c");
    expect(resolveTakeoffWorkspaceRowSelection(entries, ["stale", " row_c "])).toBe("row_c");
    expect(resolveTakeoffWorkspaceRowSelection(entries, ["stale"])).toBe("row_a");
    expect(resolveTakeoffWorkspaceRowSelection(entries, ["row_b"], ["wall"])).toBe("row_c");
    expect(resolveTakeoffWorkspaceRowSelection(entries, ["row_b"], ["wall", "floor"])).toBeNull();
  });

  it("clears safely when no display rows exist or the input is malformed", () => {
    expect(resolveTakeoffWorkspaceRowSelection([], ["row_a"])).toBeNull();
    const groupedOnly: ScheduleDisplayEntry[] = [
      { type: "group", group: { key: "wall", label: "Wall", rows: [row("row_a")], subtotals: [] } },
    ];
    expect(resolveTakeoffWorkspaceRowSelection(groupedOnly, ["row_a"])).toBeNull();
    expect(resolveTakeoffWorkspaceRowSelection(null, ["row_a"])).toBeNull();
    expect(resolveTakeoffWorkspaceRowSelection(undefined, undefined)).toBeNull();
    expect(resolveTakeoffWorkspaceRowSelection([rowEntry("row_a")], [7, null, " row_a "])).toBe(
      "row_a",
    );
    expect(resolveTakeoffWorkspaceRowSelection([{ type: "row" } as never], null)).toBeNull();
  });

  it("never mutates the entries, selection or collapsed keys", () => {
    const entries: ScheduleDisplayEntry[] = [
      ...groupEntries("wall", ["row_a", "row_b"]),
      ...groupEntries("floor", ["row_c"]),
    ];
    const selected = ["row_b"];
    const collapsed = ["wall"];
    const before = JSON.stringify({ entries, selected, collapsed });
    expect(resolveTakeoffWorkspaceRowSelection(entries, selected, collapsed)).toBe("row_c");
    expect(JSON.stringify({ entries, selected, collapsed })).toBe(before);
  });
});

describe("takeoff workspace row selection session state", () => {
  it("selects one row of the active schedule and ignores other schedules", () => {
    const base = selectTakeoffWorkspaceSchedule(
      createTakeoffWorkspaceSessionState("p1"),
      "sched_a",
    );
    const selected = selectTakeoffWorkspaceRow(base, "sched_a", " row_a ");
    expect(selected.selectedRowIds).toEqual(["row_a"]);
    expect(base.selectedRowIds).toEqual([]);
    expect(selectTakeoffWorkspaceRow(selected, "sched_b", "row_b").selectedRowIds).toEqual([
      "row_a",
    ]);
    expect(selectTakeoffWorkspaceRow(selected, "sched_a", null).selectedRowIds).toEqual([]);
    expect(selectTakeoffWorkspaceRow(selected, "sched_a", "  ").selectedRowIds).toEqual([]);
    expect(selectTakeoffWorkspaceRow(selected, "sched_a", 7).selectedRowIds).toEqual([]);
    expect(selectTakeoffWorkspaceRow(selected, null, "row_b").selectedRowIds).toEqual(["row_a"]);
  });

  it("resets row selection on schedule switch and project identity change only", () => {
    let state = selectTakeoffWorkspaceSchedule(createTakeoffWorkspaceSessionState("p1"), "sched_a");
    state = selectTakeoffWorkspaceRow(state, "sched_a", "row_a");
    expect(selectTakeoffWorkspaceSchedule(state, "sched_a").selectedRowIds).toEqual(["row_a"]);
    const switched = selectTakeoffWorkspaceSchedule(state, "sched_b");
    expect(switched.selectedRowIds).toEqual([]);
    expect(applyTakeoffWorkspaceTarget(state, { view: "order" }).selectedRowIds).toEqual(["row_a"]);
    expect(syncTakeoffWorkspaceSession(state, "p1").selectedRowIds).toEqual(["row_a"]);
    expect(syncTakeoffWorkspaceSession(state, "p2").selectedRowIds).toEqual([]);
    expect(selectTakeoffWorkspaceRows(state, ["row_b"]).selectedRowIds).toEqual(["row_b"]);
  });

  it("applies the selectRow session change without touching other view state", () => {
    const base = selectTakeoffWorkspaceSchedule(
      createTakeoffWorkspaceSessionState("p1"),
      "sched_a",
    );
    const selected = applyTakeoffScheduleSessionChange(base, {
      type: "selectRow",
      scheduleId: "sched_a",
      rowId: "row_b",
    });
    expect(selected.selectedRowIds).toEqual(["row_b"]);
    expect(selected.selectedScheduleId).toBe("sched_a");
    expect(selected.view).toBe("schedules");
    expect(base.selectedRowIds).toEqual([]);
    const cleared = applyTakeoffScheduleSessionChange(selected, {
      type: "selectRow",
      scheduleId: "sched_a",
      rowId: null,
    });
    expect(cleared.selectedRowIds).toEqual([]);
    const mismatched = applyTakeoffScheduleSessionChange(selected, {
      type: "selectRow",
      scheduleId: "sched_b",
      rowId: "row_c",
    });
    expect(mismatched.selectedRowIds).toEqual(["row_b"]);
  });
});
