import type { ManagerContext } from "./context";
import { renderStoragePanel } from "../storagePanel";

/**
 * Storage tab in the workspace shell. The existing storage view already owns
 * local-library totals, per-set sizes, budget usage, the legacy/unavailable
 * state, unused-resource cleanup and thumbnail-cache cleanup; the manager
 * shell only hosts it in a tab panel.
 */
export function renderStorageTab(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const panel = document.createElement("div");
  panel.className = "mgr-secondary mgr-storage-tab";
  panel.setAttribute("role", "tabpanel");
  panel.id = "mgr-panel-storage";
  panel.setAttribute("aria-labelledby", "mgr-tab-storage");
  const content = document.createElement("div");
  content.className = "mgr-storage-content";
  panel.append(content);
  host.append(panel);
  renderStoragePanel(content, () => ctx.refresh());
}
