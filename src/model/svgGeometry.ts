import { type SvgPathCommand, type SvgPrimitive } from "./svgArtwork";

/**
 * Converts supported normalized SVG primitives into local path commands
 * shared by the canvas, PDF and thumbnail renderers (ADR 0020). Circles,
 * ellipses and rounded rectangle corners use four cubic Béziers per curve.
 */

const KAPPA = 0.5522847498;

function ellipseCommands(cx: number, cy: number, rx: number, ry: number): SvgPathCommand[] {
  if (rx <= 0 || ry <= 0) return [];
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  return [
    { op: "M", points: [{ x: cx + rx, y: cy }] },
    {
      op: "C",
      points: [
        { x: cx + rx, y: cy + ky },
        { x: cx + kx, y: cy + ry },
        { x: cx, y: cy + ry },
      ],
    },
    {
      op: "C",
      points: [
        { x: cx - kx, y: cy + ry },
        { x: cx - rx, y: cy + ky },
        { x: cx - rx, y: cy },
      ],
    },
    {
      op: "C",
      points: [
        { x: cx - rx, y: cy - ky },
        { x: cx - kx, y: cy - ry },
        { x: cx, y: cy - ry },
      ],
    },
    {
      op: "C",
      points: [
        { x: cx + kx, y: cy - ry },
        { x: cx + rx, y: cy - ky },
        { x: cx + rx, y: cy },
      ],
    },
    { op: "Z", points: [] },
  ];
}

/** Converts a supported primitive's geometry into local path commands. */
export function primitiveToPath(primitive: SvgPrimitive): SvgPathCommand[] {
  switch (primitive.type) {
    case "group":
      return [];
    case "path":
      return structuredClone(primitive.commands);
    case "rect": {
      const { x, y, width, height } = primitive;
      if (width <= 0 || height <= 0) return [];
      const rxRaw = primitive.rx ?? primitive.ry ?? 0;
      const ryRaw = primitive.ry ?? primitive.rx ?? 0;
      const rx = Math.max(0, Math.min(rxRaw, width / 2));
      const ry = Math.max(0, Math.min(ryRaw, height / 2));
      if (rx <= 0 || ry <= 0) {
        return [
          { op: "M", points: [{ x, y }] },
          { op: "L", points: [{ x: x + width, y }] },
          { op: "L", points: [{ x: x + width, y: y + height }] },
          { op: "L", points: [{ x, y: y + height }] },
          { op: "Z", points: [] },
        ];
      }
      const kx = rx * KAPPA;
      const ky = ry * KAPPA;
      const right = x + width;
      const bottom = y + height;
      return [
        { op: "M", points: [{ x: x + rx, y }] },
        { op: "L", points: [{ x: right - rx, y }] },
        {
          op: "C",
          points: [
            { x: right - rx + kx, y },
            { x: right, y: y + ry - ky },
            { x: right, y: y + ry },
          ],
        },
        { op: "L", points: [{ x: right, y: bottom - ry }] },
        {
          op: "C",
          points: [
            { x: right, y: bottom - ry + ky },
            { x: right - rx + kx, y: bottom },
            { x: right - rx, y: bottom },
          ],
        },
        { op: "L", points: [{ x: x + rx, y: bottom }] },
        {
          op: "C",
          points: [
            { x: x + rx - kx, y: bottom },
            { x, y: bottom - ry + ky },
            { x, y: bottom - ry },
          ],
        },
        { op: "L", points: [{ x, y: y + ry }] },
        {
          op: "C",
          points: [
            { x, y: y + ry - ky },
            { x: x + rx - kx, y },
            { x: x + rx, y },
          ],
        },
        { op: "Z", points: [] },
      ];
    }
    case "circle":
      return ellipseCommands(primitive.cx, primitive.cy, primitive.r, primitive.r);
    case "ellipse":
      return ellipseCommands(primitive.cx, primitive.cy, primitive.rx, primitive.ry);
    case "line":
      return [
        { op: "M", points: [{ x: primitive.x1, y: primitive.y1 }] },
        { op: "L", points: [{ x: primitive.x2, y: primitive.y2 }] },
      ];
    case "polyline":
    case "polygon": {
      if (!primitive.points.length) return [];
      const commands: SvgPathCommand[] = [{ op: "M", points: [{ ...primitive.points[0] }] }];
      for (const entry of primitive.points.slice(1)) {
        commands.push({ op: "L", points: [{ ...entry }] });
      }
      if (primitive.type === "polygon") commands.push({ op: "Z", points: [] });
      return commands;
    }
  }
}
