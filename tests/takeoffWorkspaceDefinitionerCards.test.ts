// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import {
  openTakeoffWorkspace,
  takeoffDefinitionerBuiltInCards,
  takeoffDefinitionerCustomCards,
  takeoffWorkspaceDefinitionsCounts,
} from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import {
  makeWorkspaceProject,
  mountWorkspace,
  nextFrame,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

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

function q<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const node = root.querySelector<T>(selector);
  if (!node) throw new Error(`missing ${selector}`);
  return node;
}

function labelled<T extends HTMLElement>(root: ParentNode, label: string): T {
  const node = [...root.querySelectorAll<T>("input, select, textarea")].find(
    (entry) => entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing control ${label}`);
  return node;
}

function visInput(root: ParentNode, card: string): HTMLInputElement {
  return labelled(root, t("takeoffSettings.cards.visibleAria", { card }));
}
function wallFeedInput(root: ParentNode, name: string): HTMLInputElement {
  return labelled(root, t("takeoffSettings.cards.feedWallsAria", { name }));
}
function doorFeedInput(root: ParentNode): HTMLInputElement {
  return labelled(root, t("takeoffSettings.cards.feedDoorsAria", { name: t("countType.door") }));
}
function fire(input: HTMLInputElement | HTMLSelectElement, checked?: boolean): void {
  if (checked !== undefined && input instanceof HTMLInputElement) input.checked = checked;
  input.dispatchEvent(new Event("change"));
}
function customRow(root: ParentNode, id: string): HTMLElement {
  const node = [...root.querySelectorAll<HTMLElement>("[data-custom-card-id]")].find(
    (entry) => entry.dataset.customCardId === id,
  );
  if (!node) throw new Error(`missing custom card ${id}`);
  return node;
}
function cardsProject(): Project {
  const project = makeWorkspaceProject("project_cards");
  project.categories.find((e) => e.name === "Wall")!.summaryRole = "wall";
  project.categories.find((e) => e.name === "Roof")!.summaryRole = "roof";
  project.countTypes.find((e) => e.id === "door")!.summaryRole = "door";
  project.settings.summary.cards.find((e) => e.id === "doors")!.visible = false;
  project.customSummaryCards = [
    {
      id: "customcard_win",
      name: "Windows total",
      kind: "countType",
      sourceId: "window",
      visible: true,
    },
  ];
  return project;
}
function mountCards(project: Project, readOnly = false): { root: HTMLElement; cards: HTMLElement } {
  store.setProject(project, null);
  if (readOnly) store.setReadOnly(true);
  mounted = mountWorkspace();
  openTakeoffWorkspace({ view: "definitions", section: "cards" });
  const root = tws(mounted.host);
  return { root, cards: q(root, ".takeoff-cards") };
}

describe("takeoff workspace Definitioner Nyckeltal", () => {
  it("derives built-in visibility, live feeds and custom metadata", () => {
    const project = cardsProject();
    const wall = project.categories.find((e) => e.name === "Wall")!;
    project.customSummaryCards!.push({
      id: "customcard_gone",
      name: "Gone",
      kind: "countType",
      sourceId: "missing",
      visible: false,
    });
    const cards = takeoffDefinitionerBuiltInCards(project);
    expect(cards.map((c) => [c.id, c.visible, c.feedKind])).toEqual([
      ["rooms", true, null],
      ["area", true, null],
      ["wallLength", true, "category"],
      ["doors", false, "countType"],
    ]);
    expect(cards[0]!.feedSources).toEqual([]);
    expect(cards[2]!.feedSources).toEqual(
      project.categories.map((c) => ({ id: c.id, name: c.name, checked: c.id === wall.id })),
    );
    expect(cards[3]!.feedSources.filter((s) => s.checked).map((s) => s.id)).toEqual(["door"]);
    const custom = takeoffDefinitionerCustomCards(project);
    expect(custom.map((c) => [c.name, c.visible])).toEqual([
      ["Windows total", true],
      ["Gone", false],
    ]);
    expect(custom[0]!.meta).toBe(
      `${t("takeoffSettings.customCards.kind.countType")} · ${t("countType.window")}`,
    );
    expect(custom[1]!.meta).toBe(
      `${t("takeoffSettings.customCards.kind.countType")} · ${t("takeoffSettings.customCards.missingSource")}`,
    );
  });

  it("mounts viewbar, built-in grid, feeds, custom list and footer", () => {
    const project = cardsProject();
    const { root, cards } = mountCards(project);
    const before = { revision: store.revision, dirty: store.dirty };
    const counts = takeoffWorkspaceDefinitionsCounts(project).cards;
    expect([
      cards.classList.contains("is-workspace"),
      q(root, ".tws-defs-inspector").hidden,
    ]).toEqual([true, true]);
    expect([
      q(cards, ".tws-cards-viewbar h3").textContent,
      q(cards, ".tws-cards-viewbar .d-pill.is-accent").textContent,
      q(cards, ".tws-cards-viewbar-meta").textContent,
      q(root, '[data-defs-section="cards"] .defs-nav-meta').textContent,
    ]).toEqual([
      t("takeoffSettings.cards.title"),
      t("takeoffWorkspace.tab.definitions"),
      t("takeoffWorkspace.definitions.cards.viewbarMeta", counts),
      t("takeoffWorkspace.definitions.cardsMeta", counts),
    ]);
    expect(q(cards, ".defs-intro").textContent).toBe(t("takeoffWorkspace.definitions.cards.intro"));
    const grid = q(cards, ".defs-card-grid");
    expect(
      [...grid.querySelectorAll<HTMLElement>("[data-card-id]")].map((card) => [
        card.dataset.cardId,
        card.querySelector(".defs-kpi-title")?.textContent,
        card.querySelector(".defs-kpi-sub")?.textContent,
        card.querySelector(".d-pill")?.textContent,
      ]),
    ).toEqual(
      (["rooms", "area", "wallLength", "doors"] as const).map((id) => [
        id,
        t(`schedules.card.${id}`),
        t(`takeoffSettings.cards.${id}Note`),
        t("takeoffWorkspace.definitions.cards.builtInBadge"),
      ]),
    );
    const walls = q(grid, '[data-card-id="wallLength"]');
    expect(q(walls, ".defs-feed-label").textContent).toContain(
      t("takeoffSettings.cards.emptyWalls"),
    );
    expect([...walls.querySelectorAll(".defs-check-chip")].map((chip) => chip.textContent)).toEqual(
      project.categories.map((category) => category.name),
    );
    const wall = project.categories.find((e) => e.name === "Wall")!;
    const roof = project.categories.find((e) => e.name === "Roof")!;
    expect([
      wallFeedInput(walls, wall.name).checked,
      wallFeedInput(walls, roof.name).checked,
    ]).toEqual([true, false]);
    const doors = q(grid, '[data-card-id="doors"]');
    expect([
      visInput(doors, t("schedules.card.doors")).checked,
      doorFeedInput(doors).checked,
      doors.querySelectorAll(".defs-check-chip").length,
    ]).toEqual([false, true, project.countTypes.length]);
    expect(cards.querySelectorAll(".help-tip-trigger").length).toBeGreaterThan(4);
    const custom = customRow(cards, "customcard_win");
    expect([
      q(custom, ".defs-kpi-title").textContent,
      q(custom, ".defs-kpi-sub").textContent,
      q(custom, ".d-pill.is-accent").textContent,
    ]).toEqual([
      "Windows total",
      `${t("takeoffSettings.customCards.kind.countType")} · ${t("countType.window")}`,
      t("takeoffWorkspace.definitions.cards.customBadge"),
    ]);
    expect(
      q<HTMLButtonElement>(custom, "[data-custom-card-delete]").getAttribute("aria-label"),
    ).toBe(t("takeoffSettings.customCards.deleteAria", { card: "Windows total" }));
    expect(q(cards, ".tws-cards-add").textContent).toContain(
      t("takeoffWorkspace.definitions.cards.addCustom"),
    );
    const foot = q(cards, ".tws-cards-foot");
    expect(foot.textContent).toContain(t("takeoffWorkspace.definitions.cards.footerNote"));
    expect(q(foot, ".foot-note").textContent).toBe(
      t("takeoffWorkspace.definitions.cards.footerMark"),
    );
    expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
  });

  it("toggles built-in visibility and Walls/Doors feeds as single undo steps", () => {
    const project = cardsProject();
    const { cards } = mountCards(project);
    const wall = project.categories.find((e) => e.name === "Wall")!;
    const roof = project.categories.find((e) => e.name === "Roof")!;
    const doorsInput = visInput(cards, t("schedules.card.doors"));
    let revision = store.revision;
    fire(doorsInput, true);
    expect([
      store.project!.settings.summary.cards.find((e) => e.id === "doors")?.visible,
      store.revision,
    ]).toEqual([true, revision + 1]);
    store.undo();
    expect(store.project!.settings.summary.cards.find((e) => e.id === "doors")?.visible).toBe(
      false,
    );
    const wallFeed = wallFeedInput(cards, wall.name);
    revision = store.revision;
    fire(wallFeed, false);
    expect([
      store.project!.categories.find((e) => e.id === wall.id)?.summaryRole,
      store.revision,
    ]).toEqual([undefined, revision + 1]);
    expect(store.project!.categories.find((e) => e.id === roof.id)?.summaryRole).toBe("roof");
    store.undo();
    expect(store.project!.categories.find((e) => e.id === wall.id)?.summaryRole).toBe("wall");
    const doorFeed = doorFeedInput(cards);
    revision = store.revision;
    fire(doorFeed, false);
    expect([
      store.project!.countTypes.find((e) => e.id === "door")?.summaryRole,
      store.revision,
    ]).toEqual([undefined, revision + 1]);
    store.undo();
    expect(store.project!.countTypes.find((e) => e.id === "door")?.summaryRole).toBe("door");
  });

  it("validates, adds, hides and deletes custom key figures without manual numbers", () => {
    const project = cardsProject();
    project.customSummaryCards = [];
    const { cards } = mountCards(project);
    const empty = q(cards, ".takeoff-custom-card-empty");
    expect([empty.hidden, empty.textContent]).toEqual([
      false,
      t("takeoffSettings.customCards.empty"),
    ]);
    const addToggle = q<HTMLButtonElement>(cards, ".tws-cards-add");
    const form = q<HTMLFormElement>(cards, ".takeoff-custom-card-form");
    expect(form.hidden).toBe(true);
    addToggle.click();
    expect([form.hidden, addToggle.getAttribute("aria-expanded")]).toEqual([false, "true"]);
    const nameInput = q<HTMLInputElement>(form, ".takeoff-custom-card-name");
    const kindSelect = q<HTMLSelectElement>(form, ".takeoff-custom-card-kind");
    const sourceSelect = q<HTMLSelectElement>(form, ".takeoff-custom-card-source");
    const sourceField = q(form, ".takeoff-custom-card-source-field");
    const visibleInput = q<HTMLInputElement>(form, ".takeoff-custom-card-visible");
    const submit = q<HTMLButtonElement>(form, ".takeoff-custom-card-add");
    const error = q(form, ".takeoff-custom-card-error");
    expect(document.activeElement).toBe(nameInput);
    let revision = store.revision;
    submit.click();
    expect([error.getAttribute("role"), error.textContent, document.activeElement]).toEqual([
      "alert",
      t("takeoffSettings.customCards.nameRequired"),
      nameInput,
    ]);
    nameInput.value = "Windows total";
    sourceSelect.value = "";
    submit.click();
    expect([error.textContent, document.activeElement, store.revision]).toEqual([
      t("takeoffSettings.customCards.sourceRequired"),
      sourceSelect,
      revision,
    ]);
    kindSelect.value = "spaces";
    fire(kindSelect);
    expect([sourceField.hidden, sourceSelect.disabled]).toEqual([true, true]);
    nameInput.value = "Rooms total";
    submit.click();
    expect(store.revision).toBe(revision + 1);
    revision = store.revision;
    const roomsCard = store.project!.customSummaryCards![0]!;
    expect(roomsCard).toMatchObject({ name: "Rooms total", kind: "spaces", visible: true });
    expect([roomsCard.id.startsWith("customcard"), "sourceId" in roomsCard]).toEqual([true, false]);
    expect([error.hidden, nameInput.value, empty.hidden]).toEqual([true, "", true]);
    expect(document.activeElement).toBe(nameInput);
    const roomsRow = customRow(cards, roomsCard.id);
    kindSelect.value = "countType";
    fire(kindSelect);
    expect([sourceField.hidden, sourceSelect.disabled]).toEqual([false, false]);
    sourceSelect.value = "window";
    visibleInput.checked = false;
    nameInput.value = "Windows total";
    submit.click();
    expect(store.revision).toBe(revision + 1);
    revision = store.revision;
    const windowsCard = store.project!.customSummaryCards![1]!;
    expect(windowsCard).toMatchObject({
      name: "Windows total",
      kind: "countType",
      sourceId: "window",
      visible: false,
    });
    expect(visInput(customRow(cards, windowsCard.id), "Windows total").checked).toBe(false);
    const roomsVisible = visInput(roomsRow, "Rooms total");
    roomsVisible.focus();
    fire(roomsVisible, false);
    expect([
      store.project!.customSummaryCards!.find((c) => c.id === roomsCard.id)?.visible,
      store.revision,
    ]).toEqual([false, revision + 1]);
    revision = store.revision;
    const toggledRow = customRow(cards, roomsCard.id);
    expect(visInput(toggledRow, "Rooms total").checked).toBe(false);
    const deleteRooms = q<HTMLButtonElement>(toggledRow, `[data-custom-card-delete]`);
    deleteRooms.focus();
    deleteRooms.click();
    const confirm = q(cards, ".tws-cards-confirm");
    expect(confirm.hidden).toBe(false);
    expect(confirm.textContent).toContain("Rooms total");
    const cancel = [...confirm.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent === t("common.cancel"),
    )!;
    expect(document.activeElement).toBe(q(confirm, ".d-btn.is-danger"));
    cancel.click();
    expect([confirm.hidden, store.project!.customSummaryCards!.length]).toEqual([true, 2]);
    expect(document.activeElement).toBe(deleteRooms);
    deleteRooms.click();
    q<HTMLButtonElement>(cards, ".tws-cards-confirm .d-btn.is-danger").click();
    expect(store.revision).toBe(revision + 1);
    expect(cards.querySelector(`[data-custom-card-id="${roomsCard.id}"]`)).toBeNull();
    revision = store.revision;
    expect([store.project!.customSummaryCards!.length, document.activeElement]).toEqual([
      1,
      addToggle,
    ]);
    q<HTMLButtonElement>(customRow(cards, windowsCard.id), "[data-custom-card-delete]").click();
    q<HTMLButtonElement>(cards, ".tws-cards-confirm .d-btn.is-danger").click();
    expect([store.revision, store.project!.customSummaryCards, empty.hidden]).toEqual([
      revision + 1,
      [],
      false,
    ]);
    expect(cards.querySelector('input[type="number"]')).toBeNull();
  });

  it("gates mutations after dynamic rebuilds in view-only while help tips stay active", () => {
    const project = cardsProject();
    const { root, cards } = mountCards(project, true);
    const note = q(root, ".tws-viewonly .view-only-note");
    const reason = t("viewOnly.disabled");
    const revision = store.revision;
    const assertGated = () => {
      const current = q(tws(mounted!.host), ".takeoff-cards");
      const controls = current.querySelectorAll<
        HTMLInputElement | HTMLButtonElement | HTMLSelectElement
      >("input, select, button:not(.help-tip-trigger)");
      expect(controls.length).toBeGreaterThan(8);
      for (const control of controls) {
        expect([control.disabled, control.title, control.getAttribute("aria-describedby")]).toEqual(
          [true, reason, note.id],
        );
      }
      for (const trigger of current.querySelectorAll<HTMLButtonElement>(".help-tip-trigger")) {
        expect([trigger.disabled, trigger.hasAttribute("aria-describedby")]).toEqual([
          false,
          false,
        ]);
      }
      expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    };
    assertGated();
    const doorsInput = visInput(cards, t("schedules.card.doors"));
    fire(doorsInput, true);
    expect([
      store.project!.settings.summary.cards.find((e) => e.id === "doors")?.visible,
      doorsInput.checked,
    ]).toEqual([false, false]);
    const wall = project.categories.find((e) => e.name === "Wall")!;
    const wallFeed = wallFeedInput(cards, wall.name);
    fire(wallFeed, false);
    expect([
      wallFeed.checked,
      store.project!.categories.find((e) => e.id === wall.id)?.summaryRole,
    ]).toEqual([true, "wall"]);
    const customVisibility = visInput(cards, "Windows total");
    fire(customVisibility, false);
    expect(store.project!.customSummaryCards![0]!.visible).toBe(true);
    expect(visInput(cards, "Windows total").checked).toBe(true);
    assertGated();
    const kindSelect = q<HTMLSelectElement>(cards, ".takeoff-custom-card-kind");
    kindSelect.value = "spaces";
    fire(kindSelect);
    expect(q(cards, ".takeoff-custom-card-source-field").hidden).toBe(true);
    assertGated();
    q<HTMLButtonElement>(cards, ".takeoff-custom-card-add").click();
    q<HTMLButtonElement>(cards, ".tws-cards-delete").click();
    q<HTMLButtonElement>(cards, ".tws-cards-add").click();
    expect([store.project!.customSummaryCards!.length, store.revision]).toEqual([1, revision]);
    expect(q(cards, ".tws-cards-confirm").hidden).toBe(true);
  });

  it("gates empty custom state in view-only", () => {
    const project = cardsProject();
    project.customSummaryCards = [];
    const { root, cards } = mountCards(project, true);
    expect(q(cards, ".takeoff-custom-card-empty").hidden).toBe(false);
    const addButton = q<HTMLButtonElement>(cards, ".tws-cards-add");
    expect([addButton.disabled, addButton.getAttribute("aria-describedby")]).toEqual([
      true,
      q(root, ".tws-viewonly .view-only-note").id,
    ]);
  });

  it("deep-links to a custom card without selection or an inspector", async () => {
    const project = cardsProject();
    const { root } = mountCards(project);
    openTakeoffWorkspace({ view: "definitions", section: "cards", focusId: "customcard_win" });
    await nextFrame();
    const custom = customRow(root, "customcard_win");
    custom.click();
    expect([
      document.activeElement,
      q(root, ".tws-defs-inspector").hidden,
      root.querySelector(".takeoff-cards .is-selected"),
    ]).toEqual([custom, true, null]);
  });

  it("uses tokens only and keeps compact wrapping card CSS", () => {
    const css = readFileSync(
      resolve(__dirname, "../src/styles/takeoff-workspace-cards.css"),
      "utf8",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
    expect(css).toMatch(
      /\.defs-card-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/,
    );
    expect(css).toMatch(/\.defs-kpi-card\s*\{[^}]*min-width:\s*0/);
    expect(css).toMatch(/\.defs-kpi-title\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.defs-check-row\s*\{[^}]*min-height:\s*24px/);
    expect(css).toMatch(/\.defs-check-chip\s*\{[^}]*min-height:\s*24px/);
    expect(css).toMatch(/\.tws-cards-scroll\s*\{[^}]*overflow:\s*auto/);
    expect(css).toMatch(/@media \(pointer: coarse\)[\s\S]*?min-height:\s*44px/);
  });
});
