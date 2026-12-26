import { lengthUnitLabel, unitLabel } from "../../../model/units";
import type { Project } from "../../../model/types";
import { store } from "../../../state/store";
import { el, option } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { t, type MessageKey } from "../../../i18n";
import { helpTip } from "../../helpTip";

/**
 * The compact project-defaults strip of the Objects tab: the default
 * category, the project waste percent and rounding step, and the project
 * units stated once for every measured object. The controls keep the
 * handlers the old defaults block used, so a change stays one undo step.
 */
export function objectDefaultsStrip(project: Project, onChanged?: () => void): HTMLElement {
  const strip = el("div", "takeoff-object-defaults");

  const defaultCategory = el("select", "d-select takeoff-object-default-category");
  defaultCategory.setAttribute("aria-label", t("settings.defaultCategoryLabel"));
  for (const category of project.categories) {
    defaultCategory.append(
      option(
        category.id,
        category.name,
        category.id === project.settings.quantity.defaultCategoryId,
      ),
    );
  }
  defaultCategory.addEventListener("change", () => {
    store.setDefaultCategory(defaultCategory.value);
    onChanged?.();
  });

  const waste = el("input", "d-input takeoff-object-default-number");
  waste.type = "number";
  waste.min = "0";
  waste.max = "100";
  waste.step = "0.5";
  waste.value = String(project.settings.quantity.wastePercent);
  waste.setAttribute("aria-label", t("settings.wasteAria"));
  waste.addEventListener("change", () => {
    const value = Number(waste.value);
    if (waste.value.trim() === "" || !Number.isFinite(value) || value < 0 || value > 100) {
      waste.value = String(project.settings.quantity.wastePercent);
      toast(t("settings.wasteInvalid"), "warning");
      return;
    }
    store.setQuantityDefaults({ wastePercent: value });
    onChanged?.();
  });

  const rounding = el("input", "d-input takeoff-object-default-number");
  rounding.type = "number";
  rounding.min = "0";
  rounding.step = "0.01";
  rounding.value = String(project.settings.quantity.roundingStep);
  rounding.setAttribute("aria-label", t("settings.roundingAria"));
  rounding.addEventListener("change", () => {
    const value = Number(rounding.value);
    if (rounding.value.trim() === "" || !Number.isFinite(value) || value < 0) {
      rounding.value = String(project.settings.quantity.roundingStep);
      toast(t("settings.roundingInvalid"), "warning");
      return;
    }
    store.setQuantityDefaults({ roundingStep: value });
    onChanged?.();
  });

  const units = el(
    "span",
    "takeoff-object-units",
    t("takeoffSettings.objects.unitsLine", {
      length: lengthUnitLabel(project.settings.lengthUnit),
      area: unitLabel(project.settings.areaUnit),
    }),
  );
  // Each control keeps its aria-label, so the label row is a plain div: the
  // (?) trigger sits between the visible label and the control inside it.
  const fieldWithHelp = (label: string, control: HTMLElement, helpKey: MessageKey) => {
    const wrap = el("div", "d-field takeoff-object-default-field");
    wrap.append(el("span", "d-label", label), helpTip(label, t(helpKey)), control);
    return wrap;
  };
  strip.append(
    fieldWithHelp(
      t("settings.defaultCategoryLabel"),
      defaultCategory,
      "takeoffDialog.help.defaultCategory",
    ),
    fieldWithHelp(t("settings.wastePercent"), waste, "takeoffDialog.help.waste"),
    fieldWithHelp(t("settings.roundUp"), rounding, "takeoffDialog.help.roundUp"),
    units,
  );
  return strip;
}
