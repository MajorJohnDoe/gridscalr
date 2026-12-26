// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache } from "../src/features/schedules";
import { t } from "../src/i18n";
import { addItem, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ScheduleDefinition } from "../src/model/types";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { pageIdFor } from "./helpers/pages";
import {
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };
let mounted: MountedWorkspace | null = null;

function addLength(
  project: Project,
  id: string,
  label: string,
  options: { page?: number; categoryId?: string; meters?: number } = {},
): MarkupItem {
  const layer = layersForKind(project, "measure")[0];
  const item: MarkupItem = {
    id,
    pageId: pageIdFor(options.page ?? 1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: (options.meters ?? 1) * 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    label,
    ...(options.categoryId ? { categoryId: options.categoryId } : {}),
  };
  addItem(project, layer.id, item);
  return item;
}

function addSchedule(
  project: Project,
  entry: Partial<ScheduleDefinition> & Pick<ScheduleDefinition, "id" | "name" | "source">,
): ScheduleDefinition {
  const schedule: ScheduleDefinition = {
    rowMode: "items",
    columns: [
      { id: `${entry.id}_c1`, field: entry.source === "spaces" ? "name" : "label", visible: true },
    ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...entry,
  };
  project.schedules.push(schedule);
  return schedule;
}

function view(): HTMLElement {
  return panel(mounted!.host, "schedules");
}

function setSelect(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function setInput(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function snapshot(project: Project): { json: string; revision: number; dirty: boolean } {
  return { json: JSON.stringify(project), revision: store.revision, dirty: store.dirty };
}

function expectNoProjectWrite(project: Project, before: ReturnType<typeof snapshot>): void {
  expect(JSON.stringify(project)).toBe(before.json);
  expect(store.revision).toBe(before.revision);
  expect(store.dirty).toBe(before.dirty);
}

afterEach(() => {
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  clearScheduleCache();
});

describe("Mängdscheman session view controls", () => {
  it("filters the rail client-side, hides rows in collapsed groups and writes nothing", () => {
    const project = makeWorkspaceProject("project_controls");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const schedule = project.schedules[0];
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
      { id: "c3", field: "value", visible: true },
    ];
    schedule.groupBy = "category";
    addLength(project, "item_floor", "Floor slab", { categoryId: floor.id });
    addSchedule(project, { id: "sched_again", name: "Second table", source: "measurements" });
    store.setProject(project, null);
    const before = snapshot(project);
    mounted = mountWorkspace();
    openTakeoffWorkspace();

    const railInput = view().querySelector<HTMLInputElement>("#tws-sched-rail-search")!;
    setInput(railInput, "second");
    expect(
      [...view().querySelectorAll<HTMLElement>(".tws-sched-item")].map(
        (node) => node.dataset.scheduleId,
      ),
    ).toEqual(["sched_again"]);
    setInput(railInput, "no such table");
    expect(view().querySelectorAll(".tws-sched-item")).toHaveLength(0);
    expect(view().querySelector<HTMLElement>(".tws-sched-rail-empty")!.hidden).toBe(false);
    expect(view().querySelector<HTMLElement>(".tws-sched-rail-empty")?.textContent).toBe(
      t("takeoffWorkspace.schedules.railSearchEmpty"),
    );
    setInput(railInput, "");
    expect(view().querySelectorAll(".tws-sched-item")).toHaveLength(2);

    expect(view().querySelectorAll(".schedules-group-row")).toHaveLength(2);
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(2);
    const toggle = view().querySelector<HTMLButtonElement>(".schedules-group-toggle")!;
    const groupKey = toggle.closest<HTMLElement>(".schedules-group-row")!.dataset.groupKey!;
    expect(mounted.controller.session.scheduleRailSearch).toBe("");
    toggle.focus();
    toggle.click();
    expect(mounted.controller.session.collapsedGroups.sched_hub).toEqual([groupKey]);
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(1);
    const collapsedToggle = view().querySelector<HTMLButtonElement>(".schedules-group-toggle")!;
    expect(collapsedToggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(collapsedToggle);
    expectNoProjectWrite(project, before);
    expect(store.canUndo).toBe(false);
  });

  it("applies toolbar filter, search, grouping and column overlays and resets to saved values", () => {
    const project = makeWorkspaceProject("project_toolbar");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const schedule = project.schedules[0];
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
      { id: "c3", field: "value", visible: true },
    ];
    addLength(project, "item_beam", "Beam A", { page: 2, categoryId: floor.id, meters: 2 });
    addLength(project, "item_column", "Column B", { categoryId: wall.id, meters: 3 });
    store.setProject(project, null);
    const before = snapshot(project);
    mounted = mountWorkspace();
    openTakeoffWorkspace();

    const toolbar = (): HTMLElement => view().querySelector<HTMLElement>(".tws-sched-toolbar")!;
    expect(toolbar().hidden).toBe(false);
    const category = toolbar().querySelector<HTMLSelectElement>('[data-filter-key="categoryId"]')!;
    expect(category.options[0].textContent).toBe(`${t("schedules.filter.category")}: all`);
    expect([...category.options].map((entry) => entry.value)).toContain(floor.id);
    expect([...category.options].map((entry) => entry.lastChild?.textContent)).toContain("Floor");
    setSelect(category, floor.id);
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(1);
    expect(view().querySelector(".schedules-table tbody")?.textContent).toContain("Beam A");
    const search = view().querySelector<HTMLInputElement>("#tws-sched-row-search")!;
    setInput(search, "no match");
    expect(view().querySelector(".tws-sched-filtered-empty")).toBeTruthy();
    const emptyReset = view().querySelector<HTMLButtonElement>(".tws-sched-empty-reset")!;
    emptyReset.click();
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(3);
    expect(search.value).toBe("");
    expect(category.value).toBe("");

    const group = view().querySelector<HTMLSelectElement>(".tws-sched-group")!;
    setSelect(group, "category");
    expect(view().querySelectorAll(".schedules-group-row").length).toBeGreaterThan(0);
    expect(view().querySelector(".schedules-table thead")?.textContent).not.toContain(
      t("schedules.field.category"),
    );
    setInput(search, "Beam");
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(1);

    const columnsButton = view().querySelector<HTMLButtonElement>(".tws-sched-columns")!;
    columnsButton.click();
    const popover = view().querySelector<HTMLElement>(".tws-sched-cols-pop")!;
    expect(popover.hidden).toBe(false);
    const checkboxes = [...popover.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    expect(checkboxes).toHaveLength(3);
    checkboxes[0].click();
    expect(view().querySelector(".schedules-table thead")?.textContent).not.toContain(
      t("schedules.field.label"),
    );
    expect(view().querySelector(".schedules-table thead")).toBeTruthy();
    // Hiding the last remaining visible column is refused and keeps it checked.
    checkboxes[1].click();
    expect(checkboxes[2].checked).toBe(true);
    checkboxes[2].click();
    expect(checkboxes[2].checked).toBe(true);
    expect(view().querySelector<HTMLElement>(".tws-sched-cols-note")?.hidden).toBe(false);
    expect(view().querySelector<HTMLElement>(".tws-sched-cols-note")?.textContent).toBe(
      t("takeoffWorkspace.schedules.columnsKeepOne"),
    );
    expectNoProjectWrite(project, before);
    expect(store.canUndo).toBe(false);

    view().querySelector<HTMLButtonElement>(".tws-sched-reset")!.click();
    expect(search.value).toBe("");
    expect(group.value).toBe("");
    expect(category.value).toBe("");
    expect(popover.querySelectorAll<HTMLInputElement>("input:checked")).toHaveLength(3);
    expect(view().querySelectorAll(".schedules-group-row")).toHaveLength(0);
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(3);
    expect(mounted.controller.session.scheduleViews.sched_hub).toBeUndefined();
    expectNoProjectWrite(project, before);
  });

  it("keeps view controls active in view-only and resets session view state on identity change", () => {
    const project = makeWorkspaceProject("project_viewonly");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    addLength(project, "item_beam", "Beam A", { categoryId: floor.id });
    store.setProject(project, null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    const before = snapshot(project);
    for (const selector of [
      "#tws-sched-rail-search",
      "#tws-sched-row-search",
      ".tws-sched-filter",
      ".tws-sched-group",
      ".tws-sched-columns",
      ".tws-sched-reset",
    ]) {
      const control = view().querySelector<
        HTMLInputElement | HTMLSelectElement | HTMLButtonElement
      >(selector)!;
      expect(control.disabled, selector).toBe(false);
    }
    setInput(view().querySelector<HTMLInputElement>("#tws-sched-row-search")!, "Beam");
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(1);
    expectNoProjectWrite(project, before);
    store.setReadOnly(false);

    const next = makeWorkspaceProject("project_next_identity");
    next.schedules[0].columns = [
      { id: "n1", field: "label", visible: true },
      { id: "n2", field: "value", visible: true },
    ];
    addLength(next, "item_other", "Other wall");
    store.setProject(next, null);
    expect(Object.keys(mounted.controller.session.scheduleViews)).toEqual([]);
    expect(mounted.controller.session.scheduleRailSearch).toBe("");
    expect(Object.keys(mounted.controller.session.collapsedGroups)).toEqual([]);
    expect(view().querySelector<HTMLInputElement>("#tws-sched-row-search")?.value).toBe("");
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(2);
  });
});
