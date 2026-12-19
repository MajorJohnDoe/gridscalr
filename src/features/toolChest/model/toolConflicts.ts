import type { ToolChestTool } from "../../../model/types";

/**
 * Pure tool name-conflict rules shared by the transfer dialog and the tool
 * transfer mutations. A conflict is a case-insensitive name match against the
 * tools already in the target set; the choices reuse `copyPlan`'s vocabulary
 * (create a numbered copy, replace the existing tool, or skip).
 */

export function toolNameKey(name: string): string {
  return name.trim().toLowerCase();
}

export function freeToolNameIn(tools: readonly ToolChestTool[], name: string): string {
  const taken = new Set(tools.map((tool) => toolNameKey(tool.name)));
  if (!taken.has(toolNameKey(name))) return name;
  let suffix = 2;
  while (taken.has(toolNameKey(`${name} (${suffix})`))) suffix += 1;
  return `${name} (${suffix})`;
}

export function findToolByName(
  tools: readonly ToolChestTool[],
  name: string,
): ToolChestTool | undefined {
  const key = toolNameKey(name);
  return tools.find((tool) => toolNameKey(tool.name) === key);
}

/** Source names that already exist in the target set, first spelling wins. */
export function conflictingToolNames(
  sources: readonly Pick<ToolChestTool, "name">[],
  targetTools: readonly Pick<ToolChestTool, "name">[],
): string[] {
  const taken = new Set(targetTools.map((tool) => toolNameKey(tool.name)));
  const seen = new Set<string>();
  const names: string[] = [];
  for (const source of sources) {
    const key = toolNameKey(source.name);
    if (!taken.has(key) || seen.has(key)) continue;
    seen.add(key);
    names.push(source.name);
  }
  return names;
}
