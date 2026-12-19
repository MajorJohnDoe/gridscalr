import { hasClipboard } from "../model/clipboard";
import { setItemsStatus } from "../model/commands";
import {
  isMeasurementKind,
  itemIsVisible,
  layerLockedOnPage,
  layerVisibleOnPage,
  moveTargetLayers,
} from "../model/layers";
import { buildLayerHierarchy } from "../model/layerHierarchy";
import { resolveSelection, selectionKind } from "../model/selection";
import { INSPECTION_STATUSES, inspectionStatusLabel } from "../model/symbols";
import type { InspectionStatus, Point } from "../model/types";
import { store } from "../state/store";
import { textDialog } from "./dialogs";
import type { PanelActions } from "./panels";
import type { PopoverItem } from "./popover";
import { showPopoverAt } from "./popover";
import { findRailCrossing, isWireKind } from "../features/railConnections";
import {
  CONTINUATION_HIT_TOLERANCE_PX,
  canContinuePolyline,
  nearestContinuableEndpoint,
} from "../features/lineContinuation";
import {
  cachedSchedule,
  continuePlacement,
  findSchedule,
  layoutForItem,
  openRowRangeDialog,
  openScheduleBuilder,
  placementMeasure,
  type PlacementResult,
} from "../features/schedules";
import { t } from "../i18n";
import { takeoffSubmenuItem } from "./selectionMenuTakeoff";
import {
  openSaveToolDialog,
  itemIsRawSvgAsset,
  itemIsSvgAsset,
  refreshDynamicValues,
  selectionHasDynamicText,
} from "../features/toolChest";

/** Canvas entry point that forwards the click's page point with the menu. */
export function showCanvasSelectionMenu(
  position: { page: Point; clientX: number; clientY: number },
  actions: PanelActions,
): void {
  showSelectionMenuAt(position.clientX, position.clientY, actions, position.page);
}

/** Context menu for the current selection, shared by the canvas and the panels. */
export function showSelectionMenuAt(
  x: number,
  y: number,
  actions: PanelActions,
  pagePoint?: Point,
): void {
  const project = store.project;
  if (!project) return;
  const refs = store.ui.selection;
  const resolved = resolveSelection(project, refs);
  if (store.readOnly) {
    const readOnlyItems: PopoverItem[] = [];
    if (resolved.length) {
      readOnlyItems.push({
        label: t("menu.edit.copy"),
        icon: "copy",
        action: actions.copySelection,
      });
    }
    if (resolved.length > 1) {
      readOnlyItems.push({
        label: t("toolChest.saveSelectionAsTool"),
        icon: "toolbox",
        action: () => {
          void openSaveToolDialog().then((saved) => {
            if (saved) actions.refresh();
          });
        },
      });
    }
    showPopoverAt(x, y, [
      ...readOnlyItems,
      ...(readOnlyItems.length ? [{ separator: true }] : []),
      { label: t("viewOnly.disabled"), icon: "info", disabled: true },
    ]);
    return;
  }
  const kind = selectionKind(project, refs);
  const anyVisible = resolved.some((entry) => itemIsVisible(entry.item, entry.layer));
  const canShow = resolved.some((entry) => layerVisibleOnPage(entry.layer, entry.item.pageId));
  const anyUnlocked = resolved.some((entry) => !entry.locked);
  const canUnlock = resolved.some((entry) => !layerLockedOnPage(entry.layer, entry.item.pageId));
  const items: PopoverItem[] = [];

  if (!resolved.length) {
    items.push({
      label: t("menu.edit.paste"),
      icon: "copy",
      disabled: !hasClipboard(project),
      action: actions.pasteSelection,
    });
    showPopoverAt(x, y, items);
    return;
  }

  const editableText =
    resolved.length === 1 &&
    (resolved[0].item.kind === "text" ||
      resolved[0].item.kind === "cloud" ||
      resolved[0].item.kind === "callout" ||
      resolved[0].item.kind === "stamp" ||
      resolved[0].item.kind === "delta") &&
    !resolved[0].locked;

  items.push(
    { label: t("menu.edit.copy"), icon: "copy", action: actions.copySelection },
    { label: t("menu.edit.cut"), icon: "trash", action: actions.cutSelection },
    { label: t("menu.edit.duplicate"), icon: "copy", action: actions.duplicateSelection },
  );
  if (editableText) {
    items.push({ label: t("selection.editText"), icon: "text", action: actions.editSelectedText });
  }
  if (resolved.length === 1) {
    items.push({
      label: t(
        itemIsRawSvgAsset(project, resolved[0].item)
          ? "toolChest.saveRawSvgAsTool"
          : itemIsSvgAsset(project, resolved[0].item)
            ? "toolChest.saveSvgAsTool"
            : resolved[0].item.kind === "image"
              ? "toolChest.saveImageAsTool"
              : "toolChest.saveAsTool",
      ),
      icon: "toolbox",
      action: () => {
        void openSaveToolDialog().then((saved) => {
          if (saved) actions.refresh();
        });
      },
    });
    const dynamic = resolved[0].locked ? null : selectionHasDynamicText();
    if (dynamic) {
      items.push({
        label: t("toolChest.updateDynamic"),
        icon: "refresh",
        action: () => {
          void refreshDynamicValues(dynamic.layerId, dynamic.itemId).then((saved) => {
            if (saved) actions.refresh();
          });
        },
      });
    }
  } else if (resolved.length > 1) {
    items.push({
      label: t("toolChest.saveSelectionAsTool"),
      icon: "toolbox",
      action: () => {
        void openSaveToolDialog().then((saved) => {
          if (saved) actions.refresh();
        });
      },
    });
  }
  if (pagePoint && resolved.length === 1 && !resolved[0].locked && isWireKind(resolved[0].item)) {
    const wire = resolved[0];
    const crossing = findRailCrossing(
      project,
      { layerId: wire.layer.id, itemId: wire.item.id },
      pagePoint,
      store.ui.zoom,
    );
    if (crossing) {
      items.push({
        label: t("selection.connectToChannel"),
        icon: "rail",
        action: () => actions.connectToChannel(wire.layer.id, wire.item.id, pagePoint),
      });
    }
  }
  if (pagePoint && resolved.length === 1) {
    const entry = resolved[0];
    const endpoint = nearestContinuableEndpoint(
      entry.item,
      pagePoint,
      CONTINUATION_HIT_TOLERANCE_PX,
      store.ui.zoom,
    );
    if (
      endpoint &&
      canContinuePolyline(entry.item, entry.layer, buildLayerHierarchy(project.layers))
    ) {
      items.push({
        label: t("selection.continueLine"),
        icon: "polyline",
        action: () => actions.continuePolyline(entry.layer.id, entry.item.id, endpoint.index),
      });
    }
  }
  if (resolved.length === 1 && resolved[0].item.kind === "rail" && !resolved[0].locked) {
    items.push({
      label: t("inspector.editRail"),
      icon: "settings",
      action: () => actions.editRail(resolved[0].item.id),
    });
  }
  if (resolved.length === 1 && resolved[0].item.kind === "schedule" && !resolved[0].locked) {
    const placement = resolved[0].item;
    items.push({
      label: t("schedules.inspector.edit"),
      icon: "schedule",
      disabled: !placement.scheduleId,
      action: () => {
        if (placement.scheduleId) void openScheduleBuilder(placement.scheduleId);
      },
    });
    items.push({
      label: t("schedules.inspector.changeRange"),
      icon: "settings",
      action: () => void openRowRangeDialog(placement.id, { refresh: actions.refresh }),
    });
    const definition = findSchedule(project, placement.scheduleId);
    const layout = definition
      ? layoutForItem(
          cachedSchedule(store.revision, project, definition),
          placement,
          placementMeasure(),
        )
      : null;
    if (layout?.continuationRowStart !== null && layout?.continuationRowStart !== undefined) {
      const next = layout.continuationRowStart;
      items.push({
        label: t("schedules.placement.continue"),
        icon: "copy",
        action: () => {
          let created: PlacementResult | null = null;
          store.mutate((current) => {
            created = continuePlacement(current, placement.id, next, {
              layerName: t("schedules.placement.layerName"),
            });
          }, "change");
          const result = created as PlacementResult | null;
          if (result) store.setSelection({ layerId: result.layerId, itemId: result.item.id });
          actions.refresh();
        },
      });
    }
  }
  items.push(
    { separator: true },
    {
      label: anyVisible ? t("markups.hideItem") : t("markups.showItem"),
      icon: anyVisible ? "eyeOff" : "eye",
      disabled: !anyVisible && !canShow,
      action: () => actions.setSelectionVisible(!anyVisible),
    },
    {
      label: anyUnlocked ? t("markups.lockItem") : t("markups.unlockItem"),
      icon: anyUnlocked ? "lock" : "unlock",
      disabled: !anyUnlocked && !canUnlock,
      action: () => actions.setSelectionLocked(anyUnlocked),
    },
  );

  // Takeoff inclusion sits with the other per-item state toggles. It is the
  // same host action the Markups footer bulk buttons call (one undo step);
  // its submenu builder owns the whole-selection state and check marks.
  const takeoffItem = takeoffSubmenuItem(project, resolved, actions);
  if (takeoffItem) items.push(takeoffItem);

  const pages = resolved.map((entry) => entry.item.pageId);
  const targets = kind ? moveTargetLayers(project, kind, pages) : [];
  const layerChoices = targets.filter(
    (layer) => !resolved.every((entry) => entry.layer.id === layer.id),
  );
  if (layerChoices.length > 0) {
    items.push(
      { separator: true },
      {
        label: t("selection.moveToLayer"),
        icon: "layers",
        children: layerChoices.map((layer) => ({
          label: layer.name,
          disabled: resolved.some((entry) => layerLockedOnPage(layer, entry.item.pageId)),
          action: () => actions.moveSelectionToLayer(layer.id),
        })),
      },
    );
  }

  const measurements = resolved.filter((entry) => isMeasurementKind(entry.item.kind));
  const symbols = resolved.filter((entry) => entry.item.kind === "symbol");
  const measurementUnlocked = measurements.some((entry) => !entry.locked);
  const symbolUnlocked = symbols.some((entry) => !entry.locked);
  if (measurements.length || symbols.length) items.push({ separator: true });

  if (measurements.length) {
    items.push({
      label: t("selection.setCategory"),
      icon: "folder",
      disabled: !measurementUnlocked,
      children: project.categories.map((category) => ({
        label: category.name,
        action: () => actions.setSelectionCategory(category.id),
      })),
    });
    items.push({
      label: t("selection.setRoomEllipsis"),
      icon: "text",
      disabled: !measurementUnlocked,
      action: () => {
        const first = (measurements[0].item.room ?? "").trim();
        const common = measurements.every((entry) => (entry.item.room ?? "").trim() === first)
          ? first
          : "";
        void textDialog(
          t("selection.setRoom"),
          t("selection.applyRoom", { count: measurements.length }),
          common,
          t("selection.roomName"),
        ).then((room) => {
          if (room !== null) actions.setSelectionRoom(room);
        });
      },
    });
  }

  if (symbols.length) {
    const setStatus = (status: InspectionStatus | null) => {
      store.mutate((project) => {
        setItemsStatus(project, store.ui.selection, status);
      }, "change");
    };
    items.push({
      label: t("selection.setStatus"),
      icon: "check",
      disabled: !symbolUnlocked,
      children: [
        ...INSPECTION_STATUSES.map((status) => ({
          label: inspectionStatusLabel(status),
          action: () => setStatus(status),
        })),
        { separator: true },
        { label: t("selection.notAssessed"), action: () => setStatus(null) },
      ],
    });
  }

  items.push(
    { separator: true },
    {
      label: t("common.delete"),
      icon: "trash",
      danger: true,
      disabled: !anyUnlocked,
      action: actions.deleteSelection,
    },
  );
  showPopoverAt(x, y, items);
}
