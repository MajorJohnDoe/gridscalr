// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { formatNumber } from "../src/i18n/format";
import { t } from "../src/i18n";
import { removeItem } from "../src/model/layers";
import { store } from "../src/state/store";
import { key, tab, toasts, tws } from "./helpers/takeoffWorkspace";
import {
  addArea,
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
const inspector = () => view().querySelector<HTMLElement>('[data-tws-mount="spaces-inspector"]')!;
const q = <T extends HTMLElement>(selector: string) => inspector().querySelector<T>(selector);
const dialog = () => document.querySelector<HTMLElement>(".tws-spaces-insp-picker-dialog");
const pickerList = () =>
  dialog()?.querySelector<HTMLElement>(".tws-spaces-insp-picker-list") ?? null;
const storedItem = (id: string) =>
  store.project!.layers.flatMap((layer) => layer.items).find((item) => item.id === id)!;
const areaValue = (value: number) => t("spaces.areaValue", { area: formatNumber(value, 2) });
const texts = () => toasts().map((node) => node.textContent);
const unlinkButton = (label: string) =>
  q<HTMLButtonElement>(
    `[aria-label="${t("takeoffWorkspace.spaces.inspector.unlinkAria", { label })}"]`,
  )!;
const option = (itemId: string) =>
  document.querySelector<HTMLButtonElement>(`[data-space-inspector-candidate-item="${itemId}"]`);
const editItem = (id: string, patch: object) =>
  store.mutate((current) => {
    const item = current.layers.flatMap((layer) => layer.items).find((it) => it.id === id);
    if (item) Object.assign(item, patch);
  }, "change");

afterEach(() => {
  takeoffWorkspaceWiring.dispose();
  cleanupSpacesWorkspace(h);
});

function openPicker(): HTMLButtonElement {
  const toggle = q<HTMLButtonElement>(".tws-spaces-insp-picker-toggle")!;
  toggle.click();
  return toggle;
}

describe("takeoff workspace Utrymmen linked-measurement inspector", () => {
  it("shows linked rows and area, and unlinks, moves and updates live in one mutate each", () => {
    const { project, kitchen, hall } = standardProject("project_inspector_flow");
    const linked = addArea(project, { label: "Linked slab", room: "Kitchen", spaceId: kitchen.id });
    const move = addArea(project, { label: "Move slab", spaceId: hall.id });
    store.setProject(project, null);
    h.open();
    expect(inspector().hidden).toBe(false);
    expect(q(".tws-spaces-insp-title")?.textContent).toBe("Kitchen");
    expect(q(".tws-spaces-insp-area-value")?.textContent).toBe(areaValue(1));
    const rows = () => [...inspector().querySelectorAll<HTMLElement>(".tws-spaces-insp-row")];
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain("Linked slab");
    expect(rows()[0].querySelector(".tws-spaces-insp-row-area")?.textContent).toBe(areaValue(1));

    const revision = store.revision;
    const unlink = unlinkButton("Linked slab");
    unlink.focus();
    unlink.click();
    expect(store.revision).toBe(revision + 1);
    expect(storedItem(linked.id).spaceId).toBeUndefined();
    expect(rows()).toHaveLength(0);
    expect(q(".tws-spaces-insp-linked-empty")?.textContent).toBe(
      t("takeoffWorkspace.spaces.inspector.linkedEmpty"),
    );
    expect(texts()).toContain(t("takeoffWorkspace.inspector.spaceLink.unlinked"));
    expect(document.activeElement).toBe(q(".tws-spaces-insp-picker-toggle"));
    store.undo();
    expect(storedItem(linked.id).spaceId).toBe(kitchen.id);
    expect(rows()).toHaveLength(1);

    const toggle = openPicker();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const moveOption = option(move.id)!;
    expect(moveOption.textContent).toContain(
      t("takeoffWorkspace.spaces.inspector.movedContext", { name: "Hall" }),
    );
    const linkRevision = store.revision;
    moveOption.click();
    expect(store.revision).toBe(linkRevision + 1);
    expect(storedItem(move.id).spaceId).toBe(kitchen.id);
    expect(rows()).toHaveLength(2);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(q(".tws-spaces-insp-picker-toggle"));
    expect(texts()).toContain(t("takeoffWorkspace.spaces.inspector.moved", { name: "Kitchen" }));
    store.undo();
    expect(storedItem(move.id).spaceId).toBe(hall.id);
    editItem(linked.id, { label: "Renamed slab" });
    expect(rows()[0].textContent).toContain("Renamed slab");
  });

  it("shows zero and draft empty states and leaves the legacy form without the manage button", () => {
    store.setProject(baseProject("project_inspector_empty"), null);
    h.open();
    expect(q<HTMLElement>(".tws-spaces-insp-empty")?.dataset.spaceInspectorEmpty).toBe("zero");
    view().querySelector<HTMLButtonElement>(".spaces-add")!.click();
    expect(q<HTMLElement>(".tws-spaces-insp-empty")?.dataset.spaceInspectorEmpty).toBe("draft");
    expect(inspector().textContent).toContain(t("takeoffWorkspace.spaces.inspector.draftEmpty"));
  });

  it("refuses stale, locked, missing and no-op actions without an undo step", () => {
    const { project, kitchen, hall } = standardProject("project_inspector_stale");
    const linked = addArea(project, { label: "Linked", spaceId: kitchen.id });
    const free = addArea(project, { label: "Free" });
    const locked = addArea(project, { label: "To lock" });
    store.setProject(project, null);
    h.open();
    openPicker();
    const freeOption = option(free.id)!;
    freeOption.click();
    expect(storedItem(free.id).spaceId).toBe(kitchen.id);
    expect(texts()).toContain("Measurement linked to Kitchen.");
    const afterLink = snapshot();
    freeOption.click();
    expectUnchanged(afterLink);
    expect(texts()).toContain(t("takeoffWorkspace.spaces.inspector.alreadyLinked"));

    const unlink = unlinkButton("Linked");
    editItem(linked.id, { spaceId: hall.id });
    const afterMove = snapshot();
    unlink.click();
    expectUnchanged(afterMove);
    expect(texts()).toContain(t("takeoffWorkspace.spaces.inspector.notLinked"));

    openPicker();
    const lockedOption = option(locked.id)!;
    editItem(locked.id, { locked: true });
    expect(dialog()).toBeNull();
    const afterLock = snapshot();
    lockedOption.click();
    expectUnchanged(afterLock);
    expect(texts()).toContain(t("spaces.problem.locked"));

    const freeUnlink = unlinkButton("Free");
    store.mutate((current) => {
      const layerId = current.layers.find((layer) =>
        layer.items.some((item) => item.id === free.id),
      )!.id;
      removeItem(current, layerId, free.id);
    }, "change");
    const afterRemove = snapshot();
    freeUnlink.click();
    expectUnchanged(afterRemove);
    expect(texts()).toContain(t("spaces.problem.measurementNotFound"));
  });

  it("disables mutations in view-only mode and controls properties/reveal from visible links", () => {
    const { project, kitchen } = standardProject("project_inspector_view_only");
    const linked = addArea(project, { label: "Visible slab", spaceId: kitchen.id });
    const layerId = project.layers.find((layer) =>
      layer.items.some((item) => item.id === linked.id),
    )!.id;
    store.setProject(project, null);
    const navigateToItem = vi.fn();
    const openProperties = vi.fn();
    h.open({ navigateToItem, openProperties });
    store.setReadOnly(true);
    const note = tws(h.mounted.host).querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expectViewOnlyDisabled(q<HTMLButtonElement>(".tws-spaces-insp-unlink")!, note.id);
    expectViewOnlyDisabled(q<HTMLButtonElement>(".tws-spaces-insp-picker-toggle")!, note.id);
    expectViewOnlyDisabled(
      view().querySelector<HTMLButtonElement>(".space-manage-fields-btn")!,
      note.id,
    );
    expect(dialog()).toBeNull();
    expect(q<HTMLButtonElement>('[data-space-inspector-action="reveal"]')!.disabled).toBe(false);
    const properties = q<HTMLButtonElement>('[data-space-inspector-action="properties"]')!;
    properties.click();
    expect(openProperties).toHaveBeenCalledWith(linked.pageId, layerId, linked.id);
    expect(h.mounted.host.hidden).toBe(true);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);

    expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
    q<HTMLButtonElement>('[data-space-inspector-action="reveal"]')!.click();
    expect(navigateToItem).toHaveBeenCalledWith(linked.pageId, layerId, linked.id);
    expect(h.mounted.host.hidden).toBe(true);

    const hidden = standardProject("project_inspector_hidden_only");
    addArea(hidden.project, { visible: false, spaceId: hidden.kitchen.id });
    h.dispose();
    store.setProject(hidden.project, null);
    store.setReadOnly(true);
    h.open({ navigateToItem, openProperties });
    expect(inspector().textContent).toContain(t("spaces.warning.hiddenOnly"));
    const reveal = q<HTMLButtonElement>('[data-space-inspector-action="reveal"]')!;
    expect(reveal.disabled).toBe(true);
    expect(reveal.title).toBe(t("spaces.revealNone"));
    expect(q('[data-space-inspector-action="properties"]')).toBeNull();
  });

  it("shows candidate name, value, page/category/room context and flags in a roomy dialog", () => {
    const { project, kitchen, hall } = standardProject("project_inspector_picker_rows");
    const slab = addArea(project, { label: "Kitchen slab", room: "Kitchen", spaceId: hall.id });
    const hidden = addArea(project, { label: "Hidden patio", visible: false });
    const noScale = addArea(project, { label: "No scale", scale: null });
    store.setProject(project, null);
    h.open();
    const toggle = openPicker();
    const picker = dialog()!;
    expect(picker).toBeTruthy();
    expect(picker.getAttribute("role")).toBe("dialog");
    expect(picker.getAttribute("aria-modal")).toBe("false");
    expect(picker.classList.contains("dlg")).toBe(true);
    expect(picker.classList.contains("a-std")).toBe(true);
    expect(inspector().contains(picker)).toBe(false);
    expect(picker.textContent).toContain(t("takeoffWorkspace.spaces.inspector.pickerTitle"));
    expect(picker.textContent).toContain(kitchen.name);
    expect(toggle.getAttribute("aria-haspopup")).toBe("dialog");
    const list = pickerList()!;
    expect(toggle.getAttribute("aria-controls")).toBe(list.id);
    expect(list.getAttribute("aria-label")).toBe(
      t("takeoffWorkspace.spaces.inspector.pickerTitle"),
    );

    const row = option(slab.id)!;
    expect(row.querySelector(".tws-spaces-insp-option-label")?.textContent).toBe("Kitchen slab");
    expect(row.querySelector(".tws-spaces-insp-option-area")?.textContent).toBe(areaValue(1));
    const context = row.querySelector(".tws-spaces-insp-option-context")?.textContent ?? "";
    expect(context).toContain("Floor");
    expect(context).toContain("Kitchen");
    expect(context).toContain(
      t("takeoffWorkspace.spaces.inspector.movedContext", { name: "Hall" }),
    );
    expect(row.querySelector(".tws-spaces-insp-option-action")).toBeTruthy();
    expect(
      option(hidden.id)!.querySelector(".tws-spaces-insp-option-context")?.textContent,
    ).toContain(t("takeoffWorkspace.spaces.inspector.flagHidden"));
    expect(
      option(noScale.id)!.querySelector(".tws-spaces-insp-option-context")?.textContent,
    ).toContain(t("takeoffWorkspace.spaces.inspector.flagNoScale"));
    expect(option(noScale.id)!.querySelector(".tws-spaces-insp-option-area")?.textContent).toBe(
      t("spaces.areaMissing"),
    );
    key(row, "Escape");
    expect(dialog()).toBeNull();
  });

  it("shows the empty picker state inside the dialog", () => {
    const { project } = standardProject("project_inspector_picker_empty");
    store.setProject(project, null);
    h.open();
    openPicker();
    expect(dialog()?.querySelector(".tws-spaces-insp-picker-empty")?.textContent).toBe(
      t("takeoffWorkspace.spaces.inspector.noCandidates"),
    );
    dialog()?.querySelector<HTMLButtonElement>('.dlg-foot [data-action="__cancel__"]')!.click();
    expect(dialog()).toBeNull();
  });

  it("handles dialog focus, arrow keys, Escape, Cancel, toggle close, rerender and dispose", () => {
    const { project } = standardProject("project_inspector_picker_keys");
    addArea(project, { label: "One" });
    const second = addArea(project, { label: "Two" });
    store.setProject(project, null);
    h.open();
    const toggle = openPicker();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(dialog()).toBeTruthy();
    const choices = [...dialog()!.querySelectorAll<HTMLButtonElement>(".tws-spaces-insp-option")];
    expect(choices).toHaveLength(2);
    expect(document.activeElement).toBe(choices[0]);
    for (const [name, expected] of [
      ["ArrowDown", 1],
      ["ArrowUp", 0],
      ["End", 1],
      ["Home", 0],
    ] as const) {
      const from = choices.find((choice) => choice === document.activeElement)!;
      expect(key(from, name).defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(choices[expected]);
    }
    key(choices[0], "Escape");
    expect(dialog()).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.hasAttribute("aria-controls")).toBe(false);
    expect(document.activeElement).toBe(toggle);

    openPicker();
    const cancel = dialog()!.querySelector<HTMLButtonElement>(
      '.dlg-foot [data-action="__cancel__"]',
    )!;
    expect(cancel.textContent).toBe(t("common.cancel"));
    cancel.click();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(toggle);

    openPicker();
    toggle.click();
    expect(dialog()).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    openPicker();
    expect(document.activeElement).toBe(option(choices[0].dataset.spaceInspectorCandidateItem!)!);
    editItem(second.id, { label: "Two renamed" });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(q(".tws-spaces-insp-picker-toggle"));
    openPicker();
    expect(option(second.id)!.textContent).toContain("Two renamed");
    key(option(second.id)!, "Escape");
    expect(dialog()).toBeNull();

    openPicker();
    h.dispose();
    expect(dialog()).toBeNull();
  });

  it("closes an open picker when the workspace switches view or leaves", () => {
    const { project } = standardProject("project_inspector_picker_lifecycle");
    addArea(project, { label: "One" });
    store.setProject(project, null);
    h.open();
    openPicker();
    expect(dialog()).toBeTruthy();
    tab(h.mounted.host, "schedules").click();
    expect(dialog()).toBeNull();
    tab(h.mounted.host, "spaces").click();
    openPicker();
    expect(dialog()).toBeTruthy();
    tws(h.mounted.host).querySelector<HTMLButtonElement>(".tws-back")!.click();
    expect(dialog()).toBeNull();
  });

  it("keeps the picker dialog wide, token-only and responsive at narrow widths", () => {
    const css = readFileSync(resolve(__dirname, "..", "src", "styles", "spaces.css"), "utf8");
    expect(css).toMatch(
      /\.tws-spaces-insp-picker-dialog\s+\.tws-spaces-insp-option\s*\{[\s\S]*?min-height:\s*48px/,
    );
    expect(css).toMatch(
      /@media \(max-width: 640px\)\s*\{[\s\S]*?\.tws-spaces-insp-picker-dialog\s+\.tws-spaces-insp-option\s*\{[\s\S]*?flex-wrap:\s*wrap/,
    );
    expect(css).toMatch(
      /@media \(max-width: 640px\)\s*\{[\s\S]*?\.tws-spaces-insp-picker-dialog\s+\.tws-spaces-insp-option-side\s*\{[\s\S]*?width:\s*100%/,
    );
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });

  it("deep-links to Definitioner · Fält manageFields and preserves the dirty draft", () => {
    const { project } = standardProject("project_inspector_fields_link");
    store.setProject(project, null);
    h.open();
    const before = snapshot();
    h.rowFor("Kitchen")!.querySelector<HTMLButtonElement>(".space-edit-btn")!.click();
    h.typeSearch("kit");
    h.setField("Name", "Draft Kitchen");
    const name = h.labelled<HTMLInputElement>("Name")!;
    view().querySelector<HTMLButtonElement>(".space-manage-fields-btn")!.click();
    const host = tws(h.mounted.host);
    expect(host.querySelector<HTMLElement>("#tws-view-definitions")!.hidden).toBe(false);
    expect(
      host
        .querySelector<HTMLButtonElement>('[data-defs-section="fields"]')!
        .getAttribute("aria-pressed"),
    ).toBe("true");
    const manage = host.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!;
    expect(document.activeElement).toBe(manage);
    expect(manage.classList.contains("defs-attention")).toBe(true);
    expectUnchanged(before);
    host.querySelector<HTMLButtonElement>('[data-tws-tab="spaces"]')!.click();
    expect(view().hidden).toBe(false);
    expect(h.labelled<HTMLInputElement>("Name", view())).toBe(name);
    expect(h.searchInput().value).toBe("kit");
    expectUnchanged(before);
  });
});
