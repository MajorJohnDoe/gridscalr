import { t } from "../../../i18n";
import type { ToolSet } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { openDlg, v5Notice } from "../../dialogHost";
import { copySetPlan, findCopyConflict, type CopyConflictChoice } from "../model/copyPlan";
import type { ToolChestSource } from "../model/sourceFilter";
import { copySetToHome, getLocalToolSets, getProjectToolSets, nowIso } from "../state";

/**
 * Cross-home set copy with the explicit V5 conflict dialogue (create a
 * numbered copy, replace or skip). The original set is never modified; the
 * copy is an independent snapshot with a new id and `copiedFrom` provenance.
 */

export async function copySetWithConflictChoice(
  fromHome: ToolChestSource,
  setId: string,
  toHome: ToolChestSource,
): Promise<ToolSet | null> {
  if (toHome === "project" && (!store.project || store.readOnly)) return null;
  const source = (fromHome === "project" ? getProjectToolSets() : getLocalToolSets()).find(
    (set) => set.id === setId,
  );
  if (!source) return null;
  const targets = toHome === "project" ? getProjectToolSets() : getLocalToolSets();
  const preview = copySetPlan(source, {
    fromStore: fromHome,
    newSetId: "preview",
    createId: (prefix) => `${prefix}_preview`,
    now: nowIso(),
  });
  const conflict = findCopyConflict(preview.set, targets);
  const targetLabel = t(
    toHome === "project" ? "toolChest.sources.project" : "toolChest.sources.local",
  );
  const sourceLabel = t(
    fromHome === "project" ? "toolChest.sources.project" : "toolChest.sources.local",
  );
  const body = el("div", "d-stack");
  if (conflict) {
    body.append(
      v5Notice("warn", t("toolChest.conflictMessage", { name: source.name, target: targetLabel })),
    );
  } else {
    body.append(el("p", "d-lead", t("toolChest.copyCreated", { source: sourceLabel })));
  }
  body.append(el("p", "d-hint", t("toolChest.copyIndependent")));
  if (preview.skippedTemplateRefs > 0) {
    body.append(
      v5Notice("warn", t("toolChest.templateRefsSkipped", { count: preview.skippedTemplateRefs })),
    );
  }
  let choice: CopyConflictChoice = "copy";
  if (conflict) {
    const result = await openDlg({
      title: t("toolChest.conflictTitle", { target: targetLabel }),
      icon: "copy",
      archetype: "form",
      className: "toolchest-set-copy-conflict-window",
      body,
      actions: [
        { label: t("toolChest.conflictSkip"), value: "skip", ghost: true },
        { label: t("toolChest.conflictReplace"), value: "replace" },
        { label: t("toolChest.conflictCopy"), value: "copy", primary: true },
      ],
    });
    if (result === "skip" || result === "__cancel__" || result === null) return null;
    choice = result === "replace" ? "replace" : "copy";
  } else {
    const result = await openDlg({
      title: fromHome === "project" ? t("toolChest.copyToLocal") : t("toolChest.copyToProject"),
      icon: "copy",
      archetype: "form",
      className: "toolchest-set-copy-window",
      body,
      actions: [
        { label: t("common.cancel"), value: "__cancel__", ghost: true },
        {
          label: fromHome === "project" ? t("toolChest.copyToLocal") : t("toolChest.copyToProject"),
          value: "copy",
          primary: true,
        },
      ],
    });
    if (result !== "copy") return null;
  }
  const copied = copySetToHome({ fromHome, setId, toHome, choice });
  if (copied) {
    toast(
      t("toolChest.copyCreated", {
        source: t(fromHome === "project" ? "toolChest.sources.project" : "toolChest.sources.local"),
      }),
      "success",
    );
    if (preview.skippedTemplateRefs > 0) {
      toast(t("toolChest.templateRefsSkipped", { count: preview.skippedTemplateRefs }), "info");
    }
  }
  return copied;
}
