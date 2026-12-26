// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { formatNumber } from "../src/model/units";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  makeWorkspaceProject,
  mountWorkspace,
  nextFrame,
  sectionButton,
  tab,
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
afterEach(async () => {
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  if (currentLocale() !== "en") await setLanguagePreference("en");
});
describe("takeoff workspace Definitioner view", () => {
  it("mounts shared Objekt/Fält/Nyckeltal builders with no Schema, six columns and derived counts", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    const before = { revision: store.revision, dirty: store.dirty };
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const rail = root.querySelector<HTMLElement>(".tws-defs-rail")!;
    expect(
      [...rail.querySelectorAll<HTMLElement>("[data-defs-section]")].map(
        (n) => n.dataset.defsSection,
      ),
    ).toEqual(["objects", "fields", "cards"]);
    expect([...rail.querySelectorAll(".defs-nav-title")].map((n) => n.textContent)).toEqual([
      t("takeoffSettings.tab.objects"),
      t("takeoffSettings.tab.fields"),
      t("takeoffSettings.tab.cards"),
    ]);
    expect(rail.querySelector('[data-defs-section="tables"]')).toBeNull();
    expect(
      ["objects", "fields", "cards"].map(
        (s) => rail.querySelector(`[data-defs-section="${s}"] .defs-nav-meta`)?.textContent,
      ),
    ).toEqual([
      t("takeoffWorkspace.definitions.objectsMeta", {
        objects: project.categories.length + project.countTypes.length,
        measured: project.categories.length,
        counted: project.countTypes.length,
      }),
      t("takeoffWorkspace.definitions.fieldsMeta", { fields: 1, sets: 1 }),
      t("takeoffWorkspace.definitions.cardsMeta", {
        builtIn: project.settings.summary.cards.length,
        custom: 0,
      }),
    ]);
    const objectsRoot = root.querySelector<HTMLElement>(".takeoff-objects")!;
    expect(objectsRoot.classList.contains("is-workspace")).toBe(true);
    const table = objectsRoot.querySelector<HTMLElement>(".takeoff-object-table")!;
    expect([...table.querySelectorAll("thead th")].map((n) => n.textContent)).toEqual([
      t("takeoffSettings.objects.nameColumn"),
      t("takeoffSettings.objects.kindColumn"),
      t("takeoffSettings.objects.unitColumn"),
      t("takeoffSettings.objects.standardColumn"),
      t("takeoffSettings.objects.usageColumn"),
      t("takeoffSettings.objects.actionsColumn"),
    ]);
    const rows = [...table.querySelectorAll<HTMLTableRowElement>("tr.takeoff-object-row")];
    const total = project.categories.length + project.countTypes.length;
    expect(rows).toHaveLength(total);
    for (const row of rows) expect(row.querySelectorAll("td")).toHaveLength(6);
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const wallRow = table.querySelector<HTMLElement>(`tr[data-object-id="${wall.id}"]`)!;
    expect(wallRow.querySelector(".takeoff-object-type")?.textContent).toBe(
      t("takeoffSettings.objects.categoryKind"),
    );
    expect(wallRow.querySelector(".takeoff-object-unit")?.textContent).toBe("m · m²");
    expect(wallRow.querySelector(".takeoff-object-usage")?.textContent).toBe(
      t("category.usage", { count: 1 }),
    );
    const doorRow = table.querySelector<HTMLElement>('tr[data-object-id="door"]')!;
    expect(doorRow.querySelector(".takeoff-object-type")?.textContent).toBe(
      t("takeoffSettings.objects.countTypeKind"),
    );
    expect(doorRow.querySelector(".takeoff-object-unit")?.textContent).toBe(t("unit.pcs"));
    expect(doorRow.querySelector(".takeoff-object-usage")?.textContent).toBe(
      t("countTypeUi.unused"),
    );
    const waste = formatNumber(project.settings.quantity.wastePercent, 1);
    const rounding = formatNumber(project.settings.quantity.roundingStep, 2);
    const viewbar = objectsRoot.querySelector<HTMLElement>(".takeoff-objects-viewbar")!;
    expect(viewbar.querySelector("h3")?.textContent).toBe(t("takeoffSettings.objects.title"));
    expect(viewbar.querySelector(".d-pill")?.textContent).toBe(
      t("takeoffWorkspace.tab.definitions"),
    );
    expect(viewbar.querySelector(".takeoff-objects-viewbar-meta")?.textContent).toBe(
      t("takeoffSettings.objects.viewbarMeta", { objects: total, waste, rounding }),
    );
    const defaults = objectsRoot.querySelector<HTMLElement>(".takeoff-object-defaults")!;
    expect(
      defaults.querySelector<HTMLSelectElement>(".takeoff-object-default-category")?.value,
    ).toBe(project.settings.quantity.defaultCategoryId);
    expect(defaults.textContent).toContain(
      t("takeoffSettings.objects.unitsLine", { length: "Metres (m)", area: "m²" }),
    );
    const toolbar = objectsRoot.querySelector<HTMLElement>(".takeoff-object-toolbar")!;
    expect(toolbar.querySelector(".takeoff-object-search input")).toBeTruthy();
    expect(
      [...toolbar.querySelectorAll<HTMLButtonElement>(".takeoff-object-segment button")].map(
        (button) => button.textContent,
      ),
    ).toEqual([
      t("takeoffSettings.objects.filterAll", { count: total }),
      t("takeoffSettings.objects.filterMeasured", { count: project.categories.length }),
      t("takeoffSettings.objects.filterCounted", { count: project.countTypes.length }),
    ]);
    expect(toolbar.querySelector(".takeoff-object-new")?.textContent).toContain(
      t("takeoffSettings.objects.newObject"),
    );
    expect(objectsRoot.querySelector<HTMLElement>(".takeoff-object-add")?.hidden).toBe(false);
    const foot = objectsRoot.querySelector<HTMLElement>(".takeoff-object-foot")!;
    expect(foot.querySelector(".foot-stats strong")?.textContent).toBe(
      t("takeoffSettings.objects.title"),
    );
    expect(foot.textContent).toContain(
      t("takeoffSettings.objects.footerShowing", { visible: total, total }),
    );
    expect(foot.textContent).toContain(t("takeoffSettings.objects.footerColumns"));
    expect(foot.textContent).toContain(
      t("takeoffSettings.objects.footerStandard", { waste, rounding }),
    );
    expect(foot.querySelector(".foot-note")?.textContent).toBe(
      t("takeoffSettings.objects.footerNote"),
    );
    sectionButton(mounted.host, "fields").click();
    expect(root.querySelector(".takeoff-fields")).toBeTruthy();
    expect(root.textContent).toContain("Fire class");
    sectionButton(mounted.host, "cards").click();
    expect(root.querySelector(".takeoff-cards")).toBeTruthy();
    expect(root.textContent).toContain(t("takeoffSettings.customCards.title"));
    expect(store.revision).toBe(before.revision);
    expect(store.dirty).toBe(before.dirty);
  });
  it("filters objects with session state, no remount or focus loss, and clears via Rensa filter", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const objectsRoot = root.querySelector<HTMLElement>(".takeoff-objects")!;
    const search = objectsRoot.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    const segment = (value: string) =>
      objectsRoot.querySelector<HTMLButtonElement>(
        `.takeoff-object-segment button[data-value="${value}"]`,
      )!;
    const rowIds = () =>
      [...objectsRoot.querySelectorAll<HTMLElement>(".takeoff-object-row")].map(
        (row) => row.dataset.objectId,
      );
    const total = project.categories.length + project.countTypes.length;
    const wall = project.categories.find((entry) => entry.name === "Wall")!;

    search.focus();
    search.value = "wal";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.activeElement).toBe(search);
    expect(root.querySelector(".takeoff-objects")).toBe(objectsRoot);
    expect(rowIds()).toEqual([wall.id]);
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "wal",
      kind: "all",
    });
    expect(objectsRoot.querySelector(".takeoff-object-foot")?.textContent).toContain(
      t("takeoffSettings.objects.footerShowing", { visible: 1, total }),
    );

    search.value = "zzzz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(rowIds()).toEqual([]);
    expect(root.querySelector(".takeoff-objects")).toBe(objectsRoot);
    expect(document.activeElement).toBe(search);
    const empty = objectsRoot.querySelector<HTMLElement>(".takeoff-object-empty")!;
    expect(empty.dataset.objectEmpty).toBe("filtered");
    expect(empty.textContent).toContain(t("takeoffSettings.objects.noResults"));
    expect(empty.textContent).toContain(t("takeoffSettings.objects.filteredEmptyHint"));
    expect(objectsRoot.querySelector(".takeoff-object-foot")?.textContent).toContain(
      t("takeoffSettings.objects.footerShowing", { visible: 0, total }),
    );
    const clear = objectsRoot.querySelector<HTMLButtonElement>(".takeoff-object-clear-filter")!;
    clear.click();
    expect(search.value).toBe("");
    expect(document.activeElement).toBe(search);
    expect(rowIds()).toHaveLength(total);
    expect(segment("all").getAttribute("aria-pressed")).toBe("true");
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "",
      kind: "all",
    });
    expect(objectsRoot.querySelector(".takeoff-object-foot")?.textContent).toContain(
      t("takeoffSettings.objects.footerShowing", { visible: total, total }),
    );

    const counted = segment("counted");
    counted.click();
    expect(root.querySelector(".takeoff-objects")).toBe(objectsRoot);
    expect(
      root.querySelector(".takeoff-objects .takeoff-object-segment button[data-value='counted']"),
    ).toBe(counted);
    expect(rowIds()).toHaveLength(project.countTypes.length);
    expect(objectsRoot.querySelector(".takeoff-object-measured")).toBeNull();
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "",
      kind: "counted",
    });
    expect(objectsRoot.querySelector(".takeoff-object-foot")?.textContent).toContain(
      t("takeoffSettings.objects.footerShowing", {
        visible: project.countTypes.length,
        total,
      }),
    );
    search.value = "door";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(rowIds()).toEqual(["door"]);
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "door",
      kind: "counted",
    });

    // Switching Definitioner sections keeps the session-only filter.
    sectionButton(mounted.host, "fields").click();
    sectionButton(mounted.host, "objects").click();
    const restoredSearch = root.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    expect(restoredSearch.value).toBe("door");
    expect(
      root
        .querySelector<HTMLButtonElement>('.takeoff-object-segment button[data-value="counted"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      [...root.querySelectorAll<HTMLElement>(".takeoff-object-row")].map(
        (row) => row.dataset.objectId,
      ),
    ).toEqual(["door"]);
  });
  it("shows the non-filtered empty state and hides the clear-filter action when there are no objects", () => {
    const project = makeWorkspaceProject();
    project.categories = [];
    project.countTypes = [];
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const empty = root.querySelector<HTMLElement>(".takeoff-objects .takeoff-object-empty")!;
    expect(empty.dataset.objectEmpty).toBe("empty");
    expect(empty.textContent).toContain(t("takeoffSettings.objects.empty"));
    expect(empty.textContent).not.toContain(t("takeoffSettings.objects.filteredEmptyHint"));
    expect(root.querySelector(".takeoff-object-clear-filter")).toBeNull();
    expect(root.querySelector<HTMLTableElement>(".takeoff-object-table")?.hidden).toBe(true);
    expect(root.querySelector(".takeoff-object-foot")?.textContent).toContain(
      t("takeoffSettings.objects.footerShowing", { visible: 0, total: 0 }),
    );
  });
  it("edits the defaults strip and derives row, viewbar and footer values live without remounting", () => {
    const project = makeWorkspaceProject();
    const otherCategory = project.categories.find(
      (entry) => entry.id !== project.settings.quantity.defaultCategoryId,
    )!;
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const objectsRoot = root.querySelector<HTMLElement>(".takeoff-objects")!;
    const defaultSelect = objectsRoot.querySelector<HTMLSelectElement>(
      ".takeoff-object-default-category",
    )!;
    defaultSelect.value = otherCategory.id;
    defaultSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.project?.settings.quantity.defaultCategoryId).toBe(otherCategory.id);
    expect(root.querySelector(".takeoff-objects")).toBe(objectsRoot);
    const otherRow = objectsRoot.querySelector<HTMLElement>(
      `tr[data-object-id="${otherCategory.id}"]`,
    )!;
    expect(otherRow.querySelector(".takeoff-object-meta")?.textContent).toBe(
      t("category.defaultLabel"),
    );

    const waste = objectsRoot.querySelector<HTMLInputElement>(
      `[aria-label="${t("settings.wasteAria")}"]`,
    )!;
    waste.value = "7.5";
    waste.dispatchEvent(new Event("change", { bubbles: true }));
    const rounding = objectsRoot.querySelector<HTMLInputElement>(
      `[aria-label="${t("settings.roundingAria")}"]`,
    )!;
    rounding.value = "0.25";
    rounding.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.project?.settings.quantity.wastePercent).toBe(7.5);
    expect(store.project?.settings.quantity.roundingStep).toBe(0.25);
    expect(root.querySelector(".takeoff-objects")).toBe(objectsRoot);
    const total = project.categories.length + project.countTypes.length;
    expect(objectsRoot.querySelector(".takeoff-object-foot")?.textContent).toContain(
      t("takeoffSettings.objects.footerStandard", { waste: "7.5", rounding: "0.25" }),
    );
    expect(objectsRoot.querySelector(".takeoff-objects-viewbar-meta")?.textContent).toBe(
      t("takeoffSettings.objects.viewbarMeta", {
        objects: total,
        waste: "7.5",
        rounding: "0.25",
      }),
    );
    const refreshedRow = objectsRoot.querySelector<HTMLElement>(
      `tr[data-object-id="${otherCategory.id}"]`,
    )!;
    expect(refreshedRow.querySelector(".takeoff-object-standard-main")?.textContent).toBe(
      t("takeoffSettings.objects.standardSummary", { waste: "7.5", rounding: "0.25" }),
    );
  });
  it("keeps inline add validation and one-step undo, clearing a blocking filter", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const search = root.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    search.value = "zzzz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const addRoot = root.querySelector<HTMLElement>(".takeoff-object-add")!;
    const addName = addRoot.querySelector<HTMLInputElement>("input")!;
    const addKind = addRoot.querySelector<HTMLSelectElement>("select")!;
    const addButton = addRoot.querySelector<HTMLButtonElement>("button")!;
    addName.value = "Wall";
    addButton.click();
    expect(store.project?.categories.filter((entry) => entry.name === "Wall")).toHaveLength(1);
    expect(document.querySelectorAll(".toast-stack *").length).toBeGreaterThan(0);
    addName.value = "Tile";
    addKind.value = "measure";
    addButton.click();
    const tile = store.project!.categories.find((entry) => entry.name === "Tile")!;
    expect(tile).toBeTruthy();
    expect(search.value).toBe("");
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "",
      kind: "all",
    });
    expect(root.querySelector(`tr[data-object-id="${tile.id}"]`)).toBeTruthy();
    expect(root.querySelector<HTMLElement>(".takeoff-object-add")!.hidden).toBe(true);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      t("category.nameAria", { name: "Tile" }),
    );
    store.undo();
    expect(store.project?.categories.some((entry) => entry.name === "Tile")).toBe(false);
  });
  it("resets the session filter when the project identity changes", () => {
    store.setProject(makeWorkspaceProject("project_a"), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const search = root.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    search.value = "zzzz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    root
      .querySelector<HTMLButtonElement>('.takeoff-object-segment button[data-value="counted"]')!
      .click();
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "zzzz",
      kind: "counted",
    });
    const next = makeWorkspaceProject("project_b");
    store.setProject(next, null);
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "",
      kind: "all",
    });
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const nextRoot = tws(mounted.host);
    expect(nextRoot.querySelector<HTMLInputElement>(".takeoff-object-search input")?.value).toBe(
      "",
    );
    expect(nextRoot.querySelector(".takeoff-object-row")).toBeTruthy();
    expect(nextRoot.querySelector(".takeoff-object-empty")).toBeNull();
  });
  it("clears a blocking filter and focuses the deep-linked row, including view-only", async () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const search = root.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    search.value = "zzzz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    root
      .querySelector<HTMLButtonElement>('.takeoff-object-segment button[data-value="counted"]')!
      .click();
    openTakeoffWorkspace({ view: "definitions", section: "objects", focusId: wall.id });
    await nextFrame();
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "",
      kind: "all",
    });
    const refreshed = tws(mounted.host);
    expect(refreshed.querySelector<HTMLInputElement>(".takeoff-object-search input")?.value).toBe(
      "",
    );
    expect(refreshed.querySelector(`tr[data-object-id="${wall.id}"]`)).toBeTruthy();
    expect(refreshed.querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`)?.hidden).toBe(
      false,
    );
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      t("category.nameAria", { name: wall.name }),
    );

    store.setReadOnly(true);
    const readOnlyRoot = tws(mounted.host);
    const readOnlySearch = readOnlyRoot.querySelector<HTMLInputElement>(
      ".takeoff-object-search input",
    )!;
    readOnlySearch.value = "zzzz";
    readOnlySearch.dispatchEvent(new Event("input", { bubbles: true }));
    openTakeoffWorkspace({ view: "definitions", section: "objects", focusId: wall.id });
    await nextFrame();
    expect(mounted.controller.session.definitionsObjectsFilter).toEqual({
      search: "",
      kind: "all",
    });
    const viewOnlyRoot = tws(mounted.host);
    expect(
      viewOnlyRoot.querySelector<HTMLInputElement>(".takeoff-object-search input")?.value,
    ).toBe("");
    expect(viewOnlyRoot.querySelector(`tr[data-object-id="${wall.id}"]`)).toBeTruthy();
    expect(viewOnlyRoot.querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`)?.hidden).toBe(
      true,
    );
    expect(document.activeElement?.getAttribute("data-object-id")).toBe(wall.id);
  });
  it("relabels Definitioner and restores focus to the active section button", async () => {
    store.setProject(makeWorkspaceProject(), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    sectionButton(mounted.host, "fields").click();
    sectionButton(mounted.host, "fields").focus();
    await setLanguagePreference("sv");
    const root = tws(mounted.host);
    expect(sectionButton(mounted.host, "fields").getAttribute("aria-pressed")).toBe("true");
    expect(root.querySelector(".takeoff-fields")).toBeTruthy();
    expect(document.activeElement).toBe(sectionButton(mounted.host, "fields"));
    expect(root.querySelector(".tws-help-btn")?.getAttribute("aria-label")).toBe("Hjälp");
    expect([...root.querySelectorAll(".defs-nav-title")].map((n) => n.textContent)).toEqual([
      "Objekt",
      "Fält",
      "Nyckeltal",
    ]);
  });
  it("edits through shared builders and returns from the nested fields editor to Manage fields", async () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects", focusId: wall.id });
    await nextFrame();
    const root = tws(mounted.host);
    const nameInput = root.querySelector<HTMLInputElement>(
      `[data-edit-for="${wall.id}"] [data-object-control="name"]`,
    )!;
    expect(document.activeElement).toBe(nameInput);
    nameInput.value = "Wall renamed";
    nameInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.project?.categories.find((entry) => entry.id === wall.id)?.name).toBe(
      "Wall renamed",
    );
    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    const before = root.querySelector(".takeoff-fields");
    const manage = root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!;
    manage.click();
    await nextFrame();
    expect(document.querySelector<HTMLButtonElement>(".fields-dialog .dlg-close")).toBeTruthy();
    document.querySelector<HTMLButtonElement>(".fields-dialog .dlg-close")!.click();
    await nextFrame();
    expect(root.querySelector(".takeoff-fields")).not.toBe(before);
    expect(document.activeElement).toBe(root.querySelector(".takeoff-fields .d-btn.is-primary"));
  });
  it("opens read-only with disabled editors, active search/navigation and live repaint", () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    store.setProject(project, null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const note = root.querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    const search = root.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    expect(search.disabled).toBe(false);
    expect(root.querySelector<HTMLButtonElement>(".takeoff-object-segment button")?.disabled).toBe(
      false,
    );
    expect(root.querySelector<HTMLButtonElement>(".help-tip-trigger")?.disabled).toBe(false);
    const add = root.querySelector<HTMLButtonElement>(".takeoff-object-new")!;
    const edit = root.querySelector<HTMLButtonElement>(
      `[data-object-id="${wall.id}"] [data-object-control="edit"]`,
    )!;
    expect(add.disabled).toBe(true);
    expect(add.title).toBe(t("viewOnly.disabled"));
    expect(add.getAttribute("aria-describedby")).toBe(note.id);
    expect(edit.disabled).toBe(true);
    expect(edit.getAttribute("aria-describedby")).toBe(note.id);
    for (const control of root.querySelectorAll<HTMLElement>(
      '.takeoff-object-defaults input, .takeoff-object-defaults select, .takeoff-object-add input, .takeoff-object-add select, .takeoff-object-add button, .takeoff-objects .takeoff-object-default-category, [data-object-control="more"]',
    )) {
      expect((control as HTMLInputElement).disabled).toBe(true);
      expect(control.getAttribute("aria-describedby")).toBe(note.id);
    }
    search.value = "zzzz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const clear = root.querySelector<HTMLButtonElement>(".takeoff-object-clear-filter")!;
    expect(clear.disabled).toBe(false);
    expect(clear.hasAttribute("aria-describedby")).toBe(false);
    clear.click();
    expect(root.querySelector(".takeoff-object-row")).toBeTruthy();
    expect(root.querySelector<HTMLInputElement>(".takeoff-object-search input")?.value).toBe("");
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    sectionButton(mounted.host, "fields").click();
    expect(
      root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!.disabled,
    ).toBe(true);
    tab(mounted.host, "schedules").click();
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    store.setReadOnly(false);
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(true);
    tab(mounted.host, "definitions").click();
    const liveManage = root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!;
    expect(sectionButton(mounted.host, "fields").getAttribute("aria-pressed")).toBe("true");
    expect(liveManage.disabled).toBe(false);
    store.setReadOnly(true);
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(
      root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!.disabled,
    ).toBe(true);
  });
  it("re-gates editors after dynamic list, empty-state, filter and defaults rebuilds in view-only", () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    store.setProject(project, null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const note = root.querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    const search = root.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    const reason = t("viewOnly.disabled");

    const assertRowsGated = () => {
      const rows = [...root.querySelectorAll<HTMLElement>(".takeoff-object-row")];
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        const edit = row.querySelector<HTMLButtonElement>('[data-object-control="edit"]')!;
        const more = row.querySelector<HTMLButtonElement>('[data-object-control="more"]')!;
        expect(edit.disabled).toBe(true);
        expect(edit.title).toBe(reason);
        expect(edit.getAttribute("aria-describedby")).toBe(note.id);
        expect(more.disabled).toBe(true);
        expect(more.title).not.toBe("");
        expect(more.getAttribute("aria-describedby")).toBe(note.id);
      }
      for (const editRow of root.querySelectorAll<HTMLElement>("[data-edit-for]")) {
        const controls = editRow.querySelectorAll<HTMLElement>("input, select, button");
        expect(controls.length).toBeGreaterThan(0);
        for (const control of controls) {
          expect((control as HTMLInputElement).disabled).toBe(true);
          expect(control.title).not.toBe("");
          expect(control.getAttribute("aria-describedby")).toBe(note.id);
        }
      }
      const wallName = root.querySelector<HTMLInputElement>(
        `[data-edit-for="${wall.id}"] [data-object-control="name"]`,
      );
      if (wallName) expect(wallName.title).toBe(reason);
    };
    const assertDefaultsGated = () => {
      for (const control of root.querySelectorAll<HTMLElement>(
        ".takeoff-object-defaults input, .takeoff-object-defaults select",
      )) {
        expect((control as HTMLInputElement).disabled).toBe(true);
        expect(control.title).toBe(reason);
        expect(control.getAttribute("aria-describedby")).toBe(note.id);
      }
      for (const trigger of root.querySelectorAll<HTMLElement>(
        ".takeoff-object-defaults .help-tip-trigger",
      )) {
        expect((trigger as HTMLButtonElement).disabled).toBe(false);
        expect(trigger.hasAttribute("aria-describedby")).toBe(false);
      }
    };

    assertRowsGated();
    assertDefaultsGated();
    search.focus();
    search.value = "wal";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.activeElement).toBe(search);
    assertRowsGated();
    search.value = "zzzz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const clear = root.querySelector<HTMLButtonElement>(".takeoff-object-clear-filter")!;
    expect(clear.disabled).toBe(false);
    expect(clear.hasAttribute("aria-describedby")).toBe(false);
    clear.click();
    expect(search.value).toBe("");
    expect(document.activeElement).toBe(search);
    assertRowsGated();

    const counted = root.querySelector<HTMLButtonElement>(
      '.takeoff-object-segment button[data-value="counted"]',
    )!;
    counted.focus();
    counted.click();
    expect(root.querySelector(".takeoff-object-segment button[data-value='counted']")).toBe(
      counted,
    );
    expect(document.activeElement).toBe(counted);
    assertRowsGated();
    const all = root.querySelector<HTMLButtonElement>(
      '.takeoff-object-segment button[data-value="all"]',
    )!;
    all.click();
    assertRowsGated();

    // Trigger the defaults strip rebuild path (render()) from an inline editor
    // while view-only stays on: the store rejects the edit, but the handler
    // still rebuilds rows/defaults, which must be re-gated.
    const nameInput = root.querySelector<HTMLInputElement>(
      `[data-edit-for="${wall.id}"] [data-object-control="name"]`,
    )!;
    nameInput.value = "Wall revised";
    nameInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.project?.categories.find((entry) => entry.id === wall.id)?.name).toBe("Wall");
    expect(nameInput.isConnected).toBe(false);
    assertDefaultsGated();
    assertRowsGated();
    expect(search.disabled).toBe(false);
    expect(all.disabled).toBe(false);
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
  });
});
