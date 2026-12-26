// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  openTakeoffWorkspace,
  resolveTakeoffWorkspaceScheduleSelection,
} from "../src/features/takeoffWorkspace";
import { createPlacement, placementCount, scheduleDeleteMessage } from "../src/features/schedules";
import { t } from "../src/i18n";
import { addItem, layersForKind } from "../src/model/layers";
import type { Project, ScheduleDefinition } from "../src/model/types";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { pageIdFor } from "./helpers/pages";
import {
  makeWorkspaceProject,
  mountWorkspace,
  nextFrame,
  panel,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";
const NOW = "2026-01-01T00:00:00.000Z";
let mounted: MountedWorkspace | null = null;
function addSchedule(
  project: Project,
  entry: Partial<ScheduleDefinition> & Pick<ScheduleDefinition, "id" | "name" | "source">,
): void {
  const source = entry.source;
  project.schedules.push({
    rowMode: "items",
    columns: [
      { id: `${entry.id}_c1`, field: source === "spaces" ? "name" : "label", visible: true },
      { id: `${entry.id}_c2`, field: source === "spaces" ? "area" : "value", visible: true },
    ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...entry,
  });
}
function addAreaItem(project: Project, categoryId: string): void {
  addItem(project, layersForKind(project, "measure")[0].id, {
    id: "item_floor",
    pageId: pageIdFor(1),
    kind: "area",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 0, y: 100 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { pointsPerMeter: 100, sourceUnit: "m" },
    createdAt: NOW,
    updatedAt: NOW,
    categoryId,
  });
}
const view = (): HTMLElement => panel(mounted!.host, "schedules");
const text = (selector: string): string | null | undefined =>
  view().querySelector<HTMLElement>(selector)?.textContent;
const rail = (): HTMLButtonElement[] => [
  ...view().querySelectorAll<HTMLButtonElement>(".tws-sched-item"),
];
const header = (id: string): HTMLButtonElement =>
  document.querySelector<HTMLButtonElement>(`#${id}`)!;
const heading = (): string => text("#tws-heading-schedules") ?? "";
const popItem = (name: string): HTMLButtonElement => {
  const node = document.querySelector<HTMLButtonElement>(`.popover .${name}`);
  if (!node) throw new Error(`missing popover item ${name}`);
  return node;
};
function expectDisabled(button: HTMLButtonElement, title: string, describedBy?: string): void {
  expect(button.disabled).toBe(true);
  expect(button.title).toBe(title);
  if (describedBy) expect(button.getAttribute("aria-describedby")).toBe(describedBy);
}
async function closeDialog(selector: string): Promise<void> {
  const close = document.querySelector<HTMLButtonElement>(`${selector} .dlg-close`);
  if (!close) throw new Error(`missing close in ${selector}`);
  close.click();
  await nextFrame();
}
async function openAndClose(id: string, selector: string, value?: string): Promise<void> {
  header(id).click();
  await nextFrame();
  if (value !== undefined) {
    expect(
      document.querySelector<HTMLInputElement>(`${selector} .schedules-builder-name`)?.value,
    ).toBe(value);
  }
  expect(document.querySelector(selector)).toBeTruthy();
  await closeDialog(selector);
  expect(document.activeElement).toBe(header(id));
}
afterEach(() => {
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
});
describe("takeoff workspace Mängdscheman", () => {
  it("resolves a stable selection, falls back to the first schedule and clears when empty", () => {
    expect(resolveTakeoffWorkspaceScheduleSelection([{ id: "a" }, { id: "b" }], "b")).toBe("b");
    expect(resolveTakeoffWorkspaceScheduleSelection([{ id: "a" }, { id: "b" }], "x")).toBe("a");
    expect(resolveTakeoffWorkspaceScheduleSelection([], "a")).toBeNull();
    expect(resolveTakeoffWorkspaceScheduleSelection(null, "a")).toBeNull();
  });
  it("renders rail, source pills/meta and live measurement/spaces tables without writing", () => {
    const project = makeWorkspaceProject();
    project.spaces[0].pageId = pageIdFor(1);
    addSchedule(project, { id: "sched_spaces", name: "Rooms", source: "spaces" });
    store.setProject(project, null);
    store.setPage(2);
    const layer = layersForKind(project, "measure")[0];
    store.setSelection({ layerId: layer.id, itemId: "item_wall" });
    const before = {
      revision: store.revision,
      dirty: store.dirty,
      page: store.ui.page,
      selection: store.ui.selection.map((ref) => ({ ...ref })),
    };
    const navigateToItem = vi.fn();
    const goToPage = vi.fn();
    mounted = mountWorkspace({ navigateToItem, goToPage });
    expect(openTakeoffWorkspace()).toBe(true);
    expect(
      rail().map((node) => [node.dataset.scheduleId, node.getAttribute("aria-pressed")]),
    ).toEqual([
      ["sched_hub", "true"],
      ["sched_spaces", "false"],
    ]);
    const measurements = t("schedules.builder.source.measurements");
    const spaces = t("schedules.builder.source.spaces");
    expect(rail()[0].querySelector(".sched-name")?.textContent).toBe("Wall table");
    expect(rail()[0].querySelector(".d-pill")?.textContent).toBe(measurements);
    expect(rail()[1].querySelector(".sched-meta")?.textContent).toContain(spaces);
    expect(heading()).toBe("Wall table");
    expect(text(".tws-sched-source")).toBe(measurements);
    expect(text(".tws-sched-meta")).toContain(t("takeoffWorkspace.schedules.rows", { count: 1 }));
    expect(text(".schedules-table thead")).toContain(t("schedules.field.label"));
    expect(view().querySelector(".schedules-row-link")).toBeNull();
    const wallRow = view().querySelector<HTMLElement>(
      '.schedules-row[data-row-id="measurement:item_wall"]',
    )!;
    expect(wallRow.getAttribute("aria-selected")).toBe("true");
    expect(wallRow.tabIndex).toBe(0);
    wallRow.click();
    expect(navigateToItem).not.toHaveBeenCalled();
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_wall"]);
    wallRow.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    expect(navigateToItem).toHaveBeenCalledWith(pageIdFor(1), layer.id, "item_wall");
    expect(mounted.host.hidden).toBe(true);
    expect(openTakeoffWorkspace()).toBe(true);
    rail()[1].focus();
    rail()[1].click();
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_spaces");
    expect(rail()[1].getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(rail()[1]);
    expect(heading()).toBe("Rooms");
    expect(text(".tws-sched-source")).toBe(spaces);
    const spaceRow = view().querySelector<HTMLElement>(
      '.schedules-row[data-row-id="space:space_room"]',
    )!;
    expect(spaceRow.getAttribute("aria-selected")).toBe("true");
    spaceRow.click();
    expect(goToPage).not.toHaveBeenCalled();
    spaceRow.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    expect(goToPage).toHaveBeenCalledWith(1);
    expect(mounted.host.hidden).toBe(true);
    expect(openTakeoffWorkspace()).toBe(true);
    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(mounted.host.hidden).toBe(true);
    expect(openTakeoffWorkspace()).toBe(true);
    expect(rail()[1].getAttribute("aria-pressed")).toBe("true");
    expect([store.revision, store.dirty, store.ui.page]).toEqual([
      before.revision,
      before.dirty,
      before.page,
    ]);
    expect(store.ui.selection).toEqual(before.selection);
  });
  it("renders groups, totals, mixed-unit/invalid warnings and the no-row state", () => {
    const project = makeWorkspaceProject();
    const floor =
      project.categories.find((entry) => entry.name === "Floor") ?? project.categories[0];
    addAreaItem(project, floor.id);
    const grouped = project.schedules[0];
    grouped.name = "Grouped";
    grouped.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
      { id: "c3", field: "value", visible: true },
      { id: "c4", field: "unit", visible: true },
      { id: "c5", field: "missingField", visible: true },
    ];
    grouped.groupBy = "category";
    grouped.totals = [{ field: "value", op: "sum" }];
    addSchedule(project, {
      id: "sched_empty",
      name: "Empty",
      source: "measurements",
      filters: { itemKinds: ["count"] },
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    expect(view().querySelectorAll(".schedules-group-row")).toHaveLength(2);
    expect(view().querySelectorAll(".schedules-table tbody .schedules-row")).toHaveLength(2);
    expect(text(".schedules-mixed-warning")).toBe(t("schedules.mixedUnits"));
    expect(view().querySelectorAll(".schedules-total-row").length).toBeGreaterThanOrEqual(2);
    expect(view().querySelector("th.is-invalid")?.getAttribute("title")).toBe(
      t("schedules.invalidField", { field: "missingField" }),
    );
    expect(text(".schedules-foot-warning")).toBe(t("schedules.invalidWarning"));
    expect(text(".tws-sched-meta")).toContain(
      t("schedules.builder.summaryGrouped", { field: t("schedules.field.category") }),
    );
    rail()[1].click();
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_empty");
    expect(text(".schedules-empty")).toContain(t("schedules.empty"));
    expect(view().querySelector(".schedules-table")).toBeNull();
    expect(text(".schedules-foot-count")).toBe(t("schedules.footer", { count: 0 }));
  });
  it("opens existing dialogs, forwards CSV callbacks and duplicates in one undo step", async () => {
    store.setProject(makeWorkspaceProject(), null);
    const exportScheduleCsv = vi.fn();
    const importScheduleCsv = vi.fn();
    mounted = mountWorkspace({ exportScheduleCsv, importScheduleCsv });
    openTakeoffWorkspace();
    expect(header("tws-sched-edit").textContent).toBe(t("schedules.editSchedule"));
    header("tws-sched-edit").click();
    const nameInput = document.querySelector<HTMLInputElement>(".schedules-builder-name")!;
    expect(nameInput.value).toBe("Wall table");
    nameInput.value = "Renamed";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector<HTMLButtonElement>(".schedules-builder-save")!.click();
    await nextFrame();
    expect([store.project?.schedules[0].name, heading()]).toEqual(["Renamed", "Renamed"]);
    await closeDialog(".schedules-builder-window");
    expect(document.activeElement).toBe(header("tws-sched-edit"));
    await openAndClose("tws-sched-wizard", ".takeoff-template-wizard-modal");
    await openAndClose("tws-sched-place", ".schedules-placement-window");
    await openAndClose(
      "tws-sched-new",
      ".schedules-builder-window",
      t("schedules.builder.defaultName"),
    );
    header("tws-sched-more").click();
    expect(
      [...document.querySelectorAll(".popover .popover-item")].map((n) => n.textContent),
    ).toEqual([
      t("schedulesCsv.export"),
      t("schedulesCsv.import"),
      t("takeoffWorkspace.schedules.duplicate"),
      t("takeoffTemplates.saveAs.action"),
      t("takeoffWorkspace.schedules.delete"),
    ]);
    popItem("tws-sched-action-export").click();
    expect(exportScheduleCsv).toHaveBeenCalledWith("sched_hub");
    header("tws-sched-more").click();
    popItem("tws-sched-action-import").click();
    expect(importScheduleCsv).toHaveBeenCalledWith("sched_hub");
    header("tws-sched-more").click();
    popItem("tws-sched-action-duplicate").click();
    expect(store.project?.schedules).toHaveLength(2);
    const copy = store.project!.schedules[1];
    expect(copy.name).toContain("Renamed");
    expect(heading()).toBe(copy.name);
    expect(mounted.controller.session.selectedScheduleId).toBe(copy.id);
    store.undo();
    expect(store.project?.schedules).toHaveLength(1);
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_hub");
    header("tws-sched-more").click();
    popItem("tws-sched-action-save-template").click();
    await nextFrame();
    expect(document.querySelector(".takeoff-save-template-window")).toBeTruthy();
    await closeDialog(".takeoff-save-template-window");
    expect(document.activeElement).toBe(header("tws-sched-more"));
  });
  it("deletes placements and schedule in one step and revalidates by stable id", () => {
    const project = makeWorkspaceProject();
    addSchedule(project, { id: "sched_keep", name: "Keep", source: "measurements" });
    createPlacement(project, { scheduleId: "sched_hub", pageId: pageIdFor(1), width: 200 });
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    header("tws-sched-more").click();
    popItem("tws-sched-action-delete").click();
    const confirm = view().querySelector<HTMLElement>(".tws-sched-confirm")!;
    expect(confirm.hidden).toBe(false);
    expect(confirm.textContent).toContain(scheduleDeleteMessage("Wall table", 1));
    const destroy = confirm.querySelector<HTMLButtonElement>(".is-danger")!;
    expect(document.activeElement).toBe(destroy);
    destroy.click();
    expect(store.project?.schedules.map((entry) => entry.id)).toEqual(["sched_keep"]);
    expect(placementCount(store.project!, "sched_hub")).toBe(0);
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_keep");
    expect([heading(), document.activeElement]).toEqual(["Keep", rail()[0]]);
    store.undo();
    expect(store.project?.schedules).toHaveLength(2);
    expect(placementCount(store.project!, "sched_hub")).toBe(1);
    rail()[0].click();
    header("tws-sched-more").click();
    popItem("tws-sched-action-delete").click();
    const stale = view().querySelector<HTMLElement>(".tws-sched-confirm")!;
    const revision = store.revision;
    store.project!.schedules = store.project!.schedules.filter((entry) => entry.id !== "sched_hub");
    stale.querySelector<HTMLButtonElement>(".is-danger")!.click();
    expect(store.revision).toBe(revision);
    expect(stale.hidden).toBe(true);
    expect(store.project?.schedules.map((entry) => entry.id)).toEqual(["sched_keep"]);
  });
  it("keeps viewing, selection, row navigation and export active in view-only", () => {
    const project = makeWorkspaceProject();
    addSchedule(project, { id: "sched_other", name: "Other", source: "measurements" });
    store.setProject(project, null);
    store.setReadOnly(true);
    const navigateToItem = vi.fn();
    const exportScheduleCsv = vi.fn();
    const importScheduleCsv = vi.fn();
    mounted = mountWorkspace({ navigateToItem, exportScheduleCsv, importScheduleCsv });
    openTakeoffWorkspace();
    const note = tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    expect(tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    const gated = ["tws-sched-edit", "tws-sched-place", "tws-sched-wizard", "tws-sched-new"];
    for (const id of gated) expectDisabled(header(id), t("viewOnly.disabled"), note.id);
    expect(rail().map((node) => node.disabled)).toEqual([false, false]);
    expect(header("tws-sched-more").disabled).toBe(false);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    rail()[1].click();
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_other");
    expect(view().querySelector(".schedules-table")).toBeTruthy();
    const row = view().querySelector<HTMLElement>(".schedules-row[data-row-id]")!;
    row.click();
    expect(navigateToItem).not.toHaveBeenCalled();
    expect(mounted.controller.session.selectedRowIds).toEqual([row.dataset.rowId]);
    row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    expect(navigateToItem).toHaveBeenCalled();
    expect(mounted.host.hidden).toBe(true);
    expect(openTakeoffWorkspace()).toBe(true);
    header("tws-sched-more").click();
    expect(popItem("tws-sched-action-export").disabled).toBe(false);
    popItem("tws-sched-action-export").click();
    expect(exportScheduleCsv).toHaveBeenCalledWith("sched_other");
    header("tws-sched-more").click();
    for (const name of [
      "tws-sched-action-import",
      "tws-sched-action-duplicate",
      "tws-sched-action-save-template",
      "tws-sched-action-delete",
    ]) {
      expectDisabled(popItem(name), t("viewOnly.disabled"));
    }
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true }));
    store.setReadOnly(false);
    expect(tws(mounted.host).querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(true);
    for (const id of gated) {
      expect(header(id).disabled).toBe(false);
      expect(header(id).getAttribute("aria-describedby")).toBeNull();
    }
    store.setReadOnly(true);
    expect(header("tws-sched-edit").disabled).toBe(true);
  });
  it("handles zero schedules and resets selection on project identity change", () => {
    const empty = makeWorkspaceProject("project_empty");
    empty.schedules = [];
    store.setProject(empty, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    expect(rail()).toHaveLength(0);
    expect(text(".tws-sched-count")).toBe("0");
    expect(view().querySelector<HTMLElement>(".tws-sched-rail-empty")!.hidden).toBe(false);
    expect(text(".tws-sched-preview-title")).toBe(t("schedules.preview.title"));
    expect(text(".tws-sched-preview-hint")).toBe(t("schedules.preview.hint"));
    expect(view().querySelector(".tws-sched-preview .schedules-built-in")).toBeTruthy();
    expect(document.querySelector<HTMLButtonElement>("#tws-sched-preview-create")?.disabled).toBe(
      false,
    );
    expect(
      document.querySelector<HTMLButtonElement>("#tws-sched-preview-create-place")?.disabled,
    ).toBe(false);
    const hint = view().querySelector<HTMLElement>("#tws-schedules-empty-hint")!;
    expect(hint.id).toBe("tws-schedules-empty-hint");
    for (const id of ["tws-sched-edit", "tws-sched-place"]) {
      expectDisabled(header(id), t("schedules.action.noSchedule"), hint.id);
    }
    expect([header("tws-sched-new").disabled, header("tws-sched-wizard").disabled]).toEqual([
      false,
      false,
    ]);
    header("tws-sched-more").click();
    for (const name of [
      "tws-sched-action-export",
      "tws-sched-action-import",
      "tws-sched-action-duplicate",
      "tws-sched-action-delete",
    ]) {
      expectDisabled(popItem(name), t("schedules.action.noSchedule"));
    }
    expect(popItem("tws-sched-action-save-template").disabled).toBe(false);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true }));
    const next = makeWorkspaceProject("project_next");
    addSchedule(next, { id: "sched_next", name: "Next", source: "measurements" });
    store.setProject(next, null);
    expect([mounted.controller.session.selectedScheduleId, rail().length, heading()]).toEqual([
      "sched_hub",
      2,
      "Wall table",
    ]);
    const third = makeWorkspaceProject("project_third");
    addSchedule(third, { id: "sched_third", name: "Third", source: "spaces" });
    store.setProject(third, null);
    expect(mounted.controller.session.selectedScheduleId).toBe("sched_hub");
    expect(rail()[0].dataset.scheduleId).toBe("sched_hub");
  });
});
