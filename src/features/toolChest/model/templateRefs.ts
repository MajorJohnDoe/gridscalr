import type { TakeoffTemplate, ToolTemplateRef } from "../../../model/types";
import type { ToolChestSource } from "./sourceFilter";

/**
 * Takeoff-template references inside user sets (ADR 0018): a reference stores
 * only the template id and its owner — never a snapshot. Mängdmallar reads
 * the existing schema 29 storage (project templates, local library, factory
 * templates) directly; this module only answers "does this reference
 * resolve in this home, and to which template?".
 */

export interface ResolvedTemplateRef {
  ref: ToolTemplateRef;
  template: TakeoffTemplate | null;
}

export function resolveTemplateRef(
  ref: ToolTemplateRef,
  options: {
    home: ToolChestSource;
    projectTemplates: readonly TakeoffTemplate[];
    localTemplates: readonly TakeoffTemplate[];
    factoryTemplates: readonly TakeoffTemplate[];
  },
): ResolvedTemplateRef {
  const find = (list: readonly TakeoffTemplate[]) =>
    list.find((entry) => entry.id === ref.templateId) ?? null;
  let template: TakeoffTemplate | null = null;
  if (ref.owner === "factory") {
    template = find(options.factoryTemplates);
  } else if (ref.owner === "project" && options.home === "project") {
    template = find(options.projectTemplates);
  } else if (ref.owner === "local" && options.home === "local") {
    template = find(options.localTemplates);
  }
  return { ref, template };
}

export function templateRefResolves(resolved: ResolvedTemplateRef): boolean {
  return resolved.template !== null;
}
