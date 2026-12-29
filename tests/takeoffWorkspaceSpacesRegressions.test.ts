// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import {
  createSpacesSession,
  finishSavedSpace,
} from "../src/features/takeoffWorkspace/controllerSpacesSession";
import { t } from "../src/i18n";
import { layersForKind } from "../src/model/layers";
import { store } from "../src/state/store";
import { tws } from "./helpers/takeoffWorkspace";
import {
  addArea,
  addSpace,
  baseProject,
  cleanupSpacesWorkspace,
  createSpacesHarness,
  expectUnchanged,
  expectViewOnlyDisabled,
  snapshot,
  standardProject,
} from "./helpers/takeoffWorkspaceSpaces";

const h = createSpacesHarness();
const view = () => h.view();

afterEach(() => {
  takeoffWorkspaceWiring.dispose();
  cleanupSpacesWorkspace(h);
});

function key(target: Element, name: string): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
}

describe("takeoff workspace Utrymmen review regressions", () => {
  it("moves tree focus with ArrowUp/ArrowDown/Home/End and selects with Enter/Space", () => {
    const { project } = standardProject();
    store.setProject(project, null);
    h.open();
    const selectedRow = () => view().querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]');
    expect(selectedRow()).toBe(h.rowFor("Kitchen"));
    h.rowFor("Kitchen")!.focus();
    key(h.rowFor("Kitchen")!, "ArrowDown");
    expect(document.activeElement).toBe(h.rowFor("Hall"));
    expect(selectedRow()).toBe(h.rowFor("Hall"));
    expect(h.rowFor("Hall")!.tabIndex).toBe(0);
    expect(h.rowFor("Kitchen")!.tabIndex).toBe(-1);
    key(h.rowFor("Hall")!, "Enter");
    expect(h.rowFor("Hall")!.getAttribute("aria-selected")).toBe("true");
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");

    h.rowFor("Hall")!.focus();
    key(h.rowFor("Hall")!, "ArrowUp");
    expect(document.activeElement).toBe(h.rowFor("Kitchen"));
    key(h.rowFor("Kitchen")!, " ");
    expect(h.rowFor("Kitchen")!.getAttribute("aria-selected")).toBe("true");
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Kitchen");

    h.rowFor("Kitchen")!.focus();
    key(h.rowFor("Kitchen")!, "Home");
    expect(document.activeElement).toBe(h.rowFor("House"));
    key(h.rowFor("House")!, "End");
    expect(document.activeElement).toBe(h.rowFor("Hall"));
  });

  it("clears search, expands ancestors and focuses a renamed/reparented saved row", () => {
    const { project, house } = standardProject();
    store.setProject(project, null);
    h.open();
    h.rowFor("Hall")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    view().querySelector<HTMLButtonElement>(`[data-tree-toggle="${house.id}"]`)!.click();
    h.typeSearch("zzz");
    expect(view().querySelectorAll(".space-row")).toHaveLength(0);
    h.setField("Name", "Hall 2");
    h.setField("Parent", house.id);
    const revision = store.revision;
    h.buttonIn("Save space")!.click();
    expect(store.revision).toBe(revision + 1);
    expect(h.searchInput().value).toBe("");
    expect(h.rowFor("House")!.getAttribute("aria-expanded")).toBe("true");
    const saved = h.rowFor("Hall 2")!;
    expect(saved.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(saved.querySelector(".space-edit-btn"));
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall 2");
    expect(h.labelled<HTMLSelectElement>("Parent")!.value).toBe(house.id);
  });

  it("falls back to the heading when the saved row cannot be looked up", () => {
    const { project, house, ground, kitchen } = standardProject();
    const session = createSpacesSession(project);
    session.search = "zzz";
    session.expanded = new Set();
    const calls: string[] = [];
    const ui = {
      renderRail: () => calls.push("rail"),
      renderAll: () => calls.push("all"),
      renderForm: () => calls.push("form"),
      renderConfirm: () => calls.push("confirm"),
      focusRow: () => {
        calls.push("row");
        return false;
      },
      scrollRow: () => calls.push("scroll"),
      focusHeading: () => calls.push("heading"),
      focusName: () => calls.push("name"),
      announceSelected: () => calls.push("announce"),
    };
    finishSavedSpace(session, project, kitchen, false, ui);
    expect(calls).toContain("heading");
    expect(calls).not.toContain("name");
    expect(session.search).toBe("");
    expect(session.selectedId).toBe(kitchen.id);
    expect(session.expanded.has(house.id)).toBe(true);
    expect(session.expanded.has(ground.id)).toBe(true);
  });

  it("keeps a focused delete confirmation across transient emits and updates on real changes", () => {
    const { project, kitchen } = standardProject();
    store.setProject(project, null);
    h.open();
    view().querySelector<HTMLButtonElement>(".tws-space-delete")!.click();
    const confirm = view().querySelector<HTMLElement>(".inline-confirm")!;
    const danger = confirm.querySelector<HTMLButtonElement>(".is-danger")!;
    expect(document.activeElement).toBe(danger);
    const before = snapshot();
    for (const reason of ["save", "cursor", "tool", "view"] as const) {
      store.emit(reason);
      expect(view().querySelector(".inline-confirm")).toBe(confirm);
      expect(document.activeElement).toBe(danger);
    }
    expect(snapshot()).toEqual(before);
    store.mutate((current) => {
      current.spaces.find((space) => space.id === kitchen.id)!.name = "Kitchen renamed";
    }, "change");
    const updated = view().querySelector<HTMLElement>(".inline-confirm")!;
    expect(updated).not.toBe(confirm);
    expect(updated.textContent).toContain("Kitchen renamed");
  });

  it("clears a stale delete confirmation when a deep link keeps the dirty draft", () => {
    const { project, kitchen } = standardProject();
    store.setProject(project, null);
    h.open();
    const name = h.labelled<HTMLInputElement>("Name")!;
    h.setField("Name", "Draft Kitchen");
    view().querySelector<HTMLButtonElement>(".tws-space-delete")!.click();
    expect(view().querySelector(".inline-confirm")).toBeTruthy();
    const before = snapshot();
    expect(openTakeoffWorkspace({ view: "spaces", focusId: kitchen.id })).toBe(true);
    expect(view().querySelector<HTMLElement>(".tws-space-confirm-slot")!.hidden).toBe(true);
    expect(view().querySelector(".inline-confirm")).toBeNull();
    expect(h.labelled<HTMLInputElement>("Name")).toBe(name);
    expect(name.value).toBe("Draft Kitchen");
    expect(document.activeElement).toBe(h.rowFor("Kitchen")!.querySelector(".space-edit-btn"));
    expectUnchanged(before);
  });

  it("keeps read-only search, selection and keyboard navigation active with disabled edits", () => {
    const { project, kitchen } = standardProject();
    store.setProject(project, null);
    store.setReadOnly(true);
    const before = snapshot();
    h.open();
    const note = tws(h.mounted.host).querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(h.searchInput().disabled).toBe(false);
    expect(h.rowFor("Kitchen")!.getAttribute("aria-selected")).toBe("true");
    h.rowFor("Kitchen")!.focus();
    key(h.rowFor("Kitchen")!, "ArrowDown");
    expect(document.activeElement).toBe(h.rowFor("Hall"));
    key(h.rowFor("Hall")!, "Enter");
    expect(h.rowFor("Hall")!.getAttribute("aria-selected")).toBe("true");
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");
    expectViewOnlyDisabled(h.labelled<HTMLInputElement>("Name")!, note.id);
    expectViewOnlyDisabled(view().querySelector<HTMLButtonElement>(".spaces-add")!, note.id);
    expectViewOnlyDisabled(view().querySelector<HTMLButtonElement>(".tws-space-delete")!, note.id);
    expectViewOnlyDisabled(h.buttonIn("Save space")!, note.id);
    expect(h.buttonIn("Cancel")!.disabled).toBe(false);
    const link = view().querySelector<HTMLButtonElement>(".space-link-action")!;
    expectViewOnlyDisabled(link, note.id);
    h.typeSearch("hall");
    expect(h.rowFor("Hall")).toBeDefined();
    expect(h.rowFor("Kitchen")).toBeUndefined();
    expect(store.project!.spaces.some((space) => space.id === kitchen.id)).toBe(true);
    expectUnchanged(before);
  });

  it("keeps an open delete confirmation on cancel and clears stale confirmation on flow confirm", () => {
    const { project, kitchen } = standardProject();
    const area = addArea(project);
    const layer = layersForKind(project, "measure")[0];
    store.setProject(project, null);
    h.open();
    store.setSelection({ layerId: layer.id, itemId: area.id });
    view().querySelector<HTMLButtonElement>(".tws-space-delete")!.click();
    const confirmSlot = view().querySelector<HTMLElement>(".tws-space-confirm-slot")!;
    expect(confirmSlot.querySelector(".inline-confirm-text")?.textContent).toBe(
      t("spaces.deleteConfirm", { name: "Kitchen", count: 0 }),
    );
    const link = view().querySelector<HTMLButtonElement>(
      `[aria-label="${t("spaces.linkAria", { name: "Kitchen" })}"]`,
    )!;
    link.focus();
    link.click();
    expect(h.mounted.host.hidden).toBe(true);
    document.querySelector<HTMLButtonElement>(".space-link-flow-cancel")!.click();
    expect(h.mounted.host.hidden).toBe(false);
    expect(document.activeElement).toBe(link);
    expect(confirmSlot.querySelector(".inline-confirm-text")?.textContent).toBe(
      t("spaces.deleteConfirm", { name: "Kitchen", count: 0 }),
    );
    expect(confirmSlot.contains(document.activeElement)).toBe(false);

    link.click();
    const panel = document.querySelector<HTMLElement>(".space-link-flow-panel")!;
    panel.querySelector<HTMLButtonElement>(`[data-space-link-candidate="${area.id}"]`)!.click();
    panel.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
    expect(h.mounted.host.hidden).toBe(false);
    expect(
      view().querySelector(`[data-space-id="${kitchen.id}"]`)?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(view().querySelector(".inline-confirm")).toBeNull();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Kitchen");
    expect(document.activeElement).toBe(
      view().querySelector<HTMLButtonElement>(`[data-space-id="${kitchen.id}"] .space-edit-btn`),
    );
    view().querySelector<HTMLButtonElement>(".tws-space-delete")!.click();
    expect(
      view().querySelector<HTMLElement>(".tws-space-confirm-slot .inline-confirm-text")
        ?.textContent,
    ).toBe(t("spaces.deleteConfirm", { name: "Kitchen", count: 1 }));
  });

  it("preserves room-text focus across undo rerenders and falls back when zero pending", () => {
    const project = baseProject("project_room_focus");
    addArea(project, { room: "Kitchen" });
    addArea(project, { room: "Hall" });
    store.setProject(project, null);
    h.open();
    store.mutate((current) => {
      addSpace(current, "Attic", "building");
    }, "change");
    const button = h.roomTextButton()!;
    expect(button.textContent).toBe(`${t("spaces.roomTextAction")} (2)…`);
    button.focus();
    expect(document.activeElement).toBe(button);
    store.undo();
    const afterUndo = h.roomTextButton()!;
    expect(afterUndo.textContent).toBe(`${t("spaces.roomTextAction")} (2)…`);
    expect(afterUndo).toBe(button);
    expect(document.activeElement).toBe(afterUndo);
    store.mutate((current) => {
      addSpace(current, "Kitchen", "room");
      addSpace(current, "Hall", "room");
    }, "change");
    expect(h.roomTextButton()).toBeUndefined();
    expect(document.activeElement).toBe(view().querySelector(".spaces-add"));
  });
});
