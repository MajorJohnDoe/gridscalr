/**
 * Host seam between the Tool Chest controller and the shell's dock layout.
 * The sidebar owns the DOM layout and imports the feature surface; calling
 * back through this binding keeps the feature from importing the sidebar
 * (which would create a runtime import cycle).
 */

export interface ToolChestUiHost {
  isSidebarCollapsed: () => boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  /** Opens the real project-package flow; absent in bare harnesses. */
  createProjectPackage?: () => void;
}

let host: Partial<ToolChestUiHost> = {};

/** Merges host capabilities so shell wiring can bind each seam once. */
export function bindToolChestUiHost(next: Partial<ToolChestUiHost>): void {
  host = { ...host, ...next };
}

export function toolChestSidebarCollapsed(): boolean {
  return host.isSidebarCollapsed?.() ?? false;
}

export function setToolChestSidebarCollapsed(collapsed: boolean): void {
  host.setSidebarCollapsed?.(collapsed);
}

export function toolChestCreateProjectPackage(): (() => void) | null {
  return host.createProjectPackage ?? null;
}
