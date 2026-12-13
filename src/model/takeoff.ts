import type { MarkupItem } from "./types";

/**
 * The single takeoff-inclusion predicate (schema 29).
 *
 * This is the one seam every quantity derivation goes through: item
 * quantities, order quantities, schedule measurement/count rows, the summary
 * cards and derived space areas. Exclusion is not visibility and not locking:
 * an excluded item still renders, hit-tests and exports as drawing content,
 * and hidden/locked rules keep their existing meaning. Only quantity
 * derivation skips it. Consumers call this predicate; they never test
 * `excludedFromTakeoff` directly, so the rule lives in exactly one place.
 */
export function isCountedInTakeoff(item: Pick<MarkupItem, "excludedFromTakeoff">): boolean {
  return item.excludedFromTakeoff !== true;
}
