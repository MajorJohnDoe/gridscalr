import {
  CROP_HANDLES,
  MIN_CROP_WIDTH,
  moveCrop,
  resizeCropByStep,
  type CropHandle,
  type CropRect,
} from "../model/crop";
import type { ExcerptView } from "../model/view";

export interface CropKeyboardSurface {
  sourceSize(): { width: number; height: number };
  view(): ExcerptView;
  crop(): CropRect;
  aspect(): number;
  setCrop(crop: CropRect): void;
  render(): void;
}

function arrowDirection(event: KeyboardEvent): { x: number; y: number } | null {
  if (event.key === "ArrowLeft") return { x: -1, y: 0 };
  if (event.key === "ArrowRight") return { x: 1, y: 0 };
  if (event.key === "ArrowUp") return { x: 0, y: -1 };
  if (event.key === "ArrowDown") return { x: 0, y: 1 };
  return null;
}

function keyboardStep(event: KeyboardEvent, surface: CropKeyboardSurface): number {
  return (event.shiftKey ? 24 : 4) / surface.view().zoom;
}

/** Arrow-key move and resize for the focused crop frame and corner handles. */
export function bindCropKeyboard(surface: CropKeyboardSurface, frame: HTMLElement): () => void {
  const handles = [...frame.querySelectorAll<HTMLElement>("[data-excerpt-handle]")];
  const moveByKey = (event: KeyboardEvent): void => {
    const direction = arrowDirection(event);
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const source = surface.sourceSize();
    if (source.width <= 0 || source.height <= 0) return;
    const step = keyboardStep(event, surface);
    surface.setCrop(
      moveCrop(surface.crop(), direction.x * step, direction.y * step, source.width, source.height),
    );
    surface.render();
  };
  const onFrameKeyDown = (event: KeyboardEvent): void => {
    if (event.target !== frame) return;
    moveByKey(event);
  };
  const onHandleKeyDown = (event: KeyboardEvent): void => {
    const handle = (event.currentTarget as HTMLElement).dataset.excerptHandle as CropHandle;
    if (!CROP_HANDLES.includes(handle)) return;
    const direction = arrowDirection(event);
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const source = surface.sourceSize();
    if (source.width <= 0 || source.height <= 0) return;
    const step = keyboardStep(event, surface);
    surface.setCrop(
      resizeCropByStep(
        surface.crop(),
        handle,
        direction.x * step,
        direction.y * step,
        source.width,
        source.height,
        surface.aspect(),
        MIN_CROP_WIDTH,
      ),
    );
    surface.render();
  };

  frame.addEventListener("keydown", onFrameKeyDown);
  for (const handle of handles) handle.addEventListener("keydown", onHandleKeyDown);
  return () => {
    frame.removeEventListener("keydown", onFrameKeyDown);
    for (const handle of handles) handle.removeEventListener("keydown", onHandleKeyDown);
  };
}
