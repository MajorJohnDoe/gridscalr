import { t } from "../../i18n";
import { updateProjectName } from "../../model/commands/settings";
import { PROJECT_NAME_MAX_LENGTH, normalizeProjectName } from "../../model/projectName";
import { store } from "../../state/store";
import { el } from "../dom";
import { settingRow } from "../settingsControls";
import { dialogCard, dialogSection } from "../settingsLayout";

export function projectSection(): HTMLElement {
  const project = store.project!;
  const wrap = dialogSection(t("settings.projectTitle"), t("settings.fileNameNote"));
  const card = dialogCard();
  const input = el("input", "d-input");
  input.type = "text";
  input.value = project.name;
  input.maxLength = PROJECT_NAME_MAX_LENGTH;
  input.setAttribute("aria-label", t("settings.projectName"));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      input.blur();
    }
  });
  input.addEventListener("change", () => {
    const current = store.project;
    if (!current) return;
    const name = normalizeProjectName(input.value, current.name);
    input.value = name;
    if (name === current.name) return;
    store.mutate((next) => {
      updateProjectName(next, name);
    }, "change");
  });
  card.append(settingRow(t("settings.projectName"), t("settings.projectNote"), input));
  wrap.append(card);
  return wrap;
}
