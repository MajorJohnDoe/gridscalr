import {
  layerLockedOnPage,
  layerVisibleOnPage,
  setLayerLockedOnPage,
  setLayerVisibleOnPage,
} from "../model/layers";
import { buildLayerHierarchy } from "../model/layerHierarchy";
import { store } from "../state/store";
import { pageIdAt } from "../model/pages";
import { pageProvenanceSection, pageProvenanceSummary } from "../features/importProvenance";
import { isSummaryOpen, renderSummaryPanel, setSummaryOpen } from "../features/schedules";
import { openTakeoffSettingsDialog } from "../features/takeoffSettings";
import { openTakeoffDialog } from "../features/takeoffDialog";
import { clear, el } from "./dom";
import { icon } from "./icons";
import type { PanelActions } from "./panels";
import type { ShellRefs } from "./shell";
import { selectionSection } from "./selectionInspector";
import { inspectorGroup } from "./inspector/sections";
import { appendLayerDetailFields, deleteLayerButton } from "./inspector/layerStrip";
import { openSettingsDialog } from "./settingsDialog";
import { setInspectorCollapsed } from "./sidebar";
import { t } from "../i18n";
import { disableEditingControls, viewOnlyPanelNote } from "../features/viewOnly";

export function renderInspector(refs: ShellRefs, actions: PanelActions): void {
  const previousScroll =
    refs.inspector.querySelector<HTMLElement>(".schedules-table-wrap")?.scrollTop ?? 0;
  // The Takeoff toolbar is rebuilt with the panel, so remember which control
  // had focus before clearing it. Without this, choosing a schedule, changing a
  // filter or closing the roles/builder dialog drops focus to the page body.
  const active = document.activeElement;
  const summaryFocus =
    active instanceof HTMLElement && active.closest(".schedules-panel")
      ? (active.dataset.summaryFocus ?? null)
      : null;
  clear(refs.inspector);
  const header = el("div", "inspector-header");
  const tabs = el("div", "inspector-tabs");
  const summaryMode = isSummaryOpen() && Boolean(store.project);
  const propertiesTab = el(
    "button",
    `inspector-tab${summaryMode ? "" : " is-active"}`,
    t("shell.properties"),
  );
  propertiesTab.type = "button";
  propertiesTab.setAttribute("aria-pressed", String(!summaryMode));
  propertiesTab.title = t("inspector.layerSelectionProps");
  propertiesTab.addEventListener("click", () => {
    setSummaryOpen(false);
    actions.refresh();
  });
  const summaryTab = el(
    "button",
    `inspector-tab${summaryMode ? " is-active" : ""}`,
    t("schedules.title"),
  );
  summaryTab.type = "button";
  summaryTab.setAttribute("aria-pressed", String(summaryMode));
  summaryTab.title = t("schedules.tabTitle");
  summaryTab.disabled = !store.project;
  summaryTab.addEventListener("click", () => {
    setSummaryOpen(true);
    actions.refresh();
  });
  const settingsTab = el("button", "inspector-tab", t("inspector.projectSettings"));
  settingsTab.type = "button";
  settingsTab.setAttribute("aria-pressed", "false");
  settingsTab.title = store.readOnly
    ? `${t("inspector.settingsTitle")} · ${t("viewOnly.disabled")}`
    : t("inspector.settingsTitle");
  settingsTab.disabled = !store.project || store.readOnly;
  settingsTab.addEventListener("click", () => openSettingsDialog());
  tabs.append(propertiesTab, summaryTab, settingsTab);
  const headerActions = el("span", "inspector-header-actions");
  const collapse = el("button", "icon-btn inspector-settings");
  collapse.type = "button";
  collapse.title = t("inspector.hidePropertiesTitle");
  collapse.setAttribute("aria-label", t("inspector.hideProperties"));
  collapse.innerHTML = icon("chevronRight", 14);
  collapse.addEventListener("click", () => setInspectorCollapsed(true));
  headerActions.append(collapse);
  header.append(tabs, headerActions);
  refs.inspector.append(header);
  const project = store.project;
  if (!project) {
    const note = el("div", "empty-note");
    note.innerHTML = `${icon("info", 26)}<div>${t("inspector.openDrawingNote")}</div>`;
    refs.inspector.append(note);
    return;
  }

  if (isSummaryOpen()) {
    refs.inspector.setAttribute("aria-label", t("schedules.title"));
    const panel = renderSummaryPanel(
      {
        navigateToItem: actions.navigateToItem,
        goToPage: (page) => actions.goToPage(page, true),
        openSpaces: actions.openSpaces,
        pageSize: actions.getPageSize,
        refresh: actions.refresh,
        exportScheduleCsv: actions.exportScheduleCsv,
        importScheduleCsv: actions.importScheduleCsv,
        openTakeoffSettings: (tab, focusId) =>
          openTakeoffSettingsDialog({ tab, focusId }).then(() => actions.refresh()),
        openTakeoffDialog: () =>
          openTakeoffDialog({
            openSpaces: actions.openSpaces,
            onShowTakeoffExcluded: actions.showTakeoffExcludedMarkups,
            refresh: actions.refresh,
          }).then(() => actions.refresh()),
      },
      previousScroll,
    );
    refs.inspector.append(panel);
    if (summaryFocus) {
      panel
        .querySelector<HTMLElement>(`[data-summary-focus="${summaryFocus}"]`)
        ?.focus({ preventScroll: true });
    }
    return;
  }
  refs.inspector.setAttribute("aria-label", t("shell.properties"));

  const selection = selectionSection(project, actions);
  // With a selection, the compact layer strip in the sticky region replaces
  // the full Active-layer section (which returns when nothing is selected).
  const layerSection = store.ui.selection.length ? null : activeLayerSection(project, actions);
  const currentPageId = pageIdAt(project, store.ui.page);
  const provenance = currentPageId ? pageProvenanceSection(project, currentPageId) : null;
  if (store.readOnly) {
    refs.inspector.append(viewOnlyPanelNote());
    disableEditingControls(selection, true);
    // Disclosure controls (group expand/collapse heads, section tabs, the
    // label-state chip and the layer overflow button) only reveal
    // already-rendered, read-only content, so they stay
    // operable in view-only — the provenance group below was never disabled,
    // and collapsed sections must be inspectable too. Scoped to the
    // inspector via the marker attribute; the shared helper is unchanged
    // for its other callers.
    for (const disclosure of selection.querySelectorAll<HTMLButtonElement>(
      "[data-inspector-disclosure]",
    )) {
      disclosure.disabled = false;
    }
    if (layerSection) disableEditingControls(layerSection, true);
  }
  refs.inspector.append(selection);
  if (layerSection) refs.inspector.append(layerSection);
  // Imported pages carry a read-only source record; normal pages render no
  // section and no empty heading. With a selection it is a collapsed group
  // below the section-tab content (issue #512), independent of item type and
  // active tab; with no selection it keeps its place at the bottom.
  if (provenance) {
    if (store.ui.selection.length && currentPageId) {
      const summary = pageProvenanceSummary(project, currentPageId);
      const body = inspectorGroup(refs.inspector, {
        id: "provenance",
        title: t("provenance.title"),
        summary: summary
          ? `${t("inspector.provenanceSummarySource")}: ${summary.sourceProjectShort}`
          : undefined,
        defaultOpen: false,
      });
      body.append(provenance);
    } else {
      refs.inspector.append(provenance);
    }
  }
}

function activeLayerSection(
  project: NonNullable<typeof store.project>,
  actions: PanelActions,
): HTMLElement {
  const section = el("section", "inspector-section active-layer-section");
  const head = el("div", "section-head");
  head.append(el("h2", "", t("inspector.activeLayer")));
  const active = project.layers.find((l) => l.id === project.activeLayerId);
  section.append(head);
  if (!active) {
    section.append(el("div", "empty-note small", t("inspector.noActiveLayer")));
    return section;
  }
  head.append(
    el(
      "span",
      "status-chip",
      active.kind === "measure" ? t("inspector.measurement") : t("inspector.drawing"),
    ),
  );

  appendLayerDetailFields(section, active);

  const toggles = el("div", "field-row");
  const page = store.ui.page;
  const pageId = pageIdAt(project, page) ?? "";
  const hierarchy = buildLayerHierarchy(project.layers);
  const activeVisible = layerVisibleOnPage(active, pageId, hierarchy);
  const activeLocked = layerLockedOnPage(active, pageId, hierarchy);
  const visible = el("button", `toggle inspector-text-toggle${activeVisible ? " is-on" : ""}`);
  visible.type = "button";
  visible.title = t("inspector.visibilityOnPage", { page });
  visible.innerHTML = `${icon(activeVisible ? "eye" : "eyeOff", 13)}<span>${activeVisible ? t("inspector.visibleOnPage", { page }) : t("inspector.hiddenOnPage", { page })}</span>`;
  visible.addEventListener("click", () => {
    store.mutate((project) => {
      const layer = project.layers.find((l) => l.id === active.id);
      if (layer) setLayerVisibleOnPage(layer, pageId, !layerVisibleOnPage(layer, pageId));
    }, "layers");
  });
  const locked = el("button", `toggle inspector-text-toggle${activeLocked ? " is-on" : ""}`);
  locked.type = "button";
  locked.title = t("inspector.lockStateOnPage", { page });
  locked.innerHTML = `${icon(activeLocked ? "lock" : "unlock", 13)}<span>${activeLocked ? t("inspector.lockedOnPage", { page }) : t("inspector.unlockedOnPage", { page })}</span>`;
  locked.addEventListener("click", () => {
    store.mutate((project) => {
      const layer = project.layers.find((l) => l.id === active.id);
      if (layer) setLayerLockedOnPage(layer, pageId, !layerLockedOnPage(layer, pageId));
    }, "layers");
  });
  toggles.append(visible, locked);
  section.append(toggles);

  // A group deletes its whole subtree, so the button and the confirmation
  // name everything that will be removed, not only the layer's own items.
  const deleteLayerBtn = deleteLayerButton(project, active, actions);
  deleteLayerBtn.style.marginTop = "8px";
  section.append(deleteLayerBtn);
  return section;
}
