import { store } from "../state/store";
import { t } from "../i18n";
import { projectSection } from "./settings/project";
import { storageSection } from "./settings/storage";
import { metadataSection } from "./settings/metadata";
import { scaleSection } from "./settings/scale";
import { unitsSection } from "./settings/units";
import { labelsSection } from "./settings/labels";
import { displaySection } from "./settings/display";
import { stampsSection } from "./settings/stamps";
import { clear, el } from "./dom";
import { closeTopDialog, openDlg, type DlgSection } from "../features/dialogHost";
import { legacyTakeoffSettingsTarget, openTakeoffWorkspace } from "../features/takeoffWorkspace";

type SettingsCategory = "project" | "report" | "measurements" | "display" | "stamps";

export function openSettingsDialog(initialCategory: SettingsCategory = "project"): void {
  if (!store.project) return;
  let current: SettingsCategory = initialCategory;

  const definitions: Array<{
    id: SettingsCategory;
    label: string;
    icon: string;
    render: () => HTMLElement[];
  }> = [
    {
      id: "project",
      label: t("settings.projectTitle"),
      icon: "file",
      render: () => [projectSection(), storageSection()],
    },
    {
      id: "report",
      label: t("settings.navReport"),
      icon: "book",
      render: () => [metadataSection(refresh)],
    },
    {
      id: "measurements",
      label: t("settings.navMeasurements"),
      icon: "ruler",
      render: () => [scaleSection(), unitsSection(), labelsSection()],
    },
    {
      id: "display",
      label: t("settings.navDisplay"),
      icon: "eye",
      render: () =>
        displaySection(() => {
          closeTopDialog();
          openTakeoffWorkspace(legacyTakeoffSettingsTarget());
        }),
    },
    {
      id: "stamps",
      label: t("settings.stampsTitle"),
      icon: "stamp",
      render: () => [stampsSection(refresh)],
    },
  ];

  const panels = new Map<SettingsCategory, HTMLElement>();
  const sections: DlgSection[] = definitions.map((entry) => {
    const panel = el("section", "project-settings-panel");
    panel.dataset.settingsPanel = entry.id;
    panels.set(entry.id, panel);
    return { id: entry.id, label: entry.label, panel, icon: entry.icon };
  });

  function renderSection(id: SettingsCategory): void {
    const entry = definitions.find((candidate) => candidate.id === id) ?? definitions[0];
    const panel = panels.get(entry.id);
    if (!panel) return;
    current = entry.id;
    clear(panel);
    panel.append(...entry.render());
  }

  function refresh(): void {
    renderSection(current);
  }

  void openDlg({
    title: t("settings.dialogTitle"),
    subtitle: t("settings.dialogSubtitle"),
    icon: "file",
    archetype: "settings",
    height: "settings",
    className: "project-settings-window",
    sections,
    navMode: "side",
    navLabel: t("settings.categories"),
    sideLabel: t("settings.sideLabel"),
    activeSection: current,
    onSectionSelect: (id) => renderSection(id as SettingsCategory),
    actions: [{ label: t("settings.close"), value: "close" }],
  });
}
