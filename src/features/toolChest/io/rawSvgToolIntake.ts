import { bytesToBase64 } from "../../../io/base64";
import { sha256Hex } from "../../../io/platform";
import {
  RAW_SVG_DATA_URL_MAX_CHARS,
  RAW_SVG_DATA_URL_PREFIX,
  RAW_SVG_MAX_BYTES,
} from "../../../model/rawSvg";
import type { ContentResource } from "../../../model/types";
import {
  RAW_SVG_PREVIEW_BUCKET,
  inspectRawSvg,
  normalizeRawSvgDefaultColor,
  rawSvgRasterController,
  type RawSvgInfo,
  type RawSvgRenderOutcome,
  type RawSvgRenderRequest,
} from "../../rawSvgRaster";
import { isUsableRawSvgResource, RAW_SVG_TOOL_PREVIEW_COLOR } from "../model/rawSvgTool";
import { contentResourceFromRawSvg } from "./resourceHash";
import { normalizeSvgToolName, readSvgToolInput, type SvgToolInput } from "./svgToolIntake";

/**
 * Explicit raw SVG fallback intake (ADR 0021, Phase 4). Reads the source once,
 * enforces the 2 MiB cap, hashes the decoded bytes, asks the trusted native
 * `svg_inspect_raw` command for intrinsic dimensions and renders the 256 px
 * preview through the native renderer before anything is written, then builds
 * the opaque content-addressed rawSvg resource. Never parses, renders or
 * inserts raw markup in JS.
 */

export type RawSvgPreviewRenderer = (request: RawSvgRenderRequest) => Promise<RawSvgRenderOutcome>;

export interface RawSvgToolInput extends SvgToolInput {
  /** Bytes already read once by the sanitizer rejection path. */
  bytes?: Uint8Array;
  /** True once the confirmation dialog was dismissed; aborts before any write. */
  isCancelled?: () => boolean;
  /** Resolved preview colour; defaults to the Phase 3 preview #7aa2f7. */
  previewColor?: string;
  /** Injectable preview renderer (tests); defaults to the shared controller. */
  renderPreview?: RawSvgPreviewRenderer;
}

export type RawSvgToolIntakeResult =
  | {
      ok: true;
      resource: ContentResource;
      info: RawSvgInfo;
      previewPng: Uint8Array;
      previewColor: string;
    }
  | { ok: false; code: string; detail?: string };

const CANCELLED_INTAKE = { ok: false, code: "cancelled" } as const;

async function loadRawBytes(
  input: RawSvgToolInput,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; code: string }> {
  if (input.bytes !== undefined) {
    if (input.bytes.byteLength > RAW_SVG_MAX_BYTES) return { ok: false, code: "tooLarge" };
    return { ok: true, bytes: input.bytes };
  }
  return readSvgToolInput({ name: input.name, path: input.path, file: input.file });
}

/** Ingests one confirmed SVG into a content-addressed schema 33 rawSvg resource. */
export async function ingestRawSvgToolInput(
  input: RawSvgToolInput,
): Promise<RawSvgToolIntakeResult> {
  const cancelled = (): boolean => Boolean(input.isCancelled?.());
  if (cancelled()) return CANCELLED_INTAKE;
  const read = await loadRawBytes(input);
  if (cancelled()) return CANCELLED_INTAKE;
  if (!read.ok) return { ok: false, code: read.code };
  const bytes = read.bytes;
  if (bytes.byteLength < 1) return { ok: false, code: "svgInvalidData" };
  const data = `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(bytes)}`;
  if (data.length > RAW_SVG_DATA_URL_MAX_CHARS) return { ok: false, code: "svgTooLarge" };
  const sha256 = await sha256Hex(bytes);
  if (cancelled()) return CANCELLED_INTAKE;
  const inspected = await inspectRawSvg(data, sha256);
  if (cancelled()) return CANCELLED_INTAKE;
  if (!inspected.ok) {
    return {
      ok: false,
      code: inspected.failure.code,
      ...(inspected.failure.detail ? { detail: inspected.failure.detail } : {}),
    };
  }
  let resource: ContentResource;
  try {
    resource = await contentResourceFromRawSvg({
      bytes,
      name: normalizeSvgToolName(input.name),
      width: inspected.info.width,
      height: inspected.info.height,
    });
    if (!isUsableRawSvgResource(resource)) return { ok: false, code: "svgRenderFailed" };
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "rawSvgInvalidData") return { ok: false, code: "svgInvalidData" };
    if (code === "rawSvgTooLarge") return { ok: false, code: "svgTooLarge" };
    if (code === "invalidRawSvgSize") return { ok: false, code: "svgInvalidSize" };
    return { ok: false, code: "svgRenderFailed" };
  }
  if (cancelled()) return CANCELLED_INTAKE;
  const previewColor =
    normalizeRawSvgDefaultColor(input.previewColor ?? RAW_SVG_TOOL_PREVIEW_COLOR) ??
    RAW_SVG_TOOL_PREVIEW_COLOR;
  const renderPreview: RawSvgPreviewRenderer =
    input.renderPreview ?? ((request) => rawSvgRasterController.renderRaster(request));
  let preview: RawSvgRenderOutcome;
  try {
    preview = await renderPreview({
      sha256: resource.sha256,
      data: resource.data!,
      width: resource.width,
      height: resource.height,
      targetWidth: RAW_SVG_PREVIEW_BUCKET,
      targetHeight: RAW_SVG_PREVIEW_BUCKET,
      color: previewColor,
    });
  } catch {
    preview = { ok: false, failure: { code: "svgRenderFailed", detail: "" } };
  }
  if (cancelled()) return CANCELLED_INTAKE;
  if (!preview.ok) {
    return {
      ok: false,
      code: preview.failure.code,
      ...(preview.failure.detail ? { detail: preview.failure.detail } : {}),
    };
  }
  if (!(preview.entry.png instanceof Uint8Array) || preview.entry.png.byteLength < 1) {
    return { ok: false, code: "svgRenderFailed" };
  }
  return {
    ok: true,
    resource,
    info: inspected.info,
    previewPng: preview.entry.png,
    previewColor,
  };
}
