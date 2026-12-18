import type { SvgPathCommand } from "../../model/svgArtwork";
import type { SvgScene } from "../../model/svgScene";
import { isFiniteMatrix } from "../../model/svgTransform";

/**
 * Canvas/PNG adapter over the shared SVG vector scene (ADR 0020). The item or
 * draft rotation/opacity is applied by the caller; this draws the ordered
 * leaves with their local matrices, fills then strokes, dash and fill rule so
 * the result matches the PDF vector adapter. Schema 32 clips are applied in
 * destination space with a balanced save/restore around each leaf.
 */

function cssColor(color: { r: number; g: number; b: number }): string {
  return `rgb(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(color.b * 255)})`;
}

function applyCommands(ctx: CanvasRenderingContext2D, commands: readonly SvgPathCommand[]): void {
  ctx.beginPath();
  for (const command of commands) {
    if (command.op === "M") {
      ctx.moveTo(command.points[0].x, command.points[0].y);
    } else if (command.op === "L") {
      ctx.lineTo(command.points[0].x, command.points[0].y);
    } else if (command.op === "Q") {
      ctx.quadraticCurveTo(
        command.points[0].x,
        command.points[0].y,
        command.points[1].x,
        command.points[1].y,
      );
    } else if (command.op === "C") {
      ctx.bezierCurveTo(
        command.points[0].x,
        command.points[0].y,
        command.points[1].x,
        command.points[1].y,
        command.points[2].x,
        command.points[2].y,
      );
    } else {
      ctx.closePath();
    }
  }
}

export function drawSvgScene(ctx: CanvasRenderingContext2D, scene: SvgScene | null): void {
  if (!scene) return;
  const baseAlpha = ctx.globalAlpha;
  for (const leaf of scene.leaves) {
    if (!isFiniteMatrix(leaf.matrix)) continue;
    if (leaf.clips.some((clip) => !clip.commands.length)) continue;
    ctx.save();
    for (const clip of leaf.clips) {
      applyCommands(ctx, clip.commands);
      ctx.clip(clip.fillRule === "evenodd" ? "evenodd" : "nonzero");
    }
    ctx.transform(...leaf.matrix);
    applyCommands(ctx, leaf.commands);
    if (leaf.fill) {
      ctx.globalAlpha = baseAlpha * leaf.fillAlpha;
      ctx.fillStyle = cssColor(leaf.fill);
      ctx.fill(leaf.fillRule === "evenodd" ? "evenodd" : "nonzero");
    }
    if (leaf.stroke && leaf.strokeWidth > 0) {
      ctx.globalAlpha = baseAlpha * leaf.strokeAlpha;
      ctx.strokeStyle = cssColor(leaf.stroke);
      ctx.lineWidth = leaf.strokeWidth;
      ctx.lineCap = leaf.lineCap === "square" ? "square" : leaf.lineCap;
      ctx.lineJoin = leaf.lineJoin;
      ctx.setLineDash(leaf.dashArray);
      ctx.stroke();
    }
    ctx.restore();
  }
}
