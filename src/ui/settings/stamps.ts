import { t } from "../../i18n";
import { loadGlobalStampPresets } from "../../io/stampDefaults";
import { updateStampPresets } from "../../model/commands/settings";
import { store } from "../../state/store";
import { el } from "../dom";
import { presetEditor } from "../settingsControls";
import {
  dialogActions,
  dialogButton,
  dialogCard,
  dialogCardPad,
  dialogSection,
} from "../settingsLayout";
import { toast } from "../toast";

export function stampsSection(onRefresh: () => void): HTMLElement {
  const project = store.project!;
  const wrap = dialogSection(t("settings.stampsTitle"), t("settings.stampsNote"));
  const card = dialogCard();

  const editor = presetEditor(
    project.settings.stampPresets,
    (next) => {
      store.mutate((current) => {
        updateStampPresets(current, next);
      }, "change");
    },
    t("settings.newPreset"),
  );

  const loadDefaults = dialogButton(t("settings.loadDefaults"), "is-small is-outline");
  loadDefaults.addEventListener("click", () => {
    const next = loadGlobalStampPresets();
    store.mutate((current) => {
      updateStampPresets(current, next);
    }, "change");
    toast(t("settings.stampsUpdated"), "success");
    onRefresh();
  });

  const editorPad = dialogCardPad();
  editorPad.append(el("span", "d-label", t("settings.projectPresets")), editor);
  const actionPad = dialogCardPad();
  actionPad.classList.add("settings-card-actions");
  actionPad.append(dialogActions(loadDefaults));
  card.append(editorPad, actionPad);
  wrap.append(card);
  return wrap;
}
