import { categoryNameError } from "../../../model/categories";
import {
  addCountType,
  countTypeNameError,
  normalizeCountTypeName,
} from "../../../model/countTypes";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { segmentedControl } from "../../../ui/settingsControls";
import { dialogSearch } from "../../../ui/settingsLayout";
import { toast } from "../../../ui/toast";
import { t, type MessageKey } from "../../../i18n";
import { countTypeObjectRows } from "../../countTypes";
import { categoryObjectRows } from "./categoryRows";
import { objectGroupRow } from "./groupRow";
import { objectDefaultsStrip } from "./objectDefaults";
import { objectAddForm, objectNewButton } from "./objectHeader";
import { createObjectDeleteActions } from "./objectDelete";
import {
  applyObjectViewOnly,
  createObjectEmptyState,
  createObjectFooter,
  createObjectRowSelection,
  createObjectToolbar,
  createObjectViewbar,
  type ObjectsSectionOptions,
} from "./objectWorkspace";
import {
  categoryFieldLabels,
  countTypeFieldLabels,
  objectKindCounts,
  objectNameMatches,
  type ObjectKindFilter,
} from "../model";

/** Shared V5 Objects view: one canonical 6-column workspace table. */

let sectionSequence = 0;

export function objectsSection(focusId?: string, options: ObjectsSectionOptions = {}): HTMLElement {
  const focusControl = options.focusControl ?? "name";
  const root = el("section", "settings-section d-settings-section takeoff-objects");
  root.classList.add("is-workspace");
  const idPrefix = `takeoff-objects-${++sectionSequence}`;
  const editing = new Set<string>();
  let kindFilter: ObjectKindFilter = options.filter?.kind ?? "all";
  let searchQuery = options.filter?.search ?? "";
  const matchesSearch = (name: string) => objectNameMatches(name, searchQuery);
  const emitFilter = () => options.onFilterChange?.({ search: searchQuery, kind: kindFilter });

  const searchControl = dialogSearch(
    t("takeoffSettings.objects.searchAria"),
    t("takeoffSettings.objects.searchPlaceholder"),
    searchQuery,
  );
  searchControl.element.classList.add("takeoff-object-search");
  const search = searchControl.input;
  search.addEventListener("input", () => {
    searchQuery = search.value;
    emitFilter();
    renderList();
  });

  const segment = segmentedControl<ObjectKindFilter>(
    t("takeoffSettings.objects.filterAria"),
    [
      { value: "all", label: t("takeoffSettings.objects.filterAll", { count: 0 }) },
      { value: "measured", label: t("takeoffSettings.objects.filterMeasured", { count: 0 }) },
      { value: "counted", label: t("takeoffSettings.objects.filterCounted", { count: 0 }) },
    ],
    kindFilter,
    (value) => {
      kindFilter = value;
      emitFilter();
      renderList();
    },
  );
  segment.element.classList.add("takeoff-object-segment", "d-seg");
  const updateSegmentCounts = (project: NonNullable<typeof store.project>) => {
    const counts = objectKindCounts(project);
    for (const button of segment.element.querySelectorAll<HTMLButtonElement>("button")) {
      const value = button.dataset.value as ObjectKindFilter | undefined;
      if (value === undefined) continue;
      button.textContent =
        value === "all"
          ? t("takeoffSettings.objects.filterAll", { count: counts.all })
          : value === "measured"
            ? t("takeoffSettings.objects.filterMeasured", { count: counts.measured })
            : t("takeoffSettings.objects.filterCounted", { count: counts.counted });
    }
  };

  const defaults = el("div", "takeoff-object-defaults-slot");
  const viewbar = createObjectViewbar();
  const footer = createObjectFooter();
  const newButton = objectNewButton();
  const { add, addName, addKind, addButton, setAddOpen } = objectAddForm(idPrefix, newButton);
  const toolbar = createObjectToolbar(searchControl.element, segment.element, newButton);
  root.append(viewbar.element, defaults, toolbar, add);

  const tableWrap = el("div", "takeoff-object-table-wrap d-table-wrap");
  const table = el("table", "takeoff-object-table d-table");
  const tableRegion = el("div", "tws-table-region takeoff-object-table-region");
  const columnKeys = [
    "nameColumn",
    "kindColumn",
    "unitColumn",
    "standardColumn",
    "usageColumn",
    "actionsColumn",
  ] as const;
  const columns = columnKeys.length;
  const headRow = el("tr");
  for (const key of columnKeys) {
    const th = el("th");
    th.scope = "col";
    th.textContent = t(`takeoffSettings.objects.${key}` as MessageKey);
    if (key === "actionsColumn") th.classList.add("takeoff-object-actions-head");
    headRow.append(th);
  }
  const thead = el("thead");
  thead.append(headRow);
  const body = el("tbody");
  table.append(thead, body);
  tableWrap.append(table);
  tableRegion.append(tableWrap);

  const confirm = el("div", "inline-confirm");
  confirm.hidden = true;

  const findRow = (id: string) =>
    [...body.querySelectorAll<HTMLTableRowElement>("tr[data-object-id]")].find(
      (row) => row.dataset.objectId === id,
    );
  const findEditRow = (id: string) =>
    [...body.querySelectorAll<HTMLTableRowElement>("tr[data-edit-for]")].find(
      (row) => row.dataset.editFor === id,
    );
  const rowSelection = createObjectRowSelection({
    body,
    initialId: options.selectedId ?? null,
    exists: (id) => {
      const project = store.project;
      return Boolean(
        project &&
        (project.categories.some((entry) => entry.id === id) ||
          project.countTypes.some((entry) => entry.id === id)),
      );
    },
    onChange: (id) => options.onSelectionChange?.(id),
  });

  const resetFilter = () => {
    searchQuery = "";
    search.value = "";
    kindFilter = "all";
    segment.setSelected("all");
    emitFilter();
    renderList();
    search.focus();
  };

  const revealControl = (id: string, control: string): HTMLElement | null => {
    let row = findRow(id);
    if (!row && (searchQuery.trim() !== "" || kindFilter !== "all")) {
      searchQuery = "";
      search.value = "";
      kindFilter = "all";
      segment.setSelected("all");
      if (["name", "waste", "rounding", "glyph"].includes(control)) editing.add(id);
      emitFilter();
      renderList();
      row = findRow(id);
    }
    if (!row) return null;
    if (["name", "waste", "rounding", "glyph"].includes(control)) {
      editing.add(id);
      const editRow = findEditRow(id);
      if (editRow) {
        editRow.hidden = false;
        const editButton = row.querySelector<HTMLButtonElement>('[data-object-control="edit"]');
        editButton?.setAttribute("aria-expanded", "true");
        editButton?.classList.add("is-active");
      }
      return (
        findEditRow(id)?.querySelector<HTMLElement>(`[data-object-control="${control}"]`) ?? null
      );
    }
    return row.querySelector<HTMLElement>(`[data-object-control="${control}"]`);
  };
  const focusObjectControl = (id: string, control: string) => {
    const target = revealControl(id, control);
    target?.focus();
    target?.scrollIntoView?.({ block: "nearest" });
  };

  const onEditingChange = (id: string, open: boolean) => {
    if (open) editing.add(id);
    else editing.delete(id);
  };
  const install = {
    idPrefix,
    editing: (id: string) => editing.has(id),
    onEditingChange,
    onChanged: (focus?: { id: string; control: string }) => render(focus),
  };

  const renderList = () => {
    const project = store.project;
    if (!project) return;
    deletes.hideConfirm();
    clear(body);
    tableWrap.querySelector(".takeoff-object-empty")?.remove();
    let visible = 0;
    if (kindFilter !== "counted") {
      const rows = categoryObjectRows({
        ...install,
        onDelete: (category) => deletes.requestCategoryDelete(category),
        appliesTo: (cid) => categoryFieldLabels(project, cid),
        nameMatches: matchesSearch,
      });
      rowSelection.prepareRows(rows);
      if (rows.length) {
        const count = rows.filter((row) => row.classList.contains("takeoff-object-row")).length;
        body.append(
          objectGroupRow(
            t("takeoffSettings.objects.groupMeasured"),
            "takeoffDialog.help.measuredGroup",
            count,
            columns,
          ),
          ...rows,
        );
        visible += count;
      }
    }
    if (kindFilter !== "measured") {
      const rows = countTypeObjectRows({
        ...install,
        onDelete: (id, label) => deletes.requestCountTypeDelete(id, label),
        appliesTo: (cid) => countTypeFieldLabels(project, cid),
        nameMatches: matchesSearch,
      });
      rowSelection.prepareRows(rows);
      if (rows.length) {
        const count = rows.filter((row) => row.classList.contains("takeoff-object-row")).length;
        body.append(
          objectGroupRow(
            t("takeoffSettings.objects.groupCounted"),
            "takeoffDialog.help.countedGroup",
            count,
            columns,
          ),
          ...rows,
        );
        visible += count;
      }
    }
    if (!visible) {
      table.hidden = true;
      tableWrap.append(
        createObjectEmptyState({
          filtered: searchQuery.trim() !== "" || kindFilter !== "all",
          onReset: resetFilter,
        }),
      );
    } else {
      table.hidden = false;
    }
    rowSelection.sync();
    updateSegmentCounts(project);
    viewbar.update(project);
    footer.update(project, visible);
    applyObjectViewOnly(tableWrap, options.viewOnlyReasonId);
    options.onDataChange?.();
  };

  const render = (focus?: { id: string; control: string }) => {
    const project = store.project;
    if (!project) return;
    renderList();
    clear(defaults);
    defaults.append(objectDefaultsStrip(project, () => renderList()));
    applyObjectViewOnly(defaults, options.viewOnlyReasonId);
    if (focus) focusObjectControl(focus.id, focus.control);
  };
  const deletes = createObjectDeleteActions({
    confirm,
    rerender: () => render(),
  });

  const submitAdd = () => {
    const project = store.project;
    if (!project) return;
    let createdId: string | undefined;
    if (addKind.value === "count") {
      const error = countTypeNameError(project.countTypes, addName.value);
      if (error) {
        toast(error, "warning");
        addName.focus();
        return;
      }
      store.mutate((next) => {
        createdId = addCountType(next, normalizeCountTypeName(addName.value), "other")?.id;
      }, "change");
      if (!createdId) {
        toast(t("takeoffSettings.objects.addFailed"), "warning");
        return;
      }
    } else {
      const error = categoryNameError(project.categories, addName.value);
      if (error) {
        toast(error, "warning");
        addName.focus();
        return;
      }
      const created = store.addCategory(addName.value);
      if (!created) {
        toast(t("category.addFailed"), "warning");
        return;
      }
      createdId = created.id;
    }
    addName.value = "";
    // Reveal the new object instead of leaving it hidden behind the filter.
    searchQuery = "";
    search.value = "";
    kindFilter = "all";
    segment.setSelected("all");
    emitFilter();
    if (createdId) editing.add(createdId);
    setAddOpen(false);
    render();
    if (createdId) focusObjectControl(createdId, "name");
    else newButton.focus();
  };
  addButton.addEventListener("click", submitAdd);
  addName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submitAdd();
    }
  });

  const note = el(
    "p",
    "settings-note d-settings-desc takeoff-object-note",
    t("takeoffSettings.objects.deleteNote"),
  );
  root.append(tableRegion, note, confirm, footer.element);
  render();
  if (focusId) {
    rowSelection.select(focusId);
    // Open the row's edit panel synchronously so a lens deep-link selector can
    // land immediately; Settings delays focus until after mount settles.
    revealControl(focusId, focusControl);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => focusObjectControl(focusId, focusControl)),
    );
  } else if (options.revealId) {
    rowSelection.select(options.revealId);
    revealControl(options.revealId, "row");
  }
  return root;
}
