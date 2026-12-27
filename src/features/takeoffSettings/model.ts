import { countTypeLabel } from "../../model/countTypes";
import {
  CUSTOM_SUMMARY_CARD_NAME_MAX_LENGTH,
  customSummaryCardUsesSourceId,
  isCustomSummaryCardKind,
} from "../../model/summary";
import type {
  Category,
  CountTypeDef,
  CustomSummaryCard,
  CustomSummaryCardKind,
  FieldDefinition,
  Project,
  QuantitySettings,
  SummaryCardId,
} from "../../model/types";

/**
 * Pure rules for the Takeoff settings hub. The hub only presents existing
 * project data: it derives the card source lists, the field applies-to labels
 * and the effective waste and rounding from the same model the canvas, the
 * takeoff tables and the order dialog already use.
 */

export type TakeoffSettingsTab = "objects" | "fields" | "tables" | "cards";

export interface TakeoffSettingsTarget {
  tab: TakeoffSettingsTab;
  /** Row to focus when the hub opens from a card or the inspector. */
  focusId?: string;
}

export const TAKEOFF_SETTINGS_TABS: readonly TakeoffSettingsTab[] = [
  "objects",
  "fields",
  "tables",
  "cards",
];

export function isTakeoffSettingsTab(value: unknown): value is TakeoffSettingsTab {
  return typeof value === "string" && (TAKEOFF_SETTINGS_TABS as readonly string[]).includes(value);
}

/** The four KPI cards, in dock order. Roles without a card are not listed. */
export const TAKEOFF_CARD_IDS: readonly SummaryCardId[] = ["rooms", "area", "wallLength", "doors"];

export interface CardFeed {
  categories: Category[];
  countTypes: CountTypeDef[];
}

/**
 * What a card counts. Walls read the categories whose stored role is `wall`;
 * Doors read the count types whose stored role is `door`. Rooms and Area read
 * the space register, so they carry no object list.
 */
export function cardFeed(
  project: Pick<Project, "categories" | "countTypes">,
  cardId: SummaryCardId,
): CardFeed {
  if (cardId === "wallLength") {
    return {
      categories: project.categories.filter((category) => category.summaryRole === "wall"),
      countTypes: [],
    };
  }
  if (cardId === "doors") {
    return {
      categories: [],
      countTypes: project.countTypes.filter((type) => type.summaryRole === "door"),
    };
  }
  return { categories: [], countTypes: [] };
}

/** True when the card carries an editable Fed by list rather than a space note. */
export function cardHasObjectFeed(cardId: SummaryCardId): boolean {
  return cardId === "wallLength" || cardId === "doors";
}

/** Field labels that explicitly apply to one category, in saved order. */
export function categoryFieldLabels(
  project: Pick<Project, "fieldDefinitions">,
  categoryId: string,
): string[] {
  return fieldLabels(project, (field) => field.appliesTo?.categoryIds?.includes(categoryId));
}

/** Field labels that explicitly apply to one count type, in saved order. */
export function countTypeFieldLabels(
  project: Pick<Project, "fieldDefinitions">,
  countTypeId: string,
): string[] {
  return fieldLabels(project, (field) => field.appliesTo?.countTypes?.includes(countTypeId));
}

function fieldLabels(
  project: Pick<Project, "fieldDefinitions">,
  predicate: (field: FieldDefinition) => boolean | undefined,
): string[] {
  return project.fieldDefinitions
    .filter((field) => predicate(field) === true)
    .sort((left, right) => left.order - right.order)
    .map((field) => field.label);
}

/**
 * Shows or hides one KPI card by its stable id. Other cards keep their own
 * visibility, and an unchanged value is reported as no change.
 */
export function setSummaryCardVisible(
  project: Pick<Project, "settings">,
  id: SummaryCardId,
  visible: boolean,
): boolean {
  const target = project.settings.summary.cards.find((entry) => entry.id === id);
  if (!target || target.visible === visible) return false;
  target.visible = visible;
  return true;
}

/** Draft for one new user-defined key figure, before an id is assigned. */
export interface CustomSummaryCardDraft {
  name: string;
  kind: CustomSummaryCardKind;
  sourceId?: string;
  visible: boolean;
}

/**
 * Adds one custom key figure. The name is required (trimmed and clamped);
 * category and count-type cards need a source that exists in the project,
 * while the spaces kinds ignore any source. Returns the stored card, or
 * `undefined` when the draft is not valid — the caller reports the reason.
 */
export function addCustomSummaryCard(
  project: Pick<Project, "categories" | "countTypes" | "customSummaryCards">,
  draft: CustomSummaryCardDraft,
  id: string,
): CustomSummaryCard | undefined {
  const name = draft.name.trim().slice(0, CUSTOM_SUMMARY_CARD_NAME_MAX_LENGTH);
  if (!name || !id.trim() || !isCustomSummaryCardKind(draft.kind)) return undefined;
  let sourceId: string | undefined;
  if (customSummaryCardUsesSourceId(draft.kind)) {
    sourceId = draft.sourceId?.trim() ?? "";
    const exists =
      draft.kind === "category"
        ? project.categories.some((entry) => entry.id === sourceId)
        : project.countTypes.some((entry) => entry.id === sourceId);
    if (!sourceId || !exists) return undefined;
  }
  project.customSummaryCards ??= [];
  if (project.customSummaryCards.some((entry) => entry.id === id)) return undefined;
  const card: CustomSummaryCard = {
    id,
    name,
    kind: draft.kind,
    visible: draft.visible !== false,
  };
  if (sourceId) card.sourceId = sourceId;
  project.customSummaryCards.push(card);
  return card;
}

/** Removes one custom key figure by id. The measurements it read stay. */
export function removeCustomSummaryCard(
  project: Pick<Project, "customSummaryCards">,
  id: string,
): boolean {
  const cards = project.customSummaryCards ?? [];
  const index = cards.findIndex((entry) => entry.id === id);
  if (index < 0) return false;
  cards.splice(index, 1);
  return true;
}

/**
 * Resolves a custom key figure's stored source to its live display label, or
 * null when the source is missing. The spaces kinds carry no source.
 */
export function customSummaryCardSourceLabel(
  project: Project,
  card: Pick<CustomSummaryCard, "kind" | "sourceId">,
): string | null {
  if (card.kind === "category") {
    return project.categories.find((entry) => entry.id === card.sourceId)?.name ?? null;
  }
  if (card.kind === "countType") {
    if (!card.sourceId || !project.countTypes.some((entry) => entry.id === card.sourceId)) {
      return null;
    }
    return countTypeLabel(project, card.sourceId);
  }
  return null;
}

/** Shows or hides one custom key figure by its stable id. */
export function setCustomSummaryCardVisible(
  project: Pick<Project, "customSummaryCards">,
  id: string,
  visible: boolean,
): boolean {
  const card = (project.customSummaryCards ?? []).find((entry) => entry.id === id);
  if (!card || card.visible === visible) return false;
  card.visible = visible;
  return true;
}

/** The Objects-tab type filter: every object, measured only, or counted only. */
export type ObjectKindFilter = "all" | "measured" | "counted";

export interface ObjectKindCounts {
  all: number;
  measured: number;
  counted: number;
}

/** Segment counts for the Objects-tab filter, derived from the stored lists. */
export function objectKindCounts(
  project: Pick<Project, "categories" | "countTypes">,
): ObjectKindCounts {
  return {
    all: project.categories.length + project.countTypes.length,
    measured: project.categories.length,
    counted: project.countTypes.length,
  };
}

/** True when an object name contains the search text, ignoring case and padding. */
export function objectNameMatches(name: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle === "" || name.toLowerCase().includes(needle);
}

/** A category override falls back to the project default when it is unset. */
export function effectiveWaste(category: Category, quantity: QuantitySettings): number {
  return category.wastePercent ?? quantity.wastePercent;
}

export function effectiveRounding(category: Category, quantity: QuantitySettings): number {
  return category.roundingStep ?? quantity.roundingStep;
}
