import type { Project } from "../../../model/types";
import { traceCard, traceCustomCard, groupsForSchedule } from "./traceCard";
import { finish, type QuantityTraceContext, type QuantityTraceResult } from "./traceBuilder";
import { addClampGroup, rowBreakdown, totalBreakdown, traceOrder } from "./traceOrder";

export type {
  QuantityTraceContext,
  QuantityTraceResult,
  TraceBreakdown,
  TraceExcludedGroup,
  TraceReason,
} from "./traceBuilder";

/** Trace one card, order quantity or schedule table to its sources. */
export function traceQuantity(
  project: Project,
  context: QuantityTraceContext,
): QuantityTraceResult {
  switch (context.kind) {
    case "card":
      return traceCard(project, context.cardId, context.filter);
    case "customCard":
      return traceCustomCard(project, context.cardId, context.filter);
    case "schedule":
      return groupsForSchedule(project, context.definition, context.extra);
    case "orderRow": {
      const { builder, includedSubtract } = traceOrder(
        project,
        {
          types: [context.row.type],
          categoryId: context.row.categoryId,
          room: context.row.room,
          countTypeId: context.row.type === "count" ? (context.row.countTypeId ?? "") : undefined,
        },
        context.filters,
      );
      addClampGroup(builder, includedSubtract, context.row.clamped);
      return { ...finish(builder, false, false), breakdown: rowBreakdown(context.row) };
    }
    case "orderTotal": {
      const { builder, includedSubtract } = traceOrder(
        project,
        { types: [context.total.type] },
        context.filters,
      );
      addClampGroup(builder, includedSubtract, context.total.clamped);
      return { ...finish(builder, false, false), breakdown: totalBreakdown(context.total) };
    }
    case "orderAll": {
      const { builder } = traceOrder(project, { types: null }, context.filters);
      return finish(builder, false, false);
    }
  }
}
