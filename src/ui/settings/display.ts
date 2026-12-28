import { t } from "../../i18n";
import { updateProjectSettings } from "../../model/commands/settings";
import { store } from "../../state/store";
import { el } from "../dom";
import {
  dialogButton,
  dialogCard,
  dialogCardPad,
  dialogCheckRow,
  dialogField,
  dialogSection,
} from "../settingsLayout";

/**
 * Display and snapping. Key-figure controls live in the takeoff workspace
 * Definitioner, so this section keeps one link row rather than a second set of
 * card controls.
 */
export function displaySection(onOpenTakeoffSettings: () => void): HTMLElement[] {
  const project = store.project!;
  const card = dialogCard();
  const wrap = dialogSection(t("settings.displayTitle"), t("settings.displayNote"));
  card.append(
    dialogCheckRow(
      t("settings.showGrid"),
      project.settings.showGrid,
      (checked) => {
        store.mutate((project) => {
          updateProjectSettings(project, { showGrid: checked });
        }, "change");
      },
      { help: t("settings.showGridNote") },
    ),
    dialogCheckRow(
      t("settings.showScale"),
      project.settings.showCalibration,
      (checked) => {
        store.mutate((project) => {
          updateProjectSettings(project, { showCalibration: checked });
        }, "change");
      },
      { help: t("settings.showScaleNote") },
    ),
    dialogCheckRow(
      t("settings.snap"),
      project.settings.snapToGeometry,
      (checked) => {
        store.mutate((project) => {
          updateProjectSettings(project, { snapToGeometry: checked });
        }, "change");
      },
      { help: t("settings.snapNote") },
    ),
  );

  const snapField = dialogField(
    t("settings.snapDistance"),
    el("div", "settings-range"),
    t("settings.snapDistanceNote"),
  );
  const range = snapField.querySelector<HTMLElement>(".settings-range")!;
  const input = el("input", "d-input");
  input.type = "range";
  input.min = "2";
  input.max = "24";
  input.step = "1";
  input.value = String(project.settings.snapTolerancePx);
  input.setAttribute("aria-label", t("settings.snapAria"));
  const readout = el("span", "settings-range-value", `${project.settings.snapTolerancePx} px`);
  input.addEventListener("input", () => {
    readout.textContent = `${input.value} px`;
  });
  input.addEventListener("change", () => {
    const value = Number(input.value);
    store.mutate((project) => {
      updateProjectSettings(project, { snapTolerancePx: value });
    }, "change");
  });
  range.append(input, readout);
  const pad = dialogCardPad();
  pad.append(snapField);
  card.append(pad);
  wrap.append(card);

  const takeoff = dialogSection(t("takeoffSettings.link.title"), t("takeoffSettings.link.note"));
  const takeoffCard = dialogCard();
  const open = dialogButton(t("takeoffSettings.link.action"), "is-small");
  open.addEventListener("click", onOpenTakeoffSettings);
  const takeoffPad = dialogCardPad();
  takeoffPad.append(open);
  takeoffCard.append(takeoffPad);
  takeoff.append(takeoffCard);
  return [wrap, takeoff];
}
