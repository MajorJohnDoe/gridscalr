import { t, type MessageKey } from "../../../i18n";
import { countTypeLabel } from "../../../model/countTypes";
import type { CustomSummaryCard, Project, SummaryCardId } from "../../../model/types";
import {
  TAKEOFF_CARD_IDS,
  cardFeed,
  cardHasObjectFeed,
  customSummaryCardSourceLabel,
} from "../../takeoffSettings";

/**
 * Pure derived projections for the workspace Definitioner · Nyckeltal center.
 * Built-in card visibility, object feed sources and custom card metadata come
 * from the live project through the shared takeoffSettings rules; nothing here
 * stores, calculates a quantity or mutates the project.
 */

export interface TakeoffDefinitionerCardFeedSource {
  id: string;
  name: string;
  checked: boolean;
}

export interface TakeoffDefinitionerBuiltInCard {
  id: SummaryCardId;
  name: string;
  note: string;
  visible: boolean;
  feedKind: "category" | "countType" | null;
  feedSources: TakeoffDefinitionerCardFeedSource[];
}

export interface TakeoffDefinitionerCustomCard {
  id: string;
  name: string;
  meta: string;
  visible: boolean;
}

function customCardKindLabel(kind: CustomSummaryCard["kind"]): string {
  return t(`takeoffSettings.customCards.kind.${kind}` as MessageKey);
}

function customCardMeta(project: Project, card: CustomSummaryCard): string {
  const kind = customCardKindLabel(card.kind);
  if (card.kind !== "category" && card.kind !== "countType") return kind;
  const source = customSummaryCardSourceLabel(project, card);
  return source
    ? `${kind} · ${source}`
    : `${kind} · ${t("takeoffSettings.customCards.missingSource")}`;
}

function feedSources(
  project: Project,
  id: SummaryCardId,
  feedKind: "category" | "countType" | null,
): TakeoffDefinitionerCardFeedSource[] {
  if (!feedKind) return [];
  const feed = cardFeed(project, id);
  if (feedKind === "category") {
    const checked = new Set(feed.categories.map((entry) => entry.id));
    return project.categories.map((entry) => ({
      id: entry.id,
      name: entry.name,
      checked: checked.has(entry.id),
    }));
  }
  const checked = new Set(feed.countTypes.map((entry) => entry.id));
  return project.countTypes.map((entry) => ({
    id: entry.id,
    name: countTypeLabel(project, entry.id),
    checked: checked.has(entry.id),
  }));
}

export function takeoffDefinitionerBuiltInCards(
  project: Project,
): TakeoffDefinitionerBuiltInCard[] {
  return TAKEOFF_CARD_IDS.map((id) => {
    const setting = project.settings.summary.cards.find((entry) => entry.id === id);
    const feedKind = !cardHasObjectFeed(id) ? null : id === "wallLength" ? "category" : "countType";
    return {
      id,
      name: t(`schedules.card.${id}` as MessageKey),
      note: t(`takeoffSettings.cards.${id}Note` as MessageKey),
      visible: setting?.visible !== false,
      feedKind,
      feedSources: feedSources(project, id, feedKind),
    };
  });
}

export function takeoffDefinitionerCustomCards(project: Project): TakeoffDefinitionerCustomCard[] {
  return (project.customSummaryCards ?? []).map((card) => ({
    id: card.id,
    name: card.name,
    meta: customCardMeta(project, card),
    visible: card.visible !== false,
  }));
}
