import { t, type MessageKey } from "../../../i18n";
import { v5Segmented, type V5Segmented } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { CROP_HANDLES, type CropHandle } from "../model/crop";
import {
  EXCERPT_ORIENTATIONS,
  EXCERPT_PAPERS,
  type ExcerptOrientation,
  type ExcerptPaper,
} from "../model/paper";
import type { ExcerptSourcePage } from "../sourcePage";

const HANDLE_KEYS: Record<CropHandle, MessageKey> = {
  nw: "pageExcerpt.handle.nw",
  ne: "pageExcerpt.handle.ne",
  sw: "pageExcerpt.handle.sw",
  se: "pageExcerpt.handle.se",
};

const ORIENTATION_KEYS: Record<ExcerptOrientation, MessageKey> = {
  portrait: "pageExcerpt.portrait",
  landscape: "pageExcerpt.landscape",
};

export interface CropViewElements {
  body: HTMLElement;
  stage: HTMLElement;
  loading: HTMLElement;
  frame: HTMLElement;
  scaleNote: HTMLElement;
  pageSelect: HTMLSelectElement | null;
  paperSeg: V5Segmented<ExcerptPaper>;
  orientationSeg: V5Segmented<ExcerptOrientation>;
  zoomOut: HTMLButtonElement;
  zoomIn: HTMLButtonElement;
  fit: HTMLButtonElement;
}

export interface CropViewOptions {
  pages: readonly ExcerptSourcePage[];
  selectedPageId: string;
  paper: ExcerptPaper;
  orientation: ExcerptOrientation;
  onPageChange(pageId: string): void;
  onPaperChange(paper: ExcerptPaper): void;
  onOrientationChange(orientation: ExcerptOrientation): void;
}

export function buildCropView(options: CropViewOptions): CropViewElements {
  const body = el("div", "d-stack excerpt-dialog");
  const toolbar = el("div", "d-toolbar excerpt-toolbar");
  body.append(toolbar);

  let pageSelect: HTMLSelectElement | null = null;
  if (options.pages.length > 1) {
    const field = el("label", "d-field excerpt-field excerpt-page-field");
    field.append(el("span", "d-label", t("pageExcerpt.sourcePage")));
    pageSelect = el("select", "d-select excerpt-page-select");
    pageSelect.setAttribute("aria-label", t("pageExcerpt.sourcePage"));
    for (const page of options.pages) {
      const item = el("option", "", page.label);
      item.value = page.id;
      item.selected = page.id === options.selectedPageId;
      pageSelect.append(item);
    }
    pageSelect.addEventListener("change", () => options.onPageChange(pageSelect!.value));
    field.append(pageSelect);
    toolbar.append(field);
  }

  const paperField = el("div", "d-field excerpt-field");
  paperField.append(el("span", "d-label", t("pageExcerpt.paper")));
  const paperSeg = v5Segmented(
    t("pageExcerpt.paper"),
    EXCERPT_PAPERS.map((value) => ({ value, label: value })),
    options.paper,
    options.onPaperChange,
  );
  paperField.append(paperSeg.element);
  toolbar.append(paperField);

  const orientationField = el("div", "d-field excerpt-field");
  orientationField.append(el("span", "d-label", t("pageExcerpt.orientation")));
  const orientationSeg = v5Segmented(
    t("pageExcerpt.orientation"),
    EXCERPT_ORIENTATIONS.map((value) => ({
      value,
      label: t(ORIENTATION_KEYS[value]),
    })),
    options.orientation,
    options.onOrientationChange,
  );
  orientationField.append(orientationSeg.element);
  toolbar.append(orientationField);

  const stage = el("div", "excerpt-stage");
  stage.setAttribute("aria-busy", "true");
  const loading = el("p", "excerpt-loading", t("pageExcerpt.loading"));
  loading.setAttribute("role", "status");
  const frame = el("div", "excerpt-frame");
  frame.tabIndex = 0;
  frame.setAttribute("role", "group");
  frame.setAttribute("aria-label", t("pageExcerpt.frame"));
  frame.setAttribute("data-dialog-autofocus", "true");
  for (const handle of CROP_HANDLES) {
    const button = el("button", `excerpt-handle is-${handle}`);
    button.type = "button";
    button.dataset.excerptHandle = handle;
    const label = t(HANDLE_KEYS[handle]);
    button.title = label;
    button.setAttribute("aria-label", label);
    frame.append(button);
  }
  stage.append(loading, frame);
  body.append(stage);

  const controls = el("div", "excerpt-controls");
  const zoomGroup = el("div", "excerpt-zoom-group");
  const zoomOut = el("button", "d-btn is-icon");
  zoomOut.type = "button";
  zoomOut.innerHTML = icon("zoomOut", 16);
  zoomOut.title = t("pageExcerpt.zoomOut");
  zoomOut.setAttribute("aria-label", t("pageExcerpt.zoomOut"));
  const zoomIn = el("button", "d-btn is-icon");
  zoomIn.type = "button";
  zoomIn.innerHTML = icon("zoomIn", 16);
  zoomIn.title = t("pageExcerpt.zoomIn");
  zoomIn.setAttribute("aria-label", t("pageExcerpt.zoomIn"));
  const fit = el("button", "d-btn excerpt-fit");
  fit.type = "button";
  const fitIcon = el("span");
  fitIcon.setAttribute("aria-hidden", "true");
  fitIcon.innerHTML = icon("fit", 14);
  fit.append(fitIcon, document.createTextNode(t("pageExcerpt.fit")));
  zoomGroup.append(zoomOut, zoomIn, fit);
  const scaleNote = el("p", "d-hint excerpt-scale");
  scaleNote.setAttribute("role", "status");
  controls.append(zoomGroup, scaleNote);
  body.append(controls);

  return {
    body,
    stage,
    loading,
    frame,
    scaleNote,
    pageSelect,
    paperSeg,
    orientationSeg,
    zoomOut,
    zoomIn,
    fit,
  };
}
