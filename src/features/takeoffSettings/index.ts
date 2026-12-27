/**
 * Public surface of the Takeoff settings hub. One modal owns the Objects,
 * Fields, Tables and Cards tabs; the shell imports only this index.
 *
 * The four section builders are also exported: they are the shared mount
 * functions of the hub tabs. The unified takeoff workspace (`takeoffDialog`)
 * mounts the same builders as lenses, so an object, field or table edit has
 * exactly one editor whether it starts in the hub or in a lens.
 */
export { openTakeoffSettingsDialog } from "./ui/dialog";
export { objectsSection } from "./ui/objects";
export { fieldsSection } from "./ui/fields";
export { tablesSection } from "./ui/tables";
export { cardsSection } from "./ui/cards";
export {
  TAKEOFF_SETTINGS_TABS,
  TAKEOFF_CARD_IDS,
  addCustomSummaryCard,
  cardFeed,
  cardHasObjectFeed,
  customSummaryCardSourceLabel,
  effectiveRounding,
  effectiveWaste,
  isTakeoffSettingsTab,
  objectKindCounts,
  objectNameMatches,
  removeCustomSummaryCard,
  setCustomSummaryCardVisible,
  setSummaryCardVisible,
} from "./model";
export type {
  CardFeed,
  CustomSummaryCardDraft,
  ObjectKindCounts,
  ObjectKindFilter,
  TakeoffSettingsTab,
  TakeoffSettingsTarget,
} from "./model";
