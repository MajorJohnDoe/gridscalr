import { loadAppPreferences, saveAppPreferences, type CsvFormat } from "../io/appPreferences";
import { clearRecent, getRecent, isTauri, pathExists, removeRecent } from "../io/platform";
import {
  currentLayerColorDefaults,
  resetLayerColorDefaults,
  saveLayerColorDefaults,
} from "../io/layerDefaults";
import {
  loadGlobalStampPresets,
  resetGlobalStampPresets,
  saveGlobalStampPresets,
} from "../io/stampDefaults";
import {
  languageOptions,
  languagePreference,
  setLanguagePreference,
  t,
  type LanguagePreference,
} from "../i18n";
import { store } from "../state/store";
import {
  clearAllRecovery,
  getRecoverySummary,
  openRecoveryCenter,
  refreshRecoverySummary,
} from "../features/sessionRecovery";
import { currentThemePreference, setThemePreference, THEME_OPTIONS } from "../theme/theme";
import type { ThemePreference } from "../io/appPreferences";
import { colorInputValue, setColorInput } from "./colorInput";
import { colorWithEyedropper } from "./colorPicker";
import { confirmDialog } from "./dialogs";
import { clear, el } from "./dom";
import { icon } from "./icons";
import { openDlg, type DlgSection } from "../features/dialogHost";
import { loadPanelPreferences } from "./preferences";
import { resetPanelLayout, setInspectorCollapsed, setSidebarCollapsed } from "./sidebar";
import { filterSettingRows, markSearchable, presetEditor, settingRow } from "./settingsControls";
import {
  dialogActions,
  dialogButton,
  dialogCard,
  dialogCardPad,
  dialogSection,
} from "./settingsLayout";
import { loadDisplayName, localizedTokenName, saveDisplayName } from "../features/toolChest";
import { autosaveSection } from "./settings/autosave";
import { backupSection } from "./settings/backups";
import { diagnosticsSection } from "./settings/diagnostics";
import { toast } from "./toast";

let activePreferencesClose: (() => void) | null = null;
let activePreferencesRefresh: (() => void) | null = null;

function generalSection(): HTMLElement {
  const wrap = dialogSection(t("preferences.general"), t("language.note"));
  const card = dialogCard();
  const select = el("select", "d-select");
  select.setAttribute("aria-label", t("language.label"));
  for (const option of languageOptions()) {
    const element = el("option", "", option.label);
    element.value = option.value;
    select.append(element);
  }
  select.value = languagePreference();
  select.addEventListener("change", () => {
    void setLanguagePreference(select.value as LanguagePreference).then(() => {
      openPreferencesDialog();
      toast(t("language.changed"), "success");
    });
  });

  const csvSelect = el("select", "d-select");
  csvSelect.setAttribute("aria-label", t("preferences.csv.format"));
  const csvOptions: Array<[CsvFormat, string]> = [
    ["locale", t("preferences.csv.locale")],
    ["interchange", t("preferences.csv.interchange")],
  ];
  for (const [value, label] of csvOptions) {
    const option = el("option", "", label);
    option.value = value;
    csvSelect.append(option);
  }
  csvSelect.value = loadAppPreferences().csvFormat;
  csvSelect.addEventListener("change", () => {
    saveAppPreferences({ csvFormat: csvSelect.value as CsvFormat });
  });

  const themeSelect = el("select", "d-select");
  themeSelect.setAttribute("aria-label", t("preferences.theme"));
  for (const option of THEME_OPTIONS) {
    const element = el("option", "", t(option.labelKey));
    element.value = option.value;
    themeSelect.append(element);
  }
  themeSelect.value = currentThemePreference();
  themeSelect.addEventListener("change", () => {
    setThemePreference(themeSelect.value as ThemePreference);
  });

  const displayNameInput = el("input", "d-input");
  displayNameInput.type = "text";
  displayNameInput.value = loadDisplayName();
  displayNameInput.maxLength = 80;
  displayNameInput.placeholder = t("preferences.toolChest.placeholder");
  displayNameInput.setAttribute("aria-label", t("preferences.toolChest.label"));
  displayNameInput.addEventListener("change", () => {
    saveDisplayName(displayNameInput.value);
  });

  card.append(
    settingRow(t("language.label"), "", select),
    settingRow(t("preferences.theme"), t("preferences.theme.note"), themeSelect),
    settingRow(t("preferences.csv.format"), t("preferences.csv.note"), csvSelect),
    settingRow(
      t("preferences.toolChest.label"),
      t("preferences.toolChest.note", { user: localizedTokenName("user") }),
      displayNameInput,
    ),
  );
  wrap.append(card);
  return wrap;
}

function workspaceSection(): HTMLElement {
  const wrap = dialogSection(t("preferences.workspace"), t("preferences.workspace.note"));
  const prefs = loadPanelPreferences();
  const card = dialogCard();
  const summary = el("div", "d-row");
  const text = el("span", "d-row-text");
  text.append(
    el("span", "d-row-title", t("preferences.workspace")),
    el(
      "span",
      "d-row-help",
      t("preferences.workspace.summary", {
        left: prefs.leftWidth,
        right: prefs.rightWidth,
        leftNote: prefs.leftCollapsed ? t("preferences.workspace.collapsed") : "",
        rightNote: prefs.rightCollapsed ? t("preferences.workspace.collapsed") : "",
      }),
    ),
  );
  summary.append(text);

  const expand = dialogButton(t("preferences.workspace.expand"), "is-small");
  expand.addEventListener("click", () => {
    setSidebarCollapsed(false);
    setInspectorCollapsed(false);
    refreshPreferencesDialog();
    toast(t("preferences.workspace.expanded"), "success");
  });
  const reset = dialogButton(t("preferences.workspace.reset"), "is-small is-outline");
  reset.addEventListener("click", () => {
    resetPanelLayout();
    refreshPreferencesDialog();
    toast(t("preferences.workspace.resetDone"), "success");
  });
  const pad = dialogCardPad();
  pad.classList.add("settings-card-actions");
  pad.append(dialogActions(expand, reset));
  card.append(summary, pad);
  wrap.append(card);
  return wrap;
}

function layersSection(): HTMLElement {
  const wrap = dialogSection(t("preferences.layers.title"), t("preferences.layers.note"));
  let colors = currentLayerColorDefaults();
  const card = dialogCard();
  const row = el("div", "d-color-row");

  const colorField = (label: string, value: string) => {
    const fieldWrap = el("label", "d-color-field settings-field");
    const input = el("input", "color-swatch");
    input.type = "color";
    setColorInput(input, value, "#f2a93b");
    input.setAttribute("aria-label", label);
    fieldWrap.append(el("span", "d-label", label), colorWithEyedropper(input, label));
    return { fieldWrap, input };
  };

  const measure = colorField(t("preferences.layers.measure"), colors.measure);
  const draw = colorField(t("preferences.layers.draw"), colors.draw);
  row.append(measure.fieldWrap, draw.fieldWrap);

  const save = () => {
    colors = saveLayerColorDefaults({
      measure: colorInputValue(measure.input, colors.measure),
      draw: colorInputValue(draw.input, colors.draw),
    });
  };
  measure.input.addEventListener("change", save);
  draw.input.addEventListener("change", save);

  const signalRed = dialogButton(t("preferences.layers.signalRed"), "is-small");
  signalRed.addEventListener("click", () => {
    setColorInput(measure.input, "#f70808", "#f70808");
    setColorInput(draw.input, "#f70808", "#f70808");
    save();
    toast(t("preferences.layers.signalRedDone"), "success");
  });
  const reset = dialogButton(t("preferences.layers.reset"), "is-small is-outline");
  reset.addEventListener("click", () => {
    colors = resetLayerColorDefaults();
    setColorInput(measure.input, colors.measure, colors.measure);
    setColorInput(draw.input, colors.draw, colors.draw);
    toast(t("preferences.layers.resetDone"), "success");
  });
  const pad = dialogCardPad();
  pad.classList.add("settings-card-actions");
  pad.append(dialogActions(signalRed, reset));
  card.append(row, pad);
  wrap.append(card);
  return wrap;
}

function stampsSection(): HTMLElement {
  const wrap = dialogSection(t("preferences.stamps.title"), t("preferences.stamps.note"));
  const card = dialogCard();

  const editor = presetEditor(
    loadGlobalStampPresets(),
    (next) => {
      saveGlobalStampPresets(next);
    },
    t("preferences.stamps.add"),
  );

  const fromProject = dialogButton(t("preferences.stamps.fromProject"), "is-small");
  fromProject.disabled = !store.project;
  fromProject.title = store.project
    ? t("preferences.stamps.fromProjectTitle")
    : t("preferences.stamps.fromProjectDisabled");
  fromProject.addEventListener("click", () => {
    const project = store.project;
    if (!project) return;
    saveGlobalStampPresets(project.settings.stampPresets);
    refreshPreferencesDialog();
    toast(t("preferences.stamps.updated"), "success");
  });
  const reset = dialogButton(t("preferences.stamps.reset"), "is-small is-outline");
  reset.addEventListener("click", () => {
    resetGlobalStampPresets();
    refreshPreferencesDialog();
    toast(t("preferences.stamps.resetDone"), "success");
  });
  const editorPad = dialogCardPad();
  editorPad.append(editor);
  const actionPad = dialogCardPad();
  actionPad.classList.add("settings-card-actions");
  actionPad.append(dialogActions(fromProject, reset));
  card.append(editorPad, actionPad);
  wrap.append(card);
  return wrap;
}

function recoveryCard(): HTMLElement {
  const wrap = markSearchable(
    dialogSection(t("preferences.data.recoveryTitle")),
    [
      t("preferences.data.recoveryTitle"),
      t("preferences.data.reviewRecovery"),
      t("preferences.data.clearRecovery"),
      t("recoveryCenter.title"),
    ].join(" "),
  );
  const card = dialogCard();
  const summary = getRecoverySummary();
  const hasRecovery = summary.count + summary.checkpoints > 0;
  if (hasRecovery) {
    const row = el("div", "d-row");
    const text = el("span", "d-row-text");
    const status = el("span", "d-inline settings-status");
    if (summary.count) {
      status.append(
        el(
          "span",
          "d-pill is-accent",
          t("preferences.data.unsavedCount", { count: summary.count }),
        ),
      );
    }
    if (summary.checkpoints) {
      status.append(
        el("span", "d-pill", t("preferences.data.checkpointCount", { count: summary.checkpoints })),
      );
    }
    text.append(status);
    if (summary.latest) {
      text.append(
        el(
          "span",
          "d-row-help",
          t("preferences.data.latest", {
            name: summary.latest.projectName,
            time: new Date(summary.latest.savedAt).toLocaleString(),
          }),
        ),
      );
    }
    row.append(text);
    card.append(row);
  } else {
    const pad = dialogCardPad();
    pad.append(el("p", "settings-note", t("preferences.data.recoveryNone")));
    card.append(pad);
  }

  const reviewRecovery = dialogButton(t("preferences.data.reviewRecovery"), "is-small");
  reviewRecovery.addEventListener("click", () => {
    void (async () => {
      await openRecoveryCenter({ fromPreferences: true });
      await refreshRecoverySummary();
      refreshPreferencesDialog();
    })();
  });
  const clearRecovery = dialogButton(t("preferences.data.clearRecovery"), "is-small is-danger");
  clearRecovery.disabled = !hasRecovery;
  clearRecovery.addEventListener("click", () => {
    void (async () => {
      const confirmed = await confirmDialog(
        t("preferences.data.clearRecoveryTitle"),
        t("preferences.data.clearRecoveryNote"),
        t("preferences.data.clearRecovery"),
        {
          danger: true,
          subtitle: t("dialogs.confirmSubtitle", {
            name: t("preferences.data.recoveryTitle"),
            context: t("dialogs.thisComputer"),
          }),
        },
      );
      if (!confirmed) return;
      await clearAllRecovery();
      await refreshRecoverySummary();
      refreshPreferencesDialog();
      toast(t("preferences.data.recoveryCleared"), "success");
    })();
  });
  const pad = dialogCardPad();
  pad.classList.add("settings-card-actions");
  pad.append(dialogActions(reviewRecovery, clearRecovery));
  card.append(pad);
  wrap.append(card);
  return wrap;
}

function recentCard(): HTMLElement {
  const wrap = markSearchable(
    dialogSection(t("preferences.data.recentTitle")),
    [t("preferences.data.recentTitle"), t("preferences.data.clearRecent")].join(" "),
  );
  const card = dialogCard();
  const recent = getRecent();
  if (!recent.length) {
    const pad = dialogCardPad();
    pad.append(el("p", "settings-note", t("preferences.data.recentEmpty")));
    card.append(pad);
  } else {
    for (const entry of recent) {
      const row = el("div", "d-row settings-list-row");
      const name = el("span", "d-row-text d-row-title settings-list-name", entry.name);
      name.title = entry.name;
      const missing = el("span", "d-pill is-warn", "");
      const kind = el(
        "span",
        "d-pill settings-list-kind",
        entry.kind === "pdf"
          ? t("preferences.data.kindDrawing")
          : t("preferences.data.kindProject"),
      );
      const remove = dialogButton(t("preferences.data.remove"), "is-small is-ghost");
      remove.addEventListener("click", () => {
        removeRecent(entry.path, entry.kind);
        refreshPreferencesDialog();
      });
      row.append(name, missing, kind, remove);
      card.append(row);
      if (isTauri) {
        void pathExists(entry.path).then((exists) => {
          if (!exists && missing.isConnected) missing.textContent = t("preferences.data.missing");
        });
      }
    }
  }
  const clearRecents = dialogButton(t("preferences.data.clearRecent"), "is-small is-outline");
  clearRecents.disabled = recent.length === 0;
  clearRecents.addEventListener("click", () => {
    void (async () => {
      const confirmed = await confirmDialog(
        t("preferences.data.clearRecentTitle"),
        t("preferences.data.clearRecentNote"),
        t("preferences.data.clearRecent"),
        {
          danger: true,
          subtitle: t("dialogs.confirmSubtitle", {
            name: t("preferences.data.recentTitle"),
            context: t("dialogs.thisComputer"),
          }),
        },
      );
      if (!confirmed) return;
      clearRecent();
      refreshPreferencesDialog();
      toast(t("preferences.data.recentCleared"), "success");
    })();
  });
  const pad = dialogCardPad();
  pad.classList.add("settings-card-actions");
  pad.append(dialogActions(clearRecents));
  card.append(pad);
  wrap.append(card);
  return wrap;
}

function dataSection(): HTMLElement[] {
  const head = el("div", "d-head-row");
  const intro = el("div", "settings-intro");
  intro.append(
    el("h3", "d-section-title", t("preferences.data.title")),
    el("p", "d-lead", t("preferences.data.note")),
  );

  const cards = el("div", "settings-data-cards");
  cards.append(autosaveSection(), backupSection(), recoveryCard(), recentCard());

  const noMatches = el("p", "settings-no-matches");
  noMatches.hidden = true;
  const clearSearch = dialogButton(t("preferences.data.clearSearch"), "is-small is-ghost");
  clearSearch.setAttribute("aria-label", t("preferences.data.clearSearch"));

  const searchInput = el("input");
  searchInput.type = "search";
  searchInput.placeholder = t("preferences.data.searchPlaceholder");
  searchInput.setAttribute("aria-label", t("preferences.data.searchLabel"));
  const searchWrap = el("div", "d-search settings-data-search");
  const searchIcon = el("span", "d-search-icon");
  searchIcon.innerHTML = icon("search", 14);
  searchIcon.setAttribute("aria-hidden", "true");
  searchWrap.append(searchIcon, searchInput);

  const applySearch = () => {
    const visible = filterSettingRows(cards, searchInput.value);
    const showNone = searchInput.value.trim().length > 0 && visible === 0;
    noMatches.hidden = !showNone;
    if (showNone) {
      noMatches.replaceChildren(
        el("span", "", t("preferences.data.noMatches", { query: searchInput.value.trim() })),
        clearSearch,
      );
    }
  };
  searchInput.addEventListener("input", applySearch);
  clearSearch.addEventListener("click", () => {
    searchInput.value = "";
    applySearch();
    searchInput.focus();
  });
  head.append(intro, searchWrap);

  const footer = el("p", "d-lead settings-data-footer", t("preferences.data.footer"));
  return [head, cards, noMatches, footer];
}

export function openPreferencesDialog(): void {
  void (async () => {
    await refreshRecoverySummary();
    // A preference change repaints this window in place. Reopening it would
    // stack a second Preferences dialog now that dialogs are non-modal.
    activePreferencesClose?.();
    activePreferencesClose = null;
    activePreferencesRefresh = null;

    const definitions: Array<{
      id: string;
      label: string;
      icon: string;
      render: () => HTMLElement[];
    }> = [
      {
        id: "general",
        label: t("preferences.general"),
        icon: "sliders",
        render: () => [generalSection()],
      },
      {
        id: "workspace",
        label: t("preferences.workspace"),
        icon: "layout",
        render: () => [workspaceSection()],
      },
      {
        id: "layers",
        label: t("preferences.layers"),
        icon: "layers",
        render: () => [layersSection()],
      },
      {
        id: "stamps",
        label: t("preferences.stamps"),
        icon: "stamp",
        render: () => [stampsSection()],
      },
      { id: "data", label: t("preferences.data"), icon: "database", render: dataSection },
      {
        id: "diagnostics",
        label: t("preferences.diagnostics.title"),
        icon: "activity",
        render: () => [diagnosticsSection()],
      },
    ];
    const panels = new Map<string, HTMLElement>();
    const sections: DlgSection[] = definitions.map((entry) => {
      const panel = el("section", "preferences-panel");
      panel.dataset.settingsPanel = entry.id;
      panels.set(entry.id, panel);
      return { id: entry.id, label: entry.label, panel, icon: entry.icon };
    });
    let currentId = definitions[0].id;
    const renderSection = (id: string) => {
      const entry = definitions.find((candidate) => candidate.id === id) ?? definitions[0];
      const panel = panels.get(entry.id);
      if (!panel) return;
      currentId = entry.id;
      clear(panel);
      panel.append(...entry.render());
    };
    const refresh = () => renderSection(currentId);
    void openDlg({
      title: t("preferences.title"),
      subtitle: t("preferences.subtitle"),
      icon: "settings",
      archetype: "settings",
      height: "settings",
      className: "preferences-window",
      sections,
      navMode: "side",
      navLabel: t("preferences.categories"),
      sideLabel: t("preferences.sideLabel"),
      activeSection: currentId,
      onSectionSelect: (id) => renderSection(id),
      actions: [{ label: t("common.close"), value: "close" }],
      onMount: (_modal, closeDialog) => {
        activePreferencesClose = closeDialog;
        activePreferencesRefresh = refresh;
      },
      onClose: () => {
        if (activePreferencesRefresh === refresh) {
          activePreferencesClose = null;
          activePreferencesRefresh = null;
        }
      },
    });
  })();
}

/** Repaints the open Preferences window after a change in the Data section. */
export function refreshPreferencesDialog(): void {
  activePreferencesRefresh?.();
}
