// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { addItem, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import {
  NOW,
  makeWorkspaceProject,
  mountWorkspace,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;
afterEach(() => {
  closeAllDialogs();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
});

function mountObjects(project: Project): { objects: HTMLElement } {
  store.setProject(project, null);
  mounted = mountWorkspace();
  openTakeoffWorkspace({ view: "definitions", section: "objects" });
  const objects = tws(mounted.host).querySelector<HTMLElement>(".takeoff-objects");
  if (!objects) throw new Error("Objects section did not mount");
  return { objects };
}

function objectRow(root: ParentNode, id: string): HTMLTableRowElement {
  const node = root.querySelector<HTMLTableRowElement>(`tr[data-object-id="${id}"]`);
  if (!node) throw new Error(`missing object row ${id}`);
  return node;
}

function more(root: ParentNode, id: string): void {
  const button = objectRow(root, id).querySelector<HTMLButtonElement>(
    '[data-object-control="more"]',
  );
  if (!button) throw new Error(`missing more actions for ${id}`);
  button.click();
}

function popoverItem(label: string): HTMLButtonElement {
  const node = [...document.querySelectorAll<HTMLButtonElement>(".popover button")].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing popover item ${label}`);
  return node;
}

function buttonByLabel(root: ParentNode, label: string): HTMLButtonElement {
  const node = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing button ${label}`);
  return node;
}

function chooseMore(root: HTMLElement, id: string, label: string): void {
  more(root, id);
  popoverItem(label).click();
}

function addObject(objects: HTMLElement, name: string, kind: "measure" | "count"): void {
  const form = objects.querySelector<HTMLElement>(".takeoff-object-add")!;
  if (form.hidden) objects.querySelector<HTMLButtonElement>(".takeoff-object-new")!.click();
  form.querySelector<HTMLInputElement>("input")!.value = name;
  const kindSelect = form.querySelector<HTMLSelectElement>("select")!;
  kindSelect.value = kind;
  kindSelect.dispatchEvent(new Event("change", { bubbles: true }));
  form.querySelector<HTMLButtonElement>("button")!.click();
}

function lengthItem(categoryId: string): MarkupItem {
  return {
    id: "item_temp_wall",
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { pointsPerMeter: 100, sourceUnit: "m" },
    createdAt: NOW,
    updatedAt: NOW,
    categoryId,
  };
}

describe("takeoff workspace Definitioner Objekt deletes", () => {
  it("deletes an empty measured object immediately and a used one with its move confirmation", () => {
    const project = makeWorkspaceProject();
    let { objects } = mountObjects(project);
    addObject(objects, "Temp", "measure");
    const temp = store.project!.categories.find((entry) => entry.name === "Temp")!;
    chooseMore(objects, temp.id, t("category.deleteAria", { name: "Temp" }));
    expect(store.project!.categories.some((entry) => entry.id === temp.id)).toBe(false);
    store.undo();
    expect(store.project!.categories.some((entry) => entry.id === temp.id)).toBe(true);

    const item = lengthItem(temp.id);
    addItem(store.project!, layersForKind(store.project!, "measure")[0]!.id, item);
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    objects = tws(mounted!.host).querySelector<HTMLElement>(".takeoff-objects")!;
    const undoBefore = store.canUndo;
    chooseMore(objects, temp.id, t("category.deleteAria", { name: "Temp" }));
    const confirm = objects.querySelector<HTMLElement>(".inline-confirm")!;
    expect(confirm.textContent).toContain(t("category.contains", { name: "Temp", count: 1 }));
    buttonByLabel(confirm, t("category.deleteCategory")).click();
    const projectAfter = store.project!;
    expect(projectAfter.categories.some((entry) => entry.id === temp.id)).toBe(false);
    const moved = projectAfter.layers
      .flatMap((layer) => layer.items)
      .find((entry) => entry.id === item.id);
    expect(moved?.categoryId).not.toBe(temp.id);
    store.undo();
    expect(store.project!.categories.some((entry) => entry.id === temp.id)).toBe(true);
    expect(store.canUndo).toBe(undoBefore);
  });

  it("refuses an inline delete whose object vanished behind the non-modal workspace", () => {
    const project = makeWorkspaceProject();
    const { objects } = mountObjects(project);
    addObject(objects, "Temp", "measure");
    const temp = store.project!.categories.find((entry) => entry.name === "Temp")!;
    addItem(store.project!, layersForKind(store.project!, "measure")[0]!.id, lengthItem(temp.id));
    chooseMore(objects, temp.id, t("category.deleteAria", { name: "Temp" }));
    const confirm = objects.querySelector<HTMLElement>(".inline-confirm")!;
    expect(confirm.hidden).toBe(false);

    const other = store.project!.categories.find((entry) => entry.id !== temp.id)!;
    store.removeCategory(temp.id, other.id);
    buttonByLabel(confirm, t("category.deleteCategory")).click();
    expect(confirm.hidden).toBe(true);
    expect(document.body.textContent).toContain("no longer exists");
    expect(store.project!.categories.some((entry) => entry.id === temp.id)).toBe(false);
    expect(store.project!.categories.some((entry) => entry.id === other.id)).toBe(true);
  });

  it("cleans schedule filters and moves counts to Other when deleting a used count type", () => {
    const project = makeWorkspaceProject();
    const category = project.categories[0]!;
    const type = { id: "count_custom", label: "Socket", glyph: "other" as const };
    project.countTypes.push(type);
    project.schedules.push({
      id: "sched_socket",
      name: "Sockets",
      source: "measurements",
      rowMode: "items",
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c2", field: "value", visible: true, format: "unit" },
      ],
      filters: { countTypes: [type.id], categoryIds: [category.id] },
      createdAt: NOW,
      updatedAt: NOW,
    });
    const count: MarkupItem = {
      id: "item_socket_count",
      pageId: pageIdFor(1),
      kind: "count",
      points: [{ x: 10, y: 10 }],
      color: "#e30613",
      strokeWidth: 2,
      countType: type.id,
      categoryId: category.id,
      createdAt: NOW,
      updatedAt: NOW,
    };
    addItem(project, layersForKind(project, "measure")[0]!.id, count);
    const { objects } = mountObjects(project);

    chooseMore(objects, type.id, t("countTypeUi.deleteAria", { name: "Socket" }));
    const confirm = objects.querySelector<HTMLElement>(".inline-confirm")!;
    expect(confirm.textContent).toContain(t("countTypeUi.used", { name: "Socket", count: 1 }));
    buttonByLabel(confirm, t("countTypeUi.deleteTitle")).click();
    expect(store.project!.countTypes.some((entry) => entry.id === type.id)).toBe(false);
    expect(store.project!.layers.flatMap((entry) => entry.items)).toContainEqual(
      expect.objectContaining({ id: count.id, countType: "other" }),
    );
    const scheduleAfter = store.project!.schedules.find((entry) => entry.id === "sched_socket")!;
    expect(scheduleAfter.filters.countTypes).toBeUndefined();
    expect(scheduleAfter.filters.categoryIds).toEqual([category.id]);
    store.undo();
    expect(store.project!.countTypes.some((entry) => entry.id === type.id)).toBe(true);
    expect(
      store.project!.schedules.find((entry) => entry.id === "sched_socket")!.filters.countTypes,
    ).toEqual([type.id]);
  });
});
