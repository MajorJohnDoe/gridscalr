import { openSpacesDialog } from "./ui/dialog";
import { createSpacesRegister } from "./ui/register";
import { appendSpaceSuggestionChip } from "./ui/suggestion";

/** Public surface of the spaces (rooms) feature. */
export { appendSpaceSuggestionChip, createSpacesRegister, openSpacesDialog };
export type { SpaceSuggestionChipContext } from "./ui/suggestion";
export type { SpacesDialogOptions } from "./ui/dialog";
export type { SpacesRegister, SpacesRegisterOptions } from "./ui/register";
