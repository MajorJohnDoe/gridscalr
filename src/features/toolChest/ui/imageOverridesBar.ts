import type { ImageMode } from "../../../model/types";
import { t } from "../../../i18n";
import { el, option } from "../../../ui/dom";
import {
  armedImageSettings,
  setArmedImageMode,
  setArmedImageOpacity,
  setArmedImageRotation,
  setArmedImageSize,
} from "../imageOverrides";

/**
 * Temporary image-tool override controls for the context bar: rotation,
 * opacity, background/annotation draw mode and size in pt. Every change is
 * session-only; the stored tool is never written.
 */

function numberField(
  label: string,
  value: string,
  options: { min: number; max: number; step: number },
  onCommit: (value: number) => void,
): HTMLElement {
  const wrap = el("label", "context-number toolchest-image-override");
  wrap.title = label;
  wrap.append(el("span", "", label));
  const input = el("input", "input context-number-input") as HTMLInputElement;
  input.type = "number";
  input.min = String(options.min);
  input.max = String(options.max);
  input.step = String(options.step);
  input.value = value;
  input.setAttribute("aria-label", label);
  input.addEventListener("change", () => {
    const next = Number(input.value);
    if (Number.isFinite(next)) onCommit(next);
  });
  wrap.append(input);
  return wrap;
}

export function imageOverrideControls(): HTMLElement | null {
  const settings = armedImageSettings();
  if (!settings) return null;
  const wrap = el("div", "toolchest-image-overrides");
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", t("toolChest.image.overridesAria"));

  wrap.append(
    numberField(
      t("toolChest.image.rotation"),
      String(Math.round(settings.rotation)),
      { min: 0, max: 360, step: 1 },
      (value) => setArmedImageRotation(value),
    ),
  );
  wrap.append(
    numberField(
      t("toolChest.image.opacity"),
      String(Math.round(settings.opacity * 100)),
      { min: 0, max: 100, step: 1 },
      (value) => setArmedImageOpacity(value / 100),
    ),
  );

  const modeWrap = el("label", "context-field toolchest-image-override");
  modeWrap.title = t("toolChest.image.mode");
  modeWrap.append(el("span", "context-field-label", t("toolChest.image.mode")));
  const select = el("select", "select context-select") as HTMLSelectElement;
  select.setAttribute("aria-label", t("toolChest.image.mode"));
  select.append(
    option("background", t("inspector.backgroundMode"), settings.imageMode === "background"),
    option("annotation", t("inspector.annotationMode"), settings.imageMode === "annotation"),
  );
  select.value = settings.imageMode;
  select.addEventListener("change", () => {
    setArmedImageMode(select.value === "annotation" ? "annotation" : ("background" as ImageMode));
  });
  modeWrap.append(select);
  wrap.append(modeWrap);

  wrap.append(
    numberField(
      t("toolChest.image.widthPt"),
      String(Number(settings.widthPt.toFixed(2))),
      { min: 0.5, max: 1_000_000, step: 1 },
      (value) => setArmedImageSize("width", value),
    ),
    numberField(
      t("toolChest.image.heightPt"),
      String(Number(settings.heightPt.toFixed(2))),
      { min: 0.5, max: 1_000_000, step: 1 },
      (value) => setArmedImageSize("height", value),
    ),
  );
  return wrap;
}
