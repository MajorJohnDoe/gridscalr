// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { t } from "../src/i18n";
import { addLayer, layersForKind, setLayerVisibleOnPage } from "../src/model/layers";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import { area, toasts, tws } from "./helpers/takeoffWorkspace";
import {
  FORM_LABELS,
  addArea,
  addSpace,
  baseProject,
  cleanupSpacesWorkspace,
  createSpacesHarness,
  expectUnchanged,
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

describe("takeoff workspace Utrymmen", () => {
  it("mounts the tree rail and always-selected form, filters with ancestors, validates and saves full fields, and cancels edits", () => {
    const { project, ground, kitchen } = standardProject();
    const fire = project.fieldDefinitions.find((field) => field.key === "spaceFire")!;
    const sprinkler = project.fieldDefinitions.find((field) => field.key === "spaceSprinkler")!;
    const selectionItem = addArea(project);
    store.setProject(project, null);
    const before = snapshot();
    h.open();
    const rail = view().querySelector<HTMLElement>('[data-tws-mount="spaces-rail"]')!;
    const center = view().querySelector<HTMLElement>('[data-tws-mount="spaces-center"]')!;
    expect(rail.hidden).toBe(false);
    expect(center.hidden).toBe(false);
    const inspector = view().querySelector<HTMLElement>('[data-tws-mount="spaces-inspector"]')!;
    expect(inspector.hidden).toBe(false);
    expect(inspector.querySelector(".tws-spaces-insp-linked-empty")?.textContent).toBe(
      t("takeoffWorkspace.spaces.inspector.linkedEmpty"),
    );
    expect(inspector.querySelector(".tws-spaces-insp-picker-toggle")).toBeTruthy();
    expect(tws(h.mounted.host).querySelector("#tws-heading-spaces")?.textContent).toBe("Spaces");
    expect(tws(h.mounted.host).querySelector<HTMLElement>(".tws-head-actions")?.hidden).toBe(true);
    expect(view().querySelector(".spaces-table")).toBeNull();
    expect(view().querySelectorAll('[role="treeitem"]')).toHaveLength(4);
    expect(view().querySelector('[role="tree"]')?.getAttribute("aria-label")).toBe(
      t("takeoffWorkspace.spaces.treeAria"),
    );
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Kitchen");
    for (const label of FORM_LABELS) expect(h.labelled(label), label).toBeTruthy();
    expectUnchanged(before);

    h.typeSearch("kitchen");
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(h.rowFor("Ground")).toBeDefined();
    expect(h.rowFor("House")).toBeDefined();
    expect(h.rowFor("Hall")).toBeUndefined();
    const search = h.searchInput();
    search.focus();
    store.setSelection({
      layerId: layersForKind(project, "measure")[0].id,
      itemId: selectionItem.id,
    });
    expect(document.activeElement).toBe(search);
    expect(search.value).toBe("kitchen");
    h.typeSearch("zzz");
    expect(view().querySelectorAll(".space-row")).toHaveLength(0);
    expect(view().querySelector(".tws-spaces-empty-search")?.textContent).toContain(
      t("spaces.searchEmpty"),
    );
    view().querySelector<HTMLButtonElement>(".tws-spaces-clear-search")!.click();
    expect(h.searchInput().value).toBe("");
    expect(document.activeElement).toBe(h.searchInput());
    expect(h.rowFor("Hall")).toBeDefined();

    rail.querySelector<HTMLButtonElement>(".spaces-add")!.click();
    const draftNote = view().querySelector<HTMLElement>(".tws-space-draft-note")!;
    expect(draftNote.hidden).toBe(false);
    expect(draftNote.textContent).toBe(t("takeoffWorkspace.spaces.draftNote"));
    expect(view().querySelector(".spaces-form .field-form-title")?.textContent).toBe(
      t("spaces.newSpace"),
    );
    expect(document.activeElement).toBe(h.labelled<HTMLInputElement>("Name"));
    expect(h.labelled<HTMLSelectElement>("Type")!.value).toBe("room");
    expect(h.labelled<HTMLSelectElement>("Parent")!.value).toBe(ground.id);
    const revisionBeforeSave = store.revision;
    h.buttonIn("Save space")!.click();
    expect(store.revision).toBe(revisionBeforeSave);
    expect(store.project!.spaces).toHaveLength(4);
    expect(view().querySelector(".spaces-form .d-error:not([hidden])")?.textContent).toBe(
      t("spaces.problem.missingName"),
    );
    expect(document.activeElement).toBe(h.labelled<HTMLInputElement>("Name"));
    h.setField("Name", "Attic");
    h.setField("Type", "room");
    h.setField("Parent", ground.id);
    h.setField("Room number", "103");
    h.setField("Floor", "2");
    h.setField("Usage", "Storage");
    h.setField("Status", "Planned");
    h.setField("Area source", "manual");
    expect(
      (h.labelled<HTMLInputElement>("Manual area (m²)")!.closest(".d-field") as HTMLElement).hidden,
    ).toBe(false);
    h.setField("Manual area (m²)", "-2");
    h.buttonIn("Save space")!.click();
    expect(store.revision).toBe(revisionBeforeSave);
    expect(view().querySelector(".spaces-form .d-error:not([hidden])")?.textContent).toBe(
      t("spaces.problem.manualArea"),
    );
    h.setField("Manual area (m²)", "25.5");
    h.setField("Page", pageIdFor(1));
    h.setField("Fire class", "EI60");
    h.setField("Sprinkler", "true");
    h.buttonIn("Save space")!.click();
    expect(store.revision).toBe(revisionBeforeSave + 1);
    expect(store.project!.spaces.find((space) => space.name === "Attic")).toMatchObject({
      kind: "room",
      parentId: ground.id,
      number: "103",
      floor: "2",
      usage: "Storage",
      status: "Planned",
      areaMode: "manual",
      areaM2: 25.5,
      pageId: pageIdFor(1),
      custom: { [fire.id]: "EI60", [sprinkler.id]: true },
    });
    expect(h.rowFor("Attic")).toBeDefined();
    expect(view().querySelector(".tws-space-draft-note")).toBeNull();
    expect(view().querySelector(".tws-spaces-count")?.textContent).toBe("5");
    expect(toasts().map((node) => node.textContent)).toContain(
      t("spaces.created", { name: "Attic" }),
    );

    h.rowFor("Attic")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    expect(h.labelled<HTMLInputElement>("Fire class")!.value).toBe("EI60");
    h.buttonIn("Cancel")!.click();

    const revision = store.revision;
    h.rowFor("Kitchen")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Kitchen");
    h.setField("Name", "Changed");
    expect(document.activeElement).toBe(h.rowFor("Kitchen")!.querySelector(".space-edit-btn"));
    h.buttonIn("Cancel")!.click();
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(h.rowFor("Changed")).toBeUndefined();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Kitchen");
    expect(store.project!.spaces.find((space) => space.id === kitchen.id)?.name).toBe("Kitchen");
    expect(store.revision).toBe(revision);
  });

  it("creates pending room names in one mutation, clears hiding search, does not auto-link and hides at zero pending", () => {
    const project = baseProject("project_room_text");
    const kitchenItem = addArea(project, { room: "Kitchen" });
    const hallItem = addArea(project, { room: "Hall" });
    store.setProject(project, null);
    h.open();
    const create = h.roomTextButton()!;
    expect(create.disabled).toBe(false);
    expect(create.textContent).toBe(`${t("spaces.roomTextAction")} (2)…`);
    expect(create.title).toBe(
      t("takeoffWorkspace.spaces.roomTextTitle", { names: "Hall, Kitchen" }),
    );
    expect(view().querySelector(".tws-space-empty")?.textContent).toContain(
      t("takeoffWorkspace.spaces.emptyZeroTitle"),
    );
    h.typeSearch("zzz");
    const revision = store.revision;
    create.click();
    expect(store.project!.spaces.map((space) => space.name).sort()).toEqual(["Hall", "Kitchen"]);
    expect(store.revision).toBe(revision + 1);
    expect([kitchenItem.spaceId, hallItem.spaceId]).toEqual([undefined, undefined]);
    expect(h.searchInput().value).toBe("");
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(h.roomTextButton()).toBeUndefined();
    expect(view().querySelector(".tws-space-draft-note")).toBeNull();
    expect(toasts().map((node) => node.textContent)).toContain(
      t("spaces.roomTextCreated", { count: 2 }),
    );
    store.undo();
    expect(store.project!.spaces).toHaveLength(0);
    expect(h.roomTextButton()!.disabled).toBe(false);
    expect(view().querySelector(".tws-space-empty")?.textContent).toContain(
      t("takeoffWorkspace.spaces.emptyZeroTitle"),
    );
  });

  it("moves, links, unlinks and deletes spaces with inline confirmation, child block, revalidation and one undo step", () => {
    const { project, house, kitchen, hall } = standardProject();
    addSpace(project, "Alpha", "building");
    addSpace(project, "Beta", "building");
    const area = addArea(project);
    const layer = layersForKind(project, "measure")[0];
    store.setProject(project, null);
    h.open();
    const storedArea = () =>
      store.project!.layers.flatMap((entry) => entry.items).find((item) => item.id === area.id)!;
    const inlineConfirm = () => view().querySelector<HTMLElement>(".inline-confirm");
    const confirmSlot = () => view().querySelector<HTMLElement>(".tws-space-confirm-slot")!;
    const linkAction = () =>
      view().querySelector<HTMLButtonElement>(
        `[data-space-id="${kitchen.id}"] .space-link-action`,
      )!;
    const unlinkAction = () =>
      view().querySelector<HTMLButtonElement>(
        `[data-space-id="${kitchen.id}"] .space-unlink-action`,
      );

    expect(linkAction().getAttribute("aria-label")).toBe(t("spaces.linkAria", { name: "Kitchen" }));
    expect(linkAction().classList.contains("is-prominent")).toBe(false);
    expect(unlinkAction()).toBeNull();

    h.openOverflow("Beta");
    popupItem("Move up").click();
    expect(store.project!.spaces.slice(-2).map((space) => space.name)).toEqual(["Beta", "Alpha"]);
    store.undo();
    expect(store.project!.spaces.slice(-2).map((space) => space.name)).toEqual(["Alpha", "Beta"]);

    store.setSelection({ layerId: layer.id, itemId: area.id });
    expect(linkAction().classList.contains("is-prominent")).toBe(false);
    const revisions = store.revision;
    h.labelled<HTMLButtonElement>(t("spaces.linkAria", { name: "Kitchen" }))!.click();
    expect(storedArea().spaceId).toBeUndefined();
    expect(store.revision).toBe(revisions);
    expect(h.mounted.host.hidden).toBe(true);
    const linkPanel = document.querySelector<HTMLElement>(".space-link-flow-panel")!;
    expect(linkPanel.querySelector(".space-link-flow-titles")).toBeNull();
    linkPanel.querySelector<HTMLButtonElement>(`[data-space-link-candidate="${area.id}"]`)!.click();
    linkPanel.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
    expect(storedArea().spaceId).toBe(kitchen.id);
    expect(store.revision).toBe(revisions + 1);
    expect(h.mounted.host.hidden).toBe(false);
    expect(h.rowFor("Kitchen")?.textContent).toContain("1 m²");
    expect(unlinkAction()).not.toBeNull();
    h.labelled<HTMLButtonElement>(t("spaces.unlinkAria", { name: "Kitchen" }))!.click();
    const unlinkPanel = document.querySelector<HTMLElement>(".space-link-flow-panel")!;
    unlinkPanel
      .querySelector<HTMLButtonElement>(`[data-space-link-candidate="${area.id}"]`)!
      .click();
    unlinkPanel.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
    expect(storedArea().spaceId).toBeUndefined();
    expect(store.revision).toBe(revisions + 2);
    expect(unlinkAction()).toBeNull();
    store.undo();
    expect(storedArea().spaceId).toBe(kitchen.id);

    h.openOverflow("House");
    popupItem("Delete").click();
    expect(inlineConfirm()?.textContent).toContain(t("spaces.deleteHasChildren"));
    expect(inlineConfirm()?.textContent).toContain(t("spaces.childCount", { count: 1 }));
    expect(inlineConfirm()?.querySelector(".is-danger")).toBeNull();
    expect(document.activeElement).toBe(inlineConfirm()?.querySelector(".is-ghost"));
    inlineConfirm()!.querySelector<HTMLButtonElement>(".is-ghost")!.click();
    expect(confirmSlot().hidden).toBe(true);
    expect(document.activeElement).toBe(
      view().querySelector(`[data-space-id="${house.id}"] .space-edit-btn`),
    );

    h.rowFor("Kitchen")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    view().querySelector<HTMLButtonElement>(".tws-space-delete")!.click();
    expect(inlineConfirm()?.textContent).toContain(
      t("spaces.deleteConfirm", { name: "Kitchen", count: 1 }),
    );
    inlineConfirm()!.querySelector<HTMLButtonElement>(".is-ghost")!.click();
    expect(confirmSlot().hidden).toBe(true);

    const deleteRevision = store.revision;
    h.openOverflow("Kitchen");
    popupItem("Delete").click();
    inlineConfirm()!.querySelector<HTMLButtonElement>(".is-danger")!.click();
    expect(store.revision).toBe(deleteRevision + 1);
    expect(store.project!.spaces.some((space) => space.id === kitchen.id)).toBe(false);
    expect(storedArea().spaceId).toBeUndefined();
    expect(toasts().map((node) => node.textContent)).toContain(
      t("spaces.deleteDone", { name: "Kitchen", count: 1 }),
    );
    store.undo();
    expect(store.project!.spaces.some((space) => space.id === kitchen.id)).toBe(true);
    expect(storedArea().spaceId).toBe(kitchen.id);

    h.openOverflow("Hall");
    popupItem("Delete").click();
    const staleRevision = store.revision;
    store.project!.spaces = store.project!.spaces.filter((space) => space.id !== hall.id);
    inlineConfirm()!.querySelector<HTMLButtonElement>(".is-danger")!.click();
    expect(store.revision).toBe(staleRevision);
    expect(confirmSlot().hidden).toBe(true);
    expect(toasts().map((node) => node.textContent)).toContain(
      t("dialogs.target.missing", { kind: t("dialogs.targetKind.space"), name: "Hall" }),
    );
  });

  it("keeps existing hidden links counted out and blocks hidden measurements in the flow", () => {
    const { project, kitchen } = standardProject();
    const hidden = addLayer(project, "measure", "Hidden");
    setLayerVisibleOnPage(hidden, pageIdFor(1), false);
    const item = area(project, "item_hidden_space", { spaceId: kitchen.id }, hidden.id);
    const hideSecond = addLayer(project, "measure", "Hidden pick");
    setLayerVisibleOnPage(hideSecond, pageIdFor(1), false);
    const hiddenCandidate = area(project, "item_hidden_pick", {}, hideSecond.id);
    store.setProject(project, null);
    h.open();
    expect(h.rowFor("Kitchen")?.querySelector(".tws-space-meta.is-warn")?.textContent).toBe(
      t("spaces.area.missing"),
    );
    expect(view().querySelector('[data-tws-mount="spaces-inspector"]')?.textContent).toContain(
      t("spaces.warning.hiddenOnly"),
    );
    h.labelled<HTMLButtonElement>(t("spaces.linkAria", { name: "Kitchen" }))!.click();
    const panel = document.querySelector<HTMLElement>(".space-link-flow-panel")!;
    const hiddenRow = panel.querySelector<HTMLButtonElement>(
      `[data-space-link-candidate="${hiddenCandidate.id}"]`,
    )!;
    expect(hiddenRow.disabled).toBe(true);
    expect(hiddenRow.textContent).toContain(t("spaceLinkFlow.reason.hidden"));
    expect(panel.textContent).toContain(t("takeoffWorkspace.spaces.inspector.flagHidden"));
    panel.querySelector<HTMLButtonElement>(".space-link-flow-cancel")!.click();
    expect(
      store.project!.layers.flatMap((l) => l.items).find((i) => i.id === hiddenCandidate.id)
        ?.spaceId,
    ).toBeUndefined();
    expect(item.spaceId).toBe(kitchen.id);
  });
});
