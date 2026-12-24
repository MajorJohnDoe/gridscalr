import { t } from "../../../i18n";
import { normalizeColor } from "../../../model/color";
import { DRAW_COLOR_PRESETS, drawColorLabel } from "../../../model/style";
import type { LineType } from "../../../model/types";
import { colorInputControl, colorSwatchGroup, type ColorChoice } from "../../../ui/colorSwatches";
import { el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { v5Field, v5Pill } from "../../dialogHost";

export const DEFAULT_LINE_TYPE_COLOR = "#4cc9f0";

export function lineTypeStyleLabel(style: LineType["style"]): string {
  return t(style === "dashed" ? "lineType.dialog.dashed" : "lineType.dialog.solid");
}

export function lineTypeSelectLabel(name: string): string {
  return t("lineType.dialog.selectRow", {
    name: name.trim() || t("lineType.dialog.newName"),
  });
}

export function lineTypeIconSpan(name: string, size = 14): HTMLSpanElement {
  const span = el("span", "line-type-icon");
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = icon(name, size);
  return span;
}

function presetChoices(): ColorChoice[] {
  return DRAW_COLOR_PRESETS.map((preset) => ({
    value: preset.color,
    label: drawColorLabel(preset),
  }));
}

export interface LineTypeEditorOptions {
  type: LineType;
  canRemove: boolean;
  onChange: (type: LineType) => void;
  onRemove: () => void;
}

export interface LineTypeEditorView {
  element: HTMLElement;
  nameInput: HTMLInputElement;
}

/** Builds the V5 selected-row editor card for one draft line type. */
export function buildLineTypeEditor(options: LineTypeEditorOptions): LineTypeEditorView {
  const { type, onChange } = options;
  const card = el("section", "d-card line-type-editor");
  const head = el("div", "d-card-head");
  const title = el("span", "d-grow line-type-editor-title", type.name);
  head.append(title, v5Pill(t("lineType.dialog.selectedRow"), "accent"));

  const pad = el("div", "d-card-pad");
  const fields = el("div", "line-type-fields");

  const name = el("input", "d-input line-type-name") as HTMLInputElement;
  name.type = "text";
  name.maxLength = 80;
  name.value = type.name;
  name.placeholder = t("lineType.dialog.name");
  name.addEventListener("input", () => {
    type.name = name.value;
    title.textContent = type.name;
    onChange(type);
  });
  const nameField = v5Field(t("lineType.dialog.name"), name, {
    className: "line-type-name-field",
  });

  const presets = colorSwatchGroup({
    name: `line-type-colour-${type.id}`,
    ariaLabel: t("dialogColor.presets"),
    choices: presetChoices(),
    value: normalizeColor(type.color, DEFAULT_LINE_TYPE_COLOR),
    onChange: (next) => {
      type.color = next;
      custom.setValue(next);
      onChange(type);
    },
  });
  const custom = colorInputControl({
    label: t("lineType.dialog.color"),
    ariaLabel: t("dialogColor.custom"),
    pickerLabel: t("lineType.dialog.color"),
    value: type.color,
    fallback: DEFAULT_LINE_TYPE_COLOR,
    className: "d-color-field line-type-custom-colour",
    onChange: (next) => {
      type.color = next;
      presets.setValue(next);
      onChange(type);
    },
  });
  const colourField = el("div", "d-field line-type-colour");
  colourField.append(el("span", "d-label line-type-colour-label", t("lineType.dialog.color")));
  const colourControls = el("div", "d-inline line-type-colour-controls");
  colourControls.append(presets.element, custom.element);
  colourField.append(colourControls);

  const width = el("input", "d-input line-type-width") as HTMLInputElement;
  width.type = "number";
  width.min = "0.3";
  width.max = "20";
  width.step = "0.1";
  width.value = String(type.widthPt);
  width.addEventListener("input", () => {
    type.widthPt = Math.max(0.3, Math.min(20, Number(width.value) || 2));
    onChange(type);
  });
  const widthField = v5Field(t("lineType.dialog.width"), width, {
    className: "line-type-width-field",
  });

  const style = el("select", "d-select line-type-style") as HTMLSelectElement;
  style.append(
    option("solid", t("lineType.dialog.solid"), type.style === "solid"),
    option("dashed", t("lineType.dialog.dashed"), type.style === "dashed"),
  );
  style.addEventListener("change", () => {
    type.style = style.value === "dashed" ? "dashed" : "solid";
    onChange(type);
  });
  const styleField = v5Field(t("lineType.dialog.style"), style, {
    className: "line-type-style-field",
  });

  fields.append(nameField, colourField, widthField, styleField);
  pad.append(fields);

  const actions = el("div", "d-row line-type-editor-actions");
  const remove = el("button", "d-btn is-small is-ghost line-type-remove");
  remove.type = "button";
  remove.title = t("lineType.dialog.remove");
  remove.append(lineTypeIconSpan("trash"), el("span", "", t("lineType.dialog.remove")));
  remove.disabled = !options.canRemove;
  remove.addEventListener("click", () => {
    if (options.canRemove) options.onRemove();
  });
  actions.append(remove);
  card.append(head, pad, actions);
  return { element: card, nameInput: name };
}
