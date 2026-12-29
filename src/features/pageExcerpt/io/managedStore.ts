import { t } from "../../../i18n";
import { base64ToBytes, bytesToBase64 } from "../../../io/base64";
import { isTauri, joinPath, pathExists, readFileBytes, sha256Hex } from "../../../io/platform";
import {
  managedCopyProtectedPaths,
  managedDrawingsFolder,
  relativeDocumentPath,
  serializeProject,
  serializeProjectCopy,
} from "../../../io/projectFile";
import { assertWritablePath, sameFilePath } from "../../../io/writeGuard";
import { isPendingPdfExcerpt } from "../../../model/documentSource";
import type { DocumentRef, Project } from "../../../model/types";
import { excerptFileName } from "../model/document";
import { writeExcerptBinary } from "./files";

interface PendingExcerpt {
  bytes: Uint8Array;
  projectId?: string;
  sha256?: string;
}

export interface PendingExcerptSnapshot {
  documentId: string;
  bytes: Uint8Array;
  projectId?: string;
  sha256?: string;
}

/** Derived PDFs not yet written to a project folder, keyed by document id. */
const pending = new Map<string, PendingExcerpt>();

export function storePendingExcerpt(
  documentId: string,
  bytes: Uint8Array,
  projectId?: string,
  sha256?: string,
): void {
  pending.set(documentId, {
    bytes: bytes.slice(),
    ...(projectId ? { projectId } : {}),
    ...(sha256 ? { sha256: sha256.toLowerCase() } : {}),
  });
}

function pendingEntry(documentId: string, projectId?: string): PendingExcerpt | undefined {
  const entry = pending.get(documentId);
  if (!entry) return undefined;
  if (projectId !== undefined && entry.projectId !== undefined && entry.projectId !== projectId) {
    return undefined;
  }
  return entry;
}

function pendingMatchesDocument(entry: PendingExcerpt, document: DocumentRef): boolean {
  if (!entry.sha256 || !document.sha256) return true;
  return entry.sha256 === document.sha256.toLowerCase();
}

export function pendingExcerptBytes(documentId: string, projectId?: string): Uint8Array | null {
  return pendingEntry(documentId, projectId)?.bytes ?? null;
}

export function snapshotPendingExcerpts(): PendingExcerptSnapshot[] {
  return [...pending].map(([documentId, entry]) => ({
    documentId,
    bytes: entry.bytes.slice(),
    ...(entry.projectId ? { projectId: entry.projectId } : {}),
    ...(entry.sha256 ? { sha256: entry.sha256 } : {}),
  }));
}

export function restorePendingExcerpts(snapshots: readonly PendingExcerptSnapshot[]): void {
  pending.clear();
  for (const snapshot of snapshots) {
    pending.set(snapshot.documentId, {
      bytes: snapshot.bytes.slice(),
      ...(snapshot.projectId ? { projectId: snapshot.projectId } : {}),
      ...(snapshot.sha256 ? { sha256: snapshot.sha256 } : {}),
    });
  }
}

export function clearPendingExcerpt(documentId: string): void {
  pending.delete(documentId);
}

export function clearAllPendingExcerpts(): void {
  pending.clear();
}

/** Clears pending/embedded excerpt bytes when a document gets a new source. */
export function clearDocumentExcerpt(document: DocumentRef): void {
  delete document.embeddedPdf;
  clearPendingExcerpt(document.id);
}

/**
 * Drops pending bytes for documents that no longer belong to the installed
 * project. Entries carry the project identity that created them so a copy or
 * another project reusing a document id cannot bind stale bytes.
 */
export function retainPendingExcerpts(project: Project | null): void {
  if (!project) {
    pending.clear();
    return;
  }
  const keep = new Set<string>();
  for (const document of project.documents) {
    if (document.kind !== "pdf" || document.path || document.relativePath) continue;
    const entry = pending.get(document.id);
    if (!entry) continue;
    if (entry.projectId !== undefined && entry.projectId !== project.id) continue;
    if (!pendingMatchesDocument(entry, document)) continue;
    keep.add(document.id);
  }
  for (const id of [...pending.keys()]) {
    if (!keep.has(id)) pending.delete(id);
  }
}

/** Decodes embedded derived excerpt bytes for a pathless PDF document. */
export function embeddedExcerptBytes(document: DocumentRef): Uint8Array | null {
  if (!isPendingPdfExcerpt(document)) return null;
  try {
    const bytes = base64ToBytes(document.embeddedPdf!);
    return bytes.byteLength ? bytes : null;
  } catch {
    return null;
  }
}

/**
 * Bytes for a pending or embedded derived excerpt PDF. Only a PDF document
 * without a source/materialized path can use pending bytes; pending bytes win
 * over embedded ones, and another project's bytes never bind.
 */
export function excerptDocumentBytes(document: DocumentRef, projectId?: string): Uint8Array | null {
  if (document.kind !== "pdf" || document.path || document.relativePath) return null;
  const entry = pendingEntry(document.id, projectId);
  if (entry?.bytes.byteLength && pendingMatchesDocument(entry, document)) return entry.bytes;
  return embeddedExcerptBytes(document);
}

export interface ExcerptWriteOptions {
  project: Project;
  projectPath: string;
  document: DocumentRef;
  bytes: Uint8Array;
  sha256: string;
  /** Copy preparation writes a clone and must leave the open project's pending bytes alone. */
  keepPending?: boolean;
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
    delete document.embeddedPdf;
    if (!options.keepPending) clearPendingExcerpt(document.id);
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
  storePendingExcerpt(document.id, bytes, project.id, hash);
  document.embeddedPdf = bytesToBase64(bytes);
}

async function verifiedExcerptBytes(
  document: DocumentRef,
  projectId: string,
): Promise<{ bytes: Uint8Array; hash: string } | null> {
  const bytes = excerptDocumentBytes(document, projectId);
  if (!bytes) return null;
  const hash = (await sha256Hex(bytes)).toLowerCase();
  if (document.sha256 && document.sha256.toLowerCase() !== hash) return null;
  return { bytes, hash };
}

function discardStaleExcerpt(document: DocumentRef, clearPending: boolean): void {
  delete document.embeddedPdf;
  if (clearPending) clearPendingExcerpt(document.id);
}

/**
 * Materializes pending or embedded excerpt PDFs before a project is serialized.
 * On desktop with a project folder each derived PDF is written and cleared from
 * the JSON; without a folder (browser or unsaved desktop) pending bytes are
 * embedded so a download or recovery snapshot stays lossless. Stale embedded
 * bytes beside a source path are discarded, and a failed write rejects so the
 * save reports failure instead of producing a lossy project.
 */
export async function materializeProjectExcerpts(
  project: Project,
  projectPath: string | null,
): Promise<{ written: number }> {
  let written = 0;
  for (const document of project.documents) {
    if (document.kind !== "pdf") continue;
    if (document.embeddedPdf && (document.path || document.relativePath)) {
      discardStaleExcerpt(document, true);
      continue;
    }
    const resolved = await verifiedExcerptBytes(document, project.id);
    if (!resolved) {
      discardStaleExcerpt(document, true);
      continue;
    }
    const { bytes, hash } = resolved;
    if (!isTauri || !projectPath) {
      if (!document.embeddedPdf) document.embeddedPdf = bytesToBase64(bytes);
      continue;
    }
    await writeExcerptToProject({ project, projectPath, document, bytes, sha256: hash });
    written += 1;
  }
  return { written };
}

/**
 * Prepares a cloned project for a copy destination: desktop copies receive
 * their derived excerpt PDFs in the copy's own drawings folder; browser copies
 * keep the embedded bytes in the JSON. Pending bytes of the open project are
 * never consumed or mutated.
 */
export async function materializeProjectCopyExcerpts(
  project: Project,
  copyPath: string | null,
): Promise<{ written: number }> {
  let written = 0;
  for (const document of project.documents) {
    if (document.kind !== "pdf") continue;
    if (document.embeddedPdf && (document.path || document.relativePath)) {
      discardStaleExcerpt(document, false);
      continue;
    }
    const resolved = await verifiedExcerptBytes(document, project.id);
    if (!resolved) {
      if (document.embeddedPdf) discardStaleExcerpt(document, false);
      continue;
    }
    const { bytes, hash } = resolved;
    if (isTauri && copyPath) {
      await writeExcerptToProject({
        project,
        projectPath: copyPath,
        document,
        bytes,
        sha256: hash,
        keepPending: true,
      });
      written += 1;
    } else if (!document.embeddedPdf) {
      document.embeddedPdf = bytesToBase64(bytes);
    }
  }
  return { written };
}

/** Serializes a copy from a clone so the open project and pending bytes stay untouched. */
export async function serializeProjectCopyWithExcerpts(
  project: Project,
  copyPath: string | null,
): Promise<string> {
  const copy = structuredClone(project);
  await materializeProjectCopyExcerpts(copy, copyPath);
  return copyPath ? serializeProjectCopy(copy, copyPath) : serializeProject(copy);
}
