import type { PDFDocumentProxy } from "pdfjs-dist";
import { t } from "../../../i18n";
import type { PickedPdf } from "../../../io/platform";
import { createProject } from "../../../model/layers";
import { normalizeProjectName } from "../../../model/projectName";
import type { Project } from "../../../model/types";
import {
  clearPendingExcerpt,
  persistExcerptDocument,
  retainPendingExcerpts,
} from "../io/managedStore";
import { sourcePdfBytes } from "../io/source";
import { sourceStem } from "../model/document";
import { openExcerptCropDialog } from "../ui/cropDialog";
import { deriveExcerptDocument } from "./excerpt";
import { pickedSourcePages } from "./sourcePages";

export interface ExcerptProjectHost {
  pickDrawing(): Promise<PickedPdf | null>;
  openDocument(bytes: Uint8Array, name: string): Promise<PDFDocumentProxy | null>;
  confirmReplace(message: string): Promise<boolean>;
  discardRecovery(): Promise<void> | void;
  resetProject(): Promise<void>;
  installProject(project: Project, pdf: PDFDocumentProxy): Promise<void>;
  notify(message: string, kind: "success" | "info" | "warning" | "error"): void;
}

/** Creates a new project whose first page is a crop of a picked PDF/TIF. */
export async function runNewProjectExcerpt(host: ExcerptProjectHost): Promise<void> {
  const picked = await host.pickDrawing();
  if (!picked) return;
  const pdfBytes = await sourcePdfBytes(picked.bytes);
  const sourceProxy = await host.openDocument(pdfBytes, picked.name);
  if (!sourceProxy) return;
  try {
    const pages = pickedSourcePages(sourceProxy, pdfBytes, picked.name);
    if (!pages.length) throw new Error(t("pageExcerpt.invalidSource"));
    const selection = await openExcerptCropDialog({
      mode: "new",
      sourceName: picked.name,
      pages,
      initialPageId: pages[0].id,
    });
    if (!selection) return;
    const selected = pages.find((page) => page.id === selection.pageId) ?? pages[0];
    const derived = await deriveExcerptDocument({
      sourceName: picked.name,
      sourceBytes: await selected.loadBytes(),
      sourcePage: selected.pageNumber,
      crop: selection.crop,
      paper: selection.paper,
      orientation: selection.orientation,
    });
    const pdf = await host.openDocument(derived.bytes, derived.documentRef.name);
    if (!pdf) throw new Error(t("pageExcerpt.openDerivedFailed"));
    let installed = false;
    try {
      if (!(await host.confirmReplace(t("app.newProjectReplace")))) return;
      const project = createProject(derived.documentRef);
      project.name = normalizeProjectName(sourceStem(picked.name), project.name);
      if (derived.calibration) {
        const record = project.pages[0];
        if (record) record.state = { ...record.state, calibration: derived.calibration };
      }
      await host.discardRecovery();
      await host.resetProject();
      await persistExcerptDocument(project, null, derived.documentRef, derived.bytes);
      await host.installProject(project, pdf);
      retainPendingExcerpts(project);
      installed = true;
      host.notify(
        derived.calibration
          ? t("pageExcerpt.created", { name: project.name })
          : t("pageExcerpt.createdNotToScale", { name: project.name }),
        derived.calibration ? "success" : "warning",
      );
    } finally {
      if (!installed) {
        clearPendingExcerpt(derived.documentRef.id);
        await pdf.loadingTask.destroy().catch(() => undefined);
      }
    }
  } finally {
    try {
      await sourceProxy.loadingTask.destroy();
    } catch {
      // The source proxy may already be closed.
    }
  }
}
