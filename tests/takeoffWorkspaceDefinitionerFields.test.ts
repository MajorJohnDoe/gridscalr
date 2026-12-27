// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import {
  openTakeoffWorkspace,
  takeoffDefinitionerFieldRow,
  takeoffDefinitionerFieldSets,
} from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import {
  makeWorkspaceProject,
  mountWorkspace,
  nextFrame,
  sectionButton,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const FIRE = "field_fire";
const WIDTH = "field_width";
const TENANT = "field_tenant";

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

function fieldsProject(id = "project_fields"): Project {
  const project = makeWorkspaceProject(id);
  const wall = project.categories.find((entry) => entry.name === "Wall")!;
  project.fieldDefinitions = [
    {
      id: FIRE,
      key: "fireClass",
      label: "Fire class",
      type: "text",
      scope: "measurement",
      order: 0,
      appliesTo: { categoryIds: [wall.id] },
    },
    {
      id: WIDTH,
      key: "doorWidth",
      label: "Door width",
      type: "number",
      scope: "measurement",
      order: 1,
      appliesTo: { countTypes: ["door"] },
    },
    {
      id: TENANT,
      key: "tenant",
      label: "Tenant",
      type: "text",
      scope: "space",
      order: 0,
      description: "Tenant name on the space",
      appliesTo: { spaceKinds: ["room"] },
    },
  ];
  project.fieldSets = [
    { id: "fset_fire", name: "Fire data", scope: "measurement", fieldIds: [FIRE, WIDTH] },
    { id: "fset_tenant", name: "Tenant data", scope: "space", fieldIds: [TENANT] },
  ];
  for (const layer of project.layers) {
    for (const item of layer.items) if (item.id === "item_wall") item.custom = { [FIRE]: "EI60" };
  }
  project.spaces.find((entry) => entry.id === "space_room")!.custom = { [TENANT]: "Acme" };
  return project;
}

interface Fixture {
  root: HTMLElement;
  fields: HTMLElement;
}

function mountFields(project: Project, readOnly = false): Fixture {
  store.setProject(project, null);
  if (readOnly) store.setReadOnly(true);
  mounted = mountWorkspace();
  openTakeoffWorkspace({ view: "definitions", section: "fields" });
  const root = tws(mounted.host);
  return {
    root,
    fields: root.querySelector<HTMLElement>(".takeoff-fields")!,
  };
}

function fieldRow(root: ParentNode, id: string): HTMLTableRowElement {
  return root.querySelector<HTMLTableRowElement>(
    `.tws-field-table tr.tws-field-row[data-field-id="${id}"]`,
  )!;
}

function rowIds(root: ParentNode): string[] {
  return [...root.querySelectorAll<HTMLElement>(".tws-field-table tr.tws-field-row")].map(
    (row) => row.dataset.fieldId ?? "",
  );
}

function waitFor<T>(read: () => T | null | undefined): Promise<T> {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const tick = () => {
      const value = read();
      if (value) resolve(value);
      else if (++attempts > 100) reject(new Error("timed out waiting for DOM"));
      else setTimeout(tick, 10);
    };
    tick();
  });
}

describe("takeoff workspace Definitioner Fält", () => {
  it("derives Fält rows, applies-to labels and field sets from the live model", () => {
    const project = makeWorkspaceProject();
    const field = project.fieldDefinitions[0]!;
    const row = takeoffDefinitionerFieldRow(project, field);
    expect(row).toEqual({
      id: "field_fire",
      label: "Fire class",
      key: "fireClass",
      scope: "measurement",
      typeLabel: t("fields.type.text"),
      scopeLabel: t("fields.scope.measurement"),
      appliesLabels: [],
      appliesText: t("takeoffWorkspace.definitions.fields.appliesAllMeasurement"),
      usageCount: 0,
      usageText: t("takeoffWorkspace.definitions.fields.usageMeasurement", { count: 0 }),
    });
    expect(takeoffDefinitionerFieldSets(project)).toEqual([
      {
        id: "fset_fire",
        name: "Fire data",
        scope: "measurement",
        scopeLabel: t("fields.scope.measurement"),
        fieldCount: 1,
        fieldLabels: ["Fire class"],
      },
    ]);
  });

  it("mounts the Fält center, derived table, field sets and footer with the shared inspector hidden", () => {
    const project = fieldsProject();
    const { root, fields } = mountFields(project);
    const before = { revision: store.revision, dirty: store.dirty };
    const panel = root.querySelector<HTMLElement>(".tws-view-definitions")!;
    expect([...panel.children].map((node) => node.className.split(" ")[0])).toEqual([
      "tws-rail",
      "tws-center",
      "tws-inspector",
    ]);
    const inspector = panel.querySelector<HTMLElement>(".tws-defs-inspector")!;
    expect(inspector.hidden).toBe(true);
    expect(inspector.childElementCount).toBe(0);
    expect(mounted!.controller.session.definitionsObjectSelection).toBeNull();
    expect(fields.classList.contains("is-workspace")).toBe(true);
    expect(fields.querySelector(".tws-fields-viewbar h3")?.textContent).toBe(
      t("takeoffSettings.fields.title"),
    );
    expect(fields.querySelector(".tws-fields-viewbar .d-pill.is-accent")?.textContent).toBe(
      t("takeoffWorkspace.tab.definitions"),
    );
    expect(fields.querySelector(".tws-fields-viewbar-meta")?.textContent).toBe(
      t("takeoffWorkspace.definitions.fieldsMeta", { fields: 3, sets: 2 }),
    );
    const scope = fields.querySelector<HTMLSelectElement>(".tws-field-scope")!;
    expect([...scope.options].map((entry) => entry.value)).toEqual(["all", "measurement", "space"]);
    expect([...scope.options].map((entry) => entry.textContent)).toEqual([
      t("takeoffWorkspace.definitions.fields.scopeAll"),
      t("fields.scope.measurement"),
      t("fields.scope.space"),
    ]);
    expect(scope.getAttribute("aria-label")).toBe(
      t("takeoffWorkspace.definitions.fields.scopeFilterAria"),
    );
    expect(
      [...fields.querySelectorAll(".tws-field-table thead th")].map((th) => th.textContent),
    ).toEqual([
      t("takeoffWorkspace.definitions.fields.nameColumn"),
      t("fields.type"),
      t("takeoffWorkspace.definitions.fields.scopeColumn"),
      t("takeoffSettings.objects.appliesColumn"),
      t("takeoffSettings.objects.usageColumn"),
    ]);
    expect(rowIds(fields)).toEqual([FIRE, WIDTH, TENANT]);
    for (const field of project.fieldDefinitions) {
      const expected = takeoffDefinitionerFieldRow(project, field);
      const row = fieldRow(fields, field.id);
      expect([...row.querySelectorAll("td")].map((td) => td.textContent)).toEqual([
        expected.label,
        expected.typeLabel,
        expected.scopeLabel,
        expected.appliesText,
        expected.usageText,
      ]);
      expect(row.hasAttribute("aria-selected")).toBe(false);
      expect(row.hasAttribute("tabindex")).toBe(false);
      expect(row.classList.contains("is-selected")).toBe(false);
    }
    expect(fieldRow(fields, FIRE).querySelectorAll("td")[3]?.textContent).toBe("Wall");
    expect(fieldRow(fields, TENANT).querySelectorAll("td")[3]?.textContent).toBe(
      t("fields.spaceKind.room"),
    );
    expect(fieldRow(fields, FIRE).querySelectorAll("td")[4]?.textContent).toBe(
      t("takeoffWorkspace.definitions.fields.usageMeasurement", { count: 1 }),
    );
    expect(fieldRow(fields, TENANT).querySelectorAll("td")[4]?.textContent).toBe(
      t("takeoffWorkspace.definitions.fields.usageSpace", { count: 1 }),
    );
    const sets = takeoffDefinitionerFieldSets(project);
    const card = fields.querySelector<HTMLElement>(".defs-sets-card")!;
    expect(card.getAttribute("aria-label")).toBe(t("fields.setsTitle"));
    const setRows = [...card.querySelectorAll<HTMLElement>(".defs-set-row")];
    expect(setRows).toHaveLength(sets.length);
    sets.forEach((set, index) => {
      const row = setRows[index]!;
      expect(row.querySelector(".defs-set-name")?.textContent).toBe(set.name);
      expect(row.textContent).toContain(set.scopeLabel);
      expect(row.textContent).toContain(t("fields.setFieldCount", { count: set.fieldCount }));
      expect(row.querySelector(".defs-set-members")?.textContent).toBe(
        t("takeoffWorkspace.definitions.fields.setMembers", {
          fields: set.fieldLabels.join(", "),
        }),
      );
      expect(row.querySelector(".defs-set-info")?.hasAttribute("title")).toBe(false);
      expect(
        row
          .querySelector<HTMLButtonElement>(".field-set-save-tool-btn")
          ?.getAttribute("aria-label"),
      ).toBe(t("fields.saveAsToolAria", { name: set.name }));
    });
    const foot = fields.querySelector<HTMLElement>(".tws-field-foot")!;
    expect(foot.querySelector(".foot-stats strong")?.textContent).toBe(
      t("takeoffSettings.fields.title"),
    );
    expect(foot.textContent).toContain(
      t("takeoffWorkspace.definitions.fields.footerShowing", { visible: 3, total: 3 }),
    );
    expect(foot.textContent).toContain(
      t("takeoffWorkspace.definitions.fields.footerSets", { sets: 2 }),
    );
    expect(foot.querySelector(".foot-note")?.textContent).toBe(
      t("takeoffWorkspace.definitions.fields.footerNote"),
    );
    expect(store.revision).toBe(before.revision);
    expect(store.dirty).toBe(before.dirty);
  });

  it("filters fields by search and scope session-only and preserves focus through empties", () => {
    const project = fieldsProject();
    const { root, fields } = mountFields(project);
    const before = { revision: store.revision, dirty: store.dirty };
    const search = fields.querySelector<HTMLInputElement>(".tws-field-search input")!;
    const scope = fields.querySelector<HTMLSelectElement>(".tws-field-scope")!;
    search.focus();
    search.value = "tenant";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(root.querySelector(".takeoff-fields")).toBe(fields);
    expect(document.activeElement).toBe(search);
    expect(rowIds(fields)).toEqual([TENANT]);
    expect(mounted!.controller.session.definitionsFieldsFilter).toEqual({
      search: "tenant",
      scope: "all",
    });
    expect(fields.querySelector(".tws-fields-viewbar-meta")?.textContent).toBe(
      t("takeoffWorkspace.definitions.fieldsMeta", { fields: 3, sets: 2 }),
    );
    expect(fields.querySelector(".tws-field-foot")?.textContent).toContain(
      t("takeoffWorkspace.definitions.fields.footerShowing", { visible: 1, total: 3 }),
    );
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    scope.value = "space";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
    expect(mounted!.controller.session.definitionsFieldsFilter).toEqual({
      search: "",
      scope: "space",
    });
    sectionButton(mounted!.host, "objects").click();
    sectionButton(mounted!.host, "fields").click();
    const restored = root.querySelector<HTMLElement>(".takeoff-fields")!;
    expect(restored).not.toBe(fields);
    expect(restored.querySelector<HTMLInputElement>(".tws-field-search input")?.value).toBe("");
    expect(restored.querySelector<HTMLSelectElement>(".tws-field-scope")?.value).toBe("space");
    expect(rowIds(restored)).toEqual([TENANT]);
    const restoredScope = restored.querySelector<HTMLSelectElement>(".tws-field-scope")!;
    restoredScope.value = "measurement";
    restoredScope.dispatchEvent(new Event("change", { bubbles: true }));
    expect(rowIds(restored)).toEqual([FIRE, WIDTH]);
    const nextSearch = restored.querySelector<HTMLInputElement>(".tws-field-search input")!;
    nextSearch.focus();
    nextSearch.value = "zzzz";
    nextSearch.dispatchEvent(new Event("input", { bubbles: true }));
    expect(rowIds(restored)).toEqual([]);
    const empty = restored.querySelector<HTMLElement>(".tws-field-table-wrap > .tws-field-empty")!;
    expect(empty.dataset.fieldEmpty).toBe("filtered");
    expect(empty.textContent).toContain(t("takeoffWorkspace.definitions.fields.noResults"));
    expect(empty.textContent).toContain(t("takeoffWorkspace.definitions.fields.filteredEmptyHint"));
    const clear = empty.querySelector<HTMLButtonElement>(".tws-field-clear-filter")!;
    expect(clear.textContent).toBe(t("takeoffWorkspace.definitions.fields.clearFilter"));
    clear.click();
    expect(nextSearch.value).toBe("");
    expect(restored.querySelector<HTMLSelectElement>(".tws-field-scope")?.value).toBe("all");
    expect(document.activeElement).toBe(nextSearch);
    expect(rowIds(restored)).toEqual([FIRE, WIDTH, TENANT]);
    expect(mounted!.controller.session.definitionsFieldsFilter).toEqual({
      search: "",
      scope: "all",
    });
    expect(restored.querySelector(".tws-field-empty")).toBeNull();
    expect(store.revision).toBe(before.revision);
    expect(store.dirty).toBe(before.dirty);
  });

  it("shows the non-filtered empty state when there are no fields or field sets", () => {
    const project = fieldsProject();
    project.fieldDefinitions = [];
    project.fieldSets = [];
    const { fields } = mountFields(project);
    const marker = fields.querySelector<HTMLElement>(".tws-field-table-wrap > .tws-field-empty")!;
    expect(marker.dataset.fieldEmpty).toBe("empty");
    expect(marker.textContent).toContain(t("takeoffWorkspace.definitions.fields.empty"));
    expect(marker.textContent).toContain(t("takeoffWorkspace.definitions.fields.emptyHint"));
    expect(fields.querySelector(".tws-field-clear-filter")).toBeNull();
    expect(fields.querySelector<HTMLTableElement>(".tws-field-table")?.hidden).toBe(true);
    expect(fields.querySelector(".tws-fields-viewbar-meta")?.textContent).toBe(
      t("takeoffWorkspace.definitions.fieldsMeta", { fields: 0, sets: 0 }),
    );
    const card = fields.querySelector<HTMLElement>(".defs-sets-card")!;
    expect(card.textContent).toContain(t("takeoffSettings.fields.setsEmpty"));
    expect(card.querySelector(".field-set-save-tool-btn")).toBeNull();
    const foot = fields.querySelector<HTMLElement>(".tws-field-foot")!;
    expect(foot.textContent).toContain(
      t("takeoffWorkspace.definitions.fields.footerShowing", { visible: 0, total: 0 }),
    );
  });

  it("reuses the fields editor and field-set tool dialog and preserves the session filter", async () => {
    const project = fieldsProject();
    const { root, fields } = mountFields(project);
    const search = fields.querySelector<HTMLInputElement>(".tws-field-search input")!;
    search.value = "tenant";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const manage = fields.querySelector<HTMLButtonElement>(".tws-field-manage")!;
    expect(manage.dataset.twsFocus).toBe("manageFields");
    manage.click();
    const dialog = await waitFor(() => document.querySelector<HTMLElement>(".fields-dialog"));
    expect(dialog.querySelector<HTMLSelectElement>(".fields-scope")?.value).toBe("measurement");
    dialog.querySelector<HTMLButtonElement>(".dlg-close")!.click();
    await nextFrame();
    const refreshed = tws(mounted!.host);
    const refreshedFields = refreshed.querySelector<HTMLElement>(".takeoff-fields")!;
    expect(refreshedFields).not.toBe(fields);
    expect(document.activeElement).toBe(
      refreshedFields.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary"),
    );
    expect(refreshedFields.querySelector<HTMLInputElement>(".tws-field-search input")?.value).toBe(
      "tenant",
    );
    expect(rowIds(refreshedFields)).toEqual([TENANT]);
    const saveButtons = [
      ...refreshedFields.querySelectorAll<HTMLButtonElement>(".field-set-save-tool-btn"),
    ];
    expect(saveButtons).toHaveLength(2);
    saveButtons[1]!.click();
    const saveDialog = await waitFor(() =>
      document.querySelector<HTMLElement>(".toolchest-fieldset-save-dialog"),
    );
    expect(saveDialog.querySelector<HTMLSelectElement>("[data-field-set-select]")?.value).toBe(
      "fset_tenant",
    );
    expect(saveDialog.querySelector<HTMLInputElement>("[data-field-set-name]")?.value).toBe(
      "Tenant data",
    );
    closeAllDialogs();
    expect(root.querySelector(".takeoff-fields")).toBeTruthy();
  });

  it("gates Fält editing after dynamic rebuilds in view-only while filters and navigation stay active", () => {
    const project = fieldsProject();
    const { root, fields } = mountFields(project, true);
    const note = root.querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    const reason = t("viewOnly.disabled");
    const manage = fields.querySelector<HTMLButtonElement>(".tws-field-manage")!;
    const saveButtons = [...fields.querySelectorAll<HTMLButtonElement>(".field-set-save-tool-btn")];
    const assertGated = (button: HTMLButtonElement) => {
      expect(button.disabled).toBe(true);
      expect(button.title).toBe(reason);
      expect(button.getAttribute("aria-describedby")).toBe(note.id);
    };
    assertGated(manage);
    expect(saveButtons).toHaveLength(2);
    saveButtons.forEach(assertGated);
    const search = fields.querySelector<HTMLInputElement>(".tws-field-search input")!;
    const scope = fields.querySelector<HTMLSelectElement>(".tws-field-scope")!;
    expect(search.disabled).toBe(false);
    expect(scope.disabled).toBe(false);
    expect(search.hasAttribute("aria-describedby")).toBe(false);
    search.focus();
    search.value = "zzzz";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(root.querySelector(".takeoff-fields")).toBe(fields);
    expect(document.activeElement).toBe(search);
    expect(
      fields.querySelector<HTMLElement>(".tws-field-table-wrap > .tws-field-empty")?.dataset
        .fieldEmpty,
    ).toBe("filtered");
    assertGated(manage);
    saveButtons.forEach(assertGated);
    const clear = fields.querySelector<HTMLButtonElement>(".tws-field-clear-filter")!;
    expect(clear.disabled).toBe(false);
    expect(clear.hasAttribute("aria-describedby")).toBe(false);
    clear.click();
    expect(search.value).toBe("");
    expect(document.activeElement).toBe(search);
    expect(rowIds(fields)).toEqual([FIRE, WIDTH, TENANT]);
    assertGated(manage);
    saveButtons.forEach(assertGated);
    scope.value = "space";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
    expect(rowIds(fields)).toEqual([TENANT]);
    assertGated(manage);
    saveButtons.forEach(assertGated);
    expect(scope.disabled).toBe(false);
    expect(document.querySelectorAll(".toast")).toHaveLength(0);
  });

  it("resets the Fält filter on project identity change", () => {
    const project = fieldsProject("project_fields_a");
    mountFields(project);
    let root = tws(mounted!.host);
    const search = root.querySelector<HTMLInputElement>(".tws-field-search input")!;
    search.value = "tenant";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const scope = root.querySelector<HTMLSelectElement>(".tws-field-scope")!;
    scope.value = "space";
    scope.dispatchEvent(new Event("change", { bubbles: true }));
    expect(mounted!.controller.session.definitionsFieldsFilter).toEqual({
      search: "tenant",
      scope: "space",
    });
    const next = fieldsProject("project_fields_b");
    next.fieldDefinitions = [];
    next.fieldSets = [];
    store.setProject(next, null);
    expect(mounted!.controller.session.definitionsFieldsFilter).toEqual({
      search: "",
      scope: "all",
    });
    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    root = tws(mounted!.host);
    expect(root.querySelector<HTMLInputElement>(".tws-field-search input")?.value).toBe("");
    expect(root.querySelector<HTMLSelectElement>(".tws-field-scope")?.value).toBe("all");
    expect(
      root.querySelector<HTMLElement>(".tws-field-table-wrap > .tws-field-empty")?.dataset
        .fieldEmpty,
    ).toBe("empty");
  });
});
