import { t } from "../i18n";
import { openDlg, v5ChoiceGroup, v5Notice, v5Segmented, v5Stack } from "../features/dialogHost";
import {
  cropAreaPercent,
  formatPageList,
  parsePageRange,
  type DrawingExportOptions,
  type NormalizedCrop,
} from "../model/export";
import type { LayerKind } from "../model/types";
import { formatNumber } from "../model/units";
import { closeActiveModal } from "./dialogs";
import { el } from "./dom";
import { icon } from "./icons";
import { exportCheckbox } from "./exportControls";

export interface DrawingExportLayer {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  color: string;
}

export interface DrawingExportDialogOptions {
  currentPage: number;
  pageCount: number;
  layers: DrawingExportLayer[];
  initial: DrawingExportOptions;
  /** Keeps the area mode when the dialog reopens after drawing a crop. */
  initialAreaMode?: "whole" | "crop";
  /** Page used when the crop was drawn, shown to make the relative area clear. */
  cropReferencePage: number;
  /** The name the exported file will be offered under, shown in the summary. */
  fileName?: string;
}

export interface DrawingExportDialogResult {
  action: "export" | "crop";
  options: DrawingExportOptions;
}

export function drawingExportDialog(
  options: DrawingExportDialogOptions,
): Promise<DrawingExportDialogResult | null> {
  const { currentPage, pageCount, layers, initial } = options;
  const allPages = Array.from({ length: pageCount }, (_, index) => index + 1);
  const initialPages = [...new Set(initial.pages)]
    .filter((page) => Number.isInteger(page) && page >= 1 && page <= pageCount)
    .sort((a, b) => a - b);
  const initialIsAll =
    initialPages.length === pageCount && initialPages.every((page, index) => page === index + 1);
  let pageMode: "current" | "all" | "range" =
    initialPages.length === 1 && initialPages[0] === currentPage
      ? "current"
      : initialIsAll
        ? "all"
        : "range";
  const initialRange = formatPageList(initialPages.length ? initialPages : [currentPage]);
  let areaMode: "whole" | "crop" = options.initialAreaMode ?? (initial.crop ? "crop" : "whole");
  let crop: NormalizedCrop | undefined = initial.crop ? { ...initial.crop } : undefined;
  const selectedLayers = new Set(
    layers
      .filter((layer) => layer.visible && initial.layerIds.includes(layer.id))
      .map((layer) => layer.id),
  );
  let includeLabels = initial.includeLabels;
  let includeCalibration = initial.includeCalibration;
  let includeLegend = initial.includeLegend;
  let primary: HTMLButtonElement | null = null;

  const body = v5Stack();
  const layout = el("div", "d-export-layout");
  const main = el("div", "d-export-main");
  const summaryAside = el("aside", "d-export-summary");
  summaryAside.setAttribute("aria-label", t("dialogs.export.summary"));
  layout.append(main, summaryAside);
  body.append(layout);

  const sectionHead = (title: string, className: string): HTMLElement => {
    const head = el("div", `d-head-row ${className}`);
    head.append(el("h3", "d-section-title", title));
    return head;
  };

  const areaSection = el("section", "d-export-section d-export-area");
  const areaHead = sectionHead(t("dialogs.export.area"), "d-export-area-head");
  const areaActions = el("div", "d-inline d-export-area-actions");
  const drawAreaButton = el("button", "d-btn is-small", t("dialogs.export.drawArea"));
  drawAreaButton.type = "button";
  drawAreaButton.dataset.exportCrop = "true";
  const clearAreaButton = el("button", "d-btn is-small is-ghost", t("common.clear"));
  clearAreaButton.type = "button";
  areaActions.append(drawAreaButton, clearAreaButton);
  areaHead.append(areaActions);
  const areaChoices = v5ChoiceGroup<"whole" | "crop">(
    `drawing-export-area-${Date.now()}`,
    [
      {
        value: "whole",
        title: t("dialogs.export.whole"),
        note: t("dialogs.export.wholeNote"),
        icon: "file",
      },
      {
        value: "crop",
        title: t("dialogs.export.crop"),
        note: t("dialogs.export.cropNote"),
        icon: "target",
      },
    ],
    areaMode,
    (value) => {
      areaMode = value;
      update();
    },
    {
      ariaLabel: t("dialogs.export.area"),
      className: "d-choice-grid d-mb10 d-export-area-choices",
    },
  );
  const cropDetail = el("p", "d-hint d-export-crop-detail");
  areaSection.append(areaHead, areaChoices.element, cropDetail);
  main.append(areaSection);

  const pagesSection = el("section", "d-export-section d-export-pages");
  const pagesHead = sectionHead(t("dialogs.export.pages"), "d-export-pages-head");
  pagesHead.append(
    el(
      "span",
      "d-tiny d-muted d-export-pages-count",
      t("dialogs.export.pagesInProject", { count: pageCount }),
    ),
  );
  const rangeId = `drawing-export-range-${Date.now()}`;
  const rangeLabel = el("label", "d-sr", t("dialogs.export.pageRange"));
  rangeLabel.htmlFor = rangeId;
  const rangeInput = el("input", "d-input d-export-range-input") as HTMLInputElement;
  rangeInput.id = rangeId;
  rangeInput.type = "text";
  rangeInput.placeholder = t("dialogs.export.rangePlaceholder");
  rangeInput.value = pageMode === "range" ? initialRange : "";
  const rangeError = el("p", "d-error");
  rangeError.setAttribute("role", "alert");
  rangeError.hidden = true;
  const rangeField = el("div", "d-field d-export-range-field");
  rangeField.append(rangeLabel, rangeInput, rangeError);
  const pageSeg = v5Segmented<"current" | "all" | "range">(
    t("dialogs.export.pages"),
    [
      {
        value: "current",
        label: t("dialogs.export.currentPage", { page: currentPage }),
      },
      { value: "all", label: t("dialogs.export.allPages", { count: pageCount }) },
      { value: "range", label: t("dialogs.export.range") },
    ],
    pageMode,
    (value) => {
      const previous = pageMode;
      pageMode = value;
      if (value === "range" && !rangeInput.value.trim()) {
        rangeInput.value = formatPageList(previous === "all" ? allPages : [currentPage]);
      }
      update();
    },
  );
  const pageRow = el("div", "d-inline d-export-page-row");
  pageRow.append(pageSeg.element, rangeField);
  pagesSection.append(pagesHead, pageRow);
  main.append(pagesSection);

  const layerSection = el("section", "d-export-section d-export-layers");
  const layerHead = sectionHead(t("dialogs.export.layers"), "d-export-layers-head");
  const layerTools = el("div", "d-inline d-export-layers-tools");
  const layerCount = el("span", "d-tiny d-muted d-export-layer-count");
  const layerActions = el("div", "d-inline d-export-layer-actions");
  const selectAll = el("button", "d-btn is-small is-ghost", t("dialogs.export.selectAll"));
  selectAll.type = "button";
  const clearAll = el("button", "d-btn is-small is-ghost", t("common.clear"));
  clearAll.type = "button";
  layerActions.append(selectAll, clearAll);
  layerTools.append(layerCount, layerActions);
  layerHead.append(layerTools);
  const layerCard = el("div", "d-card d-export-layer-card");
  const layerPad = el("div", "d-card-pad d-export-layer-pad");
  const layerList = el("div", "d-export-layer-list");
  const layerInputs = new Map<string, HTMLInputElement>();
  for (const layer of layers) {
    const row = el("label", `d-layer-row${layer.visible ? "" : " is-disabled"}`);
    const input = el("input") as HTMLInputElement;
    input.type = "checkbox";
    input.checked = layer.visible && selectedLayers.has(layer.id);
    input.disabled = !layer.visible;
    input.addEventListener("change", () => {
      if (input.checked) selectedLayers.add(layer.id);
      else selectedLayers.delete(layer.id);
      update();
    });
    layerInputs.set(layer.id, input);
    const swatch = el("span", "d-swatch d-export-layer-swatch");
    swatch.setAttribute("aria-hidden", "true");
    swatch.style.setProperty("--layer-color", layer.color);
    row.append(input, swatch, el("span", "d-grow d-export-layer-name", layer.name));
    if (!layer.visible) {
      row.append(el("span", "d-pill is-neutral d-export-layer-hidden", t("common.hidden")));
    }
    layerList.append(row);
  }
  layerPad.append(layerList);
  layerCard.append(layerPad);
  layerSection.append(
    layerHead,
    layerCard,
    el("p", "d-hint d-export-layers-note", t("dialogs.export.layersNote")),
  );
  let includeOcg = initial.includeOcg === true;
  const ocgCheck = exportCheckbox(t("dialogs.export.ocg"), t("dialogs.export.ocgNote"), includeOcg);
  ocgCheck.input.addEventListener("change", () => {
    includeOcg = ocgCheck.input.checked;
    update();
  });
  main.append(layerSection);

  const optionsSection = el("section", "d-export-section d-export-content");
  const contentHead = sectionHead(t("dialogs.export.content"), "d-export-content-head");
  const labelsCheck = exportCheckbox(
    t("dialogs.export.labels"),
    t("dialogs.export.labelsNote"),
    includeLabels,
  );
  const calibrationCheck = exportCheckbox(
    t("dialogs.export.calibration"),
    t("dialogs.export.calibrationNote"),
    includeCalibration,
  );
  const legendCheck = exportCheckbox(
    t("dialogs.export.legend"),
    t("dialogs.export.legendNote"),
    includeLegend,
  );
  let includeAnnotations = initial.includeAnnotations === true;
  const annotationsCheck = exportCheckbox(
    t("dialogs.export.annotations"),
    t("dialogs.export.annotationsNote"),
    includeAnnotations,
  );
  labelsCheck.input.addEventListener("change", () => {
    includeLabels = labelsCheck.input.checked;
    update();
  });
  calibrationCheck.input.addEventListener("change", () => {
    includeCalibration = calibrationCheck.input.checked;
    update();
  });
  legendCheck.input.addEventListener("change", () => {
    includeLegend = legendCheck.input.checked;
    update();
  });
  annotationsCheck.input.addEventListener("change", () => {
    includeAnnotations = annotationsCheck.input.checked;
    update();
  });
  const contentList = el("div", "d-stack d-export-content-list");
  contentList.append(labelsCheck.row, calibrationCheck.row, legendCheck.row);
  optionsSection.append(contentHead, contentList);
  main.append(optionsSection);

  const advanced = el("details", "d-card d-export-advanced");
  advanced.append(
    el("summary", "d-label d-export-advanced-summary", t("dialogs.export.advanced")),
    ocgCheck.row,
    annotationsCheck.row,
  );
  main.append(advanced);

  const summaryRows = new Map<string, HTMLElement>();
  const summaryRow = (keyName: string, label: string): HTMLElement => {
    const row = el("div", "d-export-summary-row");
    const value = el("b", "d-export-summary-value");
    row.append(el("span", "", label), value);
    summaryRows.set(keyName, value);
    return row;
  };
  const summaryFileRow = options.fileName ? summaryRow("file", t("dialogs.export.fileName")) : null;
  if (summaryFileRow && options.fileName) {
    const value = summaryRows.get("file")!;
    value.classList.add("d-export-summary-file");
    value.title = options.fileName;
  }
  const summaryWarning = el("div", "d-notice is-warn d-export-summary-warning");
  summaryWarning.setAttribute("role", "status");
  const warningIcon = el("span");
  warningIcon.setAttribute("aria-hidden", "true");
  warningIcon.innerHTML = icon("warning", 16);
  const warningText = el("span");
  summaryWarning.append(warningIcon, warningText);
  const summaryVisibility = v5Notice(
    "info",
    t("dialogs.export.visibilityNote"),
    "d-export-visibility-note",
  );
  const visibleLayerCount = layers.filter((layer) => layer.visible).length;
  summaryAside.append(
    el("h3", "d-section-title d-export-summary-title", t("dialogs.export.summary")),
  );
  if (summaryFileRow) summaryAside.append(summaryFileRow);
  summaryAside.append(
    summaryRow("pages", t("dialogs.export.summaryPages")),
    summaryRow("area", t("dialogs.export.area")),
    summaryRow("layers", t("dialogs.export.summaryLayers")),
    summaryRow("labels", t("dialogs.export.labels")),
    summaryRow("calibration", t("dialogs.export.calibration")),
    summaryRow("legend", t("dialogs.export.legend")),
    summaryRow("ocg", t("dialogs.export.ocg")),
    summaryRow("annotations", t("dialogs.export.annotations")),
    summaryWarning,
    summaryVisibility,
  );

  const onOff = (on: boolean): string => t(on ? "dialogs.export.on" : "dialogs.export.off");
  const updateSummary = () => {
    const selected = collect().layerIds.length;
    summaryRows.get("pages")!.textContent = t("dialogs.export.summaryPagesCount", {
      count: selectedPageNumbers().length,
    });
    summaryRows.get("area")!.textContent = t(
      areaMode === "crop" ? "dialogs.export.crop" : "dialogs.export.whole",
    );
    summaryRows.get("layers")!.textContent = t("dialogs.export.layersSelected", {
      selected,
      total: visibleLayerCount,
    });
    summaryRows.get("labels")!.textContent = onOff(includeLabels);
    summaryRows.get("calibration")!.textContent = onOff(includeCalibration);
    summaryRows.get("legend")!.textContent = includeLegend
      ? t("dialogs.export.legendPage")
      : onOff(false);
    summaryRows.get("ocg")!.textContent = t(
      includeOcg ? "dialogs.export.ocgOn" : "dialogs.export.ocgOff",
    );
    summaryRows.get("annotations")!.textContent = onOff(includeAnnotations);
    if (options.fileName) summaryRows.get("file")!.textContent = options.fileName;
    layerCount.textContent = t("dialogs.export.layersSelectedCount", {
      selected,
      total: visibleLayerCount,
    });
    summaryWarning.hidden = selected > 0;
    warningText.textContent = selected > 0 ? "" : t("dialogs.export.noLayersWarning");
  };

  const syncArea = () => {
    areaChoices.setValue(areaMode);
    cropDetail.hidden = !crop && areaMode !== "crop";
    cropDetail.textContent = crop
      ? t("dialogs.export.cropPercent", {
          width: formatNumber(crop.width * 100, 1),
          height: formatNumber(crop.height * 100, 1),
          page: options.cropReferencePage,
          area: formatNumber(cropAreaPercent(crop), 1),
        })
      : t("dialogs.export.noArea");
    clearAreaButton.disabled = !crop;
    drawAreaButton.textContent = crop
      ? t("dialogs.export.redrawArea")
      : t("dialogs.export.drawArea");
  };

  const syncPages = () => {
    pageSeg.setValue(pageMode);
  };

  const selectedPageNumbers = (): number[] => {
    if (pageMode === "current") return [currentPage];
    if (pageMode === "all") return [...allPages];
    return parsePageRange(rangeInput.value, pageCount).pages;
  };

  const rangeValidation = (): string | null => {
    if (pageMode !== "range") return null;
    return parsePageRange(rangeInput.value, pageCount).error;
  };

  const collect = (): DrawingExportOptions => ({
    pages: selectedPageNumbers(),
    crop: areaMode === "crop" ? crop : undefined,
    layerIds: layers
      .filter((layer) => layer.visible && selectedLayers.has(layer.id))
      .map((layer) => layer.id),
    includeLabels,
    includeCalibration,
    includeLegend,
    includeOcg,
    includeAnnotations,
  });

  const validation = (): string | null => {
    const range = rangeValidation();
    if (range) return range;
    const pages = selectedPageNumbers();
    if (!pages.length) return t("dialogs.export.validation.noPages");
    if (areaMode === "crop" && !crop) return t("dialogs.export.validation.noArea");
    if (!collect().layerIds.length) return t("dialogs.export.validation.noLayers");
    return null;
  };

  const update = () => {
    syncArea();
    syncPages();
    const range = rangeValidation();
    rangeError.hidden = !range;
    rangeError.textContent = range ?? "";
    const error = validation();
    if (primary) {
      primary.disabled = Boolean(error);
      primary.title = error ?? t("dialogs.export.primaryTitle");
    }
    legendCheck.row.title = "";
    const legendNote = legendCheck.row.querySelector<HTMLElement>("small");
    if (legendNote) {
      legendNote.textContent = includeLegend
        ? t("dialogs.export.legendWithPages", { count: selectedPageNumbers().length })
        : t("dialogs.export.legendNote");
    }
    updateSummary();
  };

  rangeInput.addEventListener("input", () => {
    pageMode = "range";
    update();
  });
  drawAreaButton.addEventListener("click", () => {
    areaMode = "crop";
    update();
    finishDialog("crop");
    closeActiveModal();
  });
  clearAreaButton.addEventListener("click", () => {
    crop = undefined;
    update();
  });
  selectAll.addEventListener("click", () => {
    for (const layer of layers) {
      if (!layer.visible) continue;
      selectedLayers.add(layer.id);
      const input = layerInputs.get(layer.id);
      if (input) input.checked = true;
    }
    update();
  });
  clearAll.addEventListener("click", () => {
    selectedLayers.clear();
    for (const input of layerInputs.values()) input.checked = false;
    update();
  });

  let finishDialog: (value: string | null) => void = () => undefined;
  const result = new Promise<DrawingExportDialogResult | null>((resolve) => {
    finishDialog = (value) => {
      if (value === "export" || value === "crop") {
        resolve({ action: value, options: collect() });
      } else {
        resolve(null);
      }
    };
  });

  void openDlg({
    title: t("dialogs.export.title"),
    subtitle: t("dialogs.export.subtitle"),
    icon: "download",
    archetype: "standard",
    className: "drawing-export-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.export"), value: "export", primary: true },
    ],
    onMount: (modal) => {
      primary = modal.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="export"]');
      update();
    },
  }).then((value) => {
    if (value === "export") {
      finishDialog(value);
    } else {
      finishDialog(null);
    }
  });

  update();
  return result;
}
