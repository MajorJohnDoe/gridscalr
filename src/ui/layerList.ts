import { pageIdAt } from "../model/pages";
import type { LayerKind } from "../model/types";
import { store } from "../state/store";
import { el } from "./dom";
import { icon } from "./icons";
import { bindRovingTree, layerRowPositions } from "../features/layerTree";
import { layerAction } from "./layerAction";
import {
  deleteSelectedLayers,
  selectedLayers,
  selectedLayersLocked,
  selectedLayersVisible,
  setSelectedLayersLocked,
  setSelectedLayersVisible,
} from "./layers/bulk";
import { scopeItemsFor, visibleLayerRows } from "./layers/filter";
import { LAYER_MENU_HINT_ID, LAYER_ORDER_HINT_ID, renderLayerRow } from "./layers/layerRow";
import { bindLayerTree, layerTreeController } from "./layers/reorder";
import { bindLayerItemDrag, layerItemDragController } from "./layers/itemDrag";
import {
  collapseAllLayers,
  expandAllLayers,
  layerView,
  setLayerQuery,
  takeLayerFocus,
} from "./layers/state";
import type { PanelActions } from "./panels";
import type { ShellRefs } from "./shell";
import { t } from "../i18n";

/**
 * Layers panel wiring. The search field, the expansion controls, the per-kind
 * sections and the rows are rendered here; the tree rows, the inherited-state
 * rules, the drag and keyboard nesting and the bulk actions live in
 * `src/features/layerTree/` and `./layers/`.
 *
 * The panel always shows the layers of the open page. A layer that only exists
 * on another page stays in the project and appears when that page is opened.
 */

export { layerAction };

export { LAYER_MENU_HINT_ID, LAYER_ORDER_HINT_ID };

function layerHints(): HTMLElement[] {
  const order = el("p", "layer-reorder-hint", t("layer.reorderHint"));
  order.id = LAYER_ORDER_HINT_ID;
  const menu = el("p", "layer-reorder-hint", t("layer.menuHint"));
  menu.id = LAYER_MENU_HINT_ID;
  const tree = el("p", "layer-reorder-hint", t("layer.treeHint"));
  return [order, menu, tree];
}

function layerToolbar(refs: ShellRefs, actions: PanelActions, expandable: string[]): void {
  const toolbar = el("div", "layer-toolbar");

  const search = el("input", "input layer-search");
  search.type = "search";
  search.placeholder = t("layer.searchPlaceholder");
  search.value = layerView.query;
  search.setAttribute("aria-label", t("layer.search"));
  search.addEventListener("input", () => {
    setLayerQuery(search.value);
    actions.refresh();
  });

  const collapse = layerAction("chevronsUp", t("list.collapseAll"), "layer-expand-btn");
  collapse.addEventListener("click", () => {
    collapseAllLayers();
    actions.refresh();
  });
  const expand = layerAction("chevronsDown", t("list.expandAll"), "layer-expand-btn");
  expand.addEventListener("click", () => {
    expandAllLayers(expandable);
    actions.refresh();
  });

  const controls = el("div", "layer-toolbar-controls");
  controls.append(collapse, expand);

  toolbar.append(search, controls);
  refs.dockBody.append(toolbar);
  refs.dockBody.append(...layerHints());
}

function sectionFoot(kind: LayerKind, actions: PanelActions): HTMLElement {
  const foot = el("div", "layer-section-foot");
  const hasSelection = selectedLayers().length > 0;

  const allVisible = hasSelection && selectedLayersVisible();
  const visibility = layerAction(
    allVisible ? "eyeOff" : "eye",
    allVisible ? t("layer.bulkHide") : t("layer.bulkShow"),
    "layer-section-bulk",
  );
  visibility.disabled = store.readOnly || !hasSelection;
  visibility.addEventListener("click", () => setSelectedLayersVisible(!allVisible));

  const allLocked = hasSelection && selectedLayersLocked();
  const lock = layerAction(
    allLocked ? "unlock" : "lock",
    allLocked ? t("layer.bulkUnlock") : t("layer.bulkLock"),
    "layer-section-bulk",
  );
  lock.disabled = store.readOnly || !hasSelection;
  lock.addEventListener("click", () => setSelectedLayersLocked(!allLocked));

  const add = layerAction(
    "plus",
    t(kind === "draw" ? "layer.addDrawingTitle" : "layer.addMeasureTitle"),
    "layer-section-add",
  );
  add.disabled = store.readOnly;
  add.addEventListener("click", () => {
    store.createLayer(kind);
  });

  const remove = layerAction("trash", t("layer.bulkDelete"), "layer-section-delete");
  remove.disabled = store.readOnly || !hasSelection;
  remove.addEventListener("click", () => deleteSelectedLayers(actions));

  foot.append(visibility, lock, add, remove);
  return foot;
}

export function renderLayers(refs: ShellRefs, actions: PanelActions): void {
  const project = store.project!;
  const pageId = pageIdAt(project, store.ui.page) ?? "";
  const groups: Array<{ kind: LayerKind; title: string; note: string }> = [
    { kind: "draw", title: t("layer.drawingLayers"), note: t("layer.belowMeasurements") },
    { kind: "measure", title: t("layer.measurementLayers"), note: t("layer.topOfStack") },
  ];

  const rows = visibleLayerRows(project, pageId);
  const positions = layerRowPositions(rows);
  const tabStopId =
    layerView.focusLayerId && rows.some((row) => row.id === layerView.focusLayerId)
      ? layerView.focusLayerId
      : project.activeLayerId;
  const expandable = rows
    .filter((row) => row.hasChildren || scopeItemsFor(row.layer, "page", pageId).length > 0)
    .map((row) => row.id);
  layerToolbar(refs, actions, expandable);

  let visibleLayerCount = 0;
  const tree = el("div", "layer-tree");
  const searching = Boolean(layerView.query.trim());
  for (const group of groups) {
    const kindRows = rows.filter((row) => row.layer.kind === group.kind);
    visibleLayerCount += kindRows.length;
    // While a search is active, an empty section is only noise.
    if (searching && kindRows.length === 0) continue;
    const section = el("section", "layer-section");
    section.dataset.layerKind = group.kind;
    section.classList.toggle("is-empty", kindRows.length === 0);
    const header = el("div", "layer-section-head");
    const label = el("span", "layer-section-title", group.title);
    label.title = group.note;
    header.append(label, el("span", "count", String(kindRows.length)));
    section.append(header);
    const body = el("div", "layer-section-rows");
    body.setAttribute("role", "tree");
    body.setAttribute("aria-label", group.title);
    body.setAttribute("aria-multiselectable", "true");
    const sectionTabStop = kindRows.some((row) => row.id === tabStopId)
      ? tabStopId
      : (kindRows[0]?.id ?? null);
    for (const row of kindRows) {
      renderLayerRow(
        project,
        row,
        pageId,
        body,
        actions,
        positions.get(row.id),
        row.id === sectionTabStop,
      );
    }
    section.append(body, sectionFoot(group.kind, actions));
    tree.append(section);
    bindRovingTree(body, sectionTabStop, (target) => {
      layerView.focusLayerId = target?.layerId ?? null;
      layerView.focusItemId = target?.itemId ?? null;
    });
  }
  refs.dockBody.append(tree);
  bindLayerTree(tree, refs.dockBody, actions.refresh);
  bindLayerItemDrag(tree, refs.dockBody);

  if (searching && visibleLayerCount === 0) {
    refs.dockBody.append(el("p", "empty-note small layer-empty", t("layer.noMatches")));
  } else if (!searching && visibleLayerCount === 0) {
    const empty = el("div", "empty-note small layer-empty");
    empty.innerHTML = icon("layers", 22);
    empty.append(el("div", "", t("layer.noLayersOnPage", { page: store.ui.page })));
    refs.dockBody.append(empty);
  }

  layerTreeController.afterRender();
  layerItemDragController.afterRender();
  const focus = takeLayerFocus();
  if (focus.search) {
    const search = refs.dockBody.querySelector<HTMLInputElement>(".layer-search");
    if (search) {
      search.focus({ preventScroll: true });
      search.setSelectionRange(search.value.length, search.value.length);
    }
  }
  if (!focus.search && focus.layerId) {
    const layerId = CSS.escape(focus.layerId);
    const target = focus.itemId
      ? refs.dockBody.querySelector<HTMLElement>(
          `.layer-item-row[data-layer-id="${layerId}"][data-item-id="${CSS.escape(focus.itemId)}"]`,
        )
      : null;
    const row =
      target ?? refs.dockBody.querySelector<HTMLElement>(`.layer-node[data-layer-id="${layerId}"]`);
    row?.focus({ preventScroll: true });
  }
}
