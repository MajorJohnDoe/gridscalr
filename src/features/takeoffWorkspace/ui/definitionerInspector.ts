import { t } from "../../../i18n";
import type { Project } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { TakeoffDefinitionsSection } from "../model/navigation";
import { filterTakeoffDefinitionerObjects, resolveDefinitionerSelection } from "../model/fields";
import type { TakeoffObjectsFilter } from "../model/sessionFields";
import { applyDefinitionerViewOnly } from "./definitionerViewOnly";

export interface DefinitionerInspectorState {
  section: TakeoffDefinitionsSection;
  project: Project | null;
  objectsFilter: TakeoffObjectsFilter;
  objectSelection: string | null;
  reasonId?: string;
}

export interface DefinitionerInspectorCallbacks {
  onEditObject: (id: string) => void;
}

export interface DefinitionerInspector {
  element: HTMLElement;
  render: (state: DefinitionerInspectorState) => void;
  dispose: () => void;
}

/** Navigation controls stay active in view-only; a2ii can add Fält links here. */
const INSPECTOR_VIEW_CONTROLS = [".tws-defs-insp-nav"] as const;

function actionButton(
  action: string,
  label: string,
  iconName: string,
  onClick: () => void,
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
    if (!button.disabled) onClick();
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

/**
 * Shared right Definitions inspector shell. Objekt content is wired now; the
 * shell hides for Fält/Nyckeltal until the next layer adds Fält content.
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
    const show = state.section === "objects";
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
    renderObjects(body, state, callbacks);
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
