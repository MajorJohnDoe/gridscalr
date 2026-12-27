import { describe, expect, it } from "vitest";
import {
  DEFAULT_TAKEOFF_DEFINITIONS_SECTION,
  DEFAULT_TAKEOFF_WORKSPACE_VIEW,
  LEGACY_TAKEOFF_SETTINGS_TABS,
  TAKEOFF_DEFINITIONS_SECTIONS,
  TAKEOFF_PRIMARY_VIEWS,
  TAKEOFF_WORKSPACE_FOCUS_CONTROLS,
  TAKEOFF_WORKSPACE_VIEWS,
  activeTakeoffWorkspaceTarget,
  applyTakeoffWorkspaceTarget,
  cloneTakeoffWorkspaceSessionState,
  createTakeoffWorkspaceSessionState,
  defaultTakeoffWorkspaceTarget,
  isTakeoffDefinitionsSection,
  isTakeoffPrimaryView,
  isTakeoffWorkspaceFocusControl,
  isTakeoffWorkspaceView,
  legacyOrderTarget,
  legacySpacesTarget,
  legacyTakeoffSettingsTarget,
  legacyWorkspaceTarget,
  normalizeTakeoffWorkspaceTarget,
  sameTakeoffWorkspaceTarget,
  selectTakeoffWorkspaceDefinitionsCard,
  selectTakeoffWorkspaceDefinitionsField,
  selectTakeoffWorkspaceDefinitionsObject,
  selectTakeoffWorkspaceRows,
  selectTakeoffWorkspaceSchedule,
  setTakeoffWorkspaceDefinitionsFieldsFilter,
  setTakeoffWorkspaceDefinitionsFilter,
  syncTakeoffWorkspaceSession,
  takeoffWorkspaceProjectIdentity,
  takeoffWorkspaceTargetKey,
  type TakeoffWorkspaceSessionState,
  type TakeoffWorkspaceTarget,
} from "../src/features/takeoffWorkspace";

describe("takeoff workspace navigation ids", () => {
  it("defines the primary views, Definitioner sections and tab order", () => {
    expect(TAKEOFF_PRIMARY_VIEWS).toEqual(["schedules", "order", "spaces"]);
    expect(TAKEOFF_DEFINITIONS_SECTIONS).toEqual(["objects", "fields", "cards"]);
    expect(TAKEOFF_WORKSPACE_VIEWS).toEqual(["schedules", "order", "spaces", "definitions"]);
    expect(TAKEOFF_WORKSPACE_FOCUS_CONTROLS).toEqual(["row", "manageFields", "customFields"]);
    expect(DEFAULT_TAKEOFF_WORKSPACE_VIEW).toBe("schedules");
    expect(DEFAULT_TAKEOFF_DEFINITIONS_SECTION).toBe("objects");
    // No Schema/tables subtab belongs to Definitioner.
    expect(TAKEOFF_DEFINITIONS_SECTIONS).not.toContain("tables");
    expect(TAKEOFF_DEFINITIONS_SECTIONS).not.toContain("schema");
    expect(TAKEOFF_WORKSPACE_VIEWS).not.toContain("schema");
  });

  it("recognizes only the declared view, section and focus-control ids", () => {
    for (const view of TAKEOFF_WORKSPACE_VIEWS) {
      expect(isTakeoffWorkspaceView(view)).toBe(true);
    }
    for (const view of TAKEOFF_PRIMARY_VIEWS) {
      expect(isTakeoffPrimaryView(view)).toBe(true);
    }
    for (const section of TAKEOFF_DEFINITIONS_SECTIONS) {
      expect(isTakeoffDefinitionsSection(section)).toBe(true);
    }
    for (const control of TAKEOFF_WORKSPACE_FOCUS_CONTROLS) {
      expect(isTakeoffWorkspaceFocusControl(control)).toBe(true);
    }
    for (const invalid of [null, undefined, 42, true, {}, [], "tables", "schema", "Objects"]) {
      expect(isTakeoffWorkspaceView(invalid)).toBe(false);
      expect(isTakeoffPrimaryView(invalid)).toBe(false);
      expect(isTakeoffDefinitionsSection(invalid)).toBe(false);
      expect(isTakeoffWorkspaceFocusControl(invalid)).toBe(false);
    }
    expect(isTakeoffWorkspaceView("definitions")).toBe(true);
    expect(isTakeoffPrimaryView("definitions")).toBe(false);
    expect(isTakeoffDefinitionsSection("tables")).toBe(false);
  });
});

describe("takeoff workspace target normalization", () => {
  it("defaults to Mängdscheman and returns fresh default copies", () => {
    expect(defaultTakeoffWorkspaceTarget()).toEqual({ view: "schedules" });
    expect(normalizeTakeoffWorkspaceTarget()).toEqual({ view: "schedules" });
    expect(normalizeTakeoffWorkspaceTarget(undefined)).toEqual({ view: "schedules" });
    expect(normalizeTakeoffWorkspaceTarget(null)).toEqual({ view: "schedules" });
    expect(normalizeTakeoffWorkspaceTarget({})).toEqual({ view: "schedules" });
    const first = defaultTakeoffWorkspaceTarget();
    first.view = "order";
    expect(defaultTakeoffWorkspaceTarget()).toEqual({ view: "schedules" });
  });

  it("maps every primary view and drops a section from a primary view", () => {
    for (const view of TAKEOFF_PRIMARY_VIEWS) {
      const expected: TakeoffWorkspaceTarget = { view };
      expect(normalizeTakeoffWorkspaceTarget({ view })).toEqual(expected);
      expect(normalizeTakeoffWorkspaceTarget({ view, section: "objects" })).toEqual(expected);
    }
  });

  it("normalizes every Definitioner section and defaults missing or invalid sections", () => {
    for (const section of TAKEOFF_DEFINITIONS_SECTIONS) {
      expect(normalizeTakeoffWorkspaceTarget({ view: "definitions", section })).toEqual({
        view: "definitions",
        section,
      });
      expect(normalizeTakeoffWorkspaceTarget({ section })).toEqual({
        view: "definitions",
        section,
      });
    }
    expect(normalizeTakeoffWorkspaceTarget({ view: "definitions" })).toEqual({
      view: "definitions",
      section: "objects",
    });
    expect(normalizeTakeoffWorkspaceTarget({ view: "definitions", section: "tables" })).toEqual({
      view: "definitions",
      section: "objects",
    });
    expect(normalizeTakeoffWorkspaceTarget({ view: "definitions", section: "schema" })).toEqual({
      view: "definitions",
      section: "objects",
    });
  });

  it("keeps focusId, focusControl and pulse hints while normalizing their shape", () => {
    expect(
      normalizeTakeoffWorkspaceTarget({
        view: "spaces",
        focusId: " space_1 ",
        focusControl: "customFields",
        pulse: true,
      }),
    ).toEqual({
      view: "spaces",
      focusId: "space_1",
      focusControl: "customFields",
      pulse: true,
    });
    expect(
      normalizeTakeoffWorkspaceTarget({
        view: "definitions",
        section: "fields",
        focusId: "field_fire",
        focusControl: "manageFields",
        pulse: true,
      }),
    ).toEqual({
      view: "definitions",
      section: "fields",
      focusId: "field_fire",
      focusControl: "manageFields",
      pulse: true,
    });
    expect(
      normalizeTakeoffWorkspaceTarget({
        view: "order",
        focusId: "   ",
        focusControl: "bogus",
        pulse: false,
      }),
    ).toEqual({ view: "order" });
  });

  it("ignores invalid and unexpected input without throwing", () => {
    const invalidInputs: unknown[] = [
      null,
      undefined,
      42,
      true,
      "order",
      "objects",
      [],
      ["schedules"],
      () => "order",
    ];
    for (const input of invalidInputs) {
      expect(normalizeTakeoffWorkspaceTarget(input)).toEqual({ view: "schedules" });
    }
    expect(normalizeTakeoffWorkspaceTarget({ view: "bogus" })).toEqual({ view: "schedules" });
    expect(normalizeTakeoffWorkspaceTarget({ view: "bogus", section: "cards" })).toEqual({
      view: "definitions",
      section: "cards",
    });
    expect(normalizeTakeoffWorkspaceTarget({ section: "tables" })).toEqual({ view: "schedules" });
    expect(
      normalizeTakeoffWorkspaceTarget({
        view: "spaces",
        focusId: 42,
        focusControl: "nope",
        pulse: "yes",
      }),
    ).toEqual({ view: "spaces" });
  });

  it("does not alias or mutate caller input", () => {
    const input = {
      view: "definitions" as const,
      section: "objects" as const,
      focusId: "cat_wall",
    };
    const target = normalizeTakeoffWorkspaceTarget(input);
    target.focusId = "changed";
    expect(input.focusId).toBe("cat_wall");
    input.focusId = "after";
    expect(target.focusId).toBe("changed");
    expect(target).not.toBe(input);
  });
});

describe("takeoff workspace target keys and equality", () => {
  it("produces the same key for equivalent normalized targets", () => {
    expect(takeoffWorkspaceTargetKey()).toBe(takeoffWorkspaceTargetKey({ view: "schedules" }));
    expect(takeoffWorkspaceTargetKey({ view: "definitions" })).toBe(
      takeoffWorkspaceTargetKey({ view: "definitions", section: "objects" }),
    );
    expect(takeoffWorkspaceTargetKey({ view: "spaces", focusId: " a ", pulse: false })).toBe(
      takeoffWorkspaceTargetKey({ view: "spaces", focusId: "a" }),
    );
    expect(takeoffWorkspaceTargetKey("nonsense")).toBe(takeoffWorkspaceTargetKey());
    expect(takeoffWorkspaceTargetKey({ view: "definitions", section: "fields" })).toBe(
      takeoffWorkspaceTargetKey({ section: "fields" }),
    );
  });

  it("distinguishes view, section, focus id, focus control and pulse", () => {
    const base = takeoffWorkspaceTargetKey({
      view: "definitions",
      section: "objects",
      focusId: "obj",
    });
    const variants = [
      base,
      takeoffWorkspaceTargetKey({ view: "definitions", section: "fields", focusId: "obj" }),
      takeoffWorkspaceTargetKey({ view: "definitions", section: "objects", focusId: "other" }),
      takeoffWorkspaceTargetKey({
        view: "definitions",
        section: "objects",
        focusId: "obj",
        focusControl: "row",
      }),
      takeoffWorkspaceTargetKey({
        view: "definitions",
        section: "objects",
        focusId: "obj",
        pulse: true,
      }),
    ];
    expect(new Set(variants).size).toBe(variants.length);
  });

  it("compares raw inputs through normalization", () => {
    expect(
      sameTakeoffWorkspaceTarget(
        { view: "definitions", section: "fields" },
        { view: "definitions", section: "fields" },
      ),
    ).toBe(true);
    expect(
      sameTakeoffWorkspaceTarget({ view: "order", section: "fields" }, { view: "order" }),
    ).toBe(true);
    expect(sameTakeoffWorkspaceTarget({ view: "spaces", pulse: false }, { view: "spaces" })).toBe(
      true,
    );
    expect(
      sameTakeoffWorkspaceTarget(
        { view: "spaces", focusId: "a" },
        { view: "spaces", focusId: " a " },
      ),
    ).toBe(true);
    expect(sameTakeoffWorkspaceTarget({ view: "spaces", pulse: true }, { view: "spaces" })).toBe(
      false,
    );
    expect(
      sameTakeoffWorkspaceTarget(
        { view: "definitions", section: "objects" },
        { view: "definitions", section: "cards" },
      ),
    ).toBe(false);
    expect(sameTakeoffWorkspaceTarget({ view: "order" }, { view: "spaces" })).toBe(false);
  });
});

describe("legacy entry aliases", () => {
  it("maps every old Takeoff settings tab to its workspace target", () => {
    expect(LEGACY_TAKEOFF_SETTINGS_TABS).toEqual(["objects", "fields", "tables", "cards"]);
    const expected: Record<string, TakeoffWorkspaceTarget> = {
      objects: { view: "definitions", section: "objects" },
      fields: { view: "definitions", section: "fields" },
      tables: { view: "schedules" },
      cards: { view: "definitions", section: "cards" },
    };
    for (const tab of LEGACY_TAKEOFF_SETTINGS_TABS) {
      expect(legacyTakeoffSettingsTarget({ tab })).toEqual(expected[tab]);
      expect(legacyTakeoffSettingsTarget(tab)).toEqual(expected[tab]);
    }
    const tables = legacyTakeoffSettingsTarget({ tab: "tables" });
    expect(tables).toEqual({ view: "schedules" });
    expect("section" in tables).toBe(false);
  });

  it("obeys focusId for each old settings tab and keeps the old Objects default", () => {
    for (const section of TAKEOFF_DEFINITIONS_SECTIONS) {
      expect(legacyTakeoffSettingsTarget({ tab: section, focusId: "row_1" })).toEqual({
        view: "definitions",
        section,
        focusId: "row_1",
      });
    }
    expect(legacyTakeoffSettingsTarget({ tab: "tables", focusId: "sched_1" })).toEqual({
      view: "schedules",
      focusId: "sched_1",
    });
    expect(legacyTakeoffSettingsTarget({ tab: "objects", focusId: " sched_1 " })).toEqual({
      view: "definitions",
      section: "objects",
      focusId: "sched_1",
    });
    expect(legacyTakeoffSettingsTarget({ tab: "objects", focusId: "  " })).toEqual({
      view: "definitions",
      section: "objects",
    });
    expect(legacyTakeoffSettingsTarget()).toEqual({ view: "definitions", section: "objects" });
    expect(legacyTakeoffSettingsTarget({})).toEqual({ view: "definitions", section: "objects" });
    expect(legacyTakeoffSettingsTarget({ tab: "schema" })).toEqual({
      view: "definitions",
      section: "objects",
    });
  });

  it("ignores invalid settings alias input and does not mutate it", () => {
    for (const invalid of [null, undefined, 42, true, ["tables"], { tab: 42, focusId: 7 }]) {
      expect(legacyTakeoffSettingsTarget(invalid as never)).toEqual({
        view: "definitions",
        section: "objects",
      });
    }
    const input = { tab: "fields" as const, focusId: "field_fire" };
    const alias = legacyTakeoffSettingsTarget(input);
    input.focusId = "changed";
    expect(alias).toEqual({ view: "definitions", section: "fields", focusId: "field_fire" });
  });

  it("maps the old Order, Spaces and workspace entries", () => {
    expect(legacyOrderTarget()).toEqual({ view: "order" });
    expect(legacyWorkspaceTarget()).toEqual({ view: "schedules" });
    expect(legacySpacesTarget()).toEqual({ view: "spaces" });
    expect(legacySpacesTarget({})).toEqual({ view: "spaces" });
    expect(legacySpacesTarget({ revealSpaceId: "space_1" })).toEqual({
      view: "spaces",
      focusId: "space_1",
    });
    expect(legacySpacesTarget(" space_2 ")).toEqual({ view: "spaces", focusId: "space_2" });
    expect(legacySpacesTarget({ revealSpaceId: "  " })).toEqual({ view: "spaces" });
    for (const invalid of [null, undefined, 42, ["space"], { revealSpaceId: 9 }]) {
      expect(legacySpacesTarget(invalid as never)).toEqual({ view: "spaces" });
    }
  });

  it("returns fresh alias targets so mutations never leak to the next call", () => {
    const order = legacyOrderTarget();
    order.view = "spaces";
    expect(legacyOrderTarget()).toEqual({ view: "order" });
    const workspace = legacyWorkspaceTarget();
    workspace.view = "order";
    expect(legacyWorkspaceTarget()).toEqual({ view: "schedules" });
    const spaces = legacySpacesTarget({ revealSpaceId: "space_1" });
    spaces.focusId = "changed";
    expect(legacySpacesTarget({ revealSpaceId: "space_1" })).toEqual({
      view: "spaces",
      focusId: "space_1",
    });
  });
});

describe("takeoff workspace session state", () => {
  it("derives project identity from project id and document hashes", () => {
    expect(
      takeoffWorkspaceProjectIdentity({
        id: "project_1",
        documents: [{ sha256: "aaa" }, { sha256: "bbb" }],
      }),
    ).toBe("project_1\u0000aaa+bbb");
    expect(takeoffWorkspaceProjectIdentity({ id: "project_1", documents: [] })).toBe(
      "project_1\u0000",
    );
    expect(takeoffWorkspaceProjectIdentity({ id: "project_1" })).toBe("project_1\u0000");
    expect(takeoffWorkspaceProjectIdentity(null)).toBe("");
    expect(takeoffWorkspaceProjectIdentity(undefined)).toBe("");
    expect(takeoffWorkspaceProjectIdentity({ id: "", documents: [] })).toBe("");
    expect(takeoffWorkspaceProjectIdentity({ id: 7, documents: "bad" } as never)).toBe("");
    expect(
      takeoffWorkspaceProjectIdentity({
        id: "p",
        documents: [null, { sha256: 7 }, { sha256: "ok" }] as never,
      }),
    ).toBe("p\u0000++ok");
  });

  it("creates the default state with fresh arrays and validated identity", () => {
    const state = createTakeoffWorkspaceSessionState();
    expect(state).toEqual({
      projectIdentity: "",
      view: "schedules",
      definitionsSection: "objects",
      selectedScheduleId: null,
      selectedRowIds: [],
      scheduleRailSearch: "",
      scheduleViews: {},
      collapsedGroups: {},
      orderSelectedRowKey: null,
      orderKpiTrace: null,
      definitionsObjectsFilter: { search: "", kind: "all" },
      definitionsFieldsFilter: { search: "", scope: "all" },
      definitionsObjectSelection: null,
      definitionsFieldSelection: null,
      definitionsCardSelection: null,
    });
    expect(createTakeoffWorkspaceSessionState("p1")).toEqual({
      ...state,
      projectIdentity: "p1",
    });
    expect(createTakeoffWorkspaceSessionState(42)).toEqual(state);
    const other = createTakeoffWorkspaceSessionState();
    expect(state.selectedRowIds).not.toBe(other.selectedRowIds);
    expect(state.scheduleViews).not.toBe(other.scheduleViews);
    expect(state.collapsedGroups).not.toBe(other.collapsedGroups);
    expect(state.definitionsObjectsFilter).not.toBe(other.definitionsObjectsFilter);
    expect(state.definitionsFieldsFilter).not.toBe(other.definitionsFieldsFilter);
    state.selectedRowIds.push("row_a");
    expect(other.selectedRowIds).toEqual([]);
  });

  it("clones state defensively and sanitizes invalid fields", () => {
    const original: TakeoffWorkspaceSessionState = {
      projectIdentity: "p1",
      view: "definitions",
      definitionsSection: "fields",
      selectedScheduleId: "sched_1",
      selectedRowIds: ["row_a", "row_b"],
      scheduleRailSearch: "wall",
      scheduleViews: {
        sched_1: {
          filters: { categoryId: "cat_wall" },
          search: "door",
          groupBy: "category",
          hiddenColumnIds: ["c2"],
        },
      },
      collapsedGroups: { sched_1: ["category:wall"] },
      orderSelectedRowKey: null,
      orderKpiTrace: null,
      definitionsObjectsFilter: { search: "wall", kind: "measured" },
      definitionsFieldsFilter: { search: "fire", scope: "space" },
      definitionsObjectSelection: "cat_wall",
      definitionsFieldSelection: "field_fire",
      definitionsCardSelection: "wallLength",
    };
    const copy = cloneTakeoffWorkspaceSessionState(original);
    expect(copy).toEqual(original);
    expect(copy).not.toBe(original);
    expect(copy.selectedRowIds).not.toBe(original.selectedRowIds);
    expect(copy.scheduleViews.sched_1).not.toBe(original.scheduleViews.sched_1);
    expect(copy.scheduleViews.sched_1.hiddenColumnIds).not.toBe(
      original.scheduleViews.sched_1.hiddenColumnIds,
    );
    expect(copy.collapsedGroups.sched_1).not.toBe(original.collapsedGroups.sched_1);
    expect(copy.definitionsObjectsFilter).not.toBe(original.definitionsObjectsFilter);
    expect(copy.definitionsFieldsFilter).not.toBe(original.definitionsFieldsFilter);
    copy.selectedRowIds.push("row_c");
    copy.selectedScheduleId = "sched_2";
    copy.scheduleRailSearch = "changed";
    copy.scheduleViews.sched_1.hiddenColumnIds.push("c3");
    copy.collapsedGroups.sched_1.push("category:floor");
    copy.definitionsObjectsFilter.search = "door";
    copy.definitionsObjectsFilter.kind = "counted";
    copy.definitionsFieldsFilter.search = "tenant";
    copy.definitionsFieldsFilter.scope = "space";
    expect(original.selectedRowIds).toEqual(["row_a", "row_b"]);
    expect(original.selectedScheduleId).toBe("sched_1");
    expect(original.scheduleRailSearch).toBe("wall");
    expect(original.scheduleViews.sched_1.hiddenColumnIds).toEqual(["c2"]);
    expect(original.collapsedGroups.sched_1).toEqual(["category:wall"]);
    expect(original.definitionsObjectsFilter).toEqual({ search: "wall", kind: "measured" });
    expect(original.definitionsFieldsFilter).toEqual({ search: "fire", scope: "space" });
    original.selectedRowIds[0] = "changed";
    expect(copy.selectedRowIds[0]).toBe("row_a");

    expect(
      cloneTakeoffWorkspaceSessionState({
        projectIdentity: 42,
        view: "schema",
        definitionsSection: "tables",
        selectedScheduleId: 7,
        selectedRowIds: [" row_a ", "row_a", "", 7, "row_b"],
        scheduleRailSearch: 7,
        scheduleViews: {
          " sched_1 ": { filters: { pageId: "page_1" }, hiddenColumnIds: [" c1 ", "c1"] },
        },
        collapsedGroups: { sched_1: [" a ", "a", 7] },
        definitionsObjectsFilter: { search: 7, kind: "bogus" },
        definitionsFieldsFilter: { search: 4, scope: "bogus" },
        definitionsObjectSelection: "  ",
        definitionsFieldSelection: 9,
        definitionsCardSelection: 12,
      } as never),
    ).toEqual({
      projectIdentity: "",
      view: "schedules",
      definitionsSection: "objects",
      selectedScheduleId: null,
      selectedRowIds: ["row_a", "row_b"],
      scheduleRailSearch: "",
      scheduleViews: {
        sched_1: { filters: { pageId: "page_1" }, search: "", hiddenColumnIds: ["c1"] },
      },
      collapsedGroups: { sched_1: ["a"] },
      orderSelectedRowKey: null,
      orderKpiTrace: null,
      definitionsObjectsFilter: { search: "", kind: "all" },
      definitionsFieldsFilter: { search: "", scope: "all" },
      definitionsObjectSelection: null,
      definitionsFieldSelection: null,
      definitionsCardSelection: null,
    });
    expect(cloneTakeoffWorkspaceSessionState(null)).toEqual(createTakeoffWorkspaceSessionState());
    expect(cloneTakeoffWorkspaceSessionState(undefined)).toEqual(
      createTakeoffWorkspaceSessionState(),
    );
  });

  it("keeps session state for the same project identity and resets it for a new one", () => {
    const state: TakeoffWorkspaceSessionState = {
      projectIdentity: "p1\u0000aaa",
      view: "definitions",
      definitionsSection: "cards",
      selectedScheduleId: "sched_1",
      selectedRowIds: ["row_a"],
      scheduleRailSearch: "q",
      scheduleViews: {
        sched_1: { filters: {}, search: "x", hiddenColumnIds: ["c1"] },
      },
      collapsedGroups: { sched_1: ["category:wall"] },
      orderSelectedRowKey: null,
      orderKpiTrace: null,
      definitionsObjectsFilter: { search: "door", kind: "counted" },
      definitionsFieldsFilter: { search: "note", scope: "measurement" },
      definitionsObjectSelection: "type_door",
      definitionsFieldSelection: "field_note",
      definitionsCardSelection: "customcard_1",
    };
    const same = syncTakeoffWorkspaceSession(state, "p1\u0000aaa");
    expect(same).toEqual(state);
    expect(same).not.toBe(state);
    expect(same.selectedRowIds).not.toBe(state.selectedRowIds);
    expect(same.scheduleViews.sched_1).not.toBe(state.scheduleViews.sched_1);
    expect(same.collapsedGroups.sched_1).not.toBe(state.collapsedGroups.sched_1);
    expect(same.definitionsObjectsFilter).not.toBe(state.definitionsObjectsFilter);
    expect(same.definitionsFieldsFilter).not.toBe(state.definitionsFieldsFilter);
    state.selectedRowIds.push("row_b");
    expect(same.selectedRowIds).toEqual(["row_a"]);

    const changed = syncTakeoffWorkspaceSession(state, "p2\u0000bbb");
    expect(changed).toEqual(createTakeoffWorkspaceSessionState("p2\u0000bbb"));
    expect(state.view).toBe("definitions");
    expect(state.selectedScheduleId).toBe("sched_1");
    expect(syncTakeoffWorkspaceSession(null, "p3")).toEqual(
      createTakeoffWorkspaceSessionState("p3"),
    );
    expect(syncTakeoffWorkspaceSession(undefined, "p3")).toEqual(
      createTakeoffWorkspaceSessionState("p3"),
    );
    expect(syncTakeoffWorkspaceSession(state, 42)).toEqual(createTakeoffWorkspaceSessionState(""));
  });

  it("exposes the active view and Definitioner section as a normalized target", () => {
    const state = {
      ...createTakeoffWorkspaceSessionState("p1"),
      view: "definitions" as const,
      definitionsSection: "fields" as const,
    };
    expect(activeTakeoffWorkspaceTarget(state)).toEqual({
      view: "definitions",
      section: "fields",
    });
    expect(activeTakeoffWorkspaceTarget({ ...state, view: "order" })).toEqual({ view: "order" });
    expect(
      activeTakeoffWorkspaceTarget({ ...state, view: "order", definitionsSection: "cards" }),
    ).toEqual({ view: "order" });
    expect(activeTakeoffWorkspaceTarget({ view: "schema" } as never)).toEqual({
      view: "schedules",
    });
    expect(activeTakeoffWorkspaceTarget(null)).toEqual({ view: "schedules" });
  });

  it("applies only navigation fields from a target and keeps selection intact", () => {
    let state = createTakeoffWorkspaceSessionState("p1");
    state = selectTakeoffWorkspaceSchedule(state, "sched_1");
    state = selectTakeoffWorkspaceRows(state, ["row_a"]);
    const next = applyTakeoffWorkspaceTarget(state, {
      view: "definitions",
      section: "fields",
      focusId: "field_fire",
      pulse: true,
    });
    expect(next).toEqual({
      projectIdentity: "p1",
      view: "definitions",
      definitionsSection: "fields",
      selectedScheduleId: "sched_1",
      selectedRowIds: ["row_a"],
      scheduleRailSearch: "",
      scheduleViews: {},
      collapsedGroups: {},
      orderSelectedRowKey: null,
      orderKpiTrace: null,
      definitionsObjectsFilter: { search: "", kind: "all" },
      definitionsFieldsFilter: { search: "", scope: "all" },
      definitionsObjectSelection: null,
      definitionsFieldSelection: null,
      definitionsCardSelection: null,
    });
    expect(state.view).toBe("schedules");
    expect(state.definitionsSection).toBe("objects");
    expect(next.selectedRowIds).not.toBe(state.selectedRowIds);

    const order = applyTakeoffWorkspaceTarget(next, { view: "order" });
    expect(order.view).toBe("order");
    expect(order.definitionsSection).toBe("fields");
    const invalid = applyTakeoffWorkspaceTarget(order, { view: "bogus" as never });
    expect(invalid.view).toBe("schedules");
    expect(invalid.definitionsSection).toBe("fields");
    expect(applyTakeoffWorkspaceTarget(null, { view: "spaces" })).toEqual({
      ...createTakeoffWorkspaceSessionState(""),
      view: "spaces",
    });
  });

  it("keeps the Definitioner objects filter session-only and sanitized", () => {
    const base = createTakeoffWorkspaceSessionState("p1");
    const selected = setTakeoffWorkspaceDefinitionsFilter(base, {
      search: " wal ",
      kind: "measured",
    });
    expect(selected.definitionsObjectsFilter).toEqual({ search: " wal ", kind: "measured" });
    expect(base.definitionsObjectsFilter).toEqual({ search: "", kind: "all" });
    expect(
      setTakeoffWorkspaceDefinitionsFilter(selected, { kind: "counted" }).definitionsObjectsFilter,
    ).toEqual({ search: " wal ", kind: "counted" });
    expect(
      setTakeoffWorkspaceDefinitionsFilter(selected, { search: "x", kind: "bogus" } as never)
        .definitionsObjectsFilter,
    ).toEqual({ search: "x", kind: "all" });
    expect(
      setTakeoffWorkspaceDefinitionsFilter(selected, { search: "", kind: "all" })
        .definitionsObjectsFilter,
    ).toEqual({ search: "", kind: "all" });
    expect(
      setTakeoffWorkspaceDefinitionsFilter(selected, { search: 7, kind: 9 } as never)
        .definitionsObjectsFilter,
    ).toEqual({ search: "", kind: "all" });
    expect(syncTakeoffWorkspaceSession(selected, "p1").definitionsObjectsFilter).toEqual({
      search: " wal ",
      kind: "measured",
    });
    expect(syncTakeoffWorkspaceSession(selected, "p2").definitionsObjectsFilter).toEqual({
      search: "",
      kind: "all",
    });
  });
  it("keeps the Definitioner fields filter session-only and sanitized", () => {
    const base = createTakeoffWorkspaceSessionState("p1");
    const filtered = setTakeoffWorkspaceDefinitionsFieldsFilter(base, {
      search: " fire ",
      scope: "space",
    });
    expect(filtered.definitionsFieldsFilter).toEqual({ search: " fire ", scope: "space" });
    expect(base.definitionsFieldsFilter).toEqual({ search: "", scope: "all" });
    expect(
      setTakeoffWorkspaceDefinitionsFieldsFilter(filtered, { scope: "bogus" } as never)
        .definitionsFieldsFilter,
    ).toEqual({ search: " fire ", scope: "all" });
    expect(
      setTakeoffWorkspaceDefinitionsFieldsFilter(filtered, { search: 7 } as never)
        .definitionsFieldsFilter,
    ).toEqual({ search: "", scope: "space" });
    expect(cloneTakeoffWorkspaceSessionState(filtered).definitionsFieldsFilter).not.toBe(
      filtered.definitionsFieldsFilter,
    );
    expect(syncTakeoffWorkspaceSession(filtered, "p1").definitionsFieldsFilter).toEqual({
      search: " fire ",
      scope: "space",
    });
    expect(syncTakeoffWorkspaceSession(filtered, "p2").definitionsFieldsFilter).toEqual({
      search: "",
      scope: "all",
    });
  });
  it("keeps Definitioner object and field selections session-only and resets them", () => {
    const base = createTakeoffWorkspaceSessionState("p1");
    const object = selectTakeoffWorkspaceDefinitionsObject(base, " cat_wall ");
    expect(object.definitionsObjectSelection).toBe("cat_wall");
    expect(base.definitionsObjectSelection).toBeNull();
    expect(selectTakeoffWorkspaceDefinitionsObject(object, "  ").definitionsObjectSelection).toBe(
      null,
    );
    expect(selectTakeoffWorkspaceDefinitionsObject(object, 7).definitionsObjectSelection).toBe(
      null,
    );
    const field = selectTakeoffWorkspaceDefinitionsField(object, " field_fire ");
    expect(field.definitionsFieldSelection).toBe("field_fire");
    expect(field.definitionsObjectSelection).toBe("cat_wall");
    expect(selectTakeoffWorkspaceDefinitionsField(field, 7).definitionsFieldSelection).toBeNull();
    expect(cloneTakeoffWorkspaceSessionState(field)).toEqual(field);
    expect(cloneTakeoffWorkspaceSessionState(field)).not.toBe(field);
    const same = syncTakeoffWorkspaceSession(field, "p1");
    expect(same.definitionsObjectSelection).toBe("cat_wall");
    expect(same.definitionsFieldSelection).toBe("field_fire");
    const reset = syncTakeoffWorkspaceSession(field, "p2");
    expect(reset.definitionsObjectSelection).toBeNull();
    expect(reset.definitionsFieldSelection).toBeNull();
    const card = selectTakeoffWorkspaceDefinitionsCard(field, " customcard_win ");
    expect(card.definitionsCardSelection).toBe("customcard_win");
    expect(field.definitionsCardSelection).toBeNull();
    expect(selectTakeoffWorkspaceDefinitionsCard(card, "  ").definitionsCardSelection).toBeNull();
    expect(selectTakeoffWorkspaceDefinitionsCard(card, 7).definitionsCardSelection).toBeNull();
    expect(syncTakeoffWorkspaceSession(card, "p1").definitionsCardSelection).toBe("customcard_win");
    expect(syncTakeoffWorkspaceSession(card, "p2").definitionsCardSelection).toBeNull();
  });
  it("selects schedules and rows with defended, deduplicated copies", () => {
    const base = createTakeoffWorkspaceSessionState("p1");
    const selected = selectTakeoffWorkspaceSchedule(base, " sched_1 ");
    expect(selected.selectedScheduleId).toBe("sched_1");
    expect(base.selectedScheduleId).toBeNull();
    expect(selectTakeoffWorkspaceSchedule(selected, "  ").selectedScheduleId).toBeNull();
    expect(selectTakeoffWorkspaceSchedule(selected, 7).selectedScheduleId).toBeNull();

    const rows = selectTakeoffWorkspaceRows(base, [" row_a ", "row_a", "", "row_b"]);
    expect(rows.selectedRowIds).toEqual(["row_a", "row_b"]);
    expect(base.selectedRowIds).toEqual([]);
    const input = ["row_c"];
    const copied = selectTakeoffWorkspaceRows(base, input);
    input.push("row_d");
    expect(copied.selectedRowIds).toEqual(["row_c"]);
    expect(selectTakeoffWorkspaceRows(base, null).selectedRowIds).toEqual([]);
  });
});
