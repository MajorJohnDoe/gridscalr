// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache, placementCount } from "../src/features/schedules";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  makeWorkspaceProject,
  mountWorkspace,
  nextFrame,
  panel,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

let mounted: MountedWorkspace | null = null;

function view(): HTMLElement {
  return panel(mounted!.host, "schedules");
}

function header(id: string): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>(`#${id}`)!;
}

function button(root: ParentNode, label: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (node) => node.textContent?.trim() === label || node.getAttribute("aria-label") === label,
  );
}

function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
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

describe("Mängdscheman built-in preview", () => {
  it("creates the standard table in one undo step and selects it", () => {
    const project = makeWorkspaceProject("project_preview");
    project.schedules = [];
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    expect(view().querySelector(".tws-sched-preview .schedules-built-in")).toBeTruthy();
    expect(view().querySelector(".tws-sched-preview-title")?.textContent).toBe(
      t("schedules.preview.title"),
    );
    expect(button(view(), t("schedules.preview.create"))?.disabled).toBe(false);
    const create = view().querySelector<HTMLButtonElement>("#tws-sched-preview-create")!;
    create.click();
    expect(store.project!.schedules).toHaveLength(1);
    const created = store.project!.schedules[0];
    expect(mounted.controller.session.selectedScheduleId).toBe(created.id);
    expect(view().querySelector(".schedules-table")).toBeTruthy();
    expect(view().querySelector(".tws-sched-preview")).toBeNull();
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.project!.schedules).toHaveLength(0);
    expect(view().querySelector(".tws-sched-preview")).toBeTruthy();
  });

  it("creates and places in one undo step and keeps the workspace on the new schedule", async () => {
    const project = makeWorkspaceProject("project_preview_place");
    project.schedules = [];
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    view().querySelector<HTMLButtonElement>("#tws-sched-preview-create-place")!.click();
    await nextFrame();
    const dialog = document.querySelector<HTMLElement>(".schedules-placement-window")!;
    expect(dialog).toBeTruthy();
    button(dialog, t("schedules.placement.place"))!.click();
    await tick();
    await nextFrame();
    expect(store.project!.schedules).toHaveLength(1);
    const created = store.project!.schedules[0];
    expect(placementCount(store.project!, created.id)).toBe(1);
    expect(mounted.controller.session.selectedScheduleId).toBe(created.id);
    expect(mounted.host.hidden).toBe(false);
    expect(view().querySelector(".tws-sched-preview")).toBeNull();
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.project!.schedules).toHaveLength(0);
    expect(placementCount(store.project!, created.id)).toBe(0);
    await nextFrame();
    expect(view().querySelector(".tws-sched-preview")).toBeTruthy();
  });

  it("disables preview create actions in view-only with the reason and keeps reading usable", () => {
    const project = makeWorkspaceProject("project_preview_readonly");
    project.schedules = [];
    store.setProject(project, null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    const noteId = document.querySelector<HTMLElement>(".tws-viewonly .view-only-note")?.id;
    for (const id of ["tws-sched-preview-create", "tws-sched-preview-create-place"]) {
      const control = document.querySelector<HTMLButtonElement>(`#${id}`)!;
      expect(control.disabled).toBe(true);
      expect(control.title).toBe(t("viewOnly.disabled"));
      expect(control.getAttribute("aria-describedby")).toBe(noteId);
      expect(noteId).toBe("tws-view-only-reason");
    }
    expect(view().querySelector(".tws-sched-preview .schedules-built-in")).toBeTruthy();
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expect(store.project!.schedules).toHaveLength(0);
  });

  it("shows the shared empty state with no create actions when no visible rows exist", () => {
    const project = makeWorkspaceProject("project_preview_empty");
    project.schedules = [];
    project.spaces = [];
    for (const layer of project.layers) layer.items = [];
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    expect(view().querySelector(".schedules-empty")).toBeTruthy();
    expect(view().querySelector(".tws-sched-preview")).toBeNull();
    expect(view().querySelector("#tws-sched-preview-create")).toBeNull();
    expect(view().querySelector("#tws-sched-preview-create-place")).toBeNull();
    const hint = view().querySelector<HTMLElement>("#tws-schedules-empty-hint");
    expect(hint?.classList.contains("schedules-empty-hint")).toBe(true);
    expect(header("tws-sched-edit").getAttribute("aria-describedby")).toBe(hint?.id);
  });

  it("does not offer the preview once saved schedules exist and preserves the saved table", () => {
    const project = makeWorkspaceProject("project_has_schedule");
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    expect(view().querySelector(".tws-sched-preview")).toBeNull();
    expect(view().querySelector(".schedules-built-in")).toBeNull();
    expect(view().querySelector("#tws-sched-preview-create")).toBeNull();
    expect(view().querySelector(".schedules-table")).toBeTruthy();
  });
});
