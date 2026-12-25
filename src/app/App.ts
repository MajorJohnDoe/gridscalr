import type { PDFDocumentProxy } from "pdfjs-dist";
import { CanvasView, type CanvasTestApi } from "../canvas/CanvasView";
import { updateProjectSettings } from "../model/commands/settings";
import { documentPageMaps } from "../model/documents";
import { documentPageOrder, pageIdAt } from "../model/pages";
import type { PageSize, Project } from "../model/types";
import {
  relativeDocumentPath,
  serializeProject,
  sourceDocumentPaths,
  updateRelativeDocumentPaths,
} from "../io/projectFile";
import { isTauri, pathExists, readFileText, writeTextFile } from "../io/platform";
import { PdfRenderer } from "../pdf/pdfRenderer";
import { PageThumbnailService } from "../pdf/thumbnails";
import { exportProject, exportScheduleCsvFlow, type ExportKind } from "./exportFlows";
import { chooseDrawingExport } from "./drawingExportFlow";
import { beginProjectRename } from "./projectNameEditor";
import { copyDiagnosticsFlow, reportProblemFlow } from "./diagnosticsFlows";
import {
  loadNewPdf as loadNewPdfFlow,
  loadProjectData as loadProjectDataFlow,
  loadProjectText as loadProjectTextFlow,
} from "./documentFlows";
import { insertImageFlow as insertImageFlowModule } from "./imageFlows";
import { packageHost as createPackageHost } from "./packageFlows";
import { createFlowHosts, type FlowHosts } from "./flowHosts";
import { importProjectPagesFlow } from "./projectImportFlows";
import { installPageFileDrop } from "./pageDropSetup";
import { openProjectDoctorFlow } from "./projectDoctorFlows";
import { replaceSourceFlow } from "./replacementFlows";
import {
  cleanupSupersededPages,
  createEmptyProject,
  insertProjectPage,
  reorderProjectPage,
  reorderProjectPages,
} from "./pageActions";
import {
  deletePageFlow,
  deletePagesFlow,
  duplicatePageFlow,
  duplicatePagesFlow,
  goToPage as goToPageFlow,
  navigateToItem as navigateToItemFlow,
  resetProject as resetProjectFlow,
} from "./pageFlows";
import {
  clearCalibrationFlow,
  fitDrawingToArea as fitDrawingFlow,
  openManualScaleFlow,
  setScaleLock as setScaleLockFlow,
  startCalibration as startCalibrationFlow,
} from "./scaleFlows";
import {
  addPageFlow as addPageFlowModule,
  changeSheetPaper,
  createSheetProject as createSheetProjectFlow,
} from "./sheetFlows";
import { SearchController } from "./searchController";
import { runOcrPage } from "../search/ocr";
import { ProjectSession } from "./projectSession";
import { createSessionRecovery } from "./recoveryHost";
import type { SourceStorageController } from "../features/sourceStorage";
import { createSourceStorageController } from "./sourceStorageHost";
import {
  copySelection,
  cutSelection,
  pasteSelection,
  setSelectionImageMode,
  setSelectionOpacity,
  duplicateSelection,
  moveSelectionToLayer,
  setSelectionVisible,
  setSelectionLocked,
  setSelectionTakeoffExcluded,
  setSelectionStrokeWidth,
  setSelectionColor,
  setSelectionCategory,
  setSelectionRoom,
  setSelectionAreaMode,
  setSelectionCountType,
  setSelectionCountQuantity,
  setSelectionLabelSize,
} from "./selectionActions";
import { pasteFromClipboard } from "./clipboardPaste";
import { installPageZoomGuard } from "./pageZoomGuard";
import { describeError } from "../io/platformError";
import { store, type ChangeReason } from "../state/store";
import { sourceStatus } from "../source/sourceStatus";
import { isEditableTarget, isModalSurfaceOpen } from "../ui/dom";
import { TOOL_KEYS } from "../ui/shortcuts";
import { isEditingTool } from "../features/viewOnly";
import { pageMenu } from "../features/pageMenu";
import { OpenPagesController } from "../features/openPages";
import { renderChrome, renderTopbar, requestMarkupRename, type PanelActions } from "../ui/panels";
import { showCanvasSelectionMenu } from "../ui/selectionMenu";
import { updateStatus, resetStatusBar } from "../ui/statusBar";
import { createShell, disposeShellRender, relabelShell, type ShellRefs } from "../ui/shell";
import { openHelp } from "../ui/helpDialog";
import { applyBuiltInTakeoffExcludedView, isMarkupsOpen, setMarkupsOpen } from "../ui/markupsPanel";
import { updatePageSizeLabel } from "../ui/pageList";
import { openQuantitiesDialog } from "../ui/quantityDialog";
import { openSpacesDialog } from "../features/spaces";
import { importScheduleCsv, summaryShortcut, toggleSummaryFlow } from "./summaryFlow";
import { altShortcut } from "./altShortcuts";
import { updateWindowTitle } from "./windowTitle";
import { openSettingsDialog } from "../ui/settingsDialog";
import { openExportMenu, setMenuActions } from "../ui/topMenu";
import { detectPlatform, mountWindowControls, type WindowControls } from "../ui/windowChrome";
import { refreshSourceStatusPanels, toggleInspector, toggleSidebar } from "../ui/sidebar";
import { ReferenceController } from "./referenceController";
import { recordSmokeTileProbe } from "./tileProbeFlow";
import { sendDrawingByEmail } from "./shareByEmailFlow";
import {
  openPackageFlow,
  packageProjectFlow,
  showPackageDialogPreview,
} from "../features/projectPackage";
import { toast } from "../ui/toast";
import { loadLayerColorDefaults } from "../io/layerDefaults";
import { logEvent, projectStats } from "../features/diagnostics";
import { installPerfPanel, refreshPerfPanel } from "../features/perfMonitor";
import { writeProjectConditional } from "../features/saveIntegrity";
import type { SessionRecoveryController } from "../features/sessionRecovery";
import { openLineTypeDialog, openRailDialog, openSheetFieldsDialog } from "../features/schematics";
import { LANGUAGE_CHANGED_EVENT } from "../i18n";
import * as toolChest from "../features/toolChest";
import * as takeoffWorkspaceWiring from "./takeoffWorkspaceWiring";
interface SizeTask {
  page: number;
  renderer: PdfRenderer;
  epoch: number;
  resolve: (value: PageSize | undefined) => void;
}
export class App {
  private refs: ShellRefs;
  private canvas: CanvasView;
  private reference: ReferenceController;
  private search: SearchController;
  private session: ProjectSession;
  private recovery: SessionRecoveryController;
  private sourceStorage: SourceStorageController;
  private actions: PanelActions;
  private openPages: OpenPagesController;
  private renderer: PdfRenderer | null = null;
  private thumbnails: PageThumbnailService | null = null;
  private readonly hosts: FlowHosts;
  private pageSizes = new Map<number, PageSize>();
  private pageSizePromises = new Map<number, Promise<PageSize | undefined>>();
  private sizeQueue: SizeTask[] = [];
  private sizeActive = 0;
  private sizeEpoch = 0;
  private unsubscribe: () => void;
  private unsubscribeSourceStatus: (() => void) | null = null;
  private disposed = false;
  private windowControls: WindowControls | null = null;
  private removePageZoomGuard: (() => void) | null = null;

  constructor(root: HTMLElement) {
    loadLayerColorDefaults();
    void toolChest.initializeLocalLibrary();
    this.hosts = createFlowHosts({
      renderer: () => this.renderer,
      thumbnails: () => this.thumbnails,
      canvas: () => this.canvas,
      search: () => this.search,
      reference: () => this.reference,
      session: () => this.session,
      sourceStorage: () => this.sourceStorage,
      resetPageSizes: () => this.resetPageSizes(),
      enqueuePageSize: (page) => this.enqueuePageSize(page),
      installDocuments: (documents, project, path, dirty) =>
        this.installDocuments(documents, project, path, dirty),
      renderAll: () => this.renderAll(),
      destroyRenderer: () => this.destroyRenderer(),
    });
    this.refs = createShell(root);
    this.session = new ProjectSession({
      resetProject: () => resetProjectFlow(this.hosts.pageFlowHost()),
      loadNewPdf: (bytes, name, path) =>
        loadNewPdfFlow(this.hosts.documentFlowHost(), bytes, name, path),
      loadProjectText: (text, path) =>
        loadProjectTextFlow(this.hosts.documentFlowHost(), text, path),
      loadProjectData: (project, path, dirty) =>
        loadProjectDataFlow(this.hosts.documentFlowHost(), project, path, dirty),
      createSheetProject: (choice) => createSheetProjectFlow(this.hosts.sheetFlowHost(), choice),
      createEmptyProject: () => createEmptyProject(this.hosts.pageActionHost()),
      openProjectDoctor: (issues) => openProjectDoctorFlow(this.hosts.projectDoctorHost(), issues),
      pageDrop: installPageFileDrop({
        dockBody: this.refs.dockBody,
        projectImportHost: () => this.hosts.projectImportHost(),
        sourceStorage: () => this.sourceStorage,
      }),
    });
    // A summary refresh arrives after every autosave and every checkpoint. With a
    // project open the shell already renders for the action that caused it; the
    // welcome screen still needs the update so its recovery button appears.
    this.recovery = createSessionRecovery(this.session, this.refs.canvasArea, () => {
      if (!store.project) this.renderAll();
    });
    this.sourceStorage = createSourceStorageController({
      saveProject: () => this.session.saveProject(false),
      replaceSource: (documentId) =>
        void replaceSourceFlow(this.hosts.replacementFlowHost(), documentId),
      bannerHost: this.refs.canvasArea,
      notify: (message, kind) => toast(message, kind),
      renderer: () => this.renderer,
      thumbnails: () => this.thumbnails,
      resetPageSizes: () => this.resetPageSizes(),
      enqueuePageSize: (page) => this.enqueuePageSize(page),
      invalidate: () => this.canvas.invalidate(),
      renderAll: () => this.renderAll(),
    });
    this.actions = {
      openPdf: () => void this.session.openPdfFlow(),
      openProject: () => void this.session.openProjectFlow(),
      importProjectPages: () => void importProjectPagesFlow(this.hosts.projectImportHost()),
      newProject: () => void this.session.newProjectFlow(),
      closeProject: () => void this.session.closeProjectFlow(),
      quit: () => void this.session.quitFlow(),
      saveProject: () => void this.session.saveProject(false),
      saveProjectAs: () => void this.session.saveProject(true),
      saveProjectCopy: () => void this.session.saveProjectCopy(),
      backupProject: () => void this.session.backupNowFlow(),
      openBackupManager: () => void this.session.backupManagerFlow(),
      openConflictedCopies: () => void this.session.conflictedCopiesFlow(),
      packageProject: () =>
        void packageProjectFlow(createPackageHost(this.hosts.packageFlowHost())),
      openPackage: () => void openPackageFlow(createPackageHost(this.hosts.packageFlowHost())),
      sendByEmail: () => sendDrawingByEmail(this.canvas, this.renderer),
      exportAs: (kind) => void this.exportAs(kind),
      undo: () => store.undo(),
      redo: () => store.redo(),
      zoomIn: () => {
        this.canvas.zoomBy(1.2);
        this.canvas.invalidate();
      },
      zoomOut: () => {
        this.canvas.zoomBy(1 / 1.2);
        this.canvas.invalidate();
      },
      zoomFit: () => {
        this.canvas.fitPage();
        this.canvas.invalidate();
      },
      zoomActual: () => {
        this.canvas.actualSize();
        this.canvas.invalidate();
      },
      renameSelection: () => requestMarkupRename(this.refs),
      toggleMarkups: () => {
        if (!store.project) return;
        setMarkupsOpen(!isMarkupsOpen());
        this.renderAll();
      },
      toggleToolChest: () => {
        toolChest.toggleToolChestPanel();
        this.renderAll();
      },
      toggleSplitView: () => this.reference.toggleSplitView(),
      isSplitViewOpen: () => this.reference.isSplitOpen,
      hasReferenceSession: () => this.reference.hasSession,
      openCompare: () => void this.reference.openCompare(),
      openDrawingReference: () => void this.reference.openDrawingReference(),
      openSearch: () => this.search.open(),
      openWorkspace: takeoffWorkspaceWiring.openWorkspace,
      openQuantities: () => openQuantitiesDialog(this.actions),
      toggleSummary: () => toggleSummaryFlow(this.actions.refresh),
      exportScheduleCsv: (scheduleId) => void exportScheduleCsvFlow(scheduleId),
      importScheduleCsv: (scheduleId) => importScheduleCsv(scheduleId, this.actions.refresh),
      // The register reveals a linked measurement through the same navigation
      // the Markups list uses.
      openSpaces: () => void openSpacesDialog({ revealItem: this.actions.navigateToItem }),
      startCalibration: () => startCalibrationFlow(),
      clearCalibration: () => void clearCalibrationFlow(),
      openManualScale: () => void openManualScaleFlow(),
      setScaleLock: (locked) => setScaleLockFlow(locked),
      deleteSelection: () => this.canvas.deleteSelection(),
      editSelectedText: () => this.canvas.editSelectedText(),
      editRail: (itemId) => void openRailDialog(itemId),
      connectToChannel: (layer, item, point) => this.canvas.connectToChannel(layer, item, point),
      continuePolyline: (layer, item, vertexIndex) =>
        this.canvas.startPolylineContinuation(layer, item, vertexIndex),
      editLineTypes: () => void openLineTypeDialog(),
      fitDrawingToArea: () => fitDrawingFlow(() => this.canvas.invalidate()),
      copySelection: () => copySelection(),
      cutSelection: () => cutSelection(),
      pasteSelection: () => pasteSelection(),
      duplicateSelection: () => duplicateSelection(),
      moveSelectionToLayer: (layerId) => moveSelectionToLayer(layerId),
      setSelectionVisible: (visible) => setSelectionVisible(visible),
      setSelectionLocked: (locked) => setSelectionLocked(locked),
      setSelectionTakeoffExcluded: (excluded) => setSelectionTakeoffExcluded(excluded),
      showTakeoffExcludedMarkups: () => {
        setMarkupsOpen(true);
        applyBuiltInTakeoffExcludedView(this.actions);
      },
      setSelectionColor: (color) => setSelectionColor(color),
      setSelectionStrokeWidth: (width) => setSelectionStrokeWidth(width),
      deletePage: (pageId) => void deletePageFlow(this.hosts.pageFlowHost(), pageId),
      duplicatePage: (pageId) => void duplicatePageFlow(this.hosts.pageFlowHost(), pageId),
      deletePages: (pageIds) => void deletePagesFlow(this.hosts.pageFlowHost(), pageIds),
      duplicatePages: (pageIds) => void duplicatePagesFlow(this.hosts.pageFlowHost(), pageIds),
      pinPage: (pageId) => this.openPages.pinPage(pageId),
      togglePinPage: (pageId) => this.openPages.togglePin(pageId),
      openPageTabInfo: (pageId) => this.openPages.tabInfo(pageId),
      reorderPage: (pageId, targetIndex) =>
        void reorderProjectPage(this.hosts.pageActionHost(), pageId, targetIndex),
      reorderPages: (pageIds, insertionIndex) =>
        reorderProjectPages(this.hosts.pageActionHost(), pageIds, insertionIndex).then(
          () => undefined,
        ),
      insertPage: (pageId, index) =>
        void insertProjectPage(this.hosts.pageActionHost(), pageId, index),
      replaceSource: (documentId) =>
        void replaceSourceFlow(this.hosts.replacementFlowHost(), documentId),
      consolidateDrawings: () => void this.sourceStorage.consolidate(),
      copyDrawingIntoProject: (documentId) => void this.sourceStorage.copyIntoProject(documentId),
      detachFromSource: (documentId) => void this.sourceStorage.detachFromSource(documentId),
      relinkSource: (documentId) => void this.sourceStorage.relink(documentId),
      reloadSource: (documentId) => void this.sourceStorage.reload(documentId),
      useCurrentSource: (documentId) => void this.sourceStorage.useCurrent(documentId),
      cleanupSuperseded: (documentId) =>
        void cleanupSupersededPages(this.hosts.pageActionHost(), documentId),
      setSelectionCategory: (categoryId) => setSelectionCategory(categoryId),
      setSelectionRoom: (room) => setSelectionRoom(room),
      setSelectionAreaMode: (mode) => setSelectionAreaMode(mode),
      setSelectionLabelSize: (size) => setSelectionLabelSize(size),
      setSelectionCountType: (type) => setSelectionCountType(type),
      setSelectionCountQuantity: (quantity) => setSelectionCountQuantity(quantity),
      insertImage: () => void insertImageFlowModule(this.hosts.imageFlowHost()),
      setSelectionImageMode: (mode) => setSelectionImageMode(mode),
      setSelectionOpacity: (opacity) => setSelectionOpacity(opacity),
      goToPage: (page, fit = true) => void goToPageFlow(this.hosts.pageFlowHost(), page, fit),
      navigateToItem: (page, layerId, itemId) =>
        void navigateToItemFlow(this.hosts.pageFlowHost(), page, layerId, itemId),
      ensurePageSize: (page) => void this.enqueuePageSize(page),
      getPageSize: (page) => this.pageSizes.get(page),
      getPageThumbnail: (page) => this.thumbnails?.get(page) ?? null,
      requestPageThumbnail: (page) => this.thumbnails?.request(page) ?? Promise.resolve(null),
      addPages: () => void addPageFlowModule(this.hosts.sheetFlowHost()),
      editSheetFields: (page) => {
        const pageId = store.project ? pageIdAt(store.project, page) : null;
        void openSheetFieldsDialog(page, {
          onChangePaper: (paper) => {
            if (pageId) void changeSheetPaper(this.hosts.sheetFlowHost(), pageId, paper);
          },
        });
      },
      refresh: () => this.renderAll(),
      openRecovery: () => void this.recovery.openCenter(),
      getRecoverySummary: () => this.recovery.summary(),
      openRecent: (entry) => void this.session.openRecent(entry),
      openDemoProject: () => void this.session.openDemoProjectFlow(),
      copyDiagnostics: () => void copyDiagnosticsFlow(),
      reportProblem: () => reportProblemFlow(),
      openProjectDoctor: () => void openProjectDoctorFlow(this.hosts.projectDoctorHost()),
    };
    takeoffWorkspaceWiring.attach(this.refs, this.actions);
    setMenuActions(this.actions);
    installPerfPanel({
      projectShape: () => (store.project ? projectStats(store.project) : null),
    });
    this.windowControls = mountWindowControls(this.refs.topbar, {
      quit: () => void this.session.quitFlow(),
    });
    this.canvas = new CanvasView(this.refs.canvasHost, {
      getRenderer: () => this.renderer,
      getPageSize: (page) => this.pageSizes.get(page),
      ensurePageSize: (page) => void this.enqueuePageSize(page),
      onError: (message) => toast(message, "error"),
      onContextMenu: (position) => showCanvasSelectionMenu(position, this.actions),
      toolChest: toolChest.toolChestCanvasHooks,
    });
    this.search = new SearchController({
      host: this.refs.canvasArea,
      project: () => store.project,
      renderer: () => this.renderer,
      canvas: () => this.canvas,
      enqueuePageSize: (page) => this.enqueuePageSize(page),
      isDisposed: () => this.disposed,
    });

    this.reference = new ReferenceController({
      canvasArea: this.refs.canvasArea,
      referencePaneHost: this.refs.referencePane,
      referenceHost: this.refs.referenceHost,
      splitResizer: this.refs.splitResizer,
      primaryCanvas: this.canvas,
      getRenderer: () => this.renderer,
      getPageSize: (page) => this.pageSizes.get(page),
      ensurePageSize: (page) => this.enqueuePageSize(page),
      requestRender: () => this.renderAll(),
    });

    this.openPages = new OpenPagesController({
      mount: this.refs.openPages,
      goToPage: (page) => void goToPageFlow(this.hosts.pageFlowHost(), page, true),
      pinDropSource: this.refs.dockBody,
      thumbnailNow: (page) => this.thumbnails?.get(page) ?? null,
      requestThumbnail: (page) => this.thumbnails?.request(page) ?? Promise.resolve(null),
      pageSize: (page) => this.pageSizes.get(page),
      onPinStateChange: () => this.renderAll(),
    });

    this.unsubscribe = store.subscribe((reason) => {
      if (this.disposed) return;
      if (reason === "cursor") {
        updateStatus(this.refs, this.actions);
        return;
      }
      if (reason === "view") {
        renderTopbar(this.refs, this.actions);
        updateStatus(this.refs, this.actions);
        updateWindowTitle();
        return;
      }
      if (reason === "project") this.search.close();
      // The store listener is the single place that derives the renderer page
      // order and reconciles documents across undo and redo.
      this.hosts.rendererSync.handle(reason);
      this.reference.onStoreChange(reason);
      this.renderAll(reason);
    });

    // A source check never changes the project. Keep its one UI subscription
    // separate from the store listener so it refreshes only the status chips and
    // the Pages badges, and only when the monitor's status set changed.
    this.unsubscribeSourceStatus = sourceStatus.subscribe(() => {
      if (!this.disposed) refreshSourceStatusPanels(this.refs, this.actions);
    });

    this.bind();
    this.openPages.start();
    this.renderAll();
    this.recovery.start();
    this.sourceStorage.start();
    window.addEventListener(LANGUAGE_CHANGED_EVENT, this.onLanguageChanged);
    void this.session.bindWindowClose();
    void this.bindSmokeTest();
    void this.session.bindLaunchFiles();
    void this.session.setupDragDrop();
  }

  private resetPageSizes(): void {
    this.sizeEpoch++;
    this.pageSizes.clear();
    this.pageSizePromises.clear();
    this.sizeQueue = [];
    this.sizeActive = 0;
  }

  private async destroyRenderer(): Promise<void> {
    const renderer = this.renderer;
    const thumbnails = this.thumbnails;
    this.hosts.rendererSync.dispose(renderer);
    this.renderer = null;
    this.thumbnails = null;
    thumbnails?.destroy();
    if (!renderer) return;
    try {
      await renderer.destroy();
    } catch {
      // The documents may already be closed.
    }
  }

  private readonly onLanguageChanged = (): void => {
    relabelShell(this.refs);
    refreshPerfPanel();
    resetStatusBar();
    this.renderAll();
    this.canvas.invalidate();
    this.reference.onStoreChange("view");
    this.reference.view.invalidate();
  };

  private renderAll(reason: ChangeReason = "change"): void {
    renderChrome(this.refs, this.actions, reason);
    updateWindowTitle();
  }

  private bind(): void {
    const refs = this.refs;
    refs.undoBtn.addEventListener("click", () => store.undo());
    refs.redoBtn.addEventListener("click", () => store.redo());
    refs.markupsBtn.addEventListener("click", () => this.actions.toggleMarkups());
    refs.toolChestBtn.addEventListener("click", () => this.actions.toggleToolChest());
    refs.zoomOutBtn.addEventListener("click", () => this.canvas.zoomBy(1 / 1.2));
    refs.zoomInBtn.addEventListener("click", () => this.canvas.zoomBy(1.2));
    refs.zoomFitBtn.addEventListener("click", () => {
      this.canvas.fitPage();
      this.canvas.invalidate();
    });
    refs.zoomActualBtn.addEventListener("click", () => {
      this.canvas.actualSize();
      this.canvas.invalidate();
    });
    refs.zoomReadout.addEventListener("click", () => {
      this.canvas.setZoom(1);
      this.canvas.invalidate();
    });

    refs.pagePrevBtn.addEventListener(
      "click",
      () => void goToPageFlow(this.hosts.pageFlowHost(), store.ui.page - 1, true),
    );
    refs.pageNextBtn.addEventListener(
      "click",
      () => void goToPageFlow(this.hosts.pageFlowHost(), store.ui.page + 1, true),
    );
    refs.pageInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        const page = Number(refs.pageInput.value);
        if (Number.isFinite(page)) void goToPageFlow(this.hosts.pageFlowHost(), page, true);
        refs.pageInput.blur();
      }
      event.stopPropagation();
    });
    refs.pageInput.addEventListener("focus", () => refs.pageInput.select());
    refs.projectName.addEventListener("dblclick", () => beginProjectRename(this.refs.projectName));

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onWindowBlur);
    window.addEventListener("paste", this.onPaste);
    this.removePageZoomGuard = installPageZoomGuard();
  }

  private onWindowBlur = (): void => {
    this.canvas.setSpaceDown(false);
  };
  private onKeyUp = (event: KeyboardEvent): void => {
    if (event.code === "Space") this.canvas.setSpaceDown(false);
  };
  private onPaste = (event: ClipboardEvent): void => {
    if (this.disposed || store.readOnly) return;
    void pasteFromClipboard(this.hosts.imageFlowHost(), event);
  };

  private onKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed) return;
    if (isModalSurfaceOpen()) return;
    if (isEditableTarget(event.target)) return;
    if (this.canvas.isCropping && event.key !== "Escape" && event.key !== "Enter") return;

    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();

    if (mod) {
      if (summaryShortcut(event, this.actions.refresh)) return;
      if (altShortcut(event, this.actions)) return;
      if (event.shiftKey && event.code === "Digit2") {
        event.preventDefault();
        this.actions.toggleSplitView();
        return;
      }
      if (event.shiftKey && event.code === "KeyF") {
        event.preventDefault();
        this.search.open();
        return;
      }
      switch (key) {
        case "z":
          event.preventDefault();
          if (store.readOnly) return;
          if (event.shiftKey) store.redo();
          else store.undo();
          return;
        case "y":
          event.preventDefault();
          if (store.readOnly) return;
          store.redo();
          return;
        case "n":
          event.preventDefault();
          void this.session.newProjectFlow();
          return;
        case "q":
          event.preventDefault();
          if (!event.altKey && !event.shiftKey) void this.session.quitFlow();
          return;
        case "l":
          event.preventDefault();
          this.actions.toggleMarkups();
          return;
        case "d":
          event.preventDefault();
          if (store.readOnly) return;
          duplicateSelection();
          return;
        case ",":
          event.preventDefault();
          if (store.readOnly) return;
          openSettingsDialog();
          return;
        case "\\":
        case "|":
          event.preventDefault();
          if (event.shiftKey) toggleInspector();
          else toggleSidebar();
          return;
        case "s":
          event.preventDefault();
          void this.session.saveProject(event.shiftKey);
          return;
        case "c":
          event.preventDefault();
          copySelection();
          return;
        case "x":
          event.preventDefault();
          if (store.readOnly) return;
          cutSelection();
          return;
        case "o":
          event.preventDefault();
          if (event.shiftKey) void this.session.openProjectFlow();
          else void this.session.openPdfFlow();
          return;
        case "e":
          event.preventDefault();
          openExportMenu();
          return;
        case "0":
          event.preventDefault();
          this.canvas.fitPage();
          this.canvas.invalidate();
          return;
        case "1":
          event.preventDefault();
          this.canvas.actualSize();
          this.canvas.invalidate();
          return;
        case "=":
        case "+":
          event.preventDefault();
          this.canvas.zoomBy(1.2);
          return;
        case "-":
          event.preventDefault();
          this.canvas.zoomBy(1 / 1.2);
          return;
        default:
          return;
      }
    }

    // Page navigation and page commands share one handler so the documented
    // shortcut list, the Pages panel menu and the keyboard cannot drift apart.
    if (pageMenu.handleKey(event, this.actions)) return;

    if (event.altKey) return;

    if (event.key === "F1") {
      event.preventDefault();
      openHelp("guide");
      return;
    }

    if (event.key === "?") {
      event.preventDefault();
      openHelp("shortcuts");
      return;
    }

    if (event.key === "F2") {
      event.preventDefault();
      if (store.readOnly) return;
      if (store.ui.selection.length === 1) requestMarkupRename(this.refs);
      else beginProjectRename(this.refs.projectName);
      return;
    }

    if (event.code === "Space") {
      if (event.repeat) return;
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      this.canvas.setSpaceDown(true);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      if (toolChest.handleToolChestEscape()) {
        this.renderAll();
      } else if (this.canvas.isBusy) {
        this.canvas.cancelDraft();
      } else if (store.ui.selection.length) {
        store.clearSelection();
      } else if (store.ui.activeTool !== "select") {
        store.setTool("select");
      }
      return;
    }

    if (event.key === "Enter") {
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      if (store.readOnly) return;
      this.canvas.finishDraft();
      return;
    }

    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      if (store.readOnly) return;
      if (!this.canvas.removeLastPoint()) this.canvas.deleteSelection();
      return;
    }

    if (event.key.startsWith("Arrow") && store.ui.selection.length) {
      event.preventDefault();
      if (store.readOnly) return;
      const step = (event.shiftKey ? 10 : 1) / store.ui.zoom;
      const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
      this.canvas.nudgeSelection(dx, dy);
      return;
    }

    if (!store.project) return;
    const combo = `${event.shiftKey ? "shift+" : ""}${key}`;
    const tool = TOOL_KEYS[combo] ?? (event.shiftKey ? undefined : TOOL_KEYS[key]);
    if (tool) {
      event.preventDefault();
      if (store.readOnly && isEditingTool(tool)) return;
      store.setTool(tool);
      return;
    }
  };

  /** Static template bytes are immutable per template, paper and language. */
  /**
   * Asks which pages of a picked PDF or TIF should join the project. Single-page
   * files skip the picker; previews come from a temporary service so they never
   * interfere with the project's cached Pages-panel thumbnails.
   */

  private async installDocuments(
    documents: PDFDocumentProxy[],
    project: Project,
    projectPath: string | null,
    dirty: boolean,
  ): Promise<void> {
    const previous = this.renderer;
    const previousThumbnails = this.thumbnails;
    this.hosts.rendererSync.reset(project, previous);
    const renderer = new PdfRenderer(
      documents,
      documentPageMaps(project.documents),
      documentPageOrder(project),
    );
    this.renderer = renderer;
    this.thumbnails = new PageThumbnailService(
      async (page) => {
        const canvas = await renderer.renderPageThumbnail(page, 256);
        return canvas.toDataURL("image/jpeg", 0.78);
      },
      () => renderer.busy,
    );
    previousThumbnails?.destroy();
    this.sizeEpoch++;
    this.pageSizes.clear();
    this.pageSizePromises.clear();
    this.sizeQueue = [];
    if (previous) {
      try {
        await previous.destroy();
      } catch {
        // The old documents may already be closed.
      }
    }
    project.documents.forEach((documentRef, index) => {
      const document = documents[index];
      if (document) documentRef.pageCount = document.numPages;
      if (projectPath && documentRef.path && documentRef.kind === "pdf") {
        documentRef.relativePath = relativeDocumentPath(projectPath, documentRef.path);
      }
    });
    store.setProject(project, projectPath, dirty);
    if (project.pages.length) await this.enqueuePageSize(1);
    this.canvas.invalidate();
    this.canvas.fitPage();
  }

  private enqueuePageSize(page: number): Promise<PageSize | undefined> {
    const existing = this.pageSizes.get(page);
    if (existing) return Promise.resolve(existing);
    const pending = this.pageSizePromises.get(page);
    if (pending) return pending;
    const renderer = this.renderer;
    if (!renderer) return Promise.resolve(undefined);
    const epoch = this.sizeEpoch;
    const promise = new Promise<PageSize | undefined>((resolve) => {
      this.sizeQueue.push({ page, renderer, epoch, resolve });
      this.pumpSizeQueue();
    }).finally(() => {
      this.pageSizePromises.delete(page);
    });
    this.pageSizePromises.set(page, promise);
    return promise;
  }

  private pumpSizeQueue(): void {
    while (this.sizeActive < 3 && this.sizeQueue.length) {
      const task = this.sizeQueue.shift();
      if (!task) break;
      this.sizeActive++;
      void (async () => {
        try {
          if (task.epoch !== this.sizeEpoch || task.renderer !== this.renderer) {
            task.resolve(undefined);
            return;
          }
          const size = await task.renderer.getPageSize(task.page);
          if (task.epoch === this.sizeEpoch) {
            this.pageSizes.set(task.page, size);
            this.canvas.invalidate();
            updatePageSizeLabel(this.refs, task.page, size);
          }
          task.resolve(size);
        } catch {
          task.resolve(undefined);
        } finally {
          this.sizeActive--;
          this.pumpSizeQueue();
        }
      })();
    }
  }

  /** Opens the package options dialog for documentation screenshots. */
  openPackageDialogForDocs(): void {
    if (store.project) showPackageDialogPreview(store.project);
  }

  private async exportAs(kind: ExportKind): Promise<void> {
    const project = store.project;
    if (!project) return;
    await exportProject(kind, {
      project,
      projectPath: store.projectPath,
      renderer: this.renderer,
      canvas: this.canvas,
      chooseDrawingExport: (target) => chooseDrawingExport(this.canvas, target),
    });
  }

  /**
   * Packaged smoke test used by CI on all three platforms. The app runs the
   * real open/save/reopen/close flows against its own bundled demo, writes a
   * JSON report next to the requested directory and exits with the result.
   */
  private async bindSmokeTest(): Promise<void> {
    // The smoke-test commands are compiled into debug builds only (F-037).
    if (!isTauri || !__TAURI_DEBUG__) return;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const directory = await invoke<string | null>("smoke_test_dir");
      if (directory) await this.runSmokeTest(directory);
    } catch (error) {
      logEvent("error", `smoke test failed: ${errorMessage(error)}`);
    }
  }

  private async runSmokeTest(directory: string): Promise<void> {
    const base = directory.replace(/[\\/]+$/, "");
    const savePath = `${base}/smoke.gridscalr`;
    const resultPath = `${base}/result.json`;
    const steps: Array<{ name: string; ok: boolean; detail?: string }> = [];
    const record = (name: string, ok: boolean, detail?: string) => {
      steps.push(detail ? { name, ok, detail } : { name, ok });
    };

    try {
      await this.session.openDemoProjectFlow();
      record("demo opened", Boolean(store.project && store.project.documents.length > 0));
      // Loading a page and its operator list runs the PDF.js worker in the
      // packaged webview, covering the production CSP.
      const firstPage = await this.renderer?.getPage(1);
      record(
        "pdf page loaded",
        Boolean(firstPage && (await firstPage.getOperatorList()).fnArray.length),
      );
      // The OCR step proves the bundled Tesseract worker starts under the
      // production policy in the packaged webview.
      if (store.project && this.renderer) {
        const ocr = await runOcrPage(store.project, 1, this.renderer);
        record("ocr ran", ocr.words.length > 0);
      } else {
        record("ocr ran", false, "no renderer");
      }

      // Compare the tiled and whole-page primary raster at several zoom levels.
      // Report-only: a blank or offset tile is recorded so the platform
      // decision is made from evidence instead of a probe crash.
      const probe = await recordSmokeTileProbe(this.canvas);
      record("tile path probe", probe.ok, probe.detail);

      await this.saveProjectToPath(savePath);
      record("project saved", await pathExists(savePath));

      const text = await readFileText(savePath);
      await loadProjectTextFlow(this.hosts.documentFlowHost(), text, savePath);
      record("project reopened", store.projectPath === savePath);

      store.mutate((project) => {
        updateProjectSettings(project, { showGrid: !project.settings.showGrid });
      }, "change");
      const pending = this.session.confirmUnsavedChanges("smoke test close prompt");
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
      const cancel = [...document.querySelectorAll<HTMLButtonElement>(".modal-footer button")].find(
        (button) => button.textContent === "Cancel",
      );
      record("unsaved prompt shown", Boolean(cancel));
      cancel?.click();
      record("cancel keeps project", (await pending) === false);
    } catch (error) {
      record("exception", false, errorMessage(error));
    }

    const report = {
      ok: steps.every((step) => step.ok),
      version: __APP_VERSION__,
      platform: detectPlatform(),
      steps,
    };
    try {
      await writeTextFile(resultPath, JSON.stringify(report, null, 2));
    } catch (error) {
      report.ok = false;
      logEvent("error", `smoke report failed: ${errorMessage(error)}`);
    }
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("finish_smoke_test", { code: report.ok ? 0 : 1 });
  }

  /** Writes the open project to a known path exactly like Save, without a dialog. */
  private async saveProjectToPath(path: string): Promise<void> {
    const project = store.project;
    if (!project) throw new Error("no-open-project");
    const protectedPaths = sourceDocumentPaths(project, store.projectPath);
    updateRelativeDocumentPaths(project, path);
    store.fileStamp = await writeProjectConditional(
      path,
      serializeProject(project),
      null,
      protectedPaths,
    );
    store.markSaved(path);
  }

  /**
   * Consumes files handed over by the operating system: start arguments, a
   * Finder open event, or a second launch that the single-instance callback
   * forwarded. Only the first supported path opens; GridScalr keeps one project
   * per window.
   */
  addPageFlow(): void {
    void addPageFlowModule(this.hosts.sheetFlowHost());
  }
  /** Dev-only test bridge consumed by the Playwright suite. */
  getCanvasTestApi(): CanvasTestApi {
    return this.canvas.getTestApi();
  }
  dispose(): void {
    this.disposed = true;
    disposeShellRender(this.refs.root);
    takeoffWorkspaceWiring.dispose();
    this.openPages.stop();
    this.sourceStorage.dispose();
    this.recovery.dispose();
    this.unsubscribe();
    this.unsubscribeSourceStatus?.();
    window.removeEventListener(LANGUAGE_CHANGED_EVENT, this.onLanguageChanged);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onWindowBlur);
    window.removeEventListener("paste", this.onPaste);
    this.removePageZoomGuard?.();
    this.removePageZoomGuard = null;
    this.session.dispose();
    this.windowControls?.dispose();
    this.windowControls = null;
    this.thumbnails?.destroy();
    this.thumbnails = null;
    this.search.dispose();
    this.reference.dispose();
    this.canvas.destroy();
    if (this.renderer) void this.renderer.destroy();
  }
}

function errorMessage(error: unknown): string {
  return describeError(error);
}
