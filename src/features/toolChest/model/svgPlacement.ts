import type { ContentResource, MarkupItem, Point, ToolChestTool } from "../../../model/types";
import type { SvgArtwork } from "../../../model/svgArtwork";
import { clampImageToolOpacity, clampImageToolRotation, clampImageToolSize } from "./imageTool";
import { imagePlacementPoints } from "./imagePlacement";
import { rawSvgResourceDefaultSize } from "./rawSvgTool";
import { svgResourceDefaultSize } from "./svgTool";

/**
 * Phase 2C SVG tool placement planning (ADR 0020): armed defaults, temporary
 * session overrides, ghost metadata and the annotation image item placed on
 * the drawing. Pure values; nothing here writes to storage.
 */

export const SVG_ITEM_COLOR = "#7aa2f7";

export type SvgToolOverrideKey = "svgRotation" | "svgOpacity" | "svgSize";

export interface SvgToolSettings {
  rotation: number;
  opacity: number;
  widthPt: number;
  heightPt: number;
}

export interface SvgToolOverrides {
  rotation?: number;
  opacity?: number;
  widthPt?: number;
  heightPt?: number;
}

export interface ArmedSvgState {
  baseline: SvgToolSettings;
  overrides: SvgToolOverrides;
  /** Resolved resource snapshot for the ghost/placement; absent when missing. */
  resource?: ContentResource;
  /** Validated normalized artwork for the vector ghost. */
  artwork?: SvgArtwork;
}

export interface SvgToolTarget {
  tool: ToolChestTool;
  svg?: ArmedSvgState;
}

export function createArmedSvgState(
  tool: ToolChestTool,
  resource?: ContentResource,
): ArmedSvgState {
  const payload = tool.payload ?? {};
  const artwork = resource?.kind === "svg" ? resource.svg : undefined;
  const natural = artwork
    ? svgResourceDefaultSize(artwork)
    : resource?.kind === "rawSvg"
      ? rawSvgResourceDefaultSize(resource)
      : { widthPt: 72, heightPt: 72 };
  const baseline: SvgToolSettings = {
    rotation: clampImageToolRotation(payload.rotation),
    opacity: clampImageToolOpacity(payload.opacity),
    widthPt: clampImageToolSize(payload.widthPt, natural.widthPt),
    heightPt: clampImageToolSize(payload.heightPt, natural.heightPt),
  };
  return {
    baseline,
    overrides: {},
    ...(resource ? { resource } : {}),
    ...(artwork ? { artwork } : {}),
  };
}

function overriddenValue<T>(override: T | undefined, baseline: T): T {
  return override === undefined ? baseline : override;
}

export function effectiveSvgSettings(state: ArmedSvgState): SvgToolSettings {
  const base = state.baseline;
  const overrides = state.overrides;
  return {
    rotation: clampImageToolRotation(overriddenValue(overrides.rotation, base.rotation)),
    opacity: clampImageToolOpacity(overriddenValue(overrides.opacity, base.opacity)),
    widthPt: clampImageToolSize(overriddenValue(overrides.widthPt, base.widthPt), base.widthPt),
    heightPt: clampImageToolSize(overriddenValue(overrides.heightPt, base.heightPt), base.heightPt),
  };
}

function approxEqual(left: number, right: number): boolean {
  return Math.abs(left - right) < 1e-6;
}

export function svgOverrideKeys(target: SvgToolTarget | null): SvgToolOverrideKey[] {
  const state = target?.svg;
  if (!state) return [];
  const effective = effectiveSvgSettings(state);
  const base = state.baseline;
  const keys: SvgToolOverrideKey[] = [];
  if (!approxEqual(effective.rotation, base.rotation)) keys.push("svgRotation");
  if (!approxEqual(effective.opacity, base.opacity)) keys.push("svgOpacity");
  if (
    !approxEqual(effective.widthPt, base.widthPt) ||
    !approxEqual(effective.heightPt, base.heightPt)
  ) {
    keys.push("svgSize");
  }
  return keys;
}

export function clearSvgOverrides(target: SvgToolTarget | null): void {
  if (!target?.svg) return;
  target.svg.overrides = {};
}

function setNumberOverride(
  state: ArmedSvgState,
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

export function setSvgRotationOverride(state: ArmedSvgState, degrees: number): void {
  setNumberOverride(state, "rotation", degrees);
}

export function setSvgOpacityOverride(state: ArmedSvgState, opacity: number): void {
  setNumberOverride(state, "opacity", opacity);
}

/** Resizes proportionally to the tool baseline, keeping one aspect ratio. */
export function setSvgSizeOverride(
  state: ArmedSvgState,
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

export function svgPlacementPoints(
  anchor: Point,
  settings: Pick<SvgToolSettings, "widthPt" | "heightPt">,
): [Point, Point] {
  return imagePlacementPoints(anchor, settings);
}

export interface PlacedSvgOptions {
  assetId: string;
  anchor: Point;
  pageId: string;
  now: string;
  newId: string;
  settings: SvgToolSettings;
  label?: string;
}

/** Builds the ordinary annotation image item an SVG tool places. */
export function buildPlacedSvgItem(options: PlacedSvgOptions): MarkupItem {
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
    points: svgPlacementPoints(options.anchor, settings),
    color: SVG_ITEM_COLOR,
    strokeWidth: 1,
    opacity: settings.opacity,
    image: {
      assetId: options.assetId,
      mode: "annotation",
    },
    label: options.label?.slice(0, 200) || "SVG",
    visible: true,
    locked: false,
    createdAt: options.now,
    updatedAt: options.now,
  };
  if (settings.rotation !== 0) item.rotation = settings.rotation;
  return item;
}
