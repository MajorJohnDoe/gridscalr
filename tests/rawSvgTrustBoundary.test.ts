import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");

/**
 * ADR 0021 trust boundary: raw SVG source bytes may live in the opaque base64
 * channel for storage and native Rust inspection/render, but JS code never
 * parses, serializes or inserts that markup through browser SVG/DOM sinks.
 */
const RAW_SVG_SURFACE = [
  "src/features/rawSvgRaster/index.ts",
  "src/features/rawSvgRaster/model.ts",
  "src/features/rawSvgRaster/png.ts",
  "src/features/rawSvgRaster/cache.ts",
  "src/features/rawSvgRaster/types.ts",
  "src/features/rawSvgRaster/ipc.ts",
  "src/features/rawSvgRaster/jobExecution.ts",
  "src/features/rawSvgRaster/scheduler.ts",
  "src/features/rawSvgRaster/controller.ts",
  "src/features/rawSvgRaster/pendingSharp.ts",
  "src/features/rawSvgRaster/items.ts",
  "src/features/rawSvgRaster/prepare.ts",
  "src/features/rawSvgRaster/messages.ts",
  "src/features/rawSvgRaster/notices.ts",
  "src/canvas/items/rawSvg.ts",
  "src/features/toolChest/model/rawSvgTool.ts",
  "src/features/toolChest/io/rawSvgToolIntake.ts",
  "src/features/toolChest/io/rawSvgThumbnails.ts",
  "src/features/toolChest/rawSvgTools.ts",
  "src/features/toolChest/rawSvgResources.ts",
  "src/features/toolChest/placingRawSvg.ts",
  "src/features/toolChest/io/resourceHash.ts",
  "src/features/toolChest/ui/rawSvgFallbackDialog.ts",
  "src/features/toolChest/ui/rawSvgPreview.ts",
  "src/features/toolChest/ui/tiles.ts",
  "src/features/toolChest/ui/svgToolDialog.ts",
  "src/features/toolChest/svgRejection.ts",
  "src/pdf/export/items/rawSvg.ts",
  "src/pdf/export/images.ts",
];

const FORBIDDEN_SINKS = [
  /\bDOMParser\b/,
  /\bnew\s+Image\s*\(/,
  /\bURL\.createObjectURL\b/,
  /\bURL\.revokeObjectURL\b/,
  /\bXMLSerializer\b/,
  /\binsertAdjacentHTML\b/,
  /\bouterHTML\b/,
  /createElement\s*\(\s*["'](?:object|iframe)["']/,
  /["'`]<\s*(?:object|iframe)\b/i,
  /\beval\s*\(/,
  /\bnew\s+Function\s*\(/,
];

describe("raw SVG browser trust boundary", () => {
  it("keeps raw SVG modules free of browser parser, image and markup sinks", () => {
    for (const file of RAW_SVG_SURFACE) {
      const source = readFileSync(resolve(root, file), "utf8");
      for (const pattern of FORBIDDEN_SINKS) {
        expect(pattern.test(source), `${file} matches forbidden sink ${pattern}`).toBe(false);
      }
      for (const match of source.matchAll(/\.innerHTML\s*=\s*([^\n;]+)/g)) {
        expect(
          match[1].trim().startsWith("icon("),
          `${file} assigns innerHTML outside icon()`,
        ).toBe(true);
      }
    }
  });
});
