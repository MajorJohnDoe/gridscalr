import { t, type MessageKey } from "../../../i18n";

/** Which flavour of tool the selection save dialog is creating or updating. */
export type SaveToolKind = "svg" | "rawSvg" | "image" | "other";

export function saveToolDialogTitle(kind: SaveToolKind): string {
  if (kind === "rawSvg") return t("toolChest.saveRawSvgToolTitle");
  if (kind === "svg") return t("toolChest.saveSvgToolTitle");
  if (kind === "image") return t("toolChest.saveImageToolTitle");
  return t("toolChest.saveToolTitle");
}

export function saveToolConfirmLabel(kind: SaveToolKind): string {
  if (kind === "rawSvg") return t("toolChest.saveRawSvgAsTool");
  if (kind === "svg") return t("toolChest.saveSvgAsTool");
  if (kind === "image") return t("toolChest.saveImageAsTool");
  return t("toolChest.saveAsTool");
}

export function saveToolCopyHintKey(kind: SaveToolKind): MessageKey | null {
  if (kind === "rawSvg") return "toolChest.rawSvg.copyOnlyHint";
  if (kind === "svg") return "toolChest.svg.copyOnlyHint";
  if (kind === "image") return "toolChest.image.copyOnlyHint";
  return null;
}

export function saveToolSavedKey(kind: SaveToolKind): MessageKey {
  if (kind === "rawSvg") return "toolChest.rawSvg.saved";
  if (kind === "svg") return "toolChest.svg.saved";
  if (kind === "image") return "toolChest.image.saved";
  return "toolChest.saveToolSaved";
}

export function saveToolFailedKey(kind: SaveToolKind): MessageKey | null {
  if (kind === "rawSvg") return "toolChest.rawSvg.saveFailed";
  if (kind === "svg") return "toolChest.svg.saveFailed";
  if (kind === "image") return "toolChest.image.saveFailed";
  return null;
}

export function saveToolSelectionErrorKey(normalizedSvg: boolean, rawSvg: boolean): MessageKey {
  if (normalizedSvg) return "toolChest.svg.invalid";
  if (rawSvg) return "toolChest.rawSvg.invalid";
  return "toolChest.imageMissing";
}
