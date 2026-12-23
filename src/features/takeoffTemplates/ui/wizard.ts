import { t } from "../../../i18n";
import { makeId } from "../../../model/ids";
import { validateSchema29 } from "../../../model/schema29Integrity";
import type { TakeoffTemplate } from "../../../model/types";
import { pickProject, saveTextFile } from "../../../io/platform";
import {
  loadTakeoffTemplateLibrary,
  parseTakeoffTemplateJson,
  serializeTakeoffTemplate,
  upsertTakeoffTemplateLibrary,
} from "../../../io/takeoffTemplateLibrary";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { confirmDialog, openDlg } from "../../dialogHost";
import { factoryTakeoffTemplates, type FactoryTakeoffTemplate } from "../factory";
import {
  applyPlan,
  executeTakeoffTemplate,
  removeTakeoffTemplate,
  type TakeoffTemplateApplyPlan,
  type TakeoffTemplateConflictChoice,
} from "../model";
import {
  buildCustomAdditionsForm,
  buildQuantityForm,
  customAdditionsFromState,
  emptyWizardCustomState,
  parseQuantityInput,
  validateWizardCustom,
  type WizardCustomState,
  type WizardQuantityState,
} from "./wizardCustom";
import { renderWizardPreview } from "./wizardPreview";
import { renderWizardStep1, type WizardSelection } from "./wizardStep1";

/**
 * The “Nytt mängdjobb” wizard (Guide 3 §1): step 1 chooses a factory, project
 * or library template (or the empty start, which closes with no writes);
 * step 2 shows the apply-plan preview, per-conflict choices, the optional
 * quick-create forms and the main-category quantities. Nothing reaches the
 * store until Starta, and Starta is one store mutation — one undo step.
 */

interface WizardState {
  selection: WizardSelection | null;
  choices: Record<string, TakeoffTemplateConflictChoice>;
  custom: WizardCustomState;
  quantity: WizardQuantityState;
  factories: FactoryTakeoffTemplate[];
  library: TakeoffTemplate[];
}

function selectedTemplate(state: WizardState): TakeoffTemplate | null {
  if (!state.selection) return null;
  return state.selection.kind === "factory"
    ? state.selection.entry.template
    : state.selection.template;
}

function mainCategorySnapshotId(template: TakeoffTemplate): string | undefined {
  return template.snapshot.quantity?.defaultCategoryId ?? template.snapshot.categories[0]?.id;
}

function initialQuantity(template: TakeoffTemplate): WizardQuantityState {
  const mainId = mainCategorySnapshotId(template);
  const main = template.snapshot.categories.find((entry) => entry.id === mainId);
  const quantity = template.snapshot.quantity;
  const projectQuantity = store.project?.settings.quantity;
  return {
    waste: String(main?.wastePercent ?? quantity?.wastePercent ?? ""),
    rounding: String(main?.roundingStep ?? quantity?.roundingStep ?? ""),
    width: String(quantity?.tableWidthMm ?? projectQuantity?.tableWidthMm ?? 180),
  };
}

function templateFileName(template: TakeoffTemplate): string {
  const slug =
    template.name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "template";
  return `${slug}.gridscalr-template.json`;
}

export interface TakeoffTemplateWizardInitial {
  template: TakeoffTemplate;
  owner: "project" | "local" | "factory";
}

/** Opens the takeoff-template wizard, optionally with one template preselected. */
export function openTakeoffTemplateWizard(initial?: TakeoffTemplateWizardInitial): Promise<void> {
  if (!store.project) return Promise.resolve();
  if (store.readOnly) {
    toast(t("viewOnly.disabled"), "warning");
    return Promise.resolve();
  }

  const factories = factoryTakeoffTemplates();
  const library = loadTakeoffTemplateLibrary();
  let selection: WizardSelection | null = null;
  if (initial) {
    if (initial.owner === "factory") {
      const entry = factories.find(
        (candidate) =>
          candidate.id === initial.template.id || candidate.template.id === initial.template.id,
      );
      if (entry) selection = { kind: "factory", entry };
    } else if (initial.owner === "project") {
      selection = { kind: "project", template: initial.template };
    } else {
      selection = { kind: "library", template: initial.template };
    }
  }
  const state: WizardState = {
    selection,
    choices: {},
    custom: emptyWizardCustomState(),
    quantity: { waste: "", rounding: "", width: "" },
    factories,
    library,
  };

  const body = el("div", "takeoff-wizard");
  const step1 = el("div", "takeoff-wizard-step");
  const step2 = el("div", "takeoff-wizard-step");
  step2.hidden = true;
  body.append(step1, step2);

  let closeDialog: () => void = () => undefined;
  let startButton: HTMLButtonElement | null = null;
  let errorLine: HTMLParagraphElement | null = null;

  const showError = (message: string): void => {
    if (errorLine) {
      errorLine.textContent = message;
      errorLine.hidden = false;
    }
  };

  function planNow(): TakeoffTemplateApplyPlan | null {
    const current = store.project;
    const template = selectedTemplate(state);
    if (!current || !template) return null;
    return applyPlan(current, template, { conflictChoices: state.choices });
  }

  function renderStep1(): void {
    const current = store.project;
    if (!current) return;
    step1.hidden = false;
    step2.hidden = true;
    const broken = new Set<string>();
    for (const issue of validateSchema29(current)) {
      const entity = issue.entity;
      if (entity?.kind === "takeoffTemplate" && entity.id) broken.add(entity.id);
    }
    renderWizardStep1(step1, {
      factories: state.factories,
      library: state.library,
      projectTemplates: current.takeoffTemplates ?? [],
      brokenTemplateIds: broken,
      selection: state.selection,
      onSelect: (selection) => {
        state.selection = selection;
        state.choices = {};
        state.custom = emptyWizardCustomState();
        renderStep1();
      },
      onEmptyStart: () => closeDialog(),
      onNext: enterStep2,
      onDelete: (template) => void deleteProjectTemplate(template),
      onExport: (template) => void exportTemplate(template),
      onImport: () => void importTemplate(),
    });
  }

  async function deleteProjectTemplate(template: TakeoffTemplate): Promise<void> {
    const confirmed = await confirmDialog(
      t("takeoffTemplates.wizard.deleteConfirmTitle"),
      t("takeoffTemplates.wizard.deleteConfirm", { name: template.name }),
      t("common.delete"),
      {
        danger: true,
        subtitle: t("dialogs.confirmSubtitle", {
          name: template.name,
          context: t("dialogs.projectContext"),
        }),
      },
    );
    if (!confirmed) return;
    const removed = store.mutateIfChanged((current) => removeTakeoffTemplate(current, template.id));
    if (!removed) return;
    if (state.selection?.kind === "project" && state.selection.template.id === template.id) {
      state.selection = null;
    }
    renderStep1();
  }

  async function exportTemplate(template: TakeoffTemplate): Promise<void> {
    try {
      const path = await saveTextFile(
        serializeTakeoffTemplate(template),
        templateFileName(template),
        [{ name: t("takeoffTemplates.export.filter"), extensions: ["json"] }],
      );
      if (path) toast(t("takeoffTemplates.wizard.exported"), "success");
    } catch {
      toast(t("takeoffTemplates.wizard.exportFailed"), "warning");
    }
  }

  async function importTemplate(): Promise<void> {
    let picked: Awaited<ReturnType<typeof pickProject>>;
    try {
      picked = await pickProject();
    } catch {
      toast(t("takeoffTemplates.wizard.importFailed"), "warning");
      return;
    }
    if (!picked) return;
    const template = parseTakeoffTemplateJson(picked.text);
    if (!template) {
      toast(t("takeoffTemplates.wizard.importFailed"), "warning");
      return;
    }
    // An imported file always lands under a fresh id: it must never silently
    // replace a library entry that happens to share the file's id.
    const copy = { ...template, id: makeId("takeoffTemplate") };
    const result = upsertTakeoffTemplateLibrary(copy);
    if (!result.saved) {
      toast(t("takeoffTemplates.saveAs.libraryFailedOnly"), "warning");
      return;
    }
    state.library = result.templates;
    toast(t("takeoffTemplates.wizard.imported", { name: copy.name }), "success");
    renderStep1();
  }

  function enterStep2(): void {
    const current = store.project;
    const template = selectedTemplate(state);
    if (!current || !template) return;
    state.quantity = initialQuantity(template);
    step1.hidden = true;
    step2.hidden = false;
    clear(step2);
    const heading = el(
      "h3",
      "d-section-title takeoff-wizard-step-title",
      t("takeoffTemplates.wizard.step2Title"),
    );
    heading.tabIndex = -1;
    step2.append(heading);

    const preview = el("div", "takeoff-wizard-preview");
    preview.dataset.wizardPreview = "";
    const conflictsBox = el("div", "takeoff-wizard-conflicts");
    conflictsBox.dataset.wizardConflicts = "";
    step2.append(preview, conflictsBox);
    step2.append(buildCustomAdditionsForm(current, state.custom));

    const mainId = mainCategorySnapshotId(template);
    const main = template.snapshot.categories.find((entry) => entry.id === mainId);
    if (main) {
      step2.append(
        buildQuantityForm(
          t("takeoffTemplates.wizard.quantityTitle", { name: main.name }),
          state.quantity,
        ),
      );
    }

    errorLine = el("p", "d-error");
    errorLine.setAttribute("role", "alert");
    errorLine.hidden = true;
    step2.append(errorLine);

    const actions = el("div", "d-inline takeoff-wizard-actions");
    const back = el("button", "d-btn is-small is-ghost", t("takeoffTemplates.wizard.back"));
    back.type = "button";
    back.dataset.action = "back";
    back.addEventListener("click", renderStep1);
    startButton = el("button", "d-btn is-primary", t("takeoffTemplates.wizard.start"));
    startButton.type = "button";
    startButton.dataset.action = "start";
    startButton.addEventListener("click", start);
    actions.append(back, startButton);
    step2.append(actions);

    refreshPreview(preview, conflictsBox);
    heading.focus({ preventScroll: true });
  }

  function refreshPreview(preview: HTMLElement, conflictsBox: HTMLElement): void {
    const current = store.project;
    const template = selectedTemplate(state);
    const plan = planNow();
    if (!current || !template || !plan) return;
    renderWizardPreview(preview, conflictsBox, {
      project: current,
      template,
      plan,
      choices: state.choices,
      onChoice: (key, choice) => {
        state.choices[key] = choice;
        refreshPreview(preview, conflictsBox);
      },
    });
    if (startButton) startButton.disabled = plan.conflicts.length > 0;
  }

  function start(): void {
    const current = store.project;
    const template = selectedTemplate(state);
    if (!current || !template) return;
    const customError = validateWizardCustom(current, state.custom);
    if (customError) {
      showError(customError);
      return;
    }
    const waste = parseQuantityInput(state.quantity.waste, { min: 0, max: 100 });
    const rounding = parseQuantityInput(state.quantity.rounding, { min: 0 });
    const width = parseQuantityInput(state.quantity.width, { min: 30, max: 2000 });
    const invalid = (raw: string, parsed: number | undefined) =>
      raw.trim() !== "" && parsed === undefined;
    if (
      invalid(state.quantity.waste, waste) ||
      invalid(state.quantity.rounding, rounding) ||
      invalid(state.quantity.width, width)
    ) {
      showError(t("takeoffTemplates.wizard.quantityInvalid"));
      return;
    }
    let applied = false;
    const wrote = store.mutateIfChanged((project) => {
      const result = executeTakeoffTemplate(project, template, {
        conflictChoices: state.choices,
        additions: customAdditionsFromState(state.custom),
        mainCategoryWastePercent: waste,
        mainCategoryRoundingStep: rounding,
        tableWidthMm: width,
        storeTemplate: true,
        storedTemplateName:
          state.selection?.kind === "factory" ? t(state.selection.entry.nameKey) : undefined,
      });
      applied = result.applied;
      return result.applied && result.changed;
    });
    if (!applied) {
      showError(t("takeoffTemplates.wizard.unresolvedBlocked"));
      return;
    }
    toast(
      t(wrote ? "takeoffTemplates.wizard.applied" : "takeoffTemplates.wizard.appliedNothing"),
      wrote ? "success" : "info",
    );
    closeDialog();
  }

  return openDlg({
    title: t("takeoffTemplates.wizard.title"),
    subtitle: t("takeoffTemplates.wizard.subtitle"),
    icon: "sparkle",
    archetype: "standard",
    body,
    className: "takeoff-template-wizard-modal",
    actions: [{ label: t("common.cancel"), value: "__cancel__", ghost: true }],
    onMount: (_modal, close) => {
      closeDialog = close;
      renderStep1();
    },
  }).then(() => undefined);
}
