import { performanceEnabled, setPerformanceEnabled } from "../../features/perfMonitor";
import { t } from "../../i18n";
import { dialogCard, dialogCheckRow, dialogSection } from "../settingsLayout";

/**
 * Preferences → Diagnostics: the opt-in performance panel. The setting is per
 * machine and never part of the project file, so it lives here rather than in
 * Project settings.
 */
export function diagnosticsSection(): HTMLElement {
  const wrap = dialogSection(t("preferences.diagnostics.title"), t("preferences.diagnostics.note"));
  const card = dialogCard();
  card.append(
    dialogCheckRow(
      t("preferences.diagnostics.performance"),
      performanceEnabled(),
      (checked) => {
        setPerformanceEnabled(checked);
      },
      { help: t("preferences.diagnostics.performanceNote") },
    ),
  );
  wrap.append(card);
  return wrap;
}
