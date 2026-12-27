import { t, type MessageKey } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el, option } from "../../../ui/dom";
import { dialogSearch } from "../../../ui/settingsLayout";
import { v5Empty } from "../../dialogHost";
import { openFieldsDialog } from "../../fields";
import { openFieldSetToolSaveDialog } from "../../toolChest";
import {
  filterTakeoffDefinitionerFields,
  fieldsScopeOptions,
  isFilteredFields,
  takeoffDefinitionerFieldSets,
  type TakeoffDefinitionerFieldRow,
} from "../model/fields";
import {
  cloneTakeoffFieldsFilter,
  createTakeoffFieldsFilter,
  type TakeoffFieldsFilter,
  type TakeoffFieldsScopeFilter,
} from "../model/sessionFields";
import {
  applyDefinitionerViewOnly,
  DEFINITIONS_CENTER_VIEW_CONTROLS,
} from "./definitionerViewOnly";

export interface DefinitionerFieldsOptions {
  filter?: TakeoffFieldsFilter;
  reasonId?: string;
  onFilterChange?: (filter: TakeoffFieldsFilter) => void;
  onReturn: () => void;
}

const FIELD_COLUMNS: readonly MessageKey[] = [
  "takeoffWorkspace.definitions.fields.nameColumn",
  "fields.type",
  "takeoffWorkspace.definitions.fields.scopeColumn",
  "takeoffSettings.objects.appliesColumn",
  "takeoffSettings.objects.usageColumn",
];

/**
 * Definitioner · Fält production center for the workspace. It derives its rows
 * from the existing fields model (`fieldsForScope`, `fieldValueCount`), reuses
 * the existing fields editor and field-set tool dialog, and keeps search and
 * scope filter session-only.
 */
export function fieldsWorkspaceSection(options: DefinitionerFieldsOptions): HTMLElement {
  const root = el("section", "settings-section d-settings-section takeoff-fields is-workspace");
  let filter = cloneTakeoffFieldsFilter(options.filter);

  const viewbar = el("div", "tws-viewbar tws-fields-viewbar");
  const heading = el("h3", "tws-viewbar-title", t("takeoffSettings.fields.title"));
  heading.dataset.fieldsHeading = "true";
  const pill = el("span", "d-pill is-accent", t("takeoffWorkspace.tab.definitions"));
  const meta = el("span", "tws-fields-viewbar-meta");
  meta.dataset.fieldsMeta = "true";
  viewbar.append(heading, pill, meta);

  const searchControl = dialogSearch(
    t("fields.searchAria"),
    t("fields.searchPlaceholder"),
    filter.search,
  );
  searchControl.element.classList.add("tws-field-search");
  const searchInput = searchControl.input;

  const scopeSelect = el("select", "d-select tws-field-scope") as HTMLSelectElement;
  scopeSelect.setAttribute("aria-label", t("takeoffWorkspace.definitions.fields.scopeFilterAria"));
  for (const entry of fieldsScopeOptions()) {
    scopeSelect.append(option(entry.value, entry.label, entry.value === filter.scope));
  }
  scopeSelect.value = filter.scope;

  const manage = el("button", "d-btn is-small is-primary tws-field-manage", t("fields.manage"));
  manage.type = "button";
  manage.dataset.twsFocus = "manageFields";
  manage.addEventListener("click", () => {
    if (store.readOnly) return;
    void openFieldsDialog().then(options.onReturn);
  });
  const toolbar = el("div", "tws-toolbar tws-field-toolbar");
  toolbar.append(searchControl.element, scopeSelect, el("span", "tws-toolbar-spacer"), manage);

  const tableRegion = el("div", "tws-table-region tws-field-table-region");
  const tableWrap = el("div", "d-table-wrap tws-field-table-wrap");
  const table = el("table", "d-table tws-field-table");
  const headRow = el("tr");
  for (const key of FIELD_COLUMNS) {
    const th = el("th");
    th.scope = "col";
    th.textContent = t(key);
    headRow.append(th);
  }
  const thead = el("thead");
  thead.append(headRow);
  const body = el("tbody");
  table.append(thead, body);
  tableWrap.append(table);
  tableRegion.append(tableWrap);

  const setsHost = el("div", "tws-field-sets-host");
  const foot = el("div", "d-table-foot tws-field-foot");
  const footStats = el("div", "foot-stats");
  const footTitle = el("strong", "", t("takeoffSettings.fields.title"));
  const footShowing = el("span", "foot-stat");
  const footSets = el("span", "foot-stat");
  const footNote = el("span", "foot-note", t("takeoffWorkspace.definitions.fields.footerNote"));
  footStats.append(footTitle, footShowing, footSets);
  foot.append(footStats, footNote);

  root.append(viewbar, toolbar, tableRegion, setsHost, foot);

  const emitFilter = (next: TakeoffFieldsFilter): void => {
    filter = cloneTakeoffFieldsFilter(next);
    options.onFilterChange?.(filter);
    renderList();
  };

  searchInput.addEventListener("input", () => {
    emitFilter({ search: searchInput.value, scope: filter.scope });
  });
  scopeSelect.addEventListener("change", () => {
    emitFilter({
      search: filter.search,
      scope: scopeSelect.value as TakeoffFieldsScopeFilter,
    });
  });

  const resetFilter = (focusSearch: boolean): void => {
    filter = createTakeoffFieldsFilter();
    searchInput.value = "";
    scopeSelect.value = "all";
    options.onFilterChange?.(filter);
    renderList();
    if (focusSearch) searchInput.focus();
  };

  const rowElement = (row: TakeoffDefinitionerFieldRow): HTMLTableRowElement => {
    const item = el("tr", "tws-field-row");
    item.dataset.fieldId = row.id;
    item.append(
      el("td", "tws-field-name", row.label),
      el("td", "tws-field-type", row.typeLabel),
      el("td", "tws-field-scope-cell", row.scopeLabel),
      el("td", "tws-field-applies-cell", row.appliesText),
      el("td", "tws-field-usage-cell", row.usageText),
    );
    return item;
  };

  const emptyState = (filtered: boolean): HTMLElement => {
    const clearButton = el(
      "button",
      "d-btn is-primary is-small tws-field-clear-filter",
      t("takeoffWorkspace.definitions.fields.clearFilter"),
    ) as HTMLButtonElement;
    clearButton.type = "button";
    clearButton.addEventListener("click", () => resetFilter(true));
    const empty = filtered
      ? v5Empty(
          "search",
          t("takeoffWorkspace.definitions.fields.noResults"),
          t("takeoffWorkspace.definitions.fields.filteredEmptyHint"),
          [clearButton],
        )
      : v5Empty(
          "text",
          t("takeoffWorkspace.definitions.fields.empty"),
          t("takeoffWorkspace.definitions.fields.emptyHint"),
        );
    empty.classList.add("tws-field-empty");
    empty.dataset.fieldEmpty = filtered ? "filtered" : "empty";
    return empty;
  };

  const updateSummary = (visible: number): void => {
    const project = store.project;
    if (!project) return;
    meta.textContent = t("takeoffWorkspace.definitions.fieldsMeta", {
      fields: project.fieldDefinitions.length,
      sets: project.fieldSets.length,
    });
    footShowing.textContent = t("takeoffWorkspace.definitions.fields.footerShowing", {
      visible,
      total: project.fieldDefinitions.length,
    });
    footSets.textContent = t("takeoffWorkspace.definitions.fields.footerSets", {
      sets: project.fieldSets.length,
    });
  };

  const renderList = (): void => {
    const project = store.project;
    if (!project) return;
    clear(body);
    tableWrap.querySelector(".tws-field-empty")?.remove();
    const rows = filterTakeoffDefinitionerFields(project, filter);
    if (!rows.length) {
      table.hidden = true;
      tableWrap.append(emptyState(isFilteredFields(project, filter)));
    } else {
      table.hidden = false;
      for (const row of rows) body.append(rowElement(row));
    }
    updateSummary(rows.length);
    applyDefinitionerViewOnly(root, options.reasonId, DEFINITIONS_CENTER_VIEW_CONTROLS);
  };

  const setsCard = (): HTMLElement => {
    const project = store.project;
    const card = el("section", "d-card defs-sets-card tws-field-sets-card");
    card.setAttribute("aria-label", t("fields.setsTitle"));
    card.append(el("h4", "", t("fields.setsTitle")));
    if (!project) return card;
    const sets = takeoffDefinitionerFieldSets(project);
    if (!sets.length) {
      card.append(el("p", "tws-field-empty", t("takeoffSettings.fields.setsEmpty")));
      return card;
    }
    for (const set of sets) {
      const row = el("div", "defs-set-row");
      const info = el("span", "defs-set-info");
      info.append(
        el("strong", "defs-set-name", set.name),
        el("span", "defs-set-meta", set.scopeLabel),
        el("span", "defs-set-meta", t("fields.setFieldCount", { count: set.fieldCount })),
      );
      if (set.fieldLabels.length) {
        info.append(
          el(
            "span",
            "defs-set-meta defs-set-members",
            t("takeoffWorkspace.definitions.fields.setMembers", {
              fields: set.fieldLabels.join(", "),
            }),
          ),
        );
      }
      const saveTool = el(
        "button",
        "d-btn is-small is-ghost field-set-save-tool-btn",
        t("fields.saveAsTool"),
      ) as HTMLButtonElement;
      saveTool.type = "button";
      saveTool.setAttribute("aria-label", t("fields.saveAsToolAria", { name: set.name }));
      saveTool.addEventListener("click", () => {
        if (store.readOnly) return;
        void openFieldSetToolSaveDialog({ fieldSetId: set.id });
      });
      row.append(info, saveTool);
      card.append(row);
    }
    return card;
  };

  setsHost.append(setsCard());
  renderList();
  return root;
}
