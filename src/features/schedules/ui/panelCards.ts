import { el } from "../../../ui/dom";
import { t, type MessageKey } from "../../../i18n";
import type { SummaryCardId } from "../../../model/types";
import { store } from "../../../state/store";
import type { SummaryCardValue } from "../summary";

/**
 * The four KPI cards. Every number is real text, the label names the card and
 * a missing role reports zero with a Configure action instead of a guess.
 * Walls and Doors name their sources in a plain sentence; an empty card with
 * a standard Wall category or Door count type offers the one-click
 * "Use standard sources" action that assigns the role explicitly.
 */

export type SummaryCardAction = "configure" | "standard";

function cardLabel(id: SummaryCardId): string {
  return t(`schedules.card.${id}` as MessageKey);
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

export function summaryCardsElement(
  cards: readonly SummaryCardValue[],
  onConfigure: (id: SummaryCardId, action: SummaryCardAction) => void,
): HTMLElement {
  const grid = el("div", "schedules-cards");
  for (const card of cards) {
    if (!card.visible) continue;
    const article = el("article", `schedules-card schedules-card-${card.id}`);
    const labelId = `schedules-card-${card.id}`;
    article.setAttribute("aria-labelledby", labelId);
    const label = el("span", "schedules-card-label", cardLabel(card.id));
    label.id = labelId;
    const value = el("span", "schedules-card-value", card.text);
    const unit = el("span", "schedules-card-unit", card.unit);
    const line = el("div", "schedules-card-value-row");
    line.append(value, unit);
    article.append(label, line);
    if (card.sourceNames.length) {
      const key =
        card.id === "doors" ? "schedules.card.countsAsDoors" : "schedules.card.countsAsWalls";
      article.append(
        el("p", "schedules-card-source", t(key, { names: card.sourceNames.join(", ") })),
      );
    }
    for (const note of noteFor(card)) {
      article.append(el("p", "schedules-card-note", note));
    }
    const actions = el("div", "schedules-card-actions");
    if (card.roleMissing && card.standardSourceCount > 0) {
      const standard = el(
        "button",
        "btn btn-small btn-primary schedules-card-standard",
        t("schedules.card.useStandard"),
      );
      standard.type = "button";
      standard.dataset.summaryFocus = `card-standard-${card.id}`;
      if (store.readOnly) {
        standard.disabled = true;
        standard.title = t("schedules.action.readOnly");
      }
      standard.addEventListener("click", () => onConfigure(card.id, "standard"));
      actions.append(standard);
    }
    const showConfigure =
      card.roleMissing ||
      card.empty ||
      card.missingCount > 0 ||
      card.uncalibratedCount > 0 ||
      card.sourceNames.length > 0;
    if (showConfigure) {
      const configure = el("button", "btn btn-small btn-ghost schedules-card-configure");
      configure.type = "button";
      configure.textContent = card.sourceNames.length
        ? t("schedules.card.change")
        : t("schedules.card.configure");
      configure.setAttribute(
        "aria-label",
        card.sourceNames.length
          ? t("schedules.card.changeAria", { card: cardLabel(card.id) })
          : t("schedules.card.configureAria", { card: cardLabel(card.id) }),
      );
      configure.dataset.summaryFocus = `card-configure-${card.id}`;
      configure.addEventListener("click", () => onConfigure(card.id, "configure"));
      actions.append(configure);
    }
    if (actions.children.length) article.append(actions);
    grid.append(article);
  }
  return grid;
}
