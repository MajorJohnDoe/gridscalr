import { categoryNameError } from "../../../model/categories";
import {
  addCountType,
  countTypeItemCount,
  countTypeNameError,
  isBuiltInCountType,
  normalizeCountTypeName,
} from "../../../model/countTypes";
import type { Category } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el, option } from "../../../ui/dom";
import { segmentedControl } from "../../../ui/settingsControls";
import { dialogSearch } from "../../../ui/settingsLayout";
import { toast } from "../../../ui/toast";
import { revalidateTargetNow } from "../../../ui/dialogs";
import { t } from "../../../i18n";
import { countTypeObjectRows, deleteCountType } from "../../countTypes";
import { categoryObjectRows } from "./categoryRows";
import { objectGroupRow } from "./groupRow";
import { objectDefaultsStrip } from "./objectDefaults";
import {
  categoryFieldLabels,
  countTypeFieldLabels,
  objectKindCounts,
  objectNameMatches,
  type ObjectKindFilter,
} from "../model";

/**
 * Objects tab: one grouped list for measured objects (categories) and counted
 * objects (count types). The search, type filter, add controls and the
 * project-defaults strip stay pinned while the list scrolls; every row action
 * calls the existing store or model method, so a rename, reorder, override or
 * delete remains one undo step.
 */

export function objectsSection(focusId?: string): HTMLElement {
  const root = el("section", "settings-section d-settings-section takeoff-objects");
  root.append(el("h3", "d-section-title", t("takeoffSettings.objects.title")));
  root.append(el("p", "settings-note d-settings-desc", t("takeoffSettings.objects.intro")));
  // Built once and never rebuilt, so search typing keeps focus and caret.
  const sticky = el("div", "takeoff-object-sticky d-card");
  const toolbar = el("div", "takeoff-object-toolbar");
  const defaults = el("div", "takeoff-object-defaults-slot");

  let kindFilter: ObjectKindFilter = "all";
  let searchQuery = "";
  const matchesSearch = (name: string) => objectNameMatches(name, searchQuery);

  const searchControl = dialogSearch(
    t("takeoffSettings.objects.searchAria"),
    t("takeoffSettings.objects.searchPlaceholder"),
  );
  const search = searchControl.input;
  searchControl.element.classList.add("takeoff-object-search");
  search.addEventListener("input", () => {
    searchQuery = search.value;
    renderList();
  });

  const segment = segmentedControl<ObjectKindFilter>(
    t("takeoffSettings.objects.filterAria"),
    [
      { value: "all", label: t("takeoffSettings.objects.filterAll", { count: 0 }) },
      { value: "measured", label: t("takeoffSettings.objects.filterMeasured", { count: 0 }) },
      { value: "counted", label: t("takeoffSettings.objects.filterCounted", { count: 0 }) },
    ],
    "all",
    (value) => {
      kindFilter = value;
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
  toolbar.append(searchControl.element, segment.element);
  const tableWrap = el("div", "takeoff-object-table-wrap d-table-wrap");
  const table = el("table", "takeoff-object-table d-table");
  const head = el("thead");
  const headRow = el("tr");
  for (const key of ["nameColumn", "detailsColumn", "appliesColumn", "actionsColumn"] as const) {
    const th = el("th");
    th.scope = "col";
    th.textContent = t(`takeoffSettings.objects.${key}`);
    headRow.append(th);
  }
  head.append(headRow);
  const body = el("tbody");
  table.append(head, body);
  tableWrap.append(table);
  const confirm = el("div", "inline-confirm");
  confirm.hidden = true;
  const hideConfirm = () => {
    confirm.hidden = true;
    clear(confirm);
  };

  const focusRow = (id: string) => {
    const findInput = () =>
      body.querySelector<HTMLInputElement>(`tr[data-object-id="${id}"] input`);
    let input = findInput();
    // A deep link must land even when the filter hides the row: clear it first.
    if (!input && (searchQuery.trim() !== "" || kindFilter !== "all")) {
      searchQuery = "";
      search.value = "";
      kindFilter = "all";
      segment.setSelected("all");
      renderList();
      input = findInput();
    }
    input?.focus();
  };

  const renderList = () => {
    const project = store.project;
    if (!project) return;
    hideConfirm();
    clear(body);
    let visible = 0;
    if (kindFilter !== "counted") {
      const rows = categoryObjectRows({
        onChanged: render,
        onDelete: requestCategoryDelete,
        appliesTo: (cid) => categoryFieldLabels(project, cid),
        nameMatches: matchesSearch,
      });
      if (rows.length) {
        body.append(
          objectGroupRow(
            t("takeoffSettings.objects.groupMeasured"),
            "takeoffDialog.help.measuredGroup",
          ),
          ...rows,
        );
        visible += rows.length;
      }
    }
    if (kindFilter !== "measured") {
      const rows = countTypeObjectRows({
        onChanged: render,
        onDelete: requestCountTypeDelete,
        appliesTo: (cid) => countTypeFieldLabels(project, cid),
        nameMatches: matchesSearch,
      });
      if (rows.length) {
        body.append(
          objectGroupRow(
            t("takeoffSettings.objects.groupCounted"),
            "takeoffDialog.help.countedGroup",
          ),
          ...rows,
        );
        visible += rows.length;
      }
    }
    if (!visible) {
      body.append(
        emptyRow(
          searchQuery.trim() !== "" || kindFilter !== "all"
            ? t("takeoffSettings.objects.noResults")
            : t("takeoffSettings.objects.empty"),
        ),
      );
    }
    updateSegmentCounts(project);
  };

  const render = () => {
    const project = store.project;
    if (!project) return;
    renderList();
    clear(defaults);
    defaults.append(objectDefaultsStrip(project));
  };

  const requestCategoryDelete = (category: Category) => {
    const project = store.project;
    if (!project) return;
    if (project.categories.length <= 1) {
      toast(t("category.needsOne"), "warning");
      return;
    }
    const usage = store.categoryItemCount(category.id);
    const isDefault = project.settings.quantity.defaultCategoryId === category.id;
    if (usage === 0 && !isDefault) {
      const result = store.removeCategory(category.id);
      if (result.removed) {
        toast(t("category.deleteEmpty", { name: category.name }));
        render();
      }
      return;
    }

    const others = project.categories.filter((entry) => entry.id !== category.id);
    const preferred =
      others.find((entry) => entry.id === project.settings.quantity.defaultCategoryId) ?? others[0];
    const targetRow = el("label", "d-field");
    targetRow.append(el("span", "d-label", t("category.moveTo")));
    const targetSelect = el("select", "d-select");
    for (const entry of others) {
      targetSelect.append(option(entry.id, entry.name, entry.id === preferred.id));
    }
    targetRow.append(targetSelect);

    const remove = el("button", "d-btn is-small is-danger", t("category.deleteCategory"));
    remove.type = "button";
    remove.addEventListener("click", () => {
      const problem = revalidateTargetNow({
        kind: "category",
        id: category.id,
        name: category.name,
        resolve: () =>
          store.project?.categories.some((entry) => entry.id === category.id) ? category.id : null,
      });
      if (problem) {
        hideConfirm();
        toast(problem, "warning");
        return;
      }
      const result = store.removeCategory(category.id, targetSelect.value);
      if (!result.removed) {
        toast(t("category.deleteFailed"), "warning");
        return;
      }
      hideConfirm();
      toast(
        result.moved > 0
          ? t("category.deleteWithMoved", { name: category.name, count: result.moved })
          : t("category.deleteEmpty", { name: category.name }),
      );
      render();
    });

    showConfirm(
      usage > 0
        ? t("category.contains", { name: category.name, count: usage })
        : t("category.isDefault", { name: category.name }),
      [targetRow],
      remove,
      targetSelect,
    );
  };

  const requestCountTypeDelete = (id: string, label: string) => {
    const project = store.project;
    if (!project) return;
    if (isBuiltInCountType(id)) {
      toast(t("countTypeUi.builtInCannotDelete"), "warning");
      return;
    }
    const usage = countTypeItemCount(project, id);
    const removeNow = () => {
      const result = deleteCountType(id);
      if (!result.removed) {
        toast(t("countTypeUi.builtInCannotDelete"), "warning");
        return;
      }
      toast(
        result.reassigned > 0
          ? t("countTypeUi.deletedMoved", { name: label, count: result.reassigned })
          : t("countTypeUi.deleted", { name: label }),
      );
      render();
    };

    if (usage === 0) {
      removeNow();
      return;
    }

    const remove = el("button", "d-btn is-small is-danger", t("countTypeUi.deleteTitle"));
    remove.type = "button";
    remove.addEventListener("click", () => {
      const problem = revalidateTargetNow({
        kind: "countType",
        id,
        name: label,
        resolve: () => (store.project?.countTypes.some((entry) => entry.id === id) ? id : null),
      });
      hideConfirm();
      if (problem) {
        toast(problem, "warning");
        return;
      }
      removeNow();
    });
    showConfirm(t("countTypeUi.used", { name: label, count: usage }), [], remove, remove);
  };

  const showConfirm = (
    message: string,
    extra: HTMLElement[],
    action: HTMLButtonElement,
    focus: HTMLElement,
  ) => {
    clear(confirm);
    confirm.hidden = false;
    confirm.append(el("p", "inline-confirm-text", message), ...extra);
    const actions = el("div", "inline-confirm-actions");
    const cancel = el("button", "d-btn is-small is-ghost", t("common.cancel"));
    cancel.type = "button";
    cancel.addEventListener("click", hideConfirm);
    actions.append(cancel, action);
    confirm.append(actions);
    confirm.hidden = false;
    focus.focus();
  };
  const add = el("div", "takeoff-object-add");
  const addRow = el("div", "input-row");
  const addName = el("input", "d-input");
  addName.type = "text";
  addName.placeholder = t("takeoffSettings.objects.newName");
  addName.setAttribute("aria-label", t("takeoffSettings.objects.newName"));
  const addKind = el("select", "d-select");
  addKind.setAttribute("aria-label", t("takeoffSettings.objects.kind"));
  addKind.append(
    option("measure", t("takeoffSettings.objects.measured"), true),
    option("count", t("takeoffSettings.objects.counted")),
  );
  const addButton = el("button", "d-btn is-small is-primary", t("takeoffSettings.objects.add"));
  addButton.type = "button";
  const submitAdd = () => {
    const project = store.project;
    if (!project) return;
    if (addKind.value === "count") {
      const error = countTypeNameError(project.countTypes, addName.value);
      if (error) {
        toast(error, "warning");
        return;
      }
      let created = false;
      store.mutate((next) => {
        created = addCountType(next, normalizeCountTypeName(addName.value), "other") !== null;
      }, "change");
      if (!created) {
        toast(t("takeoffSettings.objects.addFailed"), "warning");
        return;
      }
    } else {
      const error = categoryNameError(project.categories, addName.value);
      if (error) {
        toast(error, "warning");
        return;
      }
      if (!store.addCategory(addName.value)) {
        toast(t("category.addFailed"), "warning");
        return;
      }
    }
    addName.value = "";
    // Reveal the new object instead of leaving it hidden behind the filter.
    searchQuery = "";
    search.value = "";
    kindFilter = "all";
    segment.setSelected("all");
    render();
    addName.focus();
  };
  addButton.addEventListener("click", submitAdd);
  addName.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submitAdd();
    }
  });
  addRow.append(addName, addKind, addButton);
  add.append(addRow);
  toolbar.append(add);
  sticky.append(toolbar, defaults);
  root.append(sticky, tableWrap, confirm);
  render();
  // A deep link from the inspector lands on the matching row.
  if (focusId) {
    requestAnimationFrame(() => requestAnimationFrame(() => focusRow(focusId)));
  }
  return root;
}

function emptyRow(message: string): HTMLTableRowElement {
  const row = el("tr", "takeoff-object-empty");
  const cell = el("td", "", message);
  cell.colSpan = 4;
  row.append(cell);
  return row;
}
