import { AUTOSAVE_INTERVAL_OPTIONS, type AutosaveIntervalSeconds } from "../../io/appPreferences";
import {
  autosaveState,
  setAutosaveEnabled,
  setAutosaveIntervalSeconds,
  setAutosavePausedForSession,
} from "../../features/sessionRecovery";
import { t } from "../../i18n";
import { segmentedControl, settingRow, switchButton } from "../settingsControls";
import { dialogCard, dialogSection } from "../settingsLayout";

/**
 * Preferences → Data controls for app-level recovery autosave. Every setter
 * saves the app preference immediately; the controller reacts to the change
 * in the same moment, so no Save button is involved.
 */
export function autosaveSection(): HTMLElement {
  const wrap = dialogSection(t("preferences.data.autosaveTitle"));
  const card = dialogCard();
  const state = autosaveState();

  const toggle = switchButton(t("preferences.data.autosaveEnabled"), state.enabled, (checked) => {
    setAutosaveEnabled(checked);
    sync();
  });
  const enabledRow = settingRow(
    t("preferences.data.autosaveEnabled"),
    t("preferences.data.autosaveEnabledHelp"),
    toggle.element,
  );

  const interval = segmentedControl(
    t("preferences.data.autosaveInterval"),
    AUTOSAVE_INTERVAL_OPTIONS.map((seconds) => ({
      value: String(seconds),
      label: t("preferences.data.autosaveIntervalValue", { seconds }),
    })),
    String(state.intervalSeconds),
    (value) => {
      setAutosaveIntervalSeconds(Number(value) as AutosaveIntervalSeconds);
      sync();
    },
  );
  const intervalRow = settingRow(t("preferences.data.autosaveInterval"), "", interval.element);
  const intervalHelp = intervalRow.querySelector<HTMLElement>(".settings-row-help");

  const pauseSwitch = switchButton(
    t("preferences.data.autosavePause"),
    state.pausedForSession,
    (checked) => {
      setAutosavePausedForSession(checked);
      sync();
    },
  );
  const pauseRow = settingRow(
    t("preferences.data.autosavePause"),
    t("preferences.data.autosavePauseHelp"),
    pauseSwitch.element,
  );

  const sync = () => {
    const current = autosaveState();
    toggle.setChecked(current.enabled);
    interval.setSelected(String(current.intervalSeconds));
    interval.setDisabled(!current.enabled);
    pauseSwitch.setChecked(current.pausedForSession);
    pauseSwitch.setDisabled(!current.enabled);
    if (intervalHelp) {
      intervalHelp.textContent =
        current.status === "enabled"
          ? t("preferences.data.autosaveStateOn", { seconds: current.intervalSeconds })
          : current.status === "paused"
            ? t("preferences.data.autosaveStatePaused")
            : t("preferences.data.autosaveStateOff");
      intervalRow.dataset.searchText =
        `${t("preferences.data.autosaveInterval")} ${intervalHelp.textContent}`.toLowerCase();
    }
  };
  sync();
  card.append(enabledRow, intervalRow, pauseRow);
  wrap.append(card);
  return wrap;
}
