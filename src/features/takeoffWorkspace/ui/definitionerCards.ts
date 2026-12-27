import { t, type MessageKey } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { helpTip } from "../../helpTip";
import { setSummaryCardVisible } from "../../takeoffSettings";
import { setCategorySummaryRole, setCountTypeSummaryRole } from "../../schedules";
import { takeoffWorkspaceDefinitionsCounts } from "../model/summary";
import {
  takeoffDefinitionerBuiltInCards,
  type TakeoffDefinitionerBuiltInCard,
  type TakeoffDefinitionerCardFeedSource,
} from "../model/cards";
import { applyDefinitionerViewOnly, CARDS_CENTER_VIEW_CONTROLS } from "./definitionerViewOnly";
import { cardVisibilityRow } from "./cardVisibility";
import { createCustomCards } from "./definitionerCardsCustom";

/**
 * Definitioner · Nyckeltal production center for the workspace. Built-in
 * cards show visibility and Walls/Doors feed sources derived from live
 * categories and count types; custom cards use the existing add/remove rules.
 * No card selection or KPI inspector lives here (L4c2b2).
 */
export interface DefinitionerCardsOptions {
  focusId?: string;
  reasonId?: string;
}

export function cardsWorkspaceSection(options: DefinitionerCardsOptions = {}): HTMLElement {
  const root = el("section", "settings-section d-settings-section takeoff-cards is-workspace");

  const viewbar = el("div", "tws-viewbar tws-cards-viewbar");
  const heading = el("h3", "tws-viewbar-title", t("takeoffSettings.cards.title"));
  heading.dataset.cardsHeading = "true";
  const pill = el("span", "d-pill is-accent", t("takeoffWorkspace.tab.definitions"));
  const meta = el("span", "tws-cards-viewbar-meta");
  meta.dataset.cardsMeta = "true";
  viewbar.append(heading, pill, meta);

  const scroll = el("div", "tws-cards-scroll");
  const intro = el("p", "defs-intro", t("takeoffWorkspace.definitions.cards.intro"));
  const grid = el("div", "defs-card-grid");

  const applyViewOnly = (): void => {
    applyDefinitionerViewOnly(root, options.reasonId, CARDS_CENTER_VIEW_CONTROLS);
  };
  const updateMeta = (): void => {
    const project = store.project;
    if (!project) return;
    const counts = takeoffWorkspaceDefinitionsCounts(project).cards;
    meta.textContent = t("takeoffWorkspace.definitions.cards.viewbarMeta", {
      builtIn: counts.builtIn,
      custom: counts.custom,
    });
  };

  const restoreBuiltInVisibility = (
    card: TakeoffDefinitionerBuiltInCard,
    input: HTMLInputElement,
  ): void => {
    const setting = store.project?.settings.summary.cards.find((entry) => entry.id === card.id);
    input.checked = setting?.visible !== false;
  };

  const onVisibility = (card: TakeoffDefinitionerBuiltInCard, input: HTMLInputElement): void => {
    if (store.readOnly) {
      restoreBuiltInVisibility(card, input);
      applyViewOnly();
      return;
    }
    store.mutate((current) => {
      setSummaryCardVisible(current, card.id, input.checked);
    }, "change");
    applyViewOnly();
  };

  const onFeed = (
    card: TakeoffDefinitionerBuiltInCard,
    source: TakeoffDefinitionerCardFeedSource,
    input: HTMLInputElement,
  ): void => {
    if (store.readOnly) {
      const project = store.project;
      input.checked =
        card.feedKind === "category"
          ? project?.categories.find((entry) => entry.id === source.id)?.summaryRole === "wall"
          : project?.countTypes.find((entry) => entry.id === source.id)?.summaryRole === "door";
      applyViewOnly();
      return;
    }
    store.mutate((current) => {
      if (card.feedKind === "category") {
        setCategorySummaryRole(current, source.id, input.checked ? "wall" : undefined);
      } else {
        setCountTypeSummaryRole(current, source.id, input.checked ? "door" : undefined);
      }
    }, "change");
    applyViewOnly();
  };

  const feedBlock = (card: TakeoffDefinitionerBuiltInCard): HTMLElement | null => {
    if (!card.feedKind) return null;
    const row = el("div", "defs-feed-row");
    const label = el("span", "defs-feed-label");
    const hintKey: MessageKey =
      card.feedKind === "category"
        ? "takeoffSettings.cards.emptyWalls"
        : "takeoffSettings.cards.emptyDoors";
    label.append(
      el("span", "", `${t("takeoffSettings.cards.fedBy")} — ${t(hintKey)}`),
      helpTip(t("takeoffSettings.cards.fedBy"), t("takeoffDialog.help.fedBy")),
    );
    row.append(label);
    for (const source of card.feedSources) {
      const chip = el("label", "defs-check-chip");
      const checkbox = el("input");
      checkbox.type = "checkbox";
      checkbox.checked = source.checked;
      checkbox.dataset.cardFeed = `${card.id}:${source.id}`;
      checkbox.setAttribute(
        "aria-label",
        t(
          card.feedKind === "category"
            ? "takeoffSettings.cards.feedWallsAria"
            : "takeoffSettings.cards.feedDoorsAria",
          { name: source.name },
        ),
      );
      checkbox.addEventListener("change", () => onFeed(card, source, checkbox));
      chip.append(checkbox, el("span", "", source.name));
      row.append(chip);
    }
    return row;
  };

  const builtInCard = (card: TakeoffDefinitionerBuiltInCard): HTMLElement => {
    const item = el("article", "d-card defs-kpi-card");
    item.dataset.cardId = card.id;
    item.tabIndex = -1;
    const headingId = `takeoff-card-${card.id}`;
    item.setAttribute("aria-labelledby", headingId);
    const head = el("div", "defs-kpi-head");
    const title = el("h4", "defs-kpi-title", card.name);
    title.id = headingId;
    head.append(title, el("span", "d-pill", t("takeoffWorkspace.definitions.cards.builtInBadge")));
    item.append(head, el("p", "defs-kpi-sub", card.note));
    const feed = feedBlock(card);
    if (feed) item.append(feed);
    item.append(cardVisibilityRow(card.name, card.visible, (input) => onVisibility(card, input)));
    return item;
  };

  const custom = createCustomCards({ applyViewOnly, onDataChange: updateMeta });
  scroll.append(intro, grid, custom.element);

  const foot = el("div", "d-table-foot tws-cards-foot");
  foot.append(
    el("span", "", t("takeoffWorkspace.definitions.cards.footerNote")),
    el("span", "foot-note", t("takeoffWorkspace.definitions.cards.footerMark")),
  );
  root.append(viewbar, scroll, foot);

  const renderBuiltIns = (): void => {
    const project = store.project;
    if (!project) return;
    clear(grid);
    for (const card of takeoffDefinitionerBuiltInCards(project)) {
      grid.append(builtInCard(card));
    }
  };

  renderBuiltIns();
  custom.render();
  updateMeta();
  applyViewOnly();

  if (options.focusId) {
    const focusId = options.focusId;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const target = [
          ...root.querySelectorAll<HTMLElement>("[data-card-id], [data-custom-card-id]"),
        ].find((node) => node.dataset.cardId === focusId || node.dataset.customCardId === focusId);
        target?.focus({ preventScroll: true });
        target?.scrollIntoView?.({ block: "nearest" });
      }),
    );
  }
  return root;
}
