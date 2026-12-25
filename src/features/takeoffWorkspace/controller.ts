import { LANGUAGE_CHANGED_EVENT } from "../../i18n";
import { store } from "../../state/store";
import {
  applyTakeoffWorkspaceTarget,
  cloneTakeoffWorkspaceSessionState,
  createTakeoffWorkspaceSessionState,
  syncTakeoffWorkspaceSession,
  takeoffWorkspaceProjectIdentity,
  type TakeoffWorkspaceSessionState,
} from "./model/session";
import {
  DEFAULT_TAKEOFF_DEFINITIONS_SECTION,
  type TakeoffDefinitionsSection,
  type TakeoffWorkspaceView,
} from "./model/navigation";
import { createWorkspaceShell, type WorkspaceShell } from "./ui/workspace";

/**
 * Controller of the full-window Mängdningsarbetsyta. It owns the open/closed
 * mode, the session-only navigation state and the project-sync lifecycle;
 * rendering and DOM live in `ui/`, and nothing here writes project data.
 */

export interface TakeoffWorkspaceHost {
  host: HTMLElement;
  /** Lets the shell show this top-level view and hide the drawing workspace. */
  onOpenChange?: (open: boolean) => void;
}

export interface TakeoffWorkspaceController {
  readonly session: TakeoffWorkspaceSessionState;
  isOpen: () => boolean;
  open: (target?: unknown) => boolean;
  close: () => void;
  selectView: (view: TakeoffWorkspaceView) => void;
  selectDefinitionsSection: (section: TakeoffDefinitionsSection) => void;
  dispose: () => void;
}

interface RenderOptions {
  focus?: "tab" | "none";
}

interface FocusIdentity {
  id?: string;
  tab?: string;
  marker?: string;
}

function captureFocusIdentity(active: HTMLElement): FocusIdentity | null {
  const identity: FocusIdentity = {};
  if (active.id) identity.id = active.id;
  if (active.dataset.twsTab) identity.tab = active.dataset.twsTab;
  if (active.dataset.twsFocus) identity.marker = active.dataset.twsFocus;
  return Object.keys(identity).length > 0 ? identity : null;
}

function findFocusTarget(root: HTMLElement, identity: FocusIdentity | null): HTMLElement | null {
  if (!identity) return null;
  const elements = [
    ...root.querySelectorAll<HTMLElement>("[id], [data-tws-tab], [data-tws-focus]"),
  ];
  if (identity.id) {
    const byId = elements.find((node) => node.id === identity.id);
    if (byId) return byId;
  }
  if (identity.tab) {
    const byTab = elements.find((node) => node.dataset.twsTab === identity.tab);
    if (byTab) return byTab;
  }
  if (identity.marker) {
    const byMarker = elements.find((node) => node.dataset.twsFocus === identity.marker);
    if (byMarker) return byMarker;
  }
  return null;
}

function focusIfPossible(node: HTMLElement | null): boolean {
  if (!node || node.hasAttribute("disabled") || !node.isConnected) return false;
  node.focus({ preventScroll: true });
  return document.activeElement === node;
}

class Controller implements TakeoffWorkspaceController {
  private state = createTakeoffWorkspaceSessionState();
  private opened = false;
  private shell: WorkspaceShell | null = null;
  private unsubscribe: () => void;
  private languageListener: () => void;
  private disposed = false;

  constructor(private readonly options: TakeoffWorkspaceHost) {
    options.host.hidden = true;
    this.state = syncTakeoffWorkspaceSession(
      this.state,
      takeoffWorkspaceProjectIdentity(store.project),
    );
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
    if (explicit) this.state = applyTakeoffWorkspaceTarget(this.state, target);
    const wasOpen = this.opened;
    this.ensureShell();
    this.show();
    this.render({ focus: explicit || !wasOpen ? "tab" : "none" });
    return true;
  }

  close(): void {
    if (this.disposed) return;
    if (!this.opened) {
      this.options.host.hidden = true;
      return;
    }
    this.opened = false;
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
    this.render();
  }

  selectDefinitionsSection(section: TakeoffDefinitionsSection): void {
    if (this.disposed || !store.project || !this.shell) return;
    this.syncState();
    if (this.state.view === "definitions" && this.state.definitionsSection === section) return;
    this.state = applyTakeoffWorkspaceTarget(this.state, { view: "definitions", section });
    this.render();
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
      onOpenDefinitions: () =>
        this.open({ view: "definitions", section: DEFAULT_TAKEOFF_DEFINITIONS_SECTION }),
    });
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
      if (this.opened) this.close();
      else this.shell?.updateSummary();
      return;
    }
    const changed = this.syncState();
    if (!this.opened || !this.shell) return;
    if (changed) this.render();
    else this.shell.updateSummary();
  }

  private onLanguageChanged(): void {
    if (this.disposed || !this.shell) return;
    const previous = this.shell;
    const active = document.activeElement;
    const focusInside = active instanceof HTMLElement && previous.root.contains(active);
    const focusIdentity = this.opened && focusInside ? captureFocusIdentity(active) : null;
    const next = this.buildShell();
    this.shell = next;
    this.options.host.replaceChildren(next.root);
    previous.dispose();
    if (!this.opened) return;
    this.render();
    if (!focusInside) return;
    const target = findFocusTarget(next.root, focusIdentity);
    if (!focusIfPossible(target)) next.focusActiveTab();
  }

  private render(options: RenderOptions = {}): void {
    const shell = this.shell;
    if (this.disposed || !store.project || !shell) return;
    this.syncState();
    shell.render({
      view: this.state.view,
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

/** Public entry shared by tests and the later cutover: opens or navigates. */
export function openTakeoffWorkspace(target?: unknown): boolean {
  return active?.open(target) ?? false;
}

export function closeTakeoffWorkspace(): void {
  active?.close();
}

export function isTakeoffWorkspaceOpen(): boolean {
  return active?.isOpen() ?? false;
}
