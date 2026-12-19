import { rawSvgAssetSource } from "../../features/rawSvgRaster";
import { expandRect } from "../../model/geometry";
import { imageOpacity } from "../../model/images";
import type { ImageAsset, MarkupItem } from "../../model/types";
import type { ItemRenderState } from "./context";

/**
 * Canvas/PNG adapter for schema 33 raw SVG items (ADR 0021). Draws only the
 * native-rendered bitmap returned by the shared raster controller, scaled into
 * the placed rectangle, or a neutral dashed outline. Raw source bytes never
 * reach an Image, DOM or SVG API.
 */
export function drawRawSvgItem(
  ctx: CanvasRenderingContext2D,
  item: MarkupItem,
  state: ItemRenderState,
  asset: ImageAsset,
): void {
  if (item.kind !== "image" || state.points.length < 2 || item.points.length < 2) return;
  const screenRect = expandRect(state.points[0], state.points[1]);
  const pageRect = expandRect(item.points[0], item.points[1]);
  const source = rawSvgAssetSource(asset);
  const raster =
    source && state.context.rawSvgRaster
      ? state.context.rawSvgRaster({
          sha256: source.sha256,
          data: source.data,
          width: source.width,
          height: source.height,
          widthPt: pageRect.width,
          heightPt: pageRect.height,
          color: state.color,
          placementKey: item.id,
        })
      : null;
  if (!raster) {
    drawRawSvgPlaceholder(ctx, state, screenRect, imageOpacity(item));
    return;
  }
  ctx.save();
  ctx.globalAlpha *= imageOpacity(item);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(raster, screenRect.x, screenRect.y, screenRect.width, screenRect.height);
  ctx.restore();
}

export function drawRawSvgPlaceholder(
  ctx: CanvasRenderingContext2D,
  state: ItemRenderState,
  rect: { x: number; y: number; width: number; height: number },
  opacity = 1,
): void {
  ctx.save();
  ctx.globalAlpha *= Math.max(0, Math.min(1, opacity)) * 0.55;
  ctx.strokeStyle = state.color;
  ctx.lineWidth = Math.max(1, state.lineWidth);
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
  ctx.restore();
}
