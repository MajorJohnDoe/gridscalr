// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import { openTakeoffSettingsDialog } from "../src/features/takeoffSettings";
import {
  isTakeoffWorkspaceOpen,
  legacyTakeoffSettingsTarget,
  openTakeoffWorkspace,
} from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { countTypeLabel } from "../src/model/countTypes";
import { addItem, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { store } from "../src/state/store";
import type { InspectorContext } from "../src/ui/inspector/context";
import { appendMeasurement } from "../src/ui/inspector/measurement";
import { openSettingsDialog } from "../src/ui/settingsDialog";
import { pageIdFor } from "./helpers/pages";
import {
  makeWorkspaceProject,
  mountWorkspace,
  nextFrame,
  sectionButton,
  tab,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

const NOW = "2026-01-01T00:00:00.000Z";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;

afterEach(() => {
  closeAllDialogs();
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

interface Snapshot {
  revision: number;
  dirty: boolean;
  page: number;
  selection: Array<{ layerId: string; itemId: string }>;
  project: string;
  readOnly: boolean;
}

function capture(project: Project): Snapshot {
  return {
    revision: store.revision,
    dirty: store.dirty,
    page: store.ui.page,
    selection: store.ui.selection.map((ref) => ({ ...ref })),
    project: JSON.stringify(project),
    readOnly: store.readOnly,
  };
}

function expectUnchanged(project: Project, before: Snapshot): void {
  expect(capture(store.project ?? project)).toEqual(before);
}

function oldDialogPresent(): boolean {
  // Project settings closes itself before the workspace opens from its Display link.
  return Boolean(
    document.querySelector(
      ".project-settings-window, .takeoff-settings-window, .takeoff-dialog-window, .spaces-window, .quantity-dialog, .modal",
    ),
  );
}

async function openWorkspaceFromDisplay(): Promise<void> {
  openSettingsDialog();
  await nextFrame();
  const settings = document.querySelector<HTMLElement>(".project-settings-window");
  if (!settings) throw new Error("Project settings dialog did not open");
  const displayTab = settings.querySelector<HTMLButtonElement>('.d-cat[data-section="display"]');
  if (!displayTab) throw new Error("Display settings tab missing");
  displayTab.click();
  await nextFrame();
  const panel = settings.querySelector<HTMLElement>('[data-settings-panel="display"]');
  if (!panel) throw new Error("Display settings panel missing");
  const link = [...panel.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.trim() === t("takeoffSettings.link.action"),
  );
  if (!link) throw new Error("Display Takeoff settings link missing");
  link.click();
  await nextFrame();
  expect(document.querySelector(".project-settings-window")).toBeNull();
  expect(document.activeElement?.closest(".tws-view-definitions")).toBeTruthy();
}

function mountMeasurement(project: Project, item: MarkupItem): void {
  const layer = project.layers.find((candidate) =>
    candidate.items.some((entry) => entry.id === item.id),
  );
  if (!layer) throw new Error("measurement layer missing");
  const section = document.createElement("section");
  document.body.append(section);
  appendMeasurement(section, {
    project,
    selection: { layerId: layer.id, itemId: item.id },
    item,
    layer,
    actions: {} as InspectorContext["actions"],
    locked: false,
    hidden: false,
    metrics: {} as InspectorContext["metrics"],
    section,
  });
}

function editButton(label: string): HTMLButtonElement {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".takeoff-edit-object")].find(
    (entry) => entry.getAttribute("aria-label") === label,
  );
  if (!button) throw new Error(`missing measurement edit button ${label}`);
  return button;
}

function expectDefinitionsObjects(host: HTMLElement): void {
  expect(isTakeoffWorkspaceOpen()).toBe(true);
  expect(host.hidden).toBe(false);
  expect(tab(host, "definitions").getAttribute("aria-selected")).toBe("true");
  expect(sectionButton(host, "objects").getAttribute("aria-pressed")).toBe("true");
  expect(host.querySelector<HTMLElement>(".tws-view-definitions")?.hidden).toBe(false);
  expect(oldDialogPresent()).toBe(false);
}

function clickBack(host: HTMLElement): void {
  const back = tws(host).querySelector<HTMLButtonElement>(".tws-back");
  if (!back) throw new Error("workspace Back button missing");
  back.click();
  expect(isTakeoffWorkspaceOpen()).toBe(false);
  expect(host.hidden).toBe(true);
}

describe("takeoff workspace settings and measurement links", () => {
  it("opens Definitioner Objects from Settings Display and preserves state across switching and closing", async () => {
    const project = makeWorkspaceProject();
    const layer = layersForKind(project, "measure")[0];
    store.setProject(project, null);
    store.setPage(2);
    store.setSelection({ layerId: layer.id, itemId: layer.items[0].id });
    const before = capture(project);
    mounted = mountWorkspace();

    await openWorkspaceFromDisplay();
    expectDefinitionsObjects(mounted.host);
    expect(tws(mounted.host).querySelector(".takeoff-objects")).toBeTruthy();
    expectUnchanged(project, before);

    tab(mounted.host, "spaces").click();
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    tab(mounted.host, "definitions").click();
    expectDefinitionsObjects(mounted.host);
    sectionButton(mounted.host, "fields").click();
    expect(sectionButton(mounted.host, "fields").getAttribute("aria-pressed")).toBe("true");
    sectionButton(mounted.host, "objects").click();
    expectDefinitionsObjects(mounted.host);
    expectUnchanged(project, before);

    clickBack(mounted.host);
    expectUnchanged(project, before);

    openTakeoffWorkspace(legacyTakeoffSettingsTarget());
    expectDefinitionsObjects(mounted.host);
    mounted.controller.close();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);
    expectUnchanged(project, before);
  });

  it("opens the Display link read-only without refusal and with editing disabled", async () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    store.setReadOnly(true);
    const before = capture(project);
    mounted = mountWorkspace();

    await openWorkspaceFromDisplay();
    expectDefinitionsObjects(mounted.host);
    expect(document.body.textContent).not.toContain(t("viewOnly.disabled"));
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);

    const root = tws(mounted.host);
    const viewOnly = root.querySelector<HTMLElement>(".tws-viewonly")!;
    expect(viewOnly.hidden).toBe(false);
    const note = viewOnly.querySelector<HTMLElement>(".view-only-note")!;
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    const edit = root.querySelector<HTMLButtonElement>(
      '.takeoff-objects [data-object-control="edit"]',
    )!;
    expect(edit).toBeTruthy();
    expect(edit.disabled).toBe(true);
    expect(edit.title).toBe(t("viewOnly.disabled"));
    expect(edit.getAttribute("aria-describedby")).toBe(note.id);
    const search = root.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    expect(search.disabled).toBe(false);
    expectUnchanged(project, before);

    clickBack(mounted.host);
    expectUnchanged(project, before);
  });

  it("routes the measurement category Edit link to Definitioner Objects focused on the category", async () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const layer = layersForKind(project, "measure")[0];
    const item = layer.items[0];
    store.setProject(project, null);
    const before = capture(project);
    mounted = mountWorkspace();
    mountMeasurement(project, item);

    editButton(t("takeoffSettings.inspector.editObject", { name: wall.name })).click();
    await nextFrame();
    expectDefinitionsObjects(mounted.host);
    const root = tws(mounted.host);
    const editRow = root.querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`);
    expect(editRow?.hidden).toBe(false);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      t("category.nameAria", { name: wall.name }),
    );
    expect(document.activeElement?.closest(`[data-edit-for="${wall.id}"]`)).toBe(editRow);
    expectUnchanged(project, before);

    clickBack(mounted.host);
    expectUnchanged(project, before);
  });

  it("routes the measurement count-type Edit link to Definitioner Objects focused on the count type", async () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const layer = layersForKind(project, "measure")[0];
    const item: MarkupItem = {
      id: "item_door",
      pageId: pageIdFor(1),
      kind: "count",
      points: [{ x: 0, y: 0 }],
      color: "#e30613",
      strokeWidth: 2,
      countType: "door",
      countQuantity: 2,
      createdAt: NOW,
      updatedAt: NOW,
      categoryId: wall.id,
    };
    addItem(project, layer.id, item);
    store.setProject(project, null);
    const before = capture(project);
    const label = countTypeLabel(project, item.countType);
    mounted = mountWorkspace();
    mountMeasurement(project, item);

    editButton(t("takeoffSettings.inspector.editObject", { name: label })).click();
    await nextFrame();
    expectDefinitionsObjects(mounted.host);
    const root = tws(mounted.host);
    const editRow = root.querySelector<HTMLElement>('[data-edit-for="door"]');
    expect(editRow?.hidden).toBe(false);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      t("countTypeUi.nameAria", { name: label }),
    );
    expect(document.activeElement?.closest('[data-edit-for="door"]')).toBe(editRow);
    expectUnchanged(project, before);

    clickBack(mounted.host);
    expectUnchanged(project, before);
  });

  it("keeps the legacy Takeoff settings hub entry on its old shell in this layer", async () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    const before = capture(project);
    mounted = mountWorkspace();

    void openTakeoffSettingsDialog();
    await nextFrame();
    expect(document.querySelector(".takeoff-settings-window")).toBeTruthy();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(mounted.host.hidden).toBe(true);
    expectUnchanged(project, before);
  });
});
