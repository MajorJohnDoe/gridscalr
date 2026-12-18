import { t } from "../../../i18n";
import type { ToolChestTool, ToolSet } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  favouriteTools,
  searchTools,
  type ToolSearchHit,
  type ToolChestSource,
} from "../model/sourceFilter";
import { TOOL_TYPE_META } from "../model/tool";
import { fieldSetToolSummary } from "../model/fieldSetTool";
import { getArmedTool } from "../placing";
import { getProjectToolSets, getLocalToolSets, getToolChestState, setsForHome } from "../state";
import { setToolFavouriteForHome } from "../tools";
import { openSaveToolDialog } from "./saveDialog";
import { handleGridKeys, renderToolTile, templateResolvesForTile } from "./tiles";
import { showSetMenu } from "./menus";
import { activateTile, showTileMenu } from "./tileMenus";
import { imageToolResourceMissing } from "../imageResources";
import { svgToolResourceMissing } from "../svgResources";
import { selectionToolResourceMissing } from "../selectionResources";
import { openAddImageToolsFlow } from "./imageToolDialog";
import { openAddSvgToolsFlow } from "./svgToolDialog";
import { openFieldSetToolSaveDialog } from "./fieldSetSaveDialog";

/**
 * Panel main-column views (search, favourites, recent, own sets) with the
 * tile grid's keyboard navigation. Presentation only; menus and writes live
 * in `menus.ts`/`tileMenus.ts` and controllers.
 */

export interface PanelHostCallbacks {
  refresh: () => void;
  createSet: () => void;
}

function homeLabel(home: ToolChestSource): string {
  return t(home === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

function typeWord(type: ToolChestTool["type"]): string {
  return t(TOOL_TYPE_META[type].labelKey);
}

/* ---------------- Main column ---------------- */

export function renderMain(main: HTMLElement, callbacks: PanelHostCallbacks): void {
  main.replaceChildren();
  delete main.dataset.toolchestSet;
  delete main.dataset.toolchestSource;
  const state = getToolChestState();
  const projectSets = getProjectToolSets();
  const localSets = getLocalToolSets();

  if (state.search.trim()) {
    const grouped = searchTools(state.sources, projectSets, localSets, state.search, typeWord);
    const total = grouped.project.length + grouped.local.length;
    main.append(
      el("div", "toolchest-results-count", t("toolChest.searchResults", { count: total })),
    );
    if (!total) {
      main.append(el("p", "toolchest-empty", t("toolChest.noSetsHint")));
      return;
    }
    for (const source of ["project", "local"] as const) {
      if (!grouped[source].length) continue;
      main.append(
        el(
          "div",
          "toolchest-group-label",
          t(source === "project" ? "toolChest.groupProject" : "toolChest.groupLocal"),
        ),
      );
      main.append(toolGrid(grouped[source], callbacks));
    }
    return;
  }

  switch (state.selection.kind) {
    case "favourites": {
      const hits = favouriteTools(state.sources, projectSets, localSets);
      main.append(el("div", "toolchest-set-header", t("toolChest.favourites")));
      main.append(
        hits.length
          ? toolGrid(hits, callbacks)
          : el("p", "toolchest-empty", t("toolChest.setEmpty")),
      );
      return;
    }
    case "recent": {
      main.append(el("div", "toolchest-set-header", t("toolChest.recent")));
      const hits: ToolSearchHit[] = [];
      for (const ref of state.recent) {
        const set = setsForHome(ref.source).find((entry) => entry.id === ref.setId);
        const tool = set?.tools.find((entry) => entry.id === ref.toolId);
        if (set && tool) hits.push({ source: ref.source, set, tool });
      }
      main.append(
        hits.length
          ? toolGrid(hits, callbacks)
          : el("p", "toolchest-empty", t("toolChest.setEmpty")),
      );
      return;
    }
    case "set": {
      const selection = state.selection;
      if (selection.kind !== "set") return;
      const home = selection.source;
      const set = setsForHome(home).find((entry) => entry.id === selection.setId);
      if (!set) {
        renderNoOwnSets(main, callbacks);
        return;
      }
      renderOwnSet(main, callbacks, home, set);
      return;
    }
  }
}

function renderNoOwnSets(main: HTMLElement, callbacks: PanelHostCallbacks): void {
  const firstRun = el("div", "toolchest-first-run");
  firstRun.append(
    el("strong", "", t("toolChest.firstRunTitle")),
    el("p", "settings-note", t("toolChest.noSetsHint")),
  );
  const actions = el("div", "toolchest-first-run-actions");
  const newBtn = el(
    "button",
    "btn btn-small btn-primary",
    t("toolChest.newSet"),
  ) as HTMLButtonElement;
  newBtn.type = "button";
  newBtn.addEventListener("click", () => void callbacks.createSet());
  actions.append(newBtn);
  firstRun.append(actions);
  main.append(firstRun);
}

function renderOwnSet(
  main: HTMLElement,
  callbacks: PanelHostCallbacks,
  home: ToolChestSource,
  set: ToolSet,
): void {
  const header = el("div", "toolchest-set-header");
  header.append(
    el("strong", "", set.name),
    el("span", "settings-badge", homeLabel(home)),
    el("span", "toolchest-set-count", t("toolChest.toolCount", { count: set.tools.length })),
  );
  const addImageBtn = el(
    "button",
    "toolchest-icon-btn toolchest-set-image-btn",
  ) as HTMLButtonElement;
  addImageBtn.type = "button";
  addImageBtn.innerHTML = icon("image", 15);
  addImageBtn.title = t("toolChest.image.addAction");
  addImageBtn.setAttribute("aria-label", t("toolChest.image.addAction"));
  addImageBtn.disabled = home === "project" && store.readOnly;
  addImageBtn.addEventListener("click", () => {
    void openAddImageToolsFlow(home, set.id).then((changed) => {
      if (changed) callbacks.refresh();
    });
  });
  const addSvgBtn = el("button", "toolchest-icon-btn toolchest-set-svg-btn") as HTMLButtonElement;
  addSvgBtn.type = "button";
  addSvgBtn.innerHTML = icon("pen", 15);
  addSvgBtn.title = t("toolChest.svg.addAction");
  addSvgBtn.setAttribute("aria-label", t("toolChest.svg.addAction"));
  addSvgBtn.disabled = home === "project" && store.readOnly;
  addSvgBtn.addEventListener("click", () => {
    void openAddSvgToolsFlow(home, set.id).then((changed) => {
      if (changed) callbacks.refresh();
    });
  });
  const addFieldSetBtn = el(
    "button",
    "toolchest-icon-btn toolchest-set-fieldset-btn",
  ) as HTMLButtonElement;
  addFieldSetBtn.type = "button";
  addFieldSetBtn.innerHTML = icon("grid", 15);
  addFieldSetBtn.title = t("toolChest.fieldSet.addAction");
  addFieldSetBtn.setAttribute("aria-label", t("toolChest.fieldSet.addAction"));
  addFieldSetBtn.disabled =
    !store.project || !store.project.fieldSets.length || (home === "project" && store.readOnly);
  addFieldSetBtn.addEventListener("click", () => {
    void openFieldSetToolSaveDialog({ home, setId: set.id }).then((changed) => {
      if (changed) callbacks.refresh();
    });
  });
  const menuBtn = el("button", "toolchest-icon-btn") as HTMLButtonElement;
  menuBtn.type = "button";
  menuBtn.innerHTML = icon("moreHorizontal", 15);
  menuBtn.title = t("toolChest.setMenu");
  menuBtn.setAttribute("aria-label", t("toolChest.setMenu"));
  menuBtn.addEventListener("click", () =>
    showSetMenu(menuBtn, { kind: "set", source: home, setId: set.id }, callbacks.refresh),
  );
  header.append(addImageBtn, addSvgBtn, addFieldSetBtn, menuBtn);
  main.dataset.toolchestSource = home;
  main.dataset.toolchestSet = set.id;
  main.append(header);
  if (set.description) main.append(el("p", "toolchest-set-description", set.description));
  if (store.readOnly && home === "project") {
    main.append(el("p", "toolchest-set-description", t("toolChest.viewOnly")));
  }

  if (!set.tools.length) {
    const empty = el("div", "toolchest-empty-block");
    empty.append(
      el("p", "", t("toolChest.setEmpty")),
      el("p", "settings-note", t("toolChest.setEmptyHint")),
    );
    const saveBtn = el("button", "btn btn-small", t("toolChest.saveAsTool")) as HTMLButtonElement;
    saveBtn.type = "button";
    saveBtn.disabled = home === "project" && store.readOnly;
    saveBtn.addEventListener(
      "click",
      () => void openSaveToolDialog().then(() => callbacks.refresh()),
    );
    empty.append(saveBtn);
    main.append(empty);
    return;
  }
  const hits: ToolSearchHit[] = set.tools.map((tool) => ({ source: home, set, tool }));
  main.append(toolGrid(hits, callbacks));
}

/* ---------------- Grid + keyboard ---------------- */

function toolGrid(hits: ToolSearchHit[], callbacks: PanelHostCallbacks): HTMLElement {
  const grid = el("div", "toolchest-grid");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", t("toolChest.title"));
  const armed = getArmedTool();
  hits.forEach((hit) => {
    const isArmed =
      armed !== null &&
      armed.tool.id === hit.tool.id &&
      armed.setId === hit.set.id &&
      armed.source === hit.source;
    grid.append(
      renderToolTile({
        tool: hit.tool,
        sourceLabel: homeLabel(hit.source),
        source: hit.source,
        setName: hit.set.name,
        armed: isArmed,
        missingTemplate:
          hit.tool.type === "templateRef" && !templateResolvesForTile(hit.tool, hit.source),
        missingImage: hit.tool.type === "image" && imageToolResourceMissing(hit.tool, hit.source),
        missingSvg: hit.tool.type === "svg" && svgToolResourceMissing(hit.tool, hit.source),
        missingFieldSet: hit.tool.type === "fieldSet" && !fieldSetToolSummary(hit.tool),
        missingSelectionResource:
          hit.tool.type === "selection" &&
          selectionToolResourceMissing(hit.tool, hit.source, store.project),
        dragRef:
          hit.tool.type === "templateRef" || hit.tool.type === "fieldSet"
            ? undefined
            : { source: hit.source, setId: hit.set.id, toolId: hit.tool.id },
        onActivate: () => void activateTile(hit, hit.source, callbacks.refresh),
        onMenu: (anchor) => showTileMenu(anchor, hit, hit.source, callbacks.refresh),
        onToggleFavorite: store.readOnly
          ? undefined
          : () => {
              const current = setsForHome(hit.source)
                .find((set) => set.id === hit.set.id)
                ?.tools.find((tool) => tool.id === hit.tool.id);
              if (current) {
                setToolFavouriteForHome(hit.source, hit.set.id, hit.tool.id, !current.favorite);
                callbacks.refresh();
              }
            },
      }),
    );
  });
  const first = grid.querySelector<HTMLElement>("[data-tool-id]");
  if (first) first.tabIndex = 0;
  bindGridNavigation(grid);
  return grid;
}

function bindGridNavigation(grid: HTMLElement): void {
  grid.addEventListener("keydown", (event) => handleGridKeys(grid, event));
  grid.addEventListener("focusin", (event) => {
    const target = event.target as HTMLElement;
    if (target.classList.contains("toolchest-tile")) {
      for (const tile of grid.querySelectorAll<HTMLElement>("[data-tool-id]")) {
        tile.tabIndex = tile === target ? 0 : -1;
      }
    }
  });
}
