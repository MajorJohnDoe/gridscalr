import { toast } from "../../../ui/toast";
import { clear, el } from "../../../ui/dom";
import { store } from "../../../state/store";
import { t } from "../../../i18n";
import { openDlg, type DlgNavigation, type DlgSection } from "../../dialogHost";
import {
  TAKEOFF_CARD_IDS,
  TAKEOFF_SETTINGS_TABS,
  type TakeoffSettingsTab,
  type TakeoffSettingsTarget,
} from "../model";
import { cardsSection } from "./cards";
import { fieldsSection } from "./fields";
import { objectsSection } from "./objects";
import { tablesSection } from "./tables";

/**
 * The Takeoff settings hub. One movable, non-modal V5 window with four top
 * tabs and one home per takeoff concept. Reopening a tab after a nested editor
 * keeps the user in the hub without writing any project data.
 */

const TAB_ICONS: Record<TakeoffSettingsTab, string> = {
  objects: "shapes",
  fields: "text",
  tables: "schedule",
  cards: "cards",
};

function tabLabel(tab: TakeoffSettingsTab): string {
  return t(`takeoffSettings.tab.${tab}` as Parameters<typeof t>[0]);
}

function tabCounts(project: NonNullable<typeof store.project>): Record<TakeoffSettingsTab, number> {
  return {
    objects: project.categories.length + project.countTypes.length,
    fields: project.fieldDefinitions.length,
    tables: project.schedules.length,
    cards: TAKEOFF_CARD_IDS.length + (project.customSummaryCards?.length ?? 0),
  };
}

export function openTakeoffSettingsDialog(
  target: TakeoffSettingsTarget = { tab: "objects" },
): Promise<void> {
  const project = store.project;
  if (!project) return Promise.resolve();
  // The hub edits project data, so a view-only session refuses the deep link
  // instead of showing controls whose store mutations are silently ignored.
  if (store.readOnly) {
    toast(t("viewOnly.disabled"), "warning");
    return Promise.resolve();
  }

  let currentTab: TakeoffSettingsTab = target.tab;
  let navigation: DlgNavigation | undefined;
  let unsubscribe: (() => void) | null = null;
  const initialCounts = tabCounts(project);
  const panels = new Map<TakeoffSettingsTab, HTMLElement>();
  const sections: DlgSection[] = TAKEOFF_SETTINGS_TABS.map((tab) => {
    const panel = el("section", "takeoff-settings-panel");
    panel.dataset.tabPanel = tab;
    panels.set(tab, panel);
    return {
      id: tab,
      label: tabLabel(tab),
      panel,
      icon: TAB_ICONS[tab],
      count: String(initialCounts[tab]),
    };
  });

  const updateCounts = (): void => {
    const current = store.project;
    if (!current || !navigation) return;
    const counts = tabCounts(current);
    for (const tab of TAKEOFF_SETTINGS_TABS) navigation.setCount(tab, String(counts[tab]));
  };

  const renderers: Record<TakeoffSettingsTab, () => HTMLElement[]> = {
    objects: () => [objectsSection(target.focusId)],
    fields: () => [fieldsSection(() => renderCurrent())],
    tables: () => [tablesSection(() => renderCurrent())],
    cards: () => [cardsSection(target.focusId)],
  };

  function renderTab(tab: TakeoffSettingsTab): void {
    currentTab = tab;
    const panel = panels.get(tab);
    if (!panel) return;
    clear(panel);
    panel.append(...renderers[tab]());
    updateCounts();
  }

  function renderCurrent(): void {
    renderTab(currentTab);
  }

  return openDlg({
    title: t("takeoffSettings.title"),
    subtitle: t("takeoffSettings.subtitle"),
    icon: "sliders",
    archetype: "settings",
    height: "settings",
    className: "takeoff-settings-window",
    sections,
    navMode: "tabs",
    navLabel: t("takeoffSettings.tabsAria"),
    activeSection: target.tab,
    onSectionSelect: (id) => renderTab(id as TakeoffSettingsTab),
    onMount: (_modal, close, nav) => {
      navigation = nav;
      updateCounts();
      unsubscribe = store.subscribe(() => {
        if (!store.project) {
          close();
          return;
        }
        updateCounts();
      });
    },
    onClose: () => {
      unsubscribe?.();
      unsubscribe = null;
    },
    actions: [{ label: t("common.close"), value: "close" }],
  }).then(() => undefined);
}
