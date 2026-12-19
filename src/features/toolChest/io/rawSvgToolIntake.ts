import { bytesToBase64 } from "../../../io/base64";
import { sha256Hex } from "../../../io/platform";
import {
  RAW_SVG_DATA_URL_MAX_CHARS,
  RAW_SVG_DATA_URL_PREFIX,
  RAW_SVG_MAX_BYTES,
} from "../../../model/rawSvg";
import type { ContentResource } from "../../../model/types";
import { inspectRawSvg, type RawSvgInfo } from "../../rawSvgRaster";
import { isUsableRawSvgResource } from "../model/rawSvgTool";
import { contentResourceFromRawSvg } from "./resourceHash";
import { normalizeSvgToolName, readSvgToolInput, type SvgToolInput } from "./svgToolIntake";

/**
 * Explicit raw SVG fallback intake (ADR 0021, Phase 4). Reads the source once,
 * enforces the 2 MiB cap, hashes the decoded bytes, asks the trusted native
 * `svg_inspect_raw` command for intrinsic dimensions before anything is
 * written, and builds the opaque content-addressed rawSvg resource. Never
 * parses, renders or inserts raw markup in JS.
 */

export interface RawSvgToolInput extends SvgToolInput {
  /** Bytes already read once by the sanitizer rejection path. */
  bytes?: Uint8Array;
}

export type RawSvgToolIntakeResult =
  | { ok: true; resource: ContentResource; info: RawSvgInfo }
  | { ok: false; code: string; detail?: string };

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
  const read = await loadRawBytes(input);
  if (!read.ok) return { ok: false, code: read.code };
  const bytes = read.bytes;
  if (bytes.byteLength < 1) return { ok: false, code: "svgInvalidData" };
  const data = `${RAW_SVG_DATA_URL_PREFIX}${bytesToBase64(bytes)}`;
  if (data.length > RAW_SVG_DATA_URL_MAX_CHARS) return { ok: false, code: "svgTooLarge" };
  const sha256 = await sha256Hex(bytes);
  const inspected = await inspectRawSvg(data, sha256);
  if (!inspected.ok) {
    return {
      ok: false,
      code: inspected.failure.code,
      ...(inspected.failure.detail ? { detail: inspected.failure.detail } : {}),
    };
  }
  try {
    const resource = await contentResourceFromRawSvg({
      bytes,
      name: normalizeSvgToolName(input.name),
      width: inspected.info.width,
      height: inspected.info.height,
    });
    if (!isUsableRawSvgResource(resource)) return { ok: false, code: "svgRenderFailed" };
    return { ok: true, resource, info: inspected.info };
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "rawSvgTooLarge") return { ok: false, code: "svgTooLarge" };
    if (code === "invalidRawSvgSize") return { ok: false, code: "svgInvalidSize" };
    return { ok: false, code: "svgRenderFailed" };
  }
}
