import { t } from "../../i18n";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import {
  defaultColorForLayer,
  layerLockedOnPage,
  layerVisibleOnPage,
  removeLayer,
  resolveLayerColor,
  setLayerLockedOnPage,
  setLayerVisibleOnPage,
} from "../../model/layers";
import { renameLayer, setLayerColor, setLayerOpacity } from "../../model/commands/layers";
import { layerSubtreeSize } from "../../features/layerTree";
import type { Layer, PageId, Project } from "../../model/types";
import { store } from "../../state/store";
import { colorInputValue, setColorInput } from "../colorInput";
import { colorWithEyedropper } from "../colorPicker";
import { confirmDialog } from "../dialogs";
import { el } from "../dom";
import { icon } from "../icons";
import type { PanelActions } from "../panels";
import { iconToggle } from "./toggles";

/** The layer's own eye/lock icon toggles for one page (strip and full section). */
export function layerIconToggles(
  project: Project,
  layer: Layer,
  pageId: PageId,
  page: number,
): HTMLElement {
  const hierarchy = buildLayerHierarchy(project.layers);
  const visibleNow = layerVisibleOnPage(layer, pageId, hierarchy);
  const lockedNow = layerLockedOnPage(layer, pageId, hierarchy);
  const wrap = el("span", "inspector-icon-toggles");
  wrap.append(
    iconToggle({
      pressed: visibleNow,
      iconPressed: "eye",
      iconReleased: "eyeOff",
      label: t("inspector.layerVisibility", { page }),
      title: visibleNow
        ? t("inspector.visibleOnPage", { page })
        : t("inspector.hiddenOnPage", { page }),
      testId: "layer-visible",
      onClick: () => {
        store.mutate((current) => {
          const target = current.layers.find((entry) => entry.id === layer.id);
          if (target) setLayerVisibleOnPage(target, pageId, !layerVisibleOnPage(target, pageId));
        }, "layers");
      },
    }),
    iconToggle({
      pressed: lockedNow,
      iconPressed: "lock",
      iconReleased: "unlock",
      label: t("inspector.layerLockState", { page }),
      title: lockedNow
        ? t("inspector.lockedOnPage", { page })
        : t("inspector.unlockedOnPage", { page }),
      testId: "layer-locked",
      onClick: () => {
        store.mutate((current) => {
          const target = current.layers.find((entry) => entry.id === layer.id);
          if (target) setLayerLockedOnPage(target, pageId, !layerLockedOnPage(target, pageId));
        }, "layers");
      },
    }),
  );
  return wrap;
}

/** Name, colour and opacity fields for a layer (full section and strip overflow). */
export function appendLayerDetailFields(parent: HTMLElement, layer: Layer): void {
  const nameField = el("label", "field");
  nameField.append(el("span", "field-label", t("inspector.name")));
  const nameInput = el("input", "input");
  nameInput.value = layer.name;
  nameInput.addEventListener("change", () => {
    if (!nameInput.value.trim()) return;
    store.mutate((current) => {
      renameLayer(current, layer.id, nameInput.value);
    }, "layers");
  });
  nameField.append(nameInput);
  parent.append(nameField);

  const colorField = el("label", "field");
  colorField.append(el("span", "field-label", t("inspector.layerColour")));
  const color = el("input", "color-swatch");
  color.type = "color";
  const fallbackColor = defaultColorForLayer(layer.kind);
  setColorInput(color, resolveLayerColor(layer), fallbackColor);
  color.addEventListener("change", () => {
    const next = colorInputValue(color, fallbackColor);
    store.mutate((current) => {
      setLayerColor(current, layer.id, next);
    }, "layers");
  });
  colorField.append(colorWithEyedropper(color, t("inspector.layerColour")));
  parent.append(colorField);

  const opacityField = el("label", "field");
  const opacityHead = el("div", "section-head");
  opacityHead.style.marginBottom = "4px";
  opacityHead.append(el("span", "field-label", t("inspector.opacity")));
  const opacityValue = el("span", "range-value", `${Math.round(layer.opacity * 100)}%`);
  opacityHead.append(opacityValue);
  const range = el("input");
  range.type = "range";
  range.min = "10";
  range.max = "100";
  range.step = "1";
  range.value = String(Math.round(layer.opacity * 100));
  range.addEventListener("input", () => {
    opacityValue.textContent = `${range.value}%`;
  });
  range.addEventListener("change", () => {
    store.mutate((current) => {
      setLayerOpacity(current, layer.id, Number(range.value) / 100);
    }, "layers");
  });
  opacityField.append(opacityHead, range);
  parent.append(opacityField);
}

/** Delete-layer button with the subtree-naming confirmation. */
export function deleteLayerButton(
  project: Project,
  layer: Layer,
  actions: PanelActions,
): HTMLButtonElement {
  const subtree = layerSubtreeSize(project, layer.id);
  const button = el(
    "button",
    "btn btn-small inspector-delete-layer",
    t("inspector.deleteLayerCount", { count: subtree.items }),
  );
  button.type = "button";
  button.addEventListener("click", () => {
    const message =
      subtree.layers > 1
        ? t("layer.deleteSubtree", {
            name: layer.name,
            children: subtree.layers - 1,
            items: subtree.items,
          })
        : subtree.items
          ? t("inspector.deleteLayerWithItems", {
              name: layer.name,
              count: subtree.items,
            })
          : t("inspector.deleteLayerEmpty", { name: layer.name });
    void confirmDialog(t("inspector.deleteLayerTitle"), message, t("common.delete"), {
      danger: true,
      subtitle: t("dialogs.confirmSubtitle", {
        name: layer.name,
        context: t("dialogs.projectContext"),
      }),
      target: {
        kind: "layer",
        id: layer.id,
        name: layer.name,
        resolve: () =>
          store.project?.layers.some((entry) => entry.id === layer.id) ? layer.id : null,
      },
    }).then((confirmed) => {
      if (confirmed) store.mutate((current) => removeLayer(current, layer.id), "layers");
      actions.refresh();
    });
  });
  return button;
}

export interface LayerStripOptions {
  project: Project;
  layer: Layer;
  actions: PanelActions;
  pageId: PageId;
  page: number;
}

/**
 * Compact layer strip under the sticky selection header: colour dot, layer
 * name, the layer's own eye/lock, and an overflow (•••) panel holding the
 * layer's name/colour/opacity fields and Delete layer. Item toggles live in
 * the selection header and are labelled as the item's, so the two pairs stay
 * distinguishable by position, prefix label and accessible name.
 */
export function appendLayerStrip(parent: HTMLElement, options: LayerStripOptions): void {
  const { project, layer, actions, pageId, page } = options;
  const strip = el("div", "inspector-layer-strip");
  strip.dataset.layerStrip = layer.id;
  const dot = el("span", "inspector-layer-dot");
  dot.style.background = resolveLayerColor(layer);
  const name = el("span", "inspector-layer-name", layer.name);
  name.title = layer.name;
  const more = el("button", "inspector-icon-toggle inspector-layer-more");
  more.type = "button";
  more.setAttribute("aria-label", t("inspector.layerMore"));
  more.setAttribute("aria-expanded", "false");
  more.title = t("inspector.layerMore");
  more.dataset.toggle = "layer-more";
  // Disclosure control: stays operable in view-only (see sections.ts).
  more.setAttribute("data-inspector-disclosure", "");
  more.innerHTML = icon("moreHorizontal", 16);

  const panel = el("div", "inspector-layer-panel");
  panel.setAttribute("hidden", "");
  appendLayerDetailFields(panel, layer);
  const deleteButton = deleteLayerButton(project, layer, actions);
  deleteButton.style.marginTop = "8px";
  panel.append(deleteButton);

  more.addEventListener("click", () => {
    const opening = panel.hasAttribute("hidden");
    panel.toggleAttribute("hidden", !opening);
    more.setAttribute("aria-expanded", String(opening));
    more.classList.toggle("is-on", opening);
  });

  strip.append(
    el("span", "inspector-layer-strip-label", t("inspector.layerStripLabel")),
    dot,
    name,
    layerIconToggles(project, layer, pageId, page),
    more,
  );
  parent.append(strip, panel);
}
