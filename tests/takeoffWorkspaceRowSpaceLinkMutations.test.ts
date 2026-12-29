// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import {
  MEASUREMENT_COLUMNS,
  inspectorElement,
  measurementProject,
} from "./helpers/takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  area,
  lastToast,
  measureLayerId,
  room,
  toasts,
} from "./helpers/takeoffWorkspace";
import { createSpaceLinkHarness, openSpaceProject } from "./helpers/takeoffWorkspaceRowSpaceLink";

const h = createSpaceLinkHarness();

afterEach(() => {
  h.reset();
});

describe("Mängdscheman Radens underlag row-space link mutations", () => {
  it("refuses stale targets and silences same-space or not-linked no-ops without empty undo steps", () => {
    const project = measurementProject("project_space_link_stale");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_slab", { label: "Slab" });
    addScheduleEntry(project, "sched_stale_ui", "Stale", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    const mounted = h.mount();
    expect(openTakeoffWorkspace()).toBe(true);

    h.toggle().click();
    store.project!.spaces = store.project!.spaces.filter((space) => space.id !== kitchen.id);
    const revision = store.revision;
    h.option(kitchen.id)!.click();
    expect(store.revision).toBe(revision);
    expect(store.canUndo).toBe(false);
    expect(h.storedItem()?.spaceId).toBeUndefined();
    expect(lastToast()?.textContent).toContain(t("spaces.problem.spaceNotFound"));
    expect(lastToast()?.classList.contains("toast-warning")).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_slab"]);
    h.dispose();

    const locked = openSpaceProject("project_space_link_stale_locked");
    store.setProject(locked.project, null);
    h.mount();
    expect(openTakeoffWorkspace()).toBe(true);
    h.toggle().click();
    h.storedItem("item_slab", store.project!)!.locked = true;
    const lockedRevision = store.revision;
    h.option(locked.kitchen.id)!.click();
    expect(store.revision).toBe(lockedRevision);
    expect(store.canUndo).toBe(false);
    expect(h.storedItem()?.spaceId).toBeUndefined();
    expect(lastToast()?.textContent).toContain(t("spaces.problem.locked"));
    h.dispose();

    const same = openSpaceProject("project_space_link_same_noop");
    store.setProject(same.project, null);
    h.mount();
    expect(openTakeoffWorkspace()).toBe(true);
    h.toggle().click();
    h.storedItem("item_slab", store.project!)!.spaceId = same.kitchen.id;
    const sameRevision = store.revision;
    const toastCount = toasts().length;
    h.option(same.kitchen.id)!.click();
    expect(store.revision).toBe(sameRevision);
    expect(store.canUndo).toBe(false);
    expect(h.storedItem()?.spaceId).toBe(same.kitchen.id);
    expect(toasts()).toHaveLength(toastCount);
    h.dispose();

    const notLinked = openSpaceProject("project_space_link_unlink_noop");
    h.storedItem("item_slab", notLinked.project)!.spaceId = notLinked.kitchen.id;
    store.setProject(notLinked.project, null);
    h.mount();
    expect(openTakeoffWorkspace()).toBe(true);
    h.toggle().click();
    delete h.storedItem("item_slab", store.project!)!.spaceId;
    const unlinkRevision = store.revision;
    const unlinkToastCount = toasts().length;
    h.unlink()!.click();
    expect(store.revision).toBe(unlinkRevision);
    expect(store.canUndo).toBe(false);
    expect(h.storedItem()?.spaceId).toBeUndefined();
    expect(toasts()).toHaveLength(unlinkToastCount);
  });

  it("drives the drawing-side multi-select flow from the Utrymmen row with one undo step", () => {
    const project = measurementProject("project_space_link_register_regression");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    const item = area(project, "item_slab", { label: "Slab" });
    store.setProject(project, null);
    const layerId = measureLayerId(store.project!);
    store.setSelection({ layerId, itemId: item.id });
    const mounted = h.mount();
    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    const link = mounted.host.querySelector<HTMLButtonElement>(
      `button[aria-label="${t("spaces.linkAria", { name: "Kitchen" })}"]`,
    )!;
    expect(link.disabled).toBe(false);
    const revision = store.revision;
    link.click();
    expect(store.revision).toBe(revision);
    expect(h.storedItem()?.spaceId).toBeUndefined();
    expect(mounted.host.hidden).toBe(true);
    const panel = document.querySelector<HTMLElement>(".space-link-flow-panel")!;
    expect(panel.dataset.mode).toBe("link");
    panel.querySelector<HTMLButtonElement>(`[data-space-link-candidate="${item.id}"]`)!.click();
    expect(store.revision).toBe(revision);
    panel.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
    expect(store.revision).toBe(revision + 1);
    expect(h.storedItem()?.spaceId).toBe(kitchen.id);
    expect(mounted.host.hidden).toBe(false);
    expect(inspectorElement(mounted)).toBeTruthy();
    expect(mounted.controller.session.view).toBe("spaces");

    const unlinkButton = mounted.host.querySelector<HTMLButtonElement>(
      `button[aria-label="${t("spaces.unlinkAria", { name: "Kitchen" })}"]`,
    )!;
    unlinkButton.click();
    const unlinkPanel = document.querySelector<HTMLElement>(".space-link-flow-panel")!;
    expect(unlinkPanel.dataset.mode).toBe("unlink");
    unlinkPanel
      .querySelector<HTMLButtonElement>(`[data-space-link-candidate="${item.id}"]`)!
      .click();
    unlinkPanel.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
    expect(h.storedItem()?.spaceId).toBeUndefined();
    store.undo();
    expect(h.storedItem()?.spaceId).toBe(kitchen.id);
    store.undo();
    expect(h.storedItem()?.spaceId).toBeUndefined();
  });
});
