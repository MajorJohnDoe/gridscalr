import { t } from "../../i18n";
import { resolveSelection } from "../../model/selection";
import type { DynamicText, Project } from "../../model/types";
import { store } from "../../state/store";
import { showModal } from "../../ui/dialogs";
import { el } from "../../ui/dom";
import { toast } from "../../ui/toast";
import { refreshedDynamicText } from "./model/tokens";
import { currentTokenValues, nowIso } from "./state";

/**
 * Explicit "update dynamic values" flow for text-bearing items carrying a
 * schema 30 `dynamicText` record: preview old/new, then one undo step.
 */

function applyRefreshedDynamicText(
  project: Project,
  layerId: string,
  itemId: string,
  record: DynamicText,
): boolean {
  const resolved = resolveSelection(project, [{ layerId, itemId }]);
  const entry = resolved[0];
  if (!entry || entry.locked || !entry.item.dynamicText) return false;
  const item = entry.item;
  item.text = record.resolved;
  if (item.kind === "textbox" && item.runs) item.runs = [{ text: record.resolved }];
  item.dynamicText = record;
  item.updatedAt = record.resolvedAt;
  return true;
}

/** Explicit "Uppdatera dynamiska värden" with an old/new preview. */
export async function refreshDynamicValues(layerId: string, itemId: string): Promise<boolean> {
  const project = store.project;
  if (!project || store.readOnly) return false;
  const resolved = resolveSelection(project, [{ layerId, itemId }]);
  const entry = resolved[0];
  if (!entry || entry.locked) return false;
  const item = entry.item;
  const dynamicText = item.dynamicText;
  if (!dynamicText) return false;
  const refreshed = refreshedDynamicText(dynamicText, currentTokenValues(), nowIso());
  if (refreshed.resolved === dynamicText.resolved && refreshed.resolved === (item.text ?? "")) {
    toast(t("toolChest.diffNone"), "info");
    return false;
  }
  const body = el("div", "form-stack");
  body.append(
    el("p", "modal-message", t("toolChest.updateDynamicCurrent", { value: item.text ?? "" })),
    el("p", "modal-message", t("toolChest.updateDynamicPreview", { value: refreshed.resolved })),
  );
  const result = await showModal({
    title: t("toolChest.updateDynamic"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.updateDynamic"), value: "apply", primary: true },
    ],
  });
  if (result !== "apply") return false;
  let saved = false;
  store.mutate((next) => {
    saved = applyRefreshedDynamicText(next, layerId, itemId, refreshed);
  }, "change");
  return saved;
}

/** The selected item carries an unlocked dynamic-text record worth refreshing. */
export function selectionHasDynamicText(): { layerId: string; itemId: string } | null {
  const project = store.project;
  const selection = store.primarySelection;
  if (!project || !selection) return null;
  const resolved = resolveSelection(project, [selection]);
  const entry = resolved[0];
  if (!entry || entry.locked || !entry.item.dynamicText) return null;
  return { layerId: entry.layer.id, itemId: entry.item.id };
}
