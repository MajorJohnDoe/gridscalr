import { t } from "../../../i18n";
import { isTauri, joinPath, pathExists, readFileBytes, sha256Hex } from "../../../io/platform";
import {
  managedCopyProtectedPaths,
  managedDrawingsFolder,
  relativeDocumentPath,
} from "../../../io/projectFile";
import { assertWritablePath, sameFilePath } from "../../../io/writeGuard";
import type { DocumentRef, Project } from "../../../model/types";
import { excerptFileName } from "../model/document";
import { writeExcerptBinary } from "./files";

/** Derived PDFs not yet written to a project folder, keyed by document id. */
const pending = new Map<string, Uint8Array>();

export function storePendingExcerpt(documentId: string, bytes: Uint8Array): void {
  pending.set(documentId, bytes.slice());
}

export function pendingExcerptBytes(documentId: string): Uint8Array | null {
  return pending.get(documentId) ?? null;
}

export function clearPendingExcerpt(documentId: string): void {
  pending.delete(documentId);
}

export function clearAllPendingExcerpts(): void {
  pending.clear();
}

/** Drops pending bytes for documents that no longer belong to the open project. */
export function retainPendingExcerpts(project: Project | null): void {
  if (!project) {
    pending.clear();
    return;
  }
  const keep = new Set<string>();
  for (const document of project.documents) {
    if (document.kind === "pdf" && !document.path && !document.relativePath) {
      keep.add(document.id);
    }
  }
  for (const id of [...pending.keys()]) {
    if (!keep.has(id)) pending.delete(id);
  }
}

export interface ExcerptWriteOptions {
  project: Project;
  projectPath: string;
  document: DocumentRef;
  bytes: Uint8Array;
  sha256: string;
}

function referencedByOther(
  project: Project,
  documentId: string,
  target: string,
  relative: string,
): boolean {
  const wantedRelative = relative.toLowerCase();
  return project.documents.some(
    (entry) =>
      entry.id !== documentId &&
      ((entry.path !== null && sameFilePath(entry.path, target)) ||
        (entry.relativePath ?? "").toLowerCase() === wantedRelative),
  );
}

function candidateName(base: string, attempt: number): string {
  if (attempt === 0) return base;
  return base.replace(/\.pdf$/i, `-${attempt + 1}.pdf`);
}

/**
 * Writes one derived PDF into `<project>.drawings/` under a hash-qualified
 * name. An existing file with the same content may be reused; a collision on
 * a different file (or one referenced by another document) takes the next
 * suffix instead of overwriting anything. The result is read back and hashed.
 */
export async function writeExcerptToProject(
  options: ExcerptWriteOptions,
): Promise<{ path: string; relativePath: string }> {
  const { project, projectPath, document, bytes, sha256 } = options;
  const folder = managedDrawingsFolder(projectPath);
  if (!folder) throw new Error(t("pageExcerpt.storageUnavailable"));
  if (!isTauri) throw new Error(t("pageExcerpt.storageUnavailable"));
  const protectedPaths = managedCopyProtectedPaths(project, projectPath);
  const expected = sha256.toLowerCase();
  const base = excerptFileName(document.name, expected);

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const target = joinPath(folder, candidateName(base, attempt));
    const relative = relativeDocumentPath(projectPath, target);
    if (!relative) throw new Error(t("pageExcerpt.storageUnavailable"));
    if (referencedByOther(project, document.id, target, relative)) continue;
    assertWritablePath(target, protectedPaths);
    let write = true;
    if (await pathExists(target)) {
      const existing = await readFileBytes(target);
      const existingHash = (await sha256Hex(existing)).toLowerCase();
      if (existingHash === expected && existing.byteLength === bytes.byteLength) {
        write = false;
      } else {
        continue;
      }
    }
    if (write) await writeExcerptBinary(target, bytes, protectedPaths);
    const readBack = await readFileBytes(target);
    const readBackHash = (await sha256Hex(readBack)).toLowerCase();
    if (readBackHash !== expected || readBack.byteLength !== bytes.byteLength) {
      throw new Error(t("pageExcerpt.writeVerifyFailed"));
    }
    document.storage = "managed";
    document.path = target;
    document.relativePath = relative;
    document.originalPath = null;
    delete document.originalSha256;
    document.sha256 = expected;
    document.sizeBytes = bytes.byteLength;
    clearPendingExcerpt(document.id);
    return { path: target, relativePath: relative };
  }
  throw new Error(t("pageExcerpt.writeVerifyFailed"));
}

/** Writes the derived file immediately when the project already has a folder. */
export async function persistExcerptDocument(
  project: Project,
  projectPath: string | null,
  document: DocumentRef,
  bytes: Uint8Array,
): Promise<void> {
  const hash = await sha256Hex(bytes);
  document.sha256 = hash;
  document.sizeBytes = bytes.byteLength;
  if (isTauri && projectPath) {
    await writeExcerptToProject({ project, projectPath, document, bytes, sha256: hash });
    return;
  }
  storePendingExcerpt(document.id, bytes);
}

/**
 * Materializes pending excerpt PDFs before a project is serialized. Returns
 * the number of documents written; a failed write rejects so the save can
 * report the failure instead of producing a project without its page content.
 */
export async function materializeProjectExcerpts(
  project: Project,
  projectPath: string | null,
): Promise<{ written: number }> {
  if (!isTauri || !projectPath) return { written: 0 };
  let written = 0;
  for (const document of project.documents) {
    if (document.kind !== "pdf") continue;
    const bytes = pending.get(document.id);
    if (!bytes) continue;
    const hash = document.sha256 || (await sha256Hex(bytes));
    await writeExcerptToProject({ project, projectPath, document, bytes, sha256: hash });
    written += 1;
  }
  return { written };
}
