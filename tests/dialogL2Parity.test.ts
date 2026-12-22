// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

import { closeAllDialogs } from "../src/features/dialogHost";
import { openTakeoffDialog } from "../src/features/takeoffDialog";
import { openTakeoffSettingsDialog } from "../src/features/takeoffSettings";
import { openPreferencesDialog } from "../src/ui/preferencesDialog";
import { openSettingsDialog } from "../src/ui/settingsDialog";
import { store } from "../src/state/store";
import { createProject, defaultDocument } from "../src/model/layers";
import { withTestPageIds } from "./helpers/pages";
import { unmountQuantities } from "../src/features/quantities";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const LEGACY_SHELL =
  ".dialog-nav, .dialog-tab, .modal-header, .modal-body, .modal-footer, .takeoff-dialog-tab";
const LEGACY_CONTROLS = `.btn, .input, .select, .field, .field-label, .icon-btn, .check-row, ${LEGACY_SHELL}`;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function keydown(target: Element, key: string): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function expectV5Window(
  root: HTMLElement,
  options: {
    className: string;
    classes: string[];
    navClass: string;
    tabs: number;
    legacySelector?: string;
  },
): void {
  expect(root.classList.contains("dlg")).toBe(true);
  for (const name of options.classes) expect(root.classList.contains(name), name).toBe(true);
  expect(root.classList.contains(options.className)).toBe(true);
  expect(root.getAttribute("role")).toBe("dialog");
  expect(root.getAttribute("aria-modal")).toBe("false");
  expect(root.querySelector(".modal")).toBeNull();
  expect(root.querySelectorAll(options.legacySelector ?? LEGACY_CONTROLS)).toHaveLength(0);
  const tablist = root.querySelector<HTMLElement>('[role="tablist"]');
  expect(tablist?.classList.contains(options.navClass)).toBe(true);
  expect(tablist?.getAttribute("aria-label")).toBeTruthy();
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  expect(tabs).toHaveLength(options.tabs);
  expect(tabs.filter((tab) => tab.getAttribute("aria-selected") === "true")).toHaveLength(1);
  expect(root.querySelectorAll('[role="tabpanel"]')).toHaveLength(options.tabs);
  expect(root.querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(1);
  expect(root.querySelector(".dlg-titles h2")?.textContent).toBeTruthy();
  expect(root.querySelector(".dlg-close")?.getAttribute("aria-label")).toBe("Close");
  expect(root.querySelector(".dlg-foot .d-btn")?.textContent?.trim()).toBe("Close");
}

beforeEach(() => {
  store.setProject(withTestPageIds(createProject(defaultDocument("Plan.pdf", 1))), null);
});

afterEach(() => {
  closeAllDialogs();
  unmountQuantities();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (!child.classList.contains("toast-stack")) child.remove();
  }
  store.closeProject();
});

describe("L2 V5 dialog parity (#649)", () => {
  it("opens the Mängd workspace as a 1080×700 V5 window with six top tabs", async () => {
    void openTakeoffDialog();
    await nextFrame();
    const root = document.querySelector<HTMLElement>(".takeoff-dialog-window");
    if (!root) throw new Error("Mängd dialog did not open");
    expectV5Window(root, {
      className: "takeoff-dialog-window",
      classes: ["a-workspace", "a-1080", "h-workspace"],
      navClass: "dlg-tabs",
      tabs: 6,
      // The overview embeds the shared summary-card and quantity components;
      // their legacy control classes are mapped to V5 tokens by takeoffDialog.css.
      legacySelector: LEGACY_SHELL,
    });
    expect(root.querySelector(".d-side-nav")).toBeNull();
    expect(root.querySelector(".takeoff-dialog-overview")).toBeTruthy();
  });

  it("opens Takeoff settings as a 1000×640 V5 window with four top tabs and counts", async () => {
    void openTakeoffSettingsDialog();
    await nextFrame();
    const root = document.querySelector<HTMLElement>(".takeoff-settings-window");
    if (!root) throw new Error("Takeoff settings dialog did not open");
    expectV5Window(root, {
      className: "takeoff-settings-window",
      classes: ["a-settings", "h-settings"],
      navClass: "dlg-tabs",
      tabs: 4,
    });
    expect(root.querySelector(".d-side-nav")).toBeNull();
    expect(root.querySelectorAll(".dlg-tab .dlg-count")).toHaveLength(4);
    expect(root.querySelector(".takeoff-objects")).toBeTruthy();
  });

  it("opens Project settings with a five-category side rail and footer actions", async () => {
    openSettingsDialog();
    await nextFrame();
    const root = document.querySelector<HTMLElement>(".project-settings-window");
    if (!root) throw new Error("Project settings dialog did not open");
    expectV5Window(root, {
      className: "project-settings-window",
      classes: ["a-settings", "h-settings"],
      navClass: "d-side-nav",
      tabs: 5,
    });
    expect(root.querySelector(".dlg-tabs")).toBeNull();
    const nav = root.querySelector(".d-side-nav")!;
    expect(nav.getAttribute("aria-orientation")).toBe("vertical");
    expect(root.querySelectorAll(".d-cat")).toHaveLength(5);
    expect(root.querySelector(".project-section, .settings-section")).toBeTruthy();
  });

  it("opens Preferences with a six-category side rail and keeps the Data search", async () => {
    openPreferencesDialog();
    await vi.waitFor(() => {
      expect(document.querySelector(".preferences-window")).toBeTruthy();
    });
    const root = document.querySelector<HTMLElement>(".preferences-window")!;
    expectV5Window(root, {
      className: "preferences-window",
      classes: ["a-settings", "h-settings"],
      navClass: "d-side-nav",
      tabs: 6,
    });
    expect(root.querySelector(".dlg-tabs")).toBeNull();
    expect(root.querySelectorAll(".d-cat")).toHaveLength(6);
    const dataTab = root.querySelector<HTMLButtonElement>('.d-cat[data-section="data"]')!;
    dataTab.click();
    await nextFrame();
    expect(dataTab.getAttribute("aria-selected")).toBe("true");
    expect(root.querySelector(".settings-data-search input")).toBeTruthy();
    expect(root.querySelector(".settings-section h3")?.textContent).toBeTruthy();
  });

  it("moves roving focus with arrows and Home/End in the migrated tab strips", async () => {
    void openTakeoffSettingsDialog();
    await nextFrame();
    const root = document.querySelector<HTMLElement>(".takeoff-settings-window")!;
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')];
    tabs[0].focus();
    keydown(tabs[0], "ArrowRight");
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    expect(tabs[1].tabIndex).toBe(0);
    expect(tabs[0].tabIndex).toBe(-1);
    expect(document.activeElement).toBe(tabs[1]);
    expect(root.querySelector<HTMLElement>('[data-tab-panel="fields"]')?.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>('[data-tab-panel="objects"]')?.hidden).toBe(true);
    keydown(tabs[1], "End");
    expect(tabs[3].getAttribute("aria-selected")).toBe("true");
    keydown(tabs[3], "Home");
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tabs[0]);
    closeAllDialogs();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
    openSettingsDialog();
    const settings = document.querySelector<HTMLElement>(".project-settings-window")!;
    const cats = [...settings.querySelectorAll<HTMLButtonElement>('.d-cat[role="tab"]')];
    cats[0].focus();
    keydown(cats[0], "ArrowDown");
    expect(cats[1].getAttribute("aria-selected")).toBe("true");
    expect(settings.querySelector<HTMLElement>('[data-settings-panel="report"]')?.hidden).toBe(
      false,
    );
    expect(settings.querySelector<HTMLElement>('[data-settings-panel="project"]')?.hidden).toBe(
      true,
    );
  });

  it("derives Takeoff settings counts live across edits, delete/duplicate and undo/redo", async () => {
    const project = store.project!;
    project.schedules.push({
      id: "sched_live",
      name: "Wall table",
      source: "measurements",
      rowMode: "items",
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c2", field: "value", visible: true, format: "unit" },
      ],
      filters: {},
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    store.clearHistory();
    void openTakeoffSettingsDialog();
    await nextFrame();
    const root = document.querySelector<HTMLElement>(".takeoff-settings-window")!;
    const count = (section: string) =>
      root.querySelector(`[data-section="${section}"] .dlg-count`)?.textContent;
    const initial = {
      objects: project.categories.length + project.countTypes.length,
      fields: project.fieldDefinitions.length,
      tables: project.schedules.length,
      cards: 4 + (project.customSummaryCards?.length ?? 0),
    };
    expect(count("objects")).toBe(String(initial.objects));
    expect(count("fields")).toBe(String(initial.fields));
    expect(count("tables")).toBe(String(initial.tables));
    expect(count("cards")).toBe(String(initial.cards));

    const addName = root.querySelector<HTMLInputElement>(".takeoff-object-add .d-input")!;
    addName.value = "Lobby";
    root.querySelector<HTMLButtonElement>(".takeoff-object-add .d-btn.is-primary")!.click();
    expect(count("objects")).toBe(String(initial.objects + 1));
    store.undo();
    expect(count("objects")).toBe(String(initial.objects));

    // A nested editor writes through the same project store.
    store.mutate((current) => {
      current.fieldDefinitions.push({
        id: "field_live",
        key: "live",
        label: "Live field",
        type: "text",
        scope: "measurement",
        order: 0,
      });
    }, "change");
    expect(count("fields")).toBe(String(initial.fields + 1));
    store.undo();
    expect(count("fields")).toBe(String(initial.fields));

    root.querySelector<HTMLButtonElement>('[data-section="tables"]')!.click();
    root
      .querySelector<HTMLButtonElement>(
        ".takeoff-table-row .takeoff-table-actions .d-btn.is-ghost",
      )!
      .click();
    expect(count("tables")).toBe(String(initial.tables + 1));
    store.undo();
    expect(count("tables")).toBe(String(initial.tables));
    store.redo();
    expect(count("tables")).toBe(String(initial.tables + 1));

    root.querySelector<HTMLButtonElement>('[data-section="cards"]')!.click();
    const kind = root.querySelector<HTMLSelectElement>(".takeoff-custom-card-kind")!;
    kind.value = "spaces";
    kind.dispatchEvent(new Event("change"));
    const nameInput = root.querySelector<HTMLInputElement>(".takeoff-custom-card-name")!;
    nameInput.value = "Total rooms";
    root.querySelector<HTMLButtonElement>(".takeoff-custom-card-add")!.click();
    expect(count("cards")).toBe(String(initial.cards + 1));
    const deletes = root.querySelectorAll<HTMLButtonElement>(".takeoff-custom-card-delete");
    deletes[deletes.length - 1]!.click();
    root
      .querySelector<HTMLButtonElement>(".takeoff-custom-cards .inline-confirm .d-btn.is-danger")!
      .click();
    expect(count("cards")).toBe(String(initial.cards));
  });

  it("renders V5 check rows, side-rail labels and wrapping Objects search", async () => {
    openSettingsDialog();
    await nextFrame();
    const settings = document.querySelector<HTMLElement>(".project-settings-window")!;
    expect(settings.querySelector(".d-side-rail .d-side-label")?.textContent).toBe("The project");
    settings.querySelector<HTMLButtonElement>('[data-section="measurements"]')!.click();
    const measurementRows = [...settings.querySelectorAll<HTMLLabelElement>(".settings-check-row")];
    expect(measurementRows.length).toBeGreaterThanOrEqual(2);
    for (const row of measurementRows) {
      expect(row.classList.contains("d-check")).toBe(true);
      expect(
        row.querySelector<HTMLInputElement>('input[type="checkbox"]')?.closest(".d-check"),
      ).toBe(row);
    }

    closeAllDialogs();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
    openPreferencesDialog();
    await vi.waitFor(() => expect(document.querySelector(".preferences-window")).toBeTruthy());
    const preferences = document.querySelector<HTMLElement>(".preferences-window")!;
    expect(preferences.querySelector(".d-side-rail .d-side-label")?.textContent).toBe("Categories");
    preferences.querySelector<HTMLButtonElement>('[data-section="diagnostics"]')!.click();
    const diagnosticsRow = preferences.querySelector<HTMLLabelElement>(".settings-check-row")!;
    expect(diagnosticsRow.classList.contains("d-check")).toBe(true);
    expect(diagnosticsRow.querySelector('input[type="checkbox"]')).toBeTruthy();

    closeAllDialogs();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
    void openTakeoffSettingsDialog();
    await nextFrame();
    const search = document.querySelector<HTMLElement>(".takeoff-object-search")!;
    expect(search.classList.contains("d-search")).toBe(true);
    expect(search.querySelector("input")).toBeTruthy();
    expect(document.querySelector("input.takeoff-object-search")).toBeNull();
  });
});
