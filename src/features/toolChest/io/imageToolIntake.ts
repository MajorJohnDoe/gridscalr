import { assetKindForMime } from "../../../model/assets";
import type { ContentResource, ImageAsset } from "../../../model/types";
import {
  ImageIngestError,
  ingestImageBlob,
  isSupportedImageFile,
  supportedImageMime,
} from "../../../io/imageIngest";
import { readFileBytes } from "../../../io/platform";
import { assetContentBytes, assetContentHash } from "./resourceHash";

/**
 * Phase 2B image-tool intake. Reuses the existing PNG/JPEG import limits and
 * downscaling (`src/io/imageIngest.ts`), then hashes the final stored bytes for
 * content-addressed dedup. Source files are read once and never referenced.
 */

export type ImageToolIntakeFailure = "unsupported" | "tooLarge" | "corrupt";

export interface ImageToolInput {
  name: string;
  /** Native path when an OS drop handed us a file without a browser File. */
  path?: string | null;
  file?: File | Blob;
}

export type ImageToolIngestResult =
  | { ok: true; asset: ImageAsset; resource: ContentResource }
  | { ok: false; code: ImageToolIntakeFailure; message: string };

function extensionMime(name: string): "image/png" | "image/jpeg" | null {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "png") return "image/png";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  return null;
}

function supportedInput(input: ImageToolInput): boolean {
  if (input.file && "type" in input.file && input.file.type) {
    return Boolean(supportedImageMime(input.file.type));
  }
  return extensionMime(input.name) !== null;
}

async function loadBlob(input: ImageToolInput): Promise<Blob | null> {
  if (input.file) return input.file;
  if (!input.path) return null;
  try {
    const bytes = await readFileBytes(input.path);
    const mime = extensionMime(input.name) ?? "application/octet-stream";
    return new Blob([new Uint8Array(bytes).buffer], { type: mime });
  } catch {
    return null;
  }
}

/** Computes the content address and resource record from an asset's final bytes. */
export async function resourceFromImageAsset(asset: ImageAsset): Promise<ContentResource | null> {
  const kind = assetKindForMime(asset.mime);
  if (kind !== "png" && kind !== "jpeg") return null;
  const prefix = kind === "png" ? "data:image/png;base64," : "data:image/jpeg;base64,";
  if (!asset.data.startsWith(prefix) || asset.data.length <= prefix.length) return null;
  let bytes: Uint8Array;
  let sha256: string;
  try {
    bytes = assetContentBytes(asset);
    sha256 = await assetContentHash(asset);
  } catch {
    return null;
  }
  if (!bytes.byteLength) return null;
  return {
    sha256,
    kind,
    mime: asset.mime,
    name: asset.name,
    width: Math.max(1, Math.round(asset.width)),
    height: Math.max(1, Math.round(asset.height)),
    byteSize: bytes.byteLength,
    data: asset.data,
  };
}

function failureMessage(code: ImageToolIntakeFailure): string {
  return code;
}

/** Ingests one dropped or picked image into a content-addressed resource. */
export async function ingestImageToolInput(input: ImageToolInput): Promise<ImageToolIngestResult> {
  if (!supportedInput(input)) {
    return { ok: false, code: "unsupported", message: failureMessage("unsupported") };
  }
  const blob = await loadBlob(input);
  if (!blob) return { ok: false, code: "corrupt", message: failureMessage("corrupt") };
  if (blob instanceof File && !isSupportedImageFile(blob)) {
    return { ok: false, code: "unsupported", message: failureMessage("unsupported") };
  }
  try {
    const asset = await ingestImageBlob(blob, input.name);
    const resource = await resourceFromImageAsset(asset);
    if (!resource) {
      return { ok: false, code: "corrupt", message: failureMessage("corrupt") };
    }
    return { ok: true, asset, resource };
  } catch (error) {
    const code: ImageToolIntakeFailure =
      error instanceof ImageIngestError
        ? error.code === "unsupported"
          ? "unsupported"
          : error.code === "tooLarge"
            ? "tooLarge"
            : "corrupt"
        : "corrupt";
    return {
      ok: false,
      code,
      message: error instanceof Error ? error.message : failureMessage(code),
    };
  }
}
