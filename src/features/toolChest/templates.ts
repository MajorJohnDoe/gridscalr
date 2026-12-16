import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import type { ToolTemplateRef } from "../../model/types";
import { loadTakeoffTemplateLibrary } from "../../io/takeoffTemplateLibrary";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
import { factoryTakeoffTemplates, openTakeoffTemplateWizard } from "../takeoffTemplates";
import { resolveTemplateRef } from "./model/templateRefs";
import type { ToolChestSource } from "./model/sourceFilter";
import { nowIso } from "./state";
import { insertToolForHome } from "./tools";

/**
 * Takeoff-template collection readers and reference-tool actions. System
 * templates live only in the existing schema 29 storage (project templates,
 * local library, factory catalogue); user sets hold references (id + owner),
 * never snapshots.
 */

export interface SystemTemplateEntry {
  owner: ToolTemplateRef["owner"];
  id: string;
  name: string;
}

export function systemTemplateEntries(): SystemTemplateEntry[] {
  const entries: SystemTemplateEntry[] = [];
  for (const template of store.project?.takeoffTemplates ?? []) {
    entries.push({ owner: "project", id: template.id, name: template.name });
  }
  for (const template of loadTakeoffTemplateLibrary()) {
    entries.push({ owner: "local", id: template.id, name: template.name });
  }
  for (const factory of factoryTakeoffTemplates()) {
    entries.push({ owner: "factory", id: factory.template.id, name: factory.template.name });
  }
  return entries;
}

export async function applyTemplateRef(
  ref: ToolTemplateRef,
  home: ToolChestSource,
): Promise<boolean> {
  const resolved = resolveTemplateRef(ref, {
    home,
    projectTemplates: store.project?.takeoffTemplates ?? [],
    localTemplates: loadTakeoffTemplateLibrary(),
    factoryTemplates: factoryTakeoffTemplates().map((entry) => entry.template),
  });
  if (!resolved.template) {
    toast(t("toolChest.templateMissing"), "warning");
    return false;
  }
  await openTakeoffTemplateWizard({ template: resolved.template, owner: ref.owner });
  return true;
}

export function addTemplateRefToSet(
  home: ToolChestSource,
  setId: string,
  ref: ToolTemplateRef,
  toolName: string,
): string | null {
  const id = makeId("tool");
  const saved = insertToolForHome(home, setId, {
    id,
    name: toolName,
    type: "templateRef",
    mode: "apply",
    templateRef: ref,
    tags: [],
    favorite: false,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
  return saved ? id : null;
}
