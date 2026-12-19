import { bytesToBase64 } from "../../src/io/base64";
import { RAW_SVG_DATA_URL_PREFIX } from "../../src/model/rawSvg";
import type { ImageAsset, MarkupItem } from "../../src/model/types";

export const RAW_SVG_HASH = "a".repeat(64);
export const RAW_SVG_TEXT = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"></svg>';
export const RAW_SVG_BYTES = new TextEncoder().encode(RAW_SVG_TEXT);
export const RAW_SVG_DATA = `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(RAW_SVG_BYTES)}`;
export const REAL_PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0, 0, 0, 13], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const write = (offset: number, value: number) => {
    bytes[offset] = (value >>> 24) & 255;
    bytes[offset + 1] = (value >>> 16) & 255;
    bytes[offset + 2] = (value >>> 8) & 255;
    bytes[offset + 3] = value & 255;
  };
  write(16, width);
  write(20, height);
  return bytes;
}

export function rawSvgAsset(overrides: Partial<ImageAsset> = {}): ImageAsset {
  return {
    id: "asset_raw",
    name: "Raw.svg",
    kind: "rawSvg",
    mime: "image/svg+xml",
    sha256: RAW_SVG_HASH,
    width: 24,
    height: 12,
    byteSize: RAW_SVG_BYTES.byteLength,
    data: RAW_SVG_DATA,
    ...overrides,
  };
}

export function rawSvgItem(pageId: string, overrides: Partial<MarkupItem> = {}): MarkupItem {
  return {
    id: "item_raw",
    pageId,
    kind: "image",
    points: [
      { x: 10, y: 10 },
      { x: 310, y: 110 },
    ],
    color: "#7aa2f7",
    strokeWidth: 1,
    opacity: 1,
    image: { assetId: "asset_raw", mode: "annotation" },
    label: "Raw.svg",
    visible: true,
    locked: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}
