// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import {
  openTakeoffWorkspace,
  resolveTakeoffDefinitionerCardSelection,
  takeoffDefinitionerBuiltInCards,
  takeoffDefinitionerCardInspector,
  takeoffDefinitionerCustomCards,
  takeoffDefinitionerOpenSpacesTarget,
  takeoffWorkspaceDefinitionsCounts,
} from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import {
  key,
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
function builtInCard(root: ParentNode, id: string): HTMLElement {
  return q<HTMLElement>(root, `.defs-card-grid [data-card-id="${id}"]`);
}
function inspector(root: ParentNode): HTMLElement {
  return q<HTMLElement>(root, ".tws-defs-inspector");
}
function kvValues(inspectorNode: HTMLElement): Record<string, string> {
  return Object.fromEntries(
    [...inspectorNode.querySelectorAll(".kv dt")].map((dt) => [
      dt.textContent ?? "",
      dt.nextElementSibling?.textContent ?? "",
    ]),
  );
}
function cardsProject(id = "project_cards"): Project {
  const project = makeWorkspaceProject(id);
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
    ]).toEqual([true, false]);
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
      >("input, select, button:not(.help-tip-trigger):not(.tws-cards-open-spaces)");
      expect(controls.length).toBeGreaterThan(8);
      for (const control of controls) {
        expect([control.disabled, control.title, control.getAttribute("aria-describedby")]).toEqual(
          [true, reason, note.id],
        );
      }
      for (const trigger of current.querySelectorAll<HTMLButtonElement>(
        ".help-tip-trigger, .tws-cards-open-spaces",
      )) {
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

  it("deep-links to a custom card, selects it and shows its KPI inspector", async () => {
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
      mounted!.controller.session.definitionsCardSelection,
    ]).toEqual([custom, false, custom, "customcard_win"]);
    expect(q(root, ".tws-defs-inspector h3").textContent).toBe("Windows total");
  });

  it("resolves card selection and derives inspector metadata from live project state", () => {
    const project = cardsProject();
    expect(resolveTakeoffDefinitionerCardSelection(project, "doors")).toBe("doors");
    expect(resolveTakeoffDefinitionerCardSelection(project, "customcard_win")).toBe(
      "customcard_win",
    );
    expect(resolveTakeoffDefinitionerCardSelection(project, "missing")).toBe("rooms");
    expect(resolveTakeoffDefinitionerCardSelection(project, null)).toBe("rooms");
    expect(resolveTakeoffDefinitionerCardSelection(null, "doors")).toBeNull();
    expect(takeoffDefinitionerOpenSpacesTarget()).toEqual({ view: "spaces", pulse: true });
    const rooms = takeoffDefinitionerCardInspector(project, "rooms")!;
    expect(rooms).toEqual({
      id: "rooms",
      name: t("schedules.card.rooms"),
      custom: false,
      visible: true,
      subtitle: t("takeoffSettings.cards.roomsNote"),
      source: t("takeoffWorkspace.definitions.inspector.cardSourceSpaces"),
      feed: null,
      openSpaces: true,
    });
    const walls = takeoffDefinitionerCardInspector(project, "wallLength")!;
    expect(walls.source).toBe(t("takeoffWorkspace.definitions.inspector.cardSourceWall"));
    expect(walls.feed).toBe("Wall");
    expect(walls.feed).not.toContain("Roof");
    expect(walls.openSpaces).toBe(false);
    const doors = takeoffDefinitionerCardInspector(project, "doors")!;
    expect(doors.source).toBe(t("takeoffWorkspace.definitions.inspector.cardSourceDoors"));
    expect(doors.visible).toBe(false);
    expect(doors.feed).toBe(t("countType.door"));
    const custom = takeoffDefinitionerCardInspector(project, "customcard_win")!;
    expect(custom).toMatchObject({
      custom: true,
      visible: true,
      subtitle: `${t("takeoffSettings.customCards.kind.countType")} · ${t("countType.window")}`,
      source: `${t("takeoffSettings.customCards.kind.countType")} · ${t("countType.window")}`,
      feed: null,
      openSpaces: false,
    });
    project.customSummaryCards!.push(
      { id: "customcard_rooms", name: "Rooms total", kind: "spaces", visible: false },
      {
        id: "customcard_missing",
        name: "Missing",
        kind: "category",
        sourceId: "gone",
        visible: true,
      },
    );
    const customRooms = takeoffDefinitionerCardInspector(project, "customcard_rooms")!;
    expect([customRooms.source, customRooms.visible, customRooms.subtitle]).toEqual([
      t("takeoffWorkspace.definitions.inspector.cardSourceSpaces"),
      false,
      t("takeoffSettings.customCards.kind.spaces"),
    ]);
    const missing = takeoffDefinitionerCardInspector(project, "customcard_missing")!;
    expect(missing.source).toBe(
      `${t("takeoffSettings.customCards.kind.category")} · ${t("takeoffSettings.customCards.missingSource")}`,
    );
    project.categories.forEach((category) => delete category.summaryRole);
    project.countTypes.forEach((type) => delete type.summaryRole);
    expect(takeoffDefinitionerCardInspector(project, "wallLength")!.feed).toBe(
      t("takeoffWorkspace.definitions.inspector.cardNoFeed"),
    );
    expect(takeoffDefinitionerCardInspector(project, "doors")!.feed).toBe(
      t("takeoffWorkspace.definitions.inspector.cardNoFeed"),
    );
    expect(takeoffDefinitionerCardInspector(project, "bogus")!.id).toBe("rooms");
  });

  it("selects cards by click and Enter/Space without hijacking controls or rebuilding away focus", () => {
    const project = cardsProject();
    const { root, cards } = mountCards(project);
    const before = JSON.stringify(project);
    const panel = inspector(root);
    expect(panel.hidden).toBe(false);
    expect(q(panel, ".insp-overline").textContent).toBe(
      t("takeoffWorkspace.definitions.inspector.cardOverline"),
    );
    expect(q(panel, "h3").textContent).toBe(t("schedules.card.rooms"));
    expect(q(panel, ".d-pill").textContent).toBe(
      t("takeoffWorkspace.definitions.cards.builtInBadge"),
    );
    expect(kvValues(panel)).toEqual({
      [t("takeoffSettings.customCards.sourceLabel")]: t(
        "takeoffWorkspace.definitions.inspector.cardSourceSpaces",
      ),
      [t("takeoffWorkspace.definitions.inspector.cardShownLabel")]: t("common.yes"),
      [t("takeoffWorkspace.definitions.inspector.cardReadByLabel")]: t(
        "takeoffWorkspace.definitions.inspector.cardReadByBuiltIn",
      ),
    });
    expect(q(panel, ".tws-defs-insp-note").textContent).toBe(
      t("takeoffWorkspace.definitions.inspector.cardContextNote"),
    );
    expect(q(panel, ".tws-defs-insp-footnote").textContent).toBe(
      t("takeoffWorkspace.definitions.inspector.cardFootnoteBuiltIn"),
    );
    expect(panel.querySelector('[data-defs-action="open-spaces"]')).toBeTruthy();
    expect(panel.querySelector('[data-defs-action="delete-card"]')).toBeNull();
    for (const id of ["rooms", "area", "wallLength", "doors"]) {
      const card = builtInCard(cards, id);
      expect([
        card.tabIndex,
        card.getAttribute("aria-current"),
        card.classList.contains("is-selected"),
      ]).toEqual([0, String(id === "rooms"), id === "rooms"]);
    }
    expect(builtInCard(cards, "rooms").querySelector(".tws-cards-open-spaces")).toBeTruthy();
    expect(builtInCard(cards, "area").querySelector(".tws-cards-open-spaces")).toBeTruthy();
    expect(builtInCard(cards, "wallLength").querySelector(".tws-cards-open-spaces")).toBeNull();
    expect(builtInCard(cards, "doors").querySelector(".tws-cards-open-spaces")).toBeNull();

    const walls = builtInCard(cards, "wallLength");
    walls.click();
    expect(mounted!.controller.session.definitionsCardSelection).toBe("wallLength");
    expect([
      document.activeElement,
      walls.classList.contains("is-selected"),
      walls.getAttribute("aria-current"),
      builtInCard(cards, "rooms").classList.contains("is-selected"),
    ]).toEqual([walls, true, "true", false]);
    expect(q(panel, "h3").textContent).toBe(t("schedules.card.wallLength"));
    expect(kvValues(panel)).toEqual({
      [t("takeoffSettings.customCards.sourceLabel")]: t(
        "takeoffWorkspace.definitions.inspector.cardSourceWall",
      ),
      [t("takeoffWorkspace.definitions.inspector.cardShownLabel")]: t("common.yes"),
      [t("takeoffWorkspace.definitions.inspector.cardReadByLabel")]: t(
        "takeoffWorkspace.definitions.inspector.cardReadByBuiltIn",
      ),
      [t("takeoffSettings.cards.fedBy")]: "Wall",
    });
    expect(panel.querySelector('[data-defs-action="open-spaces"]')).toBeNull();

    const wallFeed = wallFeedInput(walls, "Wall");
    const selected = mounted!.controller.session.definitionsCardSelection;
    const label = wallFeed.closest("label")!;
    label.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    wallFeed.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    q<HTMLButtonElement>(walls, ".help-tip-trigger").click();
    expect(mounted!.controller.session.definitionsCardSelection).toBe(selected);
    expect(q(panel, "h3").textContent).toBe(t("schedules.card.wallLength"));
    fire(wallFeed, false);
    expect(store.project!.categories.find((entry) => entry.name === "Wall")?.summaryRole).toBe(
      undefined,
    );
    expect(mounted!.controller.session.definitionsCardSelection).toBe("wallLength");
    expect(kvValues(panel)[t("takeoffSettings.cards.fedBy")]).toBe(
      t("takeoffWorkspace.definitions.inspector.cardNoFeed"),
    );
    store.undo();
    expect(kvValues(panel)[t("takeoffSettings.cards.fedBy")]).toBe("Wall");

    builtInCard(cards, "rooms").focus();
    expect(key(builtInCard(cards, "rooms"), "Enter").defaultPrevented).toBe(true);
    expect(mounted!.controller.session.definitionsCardSelection).toBe("rooms");
    expect(document.activeElement).toBe(builtInCard(cards, "rooms"));
    expect(q(panel, "h3").textContent).toBe(t("schedules.card.rooms"));
    builtInCard(cards, "wallLength").focus();
    expect(key(builtInCard(cards, "wallLength"), " ").defaultPrevented).toBe(true);
    expect(mounted!.controller.session.definitionsCardSelection).toBe("wallLength");
    expect(document.activeElement).toBe(builtInCard(cards, "wallLength"));
    const title = q(builtInCard(cards, "wallLength"), ".defs-kpi-title");
    expect(key(title, "Enter").defaultPrevented).toBe(false);
    expect(mounted!.controller.session.definitionsCardSelection).toBe("wallLength");
    const checkbox = visInput(builtInCard(cards, "wallLength"), t("schedules.card.wallLength"));
    expect(key(checkbox, " ").defaultPrevented).toBe(false);
    expect(mounted!.controller.session.definitionsCardSelection).toBe("wallLength");
    expect(JSON.stringify(store.project)).toBe(before);
  });

  it("shows custom card inspector details and routes inspector delete through the inline confirmation", () => {
    const project = cardsProject();
    const { root, cards } = mountCards(project);
    const panel = inspector(root);
    const before = { revision: store.revision, dirty: store.dirty };
    const custom = customRow(cards, "customcard_win");
    custom.click();
    expect(mounted!.controller.session.definitionsCardSelection).toBe("customcard_win");
    expect([
      custom.classList.contains("is-selected"),
      custom.getAttribute("aria-current"),
      document.activeElement,
    ]).toEqual([true, "true", custom]);
    expect(q(panel, "h3").textContent).toBe("Windows total");
    const pill = q(panel, ".insp-title-row .d-pill");
    expect([pill.textContent, pill.classList.contains("is-accent")]).toEqual([
      t("takeoffWorkspace.definitions.cards.customBadge"),
      true,
    ]);
    const meta = `${t("takeoffSettings.customCards.kind.countType")} · ${t("countType.window")}`;
    expect(q(panel, ".insp-sub").textContent).toBe(meta);
    expect(kvValues(panel)).toEqual({
      [t("takeoffSettings.customCards.sourceLabel")]: meta,
      [t("takeoffWorkspace.definitions.inspector.cardShownLabel")]: t("common.yes"),
      [t("takeoffWorkspace.definitions.inspector.cardReadByLabel")]: t(
        "takeoffWorkspace.definitions.inspector.cardReadByCustom",
      ),
    });
    expect(q(panel, ".tws-defs-insp-note").textContent).toBe(
      t("takeoffWorkspace.definitions.inspector.cardContextNote"),
    );
    expect(q(panel, ".tws-defs-insp-footnote").textContent).toBe(
      t("takeoffWorkspace.definitions.inspector.cardFootnoteCustom"),
    );
    expect(panel.querySelector('[data-defs-action="open-spaces"]')).toBeNull();
    const del = q<HTMLButtonElement>(panel, '[data-defs-action="delete-card"]');
    expect(del.textContent).toContain(t("takeoffWorkspace.definitions.inspector.deleteCard"));
    const scrollSpy = vi.fn();
    const originalScroll = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollSpy as typeof HTMLElement.prototype.scrollIntoView;
    try {
      del.click();
      const confirm = q<HTMLElement>(cards, ".tws-cards-confirm");
      expect([confirm.hidden, confirm.textContent?.includes("Windows total")]).toEqual([
        false,
        true,
      ]);
      expect(document.activeElement).toBe(q(confirm, ".d-btn.is-danger"));
      expect(scrollSpy).toHaveBeenCalledWith({ block: "nearest" });
      expect([store.revision, store.dirty]).toEqual([before.revision, before.dirty]);
      const cancel = [...confirm.querySelectorAll<HTMLButtonElement>("button")].find(
        (button) => button.textContent === t("common.cancel"),
      )!;
      cancel.click();
      expect([confirm.hidden, store.revision, project.customSummaryCards!.length]).toEqual([
        true,
        before.revision,
        1,
      ]);
      expect(document.activeElement).toBe(del);
      del.click();
      q<HTMLButtonElement>(cards, ".tws-cards-confirm .d-btn.is-danger").click();
      expect(store.revision).toBe(before.revision + 1);
      expect(store.project!.customSummaryCards).toEqual([]);
      expect(root.querySelector('[data-custom-card-id="customcard_win"]')).toBeNull();
      expect(mounted!.controller.session.definitionsCardSelection).toBe("rooms");
      expect(q(inspector(root), "h3").textContent).toBe(t("schedules.card.rooms"));
      expect(builtInCard(root, "rooms").classList.contains("is-selected")).toBe(true);
      expect(document.activeElement).toBe(q(cards, ".tws-cards-add"));
    } finally {
      HTMLElement.prototype.scrollIntoView =
        originalScroll as typeof HTMLElement.prototype.scrollIntoView;
    }
  });

  it("revalidates inspector delete and falls back when the selected custom card disappears", () => {
    const project = cardsProject();
    const { root, cards } = mountCards(project);
    customRow(cards, "customcard_win").click();
    q<HTMLButtonElement>(inspector(root), '[data-defs-action="delete-card"]').click();
    const confirm = q<HTMLElement>(cards, ".tws-cards-confirm");
    store.mutate((current) => {
      current.customSummaryCards = [];
    }, "change");
    expect(mounted!.controller.session.definitionsCardSelection).toBe("rooms");
    expect(q(inspector(root), "h3").textContent).toBe(t("schedules.card.rooms"));
    const revision = store.revision;
    q<HTMLButtonElement>(confirm, ".d-btn.is-danger").click();
    expect([store.revision, confirm.hidden]).toEqual([revision, true]);
    expect(document.activeElement).toBe(q(cards, ".tws-cards-add"));
  });

  it("navigates to Utrymmen from Rum/Area cards and inspector while preserving a dirty draft", () => {
    const project = cardsProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "spaces" });
    let root = tws(mounted.host);
    let spacesPanel = q(root, "#tws-view-spaces");
    const nameInput = q<HTMLInputElement>(spacesPanel, `input[aria-label="${t("spaces.name")}"]`);
    nameInput.value = "Draft Room";
    nameInput.dispatchEvent(new Event("change", { bubbles: true }));
    const before = { revision: store.revision, dirty: store.dirty, json: JSON.stringify(project) };
    openTakeoffWorkspace({ view: "definitions", section: "cards" });
    root = tws(mounted.host);
    spacesPanel = q(root, "#tws-view-spaces");
    const areaCard = builtInCard(root, "area");
    areaCard.click();
    expect(mounted!.controller.session.definitionsCardSelection).toBe("area");
    q<HTMLButtonElement>(areaCard, ".tws-cards-open-spaces").click();
    expect([q(root, "#tws-view-spaces").hidden, q(root, "#tws-view-definitions").hidden]).toEqual([
      false,
      true,
    ]);
    const heading = q<HTMLElement>(root, "[data-tws-view-heading='spaces']");
    expect([document.activeElement, heading.classList.contains("defs-attention")]).toEqual([
      heading,
      true,
    ]);
    expect(
      spacesPanel.querySelector<HTMLInputElement>(`input[aria-label="${t("spaces.name")}"]`),
    ).toBe(nameInput);
    expect(nameInput.value).toBe("Draft Room");

    openTakeoffWorkspace({ view: "definitions", section: "cards" });
    root = tws(mounted.host);
    builtInCard(root, "rooms").click();
    q<HTMLButtonElement>(inspector(root), '[data-defs-action="open-spaces"]').click();
    expect(q(root, "#tws-view-spaces").hidden).toBe(false);
    expect(document.activeElement).toBe(q<HTMLElement>(root, "[data-tws-view-heading='spaces']"));
    expect(
      spacesPanel.querySelector<HTMLInputElement>(`input[aria-label="${t("spaces.name")}"]`),
    ).toBe(nameInput);
    expect(nameInput.value).toBe("Draft Room");
    expect([store.revision, store.dirty, JSON.stringify(store.project)]).toEqual([
      before.revision,
      before.dirty,
      before.json,
    ]);
  });

  it("opens Utrymmen on the view heading and empty state when the project has no spaces", () => {
    const project = cardsProject();
    project.spaces = [];
    const { root } = mountCards(project);
    q<HTMLButtonElement>(builtInCard(root, "rooms"), ".tws-cards-open-spaces").click();
    const heading = q<HTMLElement>(root, "[data-tws-view-heading='spaces']");
    expect([
      q(root, "#tws-view-spaces").hidden,
      document.activeElement,
      heading.classList.contains("defs-attention"),
      Boolean(q(root, ".tws-space-empty")),
    ]).toEqual([false, heading, true, true]);
  });

  it("updates the inspector live and retains inspector action focus across rebuilds", () => {
    const project = cardsProject();
    const { root } = mountCards(project);
    const panel = inspector(root);
    const shownLabel = t("takeoffWorkspace.definitions.inspector.cardShownLabel");
    const fedBy = t("takeoffSettings.cards.fedBy");
    builtInCard(root, "doors").click();
    expect(q(panel, "h3").textContent).toBe(t("schedules.card.doors"));
    expect(kvValues(panel)[shownLabel]).toBe(t("common.no"));
    fire(visInput(builtInCard(root, "doors"), t("schedules.card.doors")), true);
    expect(kvValues(panel)[shownLabel]).toBe(t("common.yes"));
    expect(mounted!.controller.session.definitionsCardSelection).toBe("doors");
    store.undo();
    expect(kvValues(panel)[shownLabel]).toBe(t("common.no"));

    builtInCard(root, "wallLength").click();
    fire(wallFeedInput(builtInCard(root, "wallLength"), "Wall"), false);
    expect(kvValues(panel)[fedBy]).toBe(t("takeoffWorkspace.definitions.inspector.cardNoFeed"));
    expect(mounted!.controller.session.definitionsCardSelection).toBe("wallLength");
    store.undo();
    expect(kvValues(panel)[fedBy]).toBe("Wall");

    customRow(root, "customcard_win").click();
    fire(visInput(customRow(root, "customcard_win"), "Windows total"), false);
    expect(kvValues(panel)[shownLabel]).toBe(t("common.no"));
    expect(mounted!.controller.session.definitionsCardSelection).toBe("customcard_win");
    store.undo();
    expect(kvValues(panel)[shownLabel]).toBe(t("common.yes"));

    builtInCard(root, "area").click();
    const action = () => q<HTMLButtonElement>(inspector(root), '[data-defs-action="open-spaces"]');
    const firstAction = action();
    firstAction.focus();
    expect(document.activeElement).toBe(firstAction);
    const snapshot = JSON.stringify(store.project);
    const revision = store.revision;
    store.markSaved(null);
    expect(document.activeElement).toBe(action());
    expect(action()).not.toBe(firstAction);
    action().focus();
    store.setReadOnly(true);
    expect([action().disabled, document.activeElement]).toEqual([false, action()]);
    expect([store.revision, JSON.stringify(store.project)]).toEqual([revision, snapshot]);
    customRow(root, "customcard_win").click();
    const del = q<HTMLButtonElement>(inspector(root), '[data-defs-action="delete-card"]');
    const note = q(root, ".tws-viewonly .view-only-note");
    expect([
      del.disabled,
      del.title,
      del.getAttribute("aria-describedby"),
      mounted!.controller.session.definitionsCardSelection,
    ]).toEqual([true, t("viewOnly.disabled"), note.id, "customcard_win"]);
  });

  it("resets card selection on project identity change and ignores invalid deep links", () => {
    const project = cardsProject();
    const { root } = mountCards(project);
    builtInCard(root, "doors").click();
    expect(mounted!.controller.session.definitionsCardSelection).toBe("doors");
    store.setProject(cardsProject("project_cards_b"), null);
    expect(mounted!.controller.session.definitionsCardSelection).toBeNull();
    expect(openTakeoffWorkspace({ view: "definitions", section: "cards" })).toBe(true);
    expect(mounted!.controller.session.definitionsCardSelection).toBe("rooms");
    expect(q(inspector(tws(mounted!.host)), "h3").textContent).toBe(t("schedules.card.rooms"));
    expect(
      openTakeoffWorkspace({
        view: "definitions",
        section: "cards",
        focusId: "missing_card",
      }),
    ).toBe(true);
    expect(mounted!.controller.session.definitionsCardSelection).toBe("rooms");
    expect(q(inspector(tws(mounted!.host)), "h3").textContent).toBe(t("schedules.card.rooms"));
  });

  it("keeps card selection and Open Spaces active in view-only while gating mutations", () => {
    const project = cardsProject();
    const { root, cards } = mountCards(project, true);
    const note = q(root, ".tws-viewonly .view-only-note");
    const reason = t("viewOnly.disabled");
    const panel = inspector(root);
    const open = q<HTMLButtonElement>(panel, '[data-defs-action="open-spaces"]');
    expect([open.disabled, open.hasAttribute("aria-describedby")]).toEqual([false, false]);
    expect(open.classList.contains("tws-defs-insp-nav")).toBe(true);
    const custom = customRow(cards, "customcard_win");
    custom.click();
    expect(mounted!.controller.session.definitionsCardSelection).toBe("customcard_win");
    expect(document.activeElement).toBe(custom);
    expect(q(panel, "h3").textContent).toBe("Windows total");
    const del = q<HTMLButtonElement>(panel, '[data-defs-action="delete-card"]');
    expect([del.disabled, del.title, del.getAttribute("aria-describedby")]).toEqual([
      true,
      reason,
      note.id,
    ]);
    const wall = builtInCard(cards, "wallLength");
    wall.focus();
    expect(key(wall, "Enter").defaultPrevented).toBe(true);
    expect(mounted!.controller.session.definitionsCardSelection).toBe("wallLength");
    expect(document.activeElement).toBe(wall);
    expect(q(panel, "h3").textContent).toBe(t("schedules.card.wallLength"));
    for (const control of cards.querySelectorAll<
      HTMLInputElement | HTMLButtonElement | HTMLSelectElement
    >("input, button:not(.help-tip-trigger):not(.tws-cards-open-spaces)")) {
      expect([control.disabled, control.title, control.getAttribute("aria-describedby")]).toEqual([
        true,
        reason,
        note.id,
      ]);
    }
    const openCard = q<HTMLButtonElement>(builtInCard(cards, "rooms"), ".tws-cards-open-spaces");
    expect([openCard.disabled, openCard.hasAttribute("aria-describedby")]).toEqual([false, false]);
    openCard.click();
    expect(q(root, "#tws-view-spaces").hidden).toBe(false);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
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
    expect(css).toMatch(/\.defs-kpi-card\s*\{[^}]*cursor:\s*pointer/);
    expect(css).toMatch(
      /\.defs-kpi-card\.is-selected\s*\{[^}]*background:\s*var\(--dialog-accent-soft\)/,
    );
    expect(css).toMatch(
      /\.defs-kpi-card\.is-selected\s+\.defs-kpi-sub\s*\{[^}]*color:\s*var\(--dialog-text-2\)/,
    );
    expect(css).toMatch(/\.tws-cards-open-spaces\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.defs-kpi-title\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.defs-check-row\s*\{[^}]*min-height:\s*24px/);
    expect(css).toMatch(/\.defs-check-chip\s*\{[^}]*min-height:\s*24px/);
    expect(css).toMatch(/\.tws-cards-scroll\s*\{[^}]*overflow:\s*auto/);
    expect(css).toMatch(/@media \(pointer: coarse\)[\s\S]*?min-height:\s*44px/);
  });
});
