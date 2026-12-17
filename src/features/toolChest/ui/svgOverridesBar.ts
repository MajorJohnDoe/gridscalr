import { t } from "../../../i18n";
import { el } from "../../../ui/dom";
import {
  armedSvgSettings,
  setArmedSvgOpacity,
  setArmedSvgRotation,
  setArmedSvgSize,
} from "../svgOverrides";

/**
 * Temporary SVG-tool override controls for the context bar: rotation, opacity
 * and proportional size in pt. No draw-mode toggle exists for SVG tools
 * (always annotation). Every change is session-only.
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

export function svgOverrideControls(): HTMLElement | null {
  const settings = armedSvgSettings();
  if (!settings) return null;
  const wrap = el("div", "toolchest-image-overrides toolchest-svg-overrides");
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", t("toolChest.svg.overridesAria"));
  wrap.append(
    numberField(
      t("toolChest.image.rotation"),
      String(Math.round(settings.rotation)),
      { min: 0, max: 360, step: 1 },
      (value) => setArmedSvgRotation(value),
    ),
    numberField(
      t("toolChest.image.opacity"),
      String(Math.round(settings.opacity * 100)),
      { min: 0, max: 100, step: 1 },
      (value) => setArmedSvgOpacity(value / 100),
    ),
    numberField(
      t("toolChest.image.widthPt"),
      String(Number(settings.widthPt.toFixed(2))),
      { min: 0.5, max: 1_000_000, step: 1 },
      (value) => setArmedSvgSize("width", value),
    ),
    numberField(
      t("toolChest.image.heightPt"),
      String(Number(settings.heightPt.toFixed(2))),
      { min: 0.5, max: 1_000_000, step: 1 },
      (value) => setArmedSvgSize("height", value),
    ),
  );
  return wrap;
}
