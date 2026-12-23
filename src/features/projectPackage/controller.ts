import { bytesToBase64 } from "../../io/base64";
import {
  basename,
  chooseDirectory,
  chooseSavePath,
  isTauri,
  joinPath,
  pathExists,
  pickProjectPackage,
} from "../../io/platform";
import { assertWritablePath } from "../../io/writeGuard";
import { describeError } from "../../io/platformError";
import type { Project } from "../../model/types";
import { SCHEMA_VERSION } from "../../model/types";
import { buildQuantityReport } from "../../report/reportModel";
import { serializeQuantityCsv } from "../../report/csv";
import { store } from "../../state/store";
import { confirmDialog, messageDialog } from "../../ui/dialogs";
import { toast } from "../../ui/toast";
import {
  createProjectPackage,
  cancelProjectPackage,
  extractProjectPackage,
  inspectProjectPackage,
  type PackageCreateResult,
  type PackageDataRequest,
  type PackageInspection,
} from "./ipc";
import {
  desktopOnlyMessage,
  describePackageFailure,
  derivedCacheArchivePaths,
  documentArchivePaths,
  estimatePackageBytes,
  MAX_PACKAGE_TOTAL_BYTES,
  normalizePackageFailure,
  parsePackageManifest,
  portableProjectJson,
  safeArchiveBase,
  sourceScanArchivePaths,
  suggestedPackageFileName,
  suggestedProjectFileName,
  type DocumentChecksumOverrides,
  type PackageOptions,
} from "./model";
import { packageDestinationDialog, packageOptionsDialog, runPackageJob } from "./ui";
import {
  cacheSourcePaths,
  checksumMessage,
  mapMismatchesToOverrides,
  missingSources,
  prepareDerivedCaches,
  prepareDocuments,
  prepareScans,
  protectedPathsFor,
  uniqueSourceRequests,
} from "./sources";
import { t } from "../../i18n";
import { promptForPackagedToolSets } from "../toolChest";
import {
  buildToolSetExports,
  localToolSetBytes,
  localToolSetOptions,
  packagedToolSetTexts,
} from "./toolSets";

const packageFilters = () => [{ name: t("package.filter"), extensions: ["zip"] }];

export interface PackageHost {
  /** Confirms that an open project may be replaced, saving first when asked. */
  confirmDiscard(): Promise<boolean>;
  /** Opens a project file that has already been extracted and verified. */
  openProject(path: string, validatePackage: boolean): Promise<void>;
  /** Renders the optional drawing PDF for the package in the app process. */
  createDrawingPdf(project: Project): Promise<Uint8Array | null>;
}

function newJobId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function tifCount(project: Project): number {
  return project.documents.filter((document) => document.kind === "tiff").length;
}

async function buildOptionalExports(
  project: Project,
  options: PackageOptions,
  host: PackageHost,
): Promise<PackageDataRequest[]> {
  if (
    !options.includeQuantityExports &&
    !options.includeDrawingPdf &&
    !options.includeLocalToolSets
  ) {
    return [];
  }
  const safe = safeArchiveBase(project.name.replace(/\.gridscalr$/i, "") || "Project", "Project");
  const additions: PackageDataRequest[] = [];
  if (options.includeQuantityExports) {
    const report = buildQuantityReport(project);
    additions.push({
      archivePath: `exports/${safe}-quantities.csv`,
      kind: "quantity-csv",
      dataBase64: bytesToBase64(new TextEncoder().encode(serializeQuantityCsv(report))),
    });
    const { exportQuantityWorkbook } = await import("../../report/xlsx");
    additions.push({
      archivePath: `exports/${safe}-quantities.xlsx`,
      kind: "quantity-xlsx",
      dataBase64: bytesToBase64(exportQuantityWorkbook(project, report)),
    });
    const { exportQuantityReportPdf } = await import("../../pdf/reportPdf");
    additions.push({
      archivePath: `exports/${safe}-quantities.pdf`,
      kind: "quantity-pdf",
      dataBase64: bytesToBase64(await exportQuantityReportPdf(report)),
    });
  }
  if (options.includeDrawingPdf) {
    const bytes = await host.createDrawingPdf(project);
    if (bytes) {
      additions.push({
        archivePath: `exports/${safe}-markups.pdf`,
        kind: "drawing-pdf",
        dataBase64: bytesToBase64(bytes),
      });
    }
  }
  additions.push(...(await buildToolSetExports(options)));
  return additions;
}

/** Creates a portable package for the open project. */
export async function packageProjectFlow(host: PackageHost): Promise<void> {
  const project = store.project;
  if (!project) return;
  if (!isTauri) {
    await messageDialog(t("package.title"), desktopOnlyMessage(), "info");
    return;
  }

  const options = await packageOptionsDialog(
    project.documents.length,
    tifCount(project),
    true,
    (selection) => estimatePackageBytes(project, selection, localToolSetBytes(selection)),
    localToolSetOptions().map((set) => ({
      id: set.id,
      name: set.name,
      count: set.toolCount,
      sizeBytes: set.sizeBytes,
      skippedTemplateRefs: set.skippedTemplateRefs,
    })),
  );
  if (!options) return;

  const knownBytes = estimatePackageBytes(project, options, localToolSetBytes(options));
  if (knownBytes > MAX_PACKAGE_TOTAL_BYTES) {
    await messageDialog(
      t("package.couldNotCreate"),
      describePackageFailure({
        kind: "tooLarge",
        requiredBytes: knownBytes,
        maxBytes: MAX_PACKAGE_TOTAL_BYTES,
      }),
      "warning",
    );
    return;
  }

  const suggested = suggestedPackageFileName(project);
  const chosenPath = await chooseSavePath(suggested, packageFilters());
  if (!chosenPath) return;
  const outputPath = chosenPath.toLowerCase().endsWith(".zip") ? chosenPath : `${chosenPath}.zip`;
  try {
    assertWritablePath(outputPath, protectedPathsFor(project));
  } catch (error) {
    await messageDialog(t("package.couldNotCreate"), describeError(error), "warning");
    return;
  }

  const missing = await missingSources(project, store.projectPath, options.includeSourceScans);
  if (missing.length) {
    await messageDialog(
      t("package.missingSourcesTitle"),
      t("package.missingSourcesMessage", {
        files: missing.map((file) => `• ${file.name} — ${file.path}`).join("\n"),
      }),
      "warning",
    );
    return;
  }

  const documentPaths = documentArchivePaths(project);
  const scanPaths = options.includeSourceScans
    ? sourceScanArchivePaths(project)
    : new Map<string, string>();
  const cacheArchivePaths = derivedCacheArchivePaths(project);
  const cachePaths = cacheSourcePaths(project, store.projectPath);
  const overrides: DocumentChecksumOverrides = {};
  let preparedExports: PackageDataRequest[] | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const projectJson = portableProjectJson(project, documentPaths, overrides, cacheArchivePaths);
    const request = {
      jobId: newJobId(),
      outputPath,
      projectFileName: suggestedProjectFileName(project),
      projectJson,
      projectSchema: SCHEMA_VERSION,
      appVersion: __APP_VERSION__,
      createdAt: new Date().toISOString(),
      documents: uniqueSourceRequests(
        prepareDocuments(project, documentPaths, overrides, store.projectPath),
      ),
      exports: [] as PackageDataRequest[],
      sourceScans: uniqueSourceRequests(
        prepareScans(project, scanPaths, overrides, store.projectPath),
      ),
      derivedCaches: uniqueSourceRequests(
        prepareDerivedCaches(project, cacheArchivePaths, cachePaths),
      ),
      protectedPaths: protectedPathsFor(project),
    };

    const outcome = await runPackageJob<PackageCreateResult>(
      t("package.phaseCreating"),
      async (report, isCancelled) => {
        if (!preparedExports) {
          report.phase(t("package.phasePreparing"));
          preparedExports = await buildOptionalExports(project, options, host);
        }
        if (isCancelled()) {
          const cancelled = new Error(t("package.cancelledError"));
          (cancelled as Error & { kind?: string }).kind = "cancelled";
          throw cancelled;
        }
        request.exports = preparedExports ?? [];
        report.phase(t("package.phaseWriting"));
        return createProjectPackage(request, (progress) => report.update(progress));
      },
      () => void cancelProjectPackage(request.jobId),
    );

    if (outcome.status === "ok") {
      toast(t("package.created", { path: basename(outputPath) }), "success");
      return;
    }
    if (outcome.status === "cancelled") {
      toast(t("package.cancelled"), "info");
      return;
    }
    if (outcome.error.kind === "checksumMismatch") {
      const useCurrent = await confirmDialog(
        t("package.checksumTitle"),
        checksumMessage(outcome.error.files),
        t("package.useCurrent"),
        {
          subtitle: t("dialogs.confirmSubtitle", {
            name: t("dialogs.multipleItems", { count: outcome.error.files.length }),
            context: t("dialogs.projectContext"),
          }),
        },
      );
      if (!useCurrent) {
        toast(t("package.cancelledRelink"), "info");
        return;
      }
      mapMismatchesToOverrides(documentPaths, scanPaths, outcome.error.files, overrides);
      continue;
    }
    await messageDialog(
      t("package.couldNotCreate"),
      describePackageFailure(outcome.error),
      "warning",
    );
    return;
  }
  await messageDialog(t("package.couldNotCreate"), t("package.checksumChanged"), "warning");
}

/** Opens a package from disk, verifies it, extracts it and opens the project. */
export async function openPackageFlow(host: PackageHost): Promise<void> {
  if (!isTauri) {
    await messageDialog(t("package.title"), desktopOnlyMessage(), "info");
    return;
  }
  const packagePath = await pickProjectPackage();
  if (!packagePath) return;

  let inspection: PackageInspection;
  try {
    inspection = await inspectProjectPackage(packagePath);
    parsePackageManifest(inspection.manifestJson);
  } catch (error) {
    const failure = normalizePackageFailure(error);
    await messageDialog(t("package.couldNotOpen"), describePackageFailure(failure), "warning");
    return;
  }

  if (!(await host.confirmDiscard())) {
    return;
  }

  let destination = inspection.destinationPath;
  let mode: "new" | "replace" | "reuse" | null = null;
  while (!mode) {
    const exists = await pathExists(destination);
    const choice = await packageDestinationDialog(
      inspection.projectName,
      destination,
      exists,
      inspection.uncompressedBytes,
    );
    if (!choice) return;
    if (choice === "choose") {
      const folder = await chooseDirectory();
      if (folder) destination = joinPath(folder, inspection.projectName);
      continue;
    }
    mode = choice === "extract" ? "new" : choice;
  }

  const job = {
    jobId: newJobId(),
    packagePath,
    destinationPath: destination,
    mode,
  };
  const outcome = await runPackageJob(
    t("package.phaseOpening"),
    (report) => extractProjectPackage(job, (progress) => report.update(progress)),
    () => void cancelProjectPackage(job.jobId),
  );

  if (outcome.status === "cancelled") {
    toast(t("package.openCancelled"), "info");
    return;
  }
  if (outcome.status === "error") {
    const failure = outcome.error;
    if (failure.kind === "checksumMismatch") {
      await messageDialog(
        t("package.checksumMismatchTitle"),
        t("package.damaged", {
          files: failure.files.map((file) => `• ${file.file}`).join("\n"),
        }),
        "warning",
      );
      return;
    }
    await messageDialog(t("package.couldNotOpen"), describePackageFailure(failure), "warning");
    return;
  }

  try {
    const manifest = parsePackageManifest(outcome.value.manifestJson);
    await host.openProject(outcome.value.projectPath, mode !== "reuse");
    const toolTexts = await packagedToolSetTexts(manifest, outcome.value.extractedTo);
    if (toolTexts.length) await promptForPackagedToolSets(toolTexts);
    toast(t("package.opened", { name: inspection.projectName }), "success");
  } catch (error) {
    await messageDialog(t("package.extractedNotOpened"), describeError(error), "warning");
  }
}

/** Opens the package options dialog for docs capture in the browser fallback. */
export function showPackageDialogPreview(project: Project): void {
  void packageOptionsDialog(project.documents.length, tifCount(project), false, (selection) =>
    estimatePackageBytes(project, selection),
  );
}
