// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { v5Search } from "../src/features/dialogHost";
import { clearScheduleCache } from "../src/features/schedules";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import { dialogSearch } from "../src/ui/settingsLayout";
import {
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const read = (path: string): string => readFileSync(resolve(__dirname, "..", path), "utf8");

let mounted: MountedWorkspace | null = null;

afterEach(() => {
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  clearScheduleCache();
});

function cssRule(css: string, selectorPattern: RegExp): string {
  const match = selectorPattern.exec(css);
  if (!match) throw new Error(`missing CSS rule ${selectorPattern}`);
  return match[1];
}

function expectUnifiedSearch(wrapper: HTMLElement, label: string): HTMLInputElement {
  expect(wrapper.matches(".d-search"), `${label} wrapper`).toBe(true);
  const inputs = wrapper.querySelectorAll<HTMLInputElement>("input");
  expect(inputs, `${label} single input`).toHaveLength(1);
  const input = inputs[0];
  expect(wrapper.querySelector(".d-search"), `${label} no nested wrapper`).toBeNull();
  expect(input.closest(".d-search"), `${label} closest wrapper`).toBe(wrapper);
  expect(wrapper.firstElementChild?.nextElementSibling, `${label} icon precedes input`).toBe(input);
  expect(wrapper.firstElementChild?.querySelector("svg"), `${label} leading icon`).toBeTruthy();
  return input;
}

describe("unified search control and focus ring (#751)", () => {
  it("lets the .d-search wrapper own the single border and focus ring for plain and .d-input inputs", () => {
    const css = read("src/styles/dialogControls.css");

    const searchWrap = cssRule(css, /\.d-search\s*\{([^}]*)\}/);
    expect(searchWrap).toContain("border: 1px solid var(--dialog-border);");
    expect(searchWrap).toContain("border-radius: var(--radius-control);");
    expect(searchWrap).toContain("background: var(--dialog-inset);");

    const focusWrap = cssRule(css, /\.d-search:focus-within\s*\{([^}]*)\}/);
    expect(focusWrap).toContain("border-color: var(--dialog-accent);");
    expect(focusWrap).toContain("box-shadow: 0 0 0 2px var(--dialog-accent-soft);");

    const inner = cssRule(css, /\.d-search input,\s*\.d-search \.d-input\s*\{([^}]*)\}/);
    expect(inner).toContain("border: 0;");
    expect(inner).toContain("border-radius: 0;");
    expect(inner).toContain("background: transparent;");
    expect(inner).toContain("outline: none;");
    expect(inner).toContain("box-shadow: none;");

    const innerFocus = cssRule(
      css,
      /\.d-search input:focus,\s*\.d-search input:focus-visible,\s*\.d-search \.d-input:focus,\s*\.d-search \.d-input:focus-visible\s*\{([^}]*)\}/,
    );
    expect(innerFocus).toContain("border: 0;");
    expect(innerFocus).toContain("outline: none;");
    expect(innerFocus).toContain("box-shadow: none;");

    // Plain .d-input controls keep their own border + soft ring outside search.
    const plainFocus = cssRule(
      css,
      /\.d-input:focus,\s*\.d-select:focus,\s*\.d-textarea:focus\s*\{([^}]*)\}/,
    );
    expect(plainFocus).toContain("border-color: var(--dialog-accent);");
    expect(plainFocus).toContain("box-shadow: 0 0 0 2px var(--dialog-accent-soft);");
    expect(css.indexOf(innerFocus)).toBeGreaterThan(css.indexOf(plainFocus));
    expect(css.indexOf(inner)).toBeGreaterThan(css.indexOf(plainFocus));
  });

  it("renders every workspace search with a leading icon as one .d-search wrapper", () => {
    const project = makeWorkspaceProject("project_search_audit");
    store.setProject(project, null);
    mounted = mountWorkspace();

    openTakeoffWorkspace();
    const schedules = panel(mounted.host, "schedules");
    const rowInput = expectUnifiedSearch(
      schedules.querySelector<HTMLElement>(".tws-sched-row-search")!,
      "row search",
    );
    expect(rowInput.matches(".d-input")).toBe(true);
    const railInput = expectUnifiedSearch(
      schedules.querySelector<HTMLElement>(".tws-sched-rail-search")!,
      "schedule rail search",
    );
    expect(railInput.matches(".d-input")).toBe(true);

    openTakeoffWorkspace({ view: "spaces" });
    const spaces = panel(mounted.host, "spaces");
    const spacesInput = expectUnifiedSearch(
      spaces.querySelector<HTMLElement>(".tws-spaces-search")!,
      "spaces rail search",
    );
    expect(spacesInput.matches(".d-input")).toBe(true);

    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    const definitions = panel(mounted.host, "definitions");
    expectUnifiedSearch(
      definitions.querySelector<HTMLElement>(".tws-field-search")!,
      "fields search",
    );

    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    expectUnifiedSearch(
      panel(mounted.host, "definitions").querySelector<HTMLElement>(".takeoff-object-search")!,
      "objects search",
    );

    for (const wrapper of document.querySelectorAll<HTMLElement>(".d-search")) {
      expect(
        wrapper.querySelectorAll("input"),
        "all .d-search controls have one input",
      ).toHaveLength(1);
    }
  });

  it("keeps the shared dialog search builders on the same .d-search surface", () => {
    for (const built of [
      dialogSearch("Search settings", "Search settings…"),
      v5Search("Search tools", "Search tools…"),
    ]) {
      const input = expectUnifiedSearch(built.element, "dialog search builder");
      expect(input).toBe(built.input);
      expect(input.matches(".d-input")).toBe(false);
    }
  });

  it("keeps the legacy text search panel as a single bordered wrapper", () => {
    const css = read("src/styles/markups.css");
    const field = cssRule(css, /\.search-field\s*\{([^}]*)\}/);
    expect(field).toContain("border: 1px solid var(--border);");
    const fieldFocus = cssRule(css, /\.search-field:focus-within\s*\{([^}]*)\}/);
    expect(fieldFocus).toContain("box-shadow:");
    const input = cssRule(css, /\.search-input\s*\{([^}]*)\}/);
    expect(input).toContain("border: 0;");
    expect(input).toContain("outline: 0;");
    expect(input).toContain("background: transparent;");
  });
});
