/**
 * Host seam between the Tool Chest controller and the shell's dock layout.
 * The sidebar owns the DOM layout and imports the feature surface; calling
 * back through this binding keeps the feature from importing the sidebar
 * (which would create a runtime import cycle).
 */

export interface ToolChestUiHost {
  isSidebarCollapsed: () => boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
}

let host: ToolChestUiHost | null = null;

export function bindToolChestUiHost(next: ToolChestUiHost): void {
  host = next;
}

export function toolChestSidebarCollapsed(): boolean {
  return host?.isSidebarCollapsed() ?? false;
}

export function setToolChestSidebarCollapsed(collapsed: boolean): void {
  host?.setSidebarCollapsed(collapsed);
}
