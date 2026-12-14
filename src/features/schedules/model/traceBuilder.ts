/**
 * The one trace seam: for a summary card, an order row/total or a schedule
 * table, which items were counted and which were not — and why. Exclusions
 * are classified with the exact predicates the sources use
 * (`itemIsVisible`, `isCountedInTakeoff`, `itemMatchesViewFilters` and
 * `quantityFilterMismatch`), in the precedence hidden > takeoff-excluded >
 * view filters > missing page scale > clamped deduction > missing card
 * source, so an item matching several reasons lands in the first group only.
 * The clamped group is the one exception: a subtract area whose deduction
 * was clamped to zero net still fed its row, so it stays in `included` and
 * is also named in the clamp group. Nothing here is stored or mutated. The
 * builder and shared types live here; order and card classification sit in
 * `traceOrder.ts` / `traceCard.ts` behind the `traceQuantity` entry point.
 */
import { itemLabel } from "../../../model/measure";
import type { QuantityFilters, QuantityRow, QuantityTypeTotal } from "../../../model/quantity";
import type {
  Layer,
  MarkupItem,
  Project,
  ScheduleDefinition,
  ScheduleFilter,
  SelectionRef,
  SummaryCardId,
} from "../../../model/types";
import { itemScale } from "../../../model/calibration";

export type TraceReason =
  "hidden" | "excluded" | "filtered" | "missingScale" | "clamped" | "missingSource";

const REASON_ORDER: Record<TraceReason, number> = {
  hidden: 0,
  excluded: 1,
  filtered: 2,
  missingScale: 3,
  clamped: 4,
  missingSource: 5,
};

export interface TraceExcludedGroup {
  reason: TraceReason;
  /** Selectable source refs; empty for space-level groups. */
  refs: SelectionRef[];
  /** Item ids, or space ids for a spaces/card source. */
  entityIds: string[];
  /** Up to three display names, for the examples line. */
  sampleNames: string[];
}

export interface TraceBreakdown {
  net: number;
  gross?: number;
  deduction?: number;
  wastePct?: number;
  wasteQuantity?: number;
  roundingStep?: number;
  order: number;
  unit: string;
}

export interface QuantityTraceResult {
  included: SelectionRef[];
  /** Item ids, or space ids for a spaces/card source. */
  includedEntityIds: string[];
  excluded: TraceExcludedGroup[];
  breakdown?: TraceBreakdown;
  /** True when a card's feeding role has no source object at all. */
  roleMissing: boolean;
  /** True when the source has no data at all (for example no rooms). */
  empty: boolean;
}

export type QuantityTraceContext =
  | { kind: "card"; cardId: SummaryCardId; filter?: ScheduleFilter }
  | { kind: "customCard"; cardId: string; filter?: ScheduleFilter }
  | { kind: "orderRow"; row: QuantityRow; filters: QuantityFilters }
  | { kind: "orderTotal"; total: QuantityTypeTotal; filters: QuantityFilters }
  | { kind: "orderAll"; filters: QuantityFilters }
  | {
      kind: "schedule";
      definition: ScheduleDefinition;
      extra?: ScheduleFilter;
    };

const SAMPLE_LIMIT = 3;
export const LENGTH_KINDS = new Set(["length", "radius", "diameter", "arc"]);

export class TraceBuilder {
  readonly included: SelectionRef[] = [];
  readonly includedEntityIds: string[] = [];
  private readonly groups = new Map<
    TraceReason,
    { refs: SelectionRef[]; entityIds: string[]; sampleNames: string[] }
  >();

  constructor(private readonly project: Project) {}

  ref(layer: Layer, item: MarkupItem): SelectionRef {
    return { layerId: layer.id, itemId: item.id };
  }

  include(layer: Layer, item: MarkupItem): void {
    this.included.push(this.ref(layer, item));
    this.includedEntityIds.push(item.id);
  }

  includeEntity(id: string): void {
    this.includedEntityIds.push(id);
  }

  exclude(reason: TraceReason, layer: Layer, item: MarkupItem): void {
    this.push(reason, this.ref(layer, item), item.id, itemLabel(item, this.project));
  }

  excludeEntity(reason: TraceReason, id: string, name: string): void {
    this.push(reason, null, id, name);
  }

  private push(
    reason: TraceReason,
    ref: SelectionRef | null,
    entityId: string,
    name: string,
  ): void {
    let group = this.groups.get(reason);
    if (!group) {
      group = { refs: [], entityIds: [], sampleNames: [] };
      this.groups.set(reason, group);
    }
    if (ref) group.refs.push(ref);
    if (entityId) group.entityIds.push(entityId);
    if (name && group.sampleNames.length < SAMPLE_LIMIT) group.sampleNames.push(name);
  }

  orderedGroups(): TraceExcludedGroup[] {
    return [...this.groups.entries()]
      .sort((a, b) => REASON_ORDER[a[0]] - REASON_ORDER[b[0]])
      .map(([reason, group]) => ({
        reason,
        refs: group.refs,
        entityIds: group.entityIds,
        sampleNames: group.sampleNames,
      }));
  }
}

/** Length/area items need a usable page scale before they contribute. */
export function hasScale(item: MarkupItem, project: Project): boolean {
  const scale = itemScale(item, project);
  return Boolean(scale && scale.pointsPerMeter > 0);
}

export function finish(
  builder: TraceBuilder,
  roleMissing: boolean,
  empty: boolean,
): QuantityTraceResult {
  return {
    included: builder.included,
    includedEntityIds: builder.includedEntityIds,
    excluded: builder.orderedGroups(),
    roleMissing,
    empty: empty || builder.includedEntityIds.length === 0,
  };
}
