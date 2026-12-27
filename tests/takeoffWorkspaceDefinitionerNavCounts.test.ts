// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import {
  makeWorkspaceProject,
  mountWorkspace,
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

function navMeta(root: HTMLElement, section: "objects" | "fields" | "cards"): string {
  const node = root.querySelector<HTMLElement>(`[data-defs-section="${section}"] .defs-nav-meta`);
  if (!node) throw new Error(`missing ${section} nav meta`);
  return node.textContent ?? "";
}

function objectsMeta(project: Project): string {
  const measured = project.categories.length;
  const counted = project.countTypes.length;
  return t("takeoffWorkspace.definitions.objectsMeta", {
    objects: measured + counted,
    measured,
    counted,
  });
}

function fieldsMeta(project: Project): string {
  return t("takeoffWorkspace.definitions.fieldsMeta", {
    fields: project.fieldDefinitions.length,
    sets: project.fieldSets.length,
  });
}

function cardsMeta(project: Project): string {
  return t("takeoffWorkspace.definitions.cardsMeta", {
    builtIn: project.settings.summary.cards.length,
    custom: project.customSummaryCards?.length ?? 0,
  });
}

function mountDefinitioner(project: Project, section: "objects" | "fields" | "cards"): HTMLElement {
  store.setProject(project, null);
  store.clearHistory();
  mounted = mountWorkspace();
  openTakeoffWorkspace({ view: "definitions", section });
  return tws(mounted.host);
}

function query<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const node = root.querySelector<T>(selector);
  if (!node) throw new Error(`missing ${selector}`);
  return node;
}

describe("takeoff workspace Definitioner live nav counts", () => {
  it("refreshes Objects meta after a live add, undo and redo without remounting", () => {
    const project = makeWorkspaceProject();
    const root = mountDefinitioner(project, "objects");
    const objects = query(root, ".takeoff-objects");
    const initial = objectsMeta(project);
    expect(navMeta(root, "objects")).toBe(initial);
    expect(navMeta(root, "fields")).toBe(fieldsMeta(project));
    expect(navMeta(root, "cards")).toBe(cardsMeta(project));

    const form = query(root, ".takeoff-object-add");
    query<HTMLInputElement>(form, "input").value = "Lobby";
    query<HTMLButtonElement>(form, "button").click();
    expect(store.project!.categories.some((entry) => entry.name === "Lobby")).toBe(true);
    expect(navMeta(root, "objects")).toBe(objectsMeta(store.project!));
    expect(navMeta(root, "objects")).not.toBe(initial);
    expect(tws(mounted!.host)).toBe(root);
    expect(query(root, ".takeoff-objects")).toBe(objects);

    store.undo();
    expect(store.project!.categories.some((entry) => entry.name === "Lobby")).toBe(false);
    expect(navMeta(root, "objects")).toBe(initial);
    expect(tws(mounted!.host)).toBe(root);

    expect(store.canRedo).toBe(true);
    store.redo();
    expect(store.project!.categories.some((entry) => entry.name === "Lobby")).toBe(true);
    expect(navMeta(root, "objects")).toBe(objectsMeta(store.project!));
    expect(tws(mounted!.host)).toBe(root);
  });

  it("refreshes Fields meta after a store mutation and undo without remounting", () => {
    const root = mountDefinitioner(makeWorkspaceProject(), "fields");
    const fields = query(root, ".takeoff-fields");
    const initial = fieldsMeta(store.project!);

    store.mutate((current) => {
      current.fieldDefinitions.push({
        id: "field_live",
        key: "live",
        label: "Live field",
        type: "text",
        scope: "measurement",
        order: 10,
      });
    }, "change");
    expect(store.project!.fieldDefinitions.some((entry) => entry.id === "field_live")).toBe(true);
    expect(navMeta(root, "fields")).toBe(fieldsMeta(store.project!));
    expect(navMeta(root, "fields")).not.toBe(initial);
    expect(tws(mounted!.host)).toBe(root);
    expect(query(root, ".takeoff-fields")).toBe(fields);

    store.undo();
    expect(store.project!.fieldDefinitions.some((entry) => entry.id === "field_live")).toBe(false);
    expect(navMeta(root, "fields")).toBe(initial);
    expect(tws(mounted!.host)).toBe(root);
  });

  it("refreshes Nyckeltal meta after custom add/delete and undo/redo without remounting", () => {
    const project = makeWorkspaceProject();
    project.customSummaryCards = [];
    const root = mountDefinitioner(project, "cards");
    const cards = query(root, ".takeoff-cards");
    const initial = cardsMeta(project);
    expect(initial).toBe(
      t("takeoffWorkspace.definitions.cardsMeta", {
        builtIn: project.settings.summary.cards.length,
        custom: 0,
      }),
    );
    expect(navMeta(root, "cards")).toBe(initial);

    query<HTMLButtonElement>(root, ".tws-cards-add").click();
    const form = query<HTMLFormElement>(root, ".tws-cards-add-form");
    query<HTMLInputElement>(form, ".takeoff-custom-card-name").value = "Total rooms";
    const kind = query<HTMLSelectElement>(form, ".takeoff-custom-card-kind");
    kind.value = "spaces";
    kind.dispatchEvent(new Event("change"));
    query<HTMLButtonElement>(form, ".takeoff-custom-card-add").click();
    expect(store.project!.customSummaryCards).toHaveLength(1);
    const added = cardsMeta(store.project!);
    expect(navMeta(root, "cards")).toBe(added);
    expect(navMeta(root, "cards")).not.toBe(initial);
    expect(tws(mounted!.host)).toBe(root);
    expect(query(root, ".takeoff-cards")).toBe(cards);

    const deleteButton = query<HTMLButtonElement>(
      query(root, "[data-custom-card-id]"),
      "[data-custom-card-delete]",
    );
    deleteButton.click();
    const confirm = query(root, ".tws-cards-confirm");
    expect(confirm.hidden).toBe(false);
    query<HTMLButtonElement>(confirm, ".d-btn.is-danger").click();
    expect(store.project!.customSummaryCards).toHaveLength(0);
    expect(navMeta(root, "cards")).toBe(initial);
    expect(tws(mounted!.host)).toBe(root);

    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.project!.customSummaryCards).toHaveLength(1);
    expect(navMeta(root, "cards")).toBe(added);
    expect(tws(mounted!.host)).toBe(root);

    expect(store.canRedo).toBe(true);
    store.redo();
    expect(store.project!.customSummaryCards).toHaveLength(0);
    expect(navMeta(root, "cards")).toBe(initial);
    expect(tws(mounted!.host)).toBe(root);
  });
});
