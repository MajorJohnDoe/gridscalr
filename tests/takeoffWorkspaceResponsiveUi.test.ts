// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import * as H from "./helpers/takeoffWorkspace";
import { standardProject } from "./helpers/takeoffWorkspaceSpaces";
globalThis.ResizeObserver = class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
} as unknown as typeof ResizeObserver;
let width = 1040;
let mounted: H.MountedWorkspace | null = null;
const act = (): Element | null => document.activeElement;
const ar = (n: Element): string | null => n.getAttribute("aria-hidden");
const ex = (n: Element): string | null => n.getAttribute("aria-expanded");
const inn = (n: Element): boolean => n.hasAttribute("inert");
const op = (n: Element): boolean => n.classList.contains("is-drawer-open");
const q = <T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T =>
  root.querySelector<T>(selector)!;
const scrim = (root: HTMLElement): HTMLElement => q(root, ".tws-drawer-scrim");
const toggle = (root: HTMLElement, s: "rail" | "inspector"): HTMLButtonElement =>
  q(root, `[data-tws-layout-toggle="${s}"]`);
const key = (name: string, init: KeyboardEventInit = {}): KeyboardEvent =>
  new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init });
const button = (root: ParentNode, text: string): HTMLButtonElement =>
  [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (e) => e.textContent?.trim() === text || e.getAttribute("aria-label") === text,
  )!;
const expectDisabled = (node: HTMLButtonElement): void => {
  expect([node.disabled, node.title]).toEqual([true, t("viewOnly.disabled")]);
  expect(node.getAttribute("aria-describedby")).toBe("tws-view-only-reason");
};
const cycle = (root: HTMLElement, s: "rail" | "inspector"): void => (
  toggle(root, s).click(),
  toggle(root, s).click()
);
const setWidth = (next: number): void => (
  (width = next),
  void window.dispatchEvent(new Event("resize"))
);
const cycleWidth = (): void => (setWidth(1280), setWidth(1040));
function trap(container: HTMLElement, shift = false): void {
  (act() as HTMLElement | null)?.blur();
  expect(act()).toBe(document.body);
  const event = key("Tab", { shiftKey: shift });
  document.dispatchEvent(event);
  expect([event.defaultPrevented, container.contains(act())]).toEqual([true, true]);
}
type View = "schedules" | "order" | "spaces" | "definitions";
type Section = "objects" | "fields" | "cards";
function mount(view?: View, section?: Section): { root: HTMLElement; host: HTMLElement } {
  mounted = H.mountWorkspace();
  if (view) openTakeoffWorkspace(section ? { view, section } : { view });
  else openTakeoffWorkspace();
  return { root: H.tws(mounted.host), host: mounted.host };
}
beforeEach(() => {
  width = 1040;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) =>
      ({ matches: !/max-width/.test(query) || width <= 1199, media: query }) as MediaQueryList,
  });
});
afterEach(() => {
  closeActiveModal();
  mounted?.controller.dispose();
  store.setReadOnly(false);
  store.closeProject();
  document.body.replaceChildren();
});
describe("takeoff workspace responsive drawers", () => {
  it("opens, traps, closes and returns focus across every view and definitions section", () => {
    store.setProject(H.makeWorkspaceProject(), null);
    const { root, host } = mount();
    const v = H.panel(host, "schedules");
    const rail = q(v, ".tws-rail");
    const center = q(v, ".tws-center");
    const ins = q(v, ".tws-inspector");
    const rt = toggle(root, "rail");
    const itg = toggle(root, "inspector");
    const label = t("takeoffWorkspace.tab.schedules");
    expect([ar(rail), ar(center), inn(rail)]).toEqual(["true", null, true]);
    expect(rt.getAttribute("aria-controls")).toBe(rail.id);
    expect(itg.getAttribute("aria-controls")).toBe(ins.id);
    expect(rt.title).toBe(t("takeoffWorkspace.layout.showRail", { view: label }));
    rt.click();
    expect([op(rail), v.classList.contains("is-rail-open"), inn(rail), ar(rail)]).toEqual([
      true,
      true,
      false,
      null,
    ]);
    expect([ar(center), ex(rt), scrim(root).hidden]).toEqual(["true", "true", false]);
    expect(rt.title).toBe(t("takeoffWorkspace.layout.hideRail", { view: label }));
    expect(rt.title).toBe(rt.getAttribute("aria-label"));
    const search = q<HTMLInputElement>(rail, "#tws-sched-rail-search");
    expect(act()).toBe(search);
    const focusables = rail.querySelectorAll<HTMLElement>(
      "button:not([disabled]), input:not([disabled])",
    );
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    last.focus();
    last.dispatchEvent(key("Tab"));
    expect(act()).toBe(first);
    first.dispatchEvent(key("Tab", { shiftKey: true }));
    expect(act()).toBe(last);
    trap(rail);
    trap(rail, true);
    q(rail, ".rail-pad").click();
    trap(rail);
    itg.click();
    expect([op(ins), op(rail), ex(rt), ex(itg), ins.contains(act())]).toEqual([
      true,
      false,
      "false",
      "true",
      true,
    ]);
    document.dispatchEvent(key("Escape"));
    expect([op(ins), scrim(root).hidden, ex(itg), act()]).toEqual([false, true, "false", itg]);
    rt.click();
    scrim(root).click();
    expect([op(rail), act()]).toEqual([false, rt]);
    rt.click();
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true }));
    expect([op(rail), act()]).toEqual([false, rt]);
    rt.click();
    rt.click();
    expect([op(rail), act()]).toEqual([false, rt]);
    rt.click();
    H.tab(host, "order").click();
    const ord = H.panel(host, "order");
    expect([
      ord.classList.contains("is-rail-open"),
      scrim(root).hidden,
      ex(rt),
      ar(center),
    ]).toEqual([false, true, "false", null]);
    H.tab(host, "spaces").click();
    const sp = H.panel(host, "spaces");
    expect(rt.getAttribute("aria-controls")).toBe(q(sp, ".tws-rail").id);
    expect(itg.getAttribute("aria-controls")).toBe(q(sp, ".tws-inspector").id);
    const dp = H.panel(host, "definitions");
    H.tab(host, "definitions").click();
    const di = q(dp, ".tws-inspector");
    expect(rt.getAttribute("aria-controls")).toBe(q(dp, ".tws-rail").id);
    expect(itg.getAttribute("aria-controls")).toBe(di.id);
    itg.click();
    expect(op(di)).toBe(true);
    H.sectionButton(host, "fields").click();
    expect([op(di), ex(itg)]).toEqual([false, "false"]);
    expect([inn(di), ar(q(dp, ".tws-center"))]).toEqual([true, null]);
  });
  it("leaves the three-pane layout untouched at 1200 px and above", () => {
    setWidth(1280);
    store.setProject(H.makeWorkspaceProject(), null);
    const { root, host } = mount();
    const v = H.panel(host, "schedules");
    const rail = q(v, ".tws-rail");
    const center = q(v, ".tws-center");
    const ins = q(v, ".tws-inspector");
    const rt = toggle(root, "rail");
    const itg = toggle(root, "inspector");
    rt.click();
    itg.click();
    expect([op(rail), op(ins)]).toEqual([false, false]);
    expect([ar(center), ar(rail), scrim(root).hidden]).toEqual([null, null, true]);
    expect([ex(rt), ex(itg), inn(rail), inn(ins)]).toEqual(["false", "false", false, false]);
    setWidth(1040);
    rt.click();
    expect([op(rail), ar(center)]).toEqual([true, "true"]);
    setWidth(1280);
    expect([op(rail), ar(center), inn(rail), ex(rt)]).toEqual([false, null, false, "false"]);
  });
  it("preserves state across drawers and resizes", () => {
    const project = H.makeWorkspaceProject();
    H.addScheduleEntry(project, "sched_floor", "Floor table");
    store.setProject(project, null);
    const { root, host } = mount("schedules");
    const schedules = H.panel(host, "schedules");
    const sched = q(schedules, '[data-schedule-id="sched_floor"]');
    sched.click();
    const search = q<HTMLInputElement>(schedules, "#tws-sched-rail-search");
    search.value = "Floor";
    search.dispatchEvent(new Event("input"));
    const wrap = q(schedules, ".schedules-table-wrap");
    wrap.scrollTop = 120;
    cycle(root, "rail");
    cycle(root, "inspector");
    cycleWidth();
    const pressed = () =>
      q(schedules, '[data-schedule-id="sched_floor"]').getAttribute("aria-pressed");
    expect(q<HTMLInputElement>(schedules, "#tws-sched-rail-search").value).toBe("Floor");
    expect(pressed()).toBe("true");
    expect([q(schedules, ".schedules-table-wrap"), wrap.scrollTop]).toEqual([wrap, 120]);
    H.tab(host, "order").click();
    const ord = H.panel(host, "order");
    const row = q<HTMLTableRowElement>(ord, ".quantity-table tbody tr");
    row.click();
    const orderHeading = q(ord, ".tws-order-title-row h4");
    const title = orderHeading.textContent;
    cycle(root, "inspector");
    cycleWidth();
    expect(row.getAttribute("aria-selected")).toBe("true");
    expect(orderHeading.textContent).toBe(title);
    H.tab(host, "definitions").click();
    const defs = H.panel(host, "definitions");
    H.sectionButton(host, "objects").click();
    const objRow = q(defs, ".takeoff-object-row");
    const defsHeading = q(defs, ".tws-defs-insp-title-row h3");
    objRow.click();
    const insTitle = defsHeading.textContent;
    cycle(root, "inspector");
    expect(objRow.classList.contains("is-selected")).toBe(true);
    expect(defsHeading.textContent).toBe(insTitle);
    H.tab(host, "spaces").click();
    const spaces = H.panel(host, "spaces");
    q(spaces, ".spaces-add").click();
    const note = q(spaces, ".tws-space-draft-note");
    const draft = q<HTMLInputElement>(spaces, 'input[aria-label="Name"]');
    draft.value = "Draft room";
    draft.dispatchEvent(new Event("input", { bubbles: true }));
    cycle(root, "rail");
    cycleWidth();
    expect(q(spaces, ".tws-space-draft-note")).toBe(note);
    expect(q<HTMLInputElement>(spaces, 'input[aria-label="Name"]').value).toBe("Draft room");
  });
  it("keeps view-only drawers navigable with disabled controls and no refusal toast", () => {
    store.setProject(standardProject().project, null);
    store.setReadOnly(true);
    const { root, host } = mount("schedules");
    const v = H.panel(host, "schedules");
    const rail = q(v, ".tws-rail");
    const center = q(v, ".tws-center");
    const ins = q(v, ".tws-inspector");
    const rt = toggle(root, "rail");
    const itg = toggle(root, "inspector");
    expect([rt.disabled, itg.disabled]).toEqual([false, false]);
    rt.click();
    expect([op(rail), ar(center)]).toEqual([true, "true"]);
    const add = q<HTMLButtonElement>(rail, "#tws-sched-new");
    expectDisabled(add);
    add.click();
    expect(document.querySelectorAll(".toast")).toHaveLength(0);
    itg.click();
    expect([op(ins), ar(center)]).toEqual([true, "true"]);
    expect(document.querySelectorAll(".toast")).toHaveLength(0);
    rt.click();
    store.setReadOnly(false);
    expect([op(rail), ex(rt)]).toEqual([true, "true"]);
    H.tab(host, "definitions").click();
    store.setReadOnly(true);
    const defs = H.panel(host, "definitions");
    toggle(root, "inspector").click();
    const edit = q<HTMLButtonElement>(defs, '[data-defs-action="edit-object"]');
    expectDisabled(edit);
    expect(ex(toggle(root, "inspector"))).toBe("true");
    edit.click();
    expect(document.querySelectorAll(".toast")).toHaveLength(0);
  });
  it("closes the Utrymmen rail for add, save, delete and cancel focus fallbacks", () => {
    store.setProject(H.makeWorkspaceProject(), null);
    const { root, host } = mount("spaces");
    let v = H.panel(host, "spaces");
    let center = q(v, ".tws-center");
    const rail = q(v, ".tws-rail");
    const rt = toggle(root, "rail");
    rt.click();
    q(rail, ".spaces-add").click();
    const name = [...v.querySelectorAll<HTMLInputElement>("input")].find(
      (n) => n.getAttribute("aria-label") === t("spaces.name"),
    )!;
    expect([act(), name.closest("[aria-hidden='true']")]).toEqual([name, null]);
    expect([op(rail), ar(center), ex(rt)]).toEqual([false, null, "false"]);
    button(center, t("common.cancel")).click();
    expect([act() === document.body, center.contains(act())]).toEqual([false, true]);
    const spaces = standardProject();
    store.setProject(spaces.project, null);
    openTakeoffWorkspace({ view: "spaces" });
    v = H.panel(host, "spaces");
    center = q(v, ".tws-center");
    const house = [...center.querySelectorAll<HTMLInputElement>("input")].find(
      (n) => n.getAttribute("aria-label") === t("spaces.name"),
    )!;
    house.value = "House updated";
    house.dispatchEvent(new Event("change", { bubbles: true }));
    const revision = store.revision;
    button(center, t("spaces.saveSpace")).click();
    expect(store.revision).toBe(revision + 1);
    expect([act() === document.body, center.contains(act())]).toEqual([false, true]);
    const rail2 = q(v, ".tws-rail");
    rt.click();
    q(rail2, `[data-space-id="${spaces.hall.id}"] [data-tree-overflow]`).click();
    [...document.querySelectorAll<HTMLButtonElement>(".popover .popover-item")]
      .find((e) => e.textContent?.trim() === t("common.delete"))!
      .click();
    const confirm = q(center, ".tws-space-confirm-slot");
    const remove = q<HTMLButtonElement>(confirm, ".d-btn.is-danger");
    expect([act(), remove.closest("[inert]")]).toEqual([remove, null]);
    expect([op(rail2), ar(center), ex(rt)]).toEqual([false, null, "false"]);
    button(confirm, t("common.cancel")).click();
    expect([act() === document.body, center.contains(act())]).toEqual([false, true]);
  });
  it("closes the inspector for object editing and KPI delete confirmation", () => {
    const project = H.makeWorkspaceProject();
    project.customSummaryCards = [
      {
        id: "customcard_win",
        name: "Windows",
        kind: "countType",
        sourceId: "window",
        visible: true,
      },
    ];
    store.setProject(project, null);
    const { root, host } = mount("definitions", "objects");
    let v = H.panel(host, "definitions");
    let center = q(v, ".tws-center");
    let ins = q(v, ".tws-inspector");
    const itg = toggle(root, "inspector");
    itg.click();
    expect([op(ins), ar(center), ex(itg)]).toEqual([true, "true", "true"]);
    q(ins, '[data-defs-action="edit-object"]').click();
    const edit = q<HTMLInputElement>(root, 'tr[data-edit-for] [data-object-control="name"]');
    expect([act(), edit.closest("[inert]")]).toEqual([edit, null]);
    expect([op(ins), ar(center), ex(itg)]).toEqual([false, null, "false"]);
    openTakeoffWorkspace({ view: "definitions", section: "cards" });
    v = H.panel(host, "definitions");
    center = q(v, ".tws-center");
    ins = q(v, ".tws-inspector");
    const card = [...v.querySelectorAll<HTMLElement>("[data-custom-card-id]")].find(
      (n) => n.dataset.customCardId === "customcard_win",
    )!;
    card.click();
    itg.click();
    const del = q(ins, '[data-defs-action="delete-card"]');
    del.click();
    const confirm = q(center, ".tws-cards-confirm");
    const delBtn = q<HTMLButtonElement>(confirm, ".d-btn.is-danger");
    expect([act(), delBtn.closest("[inert]")]).toEqual([delBtn, null]);
    expect([op(ins), ar(center), ex(itg)]).toEqual([false, null, "false"]);
    button(confirm, t("common.cancel")).click();
    expect(act()).toBe(q(center, ".tws-cards-add"));
    expect(del.closest("[inert]")).not.toBeNull();
  });
  it("falls back to the schedules heading when post-delete rail focus is closed", () => {
    const project = H.makeWorkspaceProject();
    H.addScheduleEntry(project, "sched_other", "Other");
    store.setProject(project, null);
    const { root, host } = mount("schedules");
    const v = H.panel(host, "schedules");
    const rail = q(v, ".tws-rail");
    const center = q(v, ".tws-center");
    q(root, "#tws-sched-more").click();
    q(document, ".popover .tws-sched-action-delete").click();
    const del = q<HTMLButtonElement>(center, ".tws-sched-confirm .d-btn.is-danger");
    expect([act(), op(rail)]).toEqual([del, false]);
    del.click();
    const heading = q(center, '[data-tws-view-heading="schedules"]');
    expect([act(), heading.closest("[inert]")]).toEqual([heading, null]);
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
    for (const pattern of [
      /@media \(max-width: 1439px\)/,
      /@media \(max-width: 1199px\)/,
      /grid-template-columns:\s*210px minmax\(0, 1fr\) 280px/,
      /grid-template-columns:\s*minmax\(0, 1fr\)/,
      /\.tws-layout-toggles\s*\{\s*display:\s*none;/,
      /\.tws-layout-toggles:not\(\[hidden\]\)\s*\{\s*display:\s*inline-flex;/,
      /\.tws-drawer-scrim/,
      /visibility:\s*(hidden|visible)/,
    ])
      expect(css).toMatch(pattern);
    expect(css).toMatch(/is-rail-open\s*>\s*\.tws-center[\s\S]{0,80}pointer-events:\s*none/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    for (const [file, pattern] of [
      ["takeoff-workspace-views", /grid-template-columns: 188px/],
      ["takeoff-workspace-views", /tws-view \.tws-inspector[^}]*display:\s*none/],
      ["spaces", /tws-view-spaces > \.tws-inspector\s*\{\s*display:\s*none/],
      ["takeoff-workspace-definitions", /grid-template-columns: 180px/],
    ] as const)
      expect(read(`src/styles/${file}.css`)).not.toMatch(pattern);
  });
});
