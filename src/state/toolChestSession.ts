/**
 * Session-only pointer to the active Tool Chest own set. The Tool Chest panel
 * owns the selection; the save-as-template dialog reads it to preselect the
 * compatible set without importing the Tool Chest feature (which would create
 * a runtime feature cycle).
 */
export interface ToolChestActiveSet {
  source: "project" | "local";
  setId: string;
}

let activeSet: ToolChestActiveSet | null = null;

export function getToolChestActiveSet(): ToolChestActiveSet | null {
  return activeSet ? { ...activeSet } : null;
}

export function setToolChestActiveSet(value: ToolChestActiveSet | null): void {
  activeSet = value ? { ...value } : null;
}
