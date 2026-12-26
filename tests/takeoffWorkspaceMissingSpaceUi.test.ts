// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache, SCHEDULE_VIEW_MISSING_SPACE } from "../src/features/schedules";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  area,
  calibrateAll,
  lastToast,
  mountWorkspace,
  panel,
  pill,
  readinessProject,
  room,
  addScheduleEntry,
  snapshot,
  tab,
  toasts,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";
let mounted: MountedWorkspace | null = null;
const p = (name: string) => pill(mounted!.host, name);
const view = () => panel(mounted!.host, "schedules");
function rowLabels(): string[] {
  return [
    ...view().querySelectorAll<HTMLElement>(
      ".schedules-table:not(.schedules-built-in) tbody .schedules-row",
    ),
  ].map((row) => row.querySelector("td")?.textContent ?? "");
}
function calibratedProject(id: string) {
  const project = readinessProject(id);
  calibrateAll(project);
  return project;
}
afterEach(async () => {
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
  if (currentLocale() !== "en") await setLanguagePreference("en");
});
describe("Mängdscheman missing-space readiness action", () => {
  it("filters the preferred measurement schedule, focuses it and resets with Clear filters", () => {
    const project = calibratedProject("project_missing_ui");
    room(project, "space_kitchen", "Kitchen");
    area(project, "item_linked", { spaceId: "space_kitchen", label: "Linked" });
    area(project, "item_missing", { label: "Loose" });
    area(project, "item_stale", { spaceId: "space_gone", label: "Stale" });
    addScheduleEntry(project, "sched_spaces", "Rooms", "spaces");
    addScheduleEntry(project, "sched_one", "Areas one");
    addScheduleEntry(project, "sched_two", "Areas two");
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_spaces");
    mounted.controller.selectSchedule("sched_two");
    expect(rowLabels()).toEqual(["Linked", "Loose", "Stale"]);
    p("missing-space").click();
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_two");
    expect(mounted.controller.session.scheduleViews.sched_two.filters).toEqual({
      spaceId: SCHEDULE_VIEW_MISSING_SPACE,
    });
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    const spaceFilter = view().querySelector<HTMLSelectElement>('[data-filter-key="spaceId"]')!;
    expect(spaceFilter.value).toBe(SCHEDULE_VIEW_MISSING_SPACE);
    expect([...spaceFilter.options].map((entry) => entry.textContent)).toContain(
      t("schedules.filter.missingSpace"),
    );
    expect(rowLabels()).toEqual(["Loose", "Stale"]);
    const railItem = view().querySelector<HTMLButtonElement>(
      '.tws-sched-item[data-schedule-id="sched_two"]',
    )!;
    expect(document.activeElement).toBe(railItem);
    expect(railItem.classList.contains("defs-attention")).toBe(true);
    expect(railItem.getAttribute("aria-pressed")).toBe("true");
    expect(lastToast().textContent).toBe(
      t("takeoffWorkspace.readiness.missingSpaceFiltered", { name: "Areas two" }),
    );
    expect(lastToast().classList.contains("toast-info")).toBe(true);
    expect(snapshot()).toEqual(before);
    view().querySelector<HTMLButtonElement>(".tws-sched-reset")!.click();
    expect(Object.hasOwn(mounted.controller.session.scheduleViews, "sched_two")).toBe(false);
    expect(view().querySelector<HTMLSelectElement>('[data-filter-key="spaceId"]')!.value).toBe("");
    expect(rowLabels()).toEqual(["Linked", "Loose", "Stale"]);
    expect(snapshot()).toEqual(before);
    mounted.controller.selectSchedule("sched_spaces");
    const railSearch = view().querySelector<HTMLInputElement>("#tws-sched-rail-search")!;
    railSearch.value = "Areas two";
    railSearch.dispatchEvent(new Event("input", { bubbles: true }));
    expect(
      [...view().querySelectorAll<HTMLElement>(".tws-sched-item")].map(
        (node) => node.dataset.scheduleId,
      ),
    ).toEqual(["sched_two"]);
    p("missing-space").click();
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_one");
    expect(mounted.controller.session.scheduleViews.sched_one.filters).toEqual({
      spaceId: SCHEDULE_VIEW_MISSING_SPACE,
    });
    expect(mounted.controller.session.scheduleRailSearch).toBe("");
    expect(view().querySelector<HTMLInputElement>("#tws-sched-rail-search")!.value).toBe("");
    const firstMeasured = view().querySelector<HTMLButtonElement>(
      '.tws-sched-item[data-schedule-id="sched_one"]',
    )!;
    expect(document.activeElement).toBe(firstMeasured);
    expect(firstMeasured.classList.contains("defs-attention")).toBe(true);
    expect(snapshot()).toEqual(before);
  });
  it("reports cleared spaces and navigates to the built-in preview when no measurement schedule exists", () => {
    const cleared = calibratedProject("project_missing_clear");
    room(cleared, "space_kitchen", "Kitchen");
    area(cleared, "item_linked", { spaceId: "space_kitchen", label: "Linked" });
    addScheduleEntry(cleared, "sched_one", "Areas one");
    store.setProject(cleared, null);
    const clearedBefore = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(p("missing-space").className).toContain("is-success");
    p("missing-space").click();
    expect(lastToast().textContent).toBe(t("takeoffWorkspace.readiness.missingSpaceAll"));
    expect(lastToast().classList.contains("toast-success")).toBe(true);
    expect(Object.keys(mounted.controller.session.scheduleViews)).toEqual([]);
    expect(snapshot()).toEqual(clearedBefore);
    mounted.controller.dispose();
    mounted = null;
    document.querySelectorAll(".toast-stack").forEach((node) => node.replaceChildren());
    const empty = calibratedProject("project_missing_no_schedule");
    room(empty, "space_kitchen", "Kitchen");
    area(empty, "item_missing", { label: "Loose" });
    store.setProject(empty, null);
    const emptyBefore = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(view().querySelector(".tws-sched-preview .schedules-built-in")).toBeTruthy();
    p("missing-space").click();
    expect(lastToast().textContent).toBe(t("takeoffWorkspace.readiness.missingSpaceNoSchedule"));
    expect(lastToast().classList.contains("toast-info")).toBe(true);
    expect(mounted.controller.session.selectedScheduleId).toBeNull();
    expect(view().querySelector(".tws-sched-preview .schedules-built-in")).toBeTruthy();
    expect(document.activeElement).toBe(
      view().querySelector<HTMLElement>("#tws-heading-schedules"),
    );
    expect(snapshot()).toEqual(emptyBefore);
  });
  it("keeps spaces schedules untouched when no measurement schedule exists", () => {
    const project = calibratedProject("project_missing_spaces_only");
    room(project, "space_kitchen", "Kitchen");
    area(project, "item_missing", { label: "Loose" });
    addScheduleEntry(project, "sched_spaces", "Rooms", "spaces");
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_spaces");
    const railSearch = view().querySelector<HTMLInputElement>("#tws-sched-rail-search")!;
    railSearch.value = "zzz";
    railSearch.dispatchEvent(new Event("input", { bubbles: true }));
    expect(mounted.controller.session.scheduleRailSearch).toBe("zzz");
    p("missing-space").click();
    const toastText = lastToast().textContent ?? "";
    expect(toastText).toBe(t("takeoffWorkspace.readiness.missingSpaceNoSchedule"));
    expect(toastText).toContain("+ New schedule…");
    expect(toastText).not.toContain("built-in preview");
    expect(view().querySelector("#tws-sched-new")).toBeTruthy();
    expect(mounted.controller.session.scheduleRailSearch).toBe("");
    expect(view().querySelector<HTMLInputElement>("#tws-sched-rail-search")!.value).toBe("");
    expect(Object.keys(mounted.controller.session.scheduleViews)).toEqual([]);
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_spaces");
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(snapshot()).toEqual(before);
  });
  it("applies the session-only filter in view-only without a refusal toast or project write", () => {
    const project = calibratedProject("project_missing_viewonly");
    room(project, "space_kitchen", "Kitchen");
    area(project, "item_linked", { spaceId: "space_kitchen", label: "Linked" });
    area(project, "item_missing", { label: "Loose" });
    addScheduleEntry(project, "sched_one", "Areas one");
    store.setProject(project, null);
    store.setReadOnly(true);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(p("missing-space").disabled).toBe(false);
    p("missing-space").click();
    expect(mounted.controller.session.scheduleViews.sched_one.filters).toEqual({
      spaceId: SCHEDULE_VIEW_MISSING_SPACE,
    });
    expect(rowLabels()).toEqual(["Loose"]);
    expect(lastToast().classList.contains("toast-info")).toBe(true);
    expect(
      toasts().some(
        (node) =>
          node.classList.contains("toast-warning") || node.classList.contains("toast-error"),
      ),
    ).toBe(false);
    expect(snapshot()).toEqual(before);
  });
});
