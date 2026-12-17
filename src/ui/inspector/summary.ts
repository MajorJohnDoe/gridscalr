import {
  inspectionStatusLabel,
  symbolCategoryLabel,
  symbolCategoryOf,
} from "../../features/schematics";
import { t } from "../../i18n";
import { formatBytes } from "../../io/platform";
import {
  IMAGE_MODE_LABELS,
  effectiveImageMode,
  formatImageDimensions,
  imageAssetForItem,
} from "../../model/images";
import { layerLockedOnPage, layerVisibleOnPage } from "../../model/layers";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import { itemKindLabel, itemNeedsPageScale, itemScaleWarning } from "../../model/measure";
import { pageNumber } from "../../model/pages";
import { el } from "../dom";
import { icon } from "../icons";
import type { InspectorContext } from "./context";
import { measurementLabelState } from "./measurement";
import { showAppearanceLabelControls } from "./tabs";
import { iconToggle } from "./toggles";

function itemDisplayName(context: InspectorContext): string {
  const { project, item } = context;
  if (item.label?.trim()) return item.label.trim();
  if (item.kind === "image") {
    const asset = imageAssetForItem(project, item);
    if (asset?.name) return asset.name;
  }
  return itemKindLabel(item.kind);
}

/**
 * Sticky selection header (issue #503): colour dot, item name, its own
 * eye/lock toggles, value and meta. The toggles carry item-specific labels
 * and titles so they cannot be confused with the layer strip's.
 */
export function appendSelectionHeader(parent: HTMLElement, context: InspectorContext): void {
  const { project, item, layer, hidden, locked, metrics, actions } = context;
  const hierarchy = buildLayerHierarchy(project.layers);
  const header = el("div", "inspector-selection-header");
  header.dataset.selectionHeader = item.id;

  const top = el("div", "inspector-selection-top");
  const swatch = el("span", "inspector-selection-swatch");
  // Invalid colours must never render as black; the summary historically used
  // the raw item colour, which normalisation already guards on load.
  swatch.style.background = item.color;
  const name = el("span", "inspector-selection-name", itemDisplayName(context));
  name.title = name.textContent ?? "";

  const layerShown = layerVisibleOnPage(layer, item.pageId, hierarchy);
  const layerLocked = layerLockedOnPage(layer, item.pageId, hierarchy);
  const toggles = el("span", "inspector-icon-toggles");
  toggles.append(
    iconToggle({
      pressed: !hidden,
      iconPressed: "eye",
      iconReleased: "eyeOff",
      label: t("inspector.itemVisibility"),
      title: layerShown
        ? hidden
          ? t("inspector.showItem")
          : t("inspector.hideItem")
        : t("inspector.showLayerFirst"),
      disabled: !layerShown,
      testId: "item-visible",
      onClick: () => actions.setSelectionVisible(hidden),
    }),
    iconToggle({
      pressed: locked,
      iconPressed: "lock",
      iconReleased: "unlock",
      label: t("inspector.itemLock"),
      title: layerLocked
        ? t("inspector.unlockLayerFirst")
        : locked
          ? t("inspector.unlockItem")
          : t("inspector.lockItem"),
      disabled: layerLocked,
      testId: "item-locked",
      onClick: () => actions.setSelectionLocked(!item.locked),
    }),
  );
  top.append(swatch, name, toggles);
  header.append(top);

  // Label-state chip (issue #512): jumps to the Appearance tab's label block
  // in one click. Disclosure only, so it stays operable in view-only.
  const labelState = measurementLabelState(item);
  if (labelState) {
    const chip = el(
      "button",
      "status-chip status-chip-action inspector-label-chip is-warning",
      labelState.text,
    );
    chip.type = "button";
    chip.title = t("inspector.labelChipTitle");
    chip.setAttribute("data-inspector-disclosure", "");
    chip.dataset.inspectorLabelChip = labelState.kind;
    chip.addEventListener("click", () => {
      const root = chip.closest<HTMLElement>(".selection-section");
      if (root) showAppearanceLabelControls(root);
    });
    const chipRow = el("div", "inspector-label-chip-row");
    chipRow.append(chip);
    header.append(chipRow);
  }

  if (metrics) {
    header.append(el("div", "inspector-selection-value selection-value", metrics.primary));
    if (metrics.secondary) {
      header.append(el("div", "inspector-selection-meta", metrics.secondary));
    }
  } else if (item.kind === "symbol") {
    header.append(
      el(
        "div",
        "inspector-selection-meta",
        `${symbolCategoryLabel(symbolCategoryOf(item.symbolId))} · ${inspectionStatusLabel(item.status)}`,
      ),
    );
  } else if (item.kind === "text" || item.kind === "textbox") {
    header.append(el("div", "inspector-selection-meta", t("inspector.textAnnotation")));
  } else if (item.kind === "image") {
    const asset = imageAssetForItem(project, item);
    header.append(
      el(
        "div",
        "inspector-selection-meta",
        `${IMAGE_MODE_LABELS[effectiveImageMode(project, item)]} image${asset ? ` · ${formatImageDimensions(asset)}` : ""}`,
      ),
    );
    if (asset) {
      header.append(
        el(
          "div",
          "inspector-selection-meta",
          t("selection.embedded", { size: formatBytes(asset.byteSize) }),
        ),
      );
    }
  }
  header.append(
    el(
      "div",
      "inspector-selection-meta",
      `${itemKindLabel(item.kind)} · ${t("selection.pageSummary", {
        page: pageNumber(project, item.pageId),
        layer: layer.name,
        count: item.points.length,
      })}`,
    ),
  );
  parent.append(header);
}

/** Scale warning and locked/hidden/no-scale banners under the sticky header. */
export function appendSelectionBanners(parent: HTMLElement, context: InspectorContext): void {
  const { project, item, layer, locked, hidden, metrics } = context;
  const hierarchy = buildLayerHierarchy(project.layers);

  const scaleWarning = itemScaleWarning(item, project);
  if (scaleWarning) {
    const warning = el("div", "scale-warning-note");
    warning.innerHTML = icon("warning", 13);
    warning.append(el("span", "", scaleWarning));
    parent.append(warning);
  }

  if (locked) {
    parent.append(
      el(
        "div",
        "empty-note small inspector-state-banner",
        layerLockedOnPage(layer, item.pageId, hierarchy)
          ? t("inspector.lockedOnPageMessage", {
              name: layer.name,
              page: pageNumber(project, item.pageId),
            })
          : t("inspector.lockedEdit"),
      ),
    );
  }
  if (hidden) {
    parent.append(el("div", "empty-note small inspector-state-banner", t("inspector.hidden")));
  }

  if (metrics && !metrics.scale && itemNeedsPageScale(item)) {
    parent.append(el("div", "empty-note small inspector-state-banner", t("inspector.noScale")));
  }
}

/** Compatibility wrapper: header plus banners appended to one element. */
export function appendSummary(section: HTMLElement, context: InspectorContext): void {
  appendSelectionHeader(section, context);
  appendSelectionBanners(section, context);
}
