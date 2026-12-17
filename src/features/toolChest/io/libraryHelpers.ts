import { normalizeSha256 } from "../../../model/assets";
import type { ContentResource } from "../../../model/types";
import type { LibraryErrorCode } from "../model/libraryPort";
import { resolveStorageFailure } from "../model/libraryState";

/** Deterministic library error mapping shared by the controller boundary. */
export function errorCode(error: unknown): LibraryErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: LibraryErrorCode }).code;
  }
  return resolveStorageFailure(error);
}

/** Applies resource adds/removes to a snapshot's resource map by hash. */
export function mergeProposedResources(
  current: readonly ContentResource[],
  add: readonly ContentResource[],
  remove: ReadonlySet<string>,
): ContentResource[] {
  const byHash = new Map<string, ContentResource>();
  for (const resource of current) {
    const key = normalizeSha256(resource.sha256) ?? resource.sha256;
    if (!remove.has(key)) byHash.set(key, resource);
  }
  for (const resource of add) {
    const key = normalizeSha256(resource.sha256);
    if (key) byHash.set(key, resource);
  }
  return [...byHash.values()];
}
