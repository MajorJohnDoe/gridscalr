import { t } from "../../../i18n";
import type { TakeoffTemplate } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { FactoryTakeoffTemplate } from "../factory";

/**
 * Wizard step 1: choose a template. Factory cards, the empty start, and the
 * user's own templates (project copies first, then app-library copies), each
 * labelled by its home. Project templates with integrity issues carry a
 * warning; every project template can be deleted here (one undo step,
 * confirmed by the host) and any template exported as JSON.
 */

export type WizardSelection =
  | { kind: "factory"; entry: FactoryTakeoffTemplate }
  | { kind: "project" | "library"; template: TakeoffTemplate };

export interface WizardStep1Args {
  factories: readonly FactoryTakeoffTemplate[];
  library: readonly TakeoffTemplate[];
  projectTemplates: readonly TakeoffTemplate[];
  /** Project template ids with integrity issues, for the warning label. */
  brokenTemplateIds: ReadonlySet<string>;
  selection: WizardSelection | null;
  onSelect: (selection: WizardSelection) => void;
  onEmptyStart: () => void;
  onNext: () => void;
  onDelete: (template: TakeoffTemplate) => void;
  onExport: (template: TakeoffTemplate) => void;
  onImport: () => void;
}

export function renderWizardStep1(container: HTMLElement, args: WizardStep1Args): void {
  clear(container);
  const heading = el(
    "h3",
    "d-section-title takeoff-wizard-step-title",
    t("takeoffTemplates.wizard.step1Title"),
  );
  heading.tabIndex = -1;
  container.append(heading);

  container.append(
    el("h4", "d-label takeoff-wizard-subtitle", t("takeoffTemplates.wizard.factoryHeading")),
  );
  const cards = el("div", "d-choice-grid takeoff-template-cards");
  cards.setAttribute("role", "group");
  cards.setAttribute("aria-label", t("takeoffTemplates.wizard.factoryHeading"));
  for (const entry of args.factories) {
    const selected = args.selection?.kind === "factory" && args.selection.entry.id === entry.id;
    const card = el("button", `d-choice takeoff-template-card${selected ? " is-selected" : ""}`);
    card.type = "button";
    card.dataset.templateKind = "factory";
    card.dataset.templateId = entry.id;
    card.setAttribute("aria-pressed", String(selected));
    card.append(
      el("span", "takeoff-template-card-title", t(entry.nameKey)),
      el("span", "takeoff-template-card-blurb", t(entry.blurbKey)),
    );
    card.addEventListener("click", () => args.onSelect({ kind: "factory", entry }));
    cards.append(card);
  }
  const emptyCard = el("button", "d-choice takeoff-template-card takeoff-template-card-empty");
  emptyCard.type = "button";
  emptyCard.dataset.action = "empty-start";
  emptyCard.append(
    el("span", "takeoff-template-card-title", t("takeoffTemplates.wizard.emptyStart")),
    el("span", "takeoff-template-card-blurb", t("takeoffTemplates.wizard.emptyStartHint")),
  );
  emptyCard.addEventListener("click", () => args.onEmptyStart());
  cards.append(emptyCard);
  container.append(cards);

  container.append(
    el("h4", "d-label takeoff-wizard-subtitle", t("takeoffTemplates.wizard.myTemplates")),
  );
  const rows = el("div", "d-mini-list takeoff-template-rows");
  if (!args.projectTemplates.length && !args.library.length) {
    rows.append(
      el("p", "d-empty-inline takeoff-template-empty", t("takeoffTemplates.wizard.noMyTemplates")),
    );
  }
  const addRow = (kind: "project" | "library", template: TakeoffTemplate): void => {
    const row = el("div", "d-list-row takeoff-template-row");
    row.dataset.templateKind = kind;
    row.dataset.templateId = template.id;
    const selected = args.selection?.kind === kind && args.selection.template.id === template.id;
    const selectButton = el(
      "button",
      `d-btn is-small takeoff-template-row-select${selected ? " is-primary is-selected" : " is-ghost"}`,
      template.name,
    );
    selectButton.type = "button";
    selectButton.dataset.templateKind = kind;
    selectButton.dataset.templateId = template.id;
    selectButton.setAttribute("aria-pressed", String(selected));
    selectButton.addEventListener("click", () => args.onSelect({ kind, template }));
    row.append(selectButton);
    const homePill = el(
      "span",
      `d-pill takeoff-template-home ${kind === "project" ? "is-accent" : "is-local"}`,
    );
    homePill.innerHTML = icon(kind === "project" ? "folder" : "monitor", 12);
    homePill.append(
      t(
        kind === "project"
          ? "takeoffTemplates.wizard.homeProject"
          : "takeoffTemplates.wizard.homeLibrary",
      ),
    );
    row.append(homePill);
    if (kind === "project" && args.brokenTemplateIds.has(template.id)) {
      row.append(
        el(
          "span",
          "d-pill is-warn takeoff-template-warning",
          t("takeoffTemplates.wizard.integrityWarning"),
        ),
      );
    }
    const exportButton = el(
      "button",
      "d-btn is-small is-ghost",
      t("takeoffTemplates.wizard.exportTemplate"),
    );
    exportButton.type = "button";
    exportButton.dataset.templateAction = "export";
    exportButton.addEventListener("click", () => args.onExport(template));
    row.append(exportButton);
    if (kind === "project") {
      const deleteButton = el(
        "button",
        "d-btn is-small is-danger",
        t("takeoffTemplates.wizard.deleteTemplate"),
      );
      deleteButton.type = "button";
      deleteButton.dataset.templateAction = "delete";
      deleteButton.addEventListener("click", () => args.onDelete(template));
      row.append(deleteButton);
    }
    rows.append(row);
  };
  for (const template of args.projectTemplates) addRow("project", template);
  for (const template of args.library) addRow("library", template);
  container.append(rows);

  const importButton = el(
    "button",
    "d-btn is-small is-outline",
    t("takeoffTemplates.wizard.importTemplate"),
  );
  importButton.type = "button";
  importButton.dataset.action = "import-template";
  importButton.addEventListener("click", () => args.onImport());
  container.append(importButton);

  const actions = el("div", "d-inline takeoff-wizard-actions");
  const next = el("button", "d-btn is-primary", t("takeoffTemplates.wizard.next"));
  next.type = "button";
  next.dataset.action = "next";
  next.disabled = !args.selection;
  next.addEventListener("click", () => args.onNext());
  actions.append(next);
  container.append(actions);
  heading.focus({ preventScroll: true });
}
