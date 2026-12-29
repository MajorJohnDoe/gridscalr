import type { PDFDocumentProxy } from "pdfjs-dist";
import { t } from "../../../i18n";
import type { PickedPdf } from "../../../io/platform";
import { setPageCalibration } from "../../../model/calibration";
import type { ManualCalibration } from "../../../model/types";
import { store } from "../../../state/store";
import { clearPendingExcerpt, persistExcerptDocument } from "../io/managedStore";
import { sourcePdfBytes } from "../io/source";
import type { ExcerptSourcePage } from "../sourcePage";
import { openExcerptCropDialog } from "../ui/cropDialog";
import { deriveExcerptDocument } from "./excerpt";
import { pickedSourcePages, projectSourcePages } from "./sourcePages";
import type { ProjectDocumentSource } from "./sourcePages";

export interface ExcerptAddHost {
  sourceDocument(documentIndex: number): ProjectDocumentSource | null;
  pickDrawing(): Promise<PickedPdf | null>;
  openDocument(bytes: Uint8Array, name: string): Promise<PDFDocumentProxy | null>;
  checkpoint(label: string): Promise<void>;
  addDocumentToRenderer(documentId: string, proxy: PDFDocumentProxy, pageMap: number[]): void;
  afterPageShown(page: number): Promise<void>;
  notify(message: string, kind: "success" | "info" | "warning" | "error"): void;
}

function applyNewPageCalibration(documentId: string, calibration: ManualCalibration): void {
  const project = store.project;
  if (!project) return;
  const record = project.pages.find(
    (entry) => entry.documentId === documentId && entry.localPage === 1,
  );
  if (!record) return;
  store.mutate(
    (current) => {
      const target = current.pages.find((entry) => entry.id === record.id);
      if (target) setPageCalibration(current, target.id, calibration, {});
    },
    "change",
    { history: false, dirty: false },
  );
}

async function pickSourcePages(host: ExcerptAddHost): Promise<{
  pages: ExcerptSourcePage[];
  initialPageId: string;
  sourceName: string;
  close(): Promise<void>;
} | null> {
  const project = store.project;
  if (!project) return null;
  if (project.pages.length > 0) {
    const built = projectSourcePages(project, host, store.ui.page);
    if (built.pages.length) {
      return {
        pages: built.pages,
        initialPageId: built.initialPageId,
        sourceName: built.sourceName,
        close: async () => undefined,
      };
    }
  }
  const picked = await host.pickDrawing();
  if (!picked) return null;
  const pdfBytes = await sourcePdfBytes(picked.bytes);
  const proxy = await host.openDocument(pdfBytes, picked.name);
  if (!proxy) return null;
  const pages = pickedSourcePages(proxy, pdfBytes, picked.name);
  if (!pages.length) {
    await proxy.loadingTask.destroy().catch(() => undefined);
    throw new Error(t("pageExcerpt.invalidSource"));
  }
  return {
    pages,
    initialPageId: pages[0].id,
    sourceName: picked.name,
    close: async () => {
      try {
        await proxy.loadingTask.destroy();
      } catch {
        // The proxy may already be closed.
      }
    },
  };
}

/** Adds a new page made from a crop of an existing project page or a picked drawing. */
export async function runAddPageExcerpt(host: ExcerptAddHost): Promise<void> {
  if (store.readOnly) return;
  const project = store.project;
  if (!project) return;
  const source = await pickSourcePages(host);
  if (!source) return;
  try {
    const selection = await openExcerptCropDialog({
      mode: "add",
      sourceName: source.sourceName,
      pages: source.pages,
      initialPageId: source.initialPageId,
    });
    if (!selection) return;
    const selected = source.pages.find((page) => page.id === selection.pageId) ?? source.pages[0];
    const derived = await deriveExcerptDocument({
      sourceName: selected.sourceName ?? source.sourceName,
      sourceBytes: await selected.loadBytes(),
      sourcePage: selected.pageNumber,
      crop: selection.crop,
      paper: selection.paper,
      orientation: selection.orientation,
      pointsPerMeter: selected.pointsPerMeter,
    });
    const pdf = await host.openDocument(derived.bytes, derived.documentRef.name);
    if (!pdf) throw new Error(t("pageExcerpt.openDerivedFailed"));
    let attached = false;
    try {
      await persistExcerptDocument(project, store.projectPath, derived.documentRef, derived.bytes);
      const startPage = project.pages.length + 1;
      await host.checkpoint(
        t("sessionRecovery.checkpoint.addExcerpt", { name: derived.documentRef.name }),
      );
      store.addDocument(derived.documentRef);
      attached = true;
      if (derived.calibration) {
        applyNewPageCalibration(derived.documentRef.id, derived.calibration);
      }
      host.addDocumentToRenderer(derived.documentRef.id, pdf, [1]);
      store.setPage(startPage);
      await host.afterPageShown(startPage);
    } catch (error) {
      if (!attached) {
        clearPendingExcerpt(derived.documentRef.id);
        await pdf.loadingTask.destroy().catch(() => undefined);
      }
      throw error;
    }
    host.notify(
      derived.calibration
        ? t("pageExcerpt.added", { name: derived.documentRef.name })
        : t("pageExcerpt.addedNotToScale", { name: derived.documentRef.name }),
      derived.calibration ? "success" : "warning",
    );
  } finally {
    await source.close();
  }
}
