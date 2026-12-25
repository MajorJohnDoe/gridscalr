import { countQuantityOf, countTypeLabel } from "../../model/countTypes";
import { t } from "../../i18n";
import { allRooms, categoryForItem, normalizeRoom } from "../../model/categories";
import { LABEL_MAX_SIZE, LABEL_MIN_SIZE, clampLabelSize } from "../../model/label";
import { labelFitLabel } from "../../model/labelLayout";
import { isMeasurementKind } from "../../model/layers";
import { resetItemLabelPlacement } from "../../model/commands";
import { releaseItemLabelFit, setItemLabelSize } from "../../model/commands/itemLabel";
import {
  setItemAreaMode,
  setItemCategory,
  setItemCountQuantity,
  setItemCountType,
  setItemRoom,
} from "../../model/commands/itemMeta";
import type { AreaMode, CountType, MarkupItem } from "../../model/types";
import { formatNumber } from "../../model/units";
import { store } from "../../state/store";
import { appendSpaceSuggestionChip } from "../../features/spaces";
import { legacyTakeoffSettingsTarget, openTakeoffWorkspace } from "../../features/takeoffWorkspace";
import { el, option } from "../dom";
import { toast } from "../toast";
import type { InspectorContext } from "./context";

/**
 * Short "Edit" button beside a category/count-type dropdown (issue #512).
 * The visible label stays short; the full "Edit object '<name>'…" text is
 * the title (when enabled) and the aria-label. Semantics are unchanged:
 * the caller opens Takeoff settings > Objects on the selected object.
 */
function editObjectButton(fullName: string, onClick: () => void): HTMLButtonElement {
  const button = el(
    "button",
    "btn btn-small takeoff-edit-object",
    t("takeoffSettings.inspector.editObjectShort"),
  );
  button.type = "button";
  button.disabled = store.readOnly;
  button.title = store.readOnly ? t("viewOnly.disabled") : fullName;
  button.setAttribute("aria-label", fullName);
  button.addEventListener("click", onClick);
  return button;
}

export interface MeasurementLabelState {
  kind: "locked" | "moved" | "size";
  text: string;
}

/**
 * Non-default measurement-label state for the header chip, the Appearance
 * tab dot and the label block heading (issue #512). Priority: locked inside
 * an area, then a manually placed label, then an explicit per-item size.
 * The explanatory prose paragraph is gone; this state text replaces it.
 */
export function measurementLabelState(item: MarkupItem): MeasurementLabelState | null {
  if (!isMeasurementKind(item.kind)) return null;
  if (item.labelFit) {
    return {
      kind: "locked",
      text: t("inspector.labelChipLocked", { placement: labelFitLabel(item.labelFit) }),
    };
  }
  if (item.labelOffset || item.labelAnchor) {
    return { kind: "moved", text: t("inspector.labelChipMoved") };
  }
  if (item.labelSize !== undefined) {
    return {
      kind: "size",
      text: t("inspector.labelChipSize", {
        size: `${formatNumber(clampLabelSize(item.labelSize), 1)} pt`,
      }),
    };
  }
  return null;
}

/**
 * Label placement/size controls as the accentuated "Label" sub-block inside
 * the Appearance tab (issue #512, replacing the standalone Label group).
 */
export function appendMeasurementLabel(section: HTMLElement, context: InspectorContext): void {
  const { project, item, locked, selection } = context;
  if (!isMeasurementKind(item.kind)) return;
  const block = el("div", "inspector-label-block");
  block.setAttribute("data-inspector-label-block", "");
  const blockHead = el("div", "inspector-label-block-head");
  blockHead.append(el("span", "inspector-label-block-title", t("inspector.labelBlockTitle")));
  const state = measurementLabelState(item);
  if (state?.kind === "locked" || state?.kind === "moved") {
    blockHead.append(el("span", "inspector-label-block-state", state.text));
  }
  block.append(blockHead);
  // #522: the reset/release actions sit together under the size slider
  // instead of above it, as one wrapping row of equal buttons. Handlers,
  // titles, disabled state and the visibility conditions below are exactly
  // as before; only their place in the block moved.
  const resetLabel = (() => {
    if (!(item.labelOffset || item.labelAnchor || item.labelFit)) return undefined;
    const button = el("button", "btn btn-small", t("inspector.resetLabelPosition"));
    button.type = "button";
    button.disabled = locked;
    button.title = locked ? t("inspector.unlockLayerMove") : t("inspector.resetLabelPositionTitle");
    button.addEventListener("click", () => {
      store.mutate((project) => {
        resetItemLabelPlacement(project, item.id);
      }, "change");
    });
    return button;
  })();

  const release = (() => {
    if (!item.labelFit) return undefined;
    const button = el("button", "btn btn-small", t("inspector.releaseInsideArea"));
    button.type = "button";
    button.disabled = locked;
    button.addEventListener("click", () => {
      store.mutate((project) => {
        releaseItemLabelFit(project, [selection]);
      }, "change");
    });
    return button;
  })();

  const projectLabelSize = clampLabelSize(project.settings.labelSize);
  const currentLabelSize = clampLabelSize(item.labelSize ?? projectLabelSize);
  const sizeField = el("label", "field");
  sizeField.style.marginTop = "10px";
  const sizeHead = el("div", "section-head");
  sizeHead.style.marginBottom = "4px";
  sizeHead.append(el("span", "field-label", t("inspector.labelSize")));
  const sizeValue = el("span", "range-value", `${formatNumber(currentLabelSize, 1)} pt`);
  sizeHead.append(sizeValue);
  const sizeRange = el("input");
  sizeRange.type = "range";
  sizeRange.min = String(LABEL_MIN_SIZE);
  sizeRange.max = String(LABEL_MAX_SIZE);
  sizeRange.step = "0.5";
  sizeRange.value = String(currentLabelSize);
  sizeRange.disabled = locked;
  sizeRange.setAttribute("aria-label", t("inspector.labelSizePoints"));
  sizeRange.title = t("inspector.labelSizeNote");
  sizeRange.addEventListener("input", () => {
    sizeValue.textContent = `${formatNumber(Number(sizeRange.value), 1)} pt`;
  });
  sizeRange.addEventListener("change", () => {
    const value = clampLabelSize(Number(sizeRange.value));
    store.mutate((project) => {
      setItemLabelSize(project, [selection], value);
    }, "change");
  });
  sizeField.append(sizeHead, sizeRange);
  block.append(sizeField);

  const resetSize = (() => {
    if (item.labelSize === undefined) return undefined;
    const button = el("button", "btn btn-small", t("inspector.resetLabelSize"));
    button.type = "button";
    button.disabled = locked;
    button.title = locked
      ? t("inspector.unlockLayerResetLabel")
      : t("inspector.followProjectDefault", { size: formatNumber(projectLabelSize, 1) });
    button.addEventListener("click", () => {
      store.mutate((project) => {
        setItemLabelSize(project, [selection], undefined);
      }, "change");
    });
    return button;
  })();

  const labelActions = [resetLabel, release, resetSize].filter(
    (button): button is HTMLButtonElement => Boolean(button),
  );
  if (labelActions.length) {
    const row = el("div", "inspector-label-actions");
    row.setAttribute("data-inspector-label-actions", "");
    row.append(...labelActions);
    block.append(row);
  }
  section.append(block);
}

/** Category/room/count controls (the Measurement & quantities group). */
export function appendMeasurementQuantities(
  section: HTMLElement,
  context: InspectorContext,
  options: { areaMode?: boolean } = {},
): void {
  const { project, item, locked, selection } = context;
  if (!isMeasurementKind(item.kind)) return;
  if (item.kind === "count") {
    const typeField = el("label", "field");
    typeField.append(el("span", "field-label", t("inspector.objectType")));
    const typeSelect = el("select", "select");
    for (const type of project.countTypes) {
      typeSelect.append(
        option(type.id, countTypeLabel(project, type.id), type.id === (item.countType ?? "other")),
      );
    }
    typeSelect.disabled = locked;
    typeSelect.title = locked ? t("inspector.unlockLayerEdit") : t("inspector.countType");
    typeSelect.addEventListener("change", () => {
      store.mutate((project) => {
        setItemCountType(project, [selection], typeSelect.value as CountType);
      }, "change");
    });
    const typeRow = el("div", "inspector-select-edit-row");
    typeRow.append(
      typeSelect,
      editObjectButton(
        t("takeoffSettings.inspector.editObject", {
          name: countTypeLabel(project, item.countType),
        }),
        () => {
          openTakeoffWorkspace(
            legacyTakeoffSettingsTarget({ tab: "objects", focusId: item.countType ?? "other" }),
          );
        },
      ),
    );
    typeField.append(typeRow);
    section.append(typeField);

    const quantityField = el("label", "field");
    quantityField.append(el("span", "field-label", t("inspector.piecesPerObject")));
    const quantityInput = el("input", "input");
    quantityInput.type = "number";
    quantityInput.min = "1";
    quantityInput.max = "100000";
    quantityInput.step = "1";
    quantityInput.value = String(countQuantityOf(item));
    quantityInput.disabled = locked;
    quantityInput.title = locked ? t("inspector.unlockLayerEditCount") : t("inspector.piecesHelp");
    quantityInput.setAttribute("aria-label", t("inspector.piecesAria"));
    quantityInput.addEventListener("change", () => {
      const value = Number(quantityInput.value);
      if (!Number.isFinite(value) || value < 1) {
        quantityInput.value = String(countQuantityOf(item));
        toast(t("inspector.piecesInvalid"), "warning");
        return;
      }
      store.mutate((project) => {
        setItemCountQuantity(project, [selection], value);
      }, "change");
    });
    quantityField.append(quantityInput);
    section.append(quantityField);
  }

  const categoryField = el("label", "field");
  categoryField.append(el("span", "field-label", t("measureOptions.category")));
  const categorySelect = el("select", "select");
  const currentCategory = categoryForItem(project, item);
  for (const category of project.categories) {
    categorySelect.append(option(category.id, category.name, category.id === currentCategory?.id));
  }
  categorySelect.disabled = locked;
  categorySelect.title = locked ? t("inspector.unlockLayerEdit") : t("inspector.groupingHelp");
  categorySelect.addEventListener("change", () => {
    store.mutate((project) => {
      setItemCategory(project, [selection], categorySelect.value);
    }, "change");
  });
  const categoryRow = el("div", "inspector-select-edit-row");
  categoryRow.append(
    categorySelect,
    editObjectButton(
      t("takeoffSettings.inspector.editObject", {
        name: currentCategory?.name ?? t("takeoffSettings.inspector.unknownObject"),
      }),
      () => {
        if (!currentCategory) return;
        openTakeoffWorkspace(
          legacyTakeoffSettingsTarget({ tab: "objects", focusId: currentCategory.id }),
        );
      },
    ),
  );
  categoryField.append(categoryRow);
  section.append(categoryField);

  const roomField = el("label", "field");
  roomField.append(el("span", "field-label", t("measureOptions.room")));
  const roomInput = el("input", "input");
  roomInput.type = "text";
  roomInput.value = item.room ?? "";
  roomInput.placeholder = t("common.optional");
  roomInput.disabled = locked;
  roomInput.title = locked ? t("inspector.unlockLayerEdit") : t("inspector.roomHelp");
  const roomList = el("datalist");
  roomList.id = "selection-room-options";
  for (const room of allRooms(project)) roomList.append(option(room, room));
  roomInput.setAttribute("list", roomList.id);
  roomInput.addEventListener("change", () => {
    const room = normalizeRoom(roomInput.value);
    roomInput.value = room ?? "";
    store.mutate((project) => {
      setItemRoom(project, [selection], room);
    }, "change");
  });
  roomField.append(roomInput, roomList);
  section.append(roomField);
  // Post-creation room suggestion: an unlinked area inside a linked room
  // area offers that room here (visible, dismissible, one undo to accept).
  appendSpaceSuggestionChip(section, { project, item, selection, locked });
  if (options.areaMode !== false) appendAreaMode(section, context);
}

/** Area add/subtract control (its own collapsed group for areas). */
export function appendAreaMode(section: HTMLElement, context: InspectorContext): void {
  const { project, item, locked, selection } = context;
  void project;
  if (item.kind !== "area") return;
  if (item.kind === "area") {
    const modeField = el("label", "field");
    modeField.append(el("span", "field-label", t("inspector.areaMode")));
    const modeSelect = el("select", "select");
    modeSelect.append(
      option("add", t("inspector.addToArea"), (item.areaMode ?? "add") === "add"),
      option("subtract", t("inspector.deductFromArea"), item.areaMode === "subtract"),
    );
    modeSelect.disabled = locked;
    modeSelect.title = locked ? t("inspector.unlockLayerEdit") : t("inspector.deductNote");
    modeSelect.addEventListener("change", () => {
      store.mutate((project) => {
        setItemAreaMode(project, [selection], modeSelect.value as AreaMode);
      }, "change");
    });
    modeField.append(modeSelect);
    section.append(modeField);
  }
}

export function appendMeasurement(section: HTMLElement, context: InspectorContext): void {
  appendMeasurementLabel(section, context);
  appendMeasurementQuantities(section, context);
}
