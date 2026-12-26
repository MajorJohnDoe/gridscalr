// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { formatNumber } from "../src/i18n/format";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import {
  SPACE_COLUMNS,
  cleanupInspectorTest,
  inspectorQuery,
  inspectorQueryAll,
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

afterEach(() => {
  cleanupInspectorTest(mounted);
  mounted = null;
});

describe("Mängdscheman Radens underlag inspector — space area states", () => {
  it("reports missing scale links without recomputing the area", () => {
    const project = spaceProject("project_insp_scale");
    const kitchen = room(project, "space_kitchen", "Kitchen");
    area(project, "item_unscaled", { label: "Unscaled link", spaceId: kitchen.id, scale: null });
    area(project, "item_add", { label: "Add slab", spaceId: kitchen.id });
    addScheduleEntry(project, "sched_scale", "Rooms", "spaces", { columns: SPACE_COLUMNS });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    expect(q(".tws-underlag-included .tws-underlag-none")?.textContent).toBe(
      t("takeoffWorkspace.inspector.includedEmpty"),
    );
    const notice = qa(".tws-underlag-notice");
    expect(notice.map((entry) => entry.dataset.noticeCode)).toEqual(["missingScale"]);
    expect(notice[0].textContent).toBe(
      t("takeoffWorkspace.inspector.notice.missingScaleSpace", { count: 1 }),
    );
    const scaleScope = q('.tws-underlag-scope[data-scope="row"]')!;
    const missingScaleGroup = scaleScope.querySelector<HTMLElement>(
      '.tws-underlag-excluded-group[data-reason="missingScale"]',
    )!;
    expect(missingScaleGroup.textContent).toContain(t("takeoffDialog.trace.reason.missingScale"));
    expect(missingScaleGroup.textContent).toContain("Unscaled link");
    const missingArea = q(".tws-underlag-space-area")!;
    expect(missingArea.querySelector(".tws-underlag-space-value")?.textContent).toBe(
      t("spaces.areaMissing"),
    );
    const missingPill = missingArea.querySelector(".tws-underlag-space-source")!;
    expect(missingPill.textContent).toBe(t("spaces.area.missing"));
    expect(missingPill.classList.contains("is-warn")).toBe(true);
    expect(missingArea.querySelector(".tws-underlag-space-warning")?.textContent).toBe(
      t("spaces.warning.noScale"),
    );
    expect(missingArea.textContent).toContain(
      t("takeoffWorkspace.inspector.spaceArea.uncalibrated", { count: 1 }),
    );
  });

  it("renders clamped area and signed subtract entries without double sign", () => {
    const project = spaceProject("project_insp_clamped");
    const space = room(project, "space_clamped", "Clamped room");
    const scale200 = { pointsPerMeter: 200, sourceUnit: "m" } as const;
    area(project, "item_add", {
      label: "Add slab",
      spaceId: space.id,
      scale: scale200,
    });
    area(project, "item_subtract", {
      label: "Subtract slab",
      spaceId: space.id,
      areaMode: "subtract",
    });
    addScheduleEntry(project, "sched_clamped", "Rooms", "spaces", { columns: SPACE_COLUMNS });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    const entries = qa(".tws-underlag-included .tws-underlag-entry");
    expect(entries).toHaveLength(2);
    const subtract = entries.find((entry) => entry.dataset.entityId === "item_subtract")!;
    expect(subtract.classList.contains("is-subtract")).toBe(true);
    const prefix = t("schedules.value.subtractPrefix");
    const subtractValue = subtract.querySelector(".tws-underlag-entry-value")?.textContent ?? "";
    expect(subtractValue.startsWith(prefix)).toBe(true);
    expect(subtractValue.split(prefix).length - 1).toBe(1);
    const clampedNotice = qa(".tws-underlag-notice");
    expect(clampedNotice.map((entry) => entry.dataset.noticeCode)).toEqual(["clampedArea"]);
    expect(clampedNotice[0].textContent).toBe(
      t("takeoffWorkspace.inspector.notice.clampedAreaCount", {
        area: `${formatNumber(0, 2)} m²`,
        count: 1,
      }),
    );
    const clampedGroup = q('.tws-underlag-excluded-group[data-reason="clamped"]')!;
    expect(clampedGroup.dataset.scope).toBe("row");
    expect(clampedGroup.textContent).toContain("Subtract slab");
    const clampedArea = q(".tws-underlag-space-area")!;
    expect(clampedArea.querySelector(".tws-underlag-space-warning")?.textContent).toBe(
      t("takeoffWorkspace.inspector.spaceArea.clamped"),
    );
    expect(clampedArea.querySelector(".tws-underlag-space-value")?.textContent).toBe(
      `${formatNumber(0, 2)} m²`,
    );
  });
});
