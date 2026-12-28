// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffSettingsDialog } from "../src/features/takeoffSettings";
import { renderSummaryPanel } from "../src/features/schedules";
import type { SummaryPanelHost } from "../src/features/schedules";
import { appendMeasurement } from "../src/ui/inspector/measurement";
import type { InspectorContext } from "../src/ui/inspector/context";
import { closeActiveModal } from "../src/ui/dialogs";
import { store } from "../src/state/store";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ScheduleDefinition } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

// The two-column settings layout observes its scroll pane; jsdom has no layout
// engine, so the observer is stubbed for this DOM-only suite.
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
    appliesTo: { categoryIds: [project.categories.find((entry) => entry.name === "Wall")!.id] },
  });
  project.fieldSets.push({
    id: "fset_fire",
    name: "Fire data",
    scope: "measurement",
    fieldIds: ["field_fire"],
  });
  project.fieldDefinitions.push({
    id: "field_area_only",
    key: "areaOnly",
    label: "Area only",
    type: "text",
    scope: "measurement",
    order: 1,
    appliesTo: { itemKinds: ["area"] },
  });
  project.fieldDefinitions.push({
    id: "field_room_only",
    key: "roomOnly",
    label: "Room only",
    type: "text",
    scope: "space",
    order: 0,
    appliesTo: { spaceKinds: ["room"] },
  });
  return project;
}

function schedule(project: Project, overrides: Partial<ScheduleDefinition> = {}): void {
  project.schedules.push({
    id: "sched_hub",
    name: "Wall table",
    source: "measurements",
    rowMode: "items",
    columns: [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "value", visible: true, format: "unit" },
    ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

function modal(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".takeoff-settings-window");
  if (!node) throw new Error("the Takeoff settings dialog did not open");
  return node;
}

function tabLabel(entry: HTMLElement): string {
  const clone = entry.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".dlg-count").forEach((node) => node.remove());
  return clone.textContent?.trim() ?? "";
}

function tab(label: string): HTMLButtonElement {
  const node = [...modal().querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')].find(
    (entry) => tabLabel(entry) === label,
  );
  if (!node) throw new Error(`missing ${label} tab`);
  return node;
}

function button(label: string, root: ParentNode = modal()): HTMLButtonElement {
  const node = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent?.trim() === label || entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing button ${label}`);
  return node;
}

function labelled<T extends HTMLElement>(label: string, root: ParentNode = modal()): T {
  const node = [...root.querySelectorAll<HTMLElement>("input, select, textarea")].find(
    (entry) => entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing control ${label}`);
  return node as T;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

afterEach(() => {
  closeActiveModal();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  // The toast module keeps its stack element; keep it attached and empty so a
  // later test's toast is visible instead of appending to a detached node.
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  store.closeProject();
});

describe("takeoff settings hub", () => {
  it("stacks a nested field editor and repaints the hub when it closes", async () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "fields" });
    await nextFrame();
    const before = modal().querySelector(".takeoff-fields");
    expect(before).toBeTruthy();
    expect(modal().classList.contains("dlg")).toBe(true);
    expect(document.querySelectorAll(".modal")).toHaveLength(0);

    button("Manage fields…").click();
    await nextFrame();
    expect(modal().querySelector(".takeoff-fields")).toBeTruthy();
    // The nested field editor is a V5 `.dlg` too, stacked over the hub.
    expect(document.querySelectorAll(".dlg")).toHaveLength(2);
    const editor = document.querySelector<HTMLElement>(".fields-dialog")!;
    expect(editor.classList.contains("dlg")).toBe(true);
    editor.querySelector<HTMLButtonElement>(".dlg-close")!.click();
    await nextFrame();
    expect(document.querySelectorAll(".dlg")).toHaveLength(1);
    expect(document.querySelectorAll(".takeoff-settings-window")).toHaveLength(1);
    expect(modal().querySelector(".takeoff-fields")).not.toBe(before);
  });
});

describe("takeoff settings tables", () => {
  it("lists, duplicates and deletes saved tables", () => {
    const project = makeProject();
    schedule(project);
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "tables" });

    expect(modal().querySelector(".takeoff-table-list")?.textContent).toContain("Wall table");
    button("Duplicate").click();
    expect(store.project!.schedules).toHaveLength(2);
    store.undo();
    expect(store.project!.schedules).toHaveLength(1);

    button("Delete").click();
    expect(modal().querySelector(".inline-confirm")?.textContent).toContain("Wall table");
    button("Delete", modal().querySelector(".inline-confirm")!).click();
    expect(store.project!.schedules).toHaveLength(0);
    store.undo();
    expect(store.project!.schedules).toHaveLength(1);
  });
});

describe("takeoff settings cards", () => {
  it("toggles visibility and feeds Walls and Doors from object checkboxes", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "cards" });

    const doorsVisible = labelled<HTMLInputElement>("Show the Doors key figure");
    doorsVisible.checked = false;
    doorsVisible.dispatchEvent(new Event("change"));
    expect(
      store.project!.settings.summary.cards.find((entry) => entry.id === "doors")?.visible,
    ).toBe(false);
    store.undo();
    expect(
      store.project!.settings.summary.cards.find((entry) => entry.id === "doors")?.visible,
    ).toBe(true);

    const wall = store.project!.categories.find((entry) => entry.name === "Wall")!;
    const wallFeed = labelled<HTMLInputElement>("Feed the Walls key figure from Wall");
    expect(wallFeed.checked).toBe(false);
    wallFeed.checked = true;
    wallFeed.dispatchEvent(new Event("change"));
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.summaryRole).toBe(
      "wall",
    );
    store.undo();
    expect(
      store.project!.categories.find((entry) => entry.id === wall.id)?.summaryRole,
    ).toBeUndefined();

    const door = store.project!.countTypes.find((entry) => entry.id === "door")!;
    const doorFeed = labelled<HTMLInputElement>("Feed the Doors key figure from Door");
    doorFeed.checked = true;
    doorFeed.dispatchEvent(new Event("change"));
    expect(store.project!.countTypes.find((entry) => entry.id === door.id)?.summaryRole).toBe(
      "door",
    );
  });

  it("renders fed-by sources as chip toggles and a flat custom-card form (v8, #565)", () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "cards" });

    // The fed-by line is always shown, ticked or not, as in the prototype.
    expect(modal().textContent).toContain("Fed by — Tick the categories that count as walls.");
    expect(modal().textContent).toContain("Fed by — Tick the count types that count as doors.");
    const wallFeed = labelled<HTMLInputElement>("Feed the Walls key figure from Wall");
    const chip = wallFeed.closest("label");
    expect(chip?.classList.contains("chip-toggle")).toBe(true);
    expect(wallFeed.type).toBe("checkbox");
    wallFeed.checked = true;
    wallFeed.dispatchEvent(new Event("change"));
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    expect(store.project!.categories.find((entry) => entry.id === wall.id)?.summaryRole).toBe(
      "wall",
    );
    store.undo();

    // The add row is a flat field grid plus a checkbox/button row.
    const fields = modal().querySelector(".takeoff-custom-card-fields");
    expect(fields?.querySelector(".takeoff-custom-card-name")).toBeTruthy();
    expect(fields?.querySelector(".takeoff-custom-card-kind")).toBeTruthy();
    expect(fields?.querySelector(".takeoff-custom-card-source")).toBeTruthy();
    expect(
      modal()
        .querySelector<HTMLInputElement>(".takeoff-custom-card-name")
        ?.classList.contains("d-input"),
    ).toBe(true);
    const actions = modal().querySelector(".takeoff-custom-card-actions");
    expect(actions?.querySelector(".takeoff-custom-card-visible")).toBeTruthy();
    const add = modal().querySelector<HTMLButtonElement>(".takeoff-custom-card-add");
    expect(add?.classList.contains("d-btn")).toBe(true);
    expect(add?.classList.contains("is-primary")).toBe(true);
    expect(add?.classList.contains("is-small")).toBe(true);
    expect(add?.classList.contains("btn-primary")).toBe(false);
  });

  it("keeps a stored source that no card uses out of the interface", () => {
    const project = makeProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const roof = project.categories.find((entry) => entry.name === "Roof")!;
    wall.summaryRole = "wall";
    roof.summaryRole = "roof";
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "cards" });

    const roofFeed = labelled<HTMLInputElement>("Feed the Walls key figure from Roof");
    expect(roofFeed.checked).toBe(false);
    expect(modal().querySelector(".schedules-role-select")).toBeNull();
    expect(modal().textContent).not.toContain("No source");
    expect(store.project!.categories.find((entry) => entry.id === roof.id)?.summaryRole).toBe(
      "roof",
    );

    wallFeedCheck();
    expect(store.project!.categories.find((entry) => entry.id === roof.id)?.summaryRole).toBe(
      "roof",
    );
  });
});

/** Unchecks and rechecks the wall source so the list repaints. */
function wallFeedCheck(): void {
  const wallFeed = labelled<HTMLInputElement>("Feed the Walls key figure from Wall");
  wallFeed.checked = false;
  wallFeed.dispatchEvent(new Event("change"));
}

describe("takeoff settings deep links", () => {
  it("opens Cards on the requested card and focuses it", async () => {
    const project = makeProject();
    store.setProject(project, null);
    void openTakeoffSettingsDialog({ tab: "cards", focusId: "doors" });
    await nextFrame();
    expect(tab("Key figures").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement?.getAttribute("data-card-id")).toBe("doors");
  });
});

describe("takeoff settings read-only", () => {
  it("refuses the hub and every editing entry point in a view-only session", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "measure")[0];
    const item: MarkupItem = {
      id: "item_readonly",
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
      categoryId: project.categories.find((entry) => entry.name === "Wall")!.id,
    };
    addItem(project, layer.id, item);
    store.setProject(project, null);
    store.setReadOnly(true);
    try {
      const categories = store.project!.categories.length;
      const countTypes = store.project!.countTypes.length;

      await openTakeoffSettingsDialog();
      expect(document.querySelector(".takeoff-settings-window")).toBeNull();
      expect(document.querySelector(".modal")).toBeNull();
      expect(document.body.textContent).toContain("Editing disabled (view-only)");

      // An empty card's Configure goes through the same guard.
      const container = document.createElement("div");
      document.body.append(container);
      const host: SummaryPanelHost = {
        navigateToItem: () => undefined,
        goToPage: () => undefined,
        openSpaces: () => undefined,
        refresh: () => undefined,
        openTakeoffSettings: (tab, focusId) => {
          void openTakeoffSettingsDialog({ tab, focusId });
        },
      };
      container.replaceChildren(renderSummaryPanel(host));
      expect(container.querySelector(".schedules-card-configure")).toBeNull();
      expect(container.querySelector(".schedules-preview")).toBeNull();
      expect(
        container.querySelector(".schedules-card-wallLength .schedules-card-note"),
      ).toBeTruthy();
      const gear = container.querySelector<HTMLButtonElement>(".schedules-dock-settings")!;
      expect(gear.disabled).toBe(false);
      gear.click();
      expect(document.querySelector(".takeoff-settings-window")).toBeNull();
      expect(document.querySelector(".modal")).toBeNull();

      // The inspector action is disabled with the localized reason.
      const section = document.createElement("section");
      document.body.append(section);
      appendMeasurement(section, {
        project,
        selection: { layerId: layer.id, itemId: item.id },
        item,
        layer,
        actions: {} as InspectorContext["actions"],
        locked: false,
        hidden: false,
        metrics: {} as InspectorContext["metrics"],
        section,
      });
      const edit = [...section.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
        entry.getAttribute("aria-label")?.includes("Edit object"),
      )!;
      expect(edit.disabled).toBe(true);
      expect(edit.title).toBe("Editing disabled (view-only)");

      expect(store.project!.categories).toHaveLength(categories);
      expect(store.project!.countTypes).toHaveLength(countTypes);
    } finally {
      store.setReadOnly(false);
    }
  });
});
