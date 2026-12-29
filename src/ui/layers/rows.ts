import { t } from "../../i18n";
import { selectionAfterClick } from "../../features/listInteraction";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import { itemIsLocked, itemIsVisible } from "../../model/layers";
import { itemKindLabel, itemLabel, itemMetrics } from "../../model/measure";
import { pageNumber } from "../../model/pages";
import { selectionKey } from "../../model/selection";
import type { Layer, MarkupItem, Project, SelectionRef } from "../../model/types";
import { store } from "../../state/store";
import { el } from "../dom";
import { icon } from "../icons";
import { markupIcon } from "../itemIcon";
import type { PanelActions } from "../panels";
import { showSelectionMenuAt } from "../selectionMenu";
import { itemIconColor } from "../symbolColor";
import { layerView } from "./state";

/**
 * Expandable item rows inside a layer. Item rows share the selection model with
 * the Markups table: plain click navigates, Ctrl/Cmd toggles and Shift selects
 * the range between the anchor and the clicked row. Bulk edits consume that
 * selection, so the range is not a second kind of state.
 */

interface ItemEntry {
  id: string;
  ref: SelectionRef;
}

function keyToRef(key: string): SelectionRef {
  const [layerId, itemId] = key.split("\u0000");
  return { layerId, itemId };
}

function renderedItemEntries(): ItemEntry[] {
  return [...document.querySelectorAll<HTMLElement>(".layer-item-row")].flatMap((row) => {
    const layerId = row.dataset.layerId;
    const itemId = row.dataset.itemId;
    if (!layerId || !itemId) return [];
    return [{ id: selectionKey({ layerId, itemId }), ref: { layerId, itemId } }];
  });
}

export function buildLayerItems(
  project: Project,
  layer: Layer,
  actions: PanelActions,
  items: MarkupItem[],
  level = 2,
): HTMLElement {
  const list = el("div", "layer-items");
  const hierarchy = buildLayerHierarchy(project.layers);
  list.id = `layer-items-${layer.id}`;
  list.dataset.layerId = layer.id;
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", t("layer.itemsGroupAria", { name: layer.name }));
  // Later items paint above earlier ones, so list the topmost item first.
  let position = 0;
  for (const item of [...items].reverse()) {
    position += 1;
    const ref = { layerId: layer.id, itemId: item.id };
    const key = selectionKey(ref);
    const metrics = itemMetrics(item, project);
    const selected = store.isSelected(ref);
    const itemHidden = !itemIsVisible(item, layer, hierarchy);
    const itemLocked = itemIsLocked(item, layer, hierarchy);
    const deduction = item.kind === "area" && item.areaMode === "subtract";
    const label = itemLabel(item, project);
    const itemPage = pageNumber(project, item.pageId);

    const row = el("button", "layer-item-row");
    row.type = "button";
    row.dataset.itemId = item.id;
    row.dataset.layerId = layer.id;
    row.tabIndex = -1;
    row.setAttribute("role", "treeitem");
    row.setAttribute("aria-level", String(level));
    row.setAttribute("aria-posinset", String(position));
    row.setAttribute("aria-setsize", String(items.length));
    row.setAttribute("aria-selected", String(selected));
    row.setAttribute("aria-keyshortcuts", "Shift+F10");
    row.classList.toggle("is-selected", selected);
    row.classList.toggle("is-hidden", itemHidden);
    row.classList.toggle("is-locked", itemLocked);
    row.classList.toggle("is-deduction", deduction);
    row.title = [
      label,
      itemKindLabel(item.kind),
      deduction ? t("layer.deduction") : "",
      t("layer.itemPageLabel", { page: itemPage }),
      itemHidden ? t("layer.hidden") : "",
      itemLocked ? t("layer.locked") : "",
      itemLocked ? "" : t("layer.itemDragTitle"),
    ]
      .filter(Boolean)
      .join(" · ");
    row.setAttribute(
      "aria-label",
      t("layer.itemAria", {
        kind: itemKindLabel(item.kind),
        label,
        page: itemPage,
        deduction: deduction ? t("layer.deductionSuffix") : "",
      }),
    );

    const iconWrap = el("span", "layer-item-icon");
    iconWrap.innerHTML = icon(markupIcon(item.kind), 12);
    iconWrap.style.color = itemIconColor(item);
    const name = el("span", "layer-item-label", label);
    const value = el("span", "layer-item-value", metrics?.primary ?? "");
    const page = el("span", "layer-item-page", `p.${itemPage}`);
    row.append(iconWrap, name, value, page);

    if (itemLocked) {
      const flag = el("span", "layer-item-flag");
      flag.innerHTML = icon("lock", 10);
      flag.title = t("layer.locked");
      row.append(flag);
    } else if (itemHidden) {
      const flag = el("span", "layer-item-flag");
      flag.innerHTML = icon("eyeOff", 10);
      flag.title = t("layer.hidden");
      row.append(flag);
    }

    row.addEventListener("click", (event) => {
      // The click may rebuild the tree; keep the item as the focus target so
      // the replacement row is focused instead of falling back to the body.
      layerView.focusLayerId = layer.id;
      layerView.focusItemId = item.id;
      if (event.shiftKey) {
        const entries = renderedItemEntries();
        const current = store.ui.selection.map((entry) => selectionKey(entry));
        const next = selectionAfterClick(entries, current, layerView.itemAnchor, key, "range");
        if (itemPage !== store.ui.page) actions.goToPage(itemPage, false);
        store.setSelectionMany(next.ids.map(keyToRef));
        layerView.itemAnchor = key;
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        if (itemPage !== store.ui.page) actions.goToPage(itemPage, false);
        store.toggleSelection(ref);
        layerView.itemAnchor = key;
        return;
      }
      layerView.itemAnchor = key;
      actions.navigateToItem(item.pageId, layer.id, item.id);
    });
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!store.isSelected(ref)) store.setSelection(ref);
      layerView.itemAnchor = key;
      showSelectionMenuAt(event.clientX, event.clientY, actions);
    });
    row.addEventListener("keydown", (event) => {
      if (event.target !== row) return;
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        event.preventDefault();
        event.stopPropagation();
        // Capture the rect before selecting: selection can synchronously
        // re-render the Layers panel and detach this row, which would make a
        // later rect measurement the zero box at the viewport origin.
        const rect = row.getBoundingClientRect();
        if (!store.isSelected(ref)) store.setSelection(ref);
        layerView.itemAnchor = key;
        showSelectionMenuAt(rect.left + 24, rect.top + Math.min(rect.height, 44), actions);
        return;
      }
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      row.click();
    });

    list.append(row);
  }
  return list;
}
