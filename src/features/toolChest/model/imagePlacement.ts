import type {
  ContentResource,
  ImageMode,
  MarkupItem,
  Point,
  ToolChestTool,
} from "../../../model/types";
import {
  clampImageToolOpacity,
  clampImageToolRotation,
  clampImageToolSize,
  imageResourceDefaultSize,
} from "./imageTool";

/**
 * Phase 2B image placement planning: arm-time defaults, temporary session
 * overrides, ghost geometry and the placed image item. Nothing here writes to
 * storage; the armed state and placed item are plain values.
 */

export type ImageToolOverrideKey = "imageRotation" | "imageOpacity" | "imageMode" | "imageSize";

export interface ImageToolSettings {
  rotation: number;
  opacity: number;
  imageMode: ImageMode;
  widthPt: number;
  heightPt: number;
}

export interface ImageToolOverrides {
  rotation?: number;
  opacity?: number;
  imageMode?: ImageMode;
  widthPt?: number;
  heightPt?: number;
}

export interface ArmedImageState {
  baseline: ImageToolSettings;
  overrides: ImageToolOverrides;
  /** Resolved resource snapshot for the ghost/preview; absent when missing. */
  resource?: ContentResource;
}

export interface ImageToolTarget {
  tool: ToolChestTool;
  image?: ArmedImageState;
}

export function createArmedImageState(
  tool: ToolChestTool,
  resource?: ContentResource,
): ArmedImageState {
  const payload = tool.payload ?? {};
  const natural = resource ? imageResourceDefaultSize(resource) : { widthPt: 72, heightPt: 72 };
  const baseline: ImageToolSettings = {
    rotation: clampImageToolRotation(payload.rotation),
    opacity: clampImageToolOpacity(payload.opacity),
    imageMode: payload.imageMode === "annotation" ? "annotation" : "background",
    widthPt: clampImageToolSize(payload.widthPt, natural.widthPt),
    heightPt: clampImageToolSize(payload.heightPt, natural.heightPt),
  };
  return {
    baseline,
    overrides: {},
    ...(resource ? { resource } : {}),
  };
}

function overriddenValue<T>(override: T | undefined, baseline: T): T {
  return override === undefined ? baseline : override;
}

export function effectiveImageSettings(state: ArmedImageState): ImageToolSettings {
  const base = state.baseline;
  const overrides = state.overrides;
  return {
    rotation: clampImageToolRotation(overriddenValue(overrides.rotation, base.rotation)),
    opacity: clampImageToolOpacity(overriddenValue(overrides.opacity, base.opacity)),
    imageMode:
      overriddenValue(overrides.imageMode, base.imageMode) === "annotation"
        ? "annotation"
        : "background",
    widthPt: clampImageToolSize(overriddenValue(overrides.widthPt, base.widthPt), base.widthPt),
    heightPt: clampImageToolSize(overriddenValue(overrides.heightPt, base.heightPt), base.heightPt),
  };
}

function approxEqual(left: number, right: number): boolean {
  return Math.abs(left - right) < 1e-6;
}

export function imageOverrideKeys(target: ImageToolTarget | null): ImageToolOverrideKey[] {
  const state = target?.image;
  if (!state) return [];
  const effective = effectiveImageSettings(state);
  const base = state.baseline;
  const keys: ImageToolOverrideKey[] = [];
  if (!approxEqual(effective.rotation, base.rotation)) keys.push("imageRotation");
  if (!approxEqual(effective.opacity, base.opacity)) keys.push("imageOpacity");
  if (effective.imageMode !== base.imageMode) keys.push("imageMode");
  if (
    !approxEqual(effective.widthPt, base.widthPt) ||
    !approxEqual(effective.heightPt, base.heightPt)
  ) {
    keys.push("imageSize");
  }
  return keys;
}

export function clearImageOverrides(target: ImageToolTarget | null): void {
  if (!target?.image) return;
  target.image.overrides = {};
}

function setNumberOverride(
  state: ArmedImageState,
  key: "rotation" | "opacity" | "widthPt" | "heightPt",
  value: number,
): void {
  const baseline = state.baseline[key];
  const clamp =
    key === "rotation"
      ? clampImageToolRotation
      : key === "opacity"
        ? clampImageToolOpacity
        : (entry: number) => clampImageToolSize(entry, baseline);
  const next = clamp(value);
  if (approxEqual(next, baseline)) delete state.overrides[key];
  else state.overrides[key] = next;
}

export function setImageRotationOverride(state: ArmedImageState, degrees: number): void {
  setNumberOverride(state, "rotation", degrees);
}

export function setImageOpacityOverride(state: ArmedImageState, opacity: number): void {
  setNumberOverride(state, "opacity", opacity);
}

export function setImageModeOverride(state: ArmedImageState, mode: ImageMode): void {
  if (mode === state.baseline.imageMode) delete state.overrides.imageMode;
  else state.overrides.imageMode = mode === "annotation" ? "annotation" : "background";
}

/** Resizes proportionally to the tool baseline, keeping one image aspect ratio. */
export function setImageSizeOverride(
  state: ArmedImageState,
  dimension: "width" | "height",
  value: number,
): void {
  const base = state.baseline;
  const ratio = base.widthPt > 0 ? base.heightPt / base.widthPt : 1;
  const nextWidth = dimension === "width" ? value : ratio > 0 ? value / ratio : value;
  const nextHeight = dimension === "width" ? nextWidth * ratio : value;
  setNumberOverride(state, "widthPt", nextWidth);
  setNumberOverride(state, "heightPt", nextHeight);
}

export function imagePlacementPoints(
  anchor: Point,
  settings: Pick<ImageToolSettings, "widthPt" | "heightPt">,
): [Point, Point] {
  const width = clampImageToolSize(settings.widthPt, 72);
  const height = clampImageToolSize(settings.heightPt, 72);
  return [
    { x: anchor.x - width / 2, y: anchor.y - height / 2 },
    { x: anchor.x + width / 2, y: anchor.y + height / 2 },
  ];
}

export interface PlacedImageOptions {
  assetId: string;
  anchor: Point;
  pageId: string;
  now: string;
  newId: string;
  settings: ImageToolSettings;
  label?: string;
}

/** Builds the ordinary embedded image item a copy-mode image tool places. */
export function buildPlacedImageItem(options: PlacedImageOptions): MarkupItem {
  const settings = {
    ...options.settings,
    rotation: clampImageToolRotation(options.settings.rotation),
    opacity: clampImageToolOpacity(options.settings.opacity),
    widthPt: clampImageToolSize(options.settings.widthPt, 72),
    heightPt: clampImageToolSize(options.settings.heightPt, 72),
  };
  const item: MarkupItem = {
    id: options.newId,
    pageId: options.pageId,
    kind: "image",
    points: imagePlacementPoints(options.anchor, settings),
    color: "#7aa2f7",
    strokeWidth: 1,
    opacity: settings.opacity,
    image: {
      assetId: options.assetId,
      mode: settings.imageMode === "annotation" ? "annotation" : "background",
    },
    label: options.label?.slice(0, 200) || "Image",
    visible: true,
    locked: false,
    createdAt: options.now,
    updatedAt: options.now,
  };
  if (settings.rotation !== 0) item.rotation = settings.rotation;
  return item;
}
