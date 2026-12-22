import { t } from "../../i18n";
import {
  isManualCalibration,
  pageCalibration,
  pageScale,
  pageScaleLocked,
} from "../../model/calibration";
import { formatNumber, formatScale } from "../../model/units";
import { store } from "../../state/store";
import { pageIdAt } from "../../model/pages";
import { el } from "../dom";
import { dialogCard, dialogCardPad, dialogSection } from "../settingsLayout";

export function scaleSection(): HTMLElement {
  const project = store.project!;
  const page = store.ui.page;
  const pageId = pageIdAt(project, page) ?? "";
  const calibration = pageCalibration(project, pageId);
  const locked = pageScaleLocked(project, pageId);
  const wrap = dialogSection(t("settings.scaleTitle"), t("settings.scaleNote"));
  const card = dialogCard();
  const pad = dialogCardPad();
  const value = el("p", "settings-scale-value");
  if (!calibration) {
    value.textContent = t("settings.scaleNone", { page });
  } else {
    const detail = isManualCalibration(calibration)
      ? t("settings.scaleManual", { ratio: formatNumber(calibration.ratio, 6) })
      : t("settings.scaleReference", {
          length: formatNumber(calibration.knownLength, 2),
          unit: calibration.unit,
        });
    value.textContent = t("settings.scaleValue", {
      page,
      detail,
      scale: formatScale(pageScale(project, pageId), calibration),
      locked: locked ? t("settings.scaleLockedSuffix") : "",
    });
  }
  const hint = el("p", "d-row-help settings-note", t("settings.scaleHint"));
  pad.append(value, hint);
  card.append(pad);
  wrap.append(card);
  return wrap;
}
