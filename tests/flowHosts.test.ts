// @vitest-environment jsdom
import type { PDFDocumentProxy } from "pdfjs-dist";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/ui/dialogs", () => ({
  confirmDialog: vi.fn(async () => true),
  messageDialog: vi.fn(async () => undefined),
  showModal: vi.fn(async () => "open"),
}));

vi.mock("../src/features/sessionRecovery", () => ({
  recordStructuralCheckpoint: vi.fn(async () => undefined),
}));

import { createFlowHosts, type FlowHostPorts } from "../src/app/flowHosts";
import { createProject, defaultDocument } from "../src/model/layers";
import {
  documentPageOrder,
  pageOrderSignature,
  type DocumentPageOrderEntry,
} from "../src/model/pages";
import { store } from "../src/state/store";
import { showModal } from "../src/ui/dialogs";
import { withTestPageIds } from "./helpers/pages";

/**
 * Issue #151: the flow host factories moved out of App.ts unchanged. These
 * tests pin the delegation so the extraction cannot silently rewire a host
 * to a different App surface.
 */

function fakePorts() {
  const canvas = { fitPage: vi.fn(), focusItem: vi.fn(), invalidate: vi.fn() };
  const search = { close: vi.fn() };
  const reference = {
    close: vi.fn(async () => undefined),
    splitView: { setOpen: vi.fn() },
  };
  const session = {
    confirmUnsavedChanges: vi.fn(async () => true),
    openPdfFlow: vi.fn(async () => undefined),
    saveProjectCopyOf: vi.fn(async () => true),
  };
  const sourceStorage = {
    recommendImport: vi.fn(async () => true),
    applyImportChoice: vi.fn(async () => undefined),
    relink: vi.fn(async () => undefined),
    copyIntoProject: vi.fn(async () => true),
  };
  const thumbnails = { clear: vi.fn(), destroy: vi.fn() };
  let renderer: { busy: boolean; removeDocument: ReturnType<typeof vi.fn> } | null = null;
  const ports: FlowHostPorts = {
    renderer: () => renderer as never,
    thumbnails: () => thumbnails as never,
    canvas: () => canvas,
    search: () => search,
    reference: () => reference as never,
    session: () => session,
    sourceStorage: () => sourceStorage,
    resetPageSizes: vi.fn(),
    enqueuePageSize: vi.fn(async () => undefined),
    installDocuments: vi.fn(async () => undefined),
    renderAll: vi.fn(),
    destroyRenderer: vi.fn(async () => undefined),
  };
  return {
    ports,
    canvas,
    search,
    reference,
    session,
    sourceStorage,
    thumbnails,
    setRenderer: (value: typeof renderer) => {
      renderer = value;
    },
  };
}

interface FakeSyncRenderer {
  busy: boolean;
  removeDocument: ReturnType<typeof vi.fn>;
  documents: PDFDocumentProxy[];
  pageMaps: number[][];
  pageOrder: DocumentPageOrderEntry[] | null;
  readonly appliedPageOrder: string;
  readonly documentCount: number;
  addDocument(document: PDFDocumentProxy, pageMap?: number[]): void;
  detachDocument(index: number): { document: PDFDocumentProxy; pageMap: number[] } | null;
  setPageMaps(maps: number[][]): void;
  setPageOrder(order: DocumentPageOrderEntry[] | null): void;
}

/** Minimal renderer stand-in for the undo reconcile path, as in rendererDocuments.test.ts. */
function fakeSyncRenderer(initialOrder: DocumentPageOrderEntry[] | null): FakeSyncRenderer {
  const documents = [
    {
      id: "doc",
      numPages: 3,
      loadingTask: { destroy: vi.fn(() => Promise.resolve()) },
    } as unknown as PDFDocumentProxy,
  ];
  const pageMaps: number[][] = [[1, 2, 3]];
  let pageOrder = initialOrder;
  return {
    busy: false,
    removeDocument: vi.fn(),
    documents,
    pageMaps,
    get pageOrder() {
      return pageOrder;
    },
    get appliedPageOrder() {
      return pageOrderSignature(pageOrder);
    },
    get documentCount() {
      return documents.length;
    },
    addDocument(document: PDFDocumentProxy, pageMap?: number[]) {
      documents.push(document);
      pageMaps.push(pageMap ? [...pageMap] : [1]);
    },
    detachDocument(index: number) {
      if (index < 0 || index >= documents.length) return null;
      const [document] = documents.splice(index, 1);
      const [pageMap] = pageMaps.splice(index, 1);
      return { document, pageMap };
    },
    setPageMaps(maps: number[][]) {
      pageMaps.splice(0, pageMaps.length, ...maps.map((map) => [...map]));
    },
    setPageOrder(order: DocumentPageOrderEntry[] | null) {
      pageOrder = order;
    },
  } as unknown as FakeSyncRenderer;
}

describe("createFlowHosts", () => {
  it("delegates the page flow host to the App surfaces", async () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    const host = hosts.pageFlowHost();
    const item = { id: "item-1" } as never;
    host.fitPage();
    host.focusItem(item);
    host.invalidate();
    host.closeSearch();
    await host.closeReference();
    host.closeSplitView();
    await host.destroyRenderer();
    expect(fake.canvas.fitPage).toHaveBeenCalledTimes(1);
    expect(fake.canvas.focusItem).toHaveBeenCalledWith(item);
    expect(fake.search.close).toHaveBeenCalledTimes(1);
    expect(fake.reference.close).toHaveBeenCalledWith(false);
    expect(fake.reference.splitView.setOpen).toHaveBeenCalledWith(false);
    expect(fake.ports.destroyRenderer).toHaveBeenCalledTimes(1);
  });

  it("routes document and package confirmations through the session", async () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    await expect(hosts.documentFlowHost().confirmReplace("replace?")).resolves.toBe(true);
    await expect(hosts.packageFlowHost().confirmDiscard("discard?")).resolves.toBe(true);
    expect(fake.session.confirmUnsavedChanges).toHaveBeenCalledWith("replace?");
    expect(fake.session.confirmUnsavedChanges).toHaveBeenCalledWith("discard?");
    await hosts.documentFlowHost().recommendSourceStorage("/tmp/a.pdf", "a.pdf", "pdf");
    expect(fake.sourceStorage.recommendImport).toHaveBeenCalledWith("/tmp/a.pdf", "a.pdf", "pdf");
  });

  it("reads rendererBusy from the live renderer", () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    expect(hosts.projectImportHost().rendererBusy()).toBe(false);
    fake.setRenderer({ busy: true, removeDocument: vi.fn() });
    expect(hosts.projectImportHost().rendererBusy()).toBe(true);
    expect(hosts.documentFlowHost().rendererBusy()).toBe(true);
  });

  it("registers imported documents through the renderer sync", () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    const added = vi.spyOn(hosts.rendererSync, "addImported");
    hosts.projectImportHost().addImportedDocuments([]);
    expect(added).toHaveBeenCalledWith([]);
    const registered = vi.spyOn(hosts.rendererSync, "addProjectDocument");
    void hosts.sheetFlowHost().addDocumentToRenderer("doc", {} as never, [1]);
    expect(registered).toHaveBeenCalledTimes(1);
  });

  it("wires sheet, image and replacement hosts to the ports", async () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    hosts.sheetFlowHost().resetPageSize(1);
    await hosts.sheetFlowHost().openPdfFlow();
    await hosts.imageFlowHost().enqueuePageSize(2);
    expect(fake.ports.resetPageSizes).toHaveBeenCalledTimes(1);
    expect(fake.session.openPdfFlow).toHaveBeenCalledTimes(1);
    expect(fake.ports.enqueuePageSize).toHaveBeenCalledWith(2);
    expect(hosts.replacementFlowHost().thumbnails()).toBe(fake.thumbnails);
  });

  it("runs the structural page change callbacks and detaches by document id", async () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    const removeDocument = vi.fn();
    fake.setRenderer({ busy: false, removeDocument });
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
    store.setProject(project, "/tmp/flow-hosts/Plan.gridscalr", false);
    try {
      const host = hosts.pageActionHost();
      host.afterStructuralChange();
      expect(fake.search.close).toHaveBeenCalledTimes(1);
      expect(fake.canvas.invalidate).toHaveBeenCalledTimes(1);
      expect(fake.ports.renderAll).toHaveBeenCalledTimes(1);
      expect(fake.ports.enqueuePageSize).toHaveBeenCalledWith(store.ui.page);
      host.detachDocument(project.documents[0].id);
      expect(removeDocument).toHaveBeenCalledWith(0);
      host.detachDocument("doc_missing");
      expect(removeDocument).toHaveBeenCalledTimes(1);
    } finally {
      store.closeProject();
    }
  });

  it("wires the project doctor host to the session save and source storage ports", async () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    const host = hosts.projectDoctorHost();
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));

    await expect(host.saveRepairedCopy(project)).resolves.toBe(true);
    expect(fake.session.saveProjectCopyOf).toHaveBeenCalledWith(project, "-repaired");

    expect(host.relinkSource).toBeDefined();
    await host.relinkSource?.("doc_1");
    expect(fake.sourceStorage.relink).toHaveBeenCalledWith("doc_1");

    expect(host.copySourceIntoProject).toBeDefined();
    await expect(host.copySourceIntoProject?.("doc_1")).resolves.toBe(true);
    expect(fake.sourceStorage.copyIntoProject).toHaveBeenCalledWith("doc_1");

    // The host reads through the ports on every call and propagates results.
    fake.session.saveProjectCopyOf.mockResolvedValueOnce(false);
    await expect(host.saveRepairedCopy(project)).resolves.toBe(false);
    fake.sourceStorage.copyIntoProject.mockResolvedValueOnce(false);
    await expect(host.copySourceIntoProject?.("doc_2")).resolves.toBe(false);
    expect(fake.sourceStorage.copyIntoProject).toHaveBeenCalledWith("doc_2");
  });

  it("installs a project with the global stamp presets applied", async () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
    project.settings.stampPresets = ["stale preset"];
    localStorage.setItem(
      "gridscalr.stampPresets.v1",
      JSON.stringify(["  Custom   stamp ", "Approved", "custom stamp"]),
    );
    try {
      await hosts.pageActionHost().installProject(project);
      expect(project.settings.stampPresets).toEqual(["Custom stamp", "Approved"]);
      expect(fake.ports.installDocuments).toHaveBeenCalledTimes(1);
      expect(fake.ports.installDocuments).toHaveBeenCalledWith([], project, null, false);
    } finally {
      localStorage.removeItem("gridscalr.stampPresets.v1");
    }
  });

  it("runs the after-undo document-change callbacks when the undo sync reports changed", () => {
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    const before = withTestPageIds(createProject(defaultDocument("Plan.pdf", 3)));
    const after = structuredClone(before);
    after.pages.reverse();
    const renderer = fakeSyncRenderer(documentPageOrder(before));
    fake.setRenderer(renderer);
    store.setProject(after, "/tmp/flow-hosts/Plan.gridscalr", false);
    try {
      hosts.rendererSync.reset(before);
      hosts.rendererSync.handle("undo");

      // The reconcile reapplies the restored order, then the callback fires.
      expect(renderer.pageOrder).toEqual(documentPageOrder(after));
      expect(fake.search.close).toHaveBeenCalledTimes(1);
      expect(fake.reference.close).toHaveBeenCalledWith(false);
      expect(fake.reference.splitView.setOpen).toHaveBeenCalledWith(false);
      expect(fake.thumbnails.clear).toHaveBeenCalledTimes(1);
      expect(fake.ports.resetPageSizes).toHaveBeenCalledTimes(1);
      expect(fake.ports.enqueuePageSize).toHaveBeenCalledWith(store.ui.page);
      expect(fake.canvas.invalidate).toHaveBeenCalledTimes(1);

      // An undo step that changes no document or order does not rerun it.
      hosts.rendererSync.handle("undo");
      expect(fake.search.close).toHaveBeenCalledTimes(1);
      expect(fake.thumbnails.clear).toHaveBeenCalledTimes(1);
      expect(fake.canvas.invalidate).toHaveBeenCalledTimes(1);
    } finally {
      store.closeProject();
    }
  });

  it("opens a clean load report through confirmLoadReport without a dialog", async () => {
    vi.mocked(showModal).mockClear();
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));

    const outcome = await hosts
      .documentFlowHost()
      .confirmLoadReport(
        { warnings: [], dropped: [], repaired: [], issues: [], migratedFrom: 28 },
        project,
        "/tmp/flow-hosts/Plan.gridscalr",
      );

    expect(outcome).toEqual({ decision: "open" });
    expect(showModal).not.toHaveBeenCalled();
    expect(fake.session.saveProjectCopyOf).not.toHaveBeenCalled();
  });

  it("routes a damaged load report through confirmLoadReport to the repaired-copy save", async () => {
    vi.mocked(showModal).mockClear();
    const fake = fakePorts();
    const hosts = createFlowHosts(fake.ports);
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));

    const pending = hosts.documentFlowHost().confirmLoadReport(
      {
        warnings: [],
        dropped: [{ code: "droppedItem", count: 2 }],
        repaired: [],
        issues: [],
        migratedFrom: 28,
      },
      project,
      "/tmp/flow-hosts/Plan.gridscalr",
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    const dialog = document.querySelector<HTMLElement>(".project-doctor-dialog");
    expect(dialog).not.toBeNull();
    // The report reached the V5 doctor dialog in the Loading tab.
    expect(dialog?.textContent).toContain("droppedItem");
    expect(showModal).not.toHaveBeenCalled();
    dialog!.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="save"]')!.click();
    const outcome = await pending;

    // Saving there went through projectDoctorHost() to the session port with
    // the "-repaired" suffix.
    expect(fake.session.saveProjectCopyOf).toHaveBeenCalledWith(project, "-repaired");
    expect(outcome).toEqual({ decision: "cancel" });
  });
});
