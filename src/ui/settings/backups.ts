import {
  BACKUP_RETENTION_MAX,
  BACKUP_RETENTION_MIN,
  loadAppPreferences,
  saveAppPreferences,
} from "../../io/appPreferences";
import { openBackupManagerDialog } from "../../features/saveIntegrity";
import { t } from "../../i18n";
import { store } from "../../state/store";
import { el } from "../dom";
import { settingRow } from "../settingsControls";
import {
  dialogActions,
  dialogButton,
  dialogCard,
  dialogCardPad,
  dialogSection,
} from "../settingsLayout";
import { toast } from "../toast";

/** Preferences → Data controls for rolling backups and their retention. */
export function backupSection(): HTMLElement {
  const wrap = dialogSection(t("preferences.data.backupTitle"), t("preferences.data.backupNote"));
  const card = dialogCard();

  const select = el("select", "d-select");
  select.setAttribute("aria-label", t("preferences.data.backupRetention"));
  for (let retention = BACKUP_RETENTION_MIN; retention <= BACKUP_RETENTION_MAX; retention += 1) {
    const option = el(
      "option",
      "",
      t("preferences.data.backupRetentionValue", { count: retention }),
    );
    option.value = String(retention);
    select.append(option);
  }
  select.value = String(loadAppPreferences().backups.retention);
  select.addEventListener("change", () => {
    const retention = Number(select.value);
    saveAppPreferences({ backups: { retention } });
    toast(t("preferences.data.backupRetentionSaved", { count: retention }), "success");
  });
  card.append(
    settingRow(
      t("preferences.data.backupRetention"),
      t("preferences.data.backupRetentionNote"),
      select,
    ),
  );

  const manage = dialogButton(t("preferences.data.openBackups"), "is-small");
  manage.disabled = !store.project;
  manage.title = store.project
    ? t("preferences.data.openBackupsTitle")
    : t("saveIntegrity.managerNoProject");
  manage.addEventListener("click", () => {
    void openBackupManagerDialog();
  });
  const pad = dialogCardPad();
  pad.classList.add("settings-card-actions");
  pad.append(dialogActions(manage));
  card.append(pad);
  wrap.append(card);
  return wrap;
}
