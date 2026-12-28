import { t, type MessageKey } from "../../../i18n";
import type { SpaceKind } from "../../../model/types";

/** Localized label for one space kind; shared by the workspace rail and inspector. */

const KIND_LABELS: Record<SpaceKind, MessageKey> = {
  building: "fields.spaceKind.building",
  floor: "fields.spaceKind.floor",
  room: "fields.spaceKind.room",
  zone: "fields.spaceKind.zone",
};

export function spaceKindLabel(kind: SpaceKind): string {
  return t(KIND_LABELS[kind]);
}
