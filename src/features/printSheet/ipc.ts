import { invoke } from "@tauri-apps/api/core";
import type { PrintOutcome, PrintSheetRequest } from "./model";

/** Writes the drawing PDF to the app cache and opens the PDF reader. */
export function printSheet(request: PrintSheetRequest): Promise<PrintOutcome> {
  return invoke<PrintOutcome>("print_sheet", {
    fileName: request.fileName,
    pdfBase64: request.pdfBase64,
  });
}
