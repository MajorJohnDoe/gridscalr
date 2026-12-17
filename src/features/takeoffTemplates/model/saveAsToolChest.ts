import type { ToolSet, ToolTemplateRef } from "../../../model/types";
import type { TakeoffTemplateDestination } from "./saveAsPlan";

/**
 * Save-as-template → Tool Chest compatibility. A saved template can become a
 * reference tile in a user set only when the reference owner matches the
 * destination the template is saved to: project sets hold project-owner
 * references, computer sets hold local-owner references, and saving to the
 * library only never offers a project set.
 */
export type ToolChestTargetSource = "project" | "local";

export interface ToolChestTarget {
  source: ToolChestTargetSource;
  setId: string;
  setName: string;
  /** Template owner the reference must use in this set. */
  owner: ToolChestTargetSource;
}

export function toolChestTargetKey(target: Pick<ToolChestTarget, "source" | "setId">): string {
  return `${target.source}:${target.setId}`;
}

export function compatibleToolChestTargets(
  destination: TakeoffTemplateDestination,
  projectSets: readonly ToolSet[],
  localSets: readonly ToolSet[],
): ToolChestTarget[] {
  const targets: ToolChestTarget[] = [];
  if (destination !== "library") {
    for (const set of projectSets) {
      targets.push({ source: "project", setId: set.id, setName: set.name, owner: "project" });
    }
  }
  if (destination !== "project") {
    for (const set of localSets) {
      targets.push({ source: "local", setId: set.id, setName: set.name, owner: "local" });
    }
  }
  return targets;
}

export function defaultToolChestTarget(
  targets: readonly ToolChestTarget[],
  activeSet: { source: string; setId: string } | null,
): ToolChestTarget | null {
  if (!targets.length) return null;
  if (activeSet) {
    const active = targets.find(
      (target) => target.source === activeSet.source && target.setId === activeSet.setId,
    );
    if (active) return active;
  }
  return targets[0] ?? null;
}

export function toolChestTargetFromKey(
  targets: readonly ToolChestTarget[],
  key: string,
): ToolChestTarget | null {
  return targets.find((target) => toolChestTargetKey(target) === key) ?? null;
}

export function toolTemplateRefForTarget(
  target: ToolChestTarget,
  templateId: string,
): ToolTemplateRef {
  return { owner: target.owner, templateId };
}
