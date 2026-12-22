import { t } from "../../../i18n";
import { countTypeLabel } from "../../../model/countTypes";
import { COUNT_GLYPHS } from "../../../model/countSymbols";
import { FIELD_TYPES, fieldHasOptions } from "../../../model/fields";
import type { CountGlyph, FieldType, Project } from "../../../model/types";
import { el, option } from "../../../ui/dom";
import type { TakeoffTemplateCustomAdditions } from "../model";

/**
 * Wizard step 2, “Dina saker”: the compact quick-create forms for one own
 * field, one own category and one own count type, plus the quantity inputs
 * for the template's main category. Everything is optional — an untouched
 * form adds nothing — and nothing is written while the step is open: the
 * forms only fill a draft state that Starta turns into additions. The full
 * editors stay in the Takeoff settings hub.
 */

export type WizardAppliesMode = "none" | "countType" | "category";

export interface WizardCustomState {
  fieldName: string;
  fieldType: FieldType;
  fieldChoices: string;
  appliesMode: WizardAppliesMode;
  appliesId: string;
  categoryName: string;
  countTypeName: string;
  glyph: CountGlyph;
}

export interface WizardQuantityState {
  waste: string;
  rounding: string;
  width: string;
}

export function emptyWizardCustomState(): WizardCustomState {
  return {
    fieldName: "",
    fieldType: "text",
    fieldChoices: "",
    appliesMode: "none",
    appliesId: "",
    categoryName: "",
    countTypeName: "",
    glyph: "other",
  };
}

function labeledField(labelText: string, control: HTMLElement): HTMLLabelElement {
  const field = el("label", "d-field takeoff-wizard-field");
  field.append(el("span", "d-label", labelText), control);
  return field;
}

function textInput(value: string, onInput: (value: string) => void): HTMLInputElement {
  const input = el("input", "d-input");
  input.type = "text";
  input.value = value;
  input.addEventListener("input", () => onInput(input.value));
  return input;
}

/** One collapsed-by-default quick-create section: a details box whose summary is its title. */
function customSection(title: string): HTMLDetailsElement {
  const section = el("details", "d-card takeoff-wizard-fieldset");
  section.append(el("summary", "", title));
  return section;
}

/** Builds the three optional quick-create sections bound to `state`. */
export function buildCustomAdditionsForm(project: Project, state: WizardCustomState): HTMLElement {
  const root = el("div", "takeoff-wizard-custom");
  root.append(
    el("h3", "d-section-title takeoff-wizard-subtitle", t("takeoffTemplates.custom.title")),
  );

  // Own field. The three quick-create sections start collapsed: they are
  // optional, and three empty forms pushed the quantity inputs and Starta
  // below the fold on a laptop-height dialog (#552 loop 1).
  const fieldSet = customSection(t("takeoffTemplates.custom.fieldTitle"));
  const nameInput = textInput(state.fieldName, (value) => (state.fieldName = value));
  nameInput.dataset.customFieldName = "";
  const typeSelect = el("select", "d-select");
  typeSelect.dataset.customFieldType = "";
  for (const type of FIELD_TYPES) {
    typeSelect.append(option(type, t(`fields.type.${type}`), type === state.fieldType));
  }
  typeSelect.value = state.fieldType;
  const choicesInput = textInput(state.fieldChoices, (value) => (state.fieldChoices = value));
  choicesInput.dataset.customFieldChoices = "";
  const choicesField = labeledField(t("takeoffTemplates.custom.fieldChoices"), choicesInput);
  const appliesModeSelect = el("select", "d-select");
  appliesModeSelect.dataset.customAppliesMode = "";
  appliesModeSelect.append(
    option("none", t("takeoffTemplates.custom.appliesToNone"), state.appliesMode === "none"),
    option(
      "countType",
      t("takeoffTemplates.custom.appliesToCountType"),
      state.appliesMode === "countType",
    ),
    option(
      "category",
      t("takeoffTemplates.custom.appliesToCategory"),
      state.appliesMode === "category",
    ),
  );
  appliesModeSelect.value = state.appliesMode;
  const appliesSelect = el("select", "d-select");
  appliesSelect.dataset.customAppliesId = "";
  const syncAppliesOptions = (): void => {
    appliesSelect.replaceChildren();
    if (state.appliesMode === "countType") {
      for (const entry of project.countTypes) {
        appliesSelect.append(option(entry.id, countTypeLabel(project, entry.id)));
      }
    } else if (state.appliesMode === "category") {
      for (const entry of project.categories) {
        appliesSelect.append(option(entry.id, entry.name));
      }
    }
    if (
      state.appliesId &&
      [...appliesSelect.options].some((entry) => entry.value === state.appliesId)
    ) {
      appliesSelect.value = state.appliesId;
    } else if (appliesSelect.options.length) {
      appliesSelect.value = appliesSelect.options[0].value;
      state.appliesId = appliesSelect.value;
    } else {
      state.appliesId = "";
    }
    appliesSelect.disabled = state.appliesMode === "none";
  };
  const syncChoicesVisibility = (): void => {
    choicesField.hidden = !fieldHasOptions({ type: state.fieldType });
  };
  typeSelect.addEventListener("change", () => {
    state.fieldType = typeSelect.value as FieldType;
    syncChoicesVisibility();
  });
  appliesModeSelect.addEventListener("change", () => {
    state.appliesMode = appliesModeSelect.value as WizardAppliesMode;
    if (state.appliesMode === "none") state.appliesId = "";
    syncAppliesOptions();
  });
  appliesSelect.addEventListener("change", () => (state.appliesId = appliesSelect.value));
  syncAppliesOptions();
  syncChoicesVisibility();
  fieldSet.append(
    labeledField(t("takeoffTemplates.custom.fieldName"), nameInput),
    labeledField(t("takeoffTemplates.custom.fieldType"), typeSelect),
    choicesField,
    labeledField(t("takeoffTemplates.custom.appliesTo"), appliesModeSelect),
    labeledField(t("takeoffTemplates.custom.appliesToCountType"), appliesSelect),
  );
  root.append(fieldSet);

  // Own category.
  const categorySet = customSection(t("takeoffTemplates.custom.categoryTitle"));
  const categoryInput = textInput(state.categoryName, (value) => (state.categoryName = value));
  categoryInput.dataset.customCategoryName = "";
  categoryInput.maxLength = 40;
  categorySet.append(labeledField(t("takeoffTemplates.custom.categoryName"), categoryInput));
  root.append(categorySet);

  // Own count type.
  const countSet = customSection(t("takeoffTemplates.custom.countTypeTitle"));
  const countNameInput = textInput(state.countTypeName, (value) => (state.countTypeName = value));
  countNameInput.dataset.customCountTypeName = "";
  countNameInput.maxLength = 60;
  const glyphSelect = el("select", "d-select");
  glyphSelect.dataset.customGlyph = "";
  for (const glyph of COUNT_GLYPHS) {
    glyphSelect.append(option(glyph, t(`countType.${glyph}`), glyph === state.glyph));
  }
  glyphSelect.value = state.glyph;
  glyphSelect.addEventListener("change", () => (state.glyph = glyphSelect.value as CountGlyph));
  countSet.append(
    labeledField(t("takeoffTemplates.custom.countTypeName"), countNameInput),
    labeledField(t("takeoffTemplates.custom.glyph"), glyphSelect),
  );
  root.append(countSet);
  return root;
}

/** Turns the draft state into execution additions; empty sections add nothing. */
export function customAdditionsFromState(state: WizardCustomState): TakeoffTemplateCustomAdditions {
  const additions: TakeoffTemplateCustomAdditions = {};
  if (state.fieldName.trim()) {
    additions.field = {
      label: state.fieldName,
      type: state.fieldType,
      options: fieldHasOptions({ type: state.fieldType })
        ? state.fieldChoices
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean)
        : undefined,
      appliesToCountTypeId:
        state.appliesMode === "countType" && state.appliesId ? state.appliesId : undefined,
      appliesToCategoryId:
        state.appliesMode === "category" && state.appliesId ? state.appliesId : undefined,
    };
  }
  if (state.categoryName.trim()) additions.categoryName = state.categoryName;
  if (state.countTypeName.trim()) {
    additions.countType = { label: state.countTypeName, glyph: state.glyph };
  }
  return additions;
}

/**
 * The localized Starta-blocking problem with the current additions, or null.
 * Duplicate category/count-type names are refused here; a choice field
 * without choices cannot be built at all.
 */
export function validateWizardCustom(project: Project, state: WizardCustomState): string | null {
  if (state.fieldName.trim() && fieldHasOptions({ type: state.fieldType })) {
    const choices = state.fieldChoices
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (!choices.length) return t("takeoffTemplates.custom.choicesRequired");
  }
  const categoryName = state.categoryName.trim().toLowerCase();
  if (
    categoryName &&
    project.categories.some((entry) => entry.name.toLowerCase() === categoryName)
  ) {
    return t("takeoffTemplates.custom.categoryExists");
  }
  const countName = state.countTypeName.trim().toLowerCase();
  if (
    countName &&
    project.countTypes.some(
      (entry) =>
        entry.label.toLowerCase() === countName ||
        countTypeLabel(project, entry.id).toLowerCase() === countName,
    )
  ) {
    return t("takeoffTemplates.custom.countTypeExists");
  }
  return null;
}

/** Parses one step-2 quantity input; empty/invalid text leaves the template value. */
export function parseQuantityInput(
  raw: string,
  range: { min: number; max?: number },
): number | undefined {
  const text = raw.trim();
  if (!text) return undefined;
  const value = Number(text);
  if (!Number.isFinite(value) || value < range.min) return undefined;
  return range.max === undefined ? value : Math.min(range.max, value);
}

/** Builds the main-category waste/rounding/width inputs bound to `state`. */
export function buildQuantityForm(title: string, state: WizardQuantityState): HTMLElement {
  const root = el("div", "takeoff-wizard-quantity");
  root.append(el("h3", "d-section-title takeoff-wizard-subtitle", title));
  const make = (
    labelText: string,
    dataset: string,
    value: string,
    onInput: (value: string) => void,
  ): HTMLLabelElement => {
    const input = el("input", "d-input");
    input.type = "number";
    input.step = "any";
    input.value = value;
    input.dataset[dataset] = "";
    input.addEventListener("input", () => onInput(input.value));
    return labeledField(labelText, input);
  };
  root.append(
    make(
      t("takeoffTemplates.wizard.waste"),
      "quantityWaste",
      state.waste,
      (v) => (state.waste = v),
    ),
    make(
      t("takeoffTemplates.wizard.rounding"),
      "quantityRounding",
      state.rounding,
      (v) => (state.rounding = v),
    ),
    make(
      t("takeoffTemplates.wizard.width"),
      "quantityWidth",
      state.width,
      (v) => (state.width = v),
    ),
  );
  return root;
}
