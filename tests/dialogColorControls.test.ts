// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

import { closeAllDialogs } from "../src/features/dialogHost";
import { openLineTypeDialog } from "../src/features/schematics";
import { openSetEditorDialog } from "../src/features/toolChest/ui/setEditor";
import { t } from "../src/i18n";
import { currentLayerColorDefaults, resetLayerColorDefaults } from "../src/io/layerDefaults";
import { createProject, defaultDocument } from "../src/model/layers";
import { DRAW_COLOR_PRESETS } from "../src/model/style";
import { TOOL_SET_COLORS } from "../src/model/toolChest";
import type { ToolSet } from "../src/model/types";
import { store } from "../src/state/store";
import { openPreferencesDialog } from "../src/ui/preferencesDialog";
import { cleanupL3, nextFrame } from "./helpers/dialogL3";
import { withTestPageIds } from "./helpers/pages";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject() {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function chooseRadio(root: ParentNode, value: string): HTMLInputElement {
  const input = root.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`);
  if (!input) throw new Error(`missing radio ${value}`);
  input.checked = true;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return input;
}

beforeEach(() => {
  localStorage.clear();
  resetLayerColorDefaults();
  store.setProject(makeProject(), null);
});

afterEach(() => {
  cleanupL3();
});

describe("dialog colour swatch controls", () => {
  it("edits selected line type colours with preset swatches, a custom picker and no hex text input", async () => {
    const project = store.project!;
    project.lineTypes = [
      { id: "line_a", name: "Cable tray", color: "#4cc9f0", widthPt: 2, style: "solid" },
      { id: "line_b", name: "Pipe", color: "#ff8800", widthPt: 1.5, style: "dashed" },
    ];
    store.clearHistory();
    const done = openLineTypeDialog();
    await nextFrame();
    const root = document.querySelector<HTMLElement>(".line-type-dialog-window")!;
    expect(root).not.toBeNull();
    const rows = [...root.querySelectorAll<HTMLElement>(".line-type-row")];
    expect(rows).toHaveLength(2);
    expect(rows[0]!.getAttribute("data-line-type-id")).toBe("line_a");

    const colourEditor = () => root.querySelector<HTMLElement>(".line-type-colour")!;
    for (const row of rows) {
      expect(row.querySelectorAll(".line-type-colour input[type=radio]")).toHaveLength(0);
      expect(row.querySelector(".line-type-color-code")?.textContent).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(rows[0]!.querySelector(".line-type-color-code")?.textContent).toBe("#4cc9f0");
    expect(rows[1]!.querySelector(".line-type-color-code")?.textContent).toBe("#ff8800");

    const radios = () => [
      ...colourEditor().querySelectorAll<HTMLInputElement>("input[type=radio]"),
    ];
    expect(radios()).toHaveLength(DRAW_COLOR_PRESETS.length);
    expect(colourEditor().querySelector('.d-color-field input[type="text"]')).toBeNull();
    expect(colourEditor().querySelector(".d-color-hex")?.textContent).toBe("#4cc9f0");
    expect(
      colourEditor().querySelector<HTMLButtonElement>(".color-pick")?.getAttribute("aria-label"),
    ).toBe(t("colour.pickFromCanvas"));

    const red = DRAW_COLOR_PRESETS.find((preset) => preset.id === "red")!;
    chooseRadio(colourEditor(), red.color);
    expect(colourEditor().querySelector(".d-color-hex")?.textContent).toBe(red.color);
    expect(
      colourEditor().querySelector<HTMLInputElement>('.d-color-field input[type="color"]')?.value,
    ).toBe(red.color);
    expect(rows[0]!.querySelector(".line-type-color-code")?.textContent).toBe(red.color);

    root.querySelectorAll<HTMLButtonElement>(".line-type-row .line-type-select")[1]!.click();
    expect(colourEditor().querySelector(".d-color-hex")?.textContent).toBe("#ff8800");
    expect(
      colourEditor().querySelector<HTMLInputElement>('.d-color-field input[type="color"]')?.value,
    ).toBe("#ff8800");
    const custom = colourEditor().querySelector<HTMLInputElement>(
      '.d-color-field input[type="color"]',
    )!;
    custom.value = "#123456";
    custom.dispatchEvent(new Event("input", { bubbles: true }));
    expect(colourEditor().querySelector(".d-color-hex")?.textContent).toBe("#123456");
    expect(radios().some((input) => input.checked)).toBe(false);
    expect(rows[1]!.querySelector(".line-type-color-code")?.textContent).toBe("#123456");

    root.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="apply"]')!.click();
    await done;
    expect(store.project!.lineTypes[0]!.color).toBe(red.color);
    expect(store.project!.lineTypes[1]!.color).toBe("#123456");
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.project!.lineTypes[0]!.color).toBe("#4cc9f0");
    expect(store.project!.lineTypes[1]!.color).toBe("#ff8800");
  });

  it("saves exact tool-set swatch colours and omits colour for the no-colour choice", async () => {
    const pending = openSetEditorDialog({
      home: "local",
      canChooseHome: false,
      projectAvailable: true,
    });
    await nextFrame();
    const root = document.querySelector<HTMLElement>(".toolchest-set-editor-window")!;
    const group = root.querySelector<HTMLElement>(".toolchest-set-colours")!;
    expect(group.getAttribute("role")).toBe("radiogroup");
    expect(group.getAttribute("aria-label")).toBe(t("toolChest.setColor"));
    const radios = [...group.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((radio) => radio.value)).toEqual(["", ...TOOL_SET_COLORS]);
    expect(radios[0]!.checked).toBe(true);
    expect(
      [...group.querySelectorAll(".d-color-choice-name")].map((node) => node.textContent),
    ).toEqual([
      t("toolChest.setColorNone"),
      t("toolChest.setColorName.red"),
      t("toolChest.setColorName.orange"),
      t("toolChest.setColorName.green"),
      t("toolChest.setColorName.blue"),
      t("toolChest.setColorName.violet"),
      t("toolChest.setColorName.pink"),
      t("toolChest.setColorName.teal"),
      t("toolChest.setColorName.darkOrange"),
    ]);

    chooseRadio(group, "#1971c2");
    const nameInput = root.querySelector<HTMLInputElement>('input[type="text"]')!;
    nameInput.value = "Site tools";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    root.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="save"]')!.click();
    const created = await pending;
    expect(created).toMatchObject({
      name: "Site tools",
      icon: "toolbox",
      color: "#1971c2",
      home: "local",
      tags: [],
    });
    await nextFrame();

    const existing: ToolSet = {
      id: "set_existing",
      name: "Existing",
      icon: "toolbox",
      color: "#2f9e44",
      tags: [],
      favorite: false,
      order: 0,
      revision: 1,
      updatedAt: NOW,
      tools: [],
    };
    const editing = openSetEditorDialog({
      set: existing,
      home: "local",
      canChooseHome: false,
      projectAvailable: true,
    });
    await nextFrame();
    const editRoot = document.querySelector<HTMLElement>(".toolchest-set-editor-window")!;
    expect(editRoot.querySelector<HTMLInputElement>('input[value="#2f9e44"]')?.checked).toBe(true);
    chooseRadio(editRoot, "");
    editRoot.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="save"]')!.click();
    const edited = await editing;
    expect(edited).not.toBeNull();
    expect(edited!.name).toBe("Existing");
    expect(edited!.color).toBeUndefined();
    expect(edited!.description).toBeUndefined();
  });

  it("aligns Preferences Lager fields with explicit labels, hex readouts and immediate save", async () => {
    openPreferencesDialog();
    await vi.waitFor(() => expect(document.querySelector(".preferences-window")).not.toBeNull());
    const root = document.querySelector<HTMLElement>(".preferences-window")!;
    root.querySelector<HTMLButtonElement>('.d-cat[data-section="layers"]')!.click();
    await nextFrame();
    const fields = [...root.querySelectorAll<HTMLElement>(".d-color-field")];
    expect(fields).toHaveLength(2);
    const ids = fields.map(
      (field) => field.querySelector<HTMLInputElement>('input[type="color"]')!.id,
    );
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(2);
    for (const field of fields) {
      const input = field.querySelector<HTMLInputElement>('input[type="color"]')!;
      const label = field.querySelector<HTMLLabelElement>("label")!;
      expect(label.htmlFor).toBe(input.id);
      expect(label.querySelector("input, button")).toBeNull();
      expect(field.querySelector(".color-pick")).not.toBeNull();
      expect(field.querySelector(".d-color-hex")?.textContent).toBe(input.value);
    }

    const measure = fields[0]!.querySelector<HTMLInputElement>('input[type="color"]')!;
    measure.value = "#123456";
    measure.dispatchEvent(new Event("change", { bubbles: true }));
    expect(fields[0]!.querySelector(".d-color-hex")?.textContent).toBe("#123456");
    expect(currentLayerColorDefaults().measure).toBe("#123456");

    const buttonByText = (text: string) =>
      [...root.querySelectorAll<HTMLButtonElement>("button")].find(
        (button) => button.textContent?.trim() === text,
      )!;
    buttonByText(t("preferences.layers.signalRed")).click();
    expect(
      fields.map((field) => field.querySelector<HTMLInputElement>('input[type="color"]')!.value),
    ).toEqual(["#f70808", "#f70808"]);
    expect(fields.map((field) => field.querySelector(".d-color-hex")?.textContent)).toEqual([
      "#f70808",
      "#f70808",
    ]);
    expect(currentLayerColorDefaults()).toMatchObject({ measure: "#f70808", draw: "#f70808" });

    const draw = fields[1]!.querySelector<HTMLInputElement>('input[type="color"]')!;
    draw.value = "#654321";
    draw.dispatchEvent(new Event("change", { bubbles: true }));
    expect(currentLayerColorDefaults()).toMatchObject({ draw: "#654321" });
    buttonByText(t("preferences.layers.reset")).click();
    expect(currentLayerColorDefaults()).toMatchObject({ measure: "#f70808", draw: "#f2a93b" });
    expect(fields.map((field) => field.querySelector(".d-color-hex")?.textContent)).toEqual([
      "#f70808",
      "#f2a93b",
    ]);
    closeAllDialogs();
  });
});
