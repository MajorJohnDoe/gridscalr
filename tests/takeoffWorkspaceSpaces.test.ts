// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { t } from "../src/i18n";
import { layersForKind } from "../src/model/layers";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import { tws } from "./helpers/takeoffWorkspace";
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
  it("mounts the shared register, filters with ancestors, validates and saves full fields, and cancels edits", () => {
    const { project, ground, kitchen } = standardProject();
    const fire = project.fieldDefinitions.find((field) => field.key === "spaceFire")!;
    const sprinkler = project.fieldDefinitions.find((field) => field.key === "spaceSprinkler")!;
    store.setProject(project, null);
    const before = snapshot();
    h.open();
    expect(
      view().querySelector(".tws-spaces-host .spaces-register-root .spaces-table"),
    ).toBeTruthy();
    expect(tws(h.mounted.host).querySelector("#tws-heading-spaces")?.textContent).toBe("Spaces");
    expect(tws(h.mounted.host).querySelector<HTMLElement>(".tws-head-actions")?.hidden).toBe(true);
    expect(view().querySelector<HTMLElement>('[data-tws-mount="spaces-rail"]')?.hidden).toBe(true);
    expect(view().querySelector<HTMLElement>('[data-tws-mount="spaces-inspector"]')?.hidden).toBe(
      true,
    );
    expect(tws(h.mounted.host).textContent).not.toContain(t("takeoffWorkspace.view.placeholder"));
    expectUnchanged(before);

    h.typeSearch("kitchen");
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(h.rowFor("Ground")).toBeDefined();
    expect(h.rowFor("House")).toBeDefined();
    expect(h.rowFor("Hall")).toBeUndefined();
    h.typeSearch("zzz");
    expect(view().querySelectorAll(".space-row")).toHaveLength(0);
    expect(view().querySelector(".space-empty-row")?.textContent).toContain(
      t("spaces.searchEmpty"),
    );
    h.typeSearch("");

    h.buttonIn("New space")!.click();
    const form = view().querySelector<HTMLElement>(".spaces-form")!;
    for (const label of FORM_LABELS) expect(h.labelled(label), label).toBeTruthy();
    h.buttonIn("Save space")!.click();
    expect(store.project!.spaces).toHaveLength(4);
    expect(form.querySelector(".d-error:not([hidden])")?.textContent).toBe(
      t("spaces.problem.missingName"),
    );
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
    expect(store.project!.spaces).toHaveLength(4);
    expect(form.querySelector(".d-error:not([hidden])")?.textContent).toBe(
      t("spaces.problem.manualArea"),
    );
    h.setField("Manual area (m²)", "25.5");
    h.setField("Page", pageIdFor(1));
    h.setField("Fire class", "EI60");
    h.setField("Sprinkler", "true");
    h.buttonIn("Save space")!.click();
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

    const revision = store.revision;
    h.labelled<HTMLButtonElement>("Edit Kitchen")!.click();
    expect(h.labelled<HTMLInputElement>("Name")!.value).toBe("Kitchen");
    h.setField("Name", "Changed");
    h.buttonIn("Cancel")!.click();
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(h.rowFor("Changed")).toBeUndefined();
    expect(store.project!.spaces.find((space) => space.id === kitchen.id)?.name).toBe("Kitchen");
    expect(store.revision).toBe(revision);
  });

  it("creates pending room names in one mutation, clears hiding search and disables at zero pending", () => {
    const project = baseProject("project_room_text");
    const kitchenItem = addArea(project, { room: "Kitchen" });
    const hallItem = addArea(project, { room: "Hall" });
    store.setProject(project, null);
    h.open();
    const create = h.buttonIn("Create rooms from the room text")!;
    expect(create.disabled).toBe(false);
    h.typeSearch("zzz");
    const revision = store.revision;
    create.click();
    expect(store.project!.spaces.map((space) => space.name).sort()).toEqual(["Hall", "Kitchen"]);
    expect(store.revision).toBe(revision + 1);
    expect([kitchenItem.spaceId, hallItem.spaceId]).toEqual([undefined, undefined]);
    expect(h.searchInput().value).toBe("");
    expect(h.rowFor("Kitchen")).toBeDefined();
    expect(h.buttonIn("Create rooms from the room text")!.disabled).toBe(true);
    store.undo();
    expect(store.project!.spaces).toHaveLength(0);
    expect(h.buttonIn("Create rooms from the room text")!.disabled).toBe(false);
  });

  it("moves, links/unlinks and deletes spaces with confirmation, stable-id revalidation and one undo step", () => {
    const { project, kitchen, hall } = standardProject();
    addSpace(project, "Alpha", "building");
    addSpace(project, "Beta", "building");
    const area = addArea(project);
    const layer = layersForKind(project, "measure")[0];
    store.setProject(project, null);
    h.open();
    const storedArea = () =>
      store.project!.layers.flatMap((entry) => entry.items).find((item) => item.id === area.id)!;

    h.openOverflow("Beta");
    popupItem("Move up").click();
    expect(store.project!.spaces.slice(-2).map((space) => space.name)).toEqual(["Beta", "Alpha"]);
    store.undo();
    expect(store.project!.spaces.slice(-2).map((space) => space.name)).toEqual(["Alpha", "Beta"]);

    store.setSelection({ layerId: layer.id, itemId: area.id });
    expect(view().querySelector(".spaces-chips")?.textContent).toContain(
      t("spaces.chipSelected", { count: 1 }),
    );
    const linkedRevision = store.revision;
    h.labelled<HTMLButtonElement>("Link selected measurement to Kitchen")!.click();
    expect(storedArea().spaceId).toBe(kitchen.id);
    expect(store.revision).toBe(linkedRevision + 1);
    expect(h.rowFor("Kitchen")?.textContent).toContain("1 m²");
    h.labelled<HTMLButtonElement>("Unlink the selected measurements from Kitchen")!.click();
    expect(storedArea().spaceId).toBeUndefined();
    store.undo();
    expect(storedArea().spaceId).toBe(kitchen.id);

    h.openOverflow("House");
    popupItem("Delete").click();
    expect(view().querySelector(".inline-confirm-text")?.textContent).toContain(
      t("spaces.deleteHasChildren"),
    );
    expect(view().querySelector(".inline-confirm .is-danger")).toBeNull();
    view().querySelector<HTMLButtonElement>(".inline-confirm .is-ghost")!.click();
    h.openOverflow("Kitchen");
    popupItem("Delete").click();
    expect(view().querySelector(".inline-confirm-text")?.textContent).toContain(
      t("spaces.deleteConfirm", { name: "Kitchen", count: 1 }),
    );
    view().querySelector<HTMLButtonElement>(".inline-confirm .is-danger")!.click();
    expect(store.project!.spaces.some((space) => space.id === kitchen.id)).toBe(false);
    expect(storedArea().spaceId).toBeUndefined();
    store.undo();
    expect(store.project!.spaces.some((space) => space.id === kitchen.id)).toBe(true);
    expect(storedArea().spaceId).toBe(kitchen.id);

    h.openOverflow("Hall");
    popupItem("Delete").click();
    const staleRevision = store.revision;
    store.project!.spaces = store.project!.spaces.filter((space) => space.id !== hall.id);
    view().querySelector<HTMLButtonElement>(".inline-confirm .is-danger")!.click();
    expect(store.revision).toBe(staleRevision);
    expect(view().querySelector<HTMLElement>(".inline-confirm")?.hidden).toBe(true);
  });
});
