import { LANGUAGE_CHANGED_EVENT } from "../../i18n";
import { store } from "../../state/store";
import { startSpaceLinkFlow } from "../spaceLinkFlow";
import {
  normalizeTakeoffWorkspaceTarget,
  type TakeoffDefinitionsSection,
  type TakeoffWorkspaceTarget,
  type TakeoffWorkspaceTargetInput,
  type TakeoffWorkspaceView,
} from "./model/navigation";
import {
  applyTakeoffTargetSelection,
  createTakeoffDefinitionsShellHandlers,
} from "./controllerDefinitions";
import { resolveTakeoffWorkspaceSessionSelection } from "./controllerSelection";
import { createTakeoffOrderShellHandlers } from "./controllerOrder";
import { takeoffRowSpaceLinkHandler } from "./controllerSpaceLink";
import {
  applyTakeoffScheduleSessionChange,
  applyTakeoffWorkspaceTarget,
  cloneTakeoffWorkspaceSessionState,
  createTakeoffWorkspaceSessionState,
  selectTakeoffWorkspaceSchedule,
  syncTakeoffWorkspaceSession,
  takeoffWorkspaceProjectIdentity,
  type TakeoffScheduleSessionChange,
  type TakeoffWorkspaceSessionState,
} from "./model/session";
import { runTakeoffReadinessAction, type TakeoffWorkspaceHost } from "./host";
import {
  captureWorkspaceFocusIdentity,
  findWorkspaceFocusTarget,
  focusWorkspaceNodeIfPossible,
  type WorkspaceFocusMode,
} from "./ui/focus";
import { createWorkspaceShell, type WorkspaceShell } from "./ui/workspace";

/**
 * Controller of the full-window Mängdningsarbetsyta. It owns the open/closed
 * mode, the session-only navigation state, deep links and the project-sync
 * lifecycle; rendering and DOM live in `ui/`, and nothing here writes project
 * data.
 */
export interface TakeoffWorkspaceController {
  readonly session: TakeoffWorkspaceSessionState;
  isOpen: () => boolean;
  open: (target?: unknown) => boolean;
  close: () => void;
  selectView: (view: TakeoffWorkspaceView) => void;
  selectDefinitionsSection: (section: TakeoffDefinitionsSection) => void;
  selectSchedule: (scheduleId: string | null) => void;
  refresh: () => void;
  dispose: () => void;
}
type FocusMode = WorkspaceFocusMode;
interface RenderOptions {
  target?: TakeoffWorkspaceTarget | null;
  focus?: FocusMode;
}
class Controller implements TakeoffWorkspaceController {
  private state = createTakeoffWorkspaceSessionState();
  private opened = false;
  private shell: WorkspaceShell | null = null;
  private unsubscribe: () => void;
  private languageListener: () => void;
  private renderedReadOnly: boolean | null = null;
  private renderedRevision: number | null = null;
  private renderedPage: number | null = null;
  private disposed = false;
  private readonly sessionDeps = {
    syncState: () => this.syncState(),
    getState: () => this.state,
    setState: (state: TakeoffWorkspaceSessionState) => (this.state = state),
    navigate: (target: TakeoffWorkspaceTargetInput) => this.navigate(target),
    isDisposed: () => this.disposed,
  };

  constructor(private readonly options: TakeoffWorkspaceHost) {
    options.host.hidden = true;
    const identity = takeoffWorkspaceProjectIdentity(store.project);
    this.state = syncTakeoffWorkspaceSession(this.state, identity);
    this.unsubscribe = store.subscribe(() => this.onStoreChange());
    this.languageListener = () => this.onLanguageChanged();
    window.addEventListener(LANGUAGE_CHANGED_EVENT, this.languageListener);
  }

  get session(): TakeoffWorkspaceSessionState {
    return cloneTakeoffWorkspaceSessionState(this.state);
  }

  isOpen(): boolean {
    return this.opened;
  }

  open(target?: unknown): boolean {
    if (this.disposed) return false;
    if (!store.project) {
      this.close();
      return false;
    }
    this.syncState();
    const explicit = target !== undefined;
    let normalized: TakeoffWorkspaceTarget | null = null;
    if (explicit) {
      normalized = normalizeTakeoffWorkspaceTarget(target);
      this.state = applyTakeoffWorkspaceTarget(this.state, normalized);
      this.state = applyTakeoffTargetSelection(this.state, normalized, store.project);
    }
    const wasOpen = this.opened;
    const shell = this.ensureShell();
    this.show();
    shell.closeHelp();
    this.render({
      target: normalized,
      focus: explicit ? "target" : wasOpen ? "none" : "tab",
    });
    return true;
  }

  close(): void {
    if (this.disposed) return;
    this.shell?.closeHelp();
    this.shell?.deactivate();
    if (!this.opened) {
      this.options.host.hidden = true;
      return;
    }
    this.opened = false;
    this.renderedReadOnly = null;
    this.renderedRevision = null;
    this.renderedPage = null;
    this.options.host.hidden = true;
    this.options.onOpenChange?.(false);
  }

  selectView(view: TakeoffWorkspaceView): void {
    if (this.disposed || !store.project || !this.shell) return;
    this.syncState();
    const next =
      view === "definitions"
        ? applyTakeoffWorkspaceTarget(this.state, {
            view: "definitions",
            section: this.state.definitionsSection,
          })
        : applyTakeoffWorkspaceTarget(this.state, { view });
    if (next.view === this.state.view) return;
    this.state = next;
    this.shell.closeHelp();
    this.render({ focus: "none" });
  }

  selectDefinitionsSection(section: TakeoffDefinitionsSection): void {
    if (this.disposed || !store.project || !this.shell) return;
    this.syncState();
    if (this.state.view === "definitions" && this.state.definitionsSection === section) return;
    this.state = applyTakeoffWorkspaceTarget(this.state, { view: "definitions", section });
    this.shell.closeHelp();
    this.render({ focus: "none" });
  }

  selectSchedule(scheduleId: string | null): void {
    if (this.disposed || !store.project) return;
    this.syncState();
    const project = store.project;
    const next =
      scheduleId && project.schedules.some((schedule) => schedule.id === scheduleId)
        ? scheduleId
        : null;
    this.state = selectTakeoffWorkspaceSchedule(this.state, next);
    if (this.opened && this.shell) this.render({ focus: "none" });
  }

  refresh(): void {
    if (this.disposed || !this.opened || !store.project) return;
    this.syncState();
    if (this.state.view === "definitions") {
      const target = normalizeTakeoffWorkspaceTarget({
        view: "definitions",
        section: this.state.definitionsSection,
        ...(this.state.definitionsSection === "fields"
          ? { focusControl: "manageFields" as const }
          : {}),
      });
      this.render({ target, focus: "target" });
      return;
    }
    this.render({ focus: "none" });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    window.removeEventListener(LANGUAGE_CHANGED_EVENT, this.languageListener);
    this.shell?.dispose();
    this.shell = null;
    this.options.host.replaceChildren();
    this.options.host.hidden = true;
    if (this.opened) {
      this.opened = false;
      this.options.onOpenChange?.(false);
    }
    if (active === this) active = null;
  }

  private buildShell(): WorkspaceShell {
    return createWorkspaceShell({
      onBack: () => this.close(),
      onSelectView: (view) => this.selectView(view),
      onSelectSection: (section) => this.selectDefinitionsSection(section),
      onNavigate: (target) => this.navigate(target),
      onRefreshDefinitions: () => this.refresh(),
      onSelectSchedule: (scheduleId) => this.selectSchedule(scheduleId),
      onScheduleSessionChange: (change) => this.changeScheduleSession(change),
      onRowSpaceLink: takeoffRowSpaceLinkHandler(() => this.state),
      onStartSpaceLink: startSpaceLinkFlow,
      ...createTakeoffOrderShellHandlers(this.sessionDeps),
      ...createTakeoffDefinitionsShellHandlers(this.sessionDeps),
      onRefresh: () => this.refresh(),
      navigateToItem: (pageId, layerId, itemId) => {
        this.close();
        this.options.navigateToItem?.(pageId, layerId, itemId);
      },
      openProperties: (pageId, layerId, itemId) => {
        this.close();
        if (this.options.openProperties) {
          this.options.openProperties(pageId, layerId, itemId);
        } else {
          this.options.navigateToItem?.(pageId, layerId, itemId);
        }
      },
      goToPage: (page) => this.goToDrawingPage(page),
      pageSize: this.options.pageSize,
      exportScheduleCsv: this.options.exportScheduleCsv,
      importScheduleCsv: this.options.importScheduleCsv,
      exportQuantity: this.options.exportQuantity,
      onShowTakeoffExcluded: this.options.showTakeoffExcludedMarkups
        ? () => {
            this.close();
            this.options.showTakeoffExcludedMarkups?.();
          }
        : undefined,
      onReadinessAction: (action) =>
        runTakeoffReadinessAction(action, {
          ...this.sessionDeps,
          focusRoomTextAction: () => this.shell?.focusRoomTextAction() ?? false,
          goToDrawingPage: (page) => this.goToDrawingPage(page),
        }),
    });
  }

  private goToDrawingPage(page: number): void {
    this.close();
    this.options.goToPage?.(page);
    this.options.focusDrawing?.();
  }

  private changeScheduleSession(change: TakeoffScheduleSessionChange): void {
    if (this.disposed || !store.project) return;
    const scheduleId = "scheduleId" in change ? change.scheduleId : undefined;
    if (scheduleId && !store.project.schedules.some((schedule) => schedule.id === scheduleId)) {
      return;
    }
    this.syncState();
    this.state = applyTakeoffScheduleSessionChange(this.state, change);
    // Row selection updates the table in place so its row DOM, scroll and
    // double-click sequence stay intact; the session state is already updated.
    if (change.type === "selectRow") return;
    if (this.opened && this.shell) this.render({ focus: "none" });
  }

  private ensureShell(): WorkspaceShell {
    if (!this.shell) {
      this.shell = this.buildShell();
      this.options.host.replaceChildren(this.shell.root);
    }
    return this.shell;
  }

  private show(): void {
    if (this.opened) return;
    this.opened = true;
    this.options.host.hidden = false;
    this.options.onOpenChange?.(true);
  }

  private navigate(target: TakeoffWorkspaceTargetInput): void {
    if (this.disposed || !store.project) return;
    this.syncState();
    const normalized = normalizeTakeoffWorkspaceTarget(target);
    this.state = applyTakeoffWorkspaceTarget(this.state, normalized);
    this.state = applyTakeoffTargetSelection(this.state, normalized, store.project);
    const shell = this.ensureShell();
    this.show();
    shell.closeHelp();
    this.render({ target: normalized, focus: "target" });
  }

  private syncState(): boolean {
    const identity = takeoffWorkspaceProjectIdentity(store.project);
    if (identity === this.state.projectIdentity) return false;
    this.state = syncTakeoffWorkspaceSession(this.state, identity);
    return true;
  }

  private onStoreChange(): void {
    if (this.disposed) return;
    if (!store.project) {
      this.state = syncTakeoffWorkspaceSession(this.state, "");
      this.renderedReadOnly = null;
      this.renderedRevision = null;
      this.renderedPage = null;
      if (this.opened) this.close();
      else this.shell?.updateSummary();
      return;
    }
    const changed = this.syncState();
    if (!this.opened || !this.shell) return;
    const readOnlyChanged = this.renderedReadOnly !== store.readOnly;
    const dataChanged = this.renderedRevision !== store.revision;
    const pageChanged = this.renderedPage !== store.ui.page;
    const activeDataChanged =
      (this.state.view === "schedules" && dataChanged) ||
      (this.state.view === "order" && (dataChanged || pageChanged));
    if (changed || readOnlyChanged || activeDataChanged) {
      this.render({ focus: "none" });
    } else {
      this.shell.updateSummary();
    }
  }

  private onLanguageChanged(): void {
    if (this.disposed || !this.shell) return;
    const previous = this.shell;
    const active = document.activeElement;
    const focusInside = active instanceof HTMLElement && previous.root.contains(active);
    const focusIdentity = this.opened && focusInside ? captureWorkspaceFocusIdentity(active) : null;
    const next = this.buildShell();
    this.shell = next;
    this.options.host.replaceChildren(next.root);
    previous.dispose();
    if (!this.opened) return;
    this.render({ focus: "none" });
    if (!focusInside) return;
    const target = findWorkspaceFocusTarget(next.root, focusIdentity);
    if (!focusWorkspaceNodeIfPossible(target)) next.focusActiveTab();
  }

  private render(options: RenderOptions = {}): void {
    const shell = this.shell;
    if (this.disposed || !store.project || !shell) return;
    this.syncState();
    this.state = resolveTakeoffWorkspaceSessionSelection(this.state, store.project, store.revision);
    this.renderedReadOnly = store.readOnly;
    this.renderedRevision = store.revision;
    this.renderedPage = store.ui.page;
    shell.render({
      view: this.state.view,
      section: this.state.definitionsSection,
      readOnly: store.readOnly,
      selectedScheduleId: this.state.selectedScheduleId,
      selectedRowId: this.state.selectedRowIds[0] ?? null,
      orderSelectedRowKey: this.state.orderSelectedRowKey,
      orderKpiTrace: this.state.orderKpiTrace,
      scheduleRailSearch: this.state.scheduleRailSearch,
      scheduleViews: this.state.scheduleViews,
      collapsedGroups: this.state.collapsedGroups,
      target: options.target ?? null,
      definitionsObjectsFilter: this.state.definitionsObjectsFilter,
      definitionsFieldsFilter: this.state.definitionsFieldsFilter,
      definitionsObjectSelection: this.state.definitionsObjectSelection,
      definitionsFieldSelection: this.state.definitionsFieldSelection,
      definitionsCardSelection: this.state.definitionsCardSelection,
      focus: options.focus ?? "none",
    });
  }
}

let active: Controller | null = null;

/** Attaches the workspace to the shell host; called once by App. */
export function attachTakeoffWorkspace(options: TakeoffWorkspaceHost): TakeoffWorkspaceController {
  active?.dispose();
  const controller = new Controller(options);
  active = controller;
  return controller;
}

/** Public entry: resumes the remembered session view or an explicit target. */
export function openTakeoffWorkspace(target?: unknown): boolean {
  return active?.open(target) ?? false;
}

export function closeTakeoffWorkspace(): void {
  active?.close();
}

export function isTakeoffWorkspaceOpen(): boolean {
  return active?.isOpen() ?? false;
}
