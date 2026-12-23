// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

import { closeAllDialogs } from "../src/features/dialogHost";
import { setLanguagePreference, t } from "../src/i18n";
import en from "../src/i18n/locales/en.json";
import sv from "../src/i18n/locales/sv.json";
import type { MessageKey } from "../src/i18n";
import { createProject, defaultDocument } from "../src/model/layers";
import { store } from "../src/state/store";
import { openSettingsDialog } from "../src/ui/settingsDialog";
import { withTestPageIds } from "./helpers/pages";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const NEW_KEYS: MessageKey[] = [
  "settings.reportTitleNote",
  "settings.propertyNote",
  "settings.clientNote",
  "settings.projectNumberNote",
  "settings.revisionNote",
  "settings.preparedByNote",
  "settings.reportDateNote",
  "settings.notesPlaceholder",
  "settings.notesHint",
  "settings.lengthNote",
  "settings.areaNote",
  "settings.labelSizeNote",
  "settings.displayNote",
  "settings.showGridNote",
  "settings.showScaleNote",
  "settings.snapNote",
  "settings.snapDistanceNote",
];

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function panelRoot(): HTMLElement {
  const root = document.querySelector<HTMLElement>(".project-settings-window");
  if (!root) throw new Error("Project settings dialog did not open");
  return root;
}

async function openPanel(
  category: "project" | "report" | "measurements" | "display",
): Promise<HTMLElement> {
  openSettingsDialog();
  await nextFrame();
  const root = panelRoot();
  if (category !== "project") {
    root.querySelector<HTMLButtonElement>(`.d-cat[data-section="${category}"]`)!.click();
    await nextFrame();
  }
  const panel = root.querySelector<HTMLElement>(`[data-settings-panel="${category}"]`);
  if (!panel) throw new Error(`Missing ${category} panel`);
  return panel;
}

function settingRow(panel: HTMLElement, title: string): HTMLElement {
  const row = [...panel.querySelectorAll<HTMLElement>(".settings-row, .settings-check-row")].find(
    (entry) => entry.querySelector(".d-row-title")?.textContent === title,
  );
  if (!row) throw new Error(`Missing setting row ${title}`);
  return row;
}

function fieldByLabel(panel: HTMLElement, label: string): HTMLElement {
  const field = [...panel.querySelectorAll<HTMLElement>(".d-field")].find(
    (entry) => entry.querySelector(".d-label")?.textContent === label,
  );
  if (!field) throw new Error(`Missing field ${label}`);
  return field;
}

beforeEach(async () => {
  await setLanguagePreference("en");
  store.setProject(withTestPageIds(createProject(defaultDocument("Plan.pdf", 1))), null);
});

afterEach(async () => {
  await setLanguagePreference("en");
  closeAllDialogs();
  store.closeProject();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (!child.classList.contains("toast-stack")) child.remove();
  }
});

describe("Project settings helper descriptions (#658)", () => {
  it("describes every report metadata field and fixes the notes limits", async () => {
    const project = store.project!;
    project.metadata.reportTitle = "Revision A";
    project.metadata.notes = "Existing note";
    const panel = await openPanel("report");

    const helpers: Array<[string, MessageKey]> = [
      ["report.meta.reportTitle", "settings.reportTitleNote"],
      ["report.meta.property", "settings.propertyNote"],
      ["report.meta.client", "settings.clientNote"],
      ["report.meta.projectNumber", "settings.projectNumberNote"],
      ["report.meta.revision", "settings.revisionNote"],
      ["report.meta.preparedBy", "settings.preparedByNote"],
      ["report.meta.date", "settings.reportDateNote"],
    ];
    for (const [labelKey, helpKey] of helpers) {
      const row = settingRow(panel, t(labelKey as MessageKey));
      expect(row.querySelector(".d-row-help")?.textContent).toBe(t(helpKey));
    }

    const notes = panel.querySelector<HTMLTextAreaElement>("textarea.d-textarea")!;
    expect(notes.value).toBe("Existing note");
    expect(notes.maxLength).toBe(2000);
    expect(notes.placeholder).toBe(t("settings.notesPlaceholder"));
    const notesField = notes.closest<HTMLElement>(".d-field")!;
    expect(notesField.querySelector(".d-hint")?.textContent).toBe(t("settings.notesHint"));

    const titleInput = settingRow(panel, t("report.meta.reportTitle")).querySelector("input")!;
    titleInput.value = "Revision B";
    titleInput.dispatchEvent(new Event("change"));
    expect(store.project!.metadata.reportTitle).toBe("Revision B");

    notes.value = "Updated note";
    notes.dispatchEvent(new Event("change"));
    expect(store.project!.metadata.notes).toBe("Updated note");
  });

  it("explains units, label size and the display controls", async () => {
    const measurements = await openPanel("measurements");
    expect(
      settingRow(measurements, t("settings.length")).querySelector(".d-row-help")?.textContent,
    ).toBe(t("settings.lengthNote"));
    expect(
      settingRow(measurements, t("settings.area")).querySelector(".d-row-help")?.textContent,
    ).toBe(t("settings.areaNote"));
    expect(
      fieldByLabel(measurements, t("settings.labelSize")).querySelector(".d-hint")?.textContent,
    ).toBe(t("settings.labelSizeNote"));
    expect(measurements.textContent).toContain(t("settings.smartLengthNote"));
    expect(measurements.textContent).toContain(t("settings.compactAreaNote"));

    closeAllDialogs();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());

    const display = await openPanel("display");
    expect(display.querySelector(".settings-section .settings-note")?.textContent).toBe(
      t("settings.displayNote"),
    );
    const checks: Array<[string, MessageKey]> = [
      ["settings.showGrid", "settings.showGridNote"],
      ["settings.showScale", "settings.showScaleNote"],
      ["settings.snap", "settings.snapNote"],
    ];
    for (const [labelKey, helpKey] of checks) {
      const row = settingRow(display, t(labelKey as MessageKey));
      expect(row.querySelector(".d-row-help")?.textContent).toBe(t(helpKey));
    }
    expect(
      fieldByLabel(display, t("settings.snapDistance")).querySelector(".d-hint")?.textContent,
    ).toBe(t("settings.snapDistanceNote"));

    const grid = settingRow(display, t("settings.showGrid")).querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    )!;
    grid.checked = false;
    grid.dispatchEvent(new Event("change"));
    expect(store.project!.settings.showGrid).toBe(false);
  });

  it("explains the project name and keeps the accurate file-name note", async () => {
    const panel = await openPanel("project");
    const row = settingRow(panel, t("settings.projectName"));
    expect(row.querySelector(".d-row-help")?.textContent).toBe(t("settings.projectNote"));
    expect(t("settings.projectNote")).toContain("window title");
    expect(panel.querySelector(".settings-section > .settings-note")?.textContent).toBe(
      t("settings.fileNameNote"),
    );

    const input = row.querySelector<HTMLInputElement>("input")!;
    input.value = "Renamed project";
    input.dispatchEvent(new Event("change"));
    expect(store.project!.name).toBe("Renamed project");
  });

  it("provides Swedish and English helper text for every new key", async () => {
    for (const key of NEW_KEYS) {
      expect(en[key]?.trim(), `en ${key}`).toBeTruthy();
      expect(sv[key]?.trim(), `sv ${key}`).toBeTruthy();
    }
    await setLanguagePreference("sv");
    try {
      const panel = await openPanel("display");
      expect(panel.querySelector(".settings-section .settings-note")?.textContent).toBe(
        sv["settings.displayNote"],
      );
      expect(
        settingRow(panel, sv["settings.showGrid"]).querySelector(".d-row-help")?.textContent,
      ).toBe(sv["settings.showGridNote"]);
    } finally {
      await setLanguagePreference("en");
    }
  });
});
