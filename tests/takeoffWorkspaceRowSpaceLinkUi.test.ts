// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { spaceAreas, spaceMeasurements } from "../src/features/spaces";
import { formatNumber } from "../src/i18n/format";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import {
  MEASUREMENT_COLUMNS,
  inspectorQuery,
  measurementProject,
  scheduleRow,
} from "./helpers/takeoffWorkspaceInspector";
import { addScheduleEntry, area, key, length, pill, room } from "./helpers/takeoffWorkspace";
import { createSpaceLinkHarness, openSpaceProject } from "./helpers/takeoffWorkspaceRowSpaceLink";

const h = createSpaceLinkHarness();

afterEach(() => {
  h.reset();
});

describe("Mängdscheman Radens underlag row-space link picker UI", () => {
  it("links, moves and unlinks with one undo step and live derived updates", () => {
    h.installAttachedGeometry();
    const { project, kitchen, hall } = openSpaceProject("project_space_link_flow");
    const filler = length(project, "item_filler", { label: "Filler" });
    const itemLayer = project.layers.find((layer) => layer.items.includes(filler))!;
    itemLayer.items = [filler, ...itemLayer.items.filter((item) => item !== filler)];
    store.setProject(project, null);
    const mounted = h.mount();
    expect(openTakeoffWorkspace()).toBe(true);
    const selectedRow = scheduleRow(mounted, "measurement:item_slab")!;
    selectedRow.focus();
    selectedRow.click();
    expect(h.q(".tws-underlag-title-row h3")?.textContent).toBe("Slab");

    expect(h.toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.link"));
    expect(h.toggle().getAttribute("aria-haspopup")).toBe("true");
    expect(h.toggle().getAttribute("aria-expanded")).toBe("false");
    expect(pill(mounted.host, "missing-space").textContent).toBe(
      t("takeoffWorkspace.readiness.missingSpaceCount", { count: 1 }),
    );
    const wrapBefore = h.view().querySelector<HTMLElement>(".schedules-table-wrap")!;
    wrapBefore.scrollTop = 24;

    h.toggle().click();
    expect(h.toggle().getAttribute("aria-expanded")).toBe("true");
    const menu = h.q<HTMLElement>(".tws-space-link-menu")!;
    expect(menu.hidden).toBe(false);
    expect(menu.textContent).toContain(t("takeoffWorkspace.inspector.spaceLink.title"));
    expect([...menu.querySelectorAll<HTMLElement>("[data-space-link-space-id]")]).toHaveLength(3);
    expect(h.unlink()).toBeNull();
    expect(h.option(kitchen.id)!.getAttribute("aria-current")).toBe("false");
    expect(h.option(kitchen.id)!.textContent).toContain("Kitchen");
    expect(h.option(hall.id)!.textContent).toContain("Ground");
    expect(h.option(hall.id)!.textContent).toContain("Floor 1");
    expect(h.option(hall.id)!.textContent).toContain("102");

    const rowBefore = scheduleRow(mounted, "measurement:item_slab")!;
    rowBefore.focus();
    const revision = store.revision;
    expect(wrapBefore.scrollTop).toBe(24);
    const mutateSpy = vi.spyOn(store, "mutateIfChanged");
    h.option(kitchen.id)!.click();
    expect(mutateSpy).toHaveBeenCalledTimes(1);
    mutateSpy.mockRestore();
    expect(store.revision).toBe(revision + 1);
    expect(store.canUndo).toBe(true);
    expect(h.storedItem()?.spaceId).toBe(kitchen.id);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_slab"]);
    const wrapAfter = h.view().querySelector<HTMLElement>(".schedules-table-wrap")!;
    expect(wrapAfter).not.toBe(wrapBefore);
    expect(wrapAfter.scrollTop).toBe(24);
    expect(document.activeElement).toBe(scheduleRow(mounted, "measurement:item_slab"));
    expect(h.toggle().getAttribute("aria-expanded")).toBe("false");
    expect(h.toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.change"));
    expect(h.q(".tws-underlag-sub")?.textContent).toContain(
      t("takeoffWorkspace.inspector.partSpace", { value: "Kitchen" }),
    );
    expect(pill(mounted.host, "missing-space").textContent).toBe(
      t("takeoffWorkspace.readiness.missingSpaceNone"),
    );
    expect(spaceAreas(store.project!).get(kitchen.id)).toMatchObject({
      source: "measured",
      areaM2: 1,
      measurementCount: 1,
    });
    expect(
      spaceMeasurements(store.project!)
        .get(kitchen.id)
        ?.map((entry) => entry.itemId),
    ).toEqual(["item_slab"]);

    h.view()
      .querySelector<HTMLButtonElement>('.tws-sched-item[data-schedule-id="sched_rooms"]')!
      .click();
    const roomRow = scheduleRow(mounted, `space:${kitchen.id}`);
    expect(roomRow?.textContent).toContain(formatNumber(1, 2));
    expect(roomRow?.textContent).not.toBe("Kitchen");
    h.view()
      .querySelector<HTMLButtonElement>('.tws-sched-item[data-schedule-id="sched_measure"]')!
      .click();
    scheduleRow(mounted, "measurement:item_slab")!.click();
    expect(h.toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.change"));

    h.toggle().click();
    expect(h.option(kitchen.id)!.getAttribute("aria-current")).toBe("true");
    expect(h.option(kitchen.id)!.querySelector(".tws-space-link-current")?.textContent).toBe(
      t("takeoffWorkspace.inspector.spaceLink.current"),
    );
    expect(h.unlink()).toBeTruthy();
    const moveRevision = store.revision;
    h.option(hall.id)!.click();
    expect(store.revision).toBe(moveRevision + 1);
    expect(h.storedItem()?.spaceId).toBe(hall.id);
    expect(spaceAreas(store.project!).get(kitchen.id)?.source).toBe("missing");
    expect(spaceAreas(store.project!).get(hall.id)?.source).toBe("measured");
    store.undo();
    expect(h.storedItem()?.spaceId).toBe(kitchen.id);
    expect(h.toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.change"));

    h.toggle().click();
    const unlinkRevision = store.revision;
    h.unlink()!.click();
    expect(store.revision).toBe(unlinkRevision + 1);
    expect(h.storedItem()?.spaceId).toBeUndefined();
    expect(spaceMeasurements(store.project!).get(kitchen.id)).toBeUndefined();
    expect(h.toggle().textContent).toBe(t("takeoffWorkspace.inspector.spaceLink.link"));
    store.undo();
    expect(h.storedItem()?.spaceId).toBe(kitchen.id);
    store.undo();
    expect(h.storedItem()?.spaceId).toBeUndefined();
    expect(store.canUndo).toBe(false);
  });

  it("manages focus, Escape, outside clicks, selection changes and store re-renders", () => {
    h.installAttachedGeometry();
    const project = measurementProject("project_space_link_keyboard");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    const hall = room(project, "space_hall", "Hall");
    area(project, "item_a", { label: "Item A" });
    area(project, "item_b", { label: "Item B" });
    addScheduleEntry(project, "sched_keyboard", "Keyboard", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    const mounted = h.mount();
    expect(openTakeoffWorkspace()).toBe(true);

    const firstToggle = h.toggle();
    firstToggle.focus();
    firstToggle.click();
    const menu = h.q<HTMLElement>(".tws-space-link-menu")!;
    expect(menu.hidden).toBe(false);
    expect(document.activeElement).toBe(h.option(kitchen.id));
    expect(key(h.option(kitchen.id)!, "ArrowDown").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(h.option(hall.id));
    expect(key(h.option(hall.id)!, "ArrowUp").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(h.option(kitchen.id));
    expect(key(h.option(kitchen.id)!, "Escape").defaultPrevented).toBe(true);
    expect(menu.hidden).toBe(true);
    expect(h.toggle().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(h.toggle());

    h.toggle().click();
    expect(h.q<HTMLElement>(".tws-space-link-menu")!.hidden).toBe(false);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(h.q<HTMLElement>(".tws-space-link-menu")!.hidden).toBe(true);
    expect(h.toggle().getAttribute("aria-expanded")).toBe("false");

    const wrap = h.view().querySelector<HTMLElement>(".schedules-table-wrap")!;
    wrap.scrollTop = 36;
    h.toggle().click();
    const secondRow = scheduleRow(mounted, "measurement:item_b")!;
    secondRow.focus();
    secondRow.click();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
    expect(h.q(".tws-underlag-title-row h3")?.textContent).toBe("Item B");
    expect(h.q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
    expect(h.view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(wrap.scrollTop).toBe(36);
    expect(document.activeElement).toBe(secondRow);

    h.toggle().click();
    const firstRow = scheduleRow(mounted, "measurement:item_a")!;
    firstRow.focus();
    expect(key(firstRow, "Enter").defaultPrevented).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_a"]);
    expect(h.q(".tws-underlag-title-row h3")?.textContent).toBe("Item A");
    expect(h.q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
    expect(h.view().querySelector(".schedules-table-wrap")).toBe(wrap);
    expect(wrap.scrollTop).toBe(36);
    expect(document.activeElement).toBe(firstRow);

    h.toggle().click();
    secondRow.focus();
    expect(key(secondRow, " ").defaultPrevented).toBe(true);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);
    expect(h.q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
    expect(document.activeElement).toBe(secondRow);

    h.toggle().click();
    expect(h.q<HTMLElement>(".tws-space-link-menu")!.hidden).toBe(false);
    store.mutate((current) => {
      const item = current.layers
        .flatMap((layer) => layer.items)
        .find((entry) => entry.id === "item_b");
      item!.label = "Item B renamed";
    }, "change");
    expect(h.q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
    expect(h.toggle().getAttribute("aria-expanded")).toBe("false");
    expect(h.q(".tws-underlag-title-row h3")?.textContent).toBe("Item B renamed");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_b"]);

    h.toggle().click();
    expect(h.q<HTMLElement>(".tws-space-link-menu")!.hidden).toBe(false);
    inspectorQuery<HTMLButtonElement>(mounted, '[data-underlag-action="reveal"]')!.click();
    expect(mounted.host.hidden).toBe(true);
    expect(h.q<HTMLElement>(".tws-space-link-menu")?.hidden ?? true).toBe(true);
  });
});
