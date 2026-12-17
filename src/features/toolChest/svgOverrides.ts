import { store } from "../../state/store";
import {
  effectiveSvgSettings,
  setSvgOpacityOverride,
  setSvgRotationOverride,
  setSvgSizeOverride,
  type SvgToolSettings,
} from "./model/svgPlacement";
import { state } from "./state";

/**
 * Session-only SVG tool overrides (rotation, opacity and size in pt). Changes
 * update the armed state only, emit a tool refresh and are cleared on
 * placement, reset or disarm; the stored tool is never written.
 */

function armedSvg() {
  const armed = state.armed;
  return armed?.tool.type === "svg" && armed.svg ? armed.svg : null;
}

export function armedSvgSettings(): SvgToolSettings | null {
  const svg = armedSvg();
  return svg ? effectiveSvgSettings(svg) : null;
}

function notify(): void {
  store.emit("tool");
}

export function setArmedSvgRotation(degrees: number): void {
  const svg = armedSvg();
  if (!svg) return;
  setSvgRotationOverride(svg, degrees);
  notify();
}

export function setArmedSvgOpacity(opacity: number): void {
  const svg = armedSvg();
  if (!svg) return;
  setSvgOpacityOverride(svg, opacity);
  notify();
}

export function setArmedSvgSize(dimension: "width" | "height", value: number): void {
  const svg = armedSvg();
  if (!svg) return;
  setSvgSizeOverride(svg, dimension, value);
  notify();
}
