import { t } from "../../i18n";
import { moveItemToLayer, moveTargetLayers } from "../../model/layers";
import { store } from "../../state/store";
import { el, option } from "../dom";
import { icon } from "../icons";
import type { InspectorContext } from "./context";

/**
 * Action row under the sticky header/strip (issue #503): Zoom to, Duplicate
 * and Move to layer. The item's eye/lock toggles live in the header.
 */
export function appendActionRow(parent: HTMLElement, context: InspectorContext): void {
  const { project, item, layer, actions, locked } = context;
  const row = el("div", "inspector-action-row");

  const zoom = el("button", "btn btn-small inspector-action-zoom");
  zoom.type = "button";
  zoom.innerHTML = `${icon("target", 13)}<span>${t("inspector.zoomTo")}</span>`;
  zoom.addEventListener("click", () => actions.navigateToItem(item.pageId, layer.id, item.id));

  const duplicate = el("button", "btn btn-small inspector-action-duplicate");
  duplicate.type = "button";
  duplicate.disabled = locked;
  duplicate.innerHTML = `${icon("copy", 13)}<span>${t("layer.duplicate")}</span>`;
  duplicate.addEventListener("click", actions.duplicateSelection);

  const layerField = el("label", "field inspector-action-move-field");
  layerField.append(el("span", "field-label", t("inspector.moveToLayer")));
  const layerSelect = el("select", "select");
  layerSelect.setAttribute("aria-label", t("inspector.moveToLayer"));
  const layerCandidates = moveTargetLayers(project, layer.kind, [item.pageId]);
  for (const candidate of layerCandidates) {
    layerSelect.append(option(candidate.id, candidate.name, candidate.id === layer.id));
  }
  layerSelect.disabled = locked || layerCandidates.length < 2;
  layerSelect.addEventListener("change", () => {
    store.mutate((current) => {
      moveItemToLayer(current, layer.id, item.id, layerSelect.value);
    }, "change");
    store.setSelection({ layerId: layerSelect.value, itemId: item.id });
  });
  layerField.append(layerSelect);

  row.append(zoom, duplicate, layerField);
  parent.append(row);
}

/** Delete item alone in a danger zone at the bottom of the scroll content. */
export function appendDangerZone(parent: HTMLElement, context: InspectorContext): void {
  const { actions, locked } = context;
  const zone = el("div", "inspector-danger-zone");
  const remove = el("button", "btn btn-small btn-danger inspector-delete-item");
  remove.type = "button";
  remove.disabled = locked;
  remove.innerHTML = `${icon("trash", 13)}<span>${t("inspector.deleteItem")}</span>`;
  remove.addEventListener("click", actions.deleteSelection);
  zone.append(remove, el("div", "inspector-hint", t("inspector.deleteItemHint")));
  parent.append(zone);
}

/** Compatibility wrapper: action row plus danger zone (toggles live in the header now). */
export function appendItemActions(section: HTMLElement, context: InspectorContext): void {
  appendActionRow(section, context);
  appendDangerZone(section, context);
}
