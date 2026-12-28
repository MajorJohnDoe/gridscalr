import { t } from "../../../i18n";
import type { SelectionRef } from "../../../model/types";
import { clear, el, iconButton } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  applySpaceControlState,
  areaWarningText,
  spaceKindLabel,
  type SpaceArea,
} from "../../spaces";
import type {
  TakeoffSpaceInspectorLink,
  TakeoffSpaceInspectorModel,
} from "../model/spaceInspector";
import {
  areaText,
  disposeSpacesInspectorPicker,
  entryMetaText,
  renderSpacesInspectorPicker,
} from "./spacesInspectorPicker";

/** Utrymmen inspector: linked measurements, derived area, picker and reveal/properties. */

export interface SpacesInspectorRenderState {
  model: TakeoffSpaceInspectorModel | null;
  newDraft: boolean;
  zeroSpaces: boolean;
  readOnly: boolean;
  reasonId?: string;
}

export interface SpacesInspectorCallbacks {
  onUnlink: (spaceId: string, ref: SelectionRef) => void;
  onLink: (spaceId: string, ref: SelectionRef) => void;
  onReveal: (link: TakeoffSpaceInspectorLink) => void;
  onOpenProperties: (link: TakeoffSpaceInspectorLink) => void;
}

export interface SpacesInspector {
  element: HTMLElement;
  render: (state: SpacesInspectorRenderState) => void;
  closePicker: () => void;
  dispose: () => void;
}

function iconMark(className: string, name: string): HTMLElement {
  const mark = el("span", className);
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(name, 14);
  return mark;
}

function appendAreaSummary(container: HTMLElement, area: SpaceArea): void {
  const card = el("div", "d-card d-card-pad tws-spaces-insp-area");
  const head = el("div", "tws-spaces-insp-area-head");
  const sourceTone =
    area.source === "missing" ? " is-warn" : area.source === "measured" ? " is-accent" : "";
  head.append(
    el(
      "strong",
      "tws-spaces-insp-area-value",
      area.areaM2 === null ? t("spaces.areaMissing") : areaText(area.areaM2, false),
    ),
    el("span", `d-pill tws-spaces-insp-source${sourceTone}`, t(`spaces.area.${area.source}`)),
  );
  card.append(head);
  for (const warning of [
    area.warning ? areaWarningText(area.warning) : "",
    area.manualUnused ? t("spaces.manualUnused") : "",
    area.clamped ? t("takeoffWorkspace.inspector.spaceArea.clamped") : "",
  ].filter(Boolean)) {
    card.append(el("p", "tws-spaces-insp-warning", warning));
  }
  const countLine = (count: number, key: Parameters<typeof t>[0]) =>
    count > 0 ? t(key, { count }) : "";
  const lines = [
    countLine(area.measurementCount, "takeoffWorkspace.inspector.spaceArea.counted"),
    countLine(area.hiddenCount, "takeoffWorkspace.inspector.spaceArea.hidden"),
    countLine(area.excludedCount, "takeoffWorkspace.inspector.spaceArea.excluded"),
    countLine(area.uncalibratedCount, "takeoffWorkspace.inspector.spaceArea.uncalibrated"),
    typeof area.manualM2 === "number"
      ? t("takeoffWorkspace.inspector.spaceArea.manualAvailable", {
          area: areaText(area.manualM2, false),
        })
      : "",
  ].filter(Boolean);
  if (lines.length) {
    const list = el("ul", "tws-spaces-insp-area-lines");
    for (const line of lines) {
      list.append(el("li", "d-row-help tws-spaces-insp-area-line", line));
    }
    card.append(list);
  }
  container.append(card);
}

function appendLinked(
  container: HTMLElement,
  model: TakeoffSpaceInspectorModel,
  state: SpacesInspectorRenderState,
  callbacks: SpacesInspectorCallbacks,
): void {
  const section = el("div", "insp-section tws-spaces-insp-linked");
  const title = el("div", "insp-section-title");
  title.append(
    el("span", "", t("takeoffWorkspace.spaces.inspector.linkedTitle")),
    el("span", "count", String(model.links.length)),
  );
  section.append(title);
  if (!model.links.length) {
    section.append(
      el(
        "p",
        "d-empty-inline tws-spaces-insp-empty tws-spaces-insp-linked-empty",
        t("takeoffWorkspace.spaces.inspector.linkedEmpty"),
      ),
    );
    container.append(section);
    return;
  }
  const list = el("ul", "tws-spaces-insp-list");
  for (const entry of model.links) {
    const row = el("li", "d-card tws-spaces-insp-row");
    const main = el("div", "tws-spaces-insp-row-main");
    main.append(
      el("div", "d-row-title tws-spaces-insp-row-label", entry.label),
      el("div", "d-row-help tws-spaces-insp-row-meta", entryMetaText(entry)),
    );
    const tags = el("div", "tws-spaces-insp-row-tags");
    tags.append(
      el(
        "span",
        `d-pill tws-spaces-insp-row-area${entry.subtract ? " is-local" : ""}`,
        areaText(entry.areaM2, entry.subtract),
      ),
    );
    const flags = [
      !entry.visible ? t("takeoffWorkspace.spaces.inspector.flagHidden") : "",
      entry.locked ? t("takeoffWorkspace.spaces.inspector.flagLocked") : "",
      !entry.countedInTakeoff ? t("takeoffWorkspace.spaces.inspector.flagExcluded") : "",
      entry.areaM2 === null ? t("takeoffWorkspace.spaces.inspector.flagNoScale") : "",
    ].filter(Boolean);
    for (const flag of flags) {
      tags.append(el("span", "d-pill is-warn tws-spaces-insp-flag", flag));
    }
    main.append(tags);
    const unlink = iconButton(
      icon("minus", 13),
      t("takeoffWorkspace.spaces.inspector.unlinkAria", { label: entry.label }),
      () => callbacks.onUnlink(model.spaceId, entry.ref),
      "d-iconbtn sm tws-spaces-insp-unlink",
    );
    unlink.dataset.spaceInspectorFocus = `unlink:${entry.ref.layerId}:${entry.ref.itemId}`;
    applySpaceControlState(unlink, false, state.readOnly, state.reasonId);
    row.append(iconMark("tws-spaces-insp-row-icon", "area"), main, unlink);
    list.append(row);
  }
  section.append(list);
  container.append(section);
}

function renderEmpty(element: HTMLElement, state: SpacesInspectorRenderState): void {
  const reason = state.newDraft ? "draft" : state.zeroSpaces ? "zero" : "none";
  const empty = el("div", "d-empty-inline tws-spaces-insp-empty");
  empty.dataset.spaceInspectorEmpty = reason;
  if (reason !== "draft") {
    const titleKey =
      reason === "zero"
        ? "takeoffWorkspace.spaces.emptyZeroTitle"
        : "takeoffWorkspace.spaces.emptyTitle";
    empty.append(el("p", "tws-spaces-insp-empty-title", t(titleKey)));
  }
  const textKey =
    reason === "draft"
      ? "takeoffWorkspace.spaces.inspector.draftEmpty"
      : reason === "zero"
        ? "takeoffWorkspace.spaces.emptyZeroHint"
        : "takeoffWorkspace.spaces.emptyHint";
  empty.append(el("p", "tws-spaces-insp-empty-text", t(textKey)));
  element.append(empty);
}

function restoreFocus(element: HTMLElement, descriptor: string | null): void {
  if (!descriptor) return;
  const match = [...element.querySelectorAll<HTMLElement>("[data-space-inspector-focus]")].find(
    (node) =>
      node.dataset.spaceInspectorFocus === descriptor &&
      !(node instanceof HTMLButtonElement && node.disabled),
  );
  if (match) {
    match.focus({ preventScroll: true });
    return;
  }
  const fallback = element.querySelector<HTMLButtonElement>("[data-space-inspector-picker-toggle]");
  if (fallback && !fallback.disabled) fallback.focus({ preventScroll: true });
  else element.querySelector<HTMLElement>("[data-space-inspector-heading]")?.focus();
}

function actionButton(
  action: string,
  labelKey: Parameters<typeof t>[0],
  iconName: string,
  focusKey: string,
  ghost: boolean,
): HTMLButtonElement {
  const button = el(
    "button",
    `d-btn is-small tws-space-insp-action${ghost ? " is-ghost" : ""}`,
  ) as HTMLButtonElement;
  button.type = "button";
  button.dataset.spaceInspectorAction = action;
  button.dataset.spaceInspectorFocus = focusKey;
  button.append(iconMark("tws-space-insp-action-icon", iconName), el("span", "", t(labelKey)));
  return button;
}

function appendActions(
  container: HTMLElement,
  model: TakeoffSpaceInspectorModel,
  callbacks: SpacesInspectorCallbacks,
): void {
  const group = el("div", "insp-actions tws-spaces-insp-actions");
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", t("takeoffWorkspace.spaces.inspector.actionsAria"));
  const target = model.visibleLink;
  const reveal = actionButton(
    "reveal",
    "takeoffWorkspace.inspector.actions.reveal",
    "target",
    "action:reveal",
    false,
  );
  if (target) reveal.addEventListener("click", () => callbacks.onReveal(target));
  else {
    reveal.disabled = true;
    reveal.title = t("spaces.revealNone");
  }
  group.append(reveal);
  if (target) {
    const properties = actionButton(
      "properties",
      "takeoffWorkspace.inspector.actions.properties",
      "sliders",
      "action:properties",
      true,
    );
    properties.addEventListener("click", () => callbacks.onOpenProperties(target));
    group.append(properties);
  }
  container.append(group);
}

export function createSpacesInspector(callbacks: SpacesInspectorCallbacks): SpacesInspector {
  const element = el("aside", "tws-inspector tws-spaces-inspector") as HTMLElement;
  element.dataset.twsMount = "spaces-inspector";
  element.setAttribute(
    "aria-label",
    t("takeoffWorkspace.inspectorAria", { view: t("takeoffWorkspace.tab.spaces") }),
  );
  const render = (state: SpacesInspectorRenderState): void => {
    const active = document.activeElement;
    let descriptor: string | null = null;
    if (active instanceof HTMLElement) {
      if (element.contains(active)) {
        descriptor =
          active.dataset.spaceInspectorFocus ??
          (active.closest(".tws-spaces-insp-picker-wrap") ? "picker" : null);
      } else if (active.closest(".tws-spaces-insp-picker-dialog")) {
        descriptor = "picker";
      }
    }
    disposeSpacesInspectorPicker(element);
    clear(element);
    element.append(
      el(
        "div",
        "insp-overline tws-spaces-insp-overline",
        t("takeoffWorkspace.spaces.inspector.overline"),
      ),
    );
    if (!state.model) {
      renderEmpty(element, state);
      return;
    }
    const model = state.model;
    const titleRow = el("div", "insp-title-row tws-spaces-insp-title-row");
    const heading = el("h3", "tws-spaces-insp-title", model.space.name);
    heading.dataset.spaceInspectorHeading = "true";
    heading.tabIndex = -1;
    titleRow.append(
      heading,
      el("span", "d-pill is-local tws-spaces-insp-kind", spaceKindLabel(model.space.kind)),
    );
    element.append(titleRow);
    appendAreaSummary(element, model.area);
    appendLinked(element, model, state, callbacks);
    renderSpacesInspectorPicker(element, model, state, callbacks.onLink);
    appendActions(element, model, callbacks);
    restoreFocus(element, descriptor);
  };
  return {
    element,
    render,
    closePicker: () => disposeSpacesInspectorPicker(element),
    dispose: () => {
      disposeSpacesInspectorPicker(element);
      clear(element);
    },
  };
}
