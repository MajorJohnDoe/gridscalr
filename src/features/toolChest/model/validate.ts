import { TOOL_SET_COLORS, TOOL_SET_ICONS, isToolMode, isToolType } from "../../../model/toolChest";
import type { ToolSet } from "../../../model/types";

/**
 * Validation for sets held outside a project (the local library and
 * `.gridscalr-tools` files). Project sets are validated by
 * `src/model/schema30Integrity.ts`; this mirrors its codes without a
 * project to resolve references against. Normalization (`io/projectFile/
 * toolChest.ts`) already repairs ids/icons/colours on load — this check is
 * for data built in memory before a write.
 */
export function validateToolSets(sets: readonly ToolSet[]): string[] {
  const codes: string[] = [];
  const setIds = new Set<string>();
  for (const set of sets) {
    if (!set || typeof set.id !== "string" || !set.id) continue;
    if (setIds.has(set.id)) codes.push("duplicateToolSetId");
    else setIds.add(set.id);
    if (!set.name?.trim()) codes.push("missingToolSetName");
    if (!TOOL_SET_ICONS.includes(set.icon)) codes.push("invalidToolSetIcon");
    if (set.color !== undefined && !TOOL_SET_COLORS.includes(set.color)) {
      codes.push("invalidToolSetColor");
    }
    const toolIds = new Set<string>();
    for (const tool of set.tools ?? []) {
      if (!tool || typeof tool.id !== "string" || !tool.id) continue;
      if (toolIds.has(tool.id)) codes.push("duplicateToolId");
      else toolIds.add(tool.id);
      if (!isToolType(tool.type)) codes.push("invalidToolType");
      if (!isToolMode(tool.mode)) codes.push("invalidToolMode");
      if (!tool.name?.trim()) codes.push("missingToolName");
      if (tool.type === "templateRef" && !tool.templateRef?.templateId) {
        codes.push("invalidToolTemplateRef");
      }
    }
  }
  return codes;
}
