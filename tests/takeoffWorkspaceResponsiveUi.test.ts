// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  addScheduleEntry,
  key,
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  sectionButton,
  tab,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";
import { standardProject } from "./helpers/takeoffWorkspaceSpaces";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const nativeMatchMedia = window.matchMedia;
let viewportWidth = 1040;
let mounted: MountedWorkspace | null = null;

function mediaQueryResult(query: string): MediaQueryList {
  const match = /\((min|max)-width:\s*(\d+)px\)/.exec(query);
  const matches =
    !match ||
    (match[1] === "max" ? viewportWidth <= Number(match[2]) : viewportWidth >= Number(match[2]));
  return { matches, media: query } as unknown as MediaQueryList;
}

function setWidth(width: number): void {
  viewportWidth = width;
  window.dispatchEvent(new Event("resize"));
}

function toggle(root: HTMLElement, surface: "rail" | "inspector"): HTMLButtonElement {
  return root.querySelector<HTMLButtonElement>(`[data-tws-layout-toggle="${surface}"]`)!;
}

function scrim(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>(".tws-drawer-scrim")!;
}

function direct(panelElement: HTMLElement, className: string): HTMLElement {
  const match = [...panelElement.children].find(
    (child): child is HTMLElement =>
      child instanceof HTMLElement && child.classList.contains(className),
  );
  if (!match) throw new Error(`missing direct child .${className}`);
  return match;
}

beforeEach(() => {
  viewportWidth = 1040;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => mediaQueryResult(query),
  });
});

afterEach(() => {
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  if (nativeMatchMedia) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: nativeMatchMedia,
    });
  } else {
    Reflect.deleteProperty(window, "matchMedia");
  }
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
});

describe("takeoff workspace responsive drawers", () => {
  it("opens, traps, closes and returns focus across every view and definitions section", () => {
    store.setProject(makeWorkspaceProject(), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    const root = tws(mounted.host);
    const panelElement = panel(mounted.host, "schedules");
    const rail = direct(panelElement, "tws-rail");
    const inspector = direct(panelElement, "tws-inspector");
    const railToggle = toggle(root, "rail");
    const inspectorToggle = toggle(root, "inspector");
    const viewLabel = t("takeoffWorkspace.tab.schedules");
    expect(rail.id).toBe("tws-schedules-rail");
    expect(inspector.id).toBe("tws-schedules-inspector");
    expect(railToggle.getAttribute("aria-controls")).toBe(rail.id);
    expect(inspectorToggle.getAttribute("aria-controls")).toBe(inspector.id);
    expect(railToggle.getAttribute("aria-expanded")).toBe("false");
    expect(railToggle.getAttribute("aria-label")).toBe(
      t("takeoffWorkspace.layout.showRail", { view: viewLabel }),
    );
    expect(railToggle.title).toBe(railToggle.getAttribute("aria-label"));
    expect(rail.hasAttribute("inert")).toBe(true);
    expect(rail.getAttribute("aria-hidden")).toBe("true");
    expect(scrim(root).hidden).toBe(true);
    railToggle.click();
    expect(rail.classList.contains("is-drawer-open")).toBe(true);
    expect(panelElement.classList.contains("is-rail-open")).toBe(true);
    expect(rail.hasAttribute("inert")).toBe(false);
    expect(rail.getAttribute("aria-hidden")).toBeNull();
    expect(railToggle.getAttribute("aria-expanded")).toBe("true");
    expect(railToggle.getAttribute("aria-label")).toBe(
      t("takeoffWorkspace.layout.hideRail", { view: viewLabel }),
    );
    expect(scrim(root).hidden).toBe(false);
    const search = rail.querySelector<HTMLInputElement>("#tws-sched-rail-search")!;
    expect(document.activeElement).toBe(search);
    const focusables = [
      ...rail.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])"),
    ];
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    last.focus();
    key(last, "Tab");
    expect(document.activeElement).toBe(first);
    const shiftTab = new KeyboardEvent("keydown", {
      key: "Tab",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    first.dispatchEvent(shiftTab);
    expect(document.activeElement).toBe(last);
    inspectorToggle.click();
    expect(inspector.classList.contains("is-drawer-open")).toBe(true);
    expect(rail.classList.contains("is-drawer-open")).toBe(false);
    expect(railToggle.getAttribute("aria-expanded")).toBe("false");
    expect(inspectorToggle.getAttribute("aria-expanded")).toBe("true");
    expect(panelElement.classList.contains("is-inspector-open")).toBe(true);
    expect(inspector.contains(document.activeElement)).toBe(true);
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    expect(inspector.classList.contains("is-drawer-open")).toBe(false);
    expect(scrim(root).hidden).toBe(true);
    expect(inspectorToggle.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(inspectorToggle);
    railToggle.click();
    scrim(root).click();
    expect(rail.classList.contains("is-drawer-open")).toBe(false);
    expect(document.activeElement).toBe(railToggle);
    railToggle.click();
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true }));
    expect(rail.classList.contains("is-drawer-open")).toBe(false);
    expect(document.activeElement).toBe(railToggle);
    railToggle.click();
    railToggle.click();
    expect(rail.classList.contains("is-drawer-open")).toBe(false);
    expect(document.activeElement).toBe(railToggle);
    railToggle.click();
    tab(mounted.host, "order").click();
    const orderPanel = panel(mounted.host, "order");
    expect(orderPanel.classList.contains("is-rail-open")).toBe(false);
    expect(scrim(root).hidden).toBe(true);
    expect(railToggle.getAttribute("aria-expanded")).toBe("false");
    expect(railToggle.getAttribute("aria-controls")).toBe(direct(orderPanel, "tws-rail").id);
    for (const view of ["spaces", "definitions"]) {
      tab(mounted.host, view).click();
      const viewPanel = panel(mounted.host, view);
      expect(railToggle.getAttribute("aria-controls")).toBe(direct(viewPanel, "tws-rail").id);
      expect(inspectorToggle.getAttribute("aria-controls")).toBe(
        direct(viewPanel, "tws-inspector").id,
      );
    }
    const definitionsPanel = panel(mounted.host, "definitions");
    const definitionsInspector = direct(definitionsPanel, "tws-inspector");
    inspectorToggle.click();
    expect(definitionsInspector.classList.contains("is-drawer-open")).toBe(true);
    sectionButton(mounted.host, "fields").click();
    expect(definitionsInspector.classList.contains("is-drawer-open")).toBe(false);
    expect(inspectorToggle.getAttribute("aria-expanded")).toBe("false");
    expect(definitionsInspector.hasAttribute("inert")).toBe(true);
  });

  it("leaves the three-pane layout untouched at 1200 px and above", () => {
    setWidth(1280);
    store.setProject(makeWorkspaceProject(), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    const root = tws(mounted.host);
    const panelElement = panel(mounted.host, "schedules");
    const rail = direct(panelElement, "tws-rail");
    const inspector = direct(panelElement, "tws-inspector");
    const railToggle = toggle(root, "rail");
    const inspectorToggle = toggle(root, "inspector");
    railToggle.click();
    inspectorToggle.click();
    expect(rail.classList.contains("is-drawer-open")).toBe(false);
    expect(inspector.classList.contains("is-drawer-open")).toBe(false);
    expect(railToggle.getAttribute("aria-expanded")).toBe("false");
    expect(inspectorToggle.getAttribute("aria-expanded")).toBe("false");
    expect(rail.hasAttribute("inert")).toBe(false);
    expect(inspector.hasAttribute("inert")).toBe(false);
    expect(rail.getAttribute("aria-hidden")).toBeNull();
    expect(scrim(root).hidden).toBe(true);
    setWidth(1040);
    railToggle.click();
    expect(rail.classList.contains("is-drawer-open")).toBe(true);
    setWidth(1280);
    expect(rail.classList.contains("is-drawer-open")).toBe(false);
    expect(rail.hasAttribute("inert")).toBe(false);
    expect(rail.getAttribute("aria-hidden")).toBeNull();
    expect(railToggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("preserves schedule, order, definitions and dirty Utrymmen state across drawers and resizes", () => {
    const project = makeWorkspaceProject();
    addScheduleEntry(project, "sched_floor", "Floor table");
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "schedules" });
    const root = tws(mounted.host);
    const schedulesPanel = panel(mounted.host, "schedules");
    const scheduleItem = schedulesPanel.querySelector<HTMLButtonElement>(
      '[data-schedule-id="sched_floor"]',
    )!;
    scheduleItem.click();
    const search = schedulesPanel.querySelector<HTMLInputElement>("#tws-sched-rail-search")!;
    search.value = "Floor";
    search.dispatchEvent(new Event("input"));
    const selected = schedulesPanel.querySelector<HTMLButtonElement>(
      '[data-schedule-id="sched_floor"]',
    )!;
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    const tableWrap = schedulesPanel.querySelector<HTMLElement>(".schedules-table-wrap")!;
    tableWrap.scrollTop = 120;
    toggle(root, "rail").click();
    toggle(root, "rail").click();
    toggle(root, "inspector").click();
    toggle(root, "inspector").click();
    setWidth(1280);
    setWidth(1040);
    expect(schedulesPanel.querySelector<HTMLInputElement>("#tws-sched-rail-search")?.value).toBe(
      "Floor",
    );
    expect(
      schedulesPanel
        .querySelector<HTMLButtonElement>('[data-schedule-id="sched_floor"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(schedulesPanel.querySelector(".schedules-table-wrap")).toBe(tableWrap);
    expect(tableWrap.scrollTop).toBe(120);
    tab(mounted.host, "order").click();
    const orderPanel = panel(mounted.host, "order");
    const orderRow = orderPanel.querySelector<HTMLTableRowElement>(".quantity-table tbody tr")!;
    orderRow.click();
    expect(orderRow.getAttribute("aria-selected")).toBe("true");
    const traceTitle = orderPanel.querySelector<HTMLElement>(".tws-order-title-row h4")!;
    const titleBefore = traceTitle.textContent;
    toggle(root, "inspector").click();
    toggle(root, "inspector").click();
    setWidth(1280);
    setWidth(1040);
    expect(orderRow.getAttribute("aria-selected")).toBe("true");
    expect(orderPanel.querySelector(".tws-order-title-row h4")?.textContent).toBe(titleBefore);
    tab(mounted.host, "definitions").click();
    const definitionsPanel = panel(mounted.host, "definitions");
    sectionButton(mounted.host, "objects").click();
    const objectRow = definitionsPanel.querySelector<HTMLElement>(".takeoff-object-row")!;
    objectRow.click();
    const inspectorTitle = definitionsPanel.querySelector<HTMLElement>(
      ".tws-defs-insp-title-row h3",
    );
    const inspectorTitleText = inspectorTitle?.textContent;
    toggle(root, "inspector").click();
    toggle(root, "inspector").click();
    expect(objectRow.classList.contains("is-selected")).toBe(true);
    expect(definitionsPanel.querySelector(".tws-defs-insp-title-row h3")?.textContent).toBe(
      inspectorTitleText,
    );
    tab(mounted.host, "spaces").click();
    const spacesPanel = panel(mounted.host, "spaces");
    spacesPanel.querySelector<HTMLButtonElement>(".spaces-add")!.click();
    const draftNote = spacesPanel.querySelector<HTMLElement>(".tws-space-draft-note")!;
    const draftName = spacesPanel.querySelector<HTMLInputElement>('input[aria-label="Name"]')!;
    draftName.value = "Draft room";
    draftName.dispatchEvent(new Event("input", { bubbles: true }));
    expect(draftNote.hidden).toBe(false);
    toggle(root, "rail").click();
    toggle(root, "rail").click();
    setWidth(1280);
    setWidth(1040);
    expect(spacesPanel.querySelector(".tws-space-draft-note")).toBe(draftNote);
    expect(spacesPanel.querySelector<HTMLInputElement>('input[aria-label="Name"]')?.value).toBe(
      "Draft room",
    );
  });

  it("keeps view-only drawers navigable with disabled mutation controls and no refusal toast", () => {
    store.setProject(standardProject().project, null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "schedules" });
    const root = tws(mounted.host);
    const panelElement = panel(mounted.host, "schedules");
    const rail = direct(panelElement, "tws-rail");
    const railToggle = toggle(root, "rail");
    const inspectorToggle = toggle(root, "inspector");
    expect(railToggle.disabled).toBe(false);
    expect(inspectorToggle.disabled).toBe(false);
    railToggle.click();
    expect(rail.classList.contains("is-drawer-open")).toBe(true);
    const add = rail.querySelector<HTMLButtonElement>("#tws-sched-new")!;
    expect(add.disabled).toBe(true);
    expect(add.title).toBe(t("viewOnly.disabled"));
    expect(add.getAttribute("aria-describedby")).toBe("tws-view-only-reason");
    add.click();
    expect(document.querySelectorAll(".toast")).toHaveLength(0);
    inspectorToggle.click();
    expect(direct(panelElement, "tws-inspector").classList.contains("is-drawer-open")).toBe(true);
    expect(document.querySelectorAll(".toast")).toHaveLength(0);
    railToggle.click();
    store.setReadOnly(false);
    expect(rail.classList.contains("is-drawer-open")).toBe(true);
    expect(railToggle.getAttribute("aria-expanded")).toBe("true");
    const enabledAdd = rail.querySelector<HTMLButtonElement>("#tws-sched-new")!;
    expect(enabledAdd.disabled).toBe(false);
    expect(enabledAdd.hasAttribute("aria-describedby")).toBe(false);
    tab(mounted.host, "definitions").click();
    store.setReadOnly(true);
    const definitionsPanel = panel(mounted.host, "definitions");
    toggle(root, "inspector").click();
    const edit = definitionsPanel.querySelector<HTMLButtonElement>(
      '[data-defs-action="edit-object"]',
    )!;
    expect(edit.disabled).toBe(true);
    expect(edit.title).toBe(t("viewOnly.disabled"));
    expect(edit.getAttribute("aria-describedby")).toBe("tws-view-only-reason");
    expect(toggle(root, "inspector").getAttribute("aria-expanded")).toBe("true");
    edit.click();
    expect(document.querySelectorAll(".toast")).toHaveLength(0);
  });
});

describe("takeoff workspace responsive stylesheet guards", () => {
  const read = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");

  it("declares compact rails, narrow toggles/drawers, token-only colors and import order", () => {
    const css = read("src/styles/takeoff-workspace-responsive.css");
    const main = read("src/main.ts");
    expect(main.indexOf("./styles/takeoff-workspace-responsive.css")).toBeGreaterThan(
      main.indexOf("./styles/takeoff-workspace-inspector.css"),
    );
    expect(css).toMatch(/@media \(max-width: 1439px\)/);
    expect(css).toMatch(/@media \(max-width: 1199px\)/);
    expect(css).toMatch(/grid-template-columns:\s*210px minmax\(0, 1fr\) 280px/);
    expect(css).toMatch(/grid-template-columns:\s*minmax\(0, 1fr\)/);
    expect(css).toMatch(/\.tws-layout-toggles\s*\{\s*display:\s*none;/);
    expect(css).toMatch(/\.tws-layout-toggles:not\(\[hidden\]\)\s*\{\s*display:\s*inline-flex;/);
    expect(css).toMatch(/\.tws-drawer-scrim/);
    expect(css).toMatch(/visibility:\s*hidden/);
    expect(css).toMatch(/visibility:\s*visible/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    const views = read("src/styles/takeoff-workspace-views.css");
    const spaces = read("src/styles/spaces.css");
    const definitions = read("src/styles/takeoff-workspace-definitions.css");
    expect(views).not.toContain("grid-template-columns: 188px");
    expect(views).not.toMatch(/tws-view \.tws-inspector\s*[\s\S]{0,40}display:\s*none/);
    expect(spaces).not.toMatch(/tws-view-spaces > \.tws-inspector\s*\{\s*display:\s*none/);
    expect(definitions).not.toContain("grid-template-columns: 180px");
  });
});
