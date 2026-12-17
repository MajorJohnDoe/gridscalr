import { DEFAULT_TOOL_SET_ICON } from "../../../model/toolChest";
import type { ToolSet } from "../../../model/types";

/**
 * Pure set helpers: creation defaults and display ordering. Mutations of a
 * project's sets live in `apply.ts`; local-library mutations reuse the same
 * functions on a plain sets array.
 */

export interface NewToolSetInput {
  id: string;
  name: string;
  icon?: string;
  color?: string;
  tags?: string[];
  description?: string;
  now: string;
}

export function createToolSet(input: NewToolSetInput, existingCount = 0): ToolSet {
  return {
    id: input.id,
    name: input.name.trim(),
    icon: input.icon ?? DEFAULT_TOOL_SET_ICON,
    ...(input.color ? { color: input.color } : {}),
    tags: [...(input.tags ?? [])],
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    favorite: false,
    order: existingCount,
    revision: 1,
    updatedAt: input.now,
    tools: [],
  };
}

/** Sets in rail order; the stored array order breaks ties deterministically. */
export function orderedSets(sets: readonly ToolSet[]): ToolSet[] {
  return sets
    .map((set, index) => ({ set, index }))
    .sort((a, b) => a.set.order - b.set.order || a.index - b.index)
    .map((entry) => entry.set);
}

/** First free `Name`, `Name (2)`, … — the deterministic conflict suffix. */
export function freeSetName(name: string, taken: ReadonlySet<string>): string {
  const lower = new Set([...taken].map((entry) => entry.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  let suffix = 2;
  while (lower.has(`${name} (${suffix})`.toLowerCase())) suffix += 1;
  return `${name} (${suffix})`;
}

/** Moves one set by `step` positions inside its ordered list; returns the new order. */
export function moveSetOrder(sets: readonly ToolSet[], setId: string, step: number): ToolSet[] {
  const ordered = orderedSets(sets);
  const index = ordered.findIndex((set) => set.id === setId);
  if (index < 0) return sets.map((set) => ({ ...set }));
  const target = Math.max(0, Math.min(ordered.length - 1, index + step));
  if (target === index) return sets.map((set) => ({ ...set }));
  const [moved] = ordered.splice(index, 1);
  ordered.splice(target, 0, moved);
  return ordered.map((set, order) => ({ ...set, order }));
}

/** Normalizes stored order fields to 0..n-1 after a structural change. */
export function compactSetOrder(sets: readonly ToolSet[]): ToolSet[] {
  return orderedSets(sets).map((set, order) => (set.order === order ? set : { ...set, order }));
}
