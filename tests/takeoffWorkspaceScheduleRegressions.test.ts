// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache } from "../src/features/schedules";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

let mounted: MountedWorkspace | null = null;

function view(): HTMLElement {
  return panel(mounted!.host, "schedules");
}

function headers(): HTMLElement[] {
  return [
    ...view().querySelectorAll<HTMLElement>(".schedules-table:not(.schedules-built-in) thead th"),
  ];
}

function rows(): HTMLElement[] {
  return [
    ...view().querySelectorAll<HTMLElement>(
      ".schedules-table:not(.schedules-built-in) tbody .schedules-row",
    ),
  ];
}

function openColumns(): HTMLInputElement[] {
  view().querySelector<HTMLButtonElement>(".tws-sched-columns")!.click();
  return [...view().querySelectorAll<HTMLInputElement>(".tws-sched-cols-pop input[type=checkbox]")];
}

function setSelect(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function setInput(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function categoryColumnsProject(id: string) {
  const project = makeWorkspaceProject(id);
  project.schedules[0].columns = [
    { id: "c1", field: "label", visible: true },
    { id: "c2", field: "category", visible: true },
    { id: "c3", field: "value", visible: true },
  ];
  return project;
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
  clearScheduleCache();
});

describe("Mängdscheman view regression guards", () => {
  it("keeps one rendered column when hiding columns under category grouping", () => {
    const project = categoryColumnsProject("project_grouped_columns");
    project.schedules[0].groupBy = "category";
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();

    const boxes = openColumns();
    boxes[0].click();
    boxes[2].click();
    expect(headers().map((cell) => cell.textContent)).toEqual([t("schedules.field.category")]);
    expect(rows()).toHaveLength(1);
    expect(view().querySelector(".schedules-row[data-row-id]")).toBeTruthy();

    boxes[1].click();
    expect(boxes[1].checked).toBe(true);
    expect(view().querySelector<HTMLElement>(".tws-sched-cols-note")?.hidden).toBe(false);
    expect(view().querySelector<HTMLElement>(".tws-sched-cols-note")?.textContent).toBe(
      t("takeoffWorkspace.schedules.columnsKeepOne"),
    );
    expect(headers()).toHaveLength(1);
  });

  it("renders Category when grouping switches with only Category visible", () => {
    const project = categoryColumnsProject("project_grouped_switch");
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();

    const boxes = openColumns();
    boxes[0].click();
    boxes[2].click();
    expect(headers().map((cell) => cell.textContent)).toEqual([t("schedules.field.category")]);
    const group = view().querySelector<HTMLSelectElement>(".tws-sched-group")!;
    setSelect(group, "category");
    expect(group.value).toBe("category");
    expect(headers().map((cell) => cell.textContent)).toEqual([t("schedules.field.category")]);
    expect(rows()).toHaveLength(1);
  });

  it("omits collapse toggles for grouped-row schedules", () => {
    const project = makeWorkspaceProject("project_grouped_rows");
    const schedule = project.schedules[0];
    schedule.rowMode = "grouped";
    schedule.groupBy = "category";
    schedule.columns = [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "category", visible: true },
    ];
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();

    expect(view().querySelectorAll(".schedules-group-row").length).toBeGreaterThan(0);
    expect(view().querySelector(".schedules-group-toggle")).toBeNull();
  });

  it("shows the shared empty state when overlays removed no rows", () => {
    const project = makeWorkspaceProject("project_no_rows_overlay");
    project.schedules[0].filters = { itemKinds: ["count"] };
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();

    expect(view().querySelector(".schedules-empty")).toBeTruthy();
    setSelect(view().querySelector<HTMLSelectElement>(".tws-sched-group")!, "category");
    expect(view().querySelector(".schedules-empty")).toBeTruthy();
    expect(view().querySelector(".tws-sched-filtered-empty")).toBeNull();
    expect(view().querySelector(".tws-sched-empty-reset")).toBeNull();

    const boxes = openColumns();
    boxes[0].click();
    expect(view().querySelector(".schedules-empty")).toBeTruthy();
    expect(view().querySelector(".tws-sched-filtered-empty")).toBeNull();
    setInput(view().querySelector<HTMLInputElement>("#tws-sched-row-search")!, "zzz");
    expect(view().querySelector(".schedules-empty")).toBeTruthy();
    expect(view().querySelector(".tws-sched-filtered-empty")).toBeNull();
  });
});
