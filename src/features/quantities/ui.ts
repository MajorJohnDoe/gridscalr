import { t } from "../../i18n";
import { currentPageId } from "../../model/pages";
import type { QuantitySummary } from "../../model/quantity";
import { store } from "../../state/store";
import { clear, el, option } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { switchButton } from "../../ui/settingsControls";
import {
  quantityFiltersFor,
  resolveQuantitySummary,
  takeoffExcludedNoticeCount,
  type QuantityRowSelection,
  type QuantityTraceRequest,
} from "./model";
import type { QuantityFilters } from "../../model/quantity";
import { renderQuantityKpis, renderQuantityTable } from "./summary";
import { captureTable, restoreTable } from "./tableFocus";
import {
  quantityPanelState,
  resetQuantityPanelFilters,
  sanitizeQuantityPanelFilters,
} from "./state";

const state = quantityPanelState;

function currentSummary(): QuantitySummary | null {
  const project = store.project;
  if (!project) return null;
  state.cache = resolveQuantitySummary({
    project,
    revision: store.revision,
    currentPage: currentPageId(project, store.ui.page),
    filters: state,
    cache: state.cache,
  });
  return state.cache.summary;
}

function renderFilters(notice: HTMLElement | null, rail = false): HTMLElement {
  const project = store.project!;
  const wrap = el("div", "quantity-filters");

  const pageField = el("label", "quantity-field");
  pageField.append(el("span", "field-label", t("quantity.page")));
  const pageSelect = el("select", "select");
  pageSelect.setAttribute("aria-label", t("quantity.filterPage"));
  pageSelect.append(
    option("current", t("quantity.currentPage", { page: store.ui.page }), state.page === "current"),
    option("all", t("quantity.allPages"), state.page === "all"),
  );
  pageSelect.addEventListener("change", () => {
    state.page = pageSelect.value === "all" ? "all" : "current";
    rerender();
  });
  pageField.append(pageSelect);

  const categoryField = el("label", "quantity-field");
  categoryField.append(el("span", "field-label", t("quantity.category")));
  const categorySelect = el("select", "select");
  categorySelect.setAttribute("aria-label", t("quantity.filterCategory"));
  categorySelect.append(option("", t("quantity.allCategories"), !state.categoryId));
  for (const category of project.categories) {
    categorySelect.append(option(category.id, category.name, category.id === state.categoryId));
  }
  categorySelect.addEventListener("change", () => {
    state.categoryId = categorySelect.value;
    rerender();
  });
  categoryField.append(categorySelect);

  const roomField = el("label", "quantity-field quantity-field-wide");
  roomField.append(el("span", "field-label", t("quantity.room")));
  const roomInput = el("input", "input");
  roomInput.type = "search";
  roomInput.placeholder = t("quantity.filterRoom");
  roomInput.value = state.room;
  roomInput.setAttribute("aria-label", t("quantity.filterRoomAria"));
  roomInput.addEventListener("change", () => {
    state.room = roomInput.value;
    rerender();
  });
  roomField.append(roomInput);

  const layers = project.layers.filter((layer) => layer.kind === "measure");
  const layerDetails = el("details", "quantity-layers quantity-field-wide");
  layerDetails.setAttribute("aria-label", t("quantity.filterLayer"));
  layerDetails.open = state.layersOpen;
  layerDetails.addEventListener("toggle", () => {
    state.layersOpen = layerDetails.open;
  });
  const selectedCount = state.layerIds === null ? layers.length : state.layerIds.size;
  const layerSummary = el(
    "summary",
    "quantity-layers-summary",
    state.layerIds === null
      ? t("quantity.allLayers")
      : selectedCount === 0
        ? t("quantity.noLayers")
        : t("quantity.layersSummary", { count: selectedCount }),
  );
  layerDetails.append(layerSummary);

  const layerList = el("div", "quantity-layer-list");
  const allRow = el("label", "check-row");
  const allInput = el("input");
  allInput.type = "checkbox";
  allInput.checked = state.layerIds === null;
  allInput.addEventListener("change", () => {
    state.layerIds = allInput.checked ? null : new Set();
    rerender();
  });
  allRow.append(allInput, el("span", "", t("quantity.allMeasurementLayers")));
  layerList.append(allRow);

  for (const layer of layers) {
    const row = el("label", "check-row");
    const input = el("input");
    input.type = "checkbox";
    input.checked = state.layerIds === null || state.layerIds.has(layer.id);
    input.addEventListener("change", () => {
      const layerIds = state.layerIds;
      if (layerIds === null) {
        if (!input.checked) {
          state.layerIds = new Set(layers.map((entry) => entry.id).filter((id) => id !== layer.id));
        }
      } else {
        const next = new Set(layerIds);
        if (input.checked) next.add(layer.id);
        else next.delete(layer.id);
        state.layerIds =
          layers.length > 0 && layers.every((entry) => next.has(entry.id)) ? null : next;
      }
      rerender();
    });
    row.append(input, el("span", "", layer.name));
    layerList.append(row);
  }
  layerDetails.append(layerList);

  const hiddenSwitch = switchButton(t("quantity.includeHidden"), state.includeHidden, (checked) => {
    state.includeHidden = checked;
    rerender();
  });
  const hiddenRow = el("div", "quantity-hidden-row quantity-field-wide");
  hiddenRow.append(hiddenSwitch.element, el("span", "", t("quantity.includeHidden")));
  const hiddenGroup = el("div", "quantity-hidden-group quantity-field-wide");
  hiddenGroup.append(hiddenRow);
  if (rail) {
    const hint = el("p", "quantity-hidden-hint", t("quantity.hiddenHint"));
    hint.id = "quantity-hidden-hint";
    hiddenSwitch.element.setAttribute("aria-describedby", hint.id);
    hiddenGroup.append(hint);
  }

  const actions = el("div", "quantity-filter-actions quantity-field-wide");
  const reset = el("button", "btn btn-small btn-ghost", t("quantity.resetFilters"));
  reset.type = "button";
  reset.addEventListener("click", () => {
    resetQuantityPanelFilters();
    rerender();
  });
  actions.append(reset);

  wrap.append(pageField, categoryField, roomField, layerDetails, rail ? hiddenGroup : hiddenRow);
  if (notice) wrap.append(notice);
  wrap.append(actions);
  return wrap;
}

function renderNotice(summary: QuantitySummary): HTMLElement | null {
  const notes: string[] = [];
  if (state.includeHidden) {
    notes.push(t("quantity.hiddenIncludedWarning"));
  } else if (summary.hiddenExcluded > 0) {
    notes.push(t("quantity.hiddenExcluded", { count: summary.hiddenExcluded }));
  }
  if (summary.uncalibratedExcluded > 0) {
    notes.push(t("quantity.uncalibratedExcluded", { count: summary.uncalibratedExcluded }));
  }
  const excludedCount = takeoffExcludedNoticeCount(summary);
  if (excludedCount > 0) {
    notes.push(t("quantity.takeoffExcluded", { count: excludedCount }));
  }
  if (!notes.length) return null;
  const notice = el("div", "quantity-notice quantity-field-wide");
  notice.setAttribute("role", "status");
  notice.innerHTML = icon("info", 12);
  notice.append(el("span", "", notes.join(" · ")));
  if (excludedCount > 0 && state.onShowTakeoffExcluded) {
    const show = el("button", "btn btn-small btn-ghost quantity-notice-action", t("common.show"));
    show.type = "button";
    show.setAttribute("aria-label", t("quantity.takeoffExcludedShow", { count: excludedCount }));
    show.addEventListener("click", () => state.onShowTakeoffExcluded?.());
    notice.append(show);
  }
  return notice;
}

function rerender(): void {
  if (!state.activeContainer) return;
  renderQuantitiesBody(state.activeContainer);
}

function renderQuantitiesBody(body: HTMLElement): void {
  const project = store.project;
  if (!project) return;
  sanitizeQuantityPanelFilters(state, project);
  const captured = captureTable(body, state.activeRail);
  clear(body);
  const rail = state.activeRail;
  if (rail) clear(rail);
  const summary = currentSummary();
  if (!summary) return;
  const panel = el("div", "quantity-panel");
  const filters = quantityFiltersFor(currentPageId(project, store.ui.page), state);
  const onTrace = state.onTraceQuantity
    ? (request: QuantityTraceRequest) => state.onTraceQuantity?.(request, filters)
    : undefined;
  const notice = renderNotice(summary);
  panel.append(renderQuantityKpis(summary, onTrace));
  if (rail) {
    rail.append(renderFilters(null, true));
    if (notice) panel.append(notice);
  } else {
    panel.append(renderFilters(notice));
  }
  const tableWrap = el("div", "quantity-table-wrap");
  // The table body is the dialog's one scroll region: keep it keyboard-operable.
  tableWrap.tabIndex = 0;
  tableWrap.setAttribute("role", "region");
  tableWrap.setAttribute("aria-label", t("quantity.tableRegionLabel"));
  tableWrap.append(renderQuantityTable(summary, onTrace, state.rowSelection ?? undefined));
  panel.append(tableWrap);
  body.append(panel);
  restoreTable(body, captured);
  state.onSummaryRendered?.(summary, filters);
}

export interface QuantitiesMountOptions {
  /** Opens the Markups list on the outside-takeoff preset (host-owned navigation). */
  onShowTakeoffExcluded?: () => void;
  /** Shows the source trace for a clicked KPI or order row (host-owned). */
  onTraceQuantity?: (request: QuantityTraceRequest, filters: QuantityFilters) => void;
  /** Optional rail mount: filters render there and the panel keeps KPIs, notices and table. */
  rail?: HTMLElement;
  /** Called after every rendered summary with the exact filters that produced it. */
  onSummaryRendered?: (summary: QuantitySummary, filters: QuantityFilters) => void;
  /** Workspace row selection/trace hooks; legacy inline mounts leave this unset. */
  rowSelection?: QuantityRowSelection;
}

/** Re-renders the mounted panel in place (session filter reset / restore refresh). */
export function refreshQuantitiesPanel(): void {
  if (state.activeContainer) renderQuantitiesBody(state.activeContainer);
}

export function unmountQuantities(): void {
  if (state.activeRail) clear(state.activeRail);
  state.activeContainer = null;
  state.activeRail = null;
  state.onShowTakeoffExcluded = null;
  state.onTraceQuantity = null;
  state.onSummaryRendered = null;
  state.rowSelection = null;
}

export function mountQuantities(
  container: HTMLElement,
  options: QuantitiesMountOptions = {},
): void {
  const project = store.project;
  if (!project) return;
  const identity = `${project.id}\u0000${project.documents.map((document) => document.sha256).join("+")}`;
  if (identity !== state.projectIdentity) {
    state.projectIdentity = identity;
    resetQuantityPanelFilters();
  }
  const nextRail = options.rail ?? null;
  if (state.activeRail && state.activeRail !== nextRail) clear(state.activeRail);
  state.activeContainer = container;
  state.activeRail = nextRail;
  state.onShowTakeoffExcluded = options.onShowTakeoffExcluded ?? null;
  state.onTraceQuantity = options.onTraceQuantity ?? null;
  state.onSummaryRendered = options.onSummaryRendered ?? null;
  state.rowSelection = options.rowSelection ?? null;
  renderQuantitiesBody(container);
}
