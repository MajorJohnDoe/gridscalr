// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLayer, createProject, defaultDocument } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { store, type ToolId } from "../src/state/store";
import { setLanguagePreference } from "../src/i18n";
import { attachMeasurementFlyout } from "../src/ui/toolFlyouts";
import { resetFamilyToolMemory } from "../src/ui/toolDefs";
import { renderMeasurementPanel } from "../src/features/measurementFlyout";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
}

function measureButton(tool: ToolId): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  document.body.append(button);
  attachMeasurementFlyout(button, tool);
  return button;
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    '[role="dialog"][aria-label="New measurement options"]',
  );
}

function field<T extends HTMLElement>(label: string): T {
  const control = document.querySelector<T>(`[aria-label="${label}"]`);
  if (!control) throw new Error(`Expected the ${label} control.`);
  return control;
}

function optionValues(select: HTMLSelectElement): string[] {
  return [...select.options].map((entry) => entry.value);
}

function shapeGroup(): HTMLElement {
  const group = document.querySelector<HTMLElement>('[role="radiogroup"][aria-label="Area shape"]');
  if (!group) throw new Error("Expected the area shape radio group.");
  return group;
}

function shapeOptions(): HTMLButtonElement[] {
  return [...shapeGroup().querySelectorAll<HTMLButtonElement>('[role="radio"]')];
}

function shapeOption(name: string): HTMLButtonElement {
  const option = shapeOptions().find((entry) => entry.textContent === name);
  if (!option) throw new Error(`Expected the ${name} shape option.`);
  return option;
}

beforeEach(() => {
  resetFamilyToolMemory();
  store.setProject(makeProject(), null);
  store.ui.activeTool = "select";
});

afterEach(() => {
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  document.body.replaceChildren();
  store.project = null;
  store.readOnly = false;
});

describe("measurement tool flyout", () => {
  it("opens on a normal left click and selects the rail member", () => {
    const button = measureButton("length");
    button.click();

    expect(store.ui.activeTool).toBe("length");
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const panel = dialog();
    expect(panel).not.toBeNull();
    expect(panel?.getAttribute("aria-modal")).toBeNull();
    expect(panel?.textContent).toContain("New measurement");
    expect(document.querySelector(".measure-options")).toBeNull();
  });

  it("still opens on a long press and on a right click", () => {
    vi.useFakeTimers();
    const button = measureButton("count");
    button.dispatchEvent(new MouseEvent("pointerdown", { button: 0, bubbles: true }));
    vi.advanceTimersByTime(320);
    expect(dialog()).not.toBeNull();
    button.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    vi.useRealTimers();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(dialog()).toBeNull();

    button.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    expect(dialog()).not.toBeNull();
  });

  it("keeps the active family member marked and selects another member", () => {
    const button = measureButton("radius");
    button.click();

    const arc = () => {
      const member = [...(dialog()?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])].find(
        (entry) => entry.textContent?.includes("Arc"),
      );
      if (!member) throw new Error("Expected the Arc member.");
      return member;
    };
    expect(arc().getAttribute("aria-checked")).toBe("false");

    arc().click();
    expect(store.ui.activeTool).toBe("arc");
    expect(dialog()).toBeNull();

    button.click();
    expect(arc().getAttribute("aria-checked")).toBe("true");
  });

  it("applies category, room, area shape and area mode to the next object", () => {
    const project = store.project;
    if (!project) throw new Error("Expected a project.");
    measureButton("area").click();

    const category = field<HTMLSelectElement>("Category");
    const nextCategory = project.categories[1];
    category.value = nextCategory.id;
    category.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.ui.measureCategoryId).toBe(nextCategory.id);

    const room = field<HTMLInputElement>("Room for new measurements");
    room.value = "Room 204";
    room.dispatchEvent(new Event("input", { bubbles: true }));
    expect(store.ui.measureRoom).toBe("Room 204");

    shapeOption("Ellipse").click();
    expect(store.ui.measureAreaShape).toBe("ellipse");

    const mode = field<HTMLSelectElement>("Area mode");
    mode.value = "subtract";
    mode.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.ui.measureAreaMode).toBe("subtract");
  });

  it("applies count type, pieces, presets and saves a preset as one undo step", () => {
    measureButton("count").click();

    const type = field<HTMLSelectElement>("Object type");
    type.value = "door";
    type.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.ui.measureCountType).toBe("door");

    const pieces = field<HTMLInputElement>("Pieces per new count");
    pieces.value = "3";
    pieces.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.ui.measureCountQuantity).toBe(3);

    const save = [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.textContent === "Save preset",
    );
    if (!save) throw new Error("Expected Save preset.");
    save.click();
    expect(store.project?.countPresets).toHaveLength(1);

    store.undo();
    expect(store.project?.countPresets).toHaveLength(0);
  });

  it("lists only page-scoped visible and unlocked measurement layers", () => {
    const project = store.project;
    if (!project) throw new Error("Expected a project.");
    const pageId = pageIdFor(1);
    const hidden = createLayer("measure", "Hidden layer", undefined, pageId);
    hidden.visible = false;
    const locked = createLayer("measure", "Locked layer", undefined, pageId);
    locked.locked = true;
    const otherPage = createLayer("measure", "Other page layer", undefined, pageIdFor(2));
    const draw = createLayer("draw", "Draw layer", undefined, pageId);
    project.layers.push(hidden, locked, otherPage, draw);

    measureButton("length").click();
    const target = field<HTMLSelectElement>("Target layer");
    const values = optionValues(target);

    expect(values).not.toContain(hidden.id);
    expect(values).not.toContain(locked.id);
    expect(values).not.toContain(otherPage.id);
    expect(values).not.toContain(draw.id);
    expect(values).toContain(project.activeLayerId);
  });

  it("refuses to open in a view-only session and renders no editable controls", () => {
    const button = measureButton("length");
    store.readOnly = true;
    button.click();
    expect(dialog()).toBeNull();

    const panel = document.createElement("div");
    renderMeasurementPanel(panel, {
      tool: "length",
      rerender: () => undefined,
    });
    expect(panel.textContent).toContain("read-only");
    expect(panel.querySelector("select, input, button")).toBeNull();
  });

  it("focuses the first setting, closes on Escape and returns focus to the anchor", () => {
    const button = measureButton("length");
    button.click();
    expect(document.activeElement).toBe(field("Category"));

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("removes the old New measurement popover surface", () => {
    const root = resolve(__dirname, "..");
    expect(existsSync(resolve(root, "src/ui/measureOptions.ts"))).toBe(false);
    const contextBar = readFileSync(resolve(root, "src/ui/contextBar.ts"), "utf8");
    expect(contextBar).not.toContain("./measureOptions");
    expect(contextBar).not.toContain("area-mode-toggle");
  });
});

describe("measurement flyout template order (#513)", () => {
  function precedes(earlier: HTMLElement, later: HTMLElement): void {
    // DOCUMENT_POSITION_FOLLOWING (4): `later` follows `earlier` in the panel.
    expect(earlier.compareDocumentPosition(later) & 4).not.toBe(0);
  }

  it("puts the shape form first, then category and room, then area mode and target layer", () => {
    measureButton("area").click();

    const shape = shapeGroup();
    const category = field<HTMLElement>("Category");
    const room = field<HTMLElement>("Room for new measurements");
    const mode = field<HTMLElement>("Area mode");
    const layer = field<HTMLElement>("Target layer");

    precedes(shape, category);
    precedes(category, room);
    precedes(room, mode);
    precedes(mode, layer);
    // The visible zone heading leads the shape rows.
    const panel = dialog();
    if (!panel) throw new Error("Expected the measurement flyout.");
    expect(panel.textContent?.indexOf("Shape")).toBeLessThan(
      panel.textContent?.indexOf("Polygon") ?? -1,
    );
    // No colour zone: the target layer governs new measurements.
    expect(panel.querySelector(".tool-fill-swatches")).toBeNull();
  });

  it("focuses the selected shape first, and the choice stays sticky across a rerender", () => {
    measureButton("area").click();
    expect(document.activeElement).toBe(shapeOption("Polygon"));

    shapeOption("Ellipse").click();
    expect(store.ui.measureAreaShape).toBe("ellipse");

    // Changing the category rerenders the whole panel; the sticky shape and
    // its check survive, and the flyout stays open.
    const project = store.project;
    if (!project) throw new Error("Expected a project.");
    const category = field<HTMLSelectElement>("Category");
    category.value = project.categories[1].id;
    category.dispatchEvent(new Event("change", { bubbles: true }));

    expect(store.ui.measureAreaShape).toBe("ellipse");
    expect(shapeOption("Ellipse").getAttribute("aria-checked")).toBe("true");
    expect(shapeOption("Ellipse").querySelector(".tool-variant-check svg")).not.toBeNull();
    expect(shapeOption("Ellipse").lastElementChild?.classList.contains("tool-variant-check")).toBe(
      true,
    );
    expect(dialog()).not.toBeNull();
  });

  it("focuses the sticky shape on open, so Enter/Space keep it rather than applying Polygon (#513)", () => {
    // Regression: the first shape row (Polygon) used to take initial focus
    // even when Rectangle/Ellipse was the sticky choice, so Enter/Space
    // silently overrode the sticky shape.
    for (const entry of [
      { shape: "rectangle", label: "Rectangle" },
      { shape: "ellipse", label: "Ellipse" },
    ] as const) {
      store.setMeasureAreaShape(entry.shape);
      measureButton("area").click();

      expect(document.activeElement).toBe(shapeOption(entry.label));
      expect(shapeOption(entry.label).getAttribute("aria-checked")).toBe("true");
      expect(shapeOption(entry.label).tabIndex).toBe(0);

      shapeGroup().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      expect(store.ui.measureAreaShape).toBe(entry.shape);
      expect(document.activeElement).toBe(shapeOption(entry.label));

      shapeGroup().dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
      expect(store.ui.measureAreaShape).toBe(entry.shape);
      expect(document.activeElement).toBe(shapeOption(entry.label));

      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      expect(dialog()).toBeNull();
    }
  });
});

describe("measurement flyout area shape", () => {
  it("renders three icon rows in a named radio group instead of a dropdown", () => {
    measureButton("area").click();

    expect(document.querySelector('select[aria-label="Area shape"]')).toBeNull();
    const group = shapeGroup();
    expect(group.getAttribute("role")).toBe("radiogroup");

    const rows = shapeOptions();
    expect(rows.map((row) => row.textContent)).toEqual(["Polygon", "Rectangle", "Ellipse"]);
    for (const row of rows) {
      expect(row.querySelector(".tool-variant-icon svg")).not.toBeNull();
      expect(row.querySelector(".tool-variant-label")?.textContent).toBeTruthy();
    }

    expect(shapeOption("Polygon").getAttribute("aria-checked")).toBe("true");
    expect(shapeOption("Polygon").classList.contains("is-selected")).toBe(true);
    expect(shapeOption("Polygon").querySelector(".tool-variant-check svg")).not.toBeNull();
    for (const name of ["Rectangle", "Ellipse"]) {
      expect(shapeOption(name).getAttribute("aria-checked")).toBe("false");
      expect(shapeOption(name).classList.contains("is-selected")).toBe(false);
    }
  });

  it("applies a clicked shape, marks the row and keeps one tab stop", () => {
    measureButton("area").click();

    shapeOption("Rectangle").click();

    expect(store.ui.measureAreaShape).toBe("rectangle");
    expect(shapeOption("Rectangle").getAttribute("aria-checked")).toBe("true");
    expect(shapeOption("Ellipse").getAttribute("aria-checked")).toBe("false");
    expect(shapeOption("Rectangle").tabIndex).toBe(0);
    expect(shapeOption("Polygon").tabIndex).toBe(-1);
    expect(shapeOption("Ellipse").tabIndex).toBe(-1);
    // The rest of the panel is untouched and the choice applies to the next object.
    expect(field<HTMLSelectElement>("Area mode")).not.toBeNull();
    expect(dialog()).not.toBeNull();
  });

  it("moves and applies the shape from the keyboard and keeps focus in the flyout", () => {
    measureButton("area").click();
    shapeOption("Polygon").focus();
    expect(document.activeElement).toBe(shapeOption("Polygon"));

    shapeGroup().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(store.ui.measureAreaShape).toBe("rectangle");
    expect(document.activeElement).toBe(shapeOption("Rectangle"));
    expect(shapeOption("Rectangle").getAttribute("aria-checked")).toBe("true");

    shapeOption("Ellipse").focus();
    shapeGroup().dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    expect(store.ui.measureAreaShape).toBe("ellipse");
    expect(document.activeElement).toBe(shapeOption("Ellipse"));

    shapeOption("Polygon").focus();
    shapeGroup().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(store.ui.measureAreaShape).toBe("polygon");
    expect(document.activeElement?.closest(".tool-flyout")).not.toBeNull();
  });

  it("names the group and its options in Swedish", async () => {
    await setLanguagePreference("sv");
    try {
      const panel = document.createElement("div");
      renderMeasurementPanel(panel, { tool: "area", rerender: () => undefined });
      const group = panel.querySelector<HTMLElement>('[role="radiogroup"][aria-label="Areaform"]');
      expect(group).not.toBeNull();
      expect(
        [...(group?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])].map(
          (row) => row.textContent,
        ),
      ).toEqual(["Polygon", "Rektangel", "Ellips"]);
    } finally {
      await setLanguagePreference("en");
    }
  });
});
