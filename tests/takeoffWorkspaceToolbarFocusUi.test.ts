// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache } from "../src/features/schedules";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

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

describe("Mängdscheman toolbar layout and focus contract (#750)", () => {
  it("keeps the filter row controls in one ordered toolbar with field classes", () => {
    const project = makeWorkspaceProject("project_toolbar_focus");
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    const view = panel(mounted.host, "schedules");
    const toolbar = view.querySelector<HTMLElement>(".tws-sched-toolbar")!;
    const filters = [...toolbar.querySelectorAll<HTMLSelectElement>(".tws-sched-filter")];
    const group = toolbar.querySelector<HTMLSelectElement>(".tws-sched-group")!;
    const search = toolbar.querySelector<HTMLInputElement>("#tws-sched-row-search")!;
    const columns = toolbar.querySelector<HTMLButtonElement>(".tws-sched-columns")!;
    const reset = toolbar.querySelector<HTMLButtonElement>(".tws-sched-reset")!;
    expect(filters.length).toBeGreaterThan(0);
    expect([...toolbar.children].map((node) => node.className)).toEqual([
      "sched-toolbar-filters tws-sched-filters",
      "d-select tws-sched-group",
      "d-search sched-search tws-sched-row-search",
      "sched-toolbar-spacer",
      "sched-cols-wrap tws-sched-cols-wrap",
      "d-btn is-small is-ghost tws-sched-reset",
    ]);
    for (const select of [...filters, group]) {
      expect(select.matches(".d-select")).toBe(true);
      expect(select.getAttribute("aria-label")).toBeTruthy();
    }
    expect(search.matches(".d-input")).toBe(true);
    expect(search.closest(".d-search")).toBe(toolbar.children[2]);
    expect(columns.matches("button")).toBe(true);
    expect(columns.className).not.toMatch(/d-input|d-select/);
    expect(columns.className).toBe("d-btn is-small tws-sched-columns");
    expect(reset.matches("button")).toBe(true);
  });

  it("sizes selects from their own options so the desktop toolbar stays on one row", () => {
    const css = read("src/styles/takeoff-workspace-views.css");
    const toolbar = /\.tws-sched-toolbar\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(toolbar).toContain("display: flex;");
    expect(toolbar).toContain("flex-wrap: wrap;");
    expect(toolbar).toContain("align-items: center;");
    expect(toolbar).toContain("min-width: 0;");

    const filters = /\.tws-sched-filters\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(filters).toContain("flex: 0 1 auto;");
    expect(filters).toContain("flex-wrap: wrap;");
    expect(filters).toContain("min-width: 0;");

    const selects = /\.tws-sched-filter,\s*\.tws-sched-group\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(selects).toContain("flex: 0 1 auto;");
    expect(selects).toContain("width: auto;");
    expect(selects).toContain("max-width: 160px;");
    expect(selects).toContain("min-width: 0;");
    expect(selects).not.toContain("width: 100%");

    const search = /\.tws-sched-row-search\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(search).toContain("min-width: 140px;");
    expect(search).toContain("max-width: 220px;");
    expect(search).toContain("flex: 1 1 150px;");

    const spacer =
      /\.tws-sched-toolbar\s+\.sched-toolbar-spacer\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(spacer).toContain("flex: 1 1 auto;");
  });

  it("covers legacy Order filter fields with the single-ring field suppression", () => {
    const project = makeWorkspaceProject("project_order_focus");
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    const view = panel(mounted.host, "order");
    const legacySelects = [...view.querySelectorAll<HTMLSelectElement>(".tws-order-rail select")];
    const legacyInputs = [
      ...view.querySelectorAll<HTMLInputElement>(".tws-order-rail input"),
    ].filter((input) => input.type !== "checkbox");
    expect(legacySelects.length).toBeGreaterThanOrEqual(2);
    expect(legacyInputs.length).toBeGreaterThanOrEqual(1);
    for (const select of legacySelects) {
      expect(select.matches("select.select")).toBe(true);
      expect(select.matches(".d-select")).toBe(false);
    }
    for (const input of legacyInputs) {
      expect(input.matches("input.input")).toBe(true);
      expect(input.matches(".d-input")).toBe(false);
    }
    const order = read("src/styles/takeoff-workspace-order.css");
    expect(order).toContain(".tws-order-rail .quantity-field .select:focus-visible");
    expect(order).toContain(".tws-order-rail .quantity-field .input:focus-visible");
    expect(order).toContain("border-color: var(--dialog-accent);");
    const shell = read("src/styles/shell.css");
    expect(shell).toMatch(/\.select:focus,\s*\.input:focus\s*\{[^}]*outline: none;/);
  });

  it("suppresses the workspace focus outline only on fields that draw their own ring", () => {
    const css = read("src/styles/takeoff-workspace.css");
    const globalRule = /\.tws :focus-visible\s*\{([^}]*)\}/.exec(css)!;
    expect(globalRule?.[1]).toContain("outline: 2px solid var(--dialog-accent);");
    expect(globalRule?.[1]).toContain("outline-offset: 1px;");

    const fieldRule =
      /\.tws :is\(([^)]*)\):focus-visible,\s*\.tws \.d-input-wrap input:focus-visible,\s*\.tws \.d-search input:focus-visible\s*\{([^}]*)\}/.exec(
        css,
      );
    expect(fieldRule).toBeTruthy();
    const fieldSelectors = fieldRule![1].split(",").map((selector) => selector.trim());
    for (const selector of [".d-input", ".d-select", ".d-textarea", ".input", ".select"]) {
      expect(fieldSelectors, selector).toContain(selector);
    }
    expect(fieldRule![2]).toContain("outline: none;");
    expect(css.indexOf(fieldRule![0])).toBeGreaterThan(css.indexOf(globalRule![0]));
    expect(fieldRule![0].slice(0, fieldRule![0].indexOf("{"))).not.toMatch(
      /button|checkbox|d-choice|tws-sched-row/,
    );

    const controls = read("src/styles/dialogControls.css");
    for (const selector of [".d-input:focus", ".d-select:focus", ".d-textarea:focus"]) {
      expect(controls).toContain(selector);
    }
    expect(controls).toContain("border-color: var(--dialog-accent);");
    expect(controls).toContain("box-shadow: 0 0 0 2px var(--dialog-accent-soft);");
  });
});
