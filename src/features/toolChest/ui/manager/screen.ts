import { isEditableTarget } from "../../../../ui/dom";
import { initializeLocalLibrary, localLibrarySnapshotView } from "../../io/localLibrary";
import { ManagerControllerBase } from "./controllerBase";
import { installManagerDragDrop } from "./dragDrop";
import { registerManagerNativeDrop } from "./nativeDrop";
import { renderExchangeTab } from "./exchangeTab";
import { renderHelpTab } from "./helpTab";
import { renderHero } from "./hero";
import { renderInspector } from "./inspector";
import { buildLibraryLayout, paintContentView, type LibraryHosts } from "./libraryFrame";
import { renderPackageTab } from "./packageTab";
import { renderSidebarWithWarning } from "./sidebar";
import { renderStorageTab } from "./storageTab";
import { createTabsNav, type TabsNavHandle } from "./tabsNav";
import { renderToolbar } from "./toolbar";

/**
 * Stateful Tool Chest manager screen. The shared workspace shell and its
 * window behaviour live in `dialogHost`; the base controller owns state and
 * operations, while this screen owns pane rendering, focus and scroll
 * preservation. Every write is delegated to the action/controller layers.
 */

export class ToolChestManager extends ManagerControllerBase {
  private readonly tabsHost: HTMLElement;
  private nav: TabsNavHandle | null = null;
  private cleanupDrag: (() => void) | null = null;
  private cleanupNativeDrop: (() => void) | null = null;
  private keyHandler: ((event: KeyboardEvent) => void) | null = null;
  private hosts: LibraryHosts | null = null;
  private disposed = false;

  constructor(root: HTMLElement, tabsHost: HTMLElement) {
    super(root);
    this.tabsHost = tabsHost;
    this.root.classList.add("mgr-root");
  }

  mount(): void {
    this.nav = createTabsNav(this.tabsHost, (tab) => this.setTab(tab));
    this.cleanupDrag = installManagerDragDrop(this, this.root);
    this.cleanupNativeDrop = registerManagerNativeDrop(this);
    this.keyHandler = (event) => {
      if (event.key !== "/" || isEditableTarget(event.target)) return;
      if (this.state.tab !== "library") return;
      const input = this.root.querySelector<HTMLInputElement>("[data-mgr-search]");
      if (!input) return;
      event.preventDefault();
      input.focus();
      input.select();
    };
    this.root.addEventListener("keydown", this.keyHandler);
    if (!localLibrarySnapshotView().initialized) {
      void initializeLocalLibrary().then(() => {
        if (!this.disposed && this.root.isConnected) this.refresh();
      });
    }
    this.refresh();
  }

  dispose(): void {
    this.disposed = true;
    if (this.keyHandler) this.root.removeEventListener("keydown", this.keyHandler);
    this.cleanupDrag?.();
    this.cleanupDrag = null;
    this.cleanupNativeDrop?.();
    this.cleanupNativeDrop = null;
  }

  refresh(): void {
    this.ensureState();
    this.nav?.update(this.state, this.totalSets());
    if (this.state.tab === "library") {
      this.renderLibrary();
      return;
    }
    this.hosts = null;
    if (this.state.tab === "exchange") renderExchangeTab(this, this.root);
    else if (this.state.tab === "package") renderPackageTab(this, this.root);
    else if (this.state.tab === "storage") renderStorageTab(this, this.root);
    else renderHelpTab(this, this.root);
  }

  private renderLibrary(): void {
    this.root.replaceChildren();
    const hosts = buildLibraryLayout();
    this.hosts = hosts;
    this.root.append(hosts.layout);
    renderSidebarWithWarning(this, hosts.sidebar);
    const current = this.currentSet();
    if (current) {
      renderHero(this, hosts.hero, current.home, current.set);
      renderToolbar(this, hosts.toolbar, current.set);
    } else {
      hosts.hero.replaceChildren();
      hosts.toolbar.replaceChildren();
      hosts.toolbar.hidden = true;
    }
    paintContentView(this, hosts.content, hosts.bulk, hosts.inspector);
  }

  private refreshContentView(): void {
    if (this.state.tab !== "library" || !this.hosts?.content.isConnected) {
      this.refresh();
      return;
    }
    this.ensureState();
    const active = document.activeElement;
    const focusedTool =
      active instanceof Element
        ? active.closest<HTMLElement>("[data-tool-id]")?.dataset.toolId
        : undefined;
    const scrollTop = this.hosts.content.scrollTop;
    paintContentView(this, this.hosts.content, this.hosts.bulk, this.hosts.inspector);
    this.hosts.content.scrollTop = scrollTop;
    this.focusTool(focusedTool);
  }

  private focusTool(toolId: string | undefined): void {
    if (!toolId || !this.hosts?.content) return;
    const nodes = [...this.hosts.content.querySelectorAll<HTMLElement>("[data-tool-id]")];
    const match = nodes.find((node) => node.dataset.toolId === toolId);
    if (match) match.focus({ preventScroll: true });
  }

  refreshMainContent(): void {
    this.refreshContentView();
  }

  refreshSelectionViews(): void {
    this.refreshContentView();
  }

  refreshSidebar(): void {
    if (this.state.tab !== "library" || !this.hosts?.sidebar.isConnected) {
      this.refresh();
      return;
    }
    renderSidebarWithWarning(this, this.hosts.sidebar);
    const current = this.currentSet();
    if (current) renderHero(this, this.hosts.hero, current.home, current.set);
  }

  refreshInspector(): void {
    if (this.state.tab !== "library" || !this.hosts?.inspector.isConnected) {
      this.refresh();
      return;
    }
    renderInspector(this, this.hosts.inspector);
  }
}

export function mountManager(root: HTMLElement, tabsHost: HTMLElement): ToolChestManager {
  const manager = new ToolChestManager(root, tabsHost);
  manager.mount();
  return manager;
}
