import { inspectionStatusLabel } from "../features/schematics";
import { findSchedule } from "../features/schedules";
import { t } from "../i18n";
import { countTypeLabel } from "../model/countTypes";
import { categoryForItem } from "../model/categories";
import { findItem, isMeasurementKind, itemIsLocked, itemIsVisible } from "../model/layers";
import { itemMetrics } from "../model/measure";
import { pageNumber } from "../model/pages";
import { clampLabelSize } from "../model/label";
import { formatNumber } from "../model/units";
import { imageModeOf, imageOpacity } from "../model/images";
import { store } from "../state/store";
import { el } from "./dom";
import type { PanelActions } from "./panels";
import type { InspectorContext } from "./inspector/context";
import {
  appendAreaMode,
  appendMeasurementLabel,
  appendMeasurementQuantities,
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
import { appendFieldsSection } from "../features/fields";

function measurementSummary(context: InspectorContext): string {
  const { project, item } = context;
  if (item.kind === "count") return countTypeLabel(project, item.countType);
  return categoryForItem(project, item)?.name ?? "";
}

function labelSizeSummary(context: InspectorContext): string {
  const size = clampLabelSize(context.item.labelSize ?? context.project.settings.labelSize);
  return `${formatNumber(size, 1)} pt`;
}

function cloudFillSummary(context: InspectorContext): string {
  const { item } = context;
  if (!item.fillColor) return t("inspector.fillOff");
  return `${Math.round((item.opacity ?? 0.22) * 100)}%`;
}

function fontSizeSummary(context: InspectorContext): string {
  return `${context.item.fontSize ?? 12} pt`;
}

function symbolSummary(context: InspectorContext): string {
  return context.item.status
    ? inspectionStatusLabel(context.item.status)
    : t("inspector.notAssessed");
}

function imageSummary(context: InspectorContext): string {
  const mode =
    imageModeOf(context.item) === "background"
      ? t("inspector.backgroundMode")
      : t("inspector.annotationMode");
  return `${mode} · ${Math.round(imageOpacity(context.item) * 100)}%`;
}

function appendGroupedSections(content: HTMLElement, context: InspectorContext): void {
  const { item } = context;

  if (isMeasurementKind(item.kind)) {
    const measureBody = inspectorGroup(content, {
      id: "measurement",
      title: t("inspector.groupMeasurement"),
      summary: measurementSummary(context),
      defaultOpen: true,
    });
    appendMeasurementQuantities(measureBody, context, { areaMode: false });
    appendLabel(measureBody, context);
    appendFieldsSection(measureBody, {
      project: context.project,
      item,
      locked: context.locked,
    });

    const labelBody = inspectorGroup(content, {
      id: "label",
      title: t("inspector.groupLabel"),
      summary: labelSizeSummary(context),
      defaultOpen: false,
    });
    appendMeasurementLabel(labelBody, context);

    const appearanceBody = inspectorGroup(content, {
      id: "appearance",
      title: t("inspector.groupAppearance"),
      summary: t("inspector.groupAppearanceSummary"),
      defaultOpen: false,
    });
    appendStyle(appearanceBody, context, "appearance");

    if (item.kind === "area") {
      const areaBody = inspectorGroup(content, {
        id: "area",
        title: t("inspector.groupArea"),
        summary:
          (item.areaMode ?? "add") === "add"
            ? t("inspector.addToArea")
            : t("inspector.deductFromArea"),
        defaultOpen: false,
      });
      appendAreaMode(areaBody, context);
    }
    return;
  }

  if (item.kind === "cloud") {
    const textBody = inspectorGroup(content, {
      id: "cloud-text",
      title: t("inspector.groupTextLabel"),
      defaultOpen: true,
    });
    appendLabel(textBody, context);
    appendDrawing(textBody, context, "text");

    const fillBody = inspectorGroup(content, {
      id: "cloud-fill",
      title: t("inspector.groupCloudFill"),
      summary: cloudFillSummary(context),
      defaultOpen: true,
    });
    appendDrawing(fillBody, context, "box");
    appendDrawing(fillBody, context, "cloud");

    const drawingTextBody = inspectorGroup(content, {
      id: "cloud-font",
      title: t("inspector.groupDrawingText"),
      summary: fontSizeSummary(context),
      defaultOpen: false,
    });
    appendStyle(drawingTextBody, context, "text");
    return;
  }

  if (item.kind === "symbol") {
    const symbolBody = inspectorGroup(content, {
      id: "symbol",
      title: t("inspector.groupSymbol"),
      summary: symbolSummary(context),
      defaultOpen: true,
    });
    appendLabel(symbolBody, context);
    appendSymbol(symbolBody, context);
    appendStyle(symbolBody, context, "rotation");
    return;
  }

  if (item.kind === "image") {
    const imageBody = inspectorGroup(content, {
      id: "image",
      title: t("inspector.groupImage"),
      summary: imageSummary(context),
      defaultOpen: true,
    });
    appendLabel(imageBody, context);
    appendImage(imageBody, context);
    appendStyle(imageBody, context, "rotation");
    return;
  }

  if (item.kind === "schedule") {
    const scheduleBody = inspectorGroup(content, {
      id: "schedule",
      title: t("inspector.groupSchedule"),
      summary: findSchedule(context.project, context.item.scheduleId)?.name ?? "",
      defaultOpen: true,
    });
    appendLabel(scheduleBody, context);
    appendSchedule(scheduleBody, context);
    const appearanceBody = inspectorGroup(content, {
      id: "appearance",
      title: t("inspector.groupAppearance"),
      summary: t("inspector.groupAppearanceSummary"),
      defaultOpen: false,
    });
    appendStyle(appearanceBody, context, "appearance");
    return;
  }

  if (
    item.kind === "text" ||
    item.kind === "textbox" ||
    item.kind === "callout" ||
    item.kind === "stamp" ||
    item.kind === "delta"
  ) {
    const textBody = inspectorGroup(content, {
      id: "text-label",
      title: t("inspector.groupTextLabel"),
      defaultOpen: true,
    });
    appendLabel(textBody, context);
    appendDrawing(textBody, context, "text");
    appendDrawing(textBody, context, "box");
    appendStyle(textBody, context, "rotation");

    const drawingTextBody = inspectorGroup(content, {
      id: "drawing-text",
      title: t("inspector.groupDrawingText"),
      summary: fontSizeSummary(context),
      defaultOpen: false,
    });
    appendStyle(drawingTextBody, context, "text");
    return;
  }

  // Drawing shapes, rails and any remaining kinds: one open first group
  // holding their existing controls, regrouped but never dropped.
  const drawingBody = inspectorGroup(content, {
    id: "drawing",
    title: t("inspector.groupDrawing"),
    defaultOpen: true,
  });
  appendLabel(drawingBody, context);
  appendSymbol(drawingBody, context);
  appendDrawing(drawingBody, context, "highlight");
  appendStyle(drawingBody, context, "appearance");
  appendStyle(drawingBody, context, "rotation");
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
  appendActionRow(sticky, context);
  container.append(sticky);

  const content = el("div", "inspector-properties-content");
  container.append(content);
  appendGroupedSections(content, context);
  appendDangerZone(content, context);
  return container;
}
