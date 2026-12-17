import { t } from "../../../i18n";
import { formatBytes } from "../../../io/platform";
import type { ToolSet } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { showModal } from "../../../ui/dialogs";
import { toast } from "../../../ui/toast";
import { copySetPlan, findCopyConflict, type CopyConflictChoice } from "../model/copyPlan";
import type { ToolChestSource } from "../model/sourceFilter";
import { toolSetApproxBytes, toolSetForExport } from "../io/toolsFile";
import { exportSetFlow, importSetFlow } from "../flows";
import {
  copySetToHome,
  deleteSetForHome,
  duplicateSetForHome,
  getLocalToolSets,
  getProjectToolSets,
  nowIso,
  updateSetForHome,
} from "../state";
import { openSetEditorDialog, confirmDeleteSet } from "./setEditor";
import {
  initializeLocalLibrary,
  loadLocalToolSetsWithReport,
  TOOL_CHEST_LIBRARY_LIMIT,
} from "../io/localLibrary";
import { renderStoragePanel } from "./storagePanel";

/**
 * Manage Tool Chest dialog (the panel gear): local and project set lists
 * with edit/duplicate/copy/export/delete, the import & export tab and the
 * package opt-in tab. Cross-home copies always create an independent
 * snapshot with a new id and `copiedFrom`; conflicts inside the target home
 * are resolved explicitly (copy with suffix / replace / skip).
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
  const body = el("div", "form-stack");
  if (conflict) {
    body.append(
      el(
        "p",
        "modal-message",
        t("toolChest.conflictMessage", { name: source.name, target: targetLabel }),
      ),
    );
  } else {
    body.append(el("p", "modal-message", t("toolChest.copyCreated", { source: sourceLabel })));
  }
  body.append(el("p", "modal-message", t("toolChest.copyIndependent")));
  if (preview.skippedTemplateRefs > 0) {
    body.append(
      el(
        "p",
        "modal-message",
        t("toolChest.templateRefsSkipped", { count: preview.skippedTemplateRefs }),
      ),
    );
  }
  let choice: CopyConflictChoice = "copy";
  if (conflict) {
    const result = await showModal({
      title: t("toolChest.conflictTitle", { target: targetLabel }),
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
    const result = await showModal({
      title: fromHome === "project" ? t("toolChest.copyToLocal") : t("toolChest.copyToProject"),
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

function homeLabel(home: ToolChestSource): string {
  return t(home === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

export function openManagerDialog(): void {
  void initializeLocalLibrary();
  let tab: "local" | "project" | "exchange" | "package" | "storage" = "local";
  const body = el("div", "form-stack toolchest-manager");
  const tabs = el("div", "toolchest-manager-tabs");
  const content = el("div", "toolchest-manager-content");

  const render = () => {
    for (const btn of tabs.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    content.replaceChildren();
    if (tab === "exchange") renderExchange(content);
    else if (tab === "package") renderPackage(content);
    else if (tab === "storage") renderStoragePanel(content, render);
    else renderHome(content, tab);
  };

  const renderHome = (host: HTMLElement, home: ToolChestSource) => {
    const report = home === "local" ? loadLocalToolSetsWithReport() : null;
    const sets = home === "project" ? getProjectToolSets() : (report?.sets ?? getLocalToolSets());
    host.append(el("p", "modal-message", t("toolChest.manageHint")));
    if (report && report.dropped > 0) {
      host.append(
        el(
          "p",
          "modal-message toolchest-warning",
          t("toolChest.localTruncated", {
            count: report.dropped,
            limit: TOOL_CHEST_LIBRARY_LIMIT,
          }),
        ),
      );
    }
    if (home === "project" && store.readOnly) {
      host.append(el("p", "modal-message", t("toolChest.viewOnly")));
    }
    if (!sets.length) {
      host.append(
        el(
          "p",
          "modal-message",
          t(home === "local" ? "toolChest.noLocalLibrary" : "toolChest.noSets"),
        ),
      );
      return;
    }
    const list = el("div", "toolchest-manager-list");
    for (const set of sets) {
      const row = el("div", "toolchest-manager-row");
      const title = el("div", "toolchest-manager-set");
      title.innerHTML = icon(set.icon, 16);
      title.append(
        el("strong", "", set.name),
        el(
          "span",
          "settings-badge",
          t("toolChest.packageSetLine", {
            name: "",
            count: t("toolChest.toolCount", { count: set.tools.length }),
            size: formatBytes(toolSetApproxBytes(set)),
          }).replace(/^ · /, ""),
        ),
      );
      const actions = el("div", "toolchest-manager-actions");
      const mk = (label: string, run: () => void | Promise<void>, disabled = false) => {
        const btn = el("button", "btn btn-small btn-ghost", label) as HTMLButtonElement;
        btn.type = "button";
        btn.disabled = disabled;
        btn.addEventListener("click", () => void run());
        return btn;
      };
      const readOnly = home === "project" && store.readOnly;
      actions.append(
        mk(
          t("toolChest.setEdit"),
          async () => {
            const edited = await openSetEditorDialog({ set, home, canChooseHome: false });
            if (edited) {
              updateSetForHome(home, set.id, edited);
              render();
            }
          },
          readOnly,
        ),
        mk(
          t("toolChest.setDuplicate"),
          () => {
            duplicateSetForHome(home, set.id);
            render();
          },
          readOnly,
        ),
        mk(
          home === "project" ? t("toolChest.copyToLocal") : t("toolChest.copyToProject"),
          async () => {
            await copySetWithConflictChoice(home, set.id, home === "project" ? "local" : "project");
            render();
          },
          home === "project" ? readOnly : !store.project || store.readOnly,
        ),
        mk(t("toolChest.exportSet"), async () => {
          await exportSetFlow(home, set.id);
        }),
        mk(
          t("toolChest.setDelete"),
          async () => {
            if (await confirmDeleteSet(set, homeLabel(home))) {
              deleteSetForHome(home, set.id);
              render();
            }
          },
          readOnly,
        ),
      );
      row.append(title, actions);
      list.append(row);
    }
    host.append(list);
  };

  const renderExchange = (host: HTMLElement) => {
    host.append(el("p", "modal-message", t("toolChest.manager.subtitle")));
    const importBtn = el("button", "btn btn-small", t("toolChest.importSet")) as HTMLButtonElement;
    importBtn.type = "button";
    importBtn.addEventListener("click", () => {
      void importSetFlow().then(() => render());
    });
    const note = el("p", "settings-note", t("toolChest.templateRefsSkipped", { count: 0 }));
    note.hidden = true;
    host.append(importBtn, note);
  };

  const renderPackage = (host: HTMLElement) => {
    host.append(el("p", "modal-message", t("toolChest.manager.packageNote")));
    const local = getLocalToolSets();
    if (!local.length) {
      host.append(el("p", "modal-message", t("toolChest.noLocalLibrary")));
      return;
    }
    const list = el("div", "toolchest-manager-list");
    for (const set of local) {
      const summary = toolSetForExport(set);
      const row = el("div", "toolchest-manager-row");
      row.append(
        el(
          "span",
          "",
          t("toolChest.packageSetLine", {
            name: set.name,
            count: t("toolChest.toolCount", { count: summary.toolCount }),
            size: formatBytes(toolSetApproxBytes(summary.set)),
          }),
        ),
      );
      if (summary.skippedTemplateRefs > 0) {
        row.append(
          el(
            "p",
            "settings-note",
            t("toolChest.templateRefsSkipped", { count: summary.skippedTemplateRefs }),
          ),
        );
      }
      list.append(row);
    }
    host.append(list);
  };

  for (const value of ["local", "project", "exchange", "package", "storage"] as const) {
    const btn = el("button", "btn btn-small btn-ghost") as HTMLButtonElement;
    btn.type = "button";
    btn.dataset.tab = value;
    btn.textContent = t(
      value === "local"
        ? "toolChest.manager.localTab"
        : value === "project"
          ? "toolChest.manager.projectTab"
          : value === "exchange"
            ? "toolChest.manager.exchangeTab"
            : value === "package"
              ? "toolChest.manager.packageTab"
              : "toolChest.manager.storageTab",
    );
    btn.addEventListener("click", () => {
      tab = value;
      render();
    });
    tabs.append(btn);
  }

  body.append(tabs, content);
  render();

  void showModal({
    title: t("toolChest.manager.title"),
    subtitle: t("toolChest.manager.subtitle"),
    body,
    wide: true,
    actions: [{ label: t("common.close"), value: "close", primary: true }],
  });
}

export { openManagerDialog as openToolChestManagerDialog };
