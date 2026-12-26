import { t, type MessageKey } from "../../../i18n";
import type { TakeoffSpaceLinkOption } from "../model/underlagSpaceLink";

export interface TakeoffSpaceLinkOptionText {
  label: string;
  context: string;
}

function optionLabel(option: TakeoffSpaceLinkOption): string {
  const name = option.name.trim();
  const base = name || option.number || option.spaceId;
  return name && option.number && option.number !== name ? `${name} · ${option.number}` : base;
}

function optionContext(option: TakeoffSpaceLinkOption): string {
  const parts = [t(`fields.spaceKind.${option.kind}` as MessageKey)];
  if (option.path.length) parts.push(option.path.join(" / "));
  if (option.floor) {
    parts.push(t("takeoffWorkspace.inspector.spaceLink.floor", { floor: option.floor }));
  }
  return parts.join(" · ");
}

/**
 * Visible label and hierarchy/floor/number context for each picker option.
 * Duplicate label+context pairs append the stable space ID so they stay
 * distinguishable without introducing new naming rules.
 */
export function spaceLinkOptionTexts(
  options: readonly TakeoffSpaceLinkOption[],
): TakeoffSpaceLinkOptionText[] {
  const base = options.map((option) => ({
    label: optionLabel(option),
    context: optionContext(option),
  }));
  const counts = new Map<string, number>();
  for (const entry of base) {
    const key = `${entry.label}\u0000${entry.context}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return options.map((option, index) => {
    const entry = base[index];
    const duplicate = (counts.get(`${entry.label}\u0000${entry.context}`) ?? 0) > 1;
    return {
      label: entry.label,
      context: duplicate
        ? [entry.context, option.spaceId].filter(Boolean).join(" · ")
        : entry.context,
    };
  });
}
