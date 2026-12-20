import { t } from "../../../../i18n";
import { toast } from "../../../../ui/toast";
import { moveGroupBeforeForHome, moveSetBeforeForHome } from "../../groupActions";
import { copyToolsForHome, transferToolsForHome } from "../../managerActions";
import {
  canReorderGroup,
  canReorderSet,
  groupReorderBeforeId,
  planToolDrop,
  setReorderBeforeId,
  type DropTarget,
  type ManagerDragSource,
  type ToolDragSource,
} from "../../model/drag";
import { orderedGroups } from "../../model/groups";
import { orderedSets } from "../../model/set";
import type { ManagerContext } from "./context";
import { targetLabel, targetReadOnly, type DragState } from "./dragTargets";

/** Drag/drop outcome resolution: hints and the controller write plans. */

function sourceTools(ctx: ManagerContext, source: ToolDragSource) {
  const set = ctx.setsFor(source.fromHome).find((entry) => entry.id === source.fromSetId);
  if (!set) return [];
  const wanted = new Set(source.toolIds);
  return set.tools.filter((tool) => wanted.has(tool.id));
}

export function hintFor(ctx: ManagerContext, state: DragState, target: DropTarget): string | null {
  const source = state.source;
  if (source.kind === "tools") {
    if (target.kind === "surface") return null;
    const plan = planToolDrop(source, target);
    const label = targetLabel(ctx, target);
    return t(
      plan.action === "move" ? "toolChest.mgr.drop.hintMove" : "toolChest.mgr.drop.hintCopy",
      {
        target: label,
      },
    );
  }
  if (source.kind === "set") {
    if (!canReorderSet(source, target)) return null;
    const set = ctx.setsFor(source.home).find((entry) => entry.id === target.setId);
    return set ? t("toolChest.mgr.drop.hintMove", { target: set.name }) : null;
  }
  if (source.kind !== "group") return null;
  if (!canReorderGroup(source, target)) return null;
  const set = ctx.setsFor(source.home).find((entry) => entry.id === source.setId);
  const group =
    set && target.groupId
      ? (set.groups ?? []).find((entry) => entry.id === target.groupId)
      : undefined;
  return group ? t("toolChest.mgr.drop.hintMove", { target: group.name }) : null;
}

export function applyToolDrop(
  ctx: ManagerContext,
  source: ToolDragSource,
  target: DropTarget,
): boolean {
  if (targetReadOnly(ctx, target)) return false;
  const plan = planToolDrop(source, target);
  const tools = sourceTools(ctx, source);
  const sourceSet = ctx.setsFor(source.fromHome).find((entry) => entry.id === source.fromSetId);
  if (!tools.length || !sourceSet) return false;
  const beforeToolId = plan.beforeToolId;
  const request = {
    fromHome: source.fromHome,
    fromSetId: source.fromSetId,
    toolIds: source.toolIds,
    toHome: plan.toHome,
    toSetId: plan.toSetId,
    groupId: plan.groupId,
    beforeToolId,
  };
  const targetSet = ctx.setsFor(plan.toHome).find((entry) => entry.id === plan.toSetId);
  if (!targetSet) return false;
  if (plan.action === "copy") {
    const outcome = copyToolsForHome(request);
    if (outcome.skipped) {
      toast(t("toolChest.templateRefsSkipped", { count: outcome.skipped }), "info");
    }
    if (outcome.copied <= 0) return false;
    toast(
      outcome.copied === 1
        ? t("toolChest.mgr.toast.toolCopied", { name: tools[0].name, set: targetSet.name })
        : t("toolChest.mgr.toast.toolsCopied", {
            count: outcome.copied,
            set: targetSet.name,
          }),
      "success",
    );
    ctx.state.selectedToolIds.clear();
    ctx.state.anchorToolId = null;
    ctx.state.leadToolId = null;
    ctx.refresh();
    return true;
  }
  const oldGroups = tools.map((tool) => tool.groupId ?? null);
  const outcome = transferToolsForHome(request);
  if (outcome.skipped) {
    toast(t("toolChest.templateRefsSkipped", { count: outcome.skipped }), "info");
  }
  if (outcome.moved <= 0) return false;
  const sameSet = source.fromSetId === plan.toSetId && source.fromHome === plan.toHome;
  const groupChanged = tools.some((_tool, index) => oldGroups[index] !== (plan.groupId ?? null));
  if (!sameSet) {
    toast(
      outcome.moved === 1
        ? t("toolChest.mgr.toast.toolMoved", { name: tools[0].name, set: targetSet.name })
        : t("toolChest.mgr.toast.toolsMoved", {
            count: outcome.moved,
            set: targetSet.name,
          }),
      "success",
    );
    ctx.state.selectedToolIds.clear();
    ctx.state.anchorToolId = null;
    ctx.state.leadToolId = null;
  } else if (groupChanged) {
    const groupName = plan.groupId
      ? ((targetSet.groups ?? []).find((group) => group.id === plan.groupId)?.name ?? "")
      : t("toolChest.mgr.ungrouped");
    if (plan.groupId) {
      toast(
        tools.length === 1
          ? t("toolChest.mgr.toast.assignedOne", { name: tools[0].name, group: groupName })
          : t("toolChest.mgr.toast.assignedMany", {
              count: tools.length,
              group: groupName,
            }),
        "info",
      );
    } else {
      toast(
        tools.length === 1
          ? t("toolChest.mgr.toast.assignedUngroupedOne", { name: tools[0].name })
          : t("toolChest.mgr.toast.assignedUngroupedMany", { count: tools.length }),
        "info",
      );
    }
  }
  ctx.refresh();
  return true;
}

export function applySetDrop(
  ctx: ManagerContext,
  source: ManagerDragSource,
  target: DropTarget,
  event: DragEvent,
): boolean {
  if (source.kind === "set") {
    if (targetReadOnly(ctx, target) || !canReorderSet(source, target)) return false;
    const orderedIds = orderedSets(ctx.setsFor(source.home)).map((set) => set.id);
    const row = (event.target as Element | null)?.closest<HTMLElement>("[data-drop-set-id]");
    const rect = row?.getBoundingClientRect();
    const after = rect ? event.clientY > rect.top + rect.height / 2 : false;
    const beforeId = setReorderBeforeId(source.setId, target.setId, orderedIds, after);
    if (!moveSetBeforeForHome(source.home, source.setId, beforeId)) return false;
    ctx.refresh();
    return true;
  }
  if (source.kind === "group") {
    if (targetReadOnly(ctx, target) || !canReorderGroup(source, target)) return false;
    const set = ctx.setsFor(source.home).find((entry) => entry.id === source.setId);
    if (!set) return false;
    const orderedIds = orderedGroups(set.groups).map((group) => group.id);
    const heading = (event.target as Element | null)?.closest<HTMLElement>("[data-drop-group-id]");
    const rect = heading?.getBoundingClientRect();
    const after = rect ? event.clientY > rect.top + rect.height / 2 : false;
    const beforeId = groupReorderBeforeId(source.groupId, target.groupId ?? "", orderedIds, after);
    if (!moveGroupBeforeForHome(source.home, source.setId, source.groupId, beforeId)) {
      return false;
    }
    ctx.refresh();
    return true;
  }
  return false;
}
