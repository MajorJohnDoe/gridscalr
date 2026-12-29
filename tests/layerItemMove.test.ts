import { describe, expect, it } from "vitest";
import {
  itemDragStartRejection,
  itemDropLabelAbove,
  itemDropTargetId,
  itemLayerMoveRejection,
  itemSourceKind,
  itemTargetHidden,
} from "../src/features/layerTree";
import {
  addItem,
  addLayer,
  createLayer,
  createProject,
  defaultDocument,
  itemIsVisible,
  layersForKind,
  moveItemsToLayer,
} from "../src/model/layers";
import { buildLayerHierarchy } from "../src/model/layerHierarchy";
import type { MarkupItem, Project } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

function makeItem(id: string, page = 1): MarkupItem {
  const now = "2026-01-01T00:00:00.000Z";
  return {
    id,
    pageId: pageIdFor(page),
    kind: "length",
    points: [
      { x: 1, y: 2 },
      { x: 30, y: 40 },
    ],
    color: "#e30613",
    strokeWidth: 1.5,
    label: "Wall",
    categoryId: "cat_default",
    room: "R1",
    custom: { field_fire: "EI30" },
    createdAt: now,
    updatedAt: now,
  };
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
}

function measurePair(): {
  project: Project;
  source: ReturnType<typeof layersForKind>[number];
  target: ReturnType<typeof layersForKind>[number];
} {
  const project = makeProject();
  const source = layersForKind(project, "measure")[0];
  const target = addLayer(project, "measure");
  addItem(project, source.id, makeItem("item_a"));
  return { project, source, target };
}

describe("item layer move rules", () => {
  it("allows a measurement to move between unlocked measurement layers", () => {
    const { project, source, target } = measurePair();
    const ref = { layerId: source.id, itemId: "item_a" };
    expect(itemSourceKind(project, ref)).toBe("measure");
    expect(itemDragStartRejection(project, ref)).toBeNull();
    expect(itemLayerMoveRejection(project, ref, target.id)).toBeNull();
  });

  it("rejects drawing layers, the same layer and missing targets", () => {
    const { project, source } = measurePair();
    const draw = layersForKind(project, "draw")[0];
    const ref = { layerId: source.id, itemId: "item_a" };
    expect(itemLayerMoveRejection(project, ref, draw.id)).toBe("kind");
    expect(itemLayerMoveRejection(project, ref, source.id)).toBe("same");
    expect(itemLayerMoveRejection(project, ref, "missing")).toBe("unknown");
    expect(
      itemLayerMoveRejection(project, { layerId: source.id, itemId: "missing" }, source.id),
    ).toBe("unknown");
  });

  it("rejects a locked source item or its locked layer and group", () => {
    const { project, source, target } = measurePair();
    const ref = { layerId: source.id, itemId: "item_a" };
    const item = source.items[0];
    item.locked = true;
    expect(itemDragStartRejection(project, ref)).toBe("lockedItem");
    expect(itemLayerMoveRejection(project, ref, target.id)).toBe("lockedItem");
    item.locked = false;

    const group = createLayer("measure", "Locked group");
    source.parentId = group.id;
    project.layers.push(group);
    group.locked = true;
    expect(itemDragStartRejection(project, ref)).toBe("lockedItem");
    expect(itemLayerMoveRejection(project, ref, target.id)).toBe("lockedItem");
  });

  it("rejects a locked target layer or its locked group", () => {
    const { project, source, target } = measurePair();
    const ref = { layerId: source.id, itemId: "item_a" };
    target.locked = true;
    expect(itemLayerMoveRejection(project, ref, target.id)).toBe("lockedTarget");
    target.locked = false;

    const group = createLayer("measure", "Locked group");
    target.parentId = group.id;
    project.layers.push(group);
    group.locked = true;
    expect(itemLayerMoveRejection(project, ref, target.id)).toBe("lockedTarget");
  });

  it("allows hidden targets and items but reports the hidden target", () => {
    const { project, source, target } = measurePair();
    const ref = { layerId: source.id, itemId: "item_a" };
    source.items[0].visible = false;
    expect(itemDragStartRejection(project, ref)).toBeNull();
    expect(itemLayerMoveRejection(project, ref, target.id)).toBeNull();
    expect(itemTargetHidden(project, ref, target.id)).toBe(false);
    source.items[0].visible = true;
    target.visible = false;
    expect(itemLayerMoveRejection(project, ref, target.id)).toBeNull();
    expect(itemTargetHidden(project, ref, target.id)).toBe(true);
  });

  it("keeps locked-group items in place in the shared move operation", () => {
    const { project, source, target } = measurePair();
    const group = createLayer("measure", "Locked group");
    source.parentId = group.id;
    project.layers.push(group);
    group.locked = true;
    const result = moveItemsToLayer(project, [{ layerId: source.id, itemId: "item_a" }], target.id);
    expect(result.moved).toBe(0);
    expect(result.skipped).toBe(1);
    expect(source.items.map((item) => item.id)).toEqual(["item_a"]);
    expect(target.items).toHaveLength(0);
  });

  it("rejects moving a drawing item into a measurement layer", () => {
    const project = makeProject();
    const draw = layersForKind(project, "draw")[0];
    const measure = layersForKind(project, "measure")[0];
    addItem(project, draw.id, { ...makeItem("item_draw"), kind: "text" });
    const ref = { layerId: draw.id, itemId: "item_draw" };
    expect(itemLayerMoveRejection(project, ref, measure.id)).toBe("kind");
    expect(itemSourceKind(project, ref)).toBe("draw");
  });

  it("uses pure viewport rectangles for hit-testing layer nodes", () => {
    const rects = [
      { id: "a", left: 0, right: 200, top: 0, bottom: 40 },
      { id: "b", left: 0, right: 200, top: 60, bottom: 100 },
    ];
    expect(itemDropTargetId(rects, 50, 20)).toBe("a");
    expect(itemDropTargetId(rects, 50, 80)).toBe("b");
    expect(itemDropTargetId(rects, 250, 20)).toBeNull();
    expect(itemDropTargetId(rects, 50, 50)).toBeNull();
  });

  it("places a drop label above only near the bottom of the visible viewport", () => {
    const viewport = { top: 40, bottom: 400 };
    expect(itemDropLabelAbove({ top: 380, bottom: 394 }, viewport)).toBe(true);
    expect(itemDropLabelAbove({ top: 300, bottom: 320 }, viewport)).toBe(false);
    expect(itemDropLabelAbove({ top: 10, bottom: 30 }, viewport)).toBe(false);
    // A tall list content box below the viewport must not hide the label.
    expect(itemDropLabelAbove({ top: 380, bottom: 394 }, { top: 40, bottom: 900 })).toBe(false);
  });

  it("moves a hidden measurement without changing its hidden flag", () => {
    const { project, source, target } = measurePair();
    const item = source.items[0];
    item.visible = false;
    const result = moveItemsToLayer(project, [{ layerId: source.id, itemId: item.id }], target.id);
    expect(result).toEqual({ moved: 1, skipped: 0, mixedKinds: false });
    const hierarchy = buildLayerHierarchy(project.layers);
    expect(target.items).toHaveLength(1);
    expect(itemIsVisible(target.items[0], target, hierarchy)).toBe(false);
  });
});
