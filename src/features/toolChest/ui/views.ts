import { t } from "../../../i18n";
import type { ToolChestTool, ToolSet } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { openSaveAsTemplateDialog, openTakeoffTemplateWizard } from "../../takeoffTemplates";
import {
  favouriteTools,
  searchTools,
  type ToolSearchHit,
  type ToolChestSource,
} from "../model/sourceFilter";
import { starterToolSet } from "../model/starters";
import { TOOL_TYPE_META } from "../model/tool";
import { applyTemplateRef, systemTemplateEntries } from "../templates";
import { getArmedTool } from "../placing";
import {
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  makeStarterOwn,
  setsForHome,
} from "../state";
import { setToolFavouriteForHome } from "../tools";
import { openSaveToolDialog } from "./saveDialog";
import { handleGridKeys, renderToolTile, templateResolvesForTile } from "./tiles";
import { showSetMenu } from "./menus";
import { activateTile, showSystemTileMenu, showTileMenu } from "./tileMenus";

/**
 * Panel main-column views (search, starter, system templates, favourites,
 * recent, own sets) with the tile grid's keyboard navigation. Presentation
 * only; menus and writes live in `menus.ts`/`tileMenus.ts` and controllers.
 */

export interface PanelHostCallbacks {
  refresh: () => void;
  createSet: () => void;
}

function homeLabel(home: ToolChestSource | "starter"): string {
  return t(
    home === "project"
      ? "toolChest.sources.project"
      : home === "starter"
        ? "toolChest.sources.starter"
        : "toolChest.sources.local",
  );
}

function typeWord(type: ToolChestTool["type"]): string {
  return t(TOOL_TYPE_META[type].labelKey);
}

/* ---------------- Main column ---------------- */

export function renderMain(main: HTMLElement, callbacks: PanelHostCallbacks): void {
  main.replaceChildren();
  const state = getToolChestState();
  const projectSets = getProjectToolSets();
  const localSets = getLocalToolSets();

  if (!state.sources.project && !state.sources.local) {
    main.append(el("p", "toolchest-sources-off", t("toolChest.sourcesOffHint")));
  }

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
    case "starter":
      renderStarter(main, callbacks, projectSets, localSets);
      return;
    case "system":
      renderSystem(main, callbacks);
      return;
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
        const set =
          ref.source === "starter"
            ? starterToolSet()
            : setsForHome(ref.source as ToolChestSource).find((entry) => entry.id === ref.setId);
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
        main.append(el("p", "toolchest-empty", t("toolChest.noSetsHint")));
        return;
      }
      renderOwnSet(main, callbacks, home, set);
      return;
    }
  }
}

function renderStarter(
  main: HTMLElement,
  callbacks: PanelHostCallbacks,
  projectSets: ToolSet[],
  localSets: ToolSet[],
): void {
  const starter = starterToolSet();
  if (projectSets.length === 0 && localSets.length === 0) {
    const firstRun = el("div", "toolchest-first-run");
    firstRun.append(el("strong", "", t("toolChest.firstRunTitle")));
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
  const header = el("div", "toolchest-set-header");
  header.append(
    el("strong", "", starter.name),
    el("span", "settings-badge", t("toolChest.home.starter")),
    el("span", "toolchest-set-count", t("toolChest.toolCount", { count: starter.tools.length })),
  );
  const desc = el("p", "toolchest-set-description", starter.description ?? "");
  const makeOwnRow = el("div", "toolchest-starter-actions");
  for (const home of ["project", "local"] as const) {
    const btn = el(
      "button",
      "btn btn-small",
      `${t("toolChest.makeOwn")} · ${homeLabel(home)}`,
    ) as HTMLButtonElement;
    btn.type = "button";
    btn.disabled = home === "project" && (!store.project || store.readOnly);
    btn.addEventListener("click", () => {
      const made = makeStarterOwn(home);
      if (made) {
        toast(t("toolChest.copyCreated", { source: t("toolChest.sources.starter") }), "success");
        const skipped = starter.tools.filter((tool) => tool.type === "templateRef").length;
        if (skipped > 0) {
          toast(t("toolChest.templateRefsSkipped", { count: skipped }), "info");
        }
        callbacks.refresh();
      }
    });
    makeOwnRow.append(btn);
  }
  main.append(header, desc, makeOwnRow);
  const hits: ToolSearchHit[] = starter.tools.map((tool) => ({
    source: "starter",
    set: starter,
    tool,
  }));
  main.append(toolGrid(hits, callbacks, "starter"));
}

function renderSystem(main: HTMLElement, callbacks: PanelHostCallbacks): void {
  const header = el("div", "toolchest-set-header");
  header.append(
    el("strong", "", t("toolChest.sources.system")),
    el("span", "settings-badge", t("toolChest.home.system")),
  );
  const actions = el("div", "toolchest-starter-actions");
  const useBtn = el(
    "button",
    "btn btn-small btn-primary",
    t("toolChest.templateApply"),
  ) as HTMLButtonElement;
  useBtn.type = "button";
  useBtn.addEventListener("click", () => void openTakeoffTemplateWizard());
  const saveBtn = el("button", "btn btn-small", t("toolChest.templateSaveAs")) as HTMLButtonElement;
  saveBtn.type = "button";
  saveBtn.addEventListener("click", () => void openSaveAsTemplateDialog());
  actions.append(useBtn, saveBtn);
  main.append(header, el("p", "toolchest-set-description", t("toolChest.systemReadOnly")), actions);

  const grid = el("div", "toolchest-grid");
  grid.setAttribute("role", "grid");
  grid.setAttribute("aria-label", t("toolChest.title"));
  for (const entry of systemTemplateEntries()) {
    const ownerWord = t(
      entry.owner === "project"
        ? "toolChest.templateProject"
        : entry.owner === "local"
          ? "toolChest.templateLocal"
          : "toolChest.templateFactory",
    );
    const synthetic: ToolChestTool = {
      id: `system_${entry.owner}_${entry.id}`,
      name: entry.name,
      type: "templateRef",
      mode: "apply",
      templateRef: { owner: entry.owner, templateId: entry.id },
      tags: [],
      favorite: false,
      createdAt: "",
      updatedAt: "",
    };
    grid.append(
      renderToolTile({
        tool: synthetic,
        sourceLabel: ownerWord,
        setName: t("toolChest.sources.system"),
        armed: false,
        onActivate: () =>
          void applyTemplateRef(
            { owner: entry.owner, templateId: entry.id },
            entry.owner === "project" ? "project" : "local",
          ),
        onMenu: (anchor) =>
          showSystemTileMenu(anchor, entry.owner, entry.id, entry.name, callbacks.refresh),
      }),
    );
  }
  if (!grid.childElementCount) {
    grid.append(el("p", "toolchest-empty", t("toolChest.noSetsHint")));
  } else {
    const first = grid.querySelector<HTMLElement>("[data-tool-id]");
    if (first) first.tabIndex = 0;
    bindGridNavigation(grid);
  }
  main.append(grid);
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
  const menuBtn = el("button", "toolchest-icon-btn") as HTMLButtonElement;
  menuBtn.type = "button";
  menuBtn.innerHTML = icon("moreHorizontal", 15);
  menuBtn.title = t("toolChest.setMenu");
  menuBtn.setAttribute("aria-label", t("toolChest.setMenu"));
  menuBtn.addEventListener("click", () =>
    showSetMenu(menuBtn, { kind: "set", source: home, setId: set.id }, callbacks.refresh),
  );
  header.append(menuBtn);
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

function toolGrid(
  hits: ToolSearchHit[],
  callbacks: PanelHostCallbacks,
  starterSet?: "starter",
): HTMLElement {
  const grid = el("div", "toolchest-grid");
  grid.setAttribute("role", "grid");
  grid.setAttribute("aria-label", t("toolChest.title"));
  const armed = getArmedTool();
  hits.forEach((hit) => {
    const isStarter = starterSet === "starter" || hit.source === "starter";
    const source: ToolChestSource | "starter" = isStarter ? "starter" : hit.source;
    const isArmed =
      armed !== null &&
      armed.tool.id === hit.tool.id &&
      armed.setId === hit.set.id &&
      armed.source === source;
    grid.append(
      renderToolTile({
        tool: hit.tool,
        sourceLabel: isStarter ? t("toolChest.home.starter") : homeLabel(hit.source),
        setName: hit.set.name,
        armed: isArmed,
        missingTemplate:
          hit.tool.type === "templateRef" &&
          !templateResolvesForTile(hit.tool, source === "starter" ? "project" : source),
        dragRef:
          hit.tool.type === "templateRef"
            ? undefined
            : { source: hit.source, setId: hit.set.id, toolId: hit.tool.id },
        onActivate: () => void activateTile(hit, source, callbacks.refresh),
        onMenu: (anchor) => showTileMenu(anchor, hit, source, callbacks.refresh),
        onToggleFavorite:
          isStarter || store.readOnly
            ? undefined
            : () => {
                const home = hit.source as ToolChestSource;
                const current = setsForHome(home)
                  .find((set) => set.id === hit.set.id)
                  ?.tools.find((tool) => tool.id === hit.tool.id);
                if (current) {
                  setToolFavouriteForHome(home, hit.set.id, hit.tool.id, !current.favorite);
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
