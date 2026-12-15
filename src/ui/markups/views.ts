import { t } from "../../i18n";
import { makeId } from "../../model/calibration";
import {
  BUILT_IN_TAKEOFF_EXCLUDED_VIEW_ID,
  MARKUPS_COLUMN_IDS,
  defaultMarkupsViewSettings,
  markupsColumnLabel,
  markupsSettingsEqual,
  normalizeMarkupsColumns,
  normalizeMarkupsTakeoffState,
  normalizePinnedViewIds,
  settingsForView,
  takeoffExcludedPresetSettings,
  togglePinnedView,
  uniqueMarkupsViewName,
  viewFromSettings,
} from "../../model/markups";
import type { MarkupsColumnId, MarkupsView, Project } from "../../model/types";
import { addMarkupsView, replaceMarkupsViews, upsertMarkupsView } from "../../model/commands/views";
import { store } from "../../state/store";
import { showModal, textDialog } from "../dialogs";
import { el, option } from "../dom";
import { icon } from "../icons";
import type { PanelActions } from "../panels";
import {
  loadActiveViewId,
  loadPinnedViewIds,
  markupsState,
  saveActiveViewId,
  savePinnedViewIds,
} from "./state";

export function syncProject(project: Project): void {
  if (project.id !== markupsState.currentProjectId) {
    markupsState.currentProjectId = project.id;
    markupsState.activeBuiltinViewId = null;
    markupsState.collapsedGroups.clear();
    markupsState.pinnedViewIds = normalizePinnedViewIds(
      loadPinnedViewIds(project.id),
      project.markupsViews,
    );
    const stored = loadActiveViewId(project.id);
    const view = stored ? project.markupsViews.find((entry) => entry.id === stored) : undefined;
    if (view) {
      markupsState.activeViewId = view.id;
      markupsState.settings = settingsForView(view);
    } else {
      markupsState.activeViewId = null;
      markupsState.settings = defaultMarkupsViewSettings();
    }
    markupsState.viewDirty = false;
    return;
  }

  const activeView = markupsState.activeViewId
    ? project.markupsViews.find((entry) => entry.id === markupsState.activeViewId)
    : undefined;
  if (markupsState.activeViewId && !activeView) {
    markupsState.activeViewId = null;
    markupsState.activeBuiltinViewId = null;
    markupsState.settings = defaultMarkupsViewSettings();
    markupsState.viewDirty = false;
    saveActiveViewId(project.id, null);
    return;
  }
  if (activeView && !markupsState.viewDirty) {
    const storedSettings = settingsForView(activeView);
    if (!markupsSettingsEqual(markupsState.settings, storedSettings))
      markupsState.settings = storedSettings;
  }
  // A view removed from the project also loses its local favourite mark.
  const pinned = normalizePinnedViewIds(markupsState.pinnedViewIds, project.markupsViews);
  if (pinned.length !== markupsState.pinnedViewIds.length) {
    markupsState.pinnedViewIds = pinned;
    savePinnedViewIds(project.id, pinned);
  }
  if (
    markupsState.settings.categoryId &&
    !project.categories.some((entry) => entry.id === markupsState.settings.categoryId)
  ) {
    markupsState.settings.categoryId = null;
  }
  if (
    markupsState.settings.countType &&
    !project.countTypes.some((entry) => entry.id === markupsState.settings.countType)
  ) {
    markupsState.settings.countType = null;
  }
}

export function markViewDirty(): void {
  markupsState.viewDirty = true;
  updateViewControls();
}

export function activeViewPinned(): boolean {
  return Boolean(
    markupsState.activeViewId && markupsState.pinnedViewIds.includes(markupsState.activeViewId),
  );
}

export function togglePinnedActiveView(actions: PanelActions): void {
  const project = store.project;
  const viewId = markupsState.activeViewId;
  if (!project || !viewId) return;
  markupsState.pinnedViewIds = togglePinnedView(markupsState.pinnedViewIds, viewId);
  savePinnedViewIds(project.id, markupsState.pinnedViewIds);
  actions.refresh();
}

export function updateViewControls(): void {
  updatePinButton();
  if (markupsState.viewDirtyEl)
    markupsState.viewDirtyEl.hidden = !(markupsState.viewDirty && markupsState.activeViewId);
  if (markupsState.saveViewBtn) {
    markupsState.saveViewBtn.disabled =
      Boolean(markupsState.activeViewId) && !markupsState.viewDirty;
    markupsState.saveViewBtn.title = markupsState.activeViewId
      ? t("markups.saveCurrent")
      : t("markups.saveAsView");
  }
}

function updatePinButton(): void {
  const button = markupsState.pinViewBtn;
  if (!button) return;
  const active = Boolean(markupsState.activeViewId);
  const pinned = activeViewPinned();
  button.disabled = !active;
  button.setAttribute("aria-pressed", String(pinned));
  button.classList.toggle("is-pinned", pinned);
  button.innerHTML = icon(pinned ? "starFilled" : "star", 14);
  button.title = pinned ? t("markups.unpinView") : t("markups.pinView");
  button.setAttribute("aria-label", button.title);
}

export function applyView(viewId: string | null, actions: PanelActions): void {
  const project = store.project;
  const view = viewId ? project?.markupsViews.find((entry) => entry.id === viewId) : undefined;
  markupsState.activeViewId = view?.id ?? null;
  markupsState.activeBuiltinViewId = null;
  markupsState.settings = view ? settingsForView(view) : defaultMarkupsViewSettings();
  markupsState.viewDirty = false;
  markupsState.collapsedGroups.clear();
  saveActiveViewId(project?.id ?? null, markupsState.activeViewId);
  actions.refresh();
}

/**
 * Applies the built-in "Outside takeoff" preset: session settings only, so
 * the project file gains nothing unless the user saves a copy of the view.
 */
export function applyBuiltInTakeoffExcludedView(actions: PanelActions): void {
  const project = store.project;
  if (!project) return;
  markupsState.activeViewId = null;
  markupsState.activeBuiltinViewId = BUILT_IN_TAKEOFF_EXCLUDED_VIEW_ID;
  markupsState.settings = takeoffExcludedPresetSettings();
  markupsState.viewDirty = false;
  markupsState.collapsedGroups.clear();
  saveActiveViewId(project.id, null);
  actions.refresh();
}

export async function saveViewAs(actions: PanelActions): Promise<void> {
  const project = store.project;
  if (!project) return;
  const suggested = uniqueMarkupsViewName(
    project.markupsViews,
    t("markups.defaultViewName", { number: project.markupsViews.length + 1 }),
  );
  const requested = await textDialog(
    t("markups.saveViewTitle"),
    t("markups.saveViewNote"),
    suggested,
    t("markups.viewName"),
  );
  if (!requested) return;
  const latest = store.project;
  if (!latest) return;
  const name = uniqueMarkupsViewName(latest.markupsViews, requested);
  const view = viewFromSettings(makeId("view"), name, markupsState.settings);
  markupsState.activeViewId = view.id;
  markupsState.activeBuiltinViewId = null;
  markupsState.viewDirty = false;
  saveActiveViewId(latest.id, view.id);
  store.mutate((current) => {
    addMarkupsView(current, view);
  }, "change");
  actions.refresh();
}

export function saveCurrentView(actions: PanelActions): void {
  const project = store.project;
  if (!project) return;
  if (!markupsState.activeViewId) {
    void saveViewAs(actions);
    return;
  }
  const existing = project.markupsViews.find((view) => view.id === markupsState.activeViewId);
  if (!existing) {
    markupsState.activeViewId = null;
    void saveViewAs(actions);
    return;
  }
  const next = viewFromSettings(existing.id, existing.name, markupsState.settings);
  markupsState.viewDirty = false;
  updateViewControls();
  store.mutate((current) => {
    upsertMarkupsView(current, next);
  }, "change");
  actions.refresh();
}

/**
 * The takeoff-state filter control, built here with the other view controls
 * so the panel only places it in the toolbar. Changing it marks the active
 * view dirty like every other filter.
 */
export function takeoffFilterSelect(refreshTable: () => void): HTMLSelectElement {
  const select = el("select", "select markups-takeoff-filter");
  select.setAttribute("aria-label", t("markups.filterTakeoff"));
  const takeoffState = normalizeMarkupsTakeoffState(markupsState.settings.takeoffState);
  select.append(
    option("all", t("markups.takeoffAll"), takeoffState === "all"),
    option("included", t("markups.takeoffIncluded"), takeoffState === "included"),
    option("excluded", t("markups.takeoffExcluded"), takeoffState === "excluded"),
  );
  select.value = takeoffState;
  select.addEventListener("change", () => {
    markupsState.settings.takeoffState = normalizeMarkupsTakeoffState(select.value);
    markupsState.collapsedGroups.clear();
    markViewDirty();
    refreshTable();
  });
  return select;
}

export function openColumnsDialog(actions: PanelActions): void {
  const body = el("div", "markups-columns-dialog");
  const checks = new Map<MarkupsColumnId, HTMLInputElement>();
  for (const id of MARKUPS_COLUMN_IDS) {
    const label = el("label", "markups-column-option");
    const check = el("input");
    check.type = "checkbox";
    check.checked = markupsState.settings.columns.includes(id);
    check.disabled = id === "name";
    if (id === "name") check.checked = true;
    checks.set(id, check);
    label.append(check, el("span", "", markupsColumnLabel(id)));
    body.append(label);
  }
  body.append(el("p", "modal-hint", t("markups.columnsNote")));
  void showModal({
    title: t("markups.columnsTitle"),
    subtitle: t("markups.columnsIntro"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.apply"), value: "apply", primary: true },
    ],
  }).then((value) => {
    if (value !== "apply") return;
    markupsState.settings.columns = normalizeMarkupsColumns(
      MARKUPS_COLUMN_IDS.filter((id) => checks.get(id)?.checked),
    );
    markupsState.collapsedGroups.clear();
    markViewDirty();
    actions.refresh();
  });
}

export function openManageViews(project: Project, actions: PanelActions): void {
  const body = el("div", "markups-view-manager");
  if (!project.markupsViews.length) {
    body.append(el("p", "modal-message", t("markups.noViews")));
  }
  const rows: Array<{
    view: MarkupsView;
    name: HTMLInputElement;
    remove: HTMLInputElement;
    row: HTMLElement;
  }> = [];
  for (const view of project.markupsViews) {
    const row = el("div", "markups-view-row");
    const name = el("input", "input");
    name.type = "text";
    name.maxLength = 60;
    name.value = view.name;
    name.setAttribute("aria-label", t("markups.viewNameAria", { name: view.name }));
    const removeLabel = el("label", "markups-view-remove");
    const remove = el("input");
    remove.type = "checkbox";
    removeLabel.append(remove, el("span", "", t("common.remove")));
    remove.addEventListener("change", () => {
      name.disabled = remove.checked;
      row.classList.toggle("is-removed", remove.checked);
    });
    row.append(name, removeLabel);
    body.append(row);
    rows.push({ view, name, remove, row });
  }
  body.append(el("p", "modal-hint", t("markups.viewsNote")));
  void showModal({
    title: t("markups.viewsTitle"),
    subtitle: t("markups.viewsIntro"),
    body,
    wide: true,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.apply"), value: "apply", primary: true },
    ],
    onValidate: () => {
      const kept = rows.filter((entry) => !entry.remove.checked);
      const names = kept.map((entry) => entry.name.value.replace(/\s+/g, " ").trim().slice(0, 60));
      if (names.some((name) => !name)) return t("markups.viewNameRequired");
      const keys = names.map((name) => name.toLocaleLowerCase());
      if (new Set(keys).size !== keys.length) return t("markups.viewNameUnique");
      return null;
    },
  }).then((value) => {
    if (value !== "apply") return;
    const kept = rows.filter((entry) => !entry.remove.checked);
    const activeRemoved = Boolean(
      markupsState.activeViewId &&
      kept.every((entry) => entry.view.id !== markupsState.activeViewId),
    );
    if (activeRemoved) {
      markupsState.activeViewId = null;
      markupsState.settings = defaultMarkupsViewSettings();
      markupsState.viewDirty = false;
      markupsState.collapsedGroups.clear();
      saveActiveViewId(project.id, null);
    }
    const names = new Map(
      kept.map((entry) => [
        entry.view.id,
        entry.name.value.replace(/\s+/g, " ").trim().slice(0, 60),
      ]),
    );
    store.mutate((current) => {
      replaceMarkupsViews(
        current,
        kept.map((entry) => {
          const source =
            current.markupsViews.find((view) => view.id === entry.view.id) ?? entry.view;
          return { ...source, name: names.get(entry.view.id) ?? source.name };
        }),
      );
    }, "change");
    actions.refresh();
  });
}
