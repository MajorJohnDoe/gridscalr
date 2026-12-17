import type { ImageMode } from "../../model/types";
import { store } from "../../state/store";
import {
  effectiveImageSettings,
  setImageModeOverride,
  setImageOpacityOverride,
  setImageRotationOverride,
  setImageSizeOverride,
  type ImageToolSettings,
} from "./model/imagePlacement";
import { state } from "./state";

/**
 * Session-only image tool overrides (rotation, opacity, draw mode and size in
 * pt). Changes update the armed state only, emit a UI refresh and are cleared
 * on placement, reset or disarm; the stored tool is never written.
 */

function armedImage() {
  const armed = state.armed;
  return armed?.tool.type === "image" && armed.image ? armed.image : null;
}

export function armedImageSettings(): ImageToolSettings | null {
  const image = armedImage();
  return image ? effectiveImageSettings(image) : null;
}

function notify(): void {
  store.emit("tool");
}

export function setArmedImageRotation(degrees: number): void {
  const image = armedImage();
  if (!image) return;
  setImageRotationOverride(image, degrees);
  notify();
}

export function setArmedImageOpacity(opacity: number): void {
  const image = armedImage();
  if (!image) return;
  setImageOpacityOverride(image, opacity);
  notify();
}

export function setArmedImageMode(mode: ImageMode): void {
  const image = armedImage();
  if (!image) return;
  setImageModeOverride(image, mode);
  notify();
}

export function setArmedImageSize(dimension: "width" | "height", value: number): void {
  const image = armedImage();
  if (!image) return;
  setImageSizeOverride(image, dimension, value);
  notify();
}
