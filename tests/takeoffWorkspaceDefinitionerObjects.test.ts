// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { countTypeItemCount } from "../src/model/countTypes";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import {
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

function mountObjects(project: Project): { root: HTMLElement; objects: HTMLElement } {
  store.setProject(project, null);
  mounted = mountWorkspace();
  openTakeoffWorkspace({ view: "definitions", section: "objects" });
  const root = tws(mounted.host);
  const objects = root.querySelector<HTMLElement>(".takeoff-objects");
  if (!objects) throw new Error("Objects section did not mount");
  return { root, objects };
}

function objectRow(root: ParentNode, id: string): HTMLTableRowElement {
  const node = root.querySelector<HTMLTableRowElement>(`tr[data-object-id="${id}"]`);
  if (!node) throw new Error(`missing object row ${id}`);
  return node;
}

function editRow(root: ParentNode, id: string): HTMLTableRowElement {
  const node = root.querySelector<HTMLTableRowElement>(`tr[data-edit-for="${id}"]`);
  if (!node) throw new Error(`missing edit row ${id}`);
  return node;
}

function control<T extends HTMLElement>(root: ParentNode, name: string): T {
  const node = root.querySelector<T>(`[data-object-control="${name}"]`);
  if (!node) throw new Error(`missing object control ${name}`);
  return node;
}

function setValue(controlNode: HTMLInputElement | HTMLSelectElement, value: string): void {
  controlNode.value = value;
  controlNode.dispatchEvent(new Event("change", { bubbles: true }));
}

function more(root: ParentNode, id: string): void {
  control<HTMLButtonElement>(objectRow(root, id), "more").click();
}

function popoverItem(label: string): HTMLButtonElement {
  const node = [...document.querySelectorAll<HTMLButtonElement>(".popover button")].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing popover item ${label}`);
  return node;
}

interface AddForm {
  root: HTMLElement;
  name: HTMLInputElement;
  kind: HTMLSelectElement;
  submit: HTMLButtonElement;
}

function addForm(objects: HTMLElement): AddForm {
  const root = objects.querySelector<HTMLElement>(".takeoff-object-add");
  if (!root) throw new Error("missing add form");
  return {
    root,
    name: root.querySelector<HTMLInputElement>("input")!,
    kind: root.querySelector<HTMLSelectElement>("select")!,
    submit: root.querySelector<HTMLButtonElement>("button")!,
  };
}

describe("takeoff workspace Definitioner Objekt shared editor", () => {
  it("renames and reorders a measured object in one undo step each", () => {
    const project = makeWorkspaceProject();
    const { objects } = mountObjects(project);
    const wall = project.categories.find((entry) => entry.name === "Wall")!;

    control<HTMLButtonElement>(objectRow(objects, wall.id), "edit").click();
    const name = control<HTMLInputElement>(editRow(objects, wall.id), "name");
    setValue(name, "External wall");
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.name).toBe(
      "External wall",
    );
    store.undo();
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.name).toBe("Wall");
    expect(store.canUndo).toBe(false);

    const index = store.project!.categories.findIndex((entry) => entry.id === wall.id);
    more(objects, wall.id);
    popoverItem(t("category.moveUpAria", { name: "Wall" })).click();
    expect(store.project!.categories.findIndex((entry) => entry.id === wall.id)).toBe(index - 1);
    store.undo();
    expect(store.project!.categories.findIndex((entry) => entry.id === wall.id)).toBe(index);
    expect(store.canUndo).toBe(false);
  });

  it("adds measured and counted objects from one Add object control with focus and undo", () => {
    const { objects } = mountObjects(makeWorkspaceProject());
    const form = addForm(objects);
    form.name.value = "Balcony";
    setValue(form.kind, "measure");
    form.submit.click();
    const balcony = store.project!.categories.find((entry) => entry.name === "Balcony")!;
    expect(balcony).toBeTruthy();
    expect(editRow(objects, balcony.id).hidden).toBe(false);
    expect(document.activeElement).toBe(
      control<HTMLInputElement>(editRow(objects, balcony.id), "name"),
    );
    expect(form.root.hidden).toBe(true);
    store.undo();
    expect(store.project!.categories.some((entry) => entry.name === "Balcony")).toBe(false);

    objects.querySelector<HTMLButtonElement>(".takeoff-object-new")!.click();
    expect(form.root.hidden).toBe(false);
    form.name.value = "Socket";
    setValue(form.kind, "count");
    form.submit.click();
    const socket = store.project!.countTypes.find((entry) => entry.label === "Socket")!;
    expect(socket).toBeTruthy();
    expect(socket.glyph).toBe("other");
    expect(editRow(objects, socket.id).hidden).toBe(false);
    const socketName = control<HTMLInputElement>(editRow(objects, socket.id), "name");
    expect(socketName.getAttribute("aria-label")).toBe(
      t("countTypeUi.nameAria", { name: "Socket" }),
    );
    expect(document.activeElement).toBe(socketName);
    store.undo();
    expect(store.project!.countTypes.some((entry) => entry.label === "Socket")).toBe(false);
  });

  it("filters by search and measured/counted segment without losing search focus", () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const total = project.categories.length + project.countTypes.length;
    const { root, objects } = mountObjects(project);
    const searchWrap = objects.querySelector<HTMLElement>(".takeoff-object-search")!;
    expect(searchWrap.classList.contains("d-search")).toBe(true);
    expect(searchWrap.querySelector("input")).toBeTruthy();
    expect(objects.querySelector("input.takeoff-object-search")).toBeNull();
    const search = searchWrap.querySelector<HTMLInputElement>("input")!;
    const segment = (value: string) =>
      objects.querySelector<HTMLButtonElement>(
        `.takeoff-object-segment button[data-value="${value}"]`,
      )!;
    const rowIds = () =>
      [...objects.querySelectorAll<HTMLElement>(".takeoff-object-row")].map(
        (entry) => entry.dataset.objectId,
      );

    search.focus();
    search.value = "wal";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.activeElement).toBe(search);
    expect(rowIds()).toEqual([wall.id]);
    expect(objects.querySelectorAll(".takeoff-object-group-cell")).toHaveLength(1);

    search.value = "zzzz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.activeElement).toBe(search);
    expect(rowIds()).toEqual([]);
    expect(objects.textContent).toContain(t("takeoffSettings.objects.noResults"));

    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(rowIds()).toHaveLength(total);

    segment("measured").click();
    expect(root.querySelector(".takeoff-objects")).toBe(objects);
    expect(rowIds()).toHaveLength(project.categories.length);
    expect(objects.querySelector(".takeoff-object-counted")).toBeNull();
    segment("counted").click();
    expect(rowIds()).toHaveLength(project.countTypes.length);
    expect(objects.querySelector(".takeoff-object-measured")).toBeNull();
    segment("all").click();
    expect(rowIds()).toHaveLength(total);
  });

  it("shows short inherited placeholders and toggles one compact edit row per object", () => {
    const project = makeWorkspaceProject();
    project.settings.quantity.wastePercent = 12.5;
    project.settings.quantity.roundingStep = 0.25;
    const { objects } = mountObjects(project);
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const edit = control<HTMLButtonElement>(objectRow(objects, wall.id), "edit");
    expect(edit.getAttribute("aria-expanded")).toBe("false");
    edit.click();
    const panel = editRow(objects, wall.id);
    expect(panel.hidden).toBe(false);
    expect(edit.getAttribute("aria-expanded")).toBe("true");
    expect(edit.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.querySelectorAll("input, select")).toHaveLength(3);
    expect(objects.querySelectorAll(".takeoff-object-edit-row:not([hidden])")).toHaveLength(1);

    const waste = control<HTMLInputElement>(panel, "waste");
    const rounding = control<HTMLInputElement>(panel, "rounding");
    expect(waste.getAttribute("aria-label")).toBe(t("category.wasteAria", { name: "Wall" }));
    expect(rounding.getAttribute("aria-label")).toBe(t("category.roundAria", { name: "Wall" }));
    expect(waste.placeholder).toBe("Std 12.5 %");
    expect(rounding.placeholder).toBe("Std 0.25");
    expect(waste.placeholder).not.toContain("Standard");

    edit.click();
    expect(panel.hidden).toBe(true);
    expect(edit.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(edit);
  });

  it("renders counted rows as compact V5 editors with the glyph picker and metadata", () => {
    const { objects } = mountObjects(makeWorkspaceProject());
    const door = t("countType.door");
    const doorRow = objectRow(objects, "door");
    expect(doorRow.querySelector(".takeoff-object-tile svg")).toBeTruthy();
    expect(doorRow.querySelector(".takeoff-object-type")?.textContent).toBe(
      t("takeoffSettings.objects.countTypeKind"),
    );
    expect(doorRow.querySelector(".takeoff-object-unit")?.textContent).toBe(t("unit.pcs"));
    expect(doorRow.querySelector(".takeoff-object-standard-main")?.textContent).toBe(door);
    expect(doorRow.querySelector(".takeoff-object-standard-hint")?.textContent).toBe(
      t("takeoffSettings.objects.piecesHint"),
    );
    expect(doorRow.querySelector(".takeoff-object-usage")?.textContent).toBe(
      t("countTypeUi.unused"),
    );
    expect(doorRow.querySelector("input, select")).toBeNull();
    expect(doorRow.lastElementChild?.querySelectorAll("button")).toHaveLength(2);

    const edit = control<HTMLButtonElement>(doorRow, "edit");
    expect(edit.getAttribute("aria-expanded")).toBe("false");
    edit.click();
    const panel = editRow(objects, "door");
    expect(panel.hidden).toBe(false);
    expect(panel.querySelectorAll("input, select")).toHaveLength(2);
    const name = control<HTMLInputElement>(panel, "name");
    expect(name.readOnly).toBe(true);
    expect(name.getAttribute("aria-label")).toBe(t("countTypeUi.nameAria", { name: door }));
    expect(control<HTMLSelectElement>(panel, "glyph").value).toBe("door");
    edit.click();
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(edit);
  });

  it("renames, reglyphs and deletes a counted object in one undo step each while built-ins stay protected", () => {
    const project = makeWorkspaceProject();
    project.countTypes.push({ id: "count_socket", label: "Socket", glyph: "other" });
    const { objects } = mountObjects(project);
    const socketId = "count_socket";
    control<HTMLButtonElement>(objectRow(objects, socketId), "edit").click();
    const name = control<HTMLInputElement>(editRow(objects, socketId), "name");
    expect(name.getAttribute("aria-label")).toBe(t("countTypeUi.nameAria", { name: "Socket" }));
    setValue(name, "Power socket");
    expect(store.project!.countTypes.find((entry) => entry.id === socketId)?.label).toBe(
      "Power socket",
    );
    store.undo();
    expect(store.project!.countTypes.find((entry) => entry.id === socketId)?.label).toBe("Socket");

    const glyph = control<HTMLSelectElement>(editRow(objects, socketId), "glyph");
    setValue(glyph, "fixture");
    expect(store.project!.countTypes.find((entry) => entry.id === socketId)?.glyph).toBe("fixture");
    store.undo();
    expect(store.project!.countTypes.find((entry) => entry.id === socketId)?.glyph).toBe("other");

    const door = t("countType.door");
    more(objects, "door");
    const builtInDelete = popoverItem(t("countTypeUi.deleteAria", { name: door }));
    expect(builtInDelete.disabled).toBe(true);
    expect(builtInDelete.title).toBe(t("countTypeUi.builtInCannotDelete"));
    document.querySelectorAll(".popover").forEach((node) => node.remove());
    expect(countTypeItemCount(store.project!, "door")).toBe(0);

    more(objects, socketId);
    popoverItem(t("countTypeUi.deleteAria", { name: "Socket" })).click();
    expect(store.project!.countTypes.some((entry) => entry.id === socketId)).toBe(false);
    store.undo();
    expect(store.project!.countTypes.some((entry) => entry.id === socketId)).toBe(true);
  });
});
