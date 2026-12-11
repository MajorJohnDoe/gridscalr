import { t } from "../../i18n";
import { defaultColorForItem, isMeasurementKind } from "../../model/layers";
import { setItemsColor, setItemsStrokeWidth } from "../../model/commands";
import {
  setItemDepth,
  setItemFillEnabled,
  setItemFontSize,
  setItemLineStyle,
  setItemRotation,
} from "../../model/commands/itemStyle";
import { STROKE_WIDTH_OPTIONS } from "../../model/style";
import { store } from "../../state/store";
import { colorInputValue, setColorInput } from "../colorInput";
import { colorWithEyedropper } from "../colorPicker";
import { el, option } from "../dom";
import type { InspectorContext } from "./context";

export type StylePart = "appearance" | "text" | "rotation";

const TEXT_KINDS = new Set(["text", "textbox", "cloud", "callout", "stamp", "delta"]);

function appendColourAndSize(
  section: HTMLElement,
  context: InspectorContext,
  mode: "appearance" | "text",
): void {
  const { item, locked, selection } = context;
  const isText = TEXT_KINDS.has(item.kind);
  if (mode === "text" && !isText) return;
  if (mode === "appearance" && isText) return;
  if (item.kind === "image" || item.kind === "symbol") return;

  const styleRow = el("div", "field-row");
  const colorField = el("label", "field");
  // Item colour and cloud text colour are named distinctly (issue #503):
  // the cloud's outline/text colour is not its fill colour (see drawing.ts).
  const colorLabel =
    mode === "text"
      ? item.kind === "cloud"
        ? t("inspector.cloudTextColour")
        : t("inspector.textColour")
      : t("inspector.thisItemColour");
  colorField.append(el("span", "field-label", colorLabel));
  const colorInput = el("input", "color-swatch");
  colorInput.type = "color";
  const fallbackColor = defaultColorForItem(item.kind);
  setColorInput(colorInput, item.color, fallbackColor);
  colorInput.disabled = locked;
  colorInput.addEventListener("change", () => {
    const next = colorInputValue(colorInput, fallbackColor);
    store.mutate((project) => {
      setItemsColor(project, [selection], next);
    }, "change");
  });
  colorField.append(colorWithEyedropper(colorInput, colorLabel));
  styleRow.append(colorField);

  const sizeField = el("label", "field");
  if (isText) {
    sizeField.append(el("span", "field-label", t("inspector.textSize")));
    const sizeWrap = el("div", "input-row");
    const size = el("input", "input");
    size.type = "number";
    size.min = "0.5";
    size.max = "300";
    size.step = "0.5";
    size.value = String(item.fontSize ?? 12);
    size.disabled = locked;
    size.setAttribute("aria-label", t("inspector.textSizePoints"));
    size.addEventListener("change", () => {
      const value = Number(size.value);
      if (!Number.isFinite(value) || value <= 0) {
        size.value = String(item.fontSize ?? 12);
        return;
      }
      store.mutate((project) => {
        setItemFontSize(project, [selection], value);
      }, "change");
    });
    sizeWrap.append(size, el("span", "context-unit", "pt"));
    sizeField.append(sizeWrap);
  } else {
    sizeField.append(el("span", "field-label", t("inspector.strokeWidth")));
    const width = el("select", "select");
    for (const value of STROKE_WIDTH_OPTIONS) {
      width.append(option(String(value), `${value} pt`, Math.abs(value - item.strokeWidth) < 0.01));
    }
    width.disabled = locked;
    width.addEventListener("change", () => {
      store.mutate((project) => {
        setItemsStrokeWidth(project, [selection], Number(width.value));
      }, "change");
    });
    sizeField.append(width);
  }
  styleRow.append(sizeField);
  section.append(styleRow);
}

function appendAppearanceExtras(section: HTMLElement, context: InspectorContext): void {
  const { project, item, locked, selection } = context;
  if (item.kind === "rect" || item.kind === "ellipse") {
    const fillRow = el("label", "check-row");
    const fillToggle = el("input");
    fillToggle.type = "checkbox";
    fillToggle.checked = Boolean(item.fillColor);
    fillToggle.disabled = locked;
    fillToggle.addEventListener("change", () => {
      const fillOpacity = store.ui.style.fillOpacity;
      store.mutate((current) => {
        setItemFillEnabled(current, [selection], fillToggle.checked, fillOpacity);
      }, "change");
    });
    fillRow.append(fillToggle, el("span", "", t("context.fill")));
    section.append(fillRow);
  }

  if (item.kind === "volume") {
    const depthField = el("label", "field");
    depthField.append(el("span", "field-label", t("dialogs.depth.label")));
    const depthWrap = el("div", "input-row");
    const depth = el("input", "input");
    depth.type = "number";
    depth.min = "0.001";
    depth.step = "0.1";
    depth.value = String(item.depth ?? 1);
    depth.disabled = locked;
    depth.setAttribute("aria-label", t("inspector.volumeDepth"));
    depth.addEventListener("change", () => {
      const value = Number(depth.value);
      if (!Number.isFinite(value) || value <= 0) {
        depth.value = String(item.depth ?? 1);
        return;
      }
      store.mutate((current) => {
        setItemDepth(current, [selection], value);
      }, "change");
    });
    depthWrap.append(depth, el("span", "context-unit", project.settings.lengthUnit));
    depthField.append(depthWrap);
    section.append(depthField);
  }

  if (
    isMeasurementKind(item.kind) ||
    item.kind === "polyline" ||
    item.kind === "line" ||
    item.kind === "rect" ||
    item.kind === "ellipse"
  ) {
    const lineField = el("label", "field");
    lineField.append(el("span", "field-label", t("inspector.lineStyle")));
    const lineStyle = el("select", "select");
    lineStyle.append(
      option("solid", t("inspector.solid"), item.lineStyle !== "dashed"),
      option("dashed", t("inspector.dashed"), item.lineStyle === "dashed"),
    );
    lineStyle.disabled = locked;
    lineStyle.setAttribute("aria-label", t("inspector.measurementLineStyle"));
    lineStyle.title = locked ? t("inspector.unlockLineStyle") : t("inspector.solidOrDashed");
    lineStyle.addEventListener("change", () => {
      store.mutate((current) => {
        setItemLineStyle(current, [selection], lineStyle.value === "dashed" ? "dashed" : "solid");
      }, "change");
    });
    lineField.append(lineStyle);
    section.append(lineField);
  }
}

function appendRotation(section: HTMLElement, context: InspectorContext): void {
  const { item, locked, selection } = context;
  if (
    item.kind !== "text" &&
    item.kind !== "textbox" &&
    item.kind !== "rect" &&
    item.kind !== "ellipse" &&
    item.kind !== "image" &&
    item.kind !== "symbol"
  ) {
    return;
  }
  const rotationField = el("label", "field");
  rotationField.append(el("span", "field-label", t("inspector.rotation")));
  const rotationWrap = el("div", "input-row");
  const rotation = el("input", "input");
  rotation.type = "number";
  rotation.min = "-360";
  rotation.max = "360";
  rotation.step = "1";
  rotation.value = String(Math.round(item.rotation ?? 0));
  rotation.disabled = locked;
  rotation.setAttribute("aria-label", t("inspector.rotationDegrees"));
  rotation.addEventListener("change", () => {
    const value = Number(rotation.value);
    if (!Number.isFinite(value)) {
      rotation.value = String(Math.round(item.rotation ?? 0));
      return;
    }
    store.mutate((project) => {
      setItemRotation(project, [selection], value);
    }, "change");
  });
  rotationWrap.append(rotation, el("span", "context-unit", "°"));
  rotationField.append(rotationWrap);
  section.append(rotationField);
}

/**
 * Style controls, optionally restricted to one grouped part. Without a part
 * the historical ungrouped order is preserved for direct callers.
 */
export function appendStyle(
  section: HTMLElement,
  context: InspectorContext,
  part?: StylePart,
): void {
  const { item } = context;
  if (part === "text") {
    appendColourAndSize(section, context, "text");
    return;
  }
  if (part === "rotation") {
    appendRotation(section, context);
    return;
  }
  if (item.kind !== "image" && item.kind !== "symbol") {
    appendColourAndSize(section, context, TEXT_KINDS.has(item.kind) ? "text" : "appearance");
    if (part === "appearance" || part === undefined) {
      appendAppearanceExtras(section, context);
    }
  }
  if (part === undefined) appendRotation(section, context);
}
