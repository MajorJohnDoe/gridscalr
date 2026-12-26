// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { formatNumber } from "../src/i18n/format";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import {
  MEASUREMENT_COLUMNS,
  cleanupInspectorTest,
  inspectorQuery,
  inspectorQueryAll,
  kvMap,
  measurementProject,
  scheduleRow,
  scheduleView,
} from "./helpers/takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  area,
  mountWorkspace,
  room,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

let mounted: MountedWorkspace | null = null;
const q = <T extends HTMLElement>(selector: string): T | null =>
  inspectorQuery<T>(mounted!, selector);
const qa = <T extends HTMLElement>(selector: string): T[] =>
  inspectorQueryAll<T>(mounted!, selector);
const row = (id: string): HTMLElement | null => scheduleRow(mounted!, id);

afterEach(() => {
  cleanupInspectorTest(mounted);
  mounted = null;
});

describe("Mängdscheman Radens underlag inspector — measurement rows", () => {
  it("renders title, source pill, subtitle, basics kv, included entry and truthful scope copy", () => {
    const project = measurementProject("project_insp_measure");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    const kitchen = room(project, "space_kitchen", "Kitchen", { pageId: pageIdFor(2) });
    const slab = area(project, "item_slab", {
      label: "Slab",
      categoryId: floor.id,
      room: "Office",
      spaceId: kitchen.id,
    });
    slab.custom = { field_fire: "EI60" };
    addScheduleEntry(project, "sched_measure", "Measurements", "measurements", {
      columns: [...MEASUREMENT_COLUMNS, { id: "c5", field: "custom:field_fire", visible: true }],
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(q(".tws-underlag-overline")?.textContent).toBe(t("takeoffWorkspace.help.rowTrace"));
    expect(q("h3")?.textContent).toBe("Slab");
    const pill = q(".tws-underlag-source")!;
    expect(pill.textContent).toBe(t("schedules.builder.source.measurements"));
    expect(pill.classList.contains("is-accent")).toBe(true);
    expect(pill.classList.contains("is-local")).toBe(false);

    const subtitle = q(".tws-underlag-sub")?.textContent ?? "";
    expect(subtitle).toContain(t("schedules.pageOnly", { page: 1 }));
    expect(subtitle).toContain(t("takeoffWorkspace.inspector.partCategory", { value: floor.name }));
    expect(subtitle).toContain(t("takeoffWorkspace.inspector.partRoom", { value: "Office" }));
    expect(subtitle).toContain(t("takeoffWorkspace.inspector.partSpace", { value: "Kitchen" }));
    expect(qa(".tws-underlag-notice")).toHaveLength(0);

    const kv = kvMap(mounted);
    const expectedValue = `${formatNumber(1, 2)} m²`;
    expect(kv.get(t("schedules.field.value"))).toBe(expectedValue);
    expect(kv.get("Fire class")).toBe("EI60");
    expect(kv.has(t("schedules.field.unit"))).toBe(false);

    const included = q(".tws-underlag-included")!;
    expect(included.querySelector(".insp-section-title")?.textContent).toContain(
      t("takeoffWorkspace.inspector.included"),
    );
    expect(included.querySelector(".count")?.textContent).toBe("1");
    const entry = included.querySelector<HTMLElement>(".tws-underlag-entry")!;
    expect(entry.querySelector(".tws-underlag-entry-label")?.textContent).toBe("Slab");
    expect(entry.querySelector(".tws-underlag-entry-value")?.textContent).toBe(expectedValue);
    expect(entry.classList.contains("is-manual")).toBe(false);
    expect(entry.dataset.subtract).toBe("false");

    expect(q('.tws-underlag-scope[data-scope="row"] .tws-underlag-none')?.textContent).toBe(
      t("takeoffWorkspace.inspector.excluded.rowEmpty"),
    );
    expect(q('.tws-underlag-scope[data-scope="schedule"] .tws-underlag-none')?.textContent).toBe(
      t("takeoffWorkspace.inspector.excluded.scheduleEmpty"),
    );
    expect(q('.tws-underlag-scope[data-scope="row"] .tws-underlag-scope-hint')?.textContent).toBe(
      t("takeoffWorkspace.inspector.excluded.rowHint"),
    );
    expect(
      q('.tws-underlag-scope[data-scope="schedule"] .tws-underlag-scope-hint')?.textContent,
    ).toBe(t("takeoffWorkspace.inspector.excluded.scheduleHint"));
    expect(q(".tws-underlag-space-area")).toBeNull();
    expect(q(".tws-underlag-footnote")?.textContent).toBe(
      `${t("schedules.hiddenExcluded")} ${t("takeoffWorkspace.inspector.sourceLine", {
        source: t("schedules.builder.source.measurements"),
      })}`,
    );
  });

  it("separates schedule-scope trace groups from honest row scope and shows notices", () => {
    const project = measurementProject("project_insp_trace_notices");
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    area(project, "item_slab", {
      label: "Slab",
      categoryId: floor.id,
      scale: null,
      spaceId: "space_gone",
    });
    area(project, "item_hidden", {
      label: "Hidden slab",
      categoryId: floor.id,
      visible: false,
    });
    area(project, "item_excluded", {
      label: "Excluded slab",
      categoryId: floor.id,
      excludedFromTakeoff: true,
    });
    area(project, "item_loose", { label: "Loose slab", categoryId: floor.id });
    addScheduleEntry(project, "sched_trace", "Trace", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(row("measurement:item_slab")?.getAttribute("aria-selected")).toBe("true");
    const notices = qa(".tws-underlag-notice");
    expect(notices.map((entry) => entry.dataset.noticeCode)).toEqual([
      "missingSpace",
      "missingScale",
    ]);
    expect(notices.every((entry) => entry.classList.contains("is-warn"))).toBe(true);
    expect(notices[0].dataset.severity).toBe("warning");
    expect(notices[0].textContent).toBe(
      t("takeoffWorkspace.inspector.notice.missingSpaceId", { id: "space_gone" }),
    );
    expect(notices[1].textContent).toBe(t("takeoffWorkspace.inspector.notice.missingScale"));
    expect(q(".tws-underlag-included .tws-underlag-entry")?.textContent).toContain("Slab");

    const scheduleScope = q('.tws-underlag-scope[data-scope="schedule"]')!;
    const scopeCount = scheduleScope.querySelector<HTMLElement>(".tws-underlag-scope-count");
    expect(scopeCount?.textContent).toBe(
      t("takeoffWorkspace.inspector.excluded.countMeasurements", { count: 2 }),
    );
    const groups = [...scheduleScope.querySelectorAll<HTMLElement>(".tws-underlag-excluded-group")];
    expect(groups.map((entry) => entry.dataset.reason)).toEqual(["hidden", "excluded"]);
    expect(groups[0].textContent).toContain(t("takeoffDialog.trace.reason.hidden"));
    expect(groups[0].textContent).toContain("Hidden slab");
    expect(groups[0].textContent).toContain(
      t("takeoffWorkspace.inspector.excluded.samples", { names: "Hidden slab" }),
    );
    expect(groups[1].textContent).toContain(t("takeoffDialog.trace.reason.excluded"));
    expect(groups[1].textContent).toContain("Excluded slab");
    expect(scheduleScope.textContent).not.toContain(
      t("takeoffWorkspace.inspector.excluded.reason.scheduleFiltered"),
    );
    expect(q('.tws-underlag-scope[data-scope="row"] .tws-underlag-none')?.textContent).toBe(
      t("takeoffWorkspace.inspector.excluded.rowEmpty"),
    );

    row("measurement:item_loose")!.click();
    expect(
      scheduleView(mounted).querySelector<HTMLElement>(".tws-sched-inspector h3")?.textContent,
    ).toBe("Loose slab");
    const looseNotices = qa(".tws-underlag-notice");
    expect(looseNotices.map((entry) => entry.dataset.noticeCode)).toEqual(["missingSpace"]);
    expect(looseNotices[0].textContent).toBe(
      t("takeoffWorkspace.inspector.notice.missingSpaceNone"),
    );
    expect(q(".tws-underlag-included .tws-underlag-entry")).toBeTruthy();
  });

  it("keeps locked items included and renders subtract values once", () => {
    const project = measurementProject("project_insp_locked_subtract");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_locked", { label: "Locked slab", locked: true, spaceId: kitchen.id });
    area(project, "item_cut", {
      label: "Cut slab",
      spaceId: kitchen.id,
      areaMode: "subtract",
    });
    addScheduleEntry(project, "sched_locked", "Locked", "measurements", {
      columns: MEASUREMENT_COLUMNS,
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(row("measurement:item_locked")?.getAttribute("aria-selected")).toBe("true");
    expect(q("h3")?.textContent).toBe("Locked slab");
    expect(qa(".tws-underlag-notice")).toHaveLength(0);
    expect(q(".tws-underlag-included .count")?.textContent).toBe("1");
    expect(q(".tws-underlag-included .tws-underlag-entry-label")?.textContent).toBe("Locked slab");

    row("measurement:item_cut")!.click();
    const entry = q(".tws-underlag-included .tws-underlag-entry")!;
    expect(entry.classList.contains("is-subtract")).toBe(true);
    expect(entry.dataset.subtract).toBe("true");
    const prefix = t("schedules.value.subtractPrefix");
    const value = entry.querySelector(".tws-underlag-entry-value")?.textContent ?? "";
    expect(value.startsWith(prefix)).toBe(true);
    expect(value.split(prefix).length - 1).toBe(1);
    expect(value).not.toContain(`${prefix}${prefix}`);
    expect(value).toContain("m²");
    expect(kvMap(mounted).get(t("schedules.field.value"))).toBe(value);
  });
});
