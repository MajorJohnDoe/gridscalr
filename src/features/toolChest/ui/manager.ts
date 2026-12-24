import { t } from "../../../i18n";
import { el } from "../../../ui/dom";
import { openDlg } from "../../dialogHost";
import { importSetAction } from "./manager/actions";
import { mountManager, type ToolChestManager } from "./manager/screen";
export { copySetWithConflictChoice } from "./setTransfer";

/**
 * Manage Tool Chest workspace dialog entry point. The shared movable
 * non-modal V5 `.dlg` shell (ADR 0017 + docs/dialog-guidelines.md) hosts the
 * library, exchange, package, storage and help tabs; `ui/manager/` owns the
 * panes and controllers, and this file stays a thin entry point.
 */
export function openManagerDialog(): void {
  let manager: ToolChestManager | null = null;
  const body = el("div", "mgr-body");
  const tabs = el("nav", "dlg-tabs");
  void openDlg({
    title: t("toolChest.manager.title"),
    subtitle: t("toolChest.mgr.subtitle"),
    icon: "toolbox",
    archetype: "workspace",
    height: "workspace",
    className: "toolchest-manager-dialog",
    tabs,
    body,
    actions: [
      { label: t("toolChest.importSet"), value: "import", ghost: true },
      { label: t("common.close"), value: "close" },
    ],
    onAction: (value) => {
      if (value === "import") {
        if (manager) {
          const active = manager;
          void importSetAction(active).then(() => active.refresh());
        }
        return false;
      }
      return true;
    },
    onMount: (modal) => {
      modal.querySelector(".dlg-body")?.classList.add("flush");
      manager = mountManager(body, tabs);
    },
    onClose: () => {
      manager?.dispose();
      manager = null;
    },
  });
}

export { openManagerDialog as openToolChestManagerDialog };
