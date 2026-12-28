// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { formatNumber } from "../src/i18n/format";
import { store } from "../src/state/store";
import { toasts, tws } from "./helpers/takeoffWorkspace";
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

describe("takeoff workspace Utrymmen tree rail and form", () => {
  it("exposes an accessible tree with expand/collapse, click/Enter/Space select and focus restore", () => {
    const { project } = standardProject();
    store.setProject(project, null);
    h.open();
    const rows = () => [...view().querySelectorAll<HTMLElement>('[role="treeitem"]')];
    expect(rows().map((row) => row.querySelector(".space-name")?.textContent)).toEqual([
      "House",
      "Ground",
      "Kitchen",
      "Hall",
    ]);
    expect(rows().map((row) => row.getAttribute("aria-level"))).toEqual(["1", "2", "3", "3"]);
    expect(h.rowFor("House")!.getAttribute("aria-expanded")).toBe("true");
    expect(h.rowFor("Ground")!.getAttribute("aria-expanded")).toBe("true");
    expect(h.rowFor("Kitchen")!.hasAttribute("aria-expanded")).toBe(false);
    expect(h.rowFor("Kitchen")!.getAttribute("aria-selected")).toBe("true");
    expect(h.rowFor("Kitchen")!.tabIndex).toBe(0);
    expect(h.rowFor("Hall")!.getAttribute("aria-selected")).toBe("false");
    expect(h.rowFor("Hall")!.tabIndex).toBe(-1);

    const toggle = h.rowFor("Ground")!.querySelector<HTMLButtonElement>("[data-tree-toggle]")!;
    toggle.focus();
    toggle.click();
    expect(h.rowFor("Ground")!.getAttribute("aria-expanded")).toBe("false");
    expect(h.rowFor("Kitchen")).toBeUndefined();
    expect(h.rowFor("Hall")).toBeUndefined();
    expect(document.activeElement).toBe(h.rowFor("Ground")!.querySelector("[data-tree-toggle]"));
    h.rowFor("Ground")!.querySelector<HTMLButtonElement>("[data-tree-toggle]")!.click();
    expect(h.rowFor("Kitchen")).toBeDefined();

    h.rowFor("Hall")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    expect(h.rowFor("Hall")!.getAttribute("aria-selected")).toBe("true");
    expect(h.rowFor("Kitchen")!.getAttribute("aria-selected")).toBe("false");
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");
    expect(document.activeElement).toBe(h.rowFor("Hall")!.querySelector(".space-edit-btn"));

    const kitchenRow = h.rowFor("Kitchen")!;
    kitchenRow.focus();
    key(kitchenRow, "Enter");
    expect(h.rowFor("Kitchen")!.getAttribute("aria-selected")).toBe("true");
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Kitchen");
    expect(document.activeElement).toBe(h.rowFor("Kitchen")!.querySelector(".space-edit-btn"));

    const hallRow = h.rowFor("Hall")!;
    hallRow.focus();
    key(hallRow, " ");
    expect(h.rowFor("Hall")!.getAttribute("aria-selected")).toBe("true");
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");
  });

  it("renders live tree numbers, meta and kind labels in the rail and inspector", () => {
    const { project, house, kitchen } = standardProject();
    addSpace(project, "Roof", "zone", house.id);
    addArea(project, { spaceId: kitchen.id });
    store.setProject(project, null);
    h.open();
    const before = snapshot();
    expect(h.rowFor("Kitchen")!.querySelector(".tws-space-kind-icon svg")).not.toBeNull();
    expect(h.rowFor("Kitchen")!.querySelector(".tws-space-number")?.textContent).toBe("101");
    const measured = h.rowFor("Kitchen")!.querySelector<HTMLElement>(".tws-space-meta")!;
    expect(measured.textContent).toBe(t("spaces.areaValue", { area: formatNumber(1, 2) }));
    expect(measured.classList.contains("is-warn")).toBe(false);
    expect(h.rowFor("Hall")!.querySelector(".tws-space-meta.is-warn")?.textContent).toBe(
      t("spaces.area.missing"),
    );
    expect(h.rowFor("House")!.querySelector(".tws-space-meta")).toBeNull();
    expect(h.rowFor("Ground")!.querySelector(".tws-space-meta")).toBeNull();

    for (const [name, kind] of [
      ["House", "building"],
      ["Ground", "floor"],
      ["Kitchen", "room"],
      ["Roof", "zone"],
    ] as const) {
      h.rowFor(name)!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
      expect(view().querySelector(".tws-spaces-insp-kind")?.textContent).toBe(
        t(`fields.spaceKind.${kind}`),
      );
    }
    h.typeSearch("room");
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(h.rowFor("Hall")).toBeDefined();
    expect(h.rowFor("House")).toBeDefined();
    expect(h.rowFor("Roof")).toBeUndefined();
    h.typeSearch("101");
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(h.rowFor("Hall")).toBeUndefined();
    expectUnchanged(before);
  });

  it("discards dirty drafts deterministically and keeps same-row edits", () => {
    const { project } = standardProject();
    store.setProject(project, null);
    h.open();
    const before = snapshot();
    const original = h.labelled<HTMLInputElement>("Name")!;
    h.setField("Name", "Dirty Kitchen");
    h.rowFor("Kitchen")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    expect(h.labelled<HTMLInputElement>("Name")).toBe(original);
    expect(original.value).toBe("Dirty Kitchen");

    view().querySelector<HTMLButtonElement>(".spaces-add")!.click();
    expect(view().querySelector(".tws-space-draft-note")).toBeTruthy();
    expect(h.labelled<HTMLSelectElement>("Type")!.value).toBe("room");
    expect(h.labelled<HTMLSelectElement>("Parent")!.value).toBe(
      project.spaces.find((space) => space.name === "Ground")!.id,
    );
    expect(view().querySelector(".space-row.is-draft")?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(h.labelled<HTMLInputElement>("Name"));
    h.setField("Name", "Draft A");
    h.rowFor("Kitchen")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    expect(view().querySelector(".tws-space-draft-note")).toBeNull();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Kitchen");
    expect(store.project!.spaces.find((space) => space.name === "Kitchen")).toBeTruthy();

    h.setField("Name", "Changed");
    h.rowFor("Hall")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");
    expect(store.project!.spaces.find((space) => space.name === "Kitchen")).toBeTruthy();
    h.setField("Name", "Hall dirty");
    view().querySelector<HTMLButtonElement>(".spaces-add")!.click();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("");
    h.buttonIn("Cancel")!.click();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");
    expect(store.project!.spaces.find((space) => space.name === "Hall")).toBeTruthy();
    expect(document.activeElement).toBe(h.rowFor("Hall")!.querySelector(".space-edit-btn"));
    expectUnchanged(before);
  });

  it("saves one update in one mutation, refreshes clean drafts on undo and refuses stale saves", () => {
    const { project, hall } = standardProject();
    store.setProject(project, null);
    h.open();
    h.rowFor("Hall")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    const revision = store.revision;
    h.setField("Name", "Hall 2");
    h.buttonIn("Save space")!.click();
    expect(store.revision).toBe(revision + 1);
    expect(store.project!.spaces.find((space) => space.id === hall.id)?.name).toBe("Hall 2");
    expect(h.rowFor("Hall 2")).toBeDefined();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall 2");
    expect(toasts().map((node) => node.textContent)).toContain(
      t("spaces.updated", { name: "Hall 2" }),
    );
    store.undo();
    expect(store.project!.spaces.find((space) => space.id === hall.id)?.name).toBe("Hall");
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");

    h.setField("Name", "Hall stale");
    store.project!.spaces = store.project!.spaces.filter((space) => space.id !== hall.id);
    const staleRevision = store.revision;
    h.buttonIn("Save space")!.click();
    expect(store.revision).toBe(staleRevision);
    expect(view().querySelector(".form-problems .d-error")?.textContent).toBe(
      t("spaces.problem.spaceNotFound"),
    );
  });

  it("reveals deep links, clears blocking search, expands ancestors and ignores stale focus ids", () => {
    const { project, hall } = standardProject();
    store.setProject(project, null);
    h.open();
    h.rowFor("Ground")!.querySelector<HTMLButtonElement>("[data-tree-toggle]")!.click();
    h.typeSearch("zzz");
    expect(h.rowFor("Hall")).toBeUndefined();
    const before = snapshot();
    expect(openTakeoffWorkspace({ view: "spaces", focusId: hall.id, pulse: true })).toBe(true);
    expect(h.searchInput().value).toBe("");
    expect(h.rowFor("Ground")!.getAttribute("aria-expanded")).toBe("true");
    expect(view().querySelectorAll(".space-row")).toHaveLength(4);
    expect(h.rowFor("Hall")!.getAttribute("aria-selected")).toBe("true");
    const edit = h.rowFor("Hall")!.querySelector<HTMLButtonElement>(".space-edit-btn")!;
    expect(document.activeElement).toBe(edit);
    expect(edit.classList.contains("defs-attention")).toBe(true);
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");
    expect(view().querySelector(".tws-space-live")?.textContent).toBe(
      t("takeoffWorkspace.spaces.selectedAnnounce", { name: "Hall" }),
    );
    expectUnchanged(before);

    expect(openTakeoffWorkspace({ view: "spaces", focusId: "missing" })).toBe(true);
    expect(h.rowFor("Hall")!.getAttribute("aria-selected")).toBe("true");
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");
    expect(openTakeoffWorkspace({ view: "spaces", focusId: "   " })).toBe(true);
    expectUnchanged(before);
  });

  it("keeps search, expand/collapse and selection active in view-only while edits stay disabled", () => {
    const { project } = standardProject();
    store.setProject(project, null);
    store.setReadOnly(true);
    const before = snapshot();
    h.open();
    const note = tws(h.mounted.host).querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(h.searchInput().disabled).toBe(false);
    h.rowFor("Ground")!.querySelector<HTMLButtonElement>("[data-tree-toggle]")!.click();
    expect(h.rowFor("Hall")).toBeUndefined();
    h.rowFor("Ground")!.querySelector<HTMLButtonElement>("[data-tree-toggle]")!.click();
    expect(h.rowFor("Hall")).toBeDefined();
    h.typeSearch("hall");
    expect(h.rowFor("Hall")).toBeDefined();
    expect(h.rowFor("Kitchen")).toBeUndefined();
    h.rowFor("Hall")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Hall");
    expectViewOnlyDisabled(h.labelled<HTMLInputElement>("Name")!, note.id);
    expectViewOnlyDisabled(view().querySelector<HTMLButtonElement>(".tws-space-delete")!, note.id);
    expectViewOnlyDisabled(view().querySelector<HTMLButtonElement>(".spaces-add")!, note.id);
    expectViewOnlyDisabled(h.buttonIn("Save space")!, note.id);
    expect(h.buttonIn("Cancel")!.disabled).toBe(false);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expectUnchanged(before);
  });

  it("shows zero and deleted-last-space empty states and resets session state per project", () => {
    store.setProject(baseProject("project_empty"), null);
    h.open();
    expect(view().querySelector(".tws-spaces-rail-empty")?.textContent).toBe(
      t("takeoffWorkspace.spaces.railEmpty"),
    );
    const empty = view().querySelector(".tws-space-empty")!;
    expect(empty.textContent).toContain(t("takeoffWorkspace.spaces.emptyZeroTitle"));
    expect(empty.textContent).toContain(t("takeoffWorkspace.spaces.emptyZeroHint"));
    const before = snapshot();
    view().querySelector<HTMLButtonElement>(".tws-space-empty-new")!.click();
    expect(view().querySelector(".tws-space-draft-note")).toBeTruthy();
    expect(h.labelled<HTMLSelectElement>("Type")!.value).toBe("building");
    expect(document.activeElement).toBe(h.labelled<HTMLInputElement>("Name"));
    expectUnchanged(before);

    const first = standardProject("project_reset_a");
    store.setProject(first.project, null);
    expect(view().querySelectorAll(".space-row")).toHaveLength(4);
    view().querySelector<HTMLButtonElement>(`[data-tree-toggle="${first.ground.id}"]`)!.click();
    h.typeSearch("hall");
    const second = standardProject("project_reset_b");
    store.setProject(second.project, null);
    expect(h.searchInput().value).toBe("");
    expect(view().querySelectorAll(".space-row")).toHaveLength(4);
    expect(h.rowFor("Ground")!.getAttribute("aria-expanded")).toBe("true");

    const single = baseProject("project_last");
    const only = addSpace(single, "Only room", "room");
    store.setProject(single, null);
    expect(view().querySelectorAll(".space-row")).toHaveLength(1);
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Only room");
    view().querySelector<HTMLButtonElement>(".tws-space-delete")!.click();
    expect(view().querySelector(".inline-confirm-text")?.textContent).toContain(
      t("spaces.deleteConfirm", { name: "Only room", count: 0 }),
    );
    view().querySelector<HTMLButtonElement>(".inline-confirm .is-danger")!.click();
    expect(store.project!.spaces).toHaveLength(0);
    expect(view().querySelector(".tws-space-empty")?.textContent).toContain(
      t("takeoffWorkspace.spaces.emptyZeroTitle"),
    );
    expect(view().querySelector(".tws-spaces-rail-empty")?.textContent).toBe(
      t("takeoffWorkspace.spaces.railEmpty"),
    );
    store.undo();
    expect(store.project!.spaces.some((space) => space.id === only.id)).toBe(true);
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Only room");
  });
});
