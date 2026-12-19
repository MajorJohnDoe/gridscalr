import { isSha256Hex } from "../../model/assets";
import { expandRect } from "../../model/geometry";
import { imageAssetForItem, imageOpacity } from "../../model/images";
import { buildSvgScene, viewBoxToRectMatrix } from "../../model/svgScene";
import type { MarkupItem } from "../../model/types";
import { drawRawSvgItem } from "./rawSvg";
import { drawSvgScene } from "./svgArtwork";
import type { ItemRenderState } from "./context";

export function drawImageItem(
  ctx: CanvasRenderingContext2D,
  item: MarkupItem,
  state: ItemRenderState,
): void {
  if (item.kind !== "image") return;
  const { context, points } = state;
  if (points.length < 2) return;
  const project = context.project;
  const asset = project ? imageAssetForItem(project, item) : undefined;
  if (asset && asset.kind === "rawSvg") {
    drawRawSvgItem(ctx, item, state, asset);
    return;
  }
  if (
    asset &&
    asset.mime === "image/svg+xml" &&
    (asset.kind === undefined || asset.kind === "svg") &&
    isSha256Hex(asset.sha256) &&
    asset.svg
  ) {
    const rect = expandRect(points[0], points[1]);
    const scene = buildSvgScene(asset.svg, {
      matrix: viewBoxToRectMatrix(asset.svg.viewBox, rect),
      defaultColor: state.color,
      opacity: imageOpacity(item),
    });
    ctx.save();
    drawSvgScene(ctx, scene);
    ctx.restore();
    return;
  }
  const prefix =
    asset?.mime === "image/png"
      ? "data:image/png;base64,"
      : asset?.mime === "image/jpeg"
        ? "data:image/jpeg;base64,"
        : null;
  if (
    !asset ||
    !prefix ||
    asset.kind === "svg" ||
    asset.kind === "rawSvg" ||
    typeof asset.data !== "string" ||
    !asset.data.startsWith(prefix) ||
    asset.data.length <= prefix.length
  ) {
    return;
  }
  const image = context.imageElement(asset);
  if (!image) return;
  const rect = expandRect(points[0], points[1]);
  ctx.save();
  ctx.globalAlpha *= imageOpacity(item);
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
  ctx.restore();
}
