import { t } from "../../i18n";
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
  const layer = project.layers.find((entry) => entry.id === layerId);
  const item = layer?.items.find((entry) => entry.id === itemId);
  if (!item) return false;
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
  const item = project.layers.flatMap((layer) => layer.items).find((entry) => entry.id === itemId);
  if (!item?.dynamicText) return false;
  const refreshed = refreshedDynamicText(item.dynamicText, currentTokenValues(), nowIso());
  if (
    refreshed.resolved === item.dynamicText.resolved &&
    refreshed.resolved === (item.text ?? "")
  ) {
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

/** True when the selected item carries a dynamic-text record worth refreshing. */
export function selectionHasDynamicText(): { layerId: string; itemId: string } | null {
  const project = store.project;
  const selection = store.primarySelection;
  if (!project || !selection) return null;
  const item = project.layers
    .flatMap((layer) => layer.items.map((entry) => ({ layer, entry })))
    .find(({ layer, entry }) => layer.id === selection.layerId && entry.id === selection.itemId);
  return item?.entry.dynamicText ? { layerId: item.layer.id, itemId: item.entry.id } : null;
}
