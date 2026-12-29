// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  clearAllPendingExcerpts,
  paperAspect,
  paperSizePt,
  pendingExcerptBytes,
  runAddPageExcerpt,
  runNewProjectExcerpt,
  retainPendingExcerpts,
  type ExcerptAddHost,
  type ExcerptCropSelection,
  type ExcerptProjectHost,
} from "../src/features/pageExcerpt";
import { t } from "../src/i18n";
import { sha256Hex } from "../src/io/platform";
import { createManualCalibration, MANUAL_SCALE_POINTS_PER_METER } from "../src/model/calibration";
import { largestCenteredCrop } from "../src/features/pageExcerpt/model/crop";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { withTestPageIds } from "./helpers/pages";

const mocks = vi.hoisted(() => ({
  openExcerptCropDialog: vi.fn(),
}));

vi.mock("../src/features/pageExcerpt/ui/cropDialog", () => ({
  openExcerptCropDialog: mocks.openExcerptCropDialog,
}));

const SOURCE_PAGE_WIDTH = 1190.55;
const SOURCE_PAGE_HEIGHT = 841.89;

function fakePdf(numPages = 1): PDFDocumentProxy {
  return {
    numPages,
    loadingTask: { destroy: vi.fn(async () => undefined) },
  } as unknown as PDFDocumentProxy;
}

async function fixturePdf(): Promise<Uint8Array> {
  return new Uint8Array(await readFile("fixtures/industrial-plan.pdf"));
}

function selectionFor(
  pageId: string,
  paper: "A4" | "A3" | "A2",
  orientation: "portrait" | "landscape",
): ExcerptCropSelection {
  const target = paperSizePt(paper, orientation);
  const crop = largestCenteredCrop(
    SOURCE_PAGE_WIDTH,
    SOURCE_PAGE_HEIGHT,
    paperAspect(paper, orientation),
  );
  return {
    pageId,
    crop,
    paper,
    orientation,
    targetWidth: target.width,
    targetHeight: target.height,
  };
}

function resetStore(): void {
  store.closeProject();
  clearAllPendingExcerpts();
  vi.clearAllMocks();
}

beforeEach(resetStore);

describe("Skapa från markering add-page flow", () => {
  it("appends a derived page from the current project page with derived scale and pending bytes", async () => {
    const sourceBytes = await fixturePdf();
    const sourceCopy = sourceBytes.slice();
    const sourceDocument = defaultDocument("Plan.pdf", 3);
    sourceDocument.path = "/drawings/Plan.pdf";
    sourceDocument.relativePath = "Plan.pdf";
    sourceDocument.sha256 = "a".repeat(64);
    sourceDocument.sizeBytes = sourceBytes.byteLength;
    const project = withTestPageIds(createProject(sourceDocument));
    const calibration = createManualCalibration(50);
    project.pages[1].state = { calibration };
    store.setProject(project, null, false);
    store.setPage(2);

    const selection = selectionFor("page_2", "A4", "landscape");
    const target = paperSizePt("A4", "landscape");
    mocks.openExcerptCropDialog.mockResolvedValue(selection);

    const derivedPdf = fakePdf(1);
    const openDocument = vi.fn(async () => derivedPdf);
    const checkpointStates: number[] = [];
    const host: ExcerptAddHost = {
      sourceDocument: vi.fn(() => ({
        proxy: fakePdf(3),
        loadBytes: async () => sourceBytes,
      })),
      pickDrawing: vi.fn(async () => null),
      openDocument,
      checkpoint: vi.fn(async () => {
        checkpointStates.push(store.project?.pages.length ?? -1);
      }),
      addDocumentToRenderer: vi.fn(),
      afterPageShown: vi.fn(async () => undefined),
      notify: vi.fn(),
    };

    await runAddPageExcerpt(host);

    expect(host.sourceDocument).toHaveBeenCalledWith(0);
    expect(host.pickDrawing).not.toHaveBeenCalled();
    expect(mocks.openExcerptCropDialog).toHaveBeenCalledTimes(1);
    const dialogOptions = mocks.openExcerptCropDialog.mock.calls[0][0];
    expect(dialogOptions.mode).toBe("add");
    expect(dialogOptions.sourceName).toBe("Plan.pdf");
    expect(dialogOptions.initialPageId).toBe("page_2");
    expect(dialogOptions.pages).toHaveLength(3);
    expect(dialogOptions.pages[1].pointsPerMeter).toBeCloseTo(calibration.pointsPerMeter, 9);
    expect(dialogOptions.pages[0].label).toBeTruthy();

    expect(checkpointStates).toEqual([3]);
    expect(host.checkpoint).toHaveBeenCalledWith(
      t("sessionRecovery.checkpoint.addExcerpt", { name: "Plan – A4.pdf" }),
    );
    expect(openDocument).toHaveBeenCalledTimes(1);
    const [derivedBytes, derivedName] = openDocument.mock.calls[0] as unknown as [
      Uint8Array,
      string,
    ];
    expect(derivedName).toBe("Plan – A4.pdf");
    expect(derivedBytes.byteLength).toBeGreaterThan(100);

    expect(store.project!.documents).toHaveLength(2);
    expect(store.project!.pages).toHaveLength(4);
    const documentRef = store.project!.documents[1];
    expect(documentRef.kind).toBe("pdf");
    expect(documentRef.name).toBe("Plan – A4.pdf");
    expect(documentRef.storage).toBe("reference");
    expect(documentRef.path).toBeNull();
    expect(documentRef.relativePath).toBeNull();
    expect(documentRef.sha256).toBe(await sha256Hex(derivedBytes));
    expect(documentRef.sizeBytes).toBe(derivedBytes.byteLength);
    const newPage = store.project!.pages[3];
    expect(newPage.documentId).toBe(documentRef.id);
    expect(newPage.localPage).toBe(1);
    expect(newPage.id).not.toBe("");
    expect(newPage.state.calibration?.source).toBe("manual");
    const expectedRatio = calibration.ratio * (selection.crop.width / target.width);
    if (newPage.state.calibration?.source === "manual") {
      expect(newPage.state.calibration.ratio).toBeCloseTo(expectedRatio, 6);
      expect(newPage.state.calibration.pointsPerMeter).toBeCloseTo(
        MANUAL_SCALE_POINTS_PER_METER / expectedRatio,
        6,
      );
    }
    expect(host.addDocumentToRenderer).toHaveBeenCalledWith(documentRef.id, derivedPdf, [1]);
    expect(store.ui.page).toBe(4);
    expect(host.afterPageShown).toHaveBeenCalledWith(4);
    expect(host.notify).toHaveBeenCalledWith(
      t("pageExcerpt.added", { name: "Plan – A4.pdf" }),
      "success",
    );
    expect(pendingExcerptBytes(documentRef.id)).toEqual(derivedBytes);
    expect(derivedPdf.loadingTask.destroy).not.toHaveBeenCalled();

    const original = store.project!.documents[0];
    expect(original.path).toBe("/drawings/Plan.pdf");
    expect(original.sha256).toBe("a".repeat(64));
    expect(sourceBytes).toEqual(sourceCopy);
    expect(store.project!.pages[1].state.calibration?.pointsPerMeter).toBeCloseTo(
      calibration.pointsPerMeter,
      9,
    );
  });

  it("picks a drawing first for an empty project, closes the source proxy and stays not to scale", async () => {
    const sourceBytes = await fixturePdf();
    const project = createProject(null);
    store.setProject(project, null, false);
    mocks.openExcerptCropDialog.mockResolvedValue(selectionFor("picked:1", "A3", "landscape"));

    const sourceProxy = fakePdf(3);
    const derivedProxy = fakePdf(1);
    const openDocument = vi
      .fn()
      .mockResolvedValueOnce(sourceProxy)
      .mockResolvedValueOnce(derivedProxy);
    const host: ExcerptAddHost = {
      sourceDocument: vi.fn(() => null),
      pickDrawing: vi.fn(async () => ({ name: "Picked.pdf", path: null, bytes: sourceBytes })),
      openDocument,
      checkpoint: vi.fn(async () => undefined),
      addDocumentToRenderer: vi.fn(),
      afterPageShown: vi.fn(async () => undefined),
      notify: vi.fn(),
    };

    await runAddPageExcerpt(host);

    expect(host.pickDrawing).toHaveBeenCalledTimes(1);
    expect(openDocument).toHaveBeenCalledTimes(2);
    const dialogOptions = mocks.openExcerptCropDialog.mock.calls[0][0];
    expect(dialogOptions.mode).toBe("add");
    expect(dialogOptions.sourceName).toBe("Picked.pdf");
    expect(dialogOptions.pages).toHaveLength(3);
    expect(dialogOptions.pages[0].id).toBe("picked:1");
    expect(dialogOptions.initialPageId).toBe("picked:1");
    expect(dialogOptions.pages[0].label).toBe(t("pageExcerpt.sourcePageOption", { page: 1 }));
    expect(store.project!.documents).toHaveLength(1);
    expect(store.project!.pages).toHaveLength(1);
    const documentRef = store.project!.documents[0];
    expect(documentRef.name).toBe("Picked – A3.pdf");
    expect(store.project!.pages[0].state.calibration).toBeUndefined();
    expect(host.notify).toHaveBeenCalledWith(
      t("pageExcerpt.addedNotToScale", { name: "Picked – A3.pdf" }),
      "warning",
    );
    expect(sourceProxy.loadingTask.destroy).toHaveBeenCalledTimes(1);
    expect(derivedProxy.loadingTask.destroy).not.toHaveBeenCalled();
    expect(pendingExcerptBytes(documentRef.id)).not.toBeNull();
  });

  it("does nothing in read-only projects or when the drawing picker is cancelled", async () => {
    const document = defaultDocument("Plan.pdf", 1);
    const project = createProject(document);
    store.setProject(project, null, false);
    store.setReadOnly(true);
    const host: ExcerptAddHost = {
      sourceDocument: vi.fn(() => null),
      pickDrawing: vi.fn(async () => null),
      openDocument: vi.fn(async () => null),
      checkpoint: vi.fn(async () => undefined),
      addDocumentToRenderer: vi.fn(),
      afterPageShown: vi.fn(async () => undefined),
      notify: vi.fn(),
    };
    await runAddPageExcerpt(host);
    expect(host.pickDrawing).not.toHaveBeenCalled();
    expect(mocks.openExcerptCropDialog).not.toHaveBeenCalled();

    store.setReadOnly(false);
    store.closeProject();
    store.setProject(createProject(null), null, false);
    await runAddPageExcerpt(host);
    expect(host.pickDrawing).toHaveBeenCalledTimes(1);
    expect(mocks.openExcerptCropDialog).not.toHaveBeenCalled();
    expect(store.project!.documents).toHaveLength(0);
  });
});

describe("Skapa från markering new-project flow", () => {
  function newProjectHost(
    sourceBytes: Uint8Array,
    options: {
      name?: string;
      confirm?: boolean;
      sourceProxy?: PDFDocumentProxy;
      derivedProxy?: PDFDocumentProxy;
    } = {},
  ) {
    const sourceProxy = options.sourceProxy ?? fakePdf(3);
    const derivedProxy = options.derivedProxy ?? fakePdf(1);
    const openDocument = vi
      .fn()
      .mockResolvedValueOnce(sourceProxy)
      .mockResolvedValueOnce(derivedProxy);
    let installed: { project: Project; pdf: PDFDocumentProxy; pending: Uint8Array | null } | null =
      null;
    const host: ExcerptProjectHost = {
      pickDrawing: vi.fn(async () => ({
        name: options.name ?? "Plan.pdf",
        path: null,
        bytes: sourceBytes,
      })),
      openDocument,
      confirmReplace: vi.fn(async () => options.confirm ?? true),
      discardRecovery: vi.fn(async () => undefined),
      resetProject: vi.fn(async () => {
        retainPendingExcerpts(null);
      }),
      installProject: vi.fn(async (project, pdf) => {
        installed = {
          project,
          pdf,
          pending: pendingExcerptBytes(project.documents[0].id),
        };
        store.setProject(project, null, true);
      }),
      notify: vi.fn(),
    };
    return { host, openDocument, sourceProxy, derivedProxy, installed: () => installed };
  }

  it("creates a project whose first page is the excerpt, with no full source page", async () => {
    const sourceBytes = await fixturePdf();
    const sourceCopy = sourceBytes.slice();
    mocks.openExcerptCropDialog.mockResolvedValue(selectionFor("picked:1", "A3", "landscape"));
    const fake = newProjectHost(sourceBytes);

    await runNewProjectExcerpt(fake.host);

    expect(mocks.openExcerptCropDialog).toHaveBeenCalledTimes(1);
    const options = mocks.openExcerptCropDialog.mock.calls[0][0];
    expect(options.mode).toBe("new");
    expect(options.sourceName).toBe("Plan.pdf");
    expect(options.pages).toHaveLength(3);
    expect(options.initialPageId).toBe("picked:1");
    expect(fake.host.confirmReplace).toHaveBeenCalledWith(t("app.newProjectReplace"));
    expect(fake.host.discardRecovery).toHaveBeenCalledTimes(1);
    expect(fake.host.resetProject).toHaveBeenCalledTimes(1);
    expect(fake.host.installProject).toHaveBeenCalledTimes(1);
    const installed = fake.installed()!;
    expect(installed).not.toBeNull();
    expect(installed.project.name).toBe("Plan");
    expect(installed.project.documents).toHaveLength(1);
    expect(installed.project.pages).toHaveLength(1);
    expect(installed.project.documents[0].name).toBe("Plan – A3.pdf");
    expect(installed.project.documents[0].kind).toBe("pdf");
    expect(installed.project.documents[0].storage).toBe("reference");
    expect(installed.project.pages[0].localPage).toBe(1);
    expect(installed.project.pages[0].documentId).toBe(installed.project.documents[0].id);
    expect(installed.project.pages[0].state.calibration).toBeUndefined();
    expect(installed.pending).not.toBeNull();
    expect(installed.pdf).toBe(fake.derivedProxy);
    expect(fake.openDocument).toHaveBeenCalledTimes(2);
    const [derivedBytes, derivedName] = fake.openDocument.mock.calls[1] as unknown as [
      Uint8Array,
      string,
    ];
    expect(derivedName).toBe("Plan – A3.pdf");
    expect(derivedBytes.byteLength).toBeGreaterThan(100);
    expect(installed.pending).toEqual(derivedBytes);
    expect(fake.sourceProxy.loadingTask.destroy).toHaveBeenCalledTimes(1);
    expect(fake.derivedProxy.loadingTask.destroy).not.toHaveBeenCalled();
    expect(fake.host.notify).toHaveBeenCalledWith(
      t("pageExcerpt.createdNotToScale", { name: "Plan" }),
      "warning",
    );
    expect(sourceBytes).toEqual(sourceCopy);
  });

  it("keeps the open project when replacement is declined and cleans up proxies", async () => {
    const sourceBytes = await fixturePdf();
    mocks.openExcerptCropDialog.mockResolvedValue(selectionFor("picked:1", "A4", "landscape"));
    const fake = newProjectHost(sourceBytes, { confirm: false });
    const existing = createProject(defaultDocument("Existing.pdf", 1));
    store.setProject(existing, null, false);

    await runNewProjectExcerpt(fake.host);

    expect(fake.host.confirmReplace).toHaveBeenCalledTimes(1);
    expect(fake.host.resetProject).not.toHaveBeenCalled();
    expect(fake.host.installProject).not.toHaveBeenCalled();
    expect(fake.host.discardRecovery).not.toHaveBeenCalled();
    expect(fake.sourceProxy.loadingTask.destroy).toHaveBeenCalledTimes(1);
    expect(fake.derivedProxy.loadingTask.destroy).toHaveBeenCalledTimes(1);
    expect(fake.host.notify).not.toHaveBeenCalled();
    expect(store.project).toBe(existing);
  });

  it("converts a picked TIF before opening the source and never touches the scan", async () => {
    const tif = new Uint8Array(await readFile("fixtures/tiff/rgb8-deflate.tif"));
    const tifCopy = tif.slice();
    mocks.openExcerptCropDialog.mockResolvedValue({
      pageId: "picked:1",
      crop: { x: 0, y: 0, width: 100, height: 70.7 },
      paper: "A4",
      orientation: "landscape",
      targetWidth: paperSizePt("A4", "landscape").width,
      targetHeight: paperSizePt("A4", "landscape").height,
    });
    const fake = newProjectHost(tif, { name: "Scan.tif" });

    await runNewProjectExcerpt(fake.host);

    expect(fake.openDocument).toHaveBeenCalledTimes(2);
    const [sourcePdfBytes, sourceName] = fake.openDocument.mock.calls[0] as unknown as [
      Uint8Array,
      string,
    ];
    expect(sourceName).toBe("Scan.tif");
    expect(new TextDecoder().decode(sourcePdfBytes.slice(0, 5))).toBe("%PDF-");
    expect(sourcePdfBytes).not.toBe(tif);
    expect(fake.host.installProject).toHaveBeenCalledTimes(1);
    expect(fake.installed()!.project.name).toBe("Scan");
    expect(fake.installed()!.pending).not.toBeNull();
    expect(tif).toEqual(tifCopy);
  });
});
