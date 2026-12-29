import {
  CROP_HANDLES,
  MIN_CROP_WIDTH,
  moveCrop,
  resizeCropToPointer,
  type CropHandle,
  type CropRect,
} from "../model/crop";
import {
  panView,
  pinchView,
  stageToSource,
  zoomViewAt,
  type ExcerptView,
  type ViewPoint,
} from "../model/view";
import { bindCropKeyboard } from "./cropKeyboard";

export interface CropSurface {
  stage(): HTMLElement | null;
  frame(): HTMLElement | null;
  sourceSize(): { width: number; height: number };
  stageSize(): { width: number; height: number };
  view(): ExcerptView;
  crop(): CropRect;
  aspect(): number;
  setView(view: ExcerptView): void;
  setCrop(crop: CropRect): void;
  render(): void;
}

type Gesture =
  | {
      kind: "move";
      pointerId: number;
      startSource: ViewPoint;
      startCrop: CropRect;
    }
  | {
      kind: "resize";
      pointerId: number;
      handle: CropHandle;
      startCrop: CropRect;
    }
  | { kind: "pan"; pointerId: number; last: ViewPoint }
  | {
      kind: "pinch";
      startDistance: number;
      startView: ExcerptView;
      startSource: ViewPoint;
    };

export interface CropInteraction {
  dispose(): void;
  setSpaceDown(down: boolean): void;
}

/**
 * Pointer, touch, wheel and keyboard gestures for the crop view. All geometry
 * math lives in the pure crop/view model; this only binds DOM events.
 */
export function bindCropInteraction(surface: CropSurface): CropInteraction {
  const stage = surface.stage();
  const frame = surface.frame();
  if (!stage || !frame) {
    return { dispose: () => undefined, setSpaceDown: () => undefined };
  }
  const pointers = new Map<number, ViewPoint>();
  let gesture: Gesture | null = null;
  let spaceDown = false;

  const stagePoint = (event: PointerEvent | WheelEvent): ViewPoint => {
    const rect = stage.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const sourceSize = () => surface.sourceSize();
  const stageSize = () => surface.stageSize();
  const toSource = (point: ViewPoint) => {
    const source = sourceSize();
    const stageBox = stageSize();
    return stageToSource(
      point,
      source.width,
      source.height,
      stageBox.width,
      stageBox.height,
      surface.view(),
    );
  };
  const capture = (pointerId: number) => {
    try {
      stage.setPointerCapture?.(pointerId);
    } catch {
      // Synthetic or already released pointers cannot be captured.
    }
  };
  const release = (pointerId: number) => {
    try {
      stage.releasePointerCapture?.(pointerId);
    } catch {
      // Ignore pointers that were never captured.
    }
  };

  const startPinch = (): void => {
    const [first, second] = [...pointers.values()];
    if (!first || !second) return;
    const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    const distance = Math.hypot(second.x - first.x, second.y - first.y);
    gesture = {
      kind: "pinch",
      startDistance: Math.max(distance, 1),
      startView: surface.view(),
      startSource: toSource(midpoint),
    };
    stage.classList.add("is-panning");
  };

  const onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === "mouse" && event.button === 2) return;
    const point = stagePoint(event);
    pointers.set(event.pointerId, point);
    capture(event.pointerId);
    if (pointers.size >= 2) {
      startPinch();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const target = event.target as Element | null;
    const surfaceSize = sourceSize();
    if (surfaceSize.width <= 0 || surfaceSize.height <= 0) return;
    const handleEl = target?.closest<HTMLElement>("[data-excerpt-handle]");
    const frameEl = target?.closest<HTMLElement>(".excerpt-frame");
    if (spaceDown || event.button === 1) {
      gesture = { kind: "pan", pointerId: event.pointerId, last: point };
      stage.classList.add("is-panning");
      event.preventDefault();
      return;
    }
    if (handleEl && frame.contains(handleEl)) {
      const handle = handleEl.dataset.excerptHandle as CropHandle;
      if (!CROP_HANDLES.includes(handle)) return;
      handleEl.focus({ preventScroll: true });
      gesture = {
        kind: "resize",
        pointerId: event.pointerId,
        handle,
        startCrop: surface.crop(),
      };
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (frameEl && frame.contains(frameEl)) {
      frame.focus({ preventScroll: true });
      gesture = {
        kind: "move",
        pointerId: event.pointerId,
        startSource: toSource(point),
        startCrop: surface.crop(),
      };
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    gesture = { kind: "pan", pointerId: event.pointerId, last: point };
    stage.classList.add("is-panning");
    event.preventDefault();
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!pointers.has(event.pointerId)) return;
    const point = stagePoint(event);
    pointers.set(event.pointerId, point);
    if (!gesture) return;
    const source = sourceSize();
    if (gesture.kind === "pinch") {
      const [first, second] = [...pointers.values()];
      if (!first || !second) {
        gesture = null;
        return;
      }
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      const distance = Math.hypot(second.x - first.x, second.y - first.y);
      const stageBox = stageSize();
      surface.setView(
        pinchView(
          gesture.startView,
          gesture.startSource,
          midpoint,
          distance / gesture.startDistance,
          source.width,
          source.height,
          stageBox.width,
          stageBox.height,
        ),
      );
      surface.render();
      event.preventDefault();
      return;
    }
    if ("pointerId" in gesture && gesture.pointerId !== event.pointerId) return;
    if (gesture.kind === "pan") {
      const dx = point.x - gesture.last.x;
      const dy = point.y - gesture.last.y;
      gesture.last = point;
      surface.setView(panView(surface.view(), dx, dy));
      surface.render();
      event.preventDefault();
      return;
    }
    if (gesture.kind === "move") {
      const current = toSource(point);
      const dx = current.x - gesture.startSource.x;
      const dy = current.y - gesture.startSource.y;
      surface.setCrop(moveCrop(gesture.startCrop, dx, dy, source.width, source.height));
      surface.render();
      event.preventDefault();
      return;
    }
    const current = toSource(point);
    surface.setCrop(
      resizeCropToPointer(
        gesture.startCrop,
        gesture.handle,
        current.x,
        current.y,
        source.width,
        source.height,
        surface.aspect(),
        MIN_CROP_WIDTH,
      ),
    );
    surface.render();
    event.preventDefault();
  };

  const endPointer = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    release(event.pointerId);
    if (gesture?.kind === "pinch") {
      gesture = null;
      stage.classList.remove("is-panning");
      return;
    }
    if (gesture && "pointerId" in gesture && gesture.pointerId === event.pointerId) {
      gesture = null;
      stage.classList.remove("is-panning");
    }
  };

  const onWheel = (event: WheelEvent): void => {
    const source = sourceSize();
    if (source.width <= 0 || source.height <= 0) return;
    event.preventDefault();
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    const factor = Math.exp(-delta * 0.0015);
    const stageBox = stageSize();
    surface.setView(
      zoomViewAt(
        surface.view(),
        source.width,
        source.height,
        stageBox.width,
        stageBox.height,
        stagePoint(event),
        factor,
      ),
    );
    surface.render();
  };

  stage.addEventListener("pointerdown", onPointerDown);
  stage.addEventListener("pointermove", onPointerMove);
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);
  stage.addEventListener("wheel", onWheel, { passive: false });
  const unbindKeyboard = bindCropKeyboard(surface, frame);

  return {
    setSpaceDown: (down: boolean) => {
      spaceDown = down;
      stage.classList.toggle("is-space", down);
    },
    dispose: () => {
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerup", endPointer);
      stage.removeEventListener("pointercancel", endPointer);
      stage.removeEventListener("wheel", onWheel);
      unbindKeyboard();
      pointers.clear();
      gesture = null;
    },
  };
}
