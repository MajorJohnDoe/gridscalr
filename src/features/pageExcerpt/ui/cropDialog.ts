import { t } from "../../../i18n";
import { openDlg } from "../../dialogHost";
import { isEditableTarget } from "../../../ui/dom";
import { formatScaleRatio } from "../../../model/units";
import { largestCenteredCrop, refitCropAspect, type CropRect } from "../model/crop";
import {
  defaultOrientationFor,
  paperAspect,
  paperSizePt,
  type ExcerptOrientation,
  type ExcerptPaper,
} from "../model/paper";
import { deriveExcerptScale } from "../model/scale";
import { fitView, sourceToStage, type ExcerptView } from "../model/view";
import { renderSourcePreview, type SourcePreviewTask } from "../io/preview";
import type { ExcerptCropSelection, ExcerptSourcePage } from "../sourcePage";
import { bindCropInteraction } from "./cropInteraction";
import { buildCropView } from "./cropView";

export interface CropDialogOptions {
  mode: "add" | "new";
  sourceName: string;
  pages: readonly ExcerptSourcePage[];
  initialPageId: string;
  initialPaper?: ExcerptPaper;
}

export async function openExcerptCropDialog(
  options: CropDialogOptions,
): Promise<ExcerptCropSelection | null> {
  if (!options.pages.length) return null;
  let selectedPageId = options.pages.some((page) => page.id === options.initialPageId)
    ? options.initialPageId
    : options.pages[0].id;
  let paper: ExcerptPaper = options.initialPaper ?? "A4";
  let orientation: ExcerptOrientation = "portrait";
  let crop: CropRect = { x: 0, y: 0, width: 0, height: 0 };
  let view: ExcerptView = { zoom: 1, panX: 0, panY: 0 };
  let sourceWidth = 0;
  let sourceHeight = 0;
  let loaded = false;
  let disposed = false;
  let epoch = 0;
  let previewTask: SourcePreviewTask | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let primary: HTMLButtonElement | null = null;
  let dialogEl: HTMLElement | null = null;
  let lastStage = { width: 0, height: 0 };
  const resize: { observer: ResizeObserver | null } = { observer: null };

  const viewElements = buildCropView({
    pages: options.pages,
    selectedPageId,
    paper,
    orientation,
    onPageChange: (pageId) => void loadSelectedPage(pageId, true),
    onPaperChange: (value) => {
      paper = value;
      applyAspect();
    },
    onOrientationChange: (value) => {
      orientation = value;
      applyAspect();
    },
  });
  const { body, stage, loading, frame, scaleNote, orientationSeg, zoomOut, zoomIn, fit } =
    viewElements;
  let pageSelect = viewElements.pageSelect;

  const stageSize = () => {
    const rect = stage.getBoundingClientRect();
    return {
      width: rect.width || stage.clientWidth || 720,
      height: rect.height || stage.clientHeight || 420,
    };
  };
  const aspect = () => paperAspect(paper, orientation);
  const activePage = () =>
    options.pages.find((page) => page.id === selectedPageId) ?? options.pages[0];

  const updatePrimary = () => {
    if (primary) primary.disabled = !loaded;
    stage.setAttribute("aria-busy", String(!loaded));
  };

  const updateScaleNote = () => {
    if (!loaded) {
      scaleNote.textContent = "";
      scaleNote.classList.remove("is-warning");
      return;
    }
    const target = paperSizePt(paper, orientation);
    const derived = deriveExcerptScale(activePage().pointsPerMeter, crop.width, target.width);
    scaleNote.textContent = derived
      ? t("pageExcerpt.scaleFollows", { ratio: formatScaleRatio(derived.ratio) })
      : t("pageExcerpt.notToScale");
    scaleNote.classList.toggle("is-warning", !derived);
  };

  const render = () => {
    if (!loaded || !canvas) return;
    const box = stageSize();
    const origin = sourceToStage(
      { x: 0, y: 0 },
      sourceWidth,
      sourceHeight,
      box.width,
      box.height,
      view,
    );
    canvas.style.left = `${origin.x}px`;
    canvas.style.top = `${origin.y}px`;
    canvas.style.width = `${sourceWidth * view.zoom}px`;
    canvas.style.height = `${sourceHeight * view.zoom}px`;
    frame.style.left = `${origin.x + crop.x * view.zoom}px`;
    frame.style.top = `${origin.y + crop.y * view.zoom}px`;
    frame.style.width = `${crop.width * view.zoom}px`;
    frame.style.height = `${crop.height * view.zoom}px`;
  };

  const fitToStage = () => {
    if (!loaded) return;
    const box = stageSize();
    view = fitView(sourceWidth, sourceHeight, box.width, box.height);
    render();
  };

  const applyAspect = () => {
    if (!loaded) return;
    crop = refitCropAspect(crop, sourceWidth, sourceHeight, aspect());
    updateScaleNote();
    render();
  };

  const cancelPreview = () => {
    if (previewTask) {
      previewTask.cancel();
      previewTask = null;
    }
  };

  const loadSelectedPage = async (pageId: string, resetOrientation: boolean) => {
    const descriptor = options.pages.find((page) => page.id === pageId);
    if (!descriptor) return;
    selectedPageId = pageId;
    if (pageSelect) pageSelect.value = pageId;
    epoch += 1;
    const current = epoch;
    loaded = false;
    cancelPreview();
    stage.classList.remove("is-ready");
    if (canvas) canvas.hidden = true;
    loading.hidden = false;
    loading.textContent = t("pageExcerpt.loading");
    updatePrimary();
    try {
      const page = await descriptor.loadPage();
      if (disposed || current !== epoch) return;
      const task = renderSourcePreview(page);
      previewTask = task;
      const preview = await task.promise;
      if (disposed || current !== epoch) return;
      previewTask = null;
      preview.canvas.classList.add("excerpt-source-canvas");
      preview.canvas.hidden = true;
      const old = canvas;
      canvas = preview.canvas;
      stage.insertBefore(canvas, frame);
      old?.remove();
      sourceWidth = preview.width;
      sourceHeight = preview.height;
      if (resetOrientation) {
        orientation = defaultOrientationFor(sourceWidth, sourceHeight);
        orientationSeg.setValue(orientation);
      }
      crop = largestCenteredCrop(sourceWidth, sourceHeight, aspect());
      loaded = true;
      loading.hidden = true;
      canvas.hidden = false;
      stage.classList.add("is-ready");
      updatePrimary();
      fitToStage();
      updateScaleNote();
    } catch {
      if (disposed || current !== epoch) return;
      loading.hidden = false;
      loading.textContent = t("pageExcerpt.loadFailed");
      stage.classList.remove("is-ready");
      updatePrimary();
    }
  };

  const interaction = bindCropInteraction({
    stage: () => stage,
    frame: () => frame,
    sourceSize: () => ({ width: sourceWidth, height: sourceHeight }),
    stageSize,
    view: () => view,
    crop: () => crop,
    aspect,
    setView: (next) => {
      view = next;
    },
    setCrop: (next) => {
      crop = next;
      updateScaleNote();
    },
    render,
  });

  const zoomStep = (factor: number) => {
    if (!loaded) return;
    const nextZoom = Math.min(16, Math.max(0.02, view.zoom * factor));
    const ratio = nextZoom / view.zoom;
    view = { zoom: nextZoom, panX: view.panX * ratio, panY: view.panY * ratio };
    render();
  };

  zoomOut.addEventListener("click", () => zoomStep(1 / 1.25));
  zoomIn.addEventListener("click", () => zoomStep(1.25));
  fit.addEventListener("click", fitToStage);

  const onWindowKeyDown = (event: KeyboardEvent) => {
    if (event.code !== "Space" || isEditableTarget(event.target)) return;
    const target = event.target as HTMLElement | null;
    if (!dialogEl || !dialogEl.contains(target ?? document.activeElement)) return;
    if (target?.closest("button:not(.excerpt-handle), select, input, textarea, a")) return;
    event.preventDefault();
    interaction.setSpaceDown(true);
  };
  const onWindowKeyUp = (event: KeyboardEvent) => {
    if (event.code === "Space") interaction.setSpaceDown(false);
  };
  const onWindowBlur = () => interaction.setSpaceDown(false);

  try {
    const result = await openDlg({
      title: t("pageExcerpt.title"),
      subtitle: options.sourceName,
      icon: "crop",
      archetype: "wide",
      className: "page-excerpt-window",
      body,
      actions: [
        { label: t("common.cancel"), value: "__cancel__", ghost: true },
        {
          label:
            options.mode === "new" ? t("pageExcerpt.createProject") : t("pageExcerpt.createPage"),
          value: "create",
          primary: true,
        },
      ],
      onValidate: () => (loaded ? null : t("pageExcerpt.loading")),
      onMount: (modal) => {
        dialogEl = modal;
        pageSelect = viewElements.pageSelect;
        primary = modal.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="create"]');
        updatePrimary();
        window.addEventListener("keydown", onWindowKeyDown);
        window.addEventListener("keyup", onWindowKeyUp);
        window.addEventListener("blur", onWindowBlur);
        if (typeof ResizeObserver !== "undefined") {
          resize.observer = new ResizeObserver((entries) => {
            const rect = entries[0]?.contentRect;
            if (!rect || !loaded) return;
            if (
              Math.abs(rect.width - lastStage.width) < 1 &&
              Math.abs(rect.height - lastStage.height) < 1
            ) {
              return;
            }
            lastStage = { width: rect.width, height: rect.height };
            fitToStage();
          });
          resize.observer.observe(stage);
        }
        void loadSelectedPage(selectedPageId, true);
      },
    });
    if (result !== "create" || !loaded) return null;
    const box = paperSizePt(paper, orientation);
    return {
      pageId: selectedPageId,
      crop: { ...crop },
      paper,
      orientation,
      targetWidth: box.width,
      targetHeight: box.height,
    };
  } finally {
    disposed = true;
    epoch += 1;
    cancelPreview();
    resize.observer?.disconnect();
    resize.observer = null;
    interaction.dispose();
    window.removeEventListener("keydown", onWindowKeyDown);
    window.removeEventListener("keyup", onWindowKeyUp);
    window.removeEventListener("blur", onWindowBlur);
  }
}
