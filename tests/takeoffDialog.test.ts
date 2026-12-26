// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  openTakeoffDialog,
  cardObjectFocusId,
  wasteEntriesForRows,
} from "../src/features/takeoffDialog";
import { unmountQuantities } from "../src/features/quantities";
import { closeActiveModal } from "../src/ui/dialogs";
import { store } from "../src/state/store";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  project.fieldDefinitions.push({
    id: "field_fire",
    key: "fireClass",
    label: "Fire class",
    type: "text",
    scope: "measurement",
    order: 0,
  });
  return project;
}

function lengthItem(project: Project, overrides: Partial<MarkupItem> = {}): MarkupItem {
  const wall = project.categories.find((entry) => entry.name === "Wall")!;
  return {
    id: "item_wall",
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
    categoryId: wall.id,
    ...overrides,
  };
}

function seededProject(): Project {
  const project = makeProject();
  const layer = layersForKind(project, "measure")[0];
  addItem(project, layer.id, lengthItem(project));
  return project;
}

function modal(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".takeoff-dialog-window");
  if (!node) throw new Error("the takeoff dialog did not open");
  return node;
}

function lensButton(label: string): HTMLButtonElement {
  const node = [...modal().querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')].find(
    (entry) => entry.textContent?.trim() === label,
  );
  if (!node) throw new Error(`missing ${label} lens`);
  return node;
}

function buttonByAria(label: string, root: ParentNode = modal()): HTMLButtonElement {
  const node = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing button ${label}`);
  return node;
}

afterEach(() => {
  closeActiveModal();
  unmountQuantities();
  store.setReadOnly(false);
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  store.closeProject();
});

describe("takeoff dialog lenses", () => {
  it("opens on the overview with cards and order numbers, writing nothing", () => {
    const project = seededProject();
    store.setProject(project, null);
    const revision = store.revision;

    void openTakeoffDialog();

    expect(modal().getAttribute("aria-labelledby")).toBeTruthy();
    expect(modal().getAttribute("role")).toBe("dialog");
    expect(modal().getAttribute("aria-modal")).toBe("false");
    expect(modal().classList.contains("dlg")).toBe(true);
    expect(modal().classList.contains("a-workspace")).toBe(true);
    expect(modal().classList.contains("a-1080")).toBe(true);
    expect(modal().classList.contains("h-workspace")).toBe(true);
    expect(document.querySelector(".modal")).toBeNull();
    expect(modal().querySelector(".dlg-titles h2")?.textContent).toBe("Takeoff");
    const tablist = modal().querySelector(".dlg-tabs");
    expect(tablist?.getAttribute("role")).toBe("tablist");
    expect(tablist?.getAttribute("aria-label")).toBeTruthy();
    expect(
      [...modal().querySelectorAll('.dlg-tab[role="tab"]')].map((node) => node.textContent?.trim()),
    ).toEqual(["Overview", "Objects", "Fields", "Tables", "Key figures", "Order"]);
    expect(lensButton("Overview").getAttribute("aria-selected")).toBe("true");
    expect(lensButton("Overview").classList.contains("is-active")).toBe(true);
    const panels = [...modal().querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    expect(panels).toHaveLength(6);
    expect(panels.map((panel) => panel.hidden)).toEqual([false, true, true, true, true, true]);
    // The footer Close is the prototype's plain secondary button (v8, #565).
    const close = modal().querySelector<HTMLButtonElement>(".dlg-foot .d-btn");
    expect(close?.textContent?.trim()).toBe("Close");
    expect(close?.classList.contains("is-primary")).toBe(false);
    expect(modal().querySelector(".btn-primary")).toBeNull();
    expect(modal().querySelector(".takeoff-dialog-overview")).toBeTruthy();
    // The shared KPI cards and the order headline numbers are live views.
    expect(modal().querySelectorAll(".schedules-card").length).toBeGreaterThan(0);
    expect(
      modal().querySelectorAll(".takeoff-dialog-overview .schedules-cards > article"),
    ).toHaveLength(4);
    expect(modal().querySelectorAll(".takeoff-dialog-overview .quantity-kpi")).toHaveLength(4);
    expect(modal().querySelectorAll(".takeoff-dialog-order-row").length).toBeGreaterThan(0);
    expect(modal().querySelector(".quantity-kpis")).toBeTruthy();
    expect(modal().textContent).toContain("Total to order");
    expect(store.revision).toBe(revision);
    expect(store.dirty).toBe(false);
  });

  it("switches lenses over the same editors and store as the hub", () => {
    const project = seededProject();
    store.setProject(project, null);

    void openTakeoffDialog();
    lensButton("Objects").click();
    expect(modal().querySelector(".takeoff-objects")).toBeTruthy();
    expect(modal().querySelectorAll(".takeoff-object-row").length).toBe(
      project.categories.length + project.countTypes.length,
    );
    expect(
      [...modal().querySelectorAll(".takeoff-object-table thead th")].map(
        (node) => node.textContent,
      ),
    ).toEqual(["Object", "Type", "Unit", "Standard", "Used by", "Actions"]);
    const counted = project.countTypes.find((entry) => entry.id === "door")!;
    const countedRow = modal().querySelector<HTMLElement>(`tr[data-object-id="${counted.id}"]`)!;
    expect(countedRow.querySelectorAll("td")).toHaveLength(6);
    expect(countedRow.querySelector("input, select")).toBeNull();
    expect(countedRow.querySelector(".takeoff-object-type")?.textContent).toBe("Count type");
    expect(
      [...countedRow.querySelectorAll(".takeoff-object-name .takeoff-object-meta")].map(
        (node) => node.textContent,
      ),
    ).toEqual(["Built-in", "All fields"]);
    expect(countedRow.querySelector(".takeoff-object-unit")?.textContent).toBe("pcs");
    expect(countedRow.querySelector(".takeoff-object-standard-main")?.textContent).toBe("Door");
    expect(countedRow.querySelector(".takeoff-object-usage")?.textContent).toBe("Unused");
    expect(countedRow.querySelector("button")?.getAttribute("data-object-control")).toBe("edit");
    buttonByAria("Edit Door").click();
    const doorEdit = modal().querySelector<HTMLElement>(`[data-edit-for="${counted.id}"]`)!;
    expect(doorEdit.hidden).toBe(false);
    expect(doorEdit.querySelectorAll("input, select")).toHaveLength(2);
    expect(doorEdit.querySelector<HTMLInputElement>("input.category-name")?.readOnly).toBe(true);
    expect(doorEdit.querySelector<HTMLSelectElement>("select.count-type-glyph")).toBeTruthy();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    buttonByAria("Edit Wall").click();
    const name = modal().querySelector<HTMLInputElement>(
      `[data-edit-for="${wall.id}"] input.category-name`,
    )!;
    expect(name).toBeTruthy();
    name.value = "External wall";
    name.dispatchEvent(new Event("change"));
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.name).toBe(
      "External wall",
    );
    store.undo();
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.name).toBe("Wall");

    lensButton("Fields").click();
    expect(modal().querySelector(".takeoff-fields")?.textContent).toContain("Fire class");

    lensButton("Tables").click();
    expect(modal().querySelector(".takeoff-tables")).toBeTruthy();
    expect(modal().querySelector(".takeoff-table-empty")).toBeTruthy();

    lensButton("Order").click();
    expect(modal().querySelector(".quantity-table")).toBeTruthy();
    expect(modal().querySelector(".takeoff-dialog-order-host")).toBeTruthy();
  });

  it("deep-links a card Configure and an order waste pen to the owning control", () => {
    const project = seededProject();
    store.setProject(project, null);

    void openTakeoffDialog();
    // No count type feeds Doors yet, so its card offers Configure.
    const doorsConfigure = modal().querySelector<HTMLButtonElement>(
      ".schedules-card-doors .schedules-card-configure",
    )!;
    doorsConfigure.click();
    expect(lensButton("Objects").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Count type name: Door");

    lensButton("Overview").click();
    const wall = store.project!.categories.find((entry) => entry.name === "Wall")!;
    const pen = buttonByAria("Configure waste and rounding for Wall in the Objects view");
    pen.click();
    expect(lensButton("Objects").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Waste percentage override for Wall",
    );
    expect(modal().querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`)!.hidden).toBe(false);
    expect(modal().querySelector(`[data-edit-for="${wall.id}"] .category-override-input`)).toBe(
      document.activeElement,
    );
  });

  it("labels the default category and appends its usage count once used", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffDialog();
    lensButton("Objects").click();
    const rowFor = (id: string) =>
      modal().querySelector<HTMLElement>(`tr[data-object-id="${id}"]`)!;
    const defaultId = project.settings.quantity.defaultCategoryId;
    expect(rowFor(defaultId).querySelector(".takeoff-object-meta")?.textContent).toBe("Default");
    expect(rowFor(defaultId).querySelector(".takeoff-object-usage")?.textContent).toBe("Unused");
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    project.settings.quantity.defaultCategoryId = wall.id;
    const layer = layersForKind(project, "measure")[0];
    addItem(project, layer.id, lengthItem(project, { categoryId: wall.id }));
    store.setProject(project, null);
    lensButton("Objects").click();
    expect(rowFor(wall.id).querySelector(".takeoff-object-meta")?.textContent).toBe("Default");
    expect(rowFor(wall.id).querySelector(".takeoff-object-usage")?.textContent).toBe(
      "1 measurement",
    );
  });

  it("deep-links an order total to the Order lens table", () => {
    const project = seededProject();
    store.setProject(project, null);

    void openTakeoffDialog();
    buttonByAria("Configure: open the order view for Length").click();
    expect(lensButton("Order").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement?.classList.contains("quantity-table-wrap")).toBe(true);
  });

  it("shows the outside-takeoff notice and routes its Show action to the host", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "measure")[0];
    addItem(
      project,
      layer.id,
      lengthItem(project, { id: "item_excluded", excludedFromTakeoff: true }),
    );
    store.setProject(project, null);
    const shown = vi.fn();

    void openTakeoffDialog({
      onShowTakeoffExcluded: () => {
        shown();
      },
    });

    expect(modal().textContent).toContain("1 measurement outside takeoff");
    buttonByAria("Show the 1 measurement outside takeoff").click();
    expect(shown).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".takeoff-dialog-window")).toBeNull();
  });

  it("keeps the overview numbers live behind the non-modal window", () => {
    const project = seededProject();
    store.setProject(project, null);
    void openTakeoffDialog();
    const before = modal().querySelector(".quantity-kpis")?.textContent;

    const layer = layersForKind(store.project!, "measure")[0];
    const wall = store.project!.categories.find((entry) => entry.name === "Wall")!;
    addItem(
      store.project!,
      layer.id,
      lengthItem(store.project!, {
        id: "item_second",
        categoryId: wall.id,
        points: [
          { x: 0, y: 0 },
          { x: 400, y: 0 },
        ],
      }),
    );
    store.mutate(() => undefined, "change");

    const after = modal().querySelector(".quantity-kpis")?.textContent;
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });
});

describe("takeoff dialog view-only", () => {
  it("opens read-only: lenses readable, editors disabled with reason, nothing written", () => {
    const project = seededProject();
    store.setProject(project, null);
    store.setReadOnly(true);
    const revision = store.revision;

    void openTakeoffDialog();

    expect(modal().querySelector("#takeoff-dialog-readonly-reason")).toBeTruthy();
    expect(modal().querySelector(".takeoff-dialog-overview")).toBeTruthy();
    expect(lensButton("Overview").disabled).toBe(false);

    lensButton("Objects").click();
    expect(modal().querySelector(".takeoff-objects")).toBeTruthy();
    const add = [...modal().querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.textContent?.trim() === "Add object",
    )!;
    expect(add.disabled).toBe(true);
    expect(add.title).toBe("Editing disabled (view-only)");
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const name = modal().querySelector<HTMLInputElement>(
      `[data-edit-for="${wall.id}"] input.category-name`,
    )!;
    expect(name.disabled).toBe(true);
    expect(buttonByAria("Edit Wall").disabled).toBe(true);
    // Search only narrows the read-only list, so it stays usable.
    expect(modal().querySelector<HTMLInputElement>(".takeoff-object-search input")!.disabled).toBe(
      false,
    );

    lensButton("Fields").click();
    const manage = [...modal().querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.textContent?.trim() === "Manage fields…",
    )!;
    expect(manage.disabled).toBe(true);

    lensButton("Tables").click();
    const create = [...modal().querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.textContent?.trim() === "New takeoff table…",
    )!;
    expect(create.disabled).toBe(true);

    lensButton("Order").click();
    expect(modal().querySelector(".quantity-table")).toBeTruthy();

    expect(store.revision).toBe(revision);
    expect(store.dirty).toBe(false);
  });
});

describe("takeoff dialog model", () => {
  it("focuses the feeding object, falling back to the first of its kind", () => {
    const project = makeProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    expect(cardObjectFocusId(project, "wallLength")).toBe(project.categories[0].id);
    wall.summaryRole = "wall";
    expect(cardObjectFocusId(project, "wallLength")).toBe(wall.id);
    expect(cardObjectFocusId(project, "doors")).toBe("door");
    expect(cardObjectFocusId(project, "rooms")).toBeUndefined();
  });

  it("deduplicates order rows to one waste entry per category", () => {
    const project = seededProject();
    const entries = wasteEntriesForRows([
      {
        categoryId: "cat_wall",
        categoryName: "Wall",
        room: "",
        type: "length",
        unit: "m",
        gross: 1,
        deduction: 0,
        net: 1,
        wastePercent: 5,
        wasteQuantity: 0,
        roundingStep: 0,
        orderQuantity: 1,
        items: 1,
        clamped: false,
      },
      {
        categoryId: "cat_wall",
        categoryName: "Wall",
        room: "Kitchen",
        type: "area",
        unit: "m2",
        gross: 1,
        deduction: 0,
        net: 1,
        wastePercent: 5,
        wasteQuantity: 0,
        roundingStep: 0,
        orderQuantity: 1,
        items: 1,
        clamped: false,
      },
    ]);
    expect(entries).toEqual([
      { categoryId: "cat_wall", categoryName: "Wall", wastePercent: 5, roundingStep: 0 },
    ]);
    expect(project.pages.length).toBeGreaterThan(0);
  });
});
