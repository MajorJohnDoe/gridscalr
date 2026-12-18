import {
  LineCapStyle,
  LineJoinStyle,
  PDFOperator,
  PDFOperatorNames,
  appendBezierCurve,
  appendQuadraticCurve,
  clip,
  clipEvenOdd,
  closePath,
  concatTransformationMatrix,
  endPath,
  fill,
  fillAndStroke,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setDashPattern,
  setFillingRgbColor,
  setGraphicsState,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  stroke,
  type PDFPage,
} from "pdf-lib";
import type { PageViewport } from "pdfjs-dist";
import { expandRect, midpoint } from "../../../model/geometry";
import { isSha256Hex } from "../../../model/assets";
import { imageOpacity } from "../../../model/images";
import { resolveItemColor } from "../../../model/layers";
import { buildSvgScene, rotationAroundMatrix, viewBoxToRectMatrix } from "../../../model/svgScene";
import { isFiniteMatrix, multiplyMatrix, type Matrix } from "../../../model/svgTransform";
import type { SvgArtwork, SvgPathCommand } from "../../../model/svgArtwork";
import type { MarkupItem, Project } from "../../../model/types";

/**
 * True-vector PDF adapter over the shared SVG scene (ADR 0020). Emits page
 * content operators (true vector clip `W`/`W* n`, matrix, colours, line style,
 * path, fill/stroke and an ExtGState alpha pair) and never embeds an image or rasterizes a supported
 * element. Missing or invalid artwork/hash draws nothing.
 */

function viewportMatrix(viewport: PageViewport): Matrix {
  const origin = viewport.convertToPdfPoint(0, 0);
  const unitX = viewport.convertToPdfPoint(1, 0);
  const unitY = viewport.convertToPdfPoint(0, 1);
  return [
    unitX[0] - origin[0],
    unitX[1] - origin[1],
    unitY[0] - origin[0],
    unitY[1] - origin[1],
    origin[0],
    origin[1],
  ];
}

function capStyle(cap: "butt" | "round" | "square"): LineCapStyle {
  if (cap === "round") return LineCapStyle.Round;
  if (cap === "square") return LineCapStyle.Projecting;
  return LineCapStyle.Butt;
}

function joinStyle(join: "miter" | "round" | "bevel"): LineJoinStyle {
  if (join === "round") return LineJoinStyle.Round;
  if (join === "bevel") return LineJoinStyle.Bevel;
  return LineJoinStyle.Miter;
}

function svgAssetArtwork(project: Project, item: MarkupItem): SvgArtwork | null {
  if (item.kind !== "image" || !item.image) return null;
  const asset = project.assets[item.image.assetId];
  if (!asset) return null;
  if (asset.mime !== "image/svg+xml") return null;
  if (asset.kind !== undefined && asset.kind !== "svg") return null;
  if (!isSha256Hex(asset.sha256)) return null;
  if (!asset.svg) return null;
  return asset.svg;
}

function appendPathOperators(operators: PDFOperator[], commands: readonly SvgPathCommand[]): void {
  for (const command of commands) {
    if (command.op === "M") {
      operators.push(moveTo(command.points[0].x, command.points[0].y));
    } else if (command.op === "L") {
      operators.push(lineTo(command.points[0].x, command.points[0].y));
    } else if (command.op === "Q") {
      operators.push(
        appendQuadraticCurve(
          command.points[0].x,
          command.points[0].y,
          command.points[1].x,
          command.points[1].y,
        ),
      );
    } else if (command.op === "C") {
      operators.push(
        appendBezierCurve(
          command.points[0].x,
          command.points[0].y,
          command.points[1].x,
          command.points[1].y,
          command.points[2].x,
          command.points[2].y,
        ),
      );
    } else {
      operators.push(closePath());
    }
  }
}

export function drawSvgImageItem(
  page: PDFPage,
  viewport: PageViewport,
  project: Project,
  item: MarkupItem,
  layerOpacity: number,
): void {
  if (item.kind !== "image" || item.points.length < 2) return;
  const artwork = svgAssetArtwork(project, item);
  if (!artwork) return;
  const first = item.points[0];
  const second = item.points[1];
  const rect = expandRect(first, second);
  const center = midpoint(first, second);
  const rectMatrix = viewBoxToRectMatrix(artwork.viewBox, rect);
  if (!isFiniteMatrix(rectMatrix)) return;
  const pageMatrix = multiplyMatrix(rotationAroundMatrix(center, item.rotation ?? 0), rectMatrix);
  if (!isFiniteMatrix(pageMatrix)) return;
  const pdfMatrix = multiplyMatrix(viewportMatrix(viewport), pageMatrix);
  if (!isFiniteMatrix(pdfMatrix)) return;
  const scene = buildSvgScene(artwork, {
    matrix: pdfMatrix,
    defaultColor: resolveItemColor(item),
    opacity: Math.max(0, Math.min(1, layerOpacity * imageOpacity(item))),
  });
  if (!scene || !scene.leaves.length) return;

  for (const leaf of scene.leaves) {
    if (!isFiniteMatrix(leaf.matrix)) continue;
    if (leaf.clips.some((clipPath) => !clipPath.commands.length)) continue;
    const operators: PDFOperator[] = [];
    operators.push(pushGraphicsState());
    for (const clipPath of leaf.clips) {
      appendPathOperators(operators, clipPath.commands);
      operators.push(clipPath.fillRule === "evenodd" ? clipEvenOdd() : clip());
      operators.push(endPath());
    }
    operators.push(concatTransformationMatrix(...leaf.matrix));
    const graphicsState = page.doc.context.obj({
      Type: "ExtGState",
      ca: leaf.fillAlpha,
      CA: leaf.strokeAlpha,
    });
    const stateKey = page.node.newExtGState("GS", graphicsState);
    operators.push(setGraphicsState(stateKey));
    if (leaf.fill) {
      operators.push(setFillingRgbColor(leaf.fill.r, leaf.fill.g, leaf.fill.b));
    }
    if (leaf.stroke) {
      operators.push(setStrokingRgbColor(leaf.stroke.r, leaf.stroke.g, leaf.stroke.b));
      operators.push(setLineWidth(leaf.strokeWidth));
      operators.push(setLineCap(capStyle(leaf.lineCap)));
      operators.push(setLineJoin(joinStyle(leaf.lineJoin)));
      operators.push(setDashPattern(leaf.dashArray, 0));
    }
    appendPathOperators(operators, leaf.commands);
    if (leaf.fill && leaf.stroke) {
      operators.push(
        leaf.fillRule === "evenodd"
          ? PDFOperator.of(PDFOperatorNames.FillEvenOddAndStroke)
          : fillAndStroke(),
      );
    } else if (leaf.fill) {
      operators.push(
        leaf.fillRule === "evenodd" ? PDFOperator.of(PDFOperatorNames.FillEvenOdd) : fill(),
      );
    } else if (leaf.stroke) {
      operators.push(stroke());
    }
    operators.push(popGraphicsState());
    page.pushOperators(...operators);
  }
}
