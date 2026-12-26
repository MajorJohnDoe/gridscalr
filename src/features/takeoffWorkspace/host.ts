import { t } from "../../i18n";
import { createScheduleViewState, SCHEDULE_VIEW_MISSING_SPACE } from "../../model/scheduleView";
import type { PageId, PageSize } from "../../model/types";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
import type { TakeoffWorkspaceTargetInput } from "./model/navigation";
import type { TakeoffQuantityExportKind } from "./model/order";
import { takeoffWorkspaceReadiness, type TakeoffReadinessAction } from "./model/readiness";
import {
  setTakeoffWorkspaceRailSearch,
  setTakeoffWorkspaceScheduleView,
  type TakeoffWorkspaceSessionState,
} from "./model/session";
/**
 * Host callbacks the shell wiring supplies to the takeoff workspace plus the
 * controller-level readiness actions triggered from the shell; kept separate
 * from the controller so the controller file stays within its budget.
 */
export interface TakeoffWorkspaceHostActions {
  navigateToItem?: (pageId: PageId, layerId: string, itemId: string) => void;
  /** Opens the drawing's properties dock for an item (closes the workspace first). */
  openProperties?: (pageId: PageId, layerId: string, itemId: string) => void;
  goToPage?: (page: number) => void;
  pageSize?: (page: number) => PageSize | undefined;
  exportScheduleCsv?: (scheduleId: string) => void;
  importScheduleCsv?: (scheduleId: string) => void;
  exportQuantity?: (kind: TakeoffQuantityExportKind) => void;
  showTakeoffExcludedMarkups?: () => void;
  /** Optional: returns predictable focus to the drawing after goToPage closes. */
  focusDrawing?: () => void;
}
export interface TakeoffWorkspaceHost extends TakeoffWorkspaceHostActions {
  host: HTMLElement;
  /** Lets the shell show this top-level view and hide the drawing workspace. */
  onOpenChange?: (open: boolean) => void;
}
export interface ReadinessActionDeps {
  syncState: () => void;
  getState: () => TakeoffWorkspaceSessionState;
  setState: (state: TakeoffWorkspaceSessionState) => void;
  navigate: (target: TakeoffWorkspaceTargetInput) => void;
  focusRoomTextAction: () => boolean;
  goToDrawingPage: (page: number) => void;
}
export function runTakeoffReadinessAction(
  action: TakeoffReadinessAction,
  deps: ReadinessActionDeps,
): void {
  const project = store.project;
  if (!project) return;
  if (action === "missing-space") {
    const readiness = takeoffWorkspaceReadiness(project);
    if (readiness.areasMissingSpace.count === 0) {
      toast(t("takeoffWorkspace.readiness.missingSpaceAll"), "success");
      return;
    }
    const measurements = project.schedules.filter((entry) => entry.source === "measurements");
    const selected =
      measurements.find((entry) => entry.id === deps.getState().selectedScheduleId) ??
      measurements[0];
    if (!selected) {
      deps.syncState();
      deps.setState(setTakeoffWorkspaceRailSearch(deps.getState(), ""));
      deps.navigate({ view: "schedules" });
      toast(t("takeoffWorkspace.readiness.missingSpaceNoSchedule"), "info");
      return;
    }
    deps.syncState();
    const view = createScheduleViewState();
    view.filters.spaceId = SCHEDULE_VIEW_MISSING_SPACE;
    deps.setState(
      setTakeoffWorkspaceScheduleView(
        setTakeoffWorkspaceRailSearch(deps.getState(), ""),
        selected.id,
        view,
      ),
    );
    deps.navigate({ view: "schedules", focusId: selected.id, pulse: true });
    toast(t("takeoffWorkspace.readiness.missingSpaceFiltered", { name: selected.name }), "info");
    return;
  }
  if (action === "missing-area") {
    const first = takeoffWorkspaceReadiness(project).roomsMissingArea.rooms[0];
    if (!first) {
      toast(t("takeoffWorkspace.readiness.missingAreaAll"), "success");
      return;
    }
    deps.navigate({ view: "spaces", focusId: first.id });
    toast(t("takeoffWorkspace.readiness.missingAreaHint", { name: first.name }), "info");
    return;
  }
  if (action === "room-names") {
    const count = takeoffWorkspaceReadiness(project).roomNamesMissingSpace.count;
    if (count === 0) {
      toast(t("takeoffWorkspace.readiness.missingNamesAll"), "success");
      return;
    }
    deps.navigate({ view: "spaces" });
    deps.focusRoomTextAction();
    toast(t("takeoffWorkspace.readiness.missingNamesHint", { count }), "info");
    return;
  }
  const readiness = takeoffWorkspaceReadiness(project);
  const first = readiness.pageScale.pages[0];
  if (!first) {
    toast(t("takeoffWorkspace.readiness.pageScaleAll"), "success");
    return;
  }
  toast(
    t("takeoffWorkspace.readiness.pageScaleMissing", { count: readiness.pageScale.count }),
    "warning",
  );
  deps.goToDrawingPage(first.number);
}
