// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { formatNumber } from "../src/i18n/format";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import {
  SPACE_COLUMNS,
  cleanupInspectorTest,
  inspectorElement,
  inspectorQuery,
  inspectorQueryAll,
  scheduleRow,
  scheduleView,
  spaceProject,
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

describe("Mängdscheman Radens underlag inspector — space rows", () => {
  it("renders linked space underlag, row-scope exclusions and derived area summary", () => {
    const project = spaceProject("project_insp_space");
    const kitchen = room(project, "space_kitchen", "Kitchen", {
      number: "101",
      pageId: pageIdFor(2),
    });
    area(project, "item_hidden", { label: "Hidden link", spaceId: kitchen.id, visible: false });
    area(project, "item_excluded", {
      label: "Excluded link",
      spaceId: kitchen.id,
      excludedFromTakeoff: true,
    });
    area(project, "item_add", { label: "Add slab", spaceId: kitchen.id });
    addScheduleEntry(project, "sched_spaces", "Rooms", "spaces", { columns: SPACE_COLUMNS });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(inspectorElement(mounted).querySelector("h3")?.textContent).toBe("Kitchen");
    const pill = q(".tws-underlag-source")!;
    expect(pill.textContent).toBe(t("schedules.builder.source.spaces"));
    expect(pill.classList.contains("is-local")).toBe(true);
    const subtitle = q(".tws-underlag-sub")?.textContent ?? "";
    expect(subtitle).toContain(t("fields.spaceKind.room"));
    expect(subtitle).toContain(t("schedules.pageOnly", { page: 2 }));
    const dl = q(".kv")!;
    const labels = [...dl.querySelectorAll("dt")].map((entry) => entry.textContent);
    const values = [...dl.querySelectorAll("dd")].map((entry) => entry.textContent);
    expect(labels).toContain(t("spaces.number"));
    expect(values[labels.indexOf(t("spaces.number"))]).toBe("101");
    expect(qa(".tws-underlag-notice")).toHaveLength(0);

    const included = q(".tws-underlag-included")!;
    expect(included.querySelector(".count")?.textContent).toBe("1");
    expect(included.querySelector(".tws-underlag-entry-label")?.textContent).toBe("Add slab");
    expect(included.querySelector(".tws-underlag-entry-value")?.textContent).toBe(
      `${formatNumber(1, 2)} m²`,
    );

    const rowScope = q('.tws-underlag-scope[data-scope="row"]')!;
    const rowGroups = [...rowScope.querySelectorAll<HTMLElement>(".tws-underlag-excluded-group")];
    expect(rowGroups.map((entry) => entry.dataset.reason)).toEqual(["hidden", "excluded"]);
    expect(rowGroups[0].textContent).toContain(t("takeoffDialog.trace.reason.hidden"));
    expect(rowGroups[0].textContent).toContain("Hidden link");
    expect(rowGroups[0].textContent).toContain(
      t("takeoffWorkspace.inspector.excluded.countMeasurements", { count: 1 }),
    );
    expect(rowGroups[1].textContent).toContain(t("takeoffDialog.trace.reason.excluded"));
    expect(rowGroups[1].textContent).toContain("Excluded link");
    expect(rowScope.querySelector(".tws-underlag-scope-count")?.textContent).toBe(
      t("takeoffWorkspace.inspector.excluded.countMeasurements", { count: 2 }),
    );
    expect(q('.tws-underlag-scope[data-scope="schedule"] .tws-underlag-none')?.textContent).toBe(
      t("takeoffWorkspace.inspector.excluded.scheduleEmpty"),
    );

    const areaSection = q(".tws-underlag-space-area")!;
    expect(areaSection.querySelector(".tws-underlag-space-value")?.textContent).toBe(
      `${formatNumber(1, 2)} m²`,
    );
    const sourcePill = areaSection.querySelector(".tws-underlag-space-source")!;
    expect(sourcePill.textContent).toBe(t("spaces.area.measured"));
    expect(sourcePill.classList.contains("is-accent")).toBe(true);
    const lines = [...areaSection.querySelectorAll(".tws-underlag-space-line")].map(
      (entry) => entry.textContent,
    );
    expect(lines).toContain(t("takeoffWorkspace.inspector.spaceArea.counted", { count: 1 }));
    expect(lines).toContain(t("takeoffWorkspace.inspector.spaceArea.hidden", { count: 1 }));
    expect(lines).toContain(t("takeoffWorkspace.inspector.spaceArea.excluded", { count: 1 }));
    expect(areaSection.querySelector(".tws-underlag-space-warning")).toBeNull();
    expect(q(".tws-underlag-footnote")?.textContent).toBe(
      `${t("schedules.hiddenExcluded")} ${t("takeoffWorkspace.inspector.sourceLine", {
        source: t("schedules.builder.source.spaces"),
      })}`,
    );
  });

  it("renders manual area and manual-unused states from spaceArea", () => {
    const project = spaceProject("project_insp_manual");
    room(project, "space_kitchen", "Kitchen", { areaMode: "manual", areaM2: 12.5 });
    const office = room(project, "space_office", "Office", { areaMode: "manual", areaM2: 20 });
    area(project, "item_add", { label: "Office slab", spaceId: office.id });
    addScheduleEntry(project, "sched_manual", "Rooms", "spaces", { columns: SPACE_COLUMNS });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    const manualEntry = q(".tws-underlag-included .tws-underlag-entry")!;
    expect(manualEntry.classList.contains("is-manual")).toBe(true);
    expect(manualEntry.dataset.kind).toBe("manualArea");
    expect(manualEntry.querySelector(".tws-underlag-entry-label")?.textContent).toBe(
      t("spaces.area.manual"),
    );
    expect(manualEntry.querySelector(".tws-underlag-entry-value")?.textContent).toBe(
      `${formatNumber(12.5, 2)} m²`,
    );
    const notices = qa(".tws-underlag-notice");
    expect(notices).toHaveLength(1);
    expect(notices[0].dataset.noticeCode).toBe("manualArea");
    expect(notices[0].dataset.severity).toBe("info");
    expect(notices[0].classList.contains("is-warn")).toBe(false);
    expect(notices[0].textContent).toBe(
      t("takeoffWorkspace.inspector.notice.manualArea", {
        area: `${formatNumber(12.5, 2)} m²`,
      }),
    );
    const manualArea = q(".tws-underlag-space-area")!;
    expect(manualArea.querySelector(".tws-underlag-space-source")?.textContent).toBe(
      t("spaces.area.manual"),
    );
    expect(
      manualArea.querySelector(".tws-underlag-space-source")?.classList.contains("is-warn"),
    ).toBe(false);
    expect(manualArea.querySelector(".tws-underlag-space-value")?.textContent).toBe(
      `${formatNumber(12.5, 2)} m²`,
    );
    expect(manualArea.textContent).toContain(
      t("takeoffWorkspace.inspector.spaceArea.manualAvailable", {
        area: `${formatNumber(12.5, 2)} m²`,
      }),
    );

    row(`space:${office.id}`)!.click();
    expect(
      scheduleView(mounted).querySelector<HTMLElement>(".tws-sched-inspector h3")?.textContent,
    ).toBe("Office");
    expect(q(".tws-underlag-included .tws-underlag-entry")?.classList.contains("is-manual")).toBe(
      false,
    );
    expect(q(".tws-underlag-included .tws-underlag-entry-label")?.textContent).toBe("Office slab");
    const unusedNotice = qa(".tws-underlag-notice");
    expect(unusedNotice.map((entry) => entry.dataset.noticeCode)).toEqual(["manualAreaUnused"]);
    expect(unusedNotice[0].textContent).toBe(
      t("takeoffWorkspace.inspector.notice.manualAreaUnused", {
        area: `${formatNumber(20, 2)} m²`,
      }),
    );
    const measuredArea = q(".tws-underlag-space-area")!;
    expect(measuredArea.querySelector(".tws-underlag-space-source")?.textContent).toBe(
      t("spaces.area.measured"),
    );
    expect(measuredArea.querySelector(".tws-underlag-space-warning")?.textContent).toBe(
      t("spaces.manualUnused"),
    );
    expect(measuredArea.textContent).toContain(
      t("takeoffWorkspace.inspector.spaceArea.manualAvailable", {
        area: `${formatNumber(20, 2)} m²`,
      }),
    );
  });
});
