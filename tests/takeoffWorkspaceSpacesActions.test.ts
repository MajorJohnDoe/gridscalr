// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { isTakeoffWorkspaceOpen, openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { layersForKind } from "../src/model/layers";
import { store } from "../src/state/store";
import { createShell } from "../src/ui/shell";
import { tab, tws } from "./helpers/takeoffWorkspace";
import {
  FORM_LABELS,
  addArea,
  addSpace,
  baseProject,
  cleanupSpacesWorkspace,
  createSpacesHarness,
  expectUnchanged,
  expectViewOnlyDisabled,
  popupItem,
  snapshot,
  standardProject,
} from "./helpers/takeoffWorkspaceSpaces";

const h = createSpacesHarness();
const view = () => h.view();

afterEach(() => {
  takeoffWorkspaceWiring.dispose();
  cleanupSpacesWorkspace(h);
});

describe("takeoff workspace Utrymmen actions and lifecycle", () => {
  it("reveals a linked measurement after closing the workspace before production navigation", () => {
    const { project, kitchen } = standardProject();
    const area = addArea(project, { spaceId: kitchen.id });
    const layer = layersForKind(project, "measure")[0];
    store.setProject(project, null);
    const before = snapshot();
    const root = document.createElement("div");
    document.body.append(root);
    const refs = createShell(root);
    const calls: unknown[][] = [];
    const closed = () => [
      root.classList.contains("is-takeoff-workspace"),
      refs.takeoffWorkspaceHost.hidden,
      isTakeoffWorkspaceOpen(),
    ];
    takeoffWorkspaceWiring.attach(refs, {
      navigateToItem: (pageId, layerId, itemId) => {
        calls.push([pageId, layerId, itemId, ...closed()]);
      },
    });
    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    refs.takeoffWorkspaceHost
      .querySelector<HTMLButtonElement>('[aria-label="More actions for Kitchen"]')!
      .click();
    popupItem("Show on drawing").click();
    expect(calls).toEqual([[area.pageId, layer.id, area.id, false, true, false]]);
    expect(closed()).toEqual([false, true, false]);
    expectUnchanged(before);
  });

  it("clears a hiding search and focuses the edit control for a deep-link focusId", () => {
    const { project, kitchen } = standardProject();
    store.setProject(project, null);
    h.open();
    h.typeSearch("hall");
    expect(h.rowFor("Kitchen")).toBeUndefined();
    const before = snapshot();
    expect(openTakeoffWorkspace({ view: "spaces", focusId: kitchen.id, pulse: true })).toBe(true);
    expect(h.searchInput().value).toBe("");
    const edit = h.rowFor("Kitchen")!.querySelector<HTMLButtonElement>(".space-edit-btn")!;
    expect(document.activeElement).toBe(edit);
    expect(edit.classList.contains("defs-attention")).toBe(true);
    expectUnchanged(before);
  });

  it("opens view-only with gated controls, active search/reveal, live repaint and no refusal toast", () => {
    const { project, kitchen } = standardProject();
    const area = addArea(project, { spaceId: kitchen.id });
    addArea(project, { room: "Attic" });
    const layer = layersForKind(project, "measure")[0];
    store.setProject(project, null);
    store.setReadOnly(true);
    const before = snapshot();
    const navigateToItem = vi.fn();
    h.open({ navigateToItem });
    const root = tws(h.mounted.host);
    const note = root.querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expectViewOnlyDisabled(h.buttonIn("New space")!, note.id);
    expectViewOnlyDisabled(view().querySelector<HTMLButtonElement>(".spaces-room-text")!, note.id);
    expect(h.searchInput().disabled).toBe(false);
    for (const label of [
      t("spaces.linkAria", { name: "Kitchen" }),
      t("spaces.unlinkAria", { name: "Kitchen" }),
    ]) {
      expectViewOnlyDisabled(h.labelled<HTMLButtonElement>(label)!, note.id);
    }
    expect(h.labelled<HTMLButtonElement>("Edit Kitchen")!.disabled).toBe(false);
    h.typeSearch("kitchen");
    expect(h.rowFor("Kitchen")).toBeDefined();
    h.typeSearch("");

    h.labelled<HTMLButtonElement>("Edit Kitchen")!.click();
    for (const label of FORM_LABELS) {
      expectViewOnlyDisabled(h.labelled<HTMLInputElement | HTMLSelectElement>(label)!, note.id);
    }
    expectViewOnlyDisabled(h.buttonIn("Save space")!, note.id);
    expect(h.buttonIn("Cancel")!.disabled).toBe(false);
    h.buttonIn("Cancel")!.click();

    store.setReadOnly(false);
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(true);
    expect(h.buttonIn("New space")!.disabled).toBe(false);
    expect(h.labelled<HTMLButtonElement>(t("spaces.linkAria", { name: "Kitchen" }))!.disabled).toBe(
      false,
    );
    store.setReadOnly(true);
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(h.buttonIn("New space")!.disabled).toBe(true);
    h.openOverflow("Kitchen");
    expect(popupItem("Show on drawing").disabled).toBe(false);
    for (const label of ["Move up", "Move down", "Delete"]) {
      const item = popupItem(label);
      expect(item.disabled).toBe(true);
      expect(item.title).toBe(t("viewOnly.disabled"));
    }
    popupItem("Show on drawing").click();
    expect(navigateToItem).toHaveBeenCalledWith(area.pageId, layer.id, area.id);
    expect(h.mounted.host.hidden).toBe(true);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expectUnchanged(before);
  });

  it("keeps session state across tabs/back, preserves an edit draft on store updates, writes nothing and resets per project", () => {
    const { project, kitchen } = standardProject();
    store.setProject(project, null);
    h.open();
    const before = snapshot();
    h.typeSearch("kitchen");
    expect(h.rowFor("Kitchen")).toBeDefined();
    tab(h.mounted.host, "schedules").click();
    expect(view().hidden).toBe(true);
    tab(h.mounted.host, "spaces").click();
    expect(h.searchInput().value).toBe("kitchen");
    expect(h.rowFor("Kitchen")).toBeDefined();
    h.typeSearch("");

    h.labelled<HTMLButtonElement>("Edit Kitchen")!.click();
    const name = h.labelled<HTMLInputElement>("Name")!;
    h.setField("Name", "Draft Kitchen");
    const layer = layersForKind(project, "measure")[0];
    store.setSelection({ layerId: layer.id, itemId: "item_wall" });
    expect(h.labelled<HTMLInputElement>("Name")).toBe(name);
    expect(name.value).toBe("Draft Kitchen");
    expect(store.project!.spaces.find((space) => space.id === kitchen.id)?.name).toBe("Kitchen");
    h.buttonIn("Cancel")!.click();
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(store.project!.spaces.find((space) => space.id === kitchen.id)?.name).toBe("Kitchen");

    tws(h.mounted.host).querySelector<HTMLButtonElement>(".tws-back")!.click();
    expect(h.mounted.host.hidden).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(openTakeoffWorkspace()).toBe(true);
    expect(tab(h.mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    expectUnchanged(before);

    const next = baseProject("project_two");
    addSpace(next, "Second room", "room");
    store.setProject(next, null);
    expect(h.mounted.controller.session.view).toBe("schedules");
    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    const names = [...view().querySelectorAll(".space-name")].map((node) => node.textContent);
    expect(names).toContain("Second room");
    expect(names).not.toContain("Kitchen");
    expect(h.searchInput().value).toBe("");
    store.closeProject();
    expect(h.mounted.host.hidden).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
  });
});
