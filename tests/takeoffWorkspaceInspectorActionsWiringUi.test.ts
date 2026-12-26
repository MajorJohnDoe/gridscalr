// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { isTakeoffWorkspaceOpen, openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache, isSummaryOpen, setSummaryOpen } from "../src/features/schedules";
import { t } from "../src/i18n";
import { removeItem } from "../src/model/layers";
import { store } from "../src/state/store";
import { createShell } from "../src/ui/shell";
import { isInspectorCollapsed, resetPanelLayout, setInspectorCollapsed } from "../src/ui/sidebar";
import { pageIdFor } from "./helpers/pages";
import {
  MEASUREMENT_COLUMNS,
  SPACE_COLUMNS,
  cleanupInspectorTest,
  directInspector,
  measurementProject,
  spaceProject,
} from "./helpers/takeoffWorkspaceInspector";
import { addScheduleEntry, area, measureLayerId, room, snapshot } from "./helpers/takeoffWorkspace";
import { computeFor } from "./helpers/takeoffWorkspaceRowUnderlag";

const action = (host: ParentNode, id: string): HTMLButtonElement | null =>
  host.querySelector<HTMLButtonElement>(`[data-underlag-action="${id}"]`);

afterEach(() => {
  takeoffWorkspaceWiring.dispose();
  cleanupInspectorTest(null);
  setSummaryOpen(false);
  resetPanelLayout();
});

function expectDisabledReason(
  host: HTMLElement,
  id: string,
  reasonKey: Parameters<typeof t>[0],
  callback: ReturnType<typeof vi.fn>,
): void {
  const button = action(host, id)!;
  expect(button.disabled).toBe(true);
  expect(button.title).toBe(t(reasonKey));
  const describedBy = button.getAttribute("aria-describedby")!;
  expect(describedBy).toBeTruthy();
  expect(host.querySelector(`#${describedBy}`)?.textContent).toBe(t(reasonKey));
  button.click();
  button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  expect(callback).not.toHaveBeenCalled();
}

describe("Mängdscheman Radens underlag inspector actions — disabled stale and dangling targets", () => {
  it("disables stale measurement actions with truthful reasons and no callbacks", () => {
    const project = measurementProject("project_actions_stale_ui");
    const layerId = measureLayerId(project);
    area(project, "item_gone", { label: "Gone" });
    const schedule = addScheduleEntry(project, "sched_stale_ui", "Stale", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    const { resolved, result } = computeFor(project, schedule);
    removeItem(project, layerId, "item_gone");
    const before = JSON.stringify(project);
    const onReveal = vi.fn();
    const onOpenProperties = vi.fn();
    const onOpenSpace = vi.fn();
    const host = directInspector({
      project,
      schedule,
      view: resolved,
      result,
      rowId: "measurement:item_gone",
      onReveal,
      onOpenProperties,
      onOpenSpace,
    });
    expectDisabledReason(
      host,
      "reveal",
      "takeoffWorkspace.inspector.actions.reason.staleItem",
      onReveal,
    );
    expectDisabledReason(
      host,
      "properties",
      "takeoffWorkspace.inspector.actions.reason.staleItem",
      onOpenProperties,
    );
    expect(action(host, "space")).toBeNull();
    expect(JSON.stringify(project)).toBe(before);
    host.remove();

    const dangling = directInspector({
      project,
      schedule,
      result,
      rowId: "measurement:item_ghost",
      onReveal,
      onOpenProperties,
    });
    expectDisabledReason(
      dangling,
      "reveal",
      "takeoffWorkspace.inspector.actions.reason.missingReveal",
      onReveal,
    );
    expectDisabledReason(
      dangling,
      "properties",
      "takeoffWorkspace.inspector.actions.reason.missingProperties",
      onOpenProperties,
    );
    dangling.remove();
  });

  it("disables stale space/page targets truthfully and never invokes navigation", () => {
    const project = spaceProject("project_actions_stale_space_ui");
    const kitchen = room(project, "space_kitchen", "Kitchen", { pageId: pageIdFor(1) });
    const schedule = addScheduleEntry(project, "sched_stale_spaces_ui", "Rooms", "spaces", {
      columns: SPACE_COLUMNS,
    });
    const { resolved, result } = computeFor(project, schedule);
    project.spaces = [];
    const before = JSON.stringify(project);
    const onReveal = vi.fn();
    const onOpenProperties = vi.fn();
    const onOpenSpace = vi.fn();
    const staleSpace = directInspector({
      project,
      schedule,
      view: resolved,
      result,
      rowId: `space:${kitchen.id}`,
      onReveal,
      onOpenProperties,
      onOpenSpace,
    });
    expectDisabledReason(
      staleSpace,
      "space",
      "takeoffWorkspace.inspector.actions.reason.staleSpace",
      onOpenSpace,
    );
    expect(action(staleSpace, "reveal")!.disabled).toBe(false);
    expect(action(staleSpace, "properties")).toBeNull();
    staleSpace.remove();

    const pageProject = spaceProject("project_actions_stale_page_ui");
    const hall = room(pageProject, "space_hall", "Hall", { pageId: pageIdFor(1) });
    const pageSchedule = addScheduleEntry(pageProject, "sched_stale_page_ui", "Rooms", "spaces", {
      columns: SPACE_COLUMNS,
    });
    pageProject.pages = pageProject.pages.filter((page) => page.id !== pageIdFor(1));
    const stalePage = directInspector({
      project: pageProject,
      schedule: pageSchedule,
      rowId: `space:${hall.id}`,
      onReveal,
      onOpenSpace,
    });
    expectDisabledReason(
      stalePage,
      "reveal",
      "takeoffWorkspace.inspector.actions.reason.stalePage",
      onReveal,
    );
    expect(action(stalePage, "space")!.disabled).toBe(false);
    expect(JSON.stringify(project)).toBe(before);
    stalePage.remove();
  });
});

describe("Mängdscheman Radens underlag inspector actions — production wiring", () => {
  it("opens Properties by closing the workspace, navigating, repainting and expanding the dock", () => {
    const project = measurementProject("project_actions_wiring");
    area(project, "item_slab", { label: "Slab" });
    addScheduleEntry(project, "sched_wiring", "Wiring", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    const before = snapshot();
    const root = document.createElement("div");
    document.body.append(root);
    const refs = createShell(root);
    const navigateToItem = vi.fn();
    const refresh = vi.fn();
    takeoffWorkspaceWiring.attach(refs, { navigateToItem, refresh });
    setSummaryOpen(true);
    setInspectorCollapsed(true);
    expect(isSummaryOpen()).toBe(true);
    expect(isInspectorCollapsed()).toBe(true);
    expect(openTakeoffWorkspace()).toBe(true);

    const properties = refs.takeoffWorkspaceHost.querySelector<HTMLButtonElement>(
      '[data-underlag-action="properties"]',
    )!;
    expect(properties.disabled).toBe(false);
    properties.click();
    expect(navigateToItem).toHaveBeenCalledWith(pageIdFor(1), measureLayerId(project), "item_slab");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(refs.takeoffWorkspaceHost.hidden).toBe(true);
    expect(root.classList.contains("is-takeoff-workspace")).toBe(false);
    expect(isSummaryOpen()).toBe(false);
    expect(isInspectorCollapsed()).toBe(false);
    expect(snapshot()).toEqual(before);
    clearScheduleCache();
  });
});
