import { areaCentroid, areaShapeOf } from "../../../model/area";
import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import type { MarkupItem, Project, SelectionRef } from "../../../model/types";
import { linkMeasurement } from "../model/links";
import { suggestedSpaceForItem } from "../model/suggestion";
import { spaceProblemText } from "./messages";

/**
 * Post-creation room suggestion chip for the inspector. The measurement
 * flyout is closed while a draft is drawn, so a pre-creation room prefill
 * would be invisible; instead the just-selected area offers the suggested
 * room link here, where it can be accepted (one undo step, through the
 * existing link rule) or dismissed for the session. An explicit link, a
 * boundary hit and an overlapping ambiguity all stay silent, and a locked
 * area's chip is disabled with the reason — linking stays refused.
 */

export interface SpaceSuggestionChipContext {
  project: Project;
  item: MarkupItem;
  selection: SelectionRef;
  locked: boolean;
}

const dismissed = new Set<string>();

function dismissKey(itemId: string, spaceId: string): string {
  return `${itemId}:${spaceId}`;
}

/** Appends the suggestion chip when the selected area has one. */
export function appendSpaceSuggestionChip(
  section: HTMLElement,
  context: SpaceSuggestionChipContext,
): void {
  const { project, item, selection, locked } = context;
  if (item.kind !== "area" || item.spaceId) return;
  const suggestion = suggestedSpaceForItem(
    project,
    item,
    areaCentroid(item.points, areaShapeOf(item)),
  );
  if (!suggestion || dismissed.has(dismissKey(item.id, suggestion.spaceId))) return;

  const wrap = el("div", "spaces-suggestion-chip");
  const link = el(
    "button",
    "btn btn-small spaces-suggestion-link",
    t("spaces.suggestion.link", { name: suggestion.spaceName }),
  );
  link.type = "button";
  link.disabled = locked || store.readOnly;
  link.title = locked ? t("inspector.unlockLayerEdit") : "";
  link.setAttribute("aria-label", t("spaces.suggestion.link", { name: suggestion.spaceName }));
  link.addEventListener("click", () => {
    let linked = false;
    let problem: string | undefined;
    store.mutate((current) => {
      const result = linkMeasurement(current, suggestion.spaceId, selection);
      linked = result.linked;
      problem = result.problem ? spaceProblemText(result.problem) : undefined;
    }, "change");
    if (linked) toast(t("spaces.linkDone", { count: 1 }), "success");
    else if (problem) toast(problem, "warning");
  });
  const dismiss = el("button", "btn btn-small btn-ghost spaces-suggestion-dismiss");
  dismiss.type = "button";
  dismiss.textContent = t("spaces.suggestion.dismiss");
  dismiss.setAttribute(
    "aria-label",
    t("spaces.suggestion.dismissAria", { name: suggestion.spaceName }),
  );
  dismiss.addEventListener("click", () => {
    dismissed.add(dismissKey(item.id, suggestion.spaceId));
    wrap.remove();
  });
  wrap.append(link, dismiss);
  section.append(wrap);
}
