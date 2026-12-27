import { t, type MessageKey } from "../../../i18n";
import type { Project } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { TakeoffDefinitionsSection } from "../model/navigation";
import {
  filterTakeoffDefinitionerFields,
  filterTakeoffDefinitionerObjects,
  resolveDefinitionerSelection,
} from "../model/fields";
import { takeoffDefinitionerCardInspector } from "../model/cards";
import type { TakeoffFieldsFilter, TakeoffObjectsFilter } from "../model/sessionFields";
import { applyDefinitionerViewOnly } from "./definitionerViewOnly";

export interface DefinitionerInspectorState {
  section: TakeoffDefinitionsSection;
  project: Project | null;
  objectsFilter: TakeoffObjectsFilter;
  fieldsFilter: TakeoffFieldsFilter;
  objectSelection: string | null;
  fieldSelection: string | null;
  cardSelection: string | null;
  reasonId?: string;
}

export interface DefinitionerInspectorCallbacks {
  onEditObject: (id: string) => void;
  onEditField: (id: string) => void;
  onShowInSpaces: (fieldId: string) => void;
  onOpenSpaces: () => void;
  onDeleteCard: (id: string, trigger: HTMLButtonElement | null) => void;
}

export interface DefinitionerInspector {
  element: HTMLElement;
  render: (state: DefinitionerInspectorState) => void;
  dispose: () => void;
}

/** Navigation controls (Visa i Utrymmen) stay active in view-only. */
const INSPECTOR_VIEW_CONTROLS = [".tws-defs-insp-nav"] as const;

function actionButton(
  action: string,
  label: string,
  iconName: string,
  onClick: (button: HTMLButtonElement) => void,
  navigation = false,
): HTMLButtonElement {
  const button = el(
    "button",
    `d-btn is-small is-ghost tws-defs-insp-action${navigation ? " tws-defs-insp-nav" : ""}`,
  ) as HTMLButtonElement;
  button.type = "button";
  button.dataset.defsAction = action;
  const mark = el("span", "tws-defs-insp-action-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(iconName, 14);
  button.append(mark, el("span", "", label));
  button.addEventListener("click", () => {
    if (!button.disabled) onClick(button);
  });
  return button;
}

function kv(label: string, value: string): [HTMLElement, HTMLElement] {
  return [el("dt", "", label), el("dd", "", value)];
}

function appendCard(
  body: HTMLElement,
  rows: Array<[HTMLElement, HTMLElement]>,
  note: string,
): void {
  const card = el("div", "insp-card tws-defs-insp-card");
  const list = el("dl", "kv");
  for (const [term, value] of rows) list.append(term, value);
  card.append(list, el("p", "tws-defs-insp-note", note));
  body.append(card);
}

function appendEmpty(body: HTMLElement, text: string): void {
  body.append(el("p", "insp-empty tws-defs-insp-empty", text));
}

function appendActions(body: HTMLElement, actions: HTMLButtonElement[], footnote: string): void {
  if (actions.length) {
    const group = el("div", "insp-actions tws-defs-insp-actions");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", t("takeoffWorkspace.definitions.inspector.actionsAria"));
    group.append(...actions);
    body.append(group);
  }
  body.append(el("p", "insp-footnote tws-defs-insp-footnote", footnote));
}

function renderObjects(
  body: HTMLElement,
  state: DefinitionerInspectorState,
  callbacks: DefinitionerInspectorCallbacks,
): void {
  body.append(
    el(
      "div",
      "insp-overline tws-defs-insp-overline",
      t("takeoffWorkspace.definitions.inspector.objectOverline"),
    ),
  );
  const project = state.project;
  if (!project) {
    appendEmpty(body, t("takeoffWorkspace.definitions.inspector.emptyObject"));
    return;
  }
  const rows = filterTakeoffDefinitionerObjects(project, state.objectsFilter);
  const id = resolveDefinitionerSelection(rows, state.objectSelection);
  const selected = rows.find((row) => row.id === id) ?? null;
  if (!selected) {
    appendEmpty(body, t("takeoffWorkspace.definitions.inspector.emptyObject"));
    return;
  }
  const titleRow = el("div", "insp-title-row tws-defs-insp-title-row");
  titleRow.append(el("h3", "", selected.name), el("span", "d-pill is-accent", selected.typeLabel));
  body.append(titleRow);
  body.append(
    el(
      "p",
      "insp-sub",
      t(
        selected.kind === "measured"
          ? "takeoffDialog.help.measuredGroup"
          : "takeoffDialog.help.countedGroup",
      ),
    ),
  );
  appendCard(
    body,
    [
      kv(t("takeoffSettings.objects.kindColumn"), selected.typeLabel),
      kv(t("takeoffSettings.objects.unitColumn"), selected.unitText),
      kv(t("takeoffWorkspace.definitions.inspector.wasteLabel"), selected.wasteText),
      kv(t("takeoffWorkspace.definitions.inspector.roundingLabel"), selected.roundingText),
      kv(t("takeoffWorkspace.definitions.inspector.usageLabel"), selected.usageText),
    ],
    t("takeoffWorkspace.definitions.inspector.objectOrderNote"),
  );
  appendActions(
    body,
    [
      actionButton(
        "edit-object",
        t("takeoffWorkspace.definitions.inspector.editObject"),
        "pen",
        () => callbacks.onEditObject(selected.id),
      ),
    ],
    t("takeoffWorkspace.definitions.inspector.objectFootnote"),
  );
}

function renderFields(
  body: HTMLElement,
  state: DefinitionerInspectorState,
  callbacks: DefinitionerInspectorCallbacks,
): void {
  body.append(
    el(
      "div",
      "insp-overline tws-defs-insp-overline",
      t("takeoffWorkspace.definitions.inspector.fieldOverline"),
    ),
  );
  const project = state.project;
  if (!project) {
    appendEmpty(body, t("takeoffWorkspace.definitions.inspector.emptyField"));
    return;
  }
  const rows = filterTakeoffDefinitionerFields(project, state.fieldsFilter);
  const id = resolveDefinitionerSelection(rows, state.fieldSelection);
  const selected = rows.find((row) => row.id === id) ?? null;
  if (!selected) {
    appendEmpty(body, t("takeoffWorkspace.definitions.inspector.emptyField"));
    return;
  }
  const field = project.fieldDefinitions.find((entry) => entry.id === selected.id);
  const titleRow = el("div", "insp-title-row tws-defs-insp-title-row");
  titleRow.append(el("h3", "", selected.label), el("span", "d-pill", selected.scopeLabel));
  body.append(titleRow);
  const description = field?.description?.trim();
  const subtitle: MessageKey =
    selected.scope === "space"
      ? "takeoffWorkspace.definitions.inspector.fieldSubtitleSpace"
      : "takeoffWorkspace.definitions.inspector.fieldSubtitleMeasurement";
  body.append(el("p", "insp-sub", description || t(subtitle)));
  const noteKey: MessageKey =
    selected.scope === "space"
      ? "takeoffWorkspace.definitions.inspector.fieldNoteSpace"
      : "takeoffWorkspace.definitions.inspector.fieldNoteMeasurement";
  appendCard(
    body,
    [
      kv(t("fields.type"), selected.typeLabel),
      kv(t("fields.scope"), selected.scopeLabel),
      kv(t("takeoffSettings.objects.appliesColumn"), selected.appliesText),
      kv(t("fields.fieldKey"), selected.key),
      kv(t("takeoffSettings.objects.usageColumn"), selected.usageText),
    ],
    t(noteKey),
  );
  const actions = [
    actionButton("edit-field", t("takeoffWorkspace.definitions.inspector.editField"), "pen", () =>
      callbacks.onEditField(selected.id),
    ),
  ];
  if (selected.scope === "space") {
    actions.push(
      actionButton(
        "show-spaces",
        t("takeoffWorkspace.definitions.inspector.showInSpaces"),
        "layout",
        () => callbacks.onShowInSpaces(selected.id),
        true,
      ),
    );
  }
  appendActions(body, actions, t("takeoffWorkspace.definitions.inspector.fieldFootnote"));
}

function renderCards(
  body: HTMLElement,
  state: DefinitionerInspectorState,
  callbacks: DefinitionerInspectorCallbacks,
): void {
  body.append(
    el(
      "div",
      "insp-overline tws-defs-insp-overline",
      t("takeoffWorkspace.definitions.inspector.cardOverline"),
    ),
  );
  const selected = takeoffDefinitionerCardInspector(state.project, state.cardSelection);
  if (!selected) {
    appendEmpty(body, t("takeoffWorkspace.definitions.inspector.emptyCard"));
    return;
  }
  const titleRow = el("div", "insp-title-row tws-defs-insp-title-row");
  titleRow.append(
    el("h3", "", selected.name),
    el(
      "span",
      `d-pill${selected.custom ? " is-accent" : ""}`,
      t(
        selected.custom
          ? "takeoffWorkspace.definitions.cards.customBadge"
          : "takeoffWorkspace.definitions.cards.builtInBadge",
      ),
    ),
  );
  body.append(titleRow, el("p", "insp-sub", selected.subtitle));
  const rows: Array<[HTMLElement, HTMLElement]> = [
    kv(t("takeoffSettings.customCards.sourceLabel"), selected.source),
    kv(
      t("takeoffWorkspace.definitions.inspector.cardShownLabel"),
      t(selected.visible ? "common.yes" : "common.no"),
    ),
    kv(
      t("takeoffWorkspace.definitions.inspector.cardReadByLabel"),
      t(
        selected.custom
          ? "takeoffWorkspace.definitions.inspector.cardReadByCustom"
          : "takeoffWorkspace.definitions.inspector.cardReadByBuiltIn",
      ),
    ),
  ];
  if (selected.feed !== null) {
    rows.push(kv(t("takeoffSettings.cards.fedBy"), selected.feed));
  }
  appendCard(body, rows, t("takeoffWorkspace.definitions.inspector.cardContextNote"));
  const actions: HTMLButtonElement[] = [];
  if (selected.openSpaces) {
    actions.push(
      actionButton(
        "open-spaces",
        t("takeoffWorkspace.definitions.inspector.openSpaces"),
        "layout",
        () => callbacks.onOpenSpaces(),
        true,
      ),
    );
  }
  if (selected.custom) {
    actions.push(
      actionButton(
        "delete-card",
        t("takeoffWorkspace.definitions.inspector.deleteCard"),
        "trash",
        (button) => callbacks.onDeleteCard(selected.id, button),
      ),
    );
  }
  appendActions(
    body,
    actions,
    t(
      selected.custom
        ? "takeoffWorkspace.definitions.inspector.cardFootnoteCustom"
        : "takeoffWorkspace.definitions.inspector.cardFootnoteBuiltIn",
    ),
  );
}

/**
 * Shared right Definitions inspector for Objekt, Fält and Nyckeltal. The
 * Nyckeltal branch derives its card details from the live project and keeps
 * navigation (Open Spaces) active in view-only.
 */
export function createDefinitionerInspector(
  callbacks: DefinitionerInspectorCallbacks,
): DefinitionerInspector {
  const element = el("aside", "tws-inspector tws-defs-inspector") as HTMLElement;
  element.dataset.twsMount = "definitions-inspector";
  element.setAttribute(
    "aria-label",
    t("takeoffWorkspace.inspectorAria", { view: t("takeoffWorkspace.tab.definitions") }),
  );
  const render = (state: DefinitionerInspectorState): void => {
    const show =
      state.section === "objects" || state.section === "fields" || state.section === "cards";
    const active = document.activeElement;
    const focusedAction =
      show && active instanceof HTMLElement && element.contains(active)
        ? active.closest<HTMLElement>("[data-defs-action]")
        : null;
    const focusedActionId = focusedAction?.dataset.defsAction ?? null;
    element.hidden = !show;
    clear(element);
    if (!show) return;
    const body = el("div", "tws-defs-insp-body");
    body.setAttribute("aria-live", "polite");
    body.setAttribute("aria-atomic", "false");
    element.append(body);
    if (state.section === "objects") renderObjects(body, state, callbacks);
    else if (state.section === "fields") renderFields(body, state, callbacks);
    else renderCards(body, state, callbacks);
    applyDefinitionerViewOnly(element, state.reasonId, INSPECTOR_VIEW_CONTROLS);
    if (!focusedActionId) return;
    const nextAction = [...element.querySelectorAll<HTMLButtonElement>("[data-defs-action]")].find(
      (button) => button.dataset.defsAction === focusedActionId,
    );
    if (nextAction && !nextAction.disabled) nextAction.focus({ preventScroll: true });
  };
  return {
    element,
    render,
    dispose: () => {
      clear(element);
    },
  };
}
