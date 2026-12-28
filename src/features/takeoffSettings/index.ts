/**
 * Public surface of the shared takeoff rules and Objects view. The unified
 * takeoff workspace imports only this index: the model keeps the pure card,
 * object and effective waste/rounding rules, and `objectsSection` is the one
 * Objects editor it mounts as a lens.
 */
export { objectsSection } from "./ui/objects";
export {
  TAKEOFF_CARD_IDS,
  addCustomSummaryCard,
  cardFeed,
  cardHasObjectFeed,
  customSummaryCardSourceLabel,
  effectiveRounding,
  effectiveWaste,
  objectKindCounts,
  objectNameMatches,
  removeCustomSummaryCard,
  setCustomSummaryCardVisible,
  setSummaryCardVisible,
} from "./model";
export type { CardFeed, CustomSummaryCardDraft, ObjectKindCounts, ObjectKindFilter } from "./model";
