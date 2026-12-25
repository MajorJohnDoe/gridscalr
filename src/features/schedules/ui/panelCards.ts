import { el } from "../../../ui/dom";
import { t, type MessageKey } from "../../../i18n";
import type { SummaryCardId } from "../../../model/types";
import type { CustomSummaryCardValue, SummaryCardValue } from "../summary";

/**
 * The KPI cards: the four built-ins with their fixed titles, then the
 * user-defined key figures in definition order. Every number is real text,
 * the label names the card and a missing source reports zero with a
 * Configure action instead of a guess. Custom cards are derived exactly like
 * the built-ins — the value can never be typed in by hand.
 */

function cardLabel(id: SummaryCardId): string {
  return t(`schedules.card.${id}` as MessageKey);
}

/** DOM-safe id segment for a stored definition id. */
function idSegment(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]+/g, "-");
}

function noteFor(card: SummaryCardValue): string[] {
  const notes: string[] = [];
  if (card.roleMissing) {
    notes.push(
      card.id === "doors" ? t("schedules.card.missingCountRole") : t("schedules.card.missingRole"),
    );
  }
  if (card.id === "area" && card.missingCount > 0) {
    notes.push(t("schedules.card.missingAreas", { count: card.missingCount }));
  }
  if (card.id === "rooms" && card.empty) notes.push(t("schedules.card.noRooms"));
  if (card.id === "wallLength" && card.uncalibratedCount > 0) {
    notes.push(t("schedules.card.uncalibrated", { count: card.uncalibratedCount }));
  }
  return notes;
}

function customNoteFor(card: CustomSummaryCardValue): string[] {
  const notes: string[] = [];
  if (card.sourceMissing) notes.push(t("schedules.customCard.missingSource"));
  if (card.kind === "spaceArea" && card.missingCount > 0) {
    notes.push(t("schedules.card.missingAreas", { count: card.missingCount }));
  }
  if ((card.kind === "spaces" || card.kind === "spaceArea") && card.empty) {
    notes.push(t("schedules.card.noRooms"));
  }
  if (card.uncalibratedCount > 0) {
    notes.push(t("schedules.customCard.uncalibrated", { count: card.uncalibratedCount }));
  }
  return notes;
}

interface CardParts {
  label: string;
  className: string;
  labelId: string;
  text: string;
  unit: string;
  notes: readonly string[];
  showConfigure: boolean;
  hideConfigure?: boolean;
  onConfigure?: () => void;
  onTrace?: () => void;
  dataset?: (node: HTMLElement) => void;
}

function cardElement(parts: CardParts): HTMLElement {
  const article = el("article", parts.className);
  parts.dataset?.(article);
  article.setAttribute("aria-labelledby", parts.labelId);
  const label = el("span", "schedules-card-label", parts.label);
  label.id = parts.labelId;
  const value = el("span", "schedules-card-value", parts.text);
  const unit = el("span", "schedules-card-unit", parts.unit);
  const line = el("div", "schedules-card-value-row");
  line.append(value, unit);
  if (parts.onTrace) {
    const traceButton = el("button", "btn schedules-card-trace") as HTMLButtonElement;
    traceButton.type = "button";
    traceButton.append(value, document.createTextNode(" "), unit);
    // The accessible name starts with the button's own visible text
    // (value and unit as rendered), then names the card it traces.
    traceButton.setAttribute(
      "aria-label",
      t("takeoffDialog.trace.cardAria", {
        card: parts.label,
        value: traceButton.textContent?.trim() ?? "",
      }),
    );
    traceButton.addEventListener("click", parts.onTrace);
    line.replaceChildren(traceButton);
  }
  article.append(label, line);
  for (const note of parts.notes) {
    article.append(el("p", "schedules-card-note", note));
  }
  if (!parts.hideConfigure && parts.showConfigure && parts.onConfigure) {
    const configure = el("button", "btn btn-small schedules-card-configure");
    configure.type = "button";
    configure.textContent = t("schedules.card.configure");
    configure.setAttribute("aria-label", t("schedules.card.configureAria", { card: parts.label }));
    configure.addEventListener("click", parts.onConfigure);
    article.append(configure);
  }
  return article;
}

export interface SummaryCardsOptions {
  /** User-defined key figures, rendered after the built-in cards. */
  customCards?: readonly CustomSummaryCardValue[];
  /** Opens the key-figure editor on one custom card. */
  onConfigureCustom?: (id: string) => void;
  /** Traces one custom card's sources, when the surface supports tracing. */
  onTraceCustom?: (id: string) => void;
  /** Display-only mount (compact dock preview): no Configure buttons. */
  hideConfigure?: boolean;
}

export function summaryCardsElement(
  cards: readonly SummaryCardValue[],
  onConfigure: (id: SummaryCardId) => void,
  /** Label-id prefix; a second mount (takeoff workspace) passes its own so ids stay unique. */
  idPrefix = "schedules-card",
  /** When given, each built-in card's value traces its sources (takeoff workspace). */
  onTrace?: (id: SummaryCardId) => void,
  options: SummaryCardsOptions = {},
): HTMLElement {
  const grid = el("div", "schedules-cards");
  for (const card of cards) {
    if (!card.visible) continue;
    const label = cardLabel(card.id);
    grid.append(
      cardElement({
        label,
        className: `schedules-card schedules-card-${card.id}`,
        labelId: `${idPrefix}-${card.id}`,
        text: card.text,
        unit: card.unit,
        notes: noteFor(card),
        showConfigure:
          card.roleMissing || card.empty || card.missingCount > 0 || card.uncalibratedCount > 0,
        hideConfigure: options.hideConfigure,
        onConfigure: () => onConfigure(card.id),
        onTrace: onTrace ? () => onTrace(card.id) : undefined,
      }),
    );
  }
  for (const card of options.customCards ?? []) {
    if (!card.visible) continue;
    grid.append(
      cardElement({
        label: card.name,
        className: `schedules-card schedules-card-custom schedules-card-custom-${card.kind}`,
        labelId: `${idPrefix}-custom-${idSegment(card.id)}`,
        text: card.text,
        unit: card.unit,
        notes: customNoteFor(card),
        showConfigure:
          card.sourceMissing || card.empty || card.missingCount > 0 || card.uncalibratedCount > 0,
        hideConfigure: options.hideConfigure,
        onConfigure: options.onConfigureCustom
          ? () => options.onConfigureCustom!(card.id)
          : undefined,
        onTrace: options.onTraceCustom ? () => options.onTraceCustom!(card.id) : undefined,
        dataset: (node) => {
          node.dataset.customCardId = card.id;
        },
      }),
    );
  }
  return grid;
}
