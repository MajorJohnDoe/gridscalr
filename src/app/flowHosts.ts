import type { PDFDocumentProxy } from "pdfjs-dist";
import type { CanvasView } from "../canvas/CanvasView";
import { logEvent } from "../features/diagnostics";
import type { SourceStorageController } from "../features/sourceStorage";
import { t } from "../i18n";
import { loadGlobalStampPresets } from "../io/stampDefaults";
import type { PageSize, Project } from "../model/types";
import type { PageThumbnailService } from "../pdf/thumbnails";
import type { PdfRenderer } from "../pdf/pdfRenderer";
import { store } from "../state/store";
import { toast } from "../ui/toast";
import { retainPendingExcerpts } from "../features/pageExcerpt";
import { loadProjectData as loadProjectDataFlow, type DocumentFlowHost } from "./documentFlows";
import type { ImageFlowHost } from "./imageFlows";
import type { PageActionHost } from "./pageActions";
import { registerCreatedPageDocuments, type PageFlowHost } from "./pageFlows";
import type { PackageFlowHost } from "./packageFlows";
import { confirmProjectLoadReportFlow, type ProjectDoctorFlowHost } from "./projectDoctorFlows";
import type { ProjectImportHost } from "./projectImportFlows";
import type { ProjectSession } from "./projectSession";
import type { ReferenceController } from "./referenceController";
import { RendererStoreSync } from "./rendererSync";
import type { ReplacementFlowHost } from "./replacementFlows";
import type { SearchController } from "./searchController";
import type { SheetFlowHost } from "./sheetFlows";

/**
 * The live App surfaces the flow hosts read through. App owns the renderer,
 * canvas and controllers; the factories below only ever call these getters,
 * so a host built before its surface exists still reads the current one.
 */
export interface FlowHostPorts {
  renderer(): PdfRenderer | null;
  thumbnails(): PageThumbnailService | null;
  canvas(): Pick<CanvasView, "fitPage" | "focusItem" | "invalidate">;
  search(): Pick<SearchController, "close">;
  reference(): Pick<ReferenceController, "close" | "splitView">;
  session(): Pick<ProjectSession, "confirmUnsavedChanges" | "openPdfFlow" | "saveProjectCopyOf">;
  sourceStorage(): Pick<
    SourceStorageController,
    "recommendImport" | "applyImportChoice" | "relink" | "copyIntoProject"
  >;
  resetPageSizes(): void;
  enqueuePageSize(page: number): Promise<PageSize | undefined>;
  installDocuments(
    documents: PDFDocumentProxy[],
    project: Project,
    projectPath: string | null,
    dirty: boolean,
  ): Promise<void>;
  renderAll(): void;
  destroyRenderer(): Promise<void>;
}

export interface FlowHosts {
  rendererSync: RendererStoreSync;
  pageFlowHost(): PageFlowHost;
  documentFlowHost(): DocumentFlowHost;
  projectDoctorHost(): ProjectDoctorFlowHost;
  projectImportHost(): ProjectImportHost;
  sheetFlowHost(): SheetFlowHost;
  imageFlowHost(): ImageFlowHost;
  packageFlowHost(): PackageFlowHost;
  replacementFlowHost(): ReplacementFlowHost;
  pageActionHost(): PageActionHost;
}

/**
 * Builds every flow host App hands to the flow modules, plus the renderer
 * store sync. The callbacks are the former App private methods, moved here
 * unchanged; App only supplies the ports and calls the factories.
 */
export function createFlowHosts(ports: FlowHostPorts): FlowHosts {
  const afterUndoDocumentChange = (): void => {
    ports.search().close();
    void ports.reference().close(false);
    ports.reference().splitView.setOpen(false);
    ports.thumbnails()?.clear();
    ports.resetPageSizes();
    void ports.enqueuePageSize(store.ui.page);
    ports.canvas().invalidate();
  };

  const afterStructuralPageChange = (): void => {
    // The store listener already derived the order and dropped stale previews.
    ports.search().close();
    void ports.reference().close(false);
    ports.canvas().invalidate();
    ports.renderAll();
    void ports.enqueuePageSize(store.ui.page);
  };

  const rendererSync = new RendererStoreSync({
    project: () => store.project,
    renderer: () => ports.renderer(),
    onPageOrderChanged: () => {
      ports.thumbnails()?.clear();
      ports.resetPageSizes();
    },
    onDocumentsChanged: () => afterUndoDocumentChange(),
    onSyncFailed: () => {
      logEvent("error", "renderer document reconcile failed");
      toast(t("projectImport.undoSyncFailed"), "warning");
    },
  });

  const projectDoctorHost = (): ProjectDoctorFlowHost => ({
    saveRepairedCopy: (project) => ports.session().saveProjectCopyOf(project, "-repaired"),
    relinkSource: (documentId) => ports.sourceStorage().relink(documentId),
    copySourceIntoProject: (documentId) => ports.sourceStorage().copyIntoProject(documentId),
  });

  const documentFlowHost = (): DocumentFlowHost => ({
    closeSearch: () => ports.search().close(),
    confirmReplace: (message) => ports.session().confirmUnsavedChanges(message),
    rendererBusy: () => ports.renderer()?.busy ?? false,
    installDocuments: (documents, project, path, dirty) =>
      ports.installDocuments(documents, project, path, dirty),
    addDocumentToRenderer: (documentId, document, pages) =>
      void rendererSync.addProjectDocument(documentId, document, pages),
    enqueuePageSize: (page) => ports.enqueuePageSize(page),
    fitPage: () => ports.canvas().fitPage(),
    invalidate: () => ports.canvas().invalidate(),
    recommendSourceStorage: (path, name, kind) =>
      ports.sourceStorage().recommendImport(path, name, kind),
    applySourceStorage: (documentId) => ports.sourceStorage().applyImportChoice(documentId),
    confirmLoadReport: (report, project, projectPath) =>
      confirmProjectLoadReportFlow(projectDoctorHost(), report, project, projectPath),
  });

  const replacementFlowHost = (): ReplacementFlowHost => ({
    renderer: () => ports.renderer(),
    thumbnails: () => ports.thumbnails(),
    resetPageSizes: () => ports.resetPageSizes(),
    enqueuePageSize: (page) => ports.enqueuePageSize(page),
    fitPage: () => ports.canvas().fitPage(),
    invalidate: () => ports.canvas().invalidate(),
    renderAll: () => ports.renderAll(),
  });

  return {
    rendererSync,
    pageFlowHost: () => ({
      addDocumentToRenderer: (documentId, proxy, pageMap) =>
        void rendererSync.addProjectDocument(documentId, proxy, pageMap),
      resetPageSizes: () => ports.resetPageSizes(),
      enqueuePageSize: (page) => ports.enqueuePageSize(page),
      fitPage: () => ports.canvas().fitPage(),
      focusItem: (item) => ports.canvas().focusItem(item),
      invalidate: () => ports.canvas().invalidate(),
      renderAll: () => ports.renderAll(),
      closeSearch: () => ports.search().close(),
      closeReference: () => ports.reference().close(false),
      closeSplitView: () => ports.reference().splitView.setOpen(false),
      destroyRenderer: () => ports.destroyRenderer(),
    }),
    documentFlowHost,
    projectDoctorHost,
    projectImportHost: () => ({
      renderer: () => ports.renderer(),
      rendererBusy: () => ports.renderer()?.busy ?? false,
      enqueuePageSize: (page) => ports.enqueuePageSize(page),
      resetPageSizes: () => ports.resetPageSizes(),
      fitPage: () => ports.canvas().fitPage(),
      invalidate: () => ports.canvas().invalidate(),
      renderAll: () => ports.renderAll(),
      addImportedDocuments: (entries) => void rendererSync.addImported(entries),
      closeSearch: () => ports.search().close(),
    }),
    sheetFlowHost: () => ({
      renderer: () => ports.renderer(),
      thumbnails: () => ports.thumbnails(),
      addDocumentToRenderer: (documentId, proxy, pageMap) =>
        void rendererSync.addProjectDocument(documentId, proxy, pageMap),
      installDocuments: (documents, project, path, dirty) =>
        ports.installDocuments(documents, project, path, dirty),
      enqueuePageSize: (page) => ports.enqueuePageSize(page),
      resetPageSize: () => ports.resetPageSizes(),
      fitPage: () => ports.canvas().fitPage(),
      invalidate: () => ports.canvas().invalidate(),
      openPdfFlow: () => ports.session().openPdfFlow(),
    }),
    imageFlowHost: () => ({ enqueuePageSize: (page) => ports.enqueuePageSize(page) }),
    packageFlowHost: () => ({
      confirmDiscard: (message) => ports.session().confirmUnsavedChanges(message),
      loadProjectData: (project, path, dirty) =>
        loadProjectDataFlow(documentFlowHost(), project, path, dirty),
      renderer: () => ports.renderer(),
    }),
    replacementFlowHost,
    pageActionHost: () => ({
      ...replacementFlowHost(),
      closeSearch: () => ports.search().close(),
      closeReference: () => ports.reference().close(false),
      afterStructuralChange: () => afterStructuralPageChange(),
      registerCreatedDocuments: (known) =>
        registerCreatedPageDocuments(
          (documentId, proxy, pageMap) =>
            void rendererSync.addProjectDocument(documentId, proxy, pageMap),
          known,
        ),
      installProject: async (project) => {
        project.settings.stampPresets = loadGlobalStampPresets();
        await ports.installDocuments([], project, null, false);
        retainPendingExcerpts(project);
      },
      detachDocument: (documentId) => {
        const project = store.project;
        const index = project?.documents.findIndex((entry) => entry.id === documentId) ?? -1;
        if (index >= 0) ports.renderer()?.removeDocument(index);
      },
    }),
  };
}
