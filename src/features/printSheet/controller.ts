import { bytesToBase64 } from "../../io/base64";
import { isTauri } from "../../io/platform";
import { describeError } from "../../io/platformError";
import { drawingPdfFileName, type DrawingExportOptions } from "../../model/export";
import type { Project } from "../../model/types";
import { buildDrawingPdfBytes, isEncryptedExportError } from "../../pdf/drawingExport";
import type { PdfRenderer } from "../../pdf/pdfRenderer";
import { store } from "../../state/store";
import { messageDialog } from "../../ui/dialogs";
import { toast } from "../../ui/toast";
import { t } from "../../i18n";
import { printSheet } from "./ipc";
import { normalizePrintOutcome } from "./model";
import { showPrintOutcome } from "./ui";

export interface PrintSheetHost {
  renderer: PdfRenderer | null;
  /** The shared drawing-export dialog, including its interactive crop step. */
  chooseDrawingExport(project: Project): Promise<DrawingExportOptions | null>;
}

/**
 * Runs the same drawing export as File -> Export -> Drawing PDF, then hands the
 * bytes to the OS PDF reader, which owns the print dialog. No printer, copy
 * count or scale is chosen here; the guide explains the reader's 100 % setting.
 *
 * `DrawingExportOptions` has no paper-size field, so the sheet keeps the
 * source page size and the printed scale is the reader's at 100 % — the app
 * never claims to guarantee a physical scale (see `src/model/export.ts`).
 */
export async function printSheetFlow(host: PrintSheetHost): Promise<void> {
  if (!isTauri) {
    toast(t("print.desktopOnly"), "warning");
    return;
  }
  const project = store.project;
  if (!project) return;
  if (!project.pages.length) {
    toast(t("export.noPages"), "warning");
    return;
  }
  try {
    const options = await host.chooseDrawingExport(project);
    if (!options) return;
    const bytes = await buildDrawingPdfBytes(project, host.renderer, options);
    const outcome = normalizePrintOutcome(
      await printSheet({
        fileName: drawingPdfFileName(project.name),
        pdfBase64: bytesToBase64(bytes),
      }),
    );
    if (!outcome) throw new Error(t("print.invalidOutcome"));
    showPrintOutcome(outcome);
  } catch (error) {
    if (isEncryptedExportError(error)) {
      await messageDialog(
        t("export.cannotExportTitle"),
        t("export.cannotExportEncrypted"),
        "warning",
      );
      return;
    }
    await messageDialog(t("print.failedTitle"), describeError(error), "warning");
  }
}
