import { t } from "../../i18n";
import { updateProjectSettings } from "../../model/commands/settings";
import { LABEL_MAX_SIZE, LABEL_MIN_SIZE, clampLabelSize } from "../../model/label";
import { formatNumber } from "../../model/units";
import { store } from "../../state/store";
import { el } from "../dom";
import {
  dialogCard,
  dialogCardPad,
  dialogCheckRow,
  dialogField,
  dialogSection,
} from "../settingsLayout";

export function labelsSection(): HTMLElement {
  const project = store.project!;
  const wrap = dialogSection(t("settings.labelsTitle"), t("settings.labelsNote"));
  const card = dialogCard();

  const sizeField = dialogField(
    t("settings.labelSize"),
    el("div", "settings-range"),
    t("settings.labelSizeNote"),
  );
  const range = sizeField.querySelector<HTMLElement>(".settings-range")!;
  const input = el("input", "d-input");
  input.type = "range";
  input.min = String(LABEL_MIN_SIZE);
  input.max = String(LABEL_MAX_SIZE);
  input.step = "0.5";
  const current = clampLabelSize(project.settings.labelSize);
  input.value = String(current);
  input.setAttribute("aria-label", t("settings.labelSizeAria"));
  input.title = t("settings.labelSizeTitle");
  const readout = el("span", "settings-range-value", `${formatNumber(current, 1)} pt`);
  input.addEventListener("input", () => {
    readout.textContent = `${formatNumber(Number(input.value), 1)} pt`;
  });
  input.addEventListener("change", () => {
    const value = clampLabelSize(Number(input.value));
    store.mutate((project) => {
      updateProjectSettings(project, { labelSize: value });
    }, "change");
  });
  range.append(input, readout);
  const pad = dialogCardPad();
  pad.append(sizeField);
  card.append(
    pad,
    dialogCheckRow(
      t("settings.compactArea"),
      project.settings.compactAreaLabels,
      (checked) => {
        store.mutate((project) => {
          updateProjectSettings(project, { compactAreaLabels: checked });
        }, "change");
      },
      { help: t("settings.compactAreaNote") },
    ),
  );
  wrap.append(card);
  return wrap;
}
