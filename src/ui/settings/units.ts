import { t } from "../../i18n";
import { updateProjectSettings } from "../../model/commands/settings";
import type { AreaUnit, LengthUnit } from "../../model/types";
import { AREA_UNITS, LENGTH_UNITS, lengthUnitLabel } from "../../model/units";
import { store } from "../../state/store";
import { el, option } from "../dom";
import { settingRow } from "../settingsControls";
import { dialogCard, dialogCheckRow, dialogSection } from "../settingsLayout";

export function unitsSection(): HTMLElement {
  const project = store.project!;
  const wrap = dialogSection(t("settings.unitsTitle"), t("settings.unitsNote"));
  const card = dialogCard();

  const length = el("select", "d-select");
  length.setAttribute("aria-label", t("settings.lengthUnitAria"));
  for (const unit of LENGTH_UNITS) {
    length.append(
      option(unit.id, lengthUnitLabel(unit.id), unit.id === project.settings.lengthUnit),
    );
  }
  length.addEventListener("change", () => {
    store.mutate((project) => {
      updateProjectSettings(project, { lengthUnit: length.value as LengthUnit });
    }, "change");
  });

  const area = el("select", "d-select");
  area.setAttribute("aria-label", t("settings.areaUnitAria"));
  for (const unit of AREA_UNITS) {
    area.append(option(unit.id, unit.label, unit.id === project.settings.areaUnit));
  }
  area.addEventListener("change", () => {
    store.mutate((project) => {
      updateProjectSettings(project, { areaUnit: area.value as AreaUnit });
    }, "change");
  });

  card.append(
    settingRow(t("settings.length"), t("settings.lengthNote"), length),
    settingRow(t("settings.area"), t("settings.areaNote"), area),
    dialogCheckRow(
      t("settings.smartLength"),
      project.settings.smartLengthUnits,
      (checked) => {
        store.mutate((project) => {
          updateProjectSettings(project, { smartLengthUnits: checked });
        }, "change");
      },
      { help: t("settings.smartLengthNote") },
    ),
  );
  wrap.append(card);
  return wrap;
}
