import { t } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { filtersFromState, hasActiveQuery, visibleGroupSections } from "../../model/manager";
import { renderBulkBar } from "./bulkBar";
import { renderGallery } from "./cards";
import type { ManagerContext } from "./context";
import { renderEmptySet, renderNoResults } from "./empty";
import { renderInspector } from "./inspector";
import { renderNoSetsView } from "./noSets";
import { renderTable } from "./table";

/** Library layout construction and content/empty/no-results dispatch. */

export interface LibraryHosts {
  layout: HTMLElement;
  sidebar: HTMLElement;
  main: HTMLElement;
  hero: HTMLElement;
  toolbar: HTMLElement;
  content: HTMLElement;
  bulk: HTMLElement;
  inspector: HTMLElement;
}

export function buildLibraryLayout(): LibraryHosts {
  const layout = el("div", "mgr-library-layout ws-layout");
  layout.setAttribute("role", "tabpanel");
  layout.id = "mgr-panel-library";
  layout.setAttribute("aria-labelledby", "mgr-tab-library");
  const sidebar = el("aside", "mgr-sidebar ws-rail");
  sidebar.setAttribute("aria-label", t("toolChest.mgr.tab.library"));
  const main = el("section", "mgr-main ws-main");
  main.setAttribute("aria-label", t("toolChest.mgr.tab.library"));
  const hero = el("div", "mgr-hero-host");
  const toolbar = el("div", "mgr-toolbar-host ws-toolbar");
  const content = el("div", "mgr-content");
  const bulk = el("div", "mgr-bulk-host");
  const inspector = el("aside", "mgr-inspector");
  inspector.setAttribute("aria-label", t("toolChest.mgr.insp.selectedTool"));
  main.append(hero, toolbar, content, bulk);
  layout.append(sidebar, main, inspector);
  return { layout, sidebar, main, hero, toolbar, content, bulk, inspector };
}

export function paintContentView(
  ctx: ManagerContext,
  content: HTMLElement,
  bulk: HTMLElement,
  inspector: HTMLElement,
): void {
  content.replaceChildren();
  bulk.replaceChildren();
  const current = ctx.currentSet();
  if (!current) {
    renderNoSetsView(ctx, content);
    renderInspector(ctx, inspector);
    return;
  }
  const { home, set } = current;
  const filters = filtersFromState(ctx.state);
  const sections = visibleGroupSections(set, filters);
  const totalVisible = sections.reduce((sum, section) => sum + section.tools.length, 0);
  if (set.tools.length === 0) {
    renderEmptySet(ctx, content, home, set);
  } else if (hasActiveQuery(filters) && totalVisible === 0) {
    renderNoResults(ctx, content, set);
  } else if (ctx.state.view === "table") {
    renderTable(ctx, home, set, sections, content);
  } else {
    renderGallery(ctx, home, set, sections, content);
  }
  renderBulkBar(ctx, bulk, home, set);
  renderInspector(ctx, inspector);
}
