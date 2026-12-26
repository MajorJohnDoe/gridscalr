import { expect } from "vitest";
import { createField, emptyFieldDraft } from "../../src/features/fields";
import { createSpace, emptySpaceDraft } from "../../src/features/spaces";
import { openTakeoffWorkspace } from "../../src/features/takeoffWorkspace";
import { t } from "../../src/i18n";
import { addItem, layersForKind } from "../../src/model/layers";
import type { Project, Space } from "../../src/model/types";
import { store } from "../../src/state/store";
import { closeActiveModal } from "../../src/ui/dialogs";
import { pageIdFor } from "./pages";
import { makeWorkspaceProject, mountWorkspace, panel } from "./takeoffWorkspace";
import { areaItem } from "./takeoffWorkspaceOrder";

export const FORM_LABELS = [
  "Name",
  "Type",
  "Parent",
  "Room number",
  "Floor",
  "Usage",
  "Status",
  "Area source",
  "Manual area (m²)",
  "Page",
  "Fire class",
  "Sprinkler",
];
let areaSequence = 0;

export function addSpace(
  project: Project,
  name: string,
  kind: "building" | "floor" | "room" | "zone",
  parentId = "",
  number = "",
): Space {
  const result = createSpace(project, {
    ...emptySpaceDraft(project.spaces),
    name,
    kind,
    parentId,
    number,
  });
  expect(result.problems).toEqual([]);
  return result.space!;
}

export function addArea(project: Project, overrides: Record<string, unknown> = {}) {
  const layer = layersForKind(project, "measure")[0];
  const floor = project.categories.find((entry) => entry.name === "Floor") ?? project.categories[0];
  const item = areaItem({
    id: `item_area_${++areaSequence}`,
    pageId: pageIdFor(1),
    categoryId: floor.id,
    ...overrides,
  });
  addItem(project, layer.id, item);
  return item;
}

export function baseProject(id = "project_spaces"): Project {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  project.schedules = [];
  createField(
    project,
    { ...emptyFieldDraft("space"), key: "spaceFire", label: "Fire class" },
    "field_space_fire",
  );
  createField(
    project,
    { ...emptyFieldDraft("space"), key: "spaceSprinkler", label: "Sprinkler", type: "boolean" },
    "field_space_sprinkler",
  );
  return project;
}

export function standardProject(id = "project_spaces") {
  const project = baseProject(id);
  const house = addSpace(project, "House", "building");
  const ground = addSpace(project, "Ground", "floor", house.id);
  const kitchen = addSpace(project, "Kitchen", "room", ground.id, "101");
  const hall = addSpace(project, "Hall", "room", ground.id, "102");
  return { project, house, ground, kitchen, hall };
}

export function snapshot() {
  return { revision: store.revision, dirty: store.dirty, project: JSON.stringify(store.project) };
}

export function expectUnchanged(before: ReturnType<typeof snapshot>): void {
  expect(snapshot()).toEqual(before);
}

export function popupItem(label: string): HTMLButtonElement {
  return [...document.querySelectorAll<HTMLButtonElement>(".popover .popover-item")].find(
    (button) => button.textContent?.trim() === label,
  )!;
}

export function expectViewOnlyDisabled(
  control: HTMLInputElement | HTMLSelectElement | HTMLButtonElement,
  noteId?: string,
): void {
  expect(control.disabled).toBe(true);
  expect(control.title).toBe(t("viewOnly.disabled"));
  if (noteId) expect(control.getAttribute("aria-describedby")).toBe(noteId);
}

export function createSpacesHarness() {
  let mounted: ReturnType<typeof mountWorkspace> | null = null;
  const current = () => {
    if (!mounted) throw new Error("Spaces workspace is not mounted");
    return mounted;
  };
  const view = () => panel(current().host, "spaces");
  const searchInput = () => view().querySelector<HTMLInputElement>(".spaces-search")!;
  const labelled = <T extends HTMLElement>(label: string, root: ParentNode = view()): T | null =>
    root.querySelector<T>(`[aria-label="${label}"]`);
  const rowFor = (name: string): HTMLElement | undefined =>
    [...view().querySelectorAll<HTMLElement>(".space-row")].find(
      (row) => row.querySelector(".space-name")?.textContent === name,
    );
  const roomTextButton = () =>
    view().querySelector<HTMLButtonElement>(".spaces-room-text") ?? undefined;
  return {
    get mounted() {
      return current();
    },
    view,
    searchInput,
    labelled,
    rowFor,
    roomTextButton,
    open(hostActions: Parameters<typeof mountWorkspace>[0] = {}) {
      mounted = mountWorkspace(hostActions);
      expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    },
    dispose() {
      mounted?.controller.dispose();
      mounted = null;
    },
    typeSearch(value: string) {
      const input = searchInput();
      input.value = value;
      input.dispatchEvent(new Event("input"));
    },
    buttonIn(label: string, root: ParentNode = view()): HTMLButtonElement | undefined {
      return [...root.querySelectorAll<HTMLButtonElement>("button")].find(
        (node) => node.textContent?.trim() === label || node.getAttribute("aria-label") === label,
      );
    },
    setField(label: string, value: string) {
      const input = labelled<HTMLInputElement | HTMLSelectElement>(label)!;
      input.value = value;
      input.dispatchEvent(new Event("change"));
    },
    openOverflow(name: string) {
      labelled<HTMLButtonElement>(`More actions for ${name}`)!.click();
    },
  };
}

export function cleanupSpacesWorkspace(harness: { dispose: () => void }): void {
  closeActiveModal();
  harness.dispose();
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
}
