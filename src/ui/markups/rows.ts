import { countTypeLabel } from "../../model/countTypes";
import {
  PROVENANCE_COLUMN,
  markupsProvenanceCell,
  type MarkupsDisplayColumn,
  type ProvenanceSummary,
} from "../../features/importProvenance";
import {
  INSPECTION_STATUSES,
  inspectionStatusColor,
  inspectionStatusLabel,
  symbolCategoryLabel,
  symbolCategoryOf,
} from "../../features/schematics";
import { t } from "../../i18n";
import { selectionAfterClick } from "../../features/listInteraction";
import { categoryForItem } from "../../model/categories";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import { setItemsLocked, setItemsStatus, setItemsVisible } from "../../model/commands";
import { setItemLabel } from "../../model/commands/editorLabels";
import { formatTimestamp } from "../../model/dates";
import { currentPageId, pageDisplayName, pageNumber } from "../../model/pages";
import {
  findItem,
  isMeasurementKind,
  itemIsLocked,
  itemIsVisible,
  layerLockedOnPage,
  layerVisibleOnPage,
  moveItemsToLayer,
  moveTargetLayers,
} from "../../model/layers";
import { itemKindLabel, itemLabel, itemMetrics, itemScaleWarning } from "../../model/measure";
import { isCountedInTakeoff } from "../../model/takeoff";
import { selectionKey } from "../../model/selection";
import type { InspectionStatus, Project, SelectionRef } from "../../model/types";
import { store } from "../../state/store";
import { el, option } from "../dom";
import { icon } from "../icons";
import { markupIcon } from "../itemIcon";
import { layerAction } from "../layerList";
import type { PanelActions } from "../panels";
import { showSelectionMenuAt } from "../selectionMenu";
import { itemIconColor } from "../symbolColor";
import {
  compareRows as compareRowModel,
  filteredRows as filterMarkupRows,
  groupValue,
  sortValue,
  type MarkupRow,
} from "./rowModel";
import { markupsState } from "./state";

export { groupValue, sortValue };
export type { MarkupRow };

export function filteredRows(project: Project): MarkupRow[] {
  return filterMarkupRows(project, markupsState.settings, currentPageId(project, store.ui.page));
}

export function compareRows(a: MarkupRow, b: MarkupRow, project: Project): number {
  return compareRowModel(a, b, project, markupsState.settings.sort);
}

export function beginMarkupRename(label: HTMLElement, itemId: string, fallback: string): void {
  if (store.readOnly || label.querySelector(".markups-name-input")) return;
  const project = store.project;
  const found = project ? findItem(project, itemId) : undefined;
  if (!found || itemIsLocked(found.item, found.layer)) return;
  const input = el("input", "markups-name-input");
  input.value = label.textContent ?? "";
  input.placeholder = fallback;
  label.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (commit: boolean) => {
    if (done || !input.isConnected) return;
    done = true;
    const value = input.value.trim();
    if (commit && value !== (label.textContent ?? "")) {
      store.mutate((project) => {
        setItemLabel(project, itemId, value);
      }, "change");
    } else {
      input.replaceWith(label);
    }
  };
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      finish(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    }
  });
  input.addEventListener("blur", () => finish(true));
  input.addEventListener("click", (event) => event.stopPropagation());
  input.addEventListener("dblclick", (event) => event.stopPropagation());
}

function keyToRef(key: string): SelectionRef {
  const [layerId, itemId] = key.split("\u0000");
  return { layerId, itemId };
}

export function markupRowElement(
  row: MarkupRow,
  columns: MarkupsDisplayColumn[],
  actions: PanelActions,
  refreshRows: () => void,
  /** Every rendered row in display order; the table itself is virtualised. */
  rowOrder: MarkupRow[] = [],
  /** Valid provenance for the visible pages, built once per table render. */
  provenance: ReadonlyMap<string, ProvenanceSummary> = new Map(),
): HTMLTableRowElement {
  const project = store.project!;
  const hierarchy = buildLayerHierarchy(project.layers);
  const { item, layer } = row;
  const ref = { layerId: layer.id, itemId: item.id };
  const labelText = itemLabel(item, project);
  const category = isMeasurementKind(item.kind) ? categoryForItem(project, item) : undefined;
  const metrics = itemMetrics(item, project);
  const deduction = item.kind === "area" && item.areaMode === "subtract";
  const takeoffExcluded = !isCountedInTakeoff(item);
  const hidden = !itemIsVisible(item, layer, hierarchy);
  const locked = itemIsLocked(item, layer, hierarchy);
  const layerShown = layerVisibleOnPage(layer, item.pageId, hierarchy);
  const layerLocked = layerLockedOnPage(layer, item.pageId, hierarchy);

  const tr = el("tr", "markups-row");
  tr.dataset.itemId = item.id;
  tr.dataset.layerId = layer.id;
  tr.tabIndex = 0;
  tr.setAttribute("aria-keyshortcuts", "Shift+F10");
  tr.classList.toggle("is-selected", store.isSelected(ref));
  tr.setAttribute("aria-selected", String(store.isSelected(ref)));
  tr.classList.toggle("is-hidden", hidden);
  tr.classList.toggle("is-locked", locked);
  tr.classList.toggle("is-deduction", deduction);
  tr.classList.toggle("is-takeoff-excluded", takeoffExcluded);
  tr.dataset.takeoffExcluded = String(takeoffExcluded);

  const label = el("span", "markups-item-label", labelText);
  const cells = new Map<MarkupsDisplayColumn, HTMLTableCellElement>();

  const nameCell = el("td", "markups-name-cell");
  const nameWrap = el("div", "markups-name");
  const itemIcon = el("span", "markups-item-icon");
  itemIcon.innerHTML = icon(markupIcon(item.kind), 14);
  itemIcon.style.color = itemIconColor(item);
  label.title = t("markups.itemTitle", { label: labelText });
  const rename = el("button", "markups-rename");
  rename.type = "button";
  rename.title = t("markups.rename");
  rename.setAttribute("aria-label", t("markups.renameAria", { name: labelText }));
  rename.innerHTML = icon("text", 11);
  rename.addEventListener("click", (event) => {
    event.stopPropagation();
    beginMarkupRename(label, item.id, labelText);
  });
  nameWrap.append(itemIcon, label, rename);
  if (deduction) nameWrap.append(el("span", "markups-deduct", t("context.deduct")));
  // Takeoff state is never colour alone: an excluded row shows the crossed
  // calculator with its text, an included row carries the same words for
  // assistive tech without changing the visual density of normal rows.
  if (takeoffExcluded) {
    const badge = el("span", "markups-takeoff-state");
    badge.innerHTML = icon("calculatorOff", 12);
    badge.append(el("span", "", t("markups.takeoffExcluded")));
    nameWrap.append(badge);
  } else {
    nameWrap.append(el("span", "markups-visually-hidden", t("markups.takeoffIncluded")));
  }
  nameCell.append(nameWrap);
  cells.set("name", nameCell);

  cells.set("type", el("td", "markups-type", itemKindLabel(item.kind)));

  const itemPage = pageNumber(project, item.pageId);
  const pageCell = el("td", "markups-page", `p.${itemPage}`);
  const pageName = pageDisplayName(project, item.pageId);
  if (pageName) pageCell.title = t("markups.pageWithName", { page: itemPage, name: pageName });
  cells.set("page", pageCell);

  const layerCell = el("td", "markups-layer-cell");
  const layerSelect = el("select", "markups-layer-select");
  layerSelect.setAttribute("aria-label", t("markups.layerFor", { name: labelText }));
  layerSelect.title = t("markups.moveLayer");
  for (const candidate of moveTargetLayers(project, layer.kind, [item.pageId])) {
    const candidateOption = option(candidate.id, candidate.name, candidate.id === layer.id);
    if (candidate.id !== layer.id && layerLockedOnPage(candidate, item.pageId, hierarchy)) {
      candidateOption.disabled = true;
    }
    layerSelect.append(candidateOption);
  }
  layerSelect.disabled = locked || store.readOnly;
  layerSelect.addEventListener("click", (event) => event.stopPropagation());
  layerSelect.addEventListener("change", (event) => {
    event.stopPropagation();
    const target = layerSelect.value;
    if (store.isSelected(ref) && store.ui.selection.length > 1) {
      actions.moveSelectionToLayer(target);
      return;
    }
    let moved = 0;
    store.mutate((project) => {
      const result = moveItemsToLayer(project, [ref], target);
      moved = result.moved;
    }, "change");
    if (moved) store.setSelection({ layerId: target, itemId: item.id });
    else refreshRows();
  });
  layerCell.append(layerSelect);
  cells.set("layer", layerCell);

  const valueCell = el("td", "markups-value");
  valueCell.append(document.createTextNode(metrics?.primary ?? "–"));
  const scaleWarning = itemScaleWarning(item, project);
  if (scaleWarning) {
    const badge = el("span", "scale-warning");
    badge.innerHTML = icon("warning", 11);
    badge.title = scaleWarning;
    badge.setAttribute("role", "img");
    badge.setAttribute("aria-label", scaleWarning);
    valueCell.append(badge);
  }
  cells.set("value", valueCell);

  cells.set(
    "countType",
    el(
      "td",
      "markups-count-type",
      item.kind === "count" ? countTypeLabel(project, item.countType) : "–",
    ),
  );

  const categoryCell = el(
    "td",
    "markups-category",
    item.kind === "symbol"
      ? symbolCategoryLabel(symbolCategoryOf(item.symbolId))
      : (category?.name ?? "–"),
  );
  cells.set("category", categoryCell);

  const roomCell = el("td", "markups-room", item.room ?? "–");
  cells.set("room", roomCell);

  const statusCell = el("td", "markups-status-cell");
  if (item.kind === "symbol") {
    const status = el("select", "markups-status-select");
    status.setAttribute("aria-label", t("markups.statusFor", { name: labelText }));
    status.title = locked ? t("markups.statusLocked") : t("markups.inspectionStatus");
    status.append(option("", t("markups.notAssessed"), !item.status));
    for (const inspection of INSPECTION_STATUSES) {
      status.append(
        option(inspection, inspectionStatusLabel(inspection), item.status === inspection),
      );
    }
    status.disabled = locked || store.readOnly;
    status.style.color = inspectionStatusColor(item.status ?? undefined);
    status.addEventListener("click", (event) => event.stopPropagation());
    status.addEventListener("change", (event) => {
      event.stopPropagation();
      const bulk = store.isSelected(ref) && store.ui.selection.length > 1;
      const targets = bulk ? store.ui.selection : [ref];
      store.mutate((project) => {
        setItemsStatus(project, targets, status.value ? (status.value as InspectionStatus) : null);
      }, "change");
    });
    statusCell.append(status);
  } else {
    statusCell.textContent = "–";
  }
  cells.set("status", statusCell);

  const createdCell = el("td", "markups-time", formatTimestamp(item.createdAt));
  createdCell.title = item.createdAt ?? "";
  cells.set("created", createdCell);

  const modifiedCell = el("td", "markups-time", formatTimestamp(item.updatedAt));
  modifiedCell.title = item.updatedAt ?? "";
  cells.set("modified", modifiedCell);

  const visibleCell = el("td", "markups-flag-cell");
  const eye = layerAction(
    hidden ? "eyeOff" : "eye",
    layerShown
      ? hidden
        ? t("markups.showItem")
        : t("markups.hideItem")
      : t("markups.layerHiddenOnPage", { page: pageNumber(project, item.pageId) }),
  );
  eye.classList.toggle("is-on", !hidden);
  eye.disabled = !layerShown || store.readOnly;
  eye.addEventListener("click", (event) => {
    event.stopPropagation();
    const next = item.visible === false;
    store.mutate((project) => {
      setItemsVisible(project, [ref], next);
    }, "change");
  });
  visibleCell.append(eye);
  cells.set("visible", visibleCell);

  const lockedCell = el("td", "markups-flag-cell");
  const lock = layerAction(
    locked ? "lock" : "unlock",
    layerLocked
      ? t("markups.layerLockedOnPage", { page: pageNumber(project, item.pageId) })
      : locked
        ? t("markups.unlockItem")
        : t("markups.lockItem"),
  );
  lock.classList.toggle("is-locked", locked);
  lock.disabled = layerLocked || store.readOnly;
  lock.addEventListener("click", (event) => {
    event.stopPropagation();
    const next = item.locked !== true;
    store.mutate((project) => {
      setItemsLocked(project, [ref], next);
    }, "change");
  });
  lockedCell.append(lock);
  cells.set("locked", lockedCell);

  cells.set(PROVENANCE_COLUMN, markupsProvenanceCell(provenance.get(item.pageId) ?? null));

  for (const column of columns) {
    const cell = cells.get(column);
    if (cell) tr.append(cell);
  }

  const navigate = () => actions.navigateToItem(item.pageId, layer.id, item.id);
  tr.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, select, input, textarea")) return;
    if (event.shiftKey) {
      const entries = rowOrder.length
        ? rowOrder.map((entry) => ({
            id: selectionKey({ layerId: entry.layer.id, itemId: entry.item.id }),
            ref: { layerId: entry.layer.id, itemId: entry.item.id },
          }))
        : Array.from(
            (tr.closest("tbody") ?? document).querySelectorAll<HTMLElement>("tr.markups-row"),
          ).flatMap((row) => {
            const layerId = row.dataset.layerId;
            const itemId = row.dataset.itemId;
            if (!layerId || !itemId) return [];
            return [{ id: selectionKey({ layerId, itemId }), ref: { layerId, itemId } }];
          });
      const anchor = markupsState.rangeAnchor;
      const next = selectionAfterClick(
        entries,
        store.ui.selection.map((entry) => selectionKey(entry)),
        anchor ? selectionKey(anchor) : null,
        selectionKey(ref),
        "range",
      );
      if (pageNumber(project, item.pageId) !== store.ui.page) {
        actions.goToPage(pageNumber(project, item.pageId), false);
      }
      store.setSelectionMany(next.ids.map(keyToRef));
      markupsState.rangeAnchor = ref;
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      if (pageNumber(project, item.pageId) !== store.ui.page) {
        actions.goToPage(pageNumber(project, item.pageId), false);
      }
      store.toggleSelection(ref);
      markupsState.rangeAnchor = ref;
      return;
    }
    markupsState.rangeAnchor = ref;
    navigate();
  });
  tr.addEventListener("dblclick", (event) => {
    if ((event.target as HTMLElement | null)?.closest(".markups-item-label")) {
      event.preventDefault();
      event.stopPropagation();
      beginMarkupRename(label, item.id, labelText);
    }
  });
  tr.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (!store.isSelected(ref)) store.setSelection(ref);
    showSelectionMenuAt(event.clientX, event.clientY, actions);
  });
  tr.addEventListener("keydown", (event) => {
    if (event.target !== tr) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      navigate();
    } else if (event.key === "F2") {
      event.preventDefault();
      event.stopPropagation();
      beginMarkupRename(label, item.id, labelText);
    } else if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      if (!store.isSelected(ref)) store.setSelection(ref);
      markupsState.rangeAnchor = ref;
      const rect = tr.getBoundingClientRect();
      showSelectionMenuAt(rect.left + 24, rect.top + Math.min(rect.height, 28), actions);
    }
  });
  return tr;
}
