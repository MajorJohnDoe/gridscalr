import { formatDate } from "../i18n/format";
import type { LengthUnit } from "../model/types";
import { manualPointsPerMeter } from "../model/calibration";
import { formatNumber, LENGTH_UNITS, lengthUnitLabel } from "../model/units";
import { el, option } from "./dom";
import { t } from "../i18n";
import { openDlg, v5Button, v5Check, v5Field, v5Input, v5Stack } from "../features/dialogHost";

/**
 * Project-specific dialogs built on the shared movable, non-modal window shell.
 * The shell, its stacking rules and the small shared prompts live in
 * `src/features/dialogHost`; this file only owns the scale and recovery content.
 */

export { openDialog as showModal } from "../features/dialogHost";
export {
  closeAllDialogs,
  closeTopDialog as closeActiveModal,
  dialogCount,
  topDialogId,
} from "../features/dialogHost";
export {
  checkDialogTarget,
  confirmDialog,
  messageDialog,
  revalidateTarget,
  revalidateTargetNow,
  setDialogTitle,
  targetIdentity,
  textDialog,
  unsavedChangesDialog,
  depthDialog,
  passwordDialog,
  type ConfirmOptions,
  type DialogOptions,
  type UnsavedChangesChoice,
  type DialogTarget,
  type TargetKind,
} from "../features/dialogHost";

export interface CalibrationDialogResult {
  knownLength: number;
  unit: LengthUnit;
  applyToAll: boolean;
  updateMeasurements: boolean;
}

export function calibrationDialog(options: {
  defaultUnit: LengthUnit;
  hasMeasurements: boolean;
  pageCount: number;
  currentPage: number;
  mode?: "new" | "edit";
  initialKnownLength?: number;
  initialUnit?: LengthUnit;
}): Promise<CalibrationDialogResult | null> {
  const editing = options.mode === "edit";
  const body = v5Stack();
  body.append(
    el(
      "p",
      "d-copy",
      editing ? t("dialogs.calibration.editMessage") : t("dialogs.calibration.newMessage"),
    ),
  );

  const lengthInput = v5Input(
    "number",
    options.initialKnownLength && options.initialKnownLength > 0
      ? String(options.initialKnownLength)
      : "",
    {
      min: "0.0001",
      step: "any",
      placeholder: t("dialogs.calibration.placeholder"),
    },
  );
  const unitSelect = el("select", "d-select");
  const selectedUnit = options.initialUnit ?? options.defaultUnit;
  for (const unit of LENGTH_UNITS) {
    unitSelect.append(option(unit.id, lengthUnitLabel(unit.id), unit.id === selectedUnit));
  }
  const row = el("div", "d-input-row d-input-row-stretch");
  row.append(
    v5Field(t("dialogs.calibration.knownLength"), lengthInput),
    v5Field(t("dialogs.calibration.unit"), unitSelect),
  );
  body.append(row);

  const all = v5Check(
    t("dialogs.calibration.applyAll", { count: options.pageCount }),
    false,
    () => undefined,
  );
  if (!editing) body.append(all.element);

  const update = v5Check(t("dialogs.calibration.updateMeasurements"), true, () => undefined);
  if (options.hasMeasurements) body.append(update.element);

  return openDlg({
    title: editing
      ? t("dialogs.calibration.editTitle", { page: options.currentPage })
      : t("dialogs.calibration.newTitle", { page: options.currentPage }),
    subtitle: editing ? t("dialogs.calibration.editSubtitle") : t("dialogs.calibration.subtitle"),
    archetype: "form",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      {
        label: editing ? t("dialogs.calibration.updateScale") : t("dialogs.calibration.setScale"),
        value: "apply",
        primary: true,
      },
    ],
    onValidate: () => {
      const value = Number(lengthInput.value);
      if (!Number.isFinite(value) || value <= 0) return t("dialogs.calibration.invalid");
      return null;
    },
  }).then((value) =>
    value === "apply"
      ? {
          knownLength: Number(lengthInput.value),
          unit: unitSelect.value as LengthUnit,
          applyToAll: editing ? false : all.input.checked,
          updateMeasurements: update.input.checked,
        }
      : null,
  );
}

export interface ManualScaleDialogResult {
  ratio: number;
  applyToAll: boolean;
  updateMeasurements: boolean;
}

export function manualScaleDialog(options: {
  currentPage: number;
  pageCount: number;
  hasMeasurements: boolean;
  initialRatio?: number;
}): Promise<ManualScaleDialogResult | null> {
  const body = v5Stack();
  body.append(el("p", "d-copy", t("dialogs.manual.message")));

  const ratioInput = v5Input(
    "number",
    options.initialRatio && options.initialRatio > 0 ? String(options.initialRatio) : "",
    {
      min: "0.0001",
      step: "any",
      placeholder: t("dialogs.manual.ratioPlaceholder"),
    },
  );
  body.append(v5Field(t("dialogs.manual.ratioLabel"), ratioInput));

  const preview = el("p", "d-copy", "");
  const updatePreview = () => {
    const ratio = Number(ratioInput.value);
    if (!Number.isFinite(ratio) || ratio <= 0) {
      preview.textContent = t("dialogs.manual.invalidRatio");
      return;
    }
    const points = manualPointsPerMeter(ratio);
    preview.textContent = t("dialogs.manual.preview", {
      ratio: formatNumber(ratio, 6),
      points: formatNumber(points, 3),
    });
  };
  ratioInput.addEventListener("input", updatePreview);
  updatePreview();
  body.append(preview);

  const presets = el("div", "d-inline");
  for (const ratio of [50, 100, 200, 400]) {
    presets.append(
      v5Button(`1:${ratio}`, "is-small is-outline", () => {
        ratioInput.value = String(ratio);
        updatePreview();
        ratioInput.focus();
      }),
    );
  }
  body.append(presets);

  const all = v5Check(
    t("dialogs.calibration.applyAll", { count: options.pageCount }),
    false,
    () => undefined,
  );
  if (options.pageCount > 1) body.append(all.element);

  const update = v5Check(t("dialogs.calibration.updateMeasurements"), true, () => undefined);
  if (options.hasMeasurements) body.append(update.element);

  return openDlg({
    title: t("dialogs.manual.title", { page: options.currentPage }),
    subtitle: t("dialogs.manual.subtitle"),
    archetype: "form",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("dialogs.calibration.setScale"), value: "apply", primary: true },
    ],
    onValidate: () => {
      const ratio = Number(ratioInput.value);
      if (!Number.isFinite(ratio) || ratio <= 0) return t("dialogs.manual.invalid");
      return null;
    },
  }).then((value) =>
    value === "apply"
      ? {
          ratio: Number(ratioInput.value),
          applyToAll: all.input.checked,
          updateMeasurements: update.input.checked,
        }
      : null,
  );
}

export function recoveryDialog(
  projectName: string,
  savedAt: string,
): Promise<"restore" | "discard"> {
  const body = v5Stack();
  body.append(el("p", "d-copy", t("dialogs.recovery.intro")));
  const card = el("div", "d-card");
  const pad = el("div", "d-card-pad");
  pad.append(el("div", "d-row-title", projectName));
  const hair = el("div", "d-hair d-mt6");
  const row = el("div", "d-hair-row");
  row.append(
    el("span", "d-hair-label", t("dialogs.recovery.autosavedLabel")),
    el("span", "d-strong", formatDate(savedAt, { dateStyle: "medium", timeStyle: "short" })),
  );
  hair.append(row);
  pad.append(hair);
  card.append(pad);
  body.append(card, el("p", "d-hint", t("dialogs.recovery.note")));
  return openDlg({
    title: t("dialogs.recovery.title"),
    subtitle: t("dialogs.recovery.subtitle"),
    icon: "refresh",
    archetype: "prompt",
    body,
    actions: [
      { label: t("common.discard"), value: "discard", ghost: true },
      { label: t("common.restore"), value: "restore", primary: true },
    ],
  }).then((value) => (value === "restore" ? "restore" : "discard"));
}
