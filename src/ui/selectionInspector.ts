import { t } from "../i18n";
import { findItem, isMeasurementKind, itemIsLocked, itemIsVisible } from "../model/layers";
import { itemKindLabel, itemMetrics } from "../model/measure";
import { pageNumber } from "../model/pages";
import { store } from "../state/store";
import { el } from "./dom";
import type { PanelActions } from "./panels";
import type { InspectorContext } from "./inspector/context";
import {
  appendAreaMode,
  appendMeasurementLabel,
  appendMeasurementQuantities,
  measurementLabelState,
} from "./inspector/measurement";
import { appendDrawing } from "./inspector/drawing";
import { appendImage } from "./inspector/image";
import { appendActionRow, appendDangerZone } from "./inspector/itemActions";
import { appendLabel } from "./inspector/label";
import { appendLayerStrip } from "./inspector/layerStrip";
import { multiSelectionSection } from "./inspector/multiSelection";
import { inspectorGroup } from "./inspector/sections";
import { appendStyle } from "./inspector/style";
import { appendSelectionBanners, appendSelectionHeader } from "./inspector/summary";
import { appendSchedule } from "./inspector/schedule";
import { appendSymbol } from "./inspector/symbol";
import { appendInspectorSectionTabs, appendInspectorTabPanel } from "./inspector/tabs";
import { appendFieldsSection } from "../features/fields";

/**
 * Two section tabs per item type (issue #512): a data tab holding the item's
 * data groups from #503, and an Appearance tab holding its style groups plus
 * (for measurements) the label sub-block. Content is regrouped only — every
 * former accordion control appears exactly once, in the same order.
 */
function sectionTabs(context: InspectorContext): { groupId: string; dataLabel: string } {
  const { item } = context;
  if (isMeasurementKind(item.kind)) {
    return { groupId: "measurement", dataLabel: t("inspector.groupMeasurement") };
  }
  if (item.kind === "symbol") {
    return { groupId: "symbol", dataLabel: t("inspector.groupSymbol") };
  }
  if (item.kind === "image") {
    return { groupId: "image", dataLabel: t("inspector.groupImage") };
  }
  if (item.kind === "schedule") {
    return { groupId: "schedule", dataLabel: t("inspector.groupSchedule") };
  }
  return { groupId: item.kind, dataLabel: itemKindLabel(item.kind) };
}

/**
 * Custom fields are item metadata, so their section belongs in the data tab
 * for every kind, never in Appearance. `appendFieldsSection` is
 * measurement-scoped today and renders nothing for other kinds; calling it
 * uniformly keeps the placement explicit and preserves #503 parity.
 */
function appendDataTabFields(panel: HTMLElement, context: InspectorContext): void {
  appendFieldsSection(panel, {
    project: context.project,
    item: context.item,
    locked: context.locked,
  });
}

function appendTabbedSections(
  dataPanel: HTMLElement,
  appearancePanel: HTMLElement,
  context: InspectorContext,
): void {
  const { item } = context;

  if (isMeasurementKind(item.kind)) {
    appendMeasurementQuantities(dataPanel, context, { areaMode: false });
    appendLabel(dataPanel, context);
    if (item.kind === "area") {
      const areaBlock = el("div", "inspector-sub-block");
      areaBlock.append(el("div", "inspector-sub-block-head", t("inspector.groupArea")));
      appendAreaMode(areaBlock, context);
      dataPanel.append(areaBlock);
    }
    appendDataTabFields(dataPanel, context);

    appendStyle(appearancePanel, context, "appearance");
    appendMeasurementLabel(appearancePanel, context);
    return;
  }

  if (item.kind === "cloud") {
    appendLabel(dataPanel, context);
    appendDrawing(dataPanel, context, "text");
    appendDrawing(dataPanel, context, "box");
    appendDrawing(dataPanel, context, "cloud");
    appendDataTabFields(dataPanel, context);
    appendStyle(appearancePanel, context, "text");
    return;
  }

  if (item.kind === "symbol") {
    appendLabel(dataPanel, context);
    appendSymbol(dataPanel, context);
    appendDataTabFields(dataPanel, context);
    appendStyle(appearancePanel, context, "rotation");
    return;
  }

  if (item.kind === "image") {
    appendLabel(dataPanel, context);
    appendImage(dataPanel, context);
    appendDataTabFields(dataPanel, context);
    appendStyle(appearancePanel, context, "rotation");
    return;
  }

  if (item.kind === "schedule") {
    appendLabel(dataPanel, context);
    appendSchedule(dataPanel, context);
    appendDataTabFields(dataPanel, context);
    appendStyle(appearancePanel, context, "appearance");
    return;
  }

  if (
    item.kind === "text" ||
    item.kind === "textbox" ||
    item.kind === "callout" ||
    item.kind === "stamp" ||
    item.kind === "delta"
  ) {
    appendLabel(dataPanel, context);
    appendDrawing(dataPanel, context, "text");
    appendDrawing(dataPanel, context, "box");
    appendDataTabFields(dataPanel, context);
    appendStyle(appearancePanel, context, "rotation");
    appendStyle(appearancePanel, context, "text");
    return;
  }

  // Drawing shapes, rails and any remaining kinds: data controls in the data
  // tab, style controls in Appearance, regrouped but never dropped.
  appendLabel(dataPanel, context);
  appendSymbol(dataPanel, context);
  appendDrawing(dataPanel, context, "highlight");
  appendDataTabFields(dataPanel, context);
  appendStyle(appearancePanel, context, "appearance");
  appendStyle(appearancePanel, context, "rotation");
}

export function selectionSection(
  project: NonNullable<typeof store.project>,
  actions: PanelActions,
): HTMLElement {
  const refs = store.ui.selection;
  const container = el("div", "inspector-properties selection-section");

  if (refs.length > 1) {
    const bulkBody = inspectorGroup(container, {
      id: "bulk",
      title: t("inspector.groupBulk"),
      summary: t("inspector.selectedCount", { count: refs.length }),
      defaultOpen: true,
    });
    bulkBody.append(multiSelectionSection(project, refs, actions));
    return container;
  }

  const selection = refs[0] ?? null;
  const found = selection ? findItem(project, selection.itemId) : undefined;
  if (!selection || !found) {
    const sticky = el("div", "inspector-sticky-region");
    const header = el("div", "inspector-selection-header inspector-empty-header");
    header.append(el("div", "inspector-selection-name", t("inspector.noSelectionTitle")));
    header.append(el("div", "inspector-selection-meta", t("inspector.emptySelection")));
    sticky.append(header);
    container.append(sticky);
    return container;
  }

  const { item, layer } = found;
  const context: InspectorContext = {
    project,
    selection,
    item,
    layer,
    actions,
    locked: itemIsLocked(item, layer),
    hidden: !itemIsVisible(item, layer),
    metrics: itemMetrics(item, project),
    section: container,
  };

  const tabs = sectionTabs(context);
  container.dataset.inspectorTabGroup = tabs.groupId;

  const sticky = el("div", "inspector-sticky-region");
  sticky.dataset.stickyRegion = item.id;
  appendSelectionHeader(sticky, context);
  appendSelectionBanners(sticky, context);
  appendLayerStrip(sticky, {
    project,
    layer,
    actions,
    pageId: item.pageId,
    page: pageNumber(project, item.pageId),
  });
  appendInspectorSectionTabs(sticky, tabs.groupId, [
    { tab: "data", label: tabs.dataLabel },
    {
      tab: "appearance",
      label: t("inspector.groupAppearance"),
      stateText: measurementLabelState(item)?.text,
    },
  ]);
  appendActionRow(sticky, context);
  container.append(sticky);

  const content = el("div", "inspector-properties-content");
  container.append(content);
  const dataPanel = appendInspectorTabPanel(content, tabs.groupId, "data");
  const appearancePanel = appendInspectorTabPanel(content, tabs.groupId, "appearance");
  appendTabbedSections(dataPanel, appearancePanel, context);
  appendDangerZone(content, context);
  return container;
}
