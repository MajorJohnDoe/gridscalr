import { t } from "../../../../i18n";
import type { ToolChestTool } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { toast } from "../../../../ui/toast";
import { store } from "../../../../state/store";
import { openDlg, v5Notice } from "../../../dialogHost";
import { copyToolsForHome, transferToolsForHome } from "../../managerActions";
import type { CopyConflictChoice } from "../../model/copyPlan";
import type { ToolChestSource } from "../../model/sourceFilter";
import { conflictingToolNames } from "../../model/toolConflicts";
import { setsForHome } from "../../state";
import { homeBadge, homeLabel } from "./dom";

/**
 * V5 move/copy dialog for one or more tools. Targets are grouped by home
 * with the current set disabled. Inside one home the action is a move (one
 * project undo step); across homes, and for explicit copy, it always creates
 * an independent copy with new ids, conflict suffixes and a note that the
 * original stays.
 */

export interface TransferRequestOptions {
  sourceHome: ToolChestSource;
  sourceSetId: string;
  tools: readonly ToolChestTool[];
  mode: "move" | "copy";
  onDone?: () => void;
}

function groupTargets(
  home: ToolChestSource,
  sourceHome: ToolChestSource,
  sourceSetId: string,
  radioName: string,
): HTMLElement {
  const list = el("div", "d-stack mgr-target-list");
  const sets = setsForHome(home);
  if (!sets.length) {
    list.append(
      el(
        "p",
        "d-empty-inline mgr-muted",
        t("toolChest.mgr.transfer.noSets", { home: homeLabel(home) }),
      ),
    );
    return list;
  }
  for (const set of sets) {
    const current = home === sourceHome && set.id === sourceSetId;
    const label = el("label", `d-choice mgr-target-option${current ? " is-disabled" : ""}`);
    const radio = el("input", "d-sr") as HTMLInputElement;
    radio.type = "radio";
    radio.name = radioName;
    radio.value = `${home}:${set.id}`;
    radio.disabled = current || (home === "project" && (!store.project || store.readOnly));
    label.append(radio);
    const tile = el("span", "d-choice-icon mgr-set-icon") as HTMLElement;
    tile.style.setProperty("--set-color", set.color ?? "var(--accent)");
    tile.innerHTML = icon(set.icon, 16);
    label.append(tile);
    const text = el("span", "d-grow mgr-target-text");
    text.append(el("strong", "", set.name));
    const parts = [t("toolChest.toolCount", { count: set.tools.length })];
    if ((set.groups ?? []).length) {
      parts.push(t("toolChest.mgr.groupCount", { count: (set.groups ?? []).length }));
    }
    if (current) parts.push(t("toolChest.mgr.transfer.current"));
    text.append(el("span", "", parts.join(" · ")));
    label.append(text);
    if (current) {
      label.append(
        el("span", "d-pill is-neutral mgr-target-mark", t("toolChest.mgr.transfer.currentBadge")),
      );
    }
    label.title = set.name;
    list.append(label);
  }
  return list;
}

export async function openTransferDialog(options: TransferRequestOptions): Promise<boolean> {
  const { sourceHome, sourceSetId, tools, mode } = options;
  if (!tools.length) return false;
  const sourceSet = setsForHome(sourceHome).find((set) => set.id === sourceSetId);
  if (!sourceSet) return false;
  const single = tools.length === 1;
  const title =
    mode === "copy"
      ? single
        ? t("toolChest.mgr.transfer.copySingleTitle", { name: tools[0].name })
        : t("toolChest.mgr.transfer.copyManyTitle", { count: tools.length })
      : single
        ? t("toolChest.mgr.transfer.moveSingleTitle", { name: tools[0].name })
        : t("toolChest.mgr.transfer.moveManyTitle", { count: tools.length });
  const subtitle =
    mode === "copy"
      ? t("toolChest.mgr.transfer.subtitleCopy", {
          set: sourceSet.name,
          home: homeLabel(sourceHome),
        })
      : t("toolChest.mgr.transfer.subtitleMove");

  const body = el("div", "d-stack mgr-transfer-body");
  const radioName = `mgr-transfer-target-${Date.now()}`;
  for (const home of ["project", "local"] as const) {
    const heading = el("div", "d-label mgr-target-group-label");
    heading.append(homeBadge(home));
    body.append(heading);
    body.append(groupTargets(home, sourceHome, sourceSetId, radioName));
  }
  const note = el("p", "d-notice mgr-transfer-note", t("toolChest.mgr.transfer.chooseTarget"));
  body.append(
    note,
    el("p", "d-hint mgr-transfer-conflict-note", t("toolChest.mgr.transfer.conflictNote")),
  );

  const actionLabelFor = (targetHome: ToolChestSource): string => {
    if (mode === "copy") return t("toolChest.mgr.transfer.copy");
    return targetHome === sourceHome
      ? t("toolChest.mgr.transfer.moveHere")
      : t("toolChest.mgr.transfer.copyHere");
  };

  let submit: HTMLButtonElement | null = null;
  let selectedTarget: { home: ToolChestSource; setId: string } | null = null;
  const updateNote = (): void => {
    const checked = body.querySelector<HTMLInputElement>(`input[name="${radioName}"]:checked`);
    for (const option of body.querySelectorAll<HTMLElement>(".mgr-target-option")) {
      option.classList.toggle(
        "is-selected",
        option.querySelector<HTMLInputElement>("input")?.checked === true,
      );
    }
    if (!checked) {
      selectedTarget = null;
      note.textContent = t("toolChest.mgr.transfer.chooseTarget");
      if (submit) {
        submit.disabled = true;
        submit.textContent =
          mode === "copy" ? t("toolChest.mgr.transfer.copy") : t("toolChest.mgr.transfer.move");
      }
      return;
    }
    const [homeValue, setId] = checked.value.split(":");
    const home = homeValue === "project" ? "project" : "local";
    const target = setsForHome(home).find((set) => set.id === setId);
    if (!target || (home === sourceHome && setId === sourceSetId)) {
      selectedTarget = null;
      note.textContent = t("toolChest.mgr.transfer.chooseTarget");
      if (submit) submit.disabled = true;
      return;
    }
    selectedTarget = { home, setId };
    const sameHome = home === sourceHome;
    const vars = {
      target: target.name,
      home: homeLabel(home),
      source: sourceSet.name,
    };
    if (mode === "copy") {
      note.textContent = t("toolChest.mgr.transfer.noteCopy", vars);
    } else if (sameHome) {
      note.textContent = single
        ? t("toolChest.mgr.transfer.noteMoveSingle", vars)
        : t("toolChest.mgr.transfer.noteMoveSameHome", vars);
      if (home === "project") {
        note.textContent = `${note.textContent} ${t("toolChest.mgr.transfer.undoProject")}`;
      }
    } else {
      note.textContent = t("toolChest.mgr.transfer.noteCrossHome", vars);
    }
    if (submit) {
      submit.disabled = false;
      submit.textContent = actionLabelFor(home);
    }
  };

  const result = await openDlg({
    title,
    subtitle,
    icon: mode === "copy" ? "copy" : "move",
    archetype: "form",
    className: "mgr-transfer-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      {
        label:
          mode === "copy" ? t("toolChest.mgr.transfer.copy") : t("toolChest.mgr.transfer.move"),
        value: "transfer",
        primary: true,
      },
    ],
    onMount: (modal) => {
      submit = modal.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="transfer"]');
      if (submit) submit.disabled = true;
      modal.addEventListener("change", (event) => {
        if (event.target instanceof HTMLInputElement && event.target.name === radioName) {
          updateNote();
        }
      });
    },
    onValidate: () => {
      if (!selectedTarget) return t("toolChest.mgr.transfer.targetRequired");
      if (selectedTarget.home === sourceHome && selectedTarget.setId === sourceSetId) {
        return t("toolChest.mgr.transfer.sameSet");
      }
      return null;
    },
  });
  if (result !== "transfer") return false;
  const target = selectedTarget as { home: ToolChestSource; setId: string } | null;
  if (!target) return false;
  const targetSet = setsForHome(target.home).find((set) => set.id === target.setId);
  if (!targetSet) return false;
  const action = mode === "copy" || target.home !== sourceHome ? "copy" : "move";
  const crossHome = target.home !== sourceHome;
  const sourcesForConflict = crossHome
    ? tools.filter((tool) => tool.type !== "templateRef")
    : tools;
  const conflictNames = conflictingToolNames(sourcesForConflict, targetSet.tools);
  let conflictChoice: CopyConflictChoice = "copy";
  if (conflictNames.length) {
    const conflictBody = el("div", "d-stack");
    conflictBody.append(
      v5Notice(
        "warn",
        t("toolChest.mgr.transfer.conflictMessage", {
          target: targetSet.name,
          names: conflictNames.join(", "),
        }),
      ),
    );
    if (action === "copy") {
      conflictBody.append(
        el(
          "p",
          "d-lead",
          t("toolChest.mgr.transfer.subtitleCopy", {
            set: sourceSet.name,
            home: homeLabel(sourceHome),
          }),
        ),
        el("p", "d-hint", t("toolChest.copyIndependent")),
      );
    } else {
      const vars = {
        target: targetSet.name,
        home: homeLabel(target.home),
        source: sourceSet.name,
      };
      conflictBody.append(
        el(
          "p",
          "d-lead",
          t(
            single
              ? "toolChest.mgr.transfer.noteMoveSingle"
              : "toolChest.mgr.transfer.noteMoveSameHome",
            vars,
          ),
        ),
      );
      if (target.home === "project") {
        conflictBody.append(el("p", "d-hint", t("toolChest.mgr.transfer.undoProject")));
      }
    }
    const choice = await openDlg({
      title: t("toolChest.conflictTitle", { target: targetSet.name }),
      icon: "warning",
      archetype: "form",
      className: "mgr-transfer-conflict-window",
      body: conflictBody,
      actions: [
        { label: t("toolChest.conflictSkip"), value: "skip", ghost: true },
        { label: t("toolChest.conflictReplace"), value: "replace" },
        { label: t("toolChest.conflictCopy"), value: "copy", primary: true },
      ],
    });
    if (choice === null || choice === "__cancel__") return false;
    conflictChoice = choice === "replace" ? "replace" : choice === "skip" ? "skip" : "copy";
  }
  const request = {
    fromHome: sourceHome,
    fromSetId: sourceSetId,
    toolIds: tools.map((tool) => tool.id),
    toHome: target.home,
    toSetId: target.setId,
    groupId: null,
    conflictChoice,
  };
  const outcome = action === "copy" ? copyToolsForHome(request) : transferToolsForHome(request);
  const targetName = targetSet.name;
  if (action === "copy" && outcome.copied > 0) {
    toast(
      tools.length === 1
        ? t("toolChest.mgr.toast.toolCopied", { name: tools[0].name, set: targetName })
        : t("toolChest.mgr.toast.toolsCopied", { count: outcome.copied, set: targetName }),
      "success",
    );
  } else if (action === "move" && outcome.moved > 0) {
    toast(
      tools.length === 1
        ? t("toolChest.mgr.toast.toolMoved", { name: tools[0].name, set: targetName })
        : t("toolChest.mgr.toast.toolsMoved", { count: outcome.moved, set: targetName }),
      "success",
    );
  }
  if (outcome.conflictsSkipped) {
    toast(
      t("toolChest.mgr.transfer.conflictsSkipped", { count: outcome.conflictsSkipped }),
      "info",
    );
  }
  if (outcome.skipped) {
    toast(t("toolChest.templateRefsSkipped", { count: outcome.skipped }), "info");
  }
  options.onDone?.();
  return action === "copy" ? outcome.copied > 0 : outcome.moved > 0;
}
