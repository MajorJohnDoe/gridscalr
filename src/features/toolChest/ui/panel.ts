import { t } from "../../../i18n";
import type { ToolChestSource } from "../model/sourceFilter";
import { favouriteTools, setsForSource } from "../model/sourceFilter";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { disarmTool, getArmedTool, setArmedRepeat } from "../placing";
import {
  armedNeedsUser,
  armedOverrideKeys,
  armedTokenUser,
  resetArmedOverrides,
  setArmedTokenUser,
} from "../overrides";
import {
  closeToolChestPanel,
  createSetForHome,
  ensureToolChestSelection,
  getLocalToolSets,
  getProjectToolSets,
  getToolChestState,
  reorderSetForHome,
  selectToolChestSet,
  setToolChestSearch,
  setToolChestSources,
} from "../state";
import { moveToolBetweenOwnSets } from "../tools";
import {
  initializeLocalLibrary,
  loadLocalToolSetsWithReport,
  localLibrarySnapshotView,
  TOOL_CHEST_LIBRARY_LIMIT,
} from "../io/localLibrary";
import { openSetEditorDialog } from "./setEditor";
import { renderSetRail, type SetRailSetEntry } from "./setRail";
import { renderMain } from "./views";
import { showSetMenu } from "./menus";
import { openToolChestManagerDialog } from "./manager";
import { installToolChestImageDrop } from "./imageDrop";
import { ensureToolChestPanelRefresh } from "./panelRefresh";

/**
 * Verktygslådan docked panel shell (v8 language): dark header with title,
 * gear and close; a labelled source filter (Projektet / Den här datorn)
 * with at least one source always active; search directly below; an armed
 * tool ribbon; then the set rail and the main column from `views.ts`.
 * Presentation and events only — writes go through the controller modules.
 */

function homeLabel(home: ToolChestSource): string {
  return t(home === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

function isProjectReadOnly(home: ToolChestSource): boolean {
  return home === "project" && store.readOnly;
}

function sourceAnnouncement(sources: { project: boolean; local: boolean }): string {
  const words: string[] = [];
  if (sources.project) words.push(t("toolChest.sources.project"));
  if (sources.local) words.push(t("toolChest.sources.local"));
  return `${t("toolChest.sourcesLabel")} ${words.join(" + ")}`;
}

export function renderToolChestPanel(host: HTMLElement): void {
  ensureToolChestPanelRefresh(host, renderToolChestPanel);
  const activeElement = document.activeElement;
  const searchFocus =
    activeElement instanceof HTMLInputElement &&
    activeElement.classList.contains("toolchest-search-input") &&
    host.contains(activeElement)
      ? { start: activeElement.selectionStart, end: activeElement.selectionEnd }
      : null;
  if (!localLibrarySnapshotView().initialized) {
    void initializeLocalLibrary().then(() => {
      if (host.isConnected) renderToolChestPanel(host);
    });
  }
  const state = getToolChestState();
  const projectSets = getProjectToolSets();
  const localSets = getLocalToolSets();
  ensureToolChestSelection(projectSets, localSets);
  const railSets: SetRailSetEntry[] = setsForSource(state.sources, projectSets, localSets);
  const favourites = favouriteTools(state.sources, projectSets, localSets);

  // The hidden live region is a stable sibling outside the re-rendered panel
  // subtree so an announcement survives every replaceChildren cycle.
  let liveStatus = [...host.children].find(
    (child): child is HTMLElement =>
      child instanceof HTMLElement && child.classList.contains("toolchest-sources-status"),
  );
  if (!liveStatus) {
    liveStatus = el("div", "toolchest-sources-status toolchest-sr-only");
    liveStatus.setAttribute("role", "status");
    liveStatus.setAttribute("aria-live", "polite");
  }
  for (const child of [...host.children]) {
    if (child !== liveStatus) child.remove();
  }
  if (liveStatus.parentElement !== host) host.append(liveStatus);

  const panel = el("div", "toolchest-panel");
  installToolChestImageDrop(panel, { refresh: () => renderToolChestPanel(host) });
  host.append(panel);

  /* Header */
  const header = el("div", "toolchest-header");
  const title = el("div", "toolchest-title");
  title.innerHTML = icon("toolbox", 16);
  title.append(el("span", "", t("toolChest.title")));
  const gear = el("button", "toolchest-icon-btn") as HTMLButtonElement;
  gear.type = "button";
  gear.innerHTML = icon("settings", 15);
  gear.title = t("toolChest.manage");
  gear.setAttribute("aria-label", t("toolChest.manage"));
  gear.dataset.toolchestManage = "";
  gear.addEventListener("click", () => openToolChestManagerDialog());
  const close = el("button", "toolchest-icon-btn") as HTMLButtonElement;
  close.type = "button";
  close.innerHTML = icon("close", 15);
  close.title = t("toolChest.closePanel");
  close.setAttribute("aria-label", t("toolChest.closePanel"));
  close.addEventListener("click", () => closeToolChestPanel());
  header.append(title, gear, close);
  panel.append(header);

  /* Source multi-select with a visible label; at least one source stays on. */
  const sourceRow = el("div", "toolchest-sources");
  sourceRow.setAttribute("role", "group");
  const sourceLabelId = "toolchest-sources-label";
  const sourceLabel = el("span", "toolchest-sources-label", t("toolChest.sourcesLabel"));
  sourceLabel.id = sourceLabelId;
  sourceRow.setAttribute("aria-labelledby", sourceLabelId);
  sourceRow.append(sourceLabel);
  const activeCount = Number(state.sources.project) + Number(state.sources.local);
  for (const home of ["project", "local"] as const) {
    const active = state.sources[home];
    const pill = el(
      "button",
      `toolchest-source-pill${active ? " is-active" : ""}`,
    ) as HTMLButtonElement;
    pill.type = "button";
    pill.setAttribute("aria-pressed", String(active));
    pill.innerHTML = `${icon(active ? "check" : "plus", 12)}<span>${homeLabel(home)}</span>`;
    if (active && activeCount === 1) pill.title = t("toolChest.sourcesMinOne");
    pill.addEventListener("click", () => {
      if (
        state.sources[home] &&
        Number(state.sources.project) + Number(state.sources.local) === 1
      ) {
        liveStatus.textContent = t("toolChest.sourcesMinOne");
        return;
      }
      const next = { ...state.sources, [home]: !state.sources[home] };
      setToolChestSources(next);
      renderToolChestPanel(host);
    });
    sourceRow.append(pill);
  }
  panel.append(sourceRow);
  liveStatus.textContent = sourceAnnouncement(state.sources);

  const localReport = loadLocalToolSetsWithReport();
  if (localReport.dropped > 0) {
    const truncated = el(
      "div",
      "toolchest-local-warning",
      t("toolChest.localTruncated", {
        count: localReport.dropped,
        limit: TOOL_CHEST_LIBRARY_LIMIT,
      }),
    );
    truncated.setAttribute("role", "status");
    panel.append(truncated);
  }

  /* Search */
  const searchRow = el("div", "toolchest-search");
  const searchInput = el("input", "input toolchest-search-input") as HTMLInputElement;
  searchInput.type = "search";
  searchInput.value = state.search;
  searchInput.placeholder = t("toolChest.searchPlaceholder");
  searchInput.setAttribute("aria-label", t("toolChest.searchLabel"));
  const clearBtn = el("button", "toolchest-icon-btn toolchest-search-clear") as HTMLButtonElement;
  clearBtn.type = "button";
  clearBtn.innerHTML = icon("close", 13);
  clearBtn.title = t("toolChest.clearSearch");
  clearBtn.setAttribute("aria-label", t("toolChest.clearSearch"));
  clearBtn.hidden = !state.search;
  clearBtn.addEventListener("click", () => {
    setToolChestSearch("");
    renderToolChestPanel(host);
    searchInputRefocus(host);
  });
  searchRow.append(searchInput, clearBtn);
  panel.append(searchRow);

  /* Armed ribbon */
  const armed = getArmedTool();
  if (armed && store.project) {
    const ribbon = el("div", "toolchest-armed-ribbon");
    ribbon.append(
      el(
        "span",
        "toolchest-armed-name",
        t("toolChest.armed", {
          name: armed.tool.name,
          mode: t(armed.tool.mode === "copy" ? "toolChest.mode.copy" : "toolChest.mode.properties"),
        }),
      ),
    );
    const overrides = armedOverrideKeys(armed);
    if (overrides.length) {
      const marker = el(
        "span",
        "toolchest-override-marker",
        t("toolChest.overridesActive", { count: overrides.length }),
      );
      marker.dataset.overrides = overrides.join(",");
      const reset = el("button", "btn btn-small btn-ghost toolchest-reset-overrides");
      reset.type = "button";
      reset.textContent = t("toolChest.resetOverrides");
      reset.addEventListener("click", () => {
        resetArmedOverrides(armed);
        renderToolChestPanel(host);
      });
      ribbon.append(marker, reset);
    }
    if (armedNeedsUser(armed)) {
      const tokenInput = el("input", "input toolchest-token-override") as HTMLInputElement;
      tokenInput.type = "text";
      tokenInput.value = armedTokenUser(armed);
      tokenInput.maxLength = 80;
      tokenInput.title = t("toolChest.tokenOverride");
      tokenInput.setAttribute("aria-label", t("toolChest.tokenOverride"));
      tokenInput.addEventListener("change", () => {
        setArmedTokenUser(tokenInput.value);
        renderToolChestPanel(host);
      });
      ribbon.append(tokenInput);
    }
    const repeatBtn = el("button", "btn btn-small btn-ghost") as HTMLButtonElement;
    repeatBtn.type = "button";
    repeatBtn.textContent = t("toolChest.repeat");
    repeatBtn.setAttribute("aria-pressed", String(armed.repeat));
    repeatBtn.classList.toggle("is-active", armed.repeat);
    repeatBtn.addEventListener("click", () => {
      setArmedRepeat(!armed.repeat);
      renderToolChestPanel(host);
    });
    const cancelBtn = el("button", "btn btn-small btn-ghost") as HTMLButtonElement;
    cancelBtn.type = "button";
    cancelBtn.textContent = t("toolChest.cancelArmed");
    cancelBtn.addEventListener("click", () => {
      disarmTool();
      renderToolChestPanel(host);
    });
    ribbon.append(repeatBtn, cancelBtn);
    panel.append(ribbon);
  }

  /* Body: rail + main */
  const body = el("div", "toolchest-body");
  const railHost = el("div", "toolchest-rail-host");
  const main = el("div", "toolchest-main");
  body.append(railHost, main);
  panel.append(body);

  const refreshMain = () =>
    renderMain(main, {
      refresh: () => renderToolChestPanel(host),
      createSet: () => void createSetFlow(host),
    });
  searchInput.addEventListener("input", () => {
    setToolChestSearch(searchInput.value);
    clearBtn.hidden = !searchInput.value;
    // Narrow the grid live; the input itself is not rebuilt so focus stays.
    refreshMain();
  });

  renderSetRail(railHost, {
    sets: railSets,
    selection: state.selection,
    favouriteCount: favourites.length,
    recentCount: state.recent.length,
    canEditProjectSets: !store.readOnly,
    onSelect: (selection) => {
      selectToolChestSet(selection);
      renderToolChestPanel(host);
    },
    onNewSet: () => void createSetFlow(host),
    onReorder: (source, setId, step) => {
      reorderSetForHome(source, setId, step);
      renderToolChestPanel(host);
    },
    onDropTool: (source, fromSetId, toolId, toSetId) => {
      if (isProjectReadOnly(source)) return;
      moveToolBetweenOwnSets(source, fromSetId, toSetId, toolId);
      renderToolChestPanel(host);
    },
    onMenu: (anchor, selection) => showSetMenu(anchor, selection, () => renderToolChestPanel(host)),
  });

  refreshMain();

  if (searchFocus) {
    const input = host.querySelector<HTMLInputElement>(".toolchest-search-input");
    if (input) {
      input.focus({ preventScroll: true });
      if (searchFocus.start !== null && searchFocus.end !== null) {
        try {
          input.setSelectionRange(searchFocus.start, searchFocus.end);
        } catch {
          // Some engine/input combinations do not expose a selection.
        }
      }
    }
  }
}

function searchInputRefocus(host: HTMLElement): void {
  const input = host.querySelector<HTMLInputElement>(".toolchest-search-input");
  input?.focus();
}

async function createSetFlow(host: HTMLElement): Promise<void> {
  const projectAvailable = Boolean(store.project) && !store.readOnly;
  const home: ToolChestSource = projectAvailable ? "project" : "local";
  const edited = await openSetEditorDialog({ home, canChooseHome: true, projectAvailable });
  if (!edited) return;
  if (isProjectReadOnly(edited.home)) {
    toast(t("viewOnly.disabled"), "warning");
    return;
  }
  if (!createSetForHome(edited.home, edited)) return;
  toast(t("toolChest.setCreated"), "success");
  renderToolChestPanel(host);
}
