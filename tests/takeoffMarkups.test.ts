// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { takeoffExcludedNoticeCount } from "../src/features/quantities";
import {
  BUILT_IN_TAKEOFF_EXCLUDED_VIEW_ID,
  defaultMarkupsViewSettings,
  normalizeMarkupsViews,
  settingsForView,
  takeoffExcludedPresetSettings,
  viewFromSettings,
} from "../src/model/markups";
import { setItemsTakeoffExcluded } from "../src/model/commands";
import { addLayer, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { calculateQuantities } from "../src/model/quantity";
import type { MarkupItem, MarkupsView, Project, SelectionRef } from "../src/model/types";
import { store } from "../src/state/store";
import { markupRowElement } from "../src/ui/markups/rows";
import { filteredRows, type MarkupRow } from "../src/ui/markups/rowModel";
import type { PanelActions } from "../src/ui/panels";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
}

let counter = 0;
function add(
  project: Project,
  layerId: string,
  patch: Partial<MarkupItem> & Pick<MarkupItem, "kind">,
): MarkupItem {
  counter += 1;
  const item: MarkupItem = {
    id: `takeoff_item_${counter}`,
    pageId: pageIdFor(1),
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { ...SCALE },
    categoryId: project.categories[0].id,
    createdAt: NOW,
    updatedAt: NOW,
    ...patch,
  };
  const layer = project.layers.find((candidate) => candidate.id === layerId)!;
  layer.items.push(item);
  return item;
}

function refOf(item: MarkupItem, layerId: string): SelectionRef {
  return { layerId, itemId: item.id };
}

describe("setItemsTakeoffExcluded bulk command", () => {
  it("changes a mixed selection once each and reports locked and hidden skips", () => {
    const project = makeProject();
    const measure = layersForKind(project, "measure")[0];
    const lockedLayer = addLayer(project, "measure", pageIdFor(1));
    lockedLayer.locked = true;
    const hiddenLayer = addLayer(project, "measure", pageIdFor(1));
    hiddenLayer.visible = false;

    const normal = add(project, measure.id, { kind: "length" });
    const already = add(project, measure.id, { kind: "length", excludedFromTakeoff: true });
    const itemLocked = add(project, measure.id, { kind: "length", locked: true });
    const layerLocked = add(project, lockedLayer.id, { kind: "length" });
    const itemHidden = add(project, measure.id, { kind: "length", visible: false });
    const layerHidden = add(project, hiddenLayer.id, { kind: "length" });
    const refs = [
      refOf(normal, measure.id),
      refOf(already, measure.id),
      refOf(itemLocked, measure.id),
      refOf(layerLocked, lockedLayer.id),
      refOf(itemHidden, measure.id),
      refOf(layerHidden, hiddenLayer.id),
    ];

    const result = setItemsTakeoffExcluded(project, refs, true);
    expect(result).toMatchObject({
      changed: 1,
      skippedLocked: 2,
      skippedHidden: 2,
      skippedLayerHidden: 0,
    });
    expect(normal.excludedFromTakeoff).toBe(true);
    expect(normal.updatedAt).not.toBe(NOW);
    // Already-excluded keeps its timestamp: it was not changed again.
    expect(already.excludedFromTakeoff).toBe(true);
    expect(already.updatedAt).toBe(NOW);
    // Skipped items keep their flag exactly as they were.
    expect(itemLocked.excludedFromTakeoff).toBeUndefined();
    expect(layerLocked.excludedFromTakeoff).toBeUndefined();
    expect(itemHidden.excludedFromTakeoff).toBeUndefined();
    expect(layerHidden.excludedFromTakeoff).toBeUndefined();
    // Nothing else about the items moved.
    expect(normal.visible).toBeUndefined();
    expect(normal.locked).toBeUndefined();
    expect(hiddenLayer.visible).toBe(false);
  });

  it("is idempotent and puts items back in the other direction", () => {
    const project = makeProject();
    const measure = layersForKind(project, "measure")[0];
    const item = add(project, measure.id, { kind: "length" });
    const refs = [refOf(item, measure.id)];

    expect(setItemsTakeoffExcluded(project, refs, true).changed).toBe(1);
    expect(setItemsTakeoffExcluded(project, refs, true)).toMatchObject({
      changed: 0,
      skippedLocked: 0,
      skippedHidden: 0,
    });

    expect(setItemsTakeoffExcluded(project, refs, false).changed).toBe(1);
    expect(item.excludedFromTakeoff).toBeUndefined();
    expect(setItemsTakeoffExcluded(project, refs, false).changed).toBe(0);
  });

  it("leaves a hidden excluded item excluded when asked to include it", () => {
    const project = makeProject();
    const measure = layersForKind(project, "measure")[0];
    const item = add(project, measure.id, {
      kind: "length",
      visible: false,
      excludedFromTakeoff: true,
    });

    const result = setItemsTakeoffExcluded(project, [refOf(item, measure.id)], false);
    expect(result).toMatchObject({ changed: 0, skippedHidden: 1 });
    expect(item.excludedFromTakeoff).toBe(true);
    expect(item.updatedAt).toBe(NOW);
  });
});

describe("Markups takeoff filter and views", () => {
  function projectWithStates() {
    const project = makeProject();
    const measure = layersForKind(project, "measure")[0];
    const counted = add(project, measure.id, { kind: "length" });
    const excluded = add(project, measure.id, { kind: "length", excludedFromTakeoff: true });
    const draw = layersForKind(project, "draw")[0];
    const drawing = add(project, draw.id, { kind: "rect" });
    return { project, counted, excluded, drawing };
  }

  it("filters included and excluded rows through the shared predicate", () => {
    const { project, counted, excluded, drawing } = projectWithStates();
    const base = defaultMarkupsViewSettings();

    const all = filteredRows(project, base, null).map((row: MarkupRow) => row.item.id);
    expect(all).toContain(counted.id);
    expect(all).toContain(excluded.id);

    const onlyExcluded = filteredRows(project, { ...base, takeoffState: "excluded" }, null).map(
      (row: MarkupRow) => row.item.id,
    );
    expect(onlyExcluded).toEqual([excluded.id]);

    const onlyIncluded = filteredRows(project, { ...base, takeoffState: "included" }, null).map(
      (row: MarkupRow) => row.item.id,
    );
    expect(onlyIncluded).toContain(counted.id);
    expect(onlyIncluded).toContain(drawing.id);
    expect(onlyIncluded).not.toContain(excluded.id);
  });

  it("round-trips the takeoff dimension through saved views", () => {
    const settings = { ...defaultMarkupsViewSettings(), takeoffState: "excluded" as const };
    const view = viewFromSettings("view_takeoff", "Mine", settings);
    expect(view.takeoffState).toBe("excluded");
    expect(settingsForView(view)).toEqual(settings);

    const normalized = normalizeMarkupsViews([view], new Set());
    expect(normalized[0].takeoffState).toBe("excluded");
    expect(settingsForView(normalized[0]).takeoffState).toBe("excluded");
  });

  it("treats a legacy view without the field as all and stores no all marker", () => {
    const legacy: MarkupsView = {
      id: "view_legacy",
      name: "Legacy",
      columns: ["name"],
      pageFilter: "all",
      typeFilter: "all",
      categoryId: null,
      symbolCategory: null,
      countType: null,
      search: "",
      groupBy: [],
      sort: null,
    };
    expect(settingsForView(legacy).takeoffState).toBe("all");

    const normalized = normalizeMarkupsViews([legacy], new Set());
    expect(normalized[0].takeoffState).toBeUndefined();
    expect(settingsForView(normalized[0]).takeoffState).toBe("all");

    const invalid = normalizeMarkupsViews(
      [{ ...legacy, id: "view_bad", name: "Bad", takeoffState: "sometimes" as never }],
      new Set(),
    );
    expect(invalid[0].takeoffState).toBeUndefined();

    // Saving an `all` view does not add the field either.
    expect(
      viewFromSettings("view_all", "All", defaultMarkupsViewSettings()).takeoffState,
    ).toBeUndefined();
  });

  it("exposes the built-in preset as session settings only", () => {
    const preset = takeoffExcludedPresetSettings();
    expect(preset.takeoffState).toBe("excluded");
    expect(BUILT_IN_TAKEOFF_EXCLUDED_VIEW_ID).toContain("builtin");
    const project = makeProject();
    expect(project.markupsViews.some((view) => view.id === BUILT_IN_TAKEOFF_EXCLUDED_VIEW_ID)).toBe(
      false,
    );
  });
});

describe("Markups row takeoff state rendering", () => {
  afterEach(() => {
    store.project = null;
    document.body.innerHTML = "";
  });

  function actionsStub(): PanelActions {
    return {
      refresh: () => undefined,
      goToPage: () => undefined,
      navigateToItem: () => undefined,
      moveSelectionToLayer: () => undefined,
    } as unknown as PanelActions;
  }

  it("shows the crossed calculator with text when excluded and sr-only text when counted", () => {
    const project = makeProject();
    const measure = layersForKind(project, "measure")[0];
    const excluded = add(project, measure.id, { kind: "length", excludedFromTakeoff: true });
    const counted = add(project, measure.id, { kind: "length" });
    store.project = project;

    const excludedRow = markupRowElement(
      { item: excluded, layer: measure },
      ["name"],
      actionsStub(),
      () => undefined,
    );
    document.body.append(excludedRow);
    expect(excludedRow.classList.contains("is-takeoff-excluded")).toBe(true);
    expect(excludedRow.querySelector(".markups-takeoff-state")?.textContent).toContain(
      "Outside takeoff",
    );
    expect(excludedRow.querySelector(".markups-takeoff-state svg")).not.toBeNull();

    const countedRow = markupRowElement(
      { item: counted, layer: measure },
      ["name"],
      actionsStub(),
      () => undefined,
    );
    document.body.append(countedRow);
    expect(countedRow.classList.contains("is-takeoff-excluded")).toBe(false);
    expect(countedRow.querySelector(".markups-takeoff-state")).toBeNull();
    expect(countedRow.querySelector(".markups-visually-hidden")?.textContent).toBe(
      "Counted in takeoff",
    );
  });
});

describe("Order notice count", () => {
  it("mirrors the takeoffExcluded tally and clears when items come back", () => {
    const project = makeProject();
    const measure = layersForKind(project, "measure")[0];
    const item = add(project, measure.id, { kind: "length", excludedFromTakeoff: true });

    const withExcluded = calculateQuantities(project, { page: "all" });
    expect(takeoffExcludedNoticeCount(withExcluded)).toBe(1);
    expect(takeoffExcludedNoticeCount({ takeoffExcluded: 0 })).toBe(0);

    setItemsTakeoffExcluded(project, [refOf(item, measure.id)], false);
    const restored = calculateQuantities(project, { page: "all" });
    expect(takeoffExcludedNoticeCount(restored)).toBe(0);
  });
});
