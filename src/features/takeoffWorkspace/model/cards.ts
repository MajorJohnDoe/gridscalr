import { t, type MessageKey } from "../../../i18n";
import { countTypeLabel } from "../../../model/countTypes";
import type { CustomSummaryCard, Project, SummaryCardId } from "../../../model/types";
import {
  TAKEOFF_CARD_IDS,
  cardFeed,
  cardHasObjectFeed,
  customSummaryCardSourceLabel,
} from "../../takeoffSettings";
import type { TakeoffWorkspaceTargetInput } from "./navigation";
import { cloneTakeoffWorkspaceSessionState, type TakeoffWorkspaceSessionState } from "./session";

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

/** Derived right-inspector model for the selected Nyckeltal card. */
export interface TakeoffDefinitionerCardInspector {
  id: string;
  name: string;
  custom: boolean;
  visible: boolean;
  subtitle: string;
  source: string;
  /** Active live feed names joined, "None" when empty, or null without a feed. */
  feed: string | null;
  openSpaces: boolean;
}

function builtInCardSource(id: SummaryCardId): string {
  if (id === "wallLength") {
    return t("takeoffWorkspace.definitions.inspector.cardSourceWall");
  }
  if (id === "doors") {
    return t("takeoffWorkspace.definitions.inspector.cardSourceDoors");
  }
  return t("takeoffWorkspace.definitions.inspector.cardSourceSpaces");
}

/** True for a known built-in summary card or a current project custom card. */
export function definitionerCardExists(
  project: Project | null | undefined,
  cardId: string | null | undefined,
): boolean {
  if (!project || typeof cardId !== "string") return false;
  const id = cardId.trim();
  if (!id) return false;
  return (
    (TAKEOFF_CARD_IDS as readonly string[]).includes(id) ||
    (project.customSummaryCards ?? []).some((card) => card.id === id)
  );
}

/** Keeps a valid selected card, otherwise falls back to the first built-in. */
export function resolveTakeoffDefinitionerCardSelection(
  project: Project | null | undefined,
  selectedId: string | null | undefined,
): string | null {
  if (!project) return null;
  const id = typeof selectedId === "string" ? selectedId.trim() : "";
  if (id && definitionerCardExists(project, id)) return id;
  return TAKEOFF_CARD_IDS[0] ?? null;
}

/** Selects one Nyckeltal card by stable id, or clears the selection. */
export function selectTakeoffWorkspaceDefinitionsCard(
  state: TakeoffWorkspaceSessionState | Partial<TakeoffWorkspaceSessionState> | null | undefined,
  cardId: unknown,
): TakeoffWorkspaceSessionState {
  const next = cloneTakeoffWorkspaceSessionState(state);
  next.definitionsCardSelection =
    typeof cardId === "string" && cardId.trim() ? cardId.trim() : null;
  return next;
}

/**
 * Truthful Utrymmen navigation target for the Rum/Area cards: opens the
 * Utrymmen view and focuses/pulses its heading without forcing a space
 * selection, so an existing form draft, search and selection stay intact.
 */
export function takeoffDefinitionerOpenSpacesTarget(): TakeoffWorkspaceTargetInput {
  return { view: "spaces", pulse: true };
}

/** Derived inspector details for one card; invalid ids fall back like the prototype. */
export function takeoffDefinitionerCardInspector(
  project: Project | null | undefined,
  selectedId: string | null | undefined,
): TakeoffDefinitionerCardInspector | null {
  if (!project) return null;
  const id = resolveTakeoffDefinitionerCardSelection(project, selectedId);
  if (!id) return null;
  const builtIn = takeoffDefinitionerBuiltInCards(project).find((card) => card.id === id);
  if (builtIn) {
    const active = builtIn.feedSources
      .filter((source) => source.checked)
      .map((source) => source.name);
    return {
      id: builtIn.id,
      name: builtIn.name,
      custom: false,
      visible: builtIn.visible,
      subtitle: builtIn.note,
      source: builtInCardSource(builtIn.id),
      feed:
        builtIn.feedKind === null
          ? null
          : active.length
            ? active.join(", ")
            : t("takeoffWorkspace.definitions.inspector.cardNoFeed"),
      openSpaces: builtIn.id === "rooms" || builtIn.id === "area",
    };
  }
  const custom = takeoffDefinitionerCustomCards(project).find((card) => card.id === id);
  if (!custom) return null;
  const stored = (project.customSummaryCards ?? []).find((card) => card.id === id);
  const usesObjectSource = stored?.kind === "category" || stored?.kind === "countType";
  return {
    id: custom.id,
    name: custom.name,
    custom: true,
    visible: custom.visible,
    subtitle: custom.meta,
    source: usesObjectSource
      ? custom.meta
      : t("takeoffWorkspace.definitions.inspector.cardSourceSpaces"),
    feed: null,
    openSpaces: false,
  };
}
