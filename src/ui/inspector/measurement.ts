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
import type { AreaMode, CountType } from "../../model/types";
import { formatNumber } from "../../model/units";
import { store } from "../../state/store";
import { openTakeoffSettingsDialog } from "../../features/takeoffSettings";
import {
  linkMeasurement,
  roomLinkStatus,
  spacePickerOptions,
  unlinkMeasurement,
} from "../../features/spaces";
import { el, option } from "../dom";
import { toast } from "../toast";
import type { InspectorContext } from "./context";

export function appendMeasurement(section: HTMLElement, context: InspectorContext): void {
  const { project, item, locked, selection } = context;
  if (isMeasurementKind(item.kind)) {
    if (item.labelOffset || item.labelAnchor || item.labelFit) {
      const resetLabel = el("button", "btn btn-small btn-ghost", t("inspector.resetLabelPosition"));
      resetLabel.type = "button";
      resetLabel.disabled = locked;
      resetLabel.title = locked
        ? t("inspector.unlockLayerMove")
        : t("inspector.resetLabelPositionTitle");
      resetLabel.addEventListener("click", () => {
        store.mutate((project) => {
          resetItemLabelPlacement(project, item.id);
        }, "change");
      });
      section.append(resetLabel);
    }

    if (item.labelFit) {
      section.append(
        el(
          "div",
          "empty-note small",
          t("inspector.labelLockedInside", { placement: labelFitLabel(item.labelFit) }),
        ),
      );
      const release = el("button", "btn btn-small btn-ghost", t("inspector.releaseInsideArea"));
      release.type = "button";
      release.disabled = locked;
      release.addEventListener("click", () => {
        store.mutate((project) => {
          releaseItemLabelFit(project, [selection]);
        }, "change");
      });
      section.append(release);
    }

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
    section.append(sizeField);

    if (item.labelSize !== undefined) {
      const resetSize = el("button", "btn btn-small btn-ghost", t("inspector.resetLabelSize"));
      resetSize.type = "button";
      resetSize.disabled = locked;
      resetSize.title = locked
        ? t("inspector.unlockLayerResetLabel")
        : t("inspector.followProjectDefault", { size: formatNumber(projectLabelSize, 1) });
      resetSize.addEventListener("click", () => {
        store.mutate((project) => {
          setItemLabelSize(project, [selection], undefined);
        }, "change");
      });
      section.append(resetSize);
    }

    if (item.kind === "count") {
      const typeField = el("label", "field");
      typeField.append(el("span", "field-label", t("inspector.objectType")));
      const typeSelect = el("select", "select");
      for (const type of project.countTypes) {
        typeSelect.append(
          option(
            type.id,
            countTypeLabel(project, type.id),
            type.id === (item.countType ?? "other"),
          ),
        );
      }
      typeSelect.disabled = locked;
      typeSelect.title = locked ? t("inspector.unlockLayerEdit") : t("inspector.countType");
      typeSelect.addEventListener("change", () => {
        store.mutate((project) => {
          setItemCountType(project, [selection], typeSelect.value as CountType);
        }, "change");
      });
      typeField.append(typeSelect);
      section.append(typeField);

      const editType = el(
        "button",
        "btn btn-small btn-ghost takeoff-edit-object",
        t("takeoffSettings.inspector.editObject", {
          name: countTypeLabel(project, item.countType),
        }),
      );
      editType.type = "button";
      editType.disabled = store.readOnly;
      editType.title = store.readOnly ? t("viewOnly.disabled") : "";
      editType.addEventListener("click", () => {
        void openTakeoffSettingsDialog({ tab: "objects", focusId: item.countType ?? "other" });
      });
      section.append(editType);

      const quantityField = el("label", "field");
      quantityField.append(el("span", "field-label", t("inspector.piecesPerObject")));
      const quantityInput = el("input", "input");
      quantityInput.type = "number";
      quantityInput.min = "1";
      quantityInput.max = "100000";
      quantityInput.step = "1";
      quantityInput.value = String(countQuantityOf(item));
      quantityInput.disabled = locked;
      quantityInput.title = locked
        ? t("inspector.unlockLayerEditCount")
        : t("inspector.piecesHelp");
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
      categorySelect.append(
        option(category.id, category.name, category.id === currentCategory?.id),
      );
    }
    categorySelect.disabled = locked;
    categorySelect.title = locked ? t("inspector.unlockLayerEdit") : t("inspector.groupingHelp");
    categorySelect.addEventListener("change", () => {
      store.mutate((project) => {
        setItemCategory(project, [selection], categorySelect.value);
      }, "change");
    });
    categoryField.append(categorySelect);
    section.append(categoryField);

    const editCategory = el(
      "button",
      "btn btn-small btn-ghost takeoff-edit-object",
      t("takeoffSettings.inspector.editObject", {
        name: currentCategory?.name ?? t("takeoffSettings.inspector.unknownObject"),
      }),
    );
    editCategory.type = "button";
    editCategory.disabled = store.readOnly;
    editCategory.title = store.readOnly ? t("viewOnly.disabled") : "";
    editCategory.addEventListener("click", () => {
      if (!currentCategory) return;
      void openTakeoffSettingsDialog({ tab: "objects", focusId: currentCategory.id });
    });
    section.append(editCategory);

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

    const roomField = el("label", "field");
    roomField.append(el("span", "field-label", t("measureOptions.room")));
    const roomInput = el("input", "input");
    roomInput.type = "text";
    roomInput.value = item.room ?? "";
    roomInput.placeholder = t("common.optional");
    roomInput.disabled = locked;
    roomInput.title = locked ? t("inspector.unlockLayerEdit") : t("inspector.roomHelp");
    roomInput.setAttribute("aria-describedby", "inspector-room-status");
    const roomList = el("datalist");
    roomList.id = "selection-room-options";
    // Register spaces are offered next to free-text rooms; picking a label
    // only fills the free-text field, it never creates a link by itself.
    const seenRooms = new Set<string>();
    for (const room of [
      ...spacePickerOptions(project).map((entry) => entry.label),
      ...allRooms(project),
    ]) {
      if (seenRooms.has(room)) continue;
      seenRooms.add(room);
      roomList.append(option(room, room));
    }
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

    // Linked vs free-text status, in words. A link exists only on area
    // measurements (the register's rule); every other room stays free text,
    // valid for Order, and is never migrated silently.
    const linkStatus = roomLinkStatus(project, item);
    const statusText =
      linkStatus.kind === "linked"
        ? t("inspector.roomLinked", { name: linkStatus.option.label })
        : linkStatus.kind === "missingLink"
          ? t("inspector.roomMissingLink")
          : linkStatus.kind === "freeText"
            ? t("inspector.roomFreeText")
            : null;
    if (statusText) {
      const status = el("div", "inspector-room-status", statusText);
      status.id = "inspector-room-status";
      status.setAttribute("role", "status");
      section.append(status);
    } else {
      const status = el("div", "inspector-room-status");
      status.id = "inspector-room-status";
      section.append(status);
    }

    if (item.kind === "area" && project.spaces.length) {
      const spaceField = el("label", "field");
      spaceField.append(el("span", "field-label", t("inspector.roomRegisterSpace")));
      const spaceSelect = el("select", "select");
      spaceSelect.setAttribute("aria-label", t("inspector.roomRegisterSpace"));
      const linkedId = linkStatus.kind === "linked" ? linkStatus.option.id : "";
      spaceSelect.append(option("", t("inspector.roomNoSpace"), !linkedId));
      for (const entry of spacePickerOptions(project)) {
        spaceSelect.append(option(entry.id, entry.label, entry.id === linkedId));
      }
      spaceSelect.value = linkedId;
      spaceSelect.disabled = locked;
      spaceSelect.title = locked ? t("inspector.unlockLayerEdit") : t("inspector.roomHelp");
      spaceSelect.addEventListener("change", () => {
        const targetId = spaceSelect.value;
        const ref = selection;
        store.mutate((current) => {
          if (!targetId) {
            unlinkMeasurement(current, ref);
            return;
          }
          const result = linkMeasurement(current, targetId, ref);
          if (!result.linked) toast(t("inspector.roomLinkFailed"), "warning");
        }, "change");
      });
      spaceField.append(spaceSelect);
      section.append(spaceField);
    }
  }
}
