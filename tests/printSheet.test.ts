import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultLayers, createProject, defaultDocument } from "../src/model/layers";
import { defaultDrawingExportOptions } from "../src/model/export";
import { withTestPageIds } from "./helpers/pages";
import type * as Platform from "../src/io/platform";
import type * as DrawingExport from "../src/pdf/drawingExport";

const { printSheet, dialogs, toasts, exportPdf } = vi.hoisted(() => ({
  printSheet: vi.fn(),
  dialogs: [] as string[],
  toasts: [] as string[],
  exportPdf: vi.fn(async () => new Uint8Array([1, 2, 3])),
}));

vi.mock("../src/io/platform", async (importOriginal) => {
  const actual = await importOriginal<typeof Platform>();
  return { ...actual, isTauri: true };
});
vi.mock("../src/features/printSheet/ipc", () => ({
  printSheet: (...args: unknown[]) => printSheet(...args),
}));
vi.mock("../src/pdf/drawingExport", async (importOriginal) => {
  const actual = await importOriginal<typeof DrawingExport>();
  return { ...actual, buildDrawingPdfBytes: exportPdf };
});
vi.mock("../src/ui/dialogs", () => ({
  messageDialog: vi.fn(async (_title: string, message: string) => {
    dialogs.push(message);
  }),
}));
vi.mock("../src/ui/toast", () => ({
  toast: vi.fn((message: string) => {
    toasts.push(message);
  }),
}));

import { printSheetFlow } from "../src/features/printSheet";
import { normalizePrintOutcome, printOutcomeMessage } from "../src/features/printSheet";
import { store } from "../src/state/store";
import { t } from "../src/i18n";

function project() {
  return withTestPageIds(
    createProject({ ...defaultDocument("Export.pdf", 2), pageCount: 2 }, createDefaultLayers()),
  );
}

function host(projectValue = project()) {
  return {
    renderer: {} as never,
    chooseDrawingExport: vi.fn(async () => defaultDrawingExportOptions(projectValue, 1)),
  };
}

describe("print sheet model", () => {
  it("accepts only a complete structured outcome", () => {
    expect(normalizePrintOutcome({ status: "opened", detail: "open" })).toEqual({
      status: "opened",
      detail: "open",
    });
    expect(normalizePrintOutcome({ status: "opened" })?.detail).toBe("");
    expect(normalizePrintOutcome({ status: "printed", detail: "" })).toBeNull();
    expect(normalizePrintOutcome(null)).toBeNull();
  });

  it("names 100 % on success and the missing reader on failure", () => {
    const opened = printOutcomeMessage({ status: "opened", detail: "open" });
    expect(opened.kind).toBe("success");
    expect(opened.message).toContain("100 %");

    const missing = printOutcomeMessage({ status: "no_handler", detail: "" });
    expect(missing.kind).toBe("warning");
    expect(missing.message).toContain("PDF reader");

    const failed = printOutcomeMessage({ status: "failed", detail: "permission denied" });
    expect(failed.kind).toBe("warning");
    expect(failed.message).toContain("permission denied");
  });
});

describe("print sheet flow", () => {
  beforeEach(() => {
    printSheet.mockReset();
    exportPdf.mockClear();
    dialogs.length = 0;
    toasts.length = 0;
  });

  it("hands the shared drawing PDF to the print command", async () => {
    const value = project();
    store.setProject(value, null);
    printSheet.mockResolvedValue({ status: "opened", detail: "open" });
    const choose = host(value);
    await printSheetFlow(choose);

    expect(choose.chooseDrawingExport).toHaveBeenCalledWith(value);
    expect(exportPdf).toHaveBeenCalledWith(value, expect.anything(), expect.anything());
    expect(printSheet).toHaveBeenCalledWith({
      fileName: "Export-markups.pdf",
      pdfBase64: "AQID",
    });
    expect(toasts).toEqual([t("print.opened")]);
    expect(dialogs).toEqual([]);
  });

  it("cancels without printing when the export dialog is dismissed", async () => {
    const value = project();
    store.setProject(value, null);
    await printSheetFlow({ renderer: null, chooseDrawingExport: async () => null });
    expect(printSheet).not.toHaveBeenCalled();
    expect(toasts).toEqual([]);
    expect(dialogs).toEqual([]);
  });

  it("shows the localized missing-reader message", async () => {
    const value = project();
    store.setProject(value, null);
    printSheet.mockResolvedValue({ status: "no_handler", detail: "" });
    await printSheetFlow(host(value));
    expect(dialogs).toEqual([t("print.noHandler")]);
    expect(toasts).toEqual([]);
  });

  it("rejects an unexpected command reply instead of showing success", async () => {
    const value = project();
    store.setProject(value, null);
    printSheet.mockResolvedValue({ status: "unknown" });
    await printSheetFlow(host(value));
    expect(dialogs).toEqual([t("print.invalidOutcome")]);
    expect(toasts).toEqual([]);
  });

  it("warns instead of printing when the project has no pages", async () => {
    store.setProject(createProject(null), null);
    const choose = host();
    await printSheetFlow(choose);
    expect(choose.chooseDrawingExport).not.toHaveBeenCalled();
    expect(printSheet).not.toHaveBeenCalled();
    expect(toasts).toEqual([t("export.noPages")]);
  });
});
