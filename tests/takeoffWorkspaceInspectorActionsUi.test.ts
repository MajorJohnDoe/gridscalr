// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import {
  MEASUREMENT_COLUMNS,
  SPACE_COLUMNS,
  cleanupInspectorTest,
  inspectorElement,
  inspectorQuery,
  measurementProject,
  scheduleRow,
  scheduleView,
  spaceProject,
} from "./helpers/takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  area,
  key,
  measureLayerId,
  mountWorkspace,
  panel,
  room,
  snapshot,
  tab,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

let mounted: MountedWorkspace | null = null;

const view = (): HTMLElement => scheduleView(mounted!);
const row = (id: string): HTMLElement | null => scheduleRow(mounted!, id);
const q = <T extends HTMLElement>(selector: string): T | null =>
  inspectorQuery<T>(mounted!, selector);
const action = (host: ParentNode, id: string): HTMLButtonElement | null =>
  host.querySelector<HTMLButtonElement>(`[data-underlag-action="${id}"]`);

afterEach(() => {
  cleanupInspectorTest(mounted);
  mounted = null;
});

describe("Mängdscheman Radens underlag inspector actions — measurement rows", () => {
  it("renders reveal/properties actions, keeps them keyboard focusable and closes for each flow", () => {
    const project = measurementProject("project_actions_measure_ui");
    area(project, "item_slab", { label: "Slab" });
    addScheduleEntry(project, "sched_actions", "Actions", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    const before = snapshot();
    const navigateToItem = vi.fn();
    const openProperties = vi.fn();
    const goToPage = vi.fn();
    mounted = mountWorkspace({ navigateToItem, openProperties, goToPage });
    expect(openTakeoffWorkspace()).toBe(true);

    const group = q(".tws-underlag-actions")!;
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe(t("takeoffWorkspace.inspector.actions.aria"));
    const buttons = [...group.querySelectorAll<HTMLButtonElement>("[data-underlag-action]")];
    expect(buttons.map((button) => button.dataset.underlagAction)).toEqual([
      "reveal",
      "properties",
    ]);
    expect(action(inspectorElement(mounted), "space")).toBeNull();

    const reveal = action(inspectorElement(mounted), "reveal")!;
    expect(reveal.tagName).toBe("BUTTON");
    expect(reveal.type).toBe("button");
    expect(reveal.disabled).toBe(false);
    expect(reveal.textContent).toContain(t("takeoffWorkspace.inspector.actions.reveal"));
    reveal.focus();
    expect(document.activeElement).toBe(reveal);
    reveal.click();
    expect(navigateToItem).toHaveBeenCalledWith(pageIdFor(1), measureLayerId(project), "item_slab");
    expect(openProperties).not.toHaveBeenCalled();
    expect(goToPage).not.toHaveBeenCalled();
    expect(mounted.host.hidden).toBe(true);

    expect(openTakeoffWorkspace()).toBe(true);
    const properties = action(inspectorElement(mounted), "properties")!;
    expect(properties.type).toBe("button");
    expect(properties.disabled).toBe(false);
    expect(properties.textContent).toContain(t("takeoffWorkspace.inspector.actions.properties"));
    properties.focus();
    expect(document.activeElement).toBe(properties);
    properties.click();
    expect(openProperties).toHaveBeenCalledWith(pageIdFor(1), measureLayerId(project), "item_slab");
    expect(navigateToItem).toHaveBeenCalledTimes(1);
    expect(mounted.host.hidden).toBe(true);
    expect(snapshot()).toEqual(before);
  });

  it("stays active in view-only and updates actions on click/Enter/Space without table rerender or focus loss", () => {
    const project = measurementProject("project_actions_select_ui");
    area(project, "item_a", { label: "Item A" });
    area(project, "item_b", { label: "Item B" });
    addScheduleEntry(project, "sched_select_actions", "Actions", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    const before = snapshot();
    const openProperties = vi.fn();
    mounted = mountWorkspace({ openProperties });
    expect(openTakeoffWorkspace()).toBe(true);
    store.setReadOnly(true);

    const wrap = view().querySelector<HTMLElement>(".schedules-table-wrap")!;
    wrap.scrollTop = 24;
    const first = row("measurement:item_a")!;
    const second = row("measurement:item_b")!;
    expect(action(inspectorElement(mounted), "reveal")!.disabled).toBe(false);
    expect(action(inspectorElement(mounted), "properties")!.disabled).toBe(false);

    second.focus();
    second.click();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
    expect(document.activeElement).toBe(second);
    expect(view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(wrap.scrollTop).toBe(24);

    first.focus();
    expect(key(first, "Enter").defaultPrevented).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_a"]);
    expect(document.activeElement).toBe(first);
    expect(action(inspectorElement(mounted), "properties")!.disabled).toBe(false);

    second.focus();
    expect(key(second, " ").defaultPrevented).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
    expect(document.activeElement).toBe(second);
    expect(view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(wrap.scrollTop).toBe(24);

    const properties = action(inspectorElement(mounted), "properties")!;
    expect(properties.disabled).toBe(false);
    properties.click();
    expect(openProperties).toHaveBeenLastCalledWith(
      pageIdFor(1),
      measureLayerId(project),
      "item_b",
    );
    expect(snapshot()).toEqual(before);
  });
});

describe("Mängdscheman Radens underlag inspector actions — space rows", () => {
  it("reveals linked item or fallback page and opens Utrymmen with the space focused without closing", () => {
    const project = spaceProject("project_actions_spaces_ui");
    const kitchen = room(project, "space_kitchen", "Kitchen", { pageId: pageIdFor(1) });
    room(project, "space_empty", "Empty", { pageId: pageIdFor(2) });
    area(project, "item_slab", { label: "Slab", spaceId: kitchen.id });
    addScheduleEntry(project, "sched_rooms", "Rooms", "spaces", { columns: SPACE_COLUMNS });
    store.setProject(project, null);
    const before = snapshot();
    const navigateToItem = vi.fn();
    const goToPage = vi.fn();
    const openProperties = vi.fn();
    mounted = mountWorkspace({ navigateToItem, goToPage, openProperties });
    expect(openTakeoffWorkspace()).toBe(true);

    row("space:space_kitchen")!.click();
    const buttons = [
      ...inspectorElement(mounted).querySelectorAll<HTMLButtonElement>("[data-underlag-action]"),
    ];
    expect(buttons.map((button) => button.dataset.underlagAction)).toEqual(["reveal", "space"]);
    expect(action(inspectorElement(mounted), "properties")).toBeNull();
    action(inspectorElement(mounted), "reveal")!.click();
    expect(navigateToItem).toHaveBeenCalledWith(pageIdFor(1), measureLayerId(project), "item_slab");
    expect(goToPage).not.toHaveBeenCalled();
    expect(mounted.host.hidden).toBe(true);
    expect(snapshot()).toEqual(before);

    expect(openTakeoffWorkspace()).toBe(true);
    row("space:space_kitchen")!.click();
    const space = action(inspectorElement(mounted), "space")!;
    expect(space.disabled).toBe(false);
    expect(space.textContent).toContain(t("takeoffWorkspace.inspector.actions.space"));
    space.focus();
    expect(document.activeElement).toBe(space);
    space.click();
    expect(mounted.host.hidden).toBe(false);
    expect(mounted.controller.session.view).toBe("spaces");
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "spaces").hidden).toBe(false);
    const edit = panel(mounted.host, "spaces").querySelector<HTMLButtonElement>(
      `.space-row[data-space-id="${kitchen.id}"] .space-edit-btn`,
    )!;
    expect(edit).toBeTruthy();
    expect(document.activeElement).toBe(edit);
    expect(openProperties).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);

    tab(mounted.host, "schedules").click();
    row("space:space_empty")!.click();
    const pageReveal = action(inspectorElement(mounted), "reveal")!;
    expect(pageReveal.disabled).toBe(false);
    pageReveal.click();
    expect(goToPage).toHaveBeenCalledWith(2);
    expect(navigateToItem).toHaveBeenCalledTimes(1);
    expect(mounted.host.hidden).toBe(true);
    expect(snapshot()).toEqual(before);
  });
});
