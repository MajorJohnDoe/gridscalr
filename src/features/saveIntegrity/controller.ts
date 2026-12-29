import { t } from "../../i18n";
import { logEvent } from "../diagnostics";
import { compareProjectShape, validateProject, type ProjectIssue } from "../../model/integrity";
import type { Project } from "../../model/types";
import { describeError } from "../../io/platformError";
import {
  parseProject,
  serializeProject,
  serializeProjectCopy,
  sourceDocumentPaths,
  suggestedProjectName,
  updateRelativeDocumentPaths,
} from "../../io/projectFile";
import { assertWritablePath } from "../../io/writeGuard";
import { MAX_PROJECT_BYTES } from "../../io/limits";
import {
  evaluateDerivedCacheBudget,
  materializeProjectDerivedCaches,
  notifyDerivedCacheBudget,
} from "../derivedPdfCache";
import { store } from "../../state/store";
import {
  materializeProjectExcerpts,
  restorePendingExcerpts,
  serializeProjectCopyWithExcerpts,
  snapshotPendingExcerpts,
} from "../pageExcerpt";
import type { BackupPorts } from "./backupController";
import { restoreProjectDocuments, snapshotProjectDocuments } from "./documentSnapshot";
import {
  buildConflictComparison,
  summarizeProjectVersion,
  type ConflictComparisonInfo,
} from "./compare";
import { classifyConflict, type ConflictAction, type VersionSummary } from "./conflict";
import { ProjectWriteConflictError } from "./files";
import { conflictedCopyPath, isNoOpSave, type ProjectFileStamp } from "./stamp";
import type { ConflictDialogInfo } from "./ui";

export interface SaveIntegrityPorts extends BackupPorts {
  desktop: boolean;
  chooseSavePath: (suggested: string) => Promise<string | null>;
  readStamp: (path: string) => Promise<ProjectFileStamp | null>;
  write: (
    path: string,
    contents: string,
    expectedSha256: string | null,
    protectedPaths: readonly string[],
  ) => Promise<ProjectFileStamp>;
  readText: (path: string) => Promise<string>;
  browserSave: (
    contents: string,
    filename: string,
    protectedPaths: readonly string[],
  ) => Promise<boolean>;
  loadProjectText: (text: string, path: string | null) => Promise<boolean>;
  loadProjectData: (project: Project, path: string | null, dirty: boolean) => Promise<boolean>;
  afterSave: (path: string) => void;
  notify: (message: string, kind?: "info" | "success" | "warning" | "error") => void;
  notifyError: (title: string, message: string) => Promise<void> | void;
  conflict: (info: ConflictDialogInfo) => Promise<ConflictAction>;
  compare: (info: ConflictComparisonInfo) => Promise<void>;
  confirmValidationWarnings: (issues: readonly ProjectIssue[]) => Promise<boolean>;
  reportValidationErrors: (issues: readonly ProjectIssue[], project: Project) => Promise<void>;
}

function summarize(
  project: Project,
  contents: string,
  stamp: ProjectFileStamp | null,
): VersionSummary {
  return summarizeProjectVersion(project, contents, stamp);
}

interface DiskVersion {
  project: Project | null;
  summary: VersionSummary | null;
  error: boolean;
}

async function readDiskVersion(
  path: string,
  current: ProjectFileStamp | null,
  ports: SaveIntegrityPorts,
): Promise<DiskVersion> {
  if (!current) return { project: null, summary: null, error: false };
  try {
    const text = await ports.readText(path);
    const project = parseProject(text);
    return { project, summary: summarize(project, text, current), error: false };
  } catch {
    return { project: null, summary: null, error: true };
  }
}

/** Checks both the current project and a parse round trip of its serialized text. */
async function validateBeforeWrite(
  project: Project,
  ports: SaveIntegrityPorts,
  json: string,
): Promise<boolean> {
  const all = validateProject(project);
  const issues = all.filter((entry) => entry.severity === "error");
  if (issues.length) {
    await ports.reportValidationErrors(all, project);
    return false;
  }
  let roundTrip: ProjectIssue[];
  try {
    const parsed = parseProject(json);
    roundTrip = [...validateProject(parsed), ...compareProjectShape(project, parsed)].filter(
      (entry) => entry.severity === "error",
    );
  } catch {
    roundTrip = [
      {
        severity: "error",
        code: "roundTripParse",
        message: "round trip parse failed",
        entity: { kind: "project" },
      },
    ];
  }
  if (roundTrip.length) {
    await ports.reportValidationErrors(roundTrip, project);
    return false;
  }
  return true;
}

async function acceptValidationWarnings(
  project: Project,
  ports: SaveIntegrityPorts,
): Promise<boolean> {
  const issues = validateProject(project);
  const errors = issues.filter((entry) => entry.severity === "error");
  if (errors.length) {
    await ports.reportValidationErrors(issues, project);
    return false;
  }
  const warnings = issues.filter((entry) => entry.severity === "warning");
  if (!warnings.length) return true;
  return ports.confirmValidationWarnings(warnings);
}

async function backupSafely(
  ports: SaveIntegrityPorts,
  projectId: string,
  contents: string,
  projectPath: string | null,
): Promise<void> {
  try {
    await ports.saveBackup(projectId, contents, projectPath, ports.backupRetention());
  } catch (error) {
    logEvent("warn", `automatic backup failed: ${describeError(error)}`);
  }
}

async function writeSuccessfully(
  project: Project,
  path: string,
  expectedSha256: string | null,
  ports: SaveIntegrityPorts,
  protectedPaths: readonly string[],
  markSaved: boolean,
): Promise<boolean> {
  const documentSnapshots = snapshotProjectDocuments(project);
  const pendingSnapshots = snapshotPendingExcerpts();
  const restore = (): void => {
    restoreProjectDocuments(documentSnapshots);
    restorePendingExcerpts(pendingSnapshots);
  };
  let previousText: string | null = null;
  if (markSaved) {
    try {
      previousText = await ports.readText(path);
    } catch {
      previousText = null;
    }
  }
  try {
    updateRelativeDocumentPaths(project, path);
    // Page-excerpt derived PDFs must exist in the project folder before the
    // JSON that references them is written; a write failure aborts the save.
    await materializeProjectExcerpts(project, path);
    // The derived-PDF cache is written before serialization so the saved JSON
    // names a cache instead of carrying a colour scan as base64. A cache that
    // cannot be written keeps the embedded bytes: the save stays lossless.
    const cache = await materializeProjectDerivedCaches(project, path, store.projectPath);
    const json = serializeProject(project);
    notifyDerivedCacheBudget(
      evaluateDerivedCacheBudget({
        cacheBytes: cache.cacheBytes,
        projectBytes: new TextEncoder().encode(json).byteLength,
        projectLimitBytes: MAX_PROJECT_BYTES,
      }),
    );
    if (!(await validateBeforeWrite(project, ports, json))) {
      restore();
      return false;
    }
    const stamp = await ports.write(path, json, expectedSha256, protectedPaths);
    if (markSaved) {
      store.fileStamp = stamp;
      store.markSaved(path);
      try {
        ports.afterSave(path);
      } catch {
        // Recents are a convenience; the save is still complete.
      }
      await backupSafely(ports, project.id, previousText ?? json, path);
      ports.notify(t("app.projectSaved"), "success");
    }
    return true;
  } catch (error) {
    restore();
    throw error;
  }
}

async function saveConflictedCopy(
  project: Project,
  targetPath: string,
  ports: SaveIntegrityPorts,
  protectedPaths: readonly string[],
): Promise<boolean> {
  const now = new Date();
  let copyPath = conflictedCopyPath(targetPath, now);
  let attempt = 1;
  while (await ports.pathExists(copyPath)) {
    attempt += 1;
    copyPath = conflictedCopyPath(targetPath, now, attempt);
  }
  const json = await serializeProjectCopyWithExcerpts(project, copyPath);
  await ports.write(copyPath, json, null, protectedPaths);
  ports.notify(t("saveIntegrity.conflictedCopySaved", { path: copyPath }), "success");
  return true;
}

async function resolveConflict(
  project: Project,
  path: string,
  current: ProjectFileStamp | null,
  ports: SaveIntegrityPorts,
  protectedPaths: readonly string[],
): Promise<boolean> {
  const localJson = serializeProjectCopy(project, path);
  // The in-memory version has no file hash yet; show its data summary only.
  const local = summarize(project, localJson, null);
  const disk = await readDiskVersion(path, current, ports);
  const comparison = buildConflictComparison(
    project,
    local,
    disk.project,
    disk.summary,
    disk.error,
    path,
  );
  let action: ConflictAction;
  do {
    action = await ports.conflict({ targetPath: path, current, local, disk: disk.summary });
    if (action === "compare") await ports.compare(comparison);
  } while (action === "compare");

  if (action === "cancel") return false;
  if (action === "reload") {
    const text = await ports.readText(path);
    // The conflict dialog already confirmed that the in-memory version is
    // discarded, so the load must not ask the unsaved-changes prompt again.
    const wasDirty = store.dirty;
    store.dirty = false;
    let loaded = false;
    try {
      loaded = await ports.loadProjectText(text, path);
    } finally {
      if (!loaded) store.dirty = wasDirty;
    }
    return loaded;
  }
  if (action === "overwrite") {
    return writeSuccessfully(project, path, null, ports, protectedPaths, true);
  }
  return saveConflictedCopy(project, path, ports, protectedPaths);
}

async function saveInBrowser(
  project: Project,
  ports: SaveIntegrityPorts,
  protectedPaths: readonly string[],
): Promise<boolean> {
  const documentSnapshots = snapshotProjectDocuments(project);
  const pendingSnapshots = snapshotPendingExcerpts();
  const restore = (): void => {
    restoreProjectDocuments(documentSnapshots);
    restorePendingExcerpts(pendingSnapshots);
  };
  try {
    updateRelativeDocumentPaths(project, null);
    // Browser downloads have no folder: derived excerpt bytes stay embedded so
    // the downloaded project reopens with its excerpt pages intact.
    await materializeProjectExcerpts(project, null);
    const json = serializeProject(project);
    // Validate the payload before handing it to the download fallback. The
    // browser has no path, so it can never claim a conditional write.
    if (!(await validateBeforeWrite(project, ports, json))) {
      restore();
      return false;
    }
    if (!(await ports.browserSave(json, suggestedProjectName(project), protectedPaths))) {
      restore();
      return false;
    }
    store.fileStamp = null;
    store.markSaved(null);
    ports.notify(t("app.projectDownloaded"), "success");
    return true;
  } catch (error) {
    restore();
    throw error;
  }
}

export async function saveProjectWithIntegrity(
  ports: SaveIntegrityPorts,
  saveAs: boolean,
): Promise<boolean> {
  const project = store.project;
  if (!project) return false;
  if (isNoOpSave(store.dirty, saveAs, Boolean(store.projectPath))) {
    ports.notify(t("saveIntegrity.noChanges"), "info");
    return true;
  }
  if (!(await acceptValidationWarnings(project, ports))) return false;
  const protectedPaths = sourceDocumentPaths(project, store.projectPath);
  try {
    if (!ports.desktop) return await saveInBrowser(project, ports, protectedPaths);

    let path = store.projectPath;
    let isSaveAs = saveAs;
    if (saveAs || !path) {
      const chosen = await ports.chooseSavePath(suggestedProjectName(project));
      if (!chosen) return false;
      path = chosen;
      isSaveAs = true;
    }
    assertWritablePath(path, protectedPaths);
    const expected = isSaveAs ? null : store.fileStamp;
    const current = await ports.readStamp(path);
    if (!isSaveAs && classifyConflict(expected, current) !== "clean") {
      return await resolveConflict(project, path, current, ports, protectedPaths);
    }
    try {
      return await writeSuccessfully(
        project,
        path,
        expected?.sha256 ?? null,
        ports,
        protectedPaths,
        true,
      );
    } catch (error) {
      if (error instanceof ProjectWriteConflictError) {
        return await resolveConflict(project, path, error.current, ports, protectedPaths);
      }
      throw error;
    }
  } catch (error) {
    logEvent("error", `save failed: ${describeError(error)}`);
    await ports.notifyError(t("app.couldNotSaveProject"), describeError(error));
    return false;
  }
}
