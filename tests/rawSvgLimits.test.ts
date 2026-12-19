import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  RAW_SVG_DATA_URL_PREFIX,
  RAW_SVG_DEFAULT_COLOR_PATTERN,
  RAW_SVG_MAX_BYTES,
  RAW_SVG_MAX_CONVOLVE_ORDER,
  RAW_SVG_MAX_DEPTH,
  RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS,
  RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE,
  RAW_SVG_MAX_FILTER_LAYER_FACTOR,
  RAW_SVG_MAX_FILTER_PRIMITIVES,
  RAW_SVG_MAX_FILTER_WORK_UNITS,
  RAW_SVG_MAX_HREF_CHAIN_DEPTH,
  RAW_SVG_MAX_HREF_TRAVERSALS,
  RAW_SVG_MAX_IMAGE_NODES,
  RAW_SVG_MAX_INTRINSIC_SIDE,
  RAW_SVG_MAX_ISOLATED_LAYER_FACTOR,
  RAW_SVG_MAX_ISOLATION_DEPTH,
  RAW_SVG_MAX_PIXELS,
  RAW_SVG_MAX_PNG_BYTES,
  RAW_SVG_MAX_RESOLVED_NODES,
  RAW_SVG_MAX_REWRITTEN_BYTES,
  RAW_SVG_MAX_SIDE,
  RAW_SVG_MAX_XML_NODES,
  RAW_SVG_DATA_URL_MAX_CHARS,
  RAW_SVG_RENDERER_VERSION,
} from "../src/model/rawSvg";

const root = resolve(__dirname, "..");
const rust = (file: string) => readFileSync(resolve(root, "src-tauri", "src", file), "utf8");

function rustNumber(file: string, name: string): number {
  const match = new RegExp(`const ${name}: [A-Za-z0-9_]+ = ([0-9_]+);`).exec(rust(file));
  expect(match, `${file}::${name}`).not.toBeNull();
  return Number((match?.[1] ?? "0").replaceAll("_", ""));
}

function rustString(file: string, name: string): string {
  const match = new RegExp(`const ${name}: &str = "([^"]*)";`).exec(rust(file));
  expect(match, `${file}::${name}`).not.toBeNull();
  return match?.[1] ?? "";
}

describe("raw SVG renderer limits", () => {
  it("pins the TypeScript limits to the Rust guard, resolved limits and renderer", () => {
    expect(RAW_SVG_MAX_BYTES).toBe(rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_BYTES"));
    expect(RAW_SVG_DATA_URL_PREFIX).toBe(rustString("svg_raw_guard.rs", "RAW_SVG_DATA_URL_PREFIX"));
    expect(RAW_SVG_DATA_URL_MAX_CHARS).toBe(
      rustNumber("svg_raw_guard.rs", "RAW_SVG_DATA_URL_MAX_CHARS"),
    );
    expect(RAW_SVG_MAX_REWRITTEN_BYTES).toBe(
      rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_REWRITTEN_BYTES"),
    );
    expect(RAW_SVG_MAX_XML_NODES).toBe(rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_XML_NODES"));
    expect(RAW_SVG_MAX_DEPTH).toBe(rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_DEPTH"));
    expect(RAW_SVG_MAX_FILTER_PRIMITIVES).toBe(
      rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_FILTER_PRIMITIVES"),
    );
    expect(RAW_SVG_MAX_CONVOLVE_ORDER).toBe(
      rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_CONVOLVE_ORDER"),
    );
    expect(RAW_SVG_MAX_IMAGE_NODES).toBe(rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_IMAGE_NODES"));
    expect(RAW_SVG_MAX_HREF_CHAIN_DEPTH).toBe(
      rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_HREF_CHAIN_DEPTH"),
    );
    expect(RAW_SVG_MAX_HREF_TRAVERSALS).toBe(
      rustNumber("svg_raw_guard.rs", "RAW_SVG_MAX_HREF_TRAVERSALS"),
    );
    expect(RAW_SVG_MAX_RESOLVED_NODES).toBe(
      rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_RESOLVED_NODES"),
    );
    expect(RAW_SVG_MAX_FILTER_WORK_UNITS).toBe(
      rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_FILTER_WORK_UNITS"),
    );
    expect(RAW_SVG_MAX_FILTER_LAYER_FACTOR).toBe(
      rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_FILTER_LAYER_FACTOR"),
    );
    expect(RAW_SVG_MAX_ISOLATION_DEPTH).toBe(
      rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_ISOLATION_DEPTH"),
    );
    expect(RAW_SVG_MAX_ISOLATED_LAYER_FACTOR).toBe(
      rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_ISOLATED_LAYER_FACTOR"),
    );
    expect(RAW_SVG_MAX_INTRINSIC_SIDE).toBe(
      rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_INTRINSIC_SIDE"),
    );
    expect(RAW_SVG_MAX_SIDE).toBe(rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_SIDE"));
    expect(RAW_SVG_MAX_PIXELS).toBe(rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_PIXELS"));
    expect(RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE).toBe(
      rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_EMBEDDED_IMAGE_SIDE"),
    );
    expect(RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS).toBe(
      rustNumber("svg_raw_limits.rs", "RAW_SVG_MAX_EMBEDDED_IMAGE_PIXELS"),
    );
    expect(RAW_SVG_MAX_PNG_BYTES).toBe(rustNumber("svg_raster.rs", "RAW_SVG_MAX_PNG_BYTES"));
    expect(RAW_SVG_RENDERER_VERSION).toBe(rustString("svg_raster.rs", "RAW_SVG_RENDERER_VERSION"));
    expect(RAW_SVG_DEFAULT_COLOR_PATTERN.test("#1a2B3c")).toBe(true);
    expect(RAW_SVG_DEFAULT_COLOR_PATTERN.test("#12345")).toBe(false);
  });

  it("keeps the pinned renderer crate, MSRV and unwind profile", () => {
    const manifest = readFileSync(resolve(root, "src-tauri", "Cargo.toml"), "utf8");
    expect(manifest).toContain('rust-version = "1.89.0"');
    expect(manifest).toContain(
      'resvg = { version = "0.51.0", default-features = false, features = ["fontdb", "raster-images"] }',
    );
    expect(manifest).toContain('svgtypes = "0.16.2"');
    expect(manifest).toContain('simplecss = "0.2.2"');
    expect(manifest).toContain('imagesize = "0.15.0"');
    expect(manifest).toContain('panic = "unwind"');
    expect(manifest).not.toContain('panic = "abort"');
  });
});
