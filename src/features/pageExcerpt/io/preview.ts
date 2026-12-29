import type { PDFPageProxy } from "pdfjs-dist";

export interface SourcePreview {
  canvas: HTMLCanvasElement;
  /** Page width and height in viewport scale-1 coordinates. */
  width: number;
  height: number;
}

export interface SourcePreviewTask {
  promise: Promise<SourcePreview>;
  cancel(): void;
}

const MAX_PREVIEW_SIDE = 2048;

/**
 * Renders one source page for the crop preview. The raster resolution is
 * bounded independently of the viewport zoom so zooming stays responsive while
 * the crop math stays in scale-1 source coordinates.
 */
export function renderSourcePreview(page: PDFPageProxy): SourcePreviewTask {
  const base = page.getViewport({ scale: 1 });
  const longest = Math.max(base.width, base.height, 1);
  const scale = Math.min(2, MAX_PREVIEW_SIDE / longest);
  const viewport = base.clone({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.min(MAX_PREVIEW_SIDE, Math.ceil(viewport.width)));
  canvas.height = Math.max(1, Math.min(MAX_PREVIEW_SIDE, Math.ceil(viewport.height)));
  const task = page.render({
    canvas,
    viewport,
    background: "#ffffff",
    intent: "display",
  }) as unknown as { promise: Promise<unknown>; cancel?: () => void };
  const promise = task.promise.then(() => ({
    canvas,
    width: base.width,
    height: base.height,
  }));
  return {
    promise,
    cancel: () => {
      try {
        task.cancel?.();
      } catch {
        // The render may already have completed.
      }
    },
  };
}
