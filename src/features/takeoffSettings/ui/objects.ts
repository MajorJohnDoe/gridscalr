import { categoryNameError } from "../../../model/categories";
import {
  addCountType,
  countTypeItemCount,
  countTypeNameError,
  isBuiltInCountType,
  normalizeCountTypeName,
} from "../../../model/countTypes";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { segmentedControl } from "../../../ui/settingsControls";
import { dialogSearch } from "../../../ui/settingsLayout";
import { toast } from "../../../ui/toast";
import { revalidateTargetNow } from "../../../ui/dialogs";
import { adaptCountedRow, objectEmptyRow } from "../../../ui/objectRowControls";
import { t, type MessageKey } from "../../../i18n";
import { countTypeObjectRows, deleteCountType } from "../../countTypes";
import { categoryObjectRows } from "./categoryRows";
import { objectGroupRow } from "./groupRow";
import { objectDefaultsStrip } from "./objectDefaults";
import { objectAddForm, objectHead } from "./objectHeader";
import { createObjectDeleteActions } from "./objectDelete";
import {
  categoryFieldLabels,
  countTypeFieldLabels,
  objectKindCounts,
  objectNameMatches,
  type ObjectKindFilter,
} from "../model";

/** Shared V5 Objects view for the Mängd lens (5 columns) and settings tab (6). */

let sectionSequence = 0;

export function objectsSection(
  focusId?: string,
  layout: "lens" | "settings" = "settings",
  focusControl = "name",
): HTMLElement {
  const root = el("section", "settings-section d-settings-section takeoff-objects");
  const idPrefix = `takeoff-objects-${++sectionSequence}`;
  const editing = new Set<string>();
  let kindFilter: ObjectKindFilter = "all";
  let searchQuery = "";
  const matchesSearch = (name: string) => objectNameMatches(name, searchQuery);

  const searchControl = dialogSearch(
    t("takeoffSettings.objects.searchAria"),
    t("takeoffSettings.objects.searchPlaceholder"),
  );
  searchControl.element.classList.add("takeoff-object-search");
  const search = searchControl.input;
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

  const { nodes, newButton } = objectHead(layout, searchControl.element);
  root.append(...nodes);
  const { add, addName, addKind, addButton, setAddOpen } = objectAddForm(idPrefix, newButton);
  root.append(add);

  const toolbar = el("div", "takeoff-object-toolbar d-inline");
  if (layout === "lens") toolbar.append(searchControl.element);
  toolbar.append(segment.element);
  root.append(toolbar);

  const defaults = el("div", "takeoff-object-defaults-slot");
  root.append(defaults);

  const tableWrap = el("div", "takeoff-object-table-wrap d-table-wrap");
  const table = el("table", "takeoff-object-table d-table");
  const columnKeys =
    layout === "settings"
      ? ([
          "nameColumn",
          "kindColumn",
          "unitColumn",
          "standardColumn",
          "usageColumn",
          "actionsColumn",
        ] as const)
      : (["nameColumn", "kindColumn", "standardColumn", "appliesColumn", "actionsColumn"] as const);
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

  const revealControl = (id: string, control: string): HTMLElement | null => {
    let row = findRow(id);
    if (!row && (searchQuery.trim() !== "" || kindFilter !== "all")) {
      searchQuery = "";
      search.value = "";
      kindFilter = "all";
      segment.setSelected("all");
      editing.add(id);
      renderList();
      row = findRow(id);
    }
    if (!row) return null;
    if (["name", "waste", "rounding", "glyph"].includes(control)) {
      // Counted legacy rows keep inline controls until L2; measured rows open it.
      const inline = row.querySelector<HTMLElement>(`[data-object-control="${control}"]`);
      if (inline) return inline;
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
    layout,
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
    let visible = 0;
    if (kindFilter !== "counted") {
      const rows = categoryObjectRows({
        ...install,
        onDelete: (category) => deletes.requestCategoryDelete(category),
        appliesTo: (cid) => categoryFieldLabels(project, cid),
        nameMatches: matchesSearch,
      });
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
        onDelete: requestCountTypeDelete,
        appliesTo: (cid) => countTypeFieldLabels(project, cid),
        nameMatches: matchesSearch,
      }).map((row) => adaptCountedRow(row, layout));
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
      body.append(
        objectEmptyRow(
          searchQuery.trim() !== "" || kindFilter !== "all"
            ? t("takeoffSettings.objects.noResults")
            : t("takeoffSettings.objects.empty"),
          columns,
        ),
      );
    }
    updateSegmentCounts(project);
  };

  const render = (focus?: { id: string; control: string }) => {
    const project = store.project;
    if (!project) return;
    renderList();
    clear(defaults);
    defaults.append(objectDefaultsStrip(project));
    if (focus) focusObjectControl(focus.id, focus.control);
  };
  const deletes = createObjectDeleteActions({
    confirm,
    rerender: () => render(),
  });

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
      deletes.hideConfirm();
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
    cancel.addEventListener("click", () => deletes.hideConfirm());
    actions.append(cancel, action);
    confirm.append(actions);
    confirm.hidden = false;
    focus.focus();
  };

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
  root.append(tableWrap, note, confirm);
  render();
  if (focusId) {
    // Open the row's edit panel synchronously so a lens deep-link selector can
    // land immediately; Settings delays focus until after mount settles.
    revealControl(focusId, focusControl);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => focusObjectControl(focusId, focusControl)),
    );
  }
  return root;
}
