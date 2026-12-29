// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderLayers } from "../src/ui/layerList";
import { detachLayerItemDrag } from "../src/ui/layers/itemDrag";
import { layerView } from "../src/ui/layers/state";
import { buildLayerHierarchy } from "../src/model/layerHierarchy";
import {
  addItem,
  addLayer,
  createProject,
  defaultDocument,
  findItem,
  itemIsVisible,
  layersForKind,
} from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import type { PanelActions } from "../src/ui/panels";
import type { ShellRefs } from "../src/ui/shell";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import { pressAndMove, rect } from "./helpers/pointer";

interface Mounted {
  dockBody: HTMLElement;
  actions: PanelActions;
}

let root: HTMLElement | null = null;
let unsubscribe: (() => void) | null = null;
let reasons: string[] = [];

function item(): MarkupItem {
  return {
    id: "item_measure",
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 10, y: 20 },
      { x: 110, y: 20 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    label: "Warehouse wall",
    categoryId: "cat_default",
    room: "R1",
    custom: { field_fire: "EI30" },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function makeProject(): {
  project: Project;
  source: Project["layers"][number];
  target: Project["layers"][number];
  draw: Project["layers"][number];
} {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  const draw = layersForKind(project, "draw")[0];
  const source = layersForKind(project, "measure")[0];
  const target = addLayer(project, "measure");
  draw.id = "layer_draw";
  draw.name = "Site markups";
  source.id = "layer_measure_a";
  source.name = "Mätningar";
  target.id = "layer_measure_b";
  target.name = "Measurements";
  target.homePageId = pageIdFor(1);
  addItem(project, source.id, item());
  project.activeLayerId = source.id;
  return { project, source, target, draw };
}

function mount(project: Project): Mounted {
  store.setProject(project, null);
  const host = document.createElement("div");
  root?.append(host);
  const dockBody = document.createElement("div");
  host.append(dockBody);
  const refs = { dockBody, dockTabs: [] } as unknown as ShellRefs;
  const actions = {
    refresh: () => {
      dockBody.replaceChildren();
      renderLayers(refs, actions);
    },
    goToPage: () => undefined,
    navigateToItem: () => undefined,
  } as unknown as PanelActions;
  unsubscribe = store.subscribe((reason) => {
    reasons.push(reason);
    actions.refresh();
  });
  actions.refresh();
  return { dockBody, actions };
}

function stubLayout(dockBody: HTMLElement, tops: Record<string, number>): void {
  const tree = dockBody.querySelector<HTMLElement>(".layer-tree")!;
  tree.getBoundingClientRect = () => rect(0, 0, 300, 400);
  for (const node of dockBody.querySelectorAll<HTMLElement>(".layer-node")) {
    const top = tops[node.dataset.layerId ?? ""] ?? 300;
    node.getBoundingClientRect = () => rect(top, 0, 260, 60);
  }
}

function itemRow(dockBody: HTMLElement, itemId = "item_measure"): HTMLElement {
  return dockBody.querySelector<HTMLElement>(`.layer-item-row[data-item-id="${itemId}"]`)!;
}

function layerNode(dockBody: HTMLElement, layerId: string): HTMLElement {
  return dockBody.querySelector<HTMLElement>(`.layer-node[data-layer-id="${layerId}"]`)!;
}

function announcer(): string {
  return document.querySelector(".layer-item-announcer")?.textContent ?? "";
}

function toastText(): string {
  return document.querySelector(".toast-stack")?.textContent ?? "";
}

beforeEach(() => {
  root = document.createElement("div");
  document.body.append(root);
  reasons = [];
  layerView.query = "";
  layerView.expanded = new Set();
  layerView.focusLayerId = null;
  layerView.focusItemId = null;
  layerView.itemAnchor = null;
  layerView.lastClick = null;
  document.querySelectorAll(".toast-stack").forEach((stack) => stack.replaceChildren());
  const live = document.querySelector(".layer-item-announcer");
  if (live) live.textContent = "";
});

afterEach(() => {
  unsubscribe?.();
  unsubscribe = null;
  detachLayerItemDrag();
  store.closeProject();
  root?.remove();
  root = null;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  document.querySelectorAll(".toast-stack").forEach((stack) => stack.replaceChildren());
});

describe("Layers item pointer drag", () => {
  it("moves a measurement to another measurement layer as one undo step and keeps its data", () => {
    const { project, source, target, draw } = makeProject();
    layerView.expanded = new Set([source.id]);
    const { dockBody } = mount(project);
    stubLayout(dockBody, { [source.id]: 0, [target.id]: 100, [draw.id]: 200 });

    const before = structuredClone(findItem(store.project!, "item_measure")!.item);
    const revisionBefore = store.revision;
    const held = pressAndMove({ target: itemRow(dockBody), x: 10, y: 10 }, { x: 100, y: 130 });
    const targetNode = layerNode(dockBody, target.id);
    expect(itemRow(dockBody).classList.contains("is-dragging")).toBe(true);
    expect(targetNode.classList.contains("is-item-drop-target")).toBe(true);
    expect(targetNode.classList.contains("is-item-drop-reject")).toBe(false);
    expect(targetNode.querySelector(".layer-item-drop-label")?.textContent).toBe("Move here");

    held.release({ x: 100, y: 130 });

    const moved = findItem(store.project!, "item_measure")!;
    expect(moved.layer.id).toBe(target.id);
    expect(source.items).toHaveLength(0);
    expect(target.items).toHaveLength(1);
    expect(moved.item).toMatchObject({
      id: before.id,
      pageId: before.pageId,
      kind: before.kind,
      points: before.points,
      categoryId: before.categoryId,
      room: before.room,
      custom: before.custom,
      label: before.label,
      color: before.color,
      strokeWidth: before.strokeWidth,
    });
    expect(store.revision).toBeGreaterThan(revisionBefore);
    expect(reasons.filter((reason) => reason === "layers")).toHaveLength(1);
    expect(layerView.expanded.has(target.id)).toBe(true);
    expect(store.ui.selection).toEqual([{ layerId: target.id, itemId: "item_measure" }]);
    const renderedTarget = layerNode(dockBody, target.id);
    expect(renderedTarget.querySelector(".layer-item-row")?.textContent).toContain(
      "Warehouse wall",
    );
    expect(itemRow(dockBody).classList.contains("is-dragging")).toBe(false);
    expect(renderedTarget.querySelector(".layer-item-drop-label")).toBeNull();

    expect(store.canUndo).toBe(true);
    store.undo();
    expect(findItem(store.project!, "item_measure")!.layer.id).toBe(source.id);
    expect(store.canUndo).toBe(false);
    store.redo();
    const restored = findItem(store.project!, "item_measure")!;
    expect(restored.layer.id).toBe(target.id);
    expect(restored.item.points).toEqual(before.points);
    expect(restored.item.categoryId).toBe("cat_default");
    expect(restored.item.room).toBe("R1");
    expect(restored.item.custom).toEqual({ field_fire: "EI30" });
  });

  it("refuses a drawing layer with a visible reason and no data change", () => {
    const { project, source, target, draw } = makeProject();
    layerView.expanded = new Set([source.id]);
    const { dockBody } = mount(project);
    stubLayout(dockBody, { [source.id]: 0, [target.id]: 100, [draw.id]: 200 });
    const revisionBefore = store.revision;

    const held = pressAndMove({ target: itemRow(dockBody), x: 10, y: 10 }, { x: 100, y: 230 });
    const drawNode = layerNode(dockBody, draw.id);
    expect(drawNode.classList.contains("is-item-drop-reject")).toBe(true);
    expect(drawNode.classList.contains("is-item-drop-target")).toBe(false);
    expect(drawNode.querySelector(".layer-item-drop-label")?.textContent).toBe(
      "Measurement layers only",
    );
    held.release({ x: 100, y: 230 });

    expect(findItem(store.project!, "item_measure")!.layer.id).toBe(source.id);
    expect(store.project!.layers.reduce((total, layer) => total + layer.items.length, 0)).toBe(1);
    expect(store.revision).toBe(revisionBefore);
    expect(store.canUndo).toBe(false);
    expect(reasons.filter((reason) => reason === "layers")).toHaveLength(0);
    expect(announcer()).toBe("Measurements can only move to measurement layers.");
    expect(toastText()).toContain("Measurements can only move to measurement layers.");
  });

  it("refuses a locked target layer or locked group and explains why", () => {
    const { project, source, target } = makeProject();
    const group = addLayer(project, "measure");
    group.id = "layer_group";
    group.name = "Locked group";
    group.homePageId = pageIdFor(1);
    group.locked = true;
    target.parentId = group.id;
    layerView.expanded = new Set([source.id, group.id]);
    const { dockBody } = mount(project);
    stubLayout(dockBody, { [source.id]: 0, [group.id]: 100, [target.id]: 170 });

    const held = pressAndMove({ target: itemRow(dockBody), x: 10, y: 10 }, { x: 100, y: 195 });
    const targetNode = layerNode(dockBody, target.id);
    expect(targetNode.classList.contains("is-item-drop-reject")).toBe(true);
    expect(targetNode.querySelector(".layer-item-drop-label")?.textContent).toBe(
      "Locked — unlock first",
    );
    held.release({ x: 100, y: 195 });

    expect(findItem(store.project!, "item_measure")!.layer.id).toBe(source.id);
    expect(store.canUndo).toBe(false);
    expect(announcer()).toBe(
      "The target layer is locked. Unlock it or its group to move items into it.",
    );
    expect(toastText()).toContain("The target layer is locked.");
  });

  it("does not start a drag from a locked item", () => {
    const { project, source, target } = makeProject();
    source.items[0].locked = true;
    layerView.expanded = new Set([source.id]);
    const { dockBody } = mount(project);
    stubLayout(dockBody, { [source.id]: 0, [target.id]: 100 });

    const held = pressAndMove({ target: itemRow(dockBody), x: 10, y: 10 }, { x: 100, y: 130 });
    held.release({ x: 100, y: 130 });

    expect(itemRow(dockBody).classList.contains("is-dragging")).toBe(false);
    expect(layerNode(dockBody, target.id).classList.contains("is-item-drop-target")).toBe(false);
    expect(findItem(store.project!, "item_measure")!.layer.id).toBe(source.id);
    expect(store.canUndo).toBe(false);
    expect(announcer()).toBe("This item or its layer is locked and cannot be moved.");
    expect(toastText()).toContain("This item or its layer is locked and cannot be moved.");
  });

  it("cancels with Escape and leaves the project unchanged", () => {
    const { project, source, target } = makeProject();
    layerView.expanded = new Set([source.id]);
    const { dockBody } = mount(project);
    stubLayout(dockBody, { [source.id]: 0, [target.id]: 100 });

    const held = pressAndMove({ target: itemRow(dockBody), x: 10, y: 10 }, { x: 100, y: 130 });
    expect(layerNode(dockBody, target.id).classList.contains("is-item-drop-target")).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(layerNode(dockBody, target.id).classList.contains("is-item-drop-target")).toBe(false);
    expect(itemRow(dockBody).classList.contains("is-dragging")).toBe(false);
    held.release({ x: 100, y: 130 });

    expect(findItem(store.project!, "item_measure")!.layer.id).toBe(source.id);
    expect(store.canUndo).toBe(false);
  });

  it("places a bottom-target drop label above using the scrolling viewport", () => {
    const { project, source, target, draw } = makeProject();
    layerView.expanded = new Set([source.id]);
    const { dockBody } = mount(project);
    stubLayout(dockBody, { [source.id]: 0, [target.id]: 300, [draw.id]: 100 });
    const tree = dockBody.querySelector<HTMLElement>(".layer-tree")!;
    tree.getBoundingClientRect = () => rect(0, 0, 300, 900);
    dockBody.getBoundingClientRect = () => rect(0, 0, 300, 360);
    const targetNode = layerNode(dockBody, target.id);
    targetNode.querySelector<HTMLElement>(".layer-row")!.getBoundingClientRect = () =>
      rect(320, 0, 260, 28);

    const held = pressAndMove({ target: itemRow(dockBody), x: 10, y: 10 }, { x: 100, y: 330 });
    const label = targetNode.querySelector<HTMLElement>(".layer-item-drop-label");
    expect(targetNode.classList.contains("is-item-drop-target")).toBe(true);
    expect(label?.classList.contains("is-above")).toBe(true);
    held.release({ x: 100, y: 330 });
  });

  it.each([
    ["Shift+F10", { key: "F10", shiftKey: true }],
    ["ContextMenu", { key: "ContextMenu" }],
  ])("anchors the %s menu to an unselected focused item row", (_name, init) => {
    const { project, source } = makeProject();
    layerView.expanded = new Set([source.id]);
    const { dockBody } = mount(project);
    stubLayout(dockBody, { [source.id]: 100 });
    const row = itemRow(dockBody);
    const ref = { layerId: source.id, itemId: "item_measure" };
    expect(store.isSelected(ref)).toBe(false);
    row.focus();
    row.getBoundingClientRect = () => (row.isConnected ? rect(120, 20, 220, 30) : rect(0, 0, 0, 0));

    row.dispatchEvent(new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true }));

    const popover = document.querySelector<HTMLElement>(".popover");
    expect(popover).not.toBeNull();
    expect(popover?.style.left).toBe("46px");
    expect(popover?.style.top).toBe("152px");
    expect(popover?.style.left).not.toBe("26px");
    expect(popover?.style.top).not.toBe("8px");
    expect(row.isConnected).toBe(false);
    expect(store.ui.selection).toEqual([ref]);
  });

  it("allows a hidden target layer and labels the result as hidden", () => {
    const { project, source, target } = makeProject();
    target.visible = false;
    layerView.expanded = new Set([source.id]);
    const { dockBody } = mount(project);
    stubLayout(dockBody, { [source.id]: 0, [target.id]: 100 });

    const held = pressAndMove({ target: itemRow(dockBody), x: 10, y: 10 }, { x: 100, y: 130 });
    const targetNode = layerNode(dockBody, target.id);
    expect(targetNode.classList.contains("is-item-drop-target")).toBe(true);
    expect(targetNode.querySelector(".layer-item-drop-label")?.textContent).toBe(
      "Move to hidden layer",
    );
    held.release({ x: 100, y: 130 });

    const moved = findItem(store.project!, "item_measure")!;
    expect(moved.layer.id).toBe(target.id);
    const hierarchy = buildLayerHierarchy(store.project!.layers);
    expect(itemIsVisible(moved.item, target, hierarchy)).toBe(false);
    expect(announcer()).toBe("Item moved to hidden layer “Measurements”.");
    expect(toastText()).toContain("Item moved to hidden layer “Measurements”.");
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(findItem(store.project!, "item_measure")!.layer.id).toBe(source.id);
  });
});
