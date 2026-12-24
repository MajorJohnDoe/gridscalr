// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import { openFieldsDialog } from "../src/features/fields";
import { openSpacesDialog, createSpace, emptySpaceDraft } from "../src/features/spaces";
import {
  openPlacementDialog,
  openScheduleBuilder,
  placementCount,
} from "../src/features/schedules";
import {
  openSaveAsTemplateDialog,
  openTakeoffTemplateWizard,
} from "../src/features/takeoffTemplates";
import { openLineTypeDialog } from "../src/features/schematics";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project, ScheduleDefinition } from "../src/model/types";
import { store } from "../src/state/store";
import {
  button,
  cleanupL3,
  control,
  expectL3Shell,
  nextFrame,
  pressEscape,
} from "./helpers/dialogL3";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

function makeProject(pages = 1): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", pages)));
}

function addLength(project: Project): MarkupItem {
  const item: MarkupItem = {
    id: "item_wall",
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { ...SCALE },
    label: "Wall A",
    createdAt: NOW,
    updatedAt: NOW,
  };
  addItem(project, layersForKind(project, "measure")[0].id, item);
  return item;
}

function addSchedule(project: Project): ScheduleDefinition {
  const schedule: ScheduleDefinition = {
    id: "sched_ui",
    name: "Walls",
    source: "measurements",
    rowMode: "items",
    columns: [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "value", visible: true, format: "unit" },
    ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
  };
  project.schedules.push(schedule);
  return schedule;
}

beforeEach(() => {
  localStorage.clear();
  store.setProject(makeProject(), null);
});

afterEach(() => {
  cleanupL3();
  localStorage.clear();
  store.closeProject();
});

describe("L3 form/editor V5 parity (#649)", () => {
  it("opens the custom fields editor as a tabbed V5 window with wired search", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const done = openFieldsDialog();
    const root = expectL3Shell(document.querySelector(".fields-dialog"), {
      className: "fields-dialog",
      archetype: "a-std",
      footer: 1,
    });
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')];
    expect(tabs).toHaveLength(2);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(root.querySelector<HTMLElement>('[role="tabpanel"]')?.hidden).not.toBe(true);
    const search = root.querySelector<HTMLInputElement>(".fields-search input");
    expect(search).not.toBeNull();
    expect(search?.getAttribute("aria-label")).toBe(t("fields.searchAria"));
    tabs[1].click();
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    expect(root.querySelector<HTMLElement>(".fields-sets-panel")?.hidden).toBe(false);
    pressEscape();
    await done;
    expect(document.querySelector(".fields-dialog")).toBeNull();
  });

  it("opens the space register as a V5 window with a wrapped search input", async () => {
    const project = makeProject();
    createSpace(project, {
      ...emptySpaceDraft(project.spaces),
      name: "Ground floor",
      kind: "floor",
    });
    store.setProject(project, null);
    const done = openSpacesDialog();
    const root = expectL3Shell(document.querySelector(".spaces-window"), {
      className: "spaces-window",
      archetype: "a-std",
      footer: 1,
    });
    const search = root.querySelector<HTMLInputElement>(".spaces-search");
    expect(search).not.toBeNull();
    expect(search?.closest(".d-search")).not.toBeNull();
    expect(search?.closest(".spaces-search-wrap")).not.toBeNull();
    expect(search?.getAttribute("aria-label")).toBe(t("spaces.searchAria"));
    expect(root.querySelectorAll(".spaces-add.d-btn.is-primary")).toHaveLength(1);
    expect(root.querySelector(".spaces-add svg")).not.toBeNull();
    expect(root.querySelector(".spaces-room-text.d-btn.is-outline svg")).not.toBeNull();
    expect(root.querySelector(".spaces-register-head .d-section-title")?.textContent).toBe(
      t("spaces.registerTitle"),
    );
    expect(root.querySelector(".spaces-intro")?.textContent).toBe(t("spaces.intro"));
    const table = root.querySelector<HTMLTableElement>(".spaces-table-wrap .d-table.spaces-table");
    expect(table).not.toBeNull();
    const headers = [...table!.querySelectorAll("thead th")];
    expect(headers.map((th) => th.textContent)).toEqual([
      t("spaces.name"),
      t("spaces.kind"),
      t("spaces.columns.location"),
      t("spaces.columns.area"),
      t("spaces.columns.source"),
      t("spaces.columns.actions"),
    ]);
    for (const th of headers) expect(th.getAttribute("scope")).toBe("col");
    expect(root.querySelectorAll(".spaces-table tbody tr.space-row")).toHaveLength(1);
    expect(root.querySelector(".space-row .space-path")?.textContent).toBe("\u2014");
    expect(root.querySelector(".space-row .space-source-pill")?.textContent).toBe("Missing");
    expect(root.querySelector(".d-card.space-list")).toBeNull();
    pressEscape();
    await done;
    expect(document.querySelector(".spaces-window")).toBeNull();
  });

  it("opens the takeoff builder with header actions and the placement variant in its form state", async () => {
    const project = makeProject(2);
    addLength(project);
    addSchedule(project);
    store.setProject(project, null);
    const builderDone = openScheduleBuilder("sched_ui");
    await nextFrame();
    const builder = expectL3Shell(document.querySelector(".schedules-builder-window"), {
      className: "schedules-builder-window",
      archetype: "a-std",
      footer: 1,
    });
    expect(
      builder.querySelector(".dlg-head .schedules-builder-save")?.classList.contains("is-primary"),
    ).toBe(true);
    expect(builder.querySelector(".dlg-head .schedules-builder-more.d-iconbtn")).not.toBeNull();
    expect(
      builder.querySelector(".dlg-titles .schedules-builder-save-state.d-pill"),
    ).not.toBeNull();
    expect(
      [...builder.querySelectorAll(".schedules-builder-block > .d-head-row h3")].map(
        (node) => node.textContent,
      ),
    ).toEqual([t("schedules.builder.sourceAndName"), t("schedules.builder.content")]);
    expect(builder.querySelector(".schedules-builder-source-card.d-card .d-row")).not.toBeNull();
    expect(builder.querySelector(".schedules-builder-rowmode .d-row")).not.toBeNull();
    expect(
      builder.querySelector(
        ".schedules-builder-rail .schedules-builder-preview .d-table-wrap .d-table",
      ),
    ).not.toBeNull();
    expect(button(builder, t("schedules.builder.chooseColumns"))).toBeTruthy();
    builder.querySelector<HTMLButtonElement>(".dlg-close")!.click();
    await builderDone;
    expect(document.querySelector(".schedules-builder-window")).toBeNull();

    const placementDone = openPlacementDialog("sched_ui");
    const placement = expectL3Shell(document.querySelector(".schedules-placement-window"), {
      className: "schedules-placement-window",
      archetype: "a-form",
      footer: 2,
    });
    const allRows = placement.querySelector<HTMLInputElement>(
      ".schedules-placement-all-rows input",
    )!;
    const start = control<HTMLInputElement>(placement, t("schedules.placement.rowStart"))!;
    expect(allRows.checked).toBe(true);
    expect(start.disabled).toBe(true);
    allRows.click();
    expect(start.disabled).toBe(false);
    const width = control<HTMLInputElement>(placement, t("schedules.placement.width"))!;
    width.value = "10";
    button(placement, t("schedules.placement.place"))!.click();
    await nextFrame();
    expect(document.querySelector(".schedules-placement-window")).toBe(placement);
    expect(placement.querySelector(".d-error:not([hidden])")?.textContent).toContain(
      t("schedules.placement.invalidWidth"),
    );
    expect(placementCount(store.project!, "sched_ui")).toBe(0);
    button(placement, t("common.cancel"))!.click();
    await placementDone;
    expect(document.querySelector(".schedules-placement-window")).toBeNull();
  });

  it("opens the template wizard and save-as-template form with V5 choice cards", async () => {
    const wizardDone = openTakeoffTemplateWizard();
    await nextFrame();
    const wizard = expectL3Shell(document.querySelector(".takeoff-template-wizard-modal"), {
      className: "takeoff-template-wizard-modal",
      archetype: "a-std",
      footer: 1,
    });
    expect(wizard.querySelectorAll(".takeoff-template-card.d-choice").length).toBeGreaterThan(0);
    expect(wizard.querySelector(".takeoff-wizard-step-title")?.getAttribute("tabindex")).toBe("-1");
    pressEscape();
    await wizardDone;
    expect(document.querySelector(".takeoff-template-wizard-modal")).toBeNull();

    const saveDone = openSaveAsTemplateDialog();
    const save = expectL3Shell(document.querySelector(".takeoff-save-template-window"), {
      className: "takeoff-save-template-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(
      save.querySelectorAll('.takeoff-save-template-destinations .d-choice input[type="radio"]'),
    ).toHaveLength(3);
    expect(save.querySelector(".takeoff-save-template-toolchest .d-check")).not.toBeNull();
    pressEscape();
    await saveDone;
  });

  it("edits line types in a V5 table and selected-row editor, validates names and applies one undo step", async () => {
    const project = makeProject();
    project.lineTypes = [
      { id: "line_a", name: "Cable tray", color: "#4cc9f0", widthPt: 2, style: "solid" },
      { id: "line_b", name: "Pipe", color: "#ff0000", widthPt: 1.5, style: "dashed" },
    ];
    store.setProject(project, null);
    store.clearHistory();
    const done = openLineTypeDialog();
    const root = expectL3Shell(document.querySelector(".line-type-dialog-window"), {
      className: "line-type-dialog-window",
      archetype: "a-std",
      footer: 2,
    });
    const table = root.querySelector<HTMLTableElement>(".line-type-table")!;
    const headers = [...table.querySelectorAll("thead th")];
    expect(headers.map((th) => th.textContent)).toEqual([
      t("lineType.dialog.name"),
      t("lineType.dialog.color"),
      t("lineType.dialog.width"),
      t("lineType.dialog.style"),
    ]);
    for (const th of headers) expect(th.getAttribute("scope")).toBe("col");
    expect(root.querySelectorAll(".line-type-row")).toHaveLength(2);
    expect(root.querySelector(".line-type-count")?.textContent).toBe(
      t("lineType.dialog.count", { count: 2 }),
    );
    const selects = () => [
      ...root.querySelectorAll<HTMLButtonElement>(".line-type-row .line-type-select"),
    ];
    expect(selects()[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(selects()[1]!.getAttribute("aria-pressed")).toBe("false");
    expect(
      root.querySelector(".line-type-row.is-selected")?.getAttribute("data-line-type-id"),
    ).toBe("line_a");
    expect(root.querySelector<HTMLInputElement>(".line-type-name")?.value).toBe("Cable tray");

    const search = root.querySelector<HTMLInputElement>(".line-type-search input")!;
    search.value = "Pipe";
    search.dispatchEvent(new Event("input"));
    expect(root.querySelectorAll(".line-type-row")).toHaveLength(1);
    expect(selects()[0]!.textContent).toBe("Pipe");
    expect(root.querySelector<HTMLInputElement>(".line-type-name")?.value).toBe("Pipe");
    search.value = "nothing";
    search.dispatchEvent(new Event("input"));
    expect(root.querySelectorAll(".line-type-row")).toHaveLength(0);
    expect(root.querySelector(".line-type-empty")?.textContent).toBe(
      t("lineType.dialog.noMatches"),
    );
    expect(root.querySelector<HTMLElement>(".line-type-editor-host")?.hidden).toBe(true);
    search.value = "";
    search.dispatchEvent(new Event("input"));

    root.querySelector<HTMLButtonElement>(".line-type-add")!.click();
    expect(root.querySelectorAll(".line-type-row")).toHaveLength(3);
    expect(root.querySelector<HTMLInputElement>(".line-type-name")?.value).toBe(
      t("lineType.dialog.newName"),
    );
    expect(root.querySelector<HTMLInputElement>(".line-type-width")?.value).toBe("2");
    expect(root.querySelector<HTMLSelectElement>(".line-type-style")?.value).toBe("solid");
    expect(root.querySelector(".line-type-colour .d-color-hex")?.textContent).toBe("#4cc9f0");
    const firstName = root.querySelector<HTMLInputElement>(".line-type-name")!;
    firstName.value = "";
    firstName.dispatchEvent(new Event("input"));
    root.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="apply"]')!.click();
    await nextFrame();
    expect(document.querySelector(".line-type-dialog-window")).toBe(root);
    expect(root.querySelector(".d-error:not([hidden])")?.textContent).toContain(
      t("lineType.dialog.emptyName"),
    );
    expect(store.project!.lineTypes).toHaveLength(2);

    firstName.value = "Tray";
    firstName.dispatchEvent(new Event("input"));
    root.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="apply"]')!.click();
    await done;
    expect(document.querySelector(".line-type-dialog-window")).toBeNull();
    expect(store.project!.lineTypes[2].name).toBe("Tray");
    expect(store.project!.lineTypes).toHaveLength(3);
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.project!.lineTypes).toHaveLength(2);
    expect(store.project!.lineTypes[0].name).toBe("Cable tray");
    expect(store.project!.lineTypes[1].name).toBe("Pipe");
  });

  it("selects line-type table rows accessibly and keeps edits when switching rows", async () => {
    const project = makeProject();
    project.lineTypes = [
      { id: "line_a", name: "Cable tray", color: "#4cc9f0", widthPt: 2, style: "solid" },
      { id: "line_b", name: "Pipe", color: "#ff0000", widthPt: 1.5, style: "dashed" },
    ];
    store.setProject(project, null);
    store.clearHistory();
    const done = openLineTypeDialog();
    const root = expectL3Shell(document.querySelector(".line-type-dialog-window"), {
      className: "line-type-dialog-window",
      archetype: "a-std",
      footer: 2,
    });
    const selects = () => [
      ...root.querySelectorAll<HTMLButtonElement>(".line-type-row .line-type-select"),
    ];
    const name = () => root.querySelector<HTMLInputElement>(".line-type-name")!;
    expect(selects()[0]!.getAttribute("aria-label")).toBe(
      t("lineType.dialog.selectRow", { name: "Cable tray" }),
    );
    name().value = "Edited tray";
    name().dispatchEvent(new Event("input"));
    expect(selects()[0]!.textContent).toBe("Edited tray");
    expect(root.querySelector(".dlg-foot .d-btn.is-primary")).not.toBeNull();

    selects()[0]!.focus();
    selects()[0]!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }),
    );
    expect(selects()[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(selects()[1]);
    expect(name().value).toBe("Pipe");
    selects()[1]!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }),
    );
    expect(name().value).toBe("Edited tray");

    const width = () => root.querySelector<HTMLInputElement>(".line-type-width")!;
    width().value = "3.5";
    width().dispatchEvent(new Event("input"));
    const style = () => root.querySelector<HTMLSelectElement>(".line-type-style")!;
    style().value = "dashed";
    style().dispatchEvent(new Event("change"));
    selects()[1]!.click();
    expect(name().value).toBe("Pipe");
    selects()[0]!.click();
    expect(name().value).toBe("Edited tray");
    expect(width().value).toBe("3.5");
    expect(style().value).toBe("dashed");

    root.querySelector<HTMLButtonElement>(".line-type-remove")!.click();
    expect(root.querySelectorAll(".line-type-row")).toHaveLength(1);
    expect(name().value).toBe("Pipe");
    expect(root.querySelector<HTMLButtonElement>(".line-type-remove")!.disabled).toBe(true);
    pressEscape();
    await done;
    expect(store.project!.lineTypes.map((entry) => entry.name)).toEqual(["Cable tray", "Pipe"]);
    expect(store.canUndo).toBe(false);
  });
});
