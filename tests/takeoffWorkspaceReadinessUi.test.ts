// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { isTakeoffWorkspaceOpen, openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache } from "../src/features/schedules";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  area,
  calibrate,
  calibrateAll,
  length,
  mountWorkspace,
  panel,
  pill,
  readinessProject,
  room,
  snapshot,
  tab,
  toasts,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";
let mounted: MountedWorkspace | null = null;
const p = (name: string) => pill(mounted!.host, name);
const lastToast = () => toasts()[toasts().length - 1];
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
describe("takeoff workspace readiness strip", () => {
  it("renders derived counts, updates live, localizes and swaps to the utility strip", async () => {
    const project = readinessProject("project_readiness_ui");
    room(project, "space_kitchen", "Kitchen");
    area(project, "item_loose", { label: "Loose slab", room: "Loose" });
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    const root = tws(mounted.host);
    const host = root.querySelector<HTMLElement>("#tws-readiness")!;
    expect(host.getAttribute("role")).toBe("group");
    expect(host.getAttribute("aria-label")).toBe(t("takeoffWorkspace.readiness.aria"));
    expect(root.querySelector(".tws-tabs")?.nextElementSibling).toBe(
      root.querySelector(".tws-viewonly"),
    );
    expect(root.querySelector(".tws-viewonly")?.nextElementSibling).toBe(host);
    expect(host.querySelector(".readiness-label")?.textContent).toBe(
      t("takeoffWorkspace.readiness.label"),
    );
    expect(host.querySelector(".readiness-note")?.textContent).toBe(
      t("takeoffWorkspace.readiness.note"),
    );
    expect(host.querySelectorAll(".readiness-pill")).toHaveLength(4);
    expect(p("missing-space").id).toBe("tws-readiness-missing-space");
    expect(p("missing-space").className).toContain("is-warn");
    expect(p("missing-space").textContent).toBe(
      t("takeoffWorkspace.readiness.missingSpaceCount", { count: 1 }),
    );
    expect(p("missing-area").className).toContain("is-warn");
    expect(p("missing-area").textContent).toBe(
      t("takeoffWorkspace.readiness.missingAreaCount", { count: 1 }),
    );
    expect(p("scale").className).toContain("is-warn");
    expect(p("scale").textContent).toBe(
      t("takeoffWorkspace.readiness.pageScaleCount", { count: 2 }),
    );
    expect(p("missing-names").className).toContain("is-neutral");
    expect(p("missing-names").textContent).toBe(
      t("takeoffWorkspace.readiness.roomNamesCount", { count: 1 }),
    );
    expect(snapshot()).toEqual(before);
    const missingSpace = p("missing-space");
    missingSpace.focus();
    store.mutate((current) => {
      const item = current.layers
        .flatMap((layer) => layer.items)
        .find((e) => e.id === "item_loose");
      item!.spaceId = "space_kitchen";
    }, "change");
    expect(document.activeElement).toBe(missingSpace);
    expect(p("missing-space").className).toContain("is-success");
    expect(p("missing-space").textContent).toBe(t("takeoffWorkspace.readiness.missingSpaceNone"));
    expect(p("missing-space").getAttribute("aria-label")).toBe(
      t("takeoffWorkspace.readiness.missingSpaceNone"),
    );
    expect(p("missing-area").className).toContain("is-success");
    expect(p("missing-area").textContent).toBe(t("takeoffWorkspace.readiness.missingAreaNone"));
    store.mutate((current) => room(current, "space_loose", "Loose"), "change");
    expect(p("missing-names").className).toContain("is-success");
    expect(p("missing-names").textContent).toBe(t("takeoffWorkspace.readiness.roomNamesNone"));
    store.mutate((current) => calibrateAll(current), "change");
    expect(p("scale").className).toContain("is-success");
    expect(p("scale").textContent).toBe(t("takeoffWorkspace.readiness.pageScaleNone"));
    const afterMutations = snapshot();
    p("missing-space").focus();
    await setLanguagePreference("sv");
    const localized = tws(mounted.host);
    expect(localized.querySelector("#tws-title")?.textContent).toBe(t("takeoffWorkspace.title"));
    expect(localized.querySelector("#tws-readiness .readiness-label")?.textContent).toBe(
      "Underlag",
    );
    expect(localized.querySelector("#tws-readiness")?.getAttribute("aria-label")).toBe(
      "Underlagsstatus",
    );
    const localizedMissingSpace = localized.querySelector<HTMLButtonElement>(
      '[data-readiness="missing-space"]',
    )!;
    expect(localizedMissingSpace.textContent).toBe("Alla areor har utrymme");
    expect(document.activeElement).toBe(localizedMissingSpace);
    expect(document.activeElement?.id).toBe("tws-readiness-missing-space");
    expect(snapshot()).toEqual(afterMutations);
    tab(mounted.host, "definitions").click();
    const definitionsHost = tws(mounted.host).querySelector<HTMLElement>("#tws-readiness")!;
    expect(definitionsHost.querySelectorAll("button")).toHaveLength(0);
    expect(definitionsHost.querySelector(".readiness-pill")).toBeNull();
    expect(definitionsHost.querySelector(".readiness-label")?.textContent).toBe(
      t("takeoffWorkspace.tab.definitions"),
    );
    expect(definitionsHost.querySelector(".defs-strip-copy")?.textContent).toBe(
      t("takeoffWorkspace.definitions.railNote"),
    );
    expect(definitionsHost.querySelector(".readiness-note")?.textContent).toBe(
      t("takeoffWorkspace.definitions.schemaNote"),
    );
    expect(definitionsHost.getAttribute("aria-label")).toBe(t("takeoffWorkspace.tab.definitions"));
    tab(mounted.host, "schedules").click();
    expect(tws(mounted.host).querySelectorAll("#tws-readiness .readiness-pill")).toHaveLength(4);
    expect(tws(mounted.host).querySelector(".defs-strip-copy")).toBeNull();
  });
  it("reveals the first room missing an area, clears a hiding search and preserves view-only", () => {
    const project = readinessProject("project_readiness_area");
    calibrateAll(project);
    room(project, "space_kitchen", "Kitchen");
    room(project, "space_hall", "Hall");
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    const spaces = panel(mounted.host, "spaces");
    const search = spaces.querySelector<HTMLInputElement>(".spaces-search")!;
    search.value = "zzz";
    search.dispatchEvent(new Event("input"));
    expect(
      [...spaces.querySelectorAll(".space-row")].every(
        (row) => !row.textContent?.includes("Kitchen"),
      ),
    ).toBe(true);
    p("missing-area").click();
    expect(toasts().map((node) => node.textContent)).toContain(
      t("takeoffWorkspace.readiness.missingAreaHint", { name: "Kitchen" }),
    );
    expect(lastToast().classList.contains("toast-info")).toBe(true);
    const kitchenRow = [...spaces.querySelectorAll<HTMLElement>(".space-row")].find(
      (row) => row.dataset.spaceId === "space_kitchen",
    )!;
    expect(search.value).toBe("");
    expect(document.activeElement).toBe(
      kitchenRow.querySelector<HTMLButtonElement>(".space-edit-btn"),
    );
    expect(snapshot()).toEqual(before);
    store.setReadOnly(true);
    expect(p("missing-area").disabled).toBe(false);
    p("missing-area").click();
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expect(snapshot()).toEqual(before);
  });
  it("keeps a pending room reveal while an edit form is open without losing the draft", () => {
    const project = readinessProject("project_readiness_area_edit");
    calibrateAll(project);
    room(project, "space_kitchen", "Kitchen");
    room(project, "space_hall", "Hall");
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    const spaces = panel(mounted.host, "spaces");
    spaces.querySelector<HTMLButtonElement>('[aria-label="Edit Kitchen"]')!.click();
    const name = spaces.querySelector<HTMLInputElement>('input[aria-label="Name"]')!;
    name.value = "Draft Kitchen";
    name.dispatchEvent(new Event("change"));
    p("missing-area").click();
    expect(lastToast().textContent).toBe(
      t("takeoffWorkspace.readiness.missingAreaHint", { name: "Kitchen" }),
    );
    expect(lastToast().textContent).not.toMatch(/opened/i);
    expect(spaces.querySelector(".spaces-form")).toBeTruthy();
    expect(name.isConnected).toBe(true);
    expect(name.value).toBe("Draft Kitchen");
    expect(snapshot()).toEqual(before);
    spaces.querySelector<HTMLButtonElement>(".space-cancel-btn")!.click();
    const kitchenRow = [...spaces.querySelectorAll<HTMLElement>(".space-row")].find(
      (row) => row.dataset.spaceId === "space_kitchen",
    )!;
    expect(document.activeElement).toBe(
      kitchenRow.querySelector<HTMLButtonElement>(".space-edit-btn"),
    );
    expect(snapshot()).toEqual(before);
  });
  it("shows success messages when there is nothing missing", () => {
    const project = readinessProject("project_readiness_clear");
    calibrateAll(project);
    room(project, "space_kitchen", "Kitchen");
    area(project, "item_linked", { spaceId: "space_kitchen", label: "Linked" });
    length(project, "item_room", { room: "Kitchen" });
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(p("missing-space").className).toContain("is-success");
    p("missing-space").click();
    expect(lastToast().textContent).toBe(t("takeoffWorkspace.readiness.missingSpaceAll"));
    expect(lastToast().classList.contains("toast-success")).toBe(true);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(snapshot()).toEqual(before);
  });
  it("focuses and pulses the room-text action from the room-names pill", () => {
    const project = readinessProject("project_readiness_names");
    calibrateAll(project);
    room(project, "space_kitchen", "Kitchen");
    area(project, "item_loose", { label: "Loose", room: "Attic" });
    store.setProject(project, null);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    p("missing-names").click();
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    const action = panel(mounted.host, "spaces").querySelector<HTMLButtonElement>(
      ".spaces-room-text",
    )!;
    expect(document.activeElement).toBe(action);
    expect(action.classList.contains("defs-attention")).toBe(true);
    expect(action.textContent).toBe(`${t("spaces.roomTextAction")} (1)…`);
    expect(action.title).toBe(t("takeoffWorkspace.spaces.roomTextTitle", { names: "Attic" }));
    expect(lastToast().textContent).toBe(
      t("takeoffWorkspace.readiness.missingNamesHint", { count: 1 }),
    );
    expect(store.project?.spaces).toHaveLength(1);
    expect(snapshot()).toEqual(before);
  });
  it("identifies the room-text destination but keeps its disabled view-only state", () => {
    const project = readinessProject("project_readiness_names_viewonly");
    calibrateAll(project);
    room(project, "space_kitchen", "Kitchen");
    area(project, "item_loose", { label: "Loose", room: "Attic" });
    store.setProject(project, null);
    store.setReadOnly(true);
    const before = snapshot();
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    expect(p("missing-names").disabled).toBe(false);
    p("missing-names").click();
    const spaces = panel(mounted.host, "spaces");
    const action = spaces.querySelector<HTMLButtonElement>(".spaces-room-text")!;
    expect(action.disabled).toBe(true);
    expect(action.title).toBe(t("viewOnly.disabled"));
    expect(document.activeElement).toBe(spaces.querySelector<HTMLElement>("#tws-heading-spaces"));
    expect(lastToast().classList.contains("toast-info")).toBe(true);
    expect(snapshot()).toEqual(before);
  });
  it("opens the first uncalibrated page with focus return and handles calibrated pages", () => {
    const project = readinessProject("project_readiness_scale");
    calibrate(project, 0);
    store.setProject(project, null);
    const before = snapshot();
    const calls: string[] = [];
    let openAtGo: boolean | null = null;
    mounted = mountWorkspace({
      goToPage: (page) => {
        calls.push(`page:${page}`);
        openAtGo = isTakeoffWorkspaceOpen();
      },
      focusDrawing: () => calls.push("focus"),
    });
    expect(openTakeoffWorkspace()).toBe(true);
    expect(p("scale").textContent).toBe(
      t("takeoffWorkspace.readiness.pageScaleCount", { count: 1 }),
    );
    store.setReadOnly(true);
    expect(p("scale").disabled).toBe(false);
    p("scale").click();
    expect(calls).toEqual(["page:2", "focus"]);
    expect(openAtGo).toBe(false);
    expect(mounted.host.hidden).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(lastToast().textContent).toBe(
      t("takeoffWorkspace.readiness.pageScaleMissing", { count: 1 }),
    );
    expect(lastToast().classList.contains("toast-warning")).toBe(true);
    expect(snapshot()).toEqual(before);
    document.querySelectorAll(".toast-stack").forEach((node) => node.replaceChildren());
    store.setReadOnly(false);
    store.mutate((current) => calibrate(current, 1), "change");
    const calibrated = snapshot();
    calls.length = 0;
    expect(openTakeoffWorkspace()).toBe(true);
    expect(p("scale").className).toContain("is-success");
    p("scale").click();
    expect(calls).toEqual([]);
    expect(isTakeoffWorkspaceOpen()).toBe(true);
    expect(lastToast().textContent).toBe(t("takeoffWorkspace.readiness.pageScaleAll"));
    expect(lastToast().classList.contains("toast-success")).toBe(true);
    expect(snapshot()).toEqual(calibrated);
  });
});
