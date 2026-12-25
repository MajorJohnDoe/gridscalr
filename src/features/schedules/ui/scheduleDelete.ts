import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { revalidateTargetNow } from "../../../ui/dialogs";
import { deleteSchedule } from "../model";
import { deletePlacementsForSchedule, placementCount } from "../placement";

/**
 * Shared schedule deletion action for the builder, the Takeoff settings hub
 * and the workspace Mängdscheman host. The target is revalidated by stable id
 * first, then every placement and the schedule are removed in one store
 * mutation so one undo restores both.
 */
export interface DeleteScheduleOutcome {
  removed: boolean;
  blocked: boolean;
  problem: string | null;
}

export function scheduleDeleteMessage(name: string, placements: number): string {
  return placements > 0
    ? t("schedules.builder.deleteMessageWithPlacements", { name, count: placements })
    : t("schedules.builder.deleteMessage", { name });
}

export function deleteScheduleWithPlacements(
  scheduleId: string,
  name: string,
): DeleteScheduleOutcome {
  const problem = revalidateTargetNow({
    kind: "schedule",
    id: scheduleId,
    name,
    resolve: () =>
      store.project?.schedules.some((entry) => entry.id === scheduleId) ? scheduleId : null,
  });
  if (problem) return { removed: false, blocked: false, problem };
  let removed = false;
  let blocked = false;
  store.mutate((current) => {
    if (placementCount(current, scheduleId) > 0) {
      deletePlacementsForSchedule(current, scheduleId);
    }
    const result = deleteSchedule(current, scheduleId);
    removed = result.removed;
    blocked = result.problems.some((entry) => entry.code === "inUse");
  }, "change");
  if (blocked) return { removed: false, blocked: true, problem: null };
  return { removed, blocked: false, problem: null };
}
