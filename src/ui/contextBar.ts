import { CLOUD_FILL_PRESETS, cloudFillColor, cloudFillLabel } from "../model/cloud";
import {
  DEFAULT_DRAW_COLOR,
  layerAppliesToPage,
  layersForKind,
  layerLockedOnPage,
  layerVisibleOnPage,
} from "../model/layers";
import { buildLayerHierarchy } from "../model/layerHierarchy";
import { stampStatusColor } from "../model/stamps";
import { STROKE_WIDTH_OPTIONS } from "../model/style";
import {
  INSPECTION_STATUSES,
  inspectionStatusColor,
  inspectionStatusLabel,
  symbolCategoryColor,
  symbolCategoryLabel,
  symbolCategoryOf,
  symbolFor,
  symbolName,
  symbolSvgMarkup,
  drawingOverflowsArea,
} from "../features/schematics";
import type { LayerKind } from "../model/types";
import { store, toolLayerKind } from "../state/store";
import { pageIdAt } from "../model/pages";
import { measurementSummary } from "../features/measurementFlyout";
import { colorInputValue, setColorInput } from "./colorInput";
import { colorWithEyedropper } from "./colorPicker";
import { clear, el, option } from "./dom";
import { textDialog } from "./dialogs";
import { icon } from "./icons";
import type { PanelActions } from "./panels";
import type { ShellRefs } from "./shell";
import { TOOL_BY_ID, familyForTool, hasToolVariants, isMeasurementTool } from "./toolDefs";
import { openMeasurementFlyout, openToolFamilyVariants, openToolVariants } from "./toolFlyouts";
import { toast } from "./toast";
import { t } from "../i18n";
import {
  armedNeedsUser,
  armedOverrideKeys,
  armedTokenUser,
  disarmTool,
  getArmedTool,
  resetArmedOverrides,
  setArmedRepeat,
  setArmedTokenUser,
  imageOverrideControls,
  svgOverrideControls,
} from "../features/toolChest";

export function renderContextBar(refs: ShellRefs, actions: PanelActions): void {
  clear(refs.contextBar);
  const project = store.project;
  const tool = TOOL_BY_ID.get(store.ui.activeTool);
  const family = tool ? familyForTool(tool.id) : undefined;
  const toolWrap = el("div", "context-tool");
  if (tool) {
    toolWrap.innerHTML = icon(tool.icon, 17);
    toolWrap.append(el("span", "", t(tool.label)));
    // Measurement tools open their settings from the compact summary below;
    // keeping a second variant button there would be a duplicate surface.
    if ((hasToolVariants(tool.id) || family) && !isMeasurementTool(tool.id)) {
      const variants = el("button", "context-variant-btn");
      variants.type = "button";
      variants.title = t("context.chooseVariants");
      variants.setAttribute("aria-label", t("tool.chooseVariants", { name: t(tool.label) }));
      const label =
        tool.id === "line" || tool.id === "polyline"
          ? t("context.lineOptions")
          : family?.id === "rect-ellipse"
            ? t("context.shapeOptions")
            : t("context.variants");
      variants.innerHTML = `${icon("chevronDown", 12)}<span>${label}</span>`;
      variants.addEventListener("click", () => {
        if (family) openToolFamilyVariants(variants, family);
        else openToolVariants(variants, tool.id);
      });
      toolWrap.append(variants);
    }
  }
  refs.contextBar.append(toolWrap);
  refs.contextBar.append(el("div", "context-hint", tool ? t(tool.hint) : ""));
  const armedTool = getArmedTool();
  if (armedTool && project) {
    const chip = el("div", "toolchest-armed-chip");
    chip.append(
      el(
        "span",
        "toolchest-armed-chip-name",
        t("toolChest.armed", {
          name: armedTool.tool.name,
          mode: t(
            armedTool.tool.mode === "copy"
              ? "toolChest.mode.copy"
              : armedTool.tool.mode === "apply"
                ? "toolChest.mode.apply"
                : "toolChest.mode.properties",
          ),
        }),
      ),
      el("span", "context-hint", t("toolChest.armHint")),
    );
    const imageControls =
      armedTool.tool.type === "image"
        ? imageOverrideControls()
        : armedTool.tool.type === "svg"
          ? svgOverrideControls()
          : null;
    if (imageControls) chip.append(imageControls);
    const overrides = armedOverrideKeys(armedTool);
    if (overrides.length) {
      const marker = el(
        "span",
        "toolchest-override-marker",
        t("toolChest.overridesActive", { count: overrides.length }),
      );
      marker.dataset.overrides = overrides.join(",");
      const reset = el("button", "btn btn-small btn-ghost toolchest-reset-overrides");
      reset.type = "button";
      reset.textContent = t("toolChest.resetOverrides");
      reset.addEventListener("click", () => {
        resetArmedOverrides(armedTool);
        renderContextBar(refs, actions);
      });
      chip.append(marker, reset);
    }
    if (armedNeedsUser(armedTool)) {
      const tokenInput = el("input", "input toolchest-token-override") as HTMLInputElement;
      tokenInput.type = "text";
      tokenInput.value = armedTokenUser(armedTool);
      tokenInput.maxLength = 80;
      tokenInput.title = t("toolChest.tokenOverride");
      tokenInput.setAttribute("aria-label", t("toolChest.tokenOverride"));
      tokenInput.addEventListener("change", () => {
        setArmedTokenUser(tokenInput.value);
        renderContextBar(refs, actions);
      });
      chip.append(tokenInput);
    }
    const repeatBtn = el("button", "btn btn-small btn-ghost") as HTMLButtonElement;
    repeatBtn.type = "button";
    repeatBtn.textContent = t("toolChest.repeat");
    repeatBtn.setAttribute("aria-pressed", String(armedTool.repeat));
    repeatBtn.classList.toggle("is-active", armedTool.repeat);
    repeatBtn.addEventListener("click", () => {
      setArmedRepeat(!armedTool.repeat);
      renderContextBar(refs, actions);
    });
    const cancelBtn = el("button", "btn btn-small btn-ghost") as HTMLButtonElement;
    cancelBtn.type = "button";
    cancelBtn.textContent = t("toolChest.cancelArmed");
    cancelBtn.addEventListener("click", () => {
      disarmTool();
      renderContextBar(refs, actions);
    });
    chip.append(repeatBtn, cancelBtn);
    refs.contextBar.append(chip);
  }
  if (!project) return;
  if (store.readOnly) {
    const note = el("span", "context-view-only", t("viewOnly.contextHint"));
    note.title = t("viewOnly.statusTitle");
    refs.contextBar.append(note);
    return;
  }

  if (drawingOverflowsArea(project, store.ui.page)) {
    const warning = el("button", "context-area-warning");
    warning.type = "button";
    warning.title = t("context.outsideAreaHint");
    warning.append(document.createTextNode(t("context.outsideArea")));
    warning.addEventListener("click", () => actions.fitDrawingToArea());
    refs.contextBar.append(warning);
  }

  const controls = el("div", "context-controls");

  const activeLayer = project.layers.find((layer) => layer.id === project.activeLayerId);
  const targetKind = toolLayerKind(store.ui.activeTool);
  const layerTarget = el("label", "layer-target");
  // A measurement target layer lives in the measurement flyout, together with
  // the rest of the New measurement settings. Drawing and neutral tools keep
  // their direct picker.
  if (activeLayer && targetKind !== "measure") {
    const page = store.ui.page;
    const pageId = pageIdAt(project, page) ?? "";
    const hierarchy = buildLayerHierarchy(project.layers);
    const activeVisible = layerVisibleOnPage(activeLayer, pageId, hierarchy);
    const activeLocked = layerLockedOnPage(activeLayer, pageId, hierarchy);
    layerTarget.classList.toggle(
      "is-warning",
      Boolean(targetKind && (!activeVisible || activeLocked)),
    );
    const dot = el("span", "layer-target-dot");
    dot.style.background = activeLayer.color;
    const select = el("select", "select layer-target-select");
    select.title = t("context.layerReceives");
    select.setAttribute("aria-label", t("context.targetLayer"));
    for (const kind of ["draw", "measure"] as LayerKind[]) {
      if (targetKind && kind !== targetKind) continue;
      const group = document.createElement("optgroup");
      group.label = kind === "measure" ? t("context.measurements") : t("context.drawings");
      // Match the Layers panel's page scope, but always keep the active layer
      // visible so the picker never silently shows a different layer than the
      // one new items would use.
      for (const candidate of [...layersForKind(project, kind)]
        .filter((layer) => layer.id === activeLayer.id || layerAppliesToPage(layer, pageId))
        .reverse()) {
        const otherPage = !layerAppliesToPage(candidate, pageId);
        group.append(
          option(
            candidate.id,
            otherPage ? `${candidate.name}${t("context.otherPage")}` : candidate.name,
            candidate.id === activeLayer.id,
          ),
        );
      }
      if (group.childElementCount) select.append(group);
    }
    select.addEventListener("change", () => {
      store.setActiveLayer(select.value);
      const next = store.project?.layers.find((layer) => layer.id === select.value);
      if (
        targetKind &&
        next &&
        (!layerVisibleOnPage(next, pageId, hierarchy) || layerLockedOnPage(next, pageId, hierarchy))
      ) {
        toast(
          t("context.targetUnavailable", {
            name: next.name,
            state: layerLockedOnPage(next, pageId, hierarchy)
              ? t("context.stateLocked")
              : t("context.stateHidden"),
          }),
          "warning",
        );
      }
    });
    layerTarget.append(el("span", "layer-target-label", t("context.layer")), dot, select);
    if (targetKind && (!activeVisible || activeLocked)) {
      const warning = el("span", "layer-target-warning");
      warning.title = activeLocked ? t("context.targetLocked") : t("context.targetHidden");
      warning.innerHTML = icon(activeLocked ? "lock" : "eyeOff", 13);
      layerTarget.append(warning);
    }
    controls.append(layerTarget, el("div", "divider-v"));
  }

  if (isMeasurementTool(store.ui.activeTool)) {
    const measureOptions = el("button", "btn btn-small btn-ghost context-measure-options");
    measureOptions.type = "button";
    measureOptions.title = t("context.measureOptionsTitle");
    measureOptions.setAttribute("aria-label", t("context.measureOptionsAria"));
    measureOptions.setAttribute("aria-expanded", "false");
    measureOptions.setAttribute("aria-haspopup", "dialog");
    measureOptions.innerHTML = `${icon("markups", 14)}<span class="context-measure-summary"></span>${icon("chevronDown", 12)}`;
    const summary = measureOptions.querySelector<HTMLElement>(".context-measure-summary");
    const updateSummary = (): void => {
      const current = store.project;
      if (!current || !summary) return;
      summary.textContent = measurementSummary(current, store.ui);
      // The summary is compact and can truncate at narrow widths; the tooltip
      // keeps the full category, room, type, area mode and target layer.
      measureOptions.title = summary.textContent;
    };
    updateSummary();
    // The summary is a compact read-out; it opens the same flyout the rail does.
    measureOptions.addEventListener("click", () =>
      openMeasurementFlyout(measureOptions, store.ui.activeTool, { onChange: updateSummary }),
    );
    controls.append(measureOptions, el("div", "divider-v"));
  }

  if (store.ui.activeTool === "symbol") {
    const definition = symbolFor(store.ui.symbolId);
    const symbolButton = el("button", "btn btn-small btn-ghost context-symbol-button");
    symbolButton.type = "button";
    symbolButton.title = t("context.openSymbols");
    symbolButton.setAttribute("aria-label", t("context.openSymbols"));
    const schematic = definition.style === "schematic";
    const color = schematic ? "currentColor" : symbolCategoryColor(symbolCategoryOf(definition.id));
    symbolButton.innerHTML = `${symbolSvgMarkup(definition, 16, color)}<span>${symbolName(definition.id)}</span>`;
    symbolButton.addEventListener("click", () => store.setLeftTab("symbols"));

    const category = el(
      "span",
      "context-symbol-category",
      symbolCategoryLabel(definition.category),
    );
    if (!schematic) category.style.color = color;

    const status = el("select", "select context-symbol-status");
    status.setAttribute("aria-label", t("context.statusNext"));
    status.title = t("context.statusNextTitle");
    status.append(option("", t("context.notAssessed"), !store.ui.symbolStatus));
    for (const value of INSPECTION_STATUSES) {
      status.append(option(value, inspectionStatusLabel(value), store.ui.symbolStatus === value));
    }
    status.value = store.ui.symbolStatus ?? "";
    status.style.color = inspectionStatusColor(store.ui.symbolStatus ?? undefined);
    status.addEventListener("change", () => {
      store.setSymbolStatus(
        status.value ? (status.value as (typeof INSPECTION_STATUSES)[number]) : null,
      );
    });
    controls.append(symbolButton, category, status, el("div", "divider-v"));
  }

  if (store.ui.activeTool === "polyline" && store.project) {
    const project = store.project;
    const lineTypeWrap = el("label", "context-number");
    lineTypeWrap.append(el("span", "", t("context.lineType")));
    const select = el("select", "select");
    select.title = t("context.lineType");
    for (const lineType of project.lineTypes) {
      select.append(option(lineType.id, lineType.name, lineType.id === store.ui.lineTypeId));
    }
    select.addEventListener("change", () => store.setLineType(select.value));
    const editLineTypes = el("button", "icon-btn", "⋯");
    editLineTypes.type = "button";
    editLineTypes.title = t("context.editLineTypes");
    editLineTypes.setAttribute("aria-label", t("context.editLineTypes"));
    editLineTypes.addEventListener("click", () => actions.editLineTypes());
    lineTypeWrap.append(select, editLineTypes);
    controls.append(lineTypeWrap, el("div", "divider-v"));
  }

  if (
    store.ui.activeTool === "pen" ||
    store.ui.activeTool === "line" ||
    store.ui.activeTool === "arrow" ||
    store.ui.activeTool === "rect" ||
    store.ui.activeTool === "ellipse" ||
    store.ui.activeTool === "highlight" ||
    store.ui.activeTool === "text" ||
    store.ui.activeTool === "textbox" ||
    store.ui.activeTool === "cloud" ||
    store.ui.activeTool === "callout" ||
    store.ui.activeTool === "stamp" ||
    store.ui.activeTool === "delta"
  ) {
    const color = el("input", "color-swatch");
    color.type = "color";
    const cloudPreset = store.ui.activeTool === "cloud" ? cloudFillColor(store.ui.cloudFill) : null;
    const fallbackColor = DEFAULT_DRAW_COLOR;
    setColorInput(
      color,
      store.ui.activeTool === "stamp"
        ? stampStatusColor(store.ui.stampText, store.ui.style.color)
        : (cloudPreset ?? store.ui.style.color),
      fallbackColor,
    );
    color.title =
      store.ui.activeTool === "stamp"
        ? t("context.stampColour")
        : cloudPreset
          ? t("context.cloudColour")
          : t("context.markupColour");
    color.disabled = store.ui.activeTool === "stamp" || Boolean(cloudPreset);
    color.addEventListener("change", () =>
      store.setStyle({ color: colorInputValue(color, fallbackColor) }),
    );
    const width = el("select", "select");
    for (const value of STROKE_WIDTH_OPTIONS) {
      width.append(option(String(value), `${value} pt`, value === store.ui.style.strokeWidth));
    }
    width.title = t("context.strokeWidth");
    width.addEventListener("change", () => store.setStyle({ strokeWidth: Number(width.value) }));
    controls.append(colorWithEyedropper(color, color.title));
    if (store.ui.activeTool !== "textbox") controls.append(width);
    if (
      store.ui.activeTool === "text" ||
      store.ui.activeTool === "textbox" ||
      store.ui.activeTool === "cloud" ||
      store.ui.activeTool === "callout" ||
      store.ui.activeTool === "stamp" ||
      store.ui.activeTool === "delta"
    ) {
      const sizeWrap = el("label", "context-number");
      sizeWrap.title = t("context.textSizePoints");
      sizeWrap.append(el("span", "", t("context.size")));
      const fontSize = el("input", "input context-number-input");
      fontSize.type = "number";
      fontSize.min = "0.5";
      fontSize.max = "300";
      fontSize.step = "0.5";
      fontSize.value = String(store.ui.style.fontSize);
      fontSize.setAttribute("aria-label", t("context.textSizePoints"));
      fontSize.addEventListener("change", () => {
        const value = Number(fontSize.value);
        if (Number.isFinite(value) && value > 0) {
          store.setStyle({ fontSize: Math.max(0.5, Math.min(300, value)) });
        } else {
          fontSize.value = String(store.ui.style.fontSize);
        }
      });
      sizeWrap.append(fontSize, el("span", "context-unit", "pt"));
      controls.append(sizeWrap);
    }
    controls.append(el("div", "divider-v"));
  }

  if (store.ui.activeTool === "highlight") {
    const shapeField = el("label", "context-field");
    shapeField.title = t("context.highlightMode");
    shapeField.append(el("span", "context-field-label", t("context.mode")));
    const shapeSelect = el("select", "select context-select");
    shapeSelect.setAttribute("aria-label", t("context.highlightMode"));
    shapeSelect.append(
      option("stroke", t("tool.pen"), store.ui.highlightShape === "stroke"),
      option("rectangle", t("tool.rect"), store.ui.highlightShape === "rectangle"),
      option("polygon", t("context.polygon"), store.ui.highlightShape === "polygon"),
    );
    shapeSelect.addEventListener("change", () =>
      store.setHighlightShape(shapeSelect.value as "stroke" | "rectangle" | "polygon"),
    );
    shapeField.append(shapeSelect);
    controls.prepend(shapeField, el("div", "divider-v"));
  }

  if (store.ui.activeTool === "stamp") {
    const presetField = el("label", "context-field");
    presetField.title = t("context.stampPresetNext");
    presetField.append(el("span", "context-field-label", t("context.stamp")));
    const presetSelect = el("select", "select context-select");
    presetSelect.setAttribute("aria-label", t("context.stampPreset"));
    const presets = project.settings.stampPresets.length
      ? project.settings.stampPresets
      : ["APPROVED"];
    if (!presets.includes(store.ui.stampText)) {
      presetSelect.append(option(store.ui.stampText, store.ui.stampText, true));
    }
    for (const preset of presets) {
      presetSelect.append(option(preset, preset, preset === store.ui.stampText));
    }
    presetSelect.addEventListener("change", () => store.setStampText(presetSelect.value));
    const custom = el("button", "btn btn-small btn-ghost", t("context.custom"));
    custom.type = "button";
    custom.addEventListener("click", () => {
      void textDialog(
        t("context.customStampTitle"),
        t("context.customStampSubtitle"),
        store.ui.stampText,
        t("context.statusPlaceholder"),
      ).then((value) => {
        if (value !== null && value.trim()) store.setStampText(value.trim());
      });
    });
    presetField.append(presetSelect);
    controls.prepend(presetField, custom, el("div", "divider-v"));
  }

  if (store.ui.activeTool === "delta") {
    const revisionField = el("label", "context-field");
    revisionField.title = t("context.revisionNumber");
    revisionField.append(el("span", "context-field-label", t("context.revision")));
    const revision = el("input", "input context-room-input");
    revision.type = "text";
    revision.value = store.ui.deltaText;
    revision.setAttribute("aria-label", t("context.revisionNumber"));
    revision.addEventListener("input", () => store.setDeltaText(revision.value));
    revisionField.append(revision);
    controls.prepend(revisionField, el("div", "divider-v"));
  }

  if (store.ui.activeTool === "arrow") {
    const headsField = el("label", "context-field");
    headsField.title = t("context.arrowheads");
    headsField.append(el("span", "context-field-label", t("context.heads")));
    const heads = el("select", "select context-select");
    heads.setAttribute("aria-label", t("context.arrowheads"));
    heads.append(
      option("end", t("context.single"), store.ui.arrowHeads === "end"),
      option("both", t("context.double"), store.ui.arrowHeads === "both"),
    );
    heads.addEventListener("change", () =>
      store.setArrowHeads(heads.value === "both" ? "both" : "end"),
    );
    headsField.append(heads);
    controls.prepend(headsField, el("div", "divider-v"));
  }

  if (store.ui.activeTool === "cloud") {
    const textToggle = toggleButton("callout", t("context.textBox"), store.ui.cloudText, () => {
      store.setCloudText(!store.ui.cloudText);
    });
    const fillField = el("label", "context-field");
    fillField.title = t("context.fillPresetNext");
    fillField.append(el("span", "context-field-label", t("context.fill")));
    const fillSelect = el("select", "select context-select");
    fillSelect.setAttribute("aria-label", t("context.cloudFillPreset"));
    for (const preset of CLOUD_FILL_PRESETS) {
      fillSelect.append(
        option(preset.id, cloudFillLabel(preset.id), preset.id === store.ui.cloudFill),
      );
    }
    fillSelect.addEventListener("change", () =>
      store.setCloudFill(fillSelect.value as typeof store.ui.cloudFill),
    );
    fillField.append(fillSelect);
    controls.prepend(textToggle, fillField, el("div", "divider-v"));
  }

  refs.contextBar.append(controls);
}

function toggleButton(
  iconName: string,
  label: string,
  active: boolean,
  onClick: () => void,
): HTMLButtonElement {
  const btn = el("button", `toggle${active ? " is-on" : ""}`);
  btn.type = "button";
  btn.innerHTML = `${icon(iconName, 14)}<span>${label}</span>`;
  btn.setAttribute("aria-pressed", String(active));
  btn.addEventListener("click", onClick);
  return btn;
}
