// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/ui/dialogs", () => ({
  confirmDialog: vi.fn(async () => true),
  messageDialog: vi.fn(async () => undefined),
}));

vi.mock("../src/features/sessionRecovery", () => ({
  recordStructuralCheckpoint: vi.fn(async () => undefined),
}));

import { createFlowHosts, type FlowHostPorts } from "../src/app/flowHosts";
import { createProject, defaultDocument } from "../src/model/layers";
import { store } from "../src/state/store";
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
});
