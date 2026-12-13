import { t } from "../../../i18n";
import { itemScale } from "../../../model/calibration";
import { categoryForItem } from "../../../model/categories";
import { countQuantityOf } from "../../../model/countTypes";
import { measurementValue, polylineLength } from "../../../model/geometry";
import { itemIsVisible } from "../../../model/layers";
import { buildLayerHierarchy, type LayerHierarchy } from "../../../model/layerHierarchy";
import { isCountedInTakeoff } from "../../../model/takeoff";
import { lengthInUnit } from "../../../model/units";
import type {
  Project,
  ScheduleDefinition,
  ScheduleFilter,
  SummaryCardId,
} from "../../../model/types";
import { spaceAreas, spaceMeasurements } from "../../spaces";
import { itemMatchesViewFilters, scheduleFilterContext, spaceMatchesFilters } from "./filters";
import {
  finish,
  hasScale,
  LENGTH_KINDS,
  TraceBuilder,
  type QuantityTraceResult,
} from "./traceBuilder";

/** Summary cards: rooms and area read the space register, the rest items. */
export function traceCard(
  project: Project,
  cardId: SummaryCardId,
  filter?: ScheduleFilter,
): QuantityTraceResult {
  const builder = new TraceBuilder(project);
  const hierarchy = buildLayerHierarchy(project.layers);
  const context = scheduleFilterContext(project);
  let roleMissing = false;
  let value = 0;

  if (cardId === "rooms" || cardId === "area") {
    const rooms = project.spaces.filter((space) => space.kind === "room");
    const areas = spaceAreas(project);
    const links = spaceMeasurements(project);
    if (!rooms.length) builder.excludeEntity("missingSource", "", "");
    for (const room of rooms) {
      builder.includeEntity(room.id);
      if (cardId === "rooms") {
        value += 1;
        continue;
      }
      const area = areas.get(room.id);
      if (area && area.areaM2 !== null) value += area.areaM2;
    }
    if (cardId === "area") {
      for (const room of rooms) {
        for (const link of links.get(room.id) ?? []) {
          if (link.visible && link.countedInTakeoff !== false && link.areaM2 !== null) continue;
          const layer = project.layers.find((entry) => entry.id === link.layerId);
          const item = layer?.items.find((entry) => entry.id === link.itemId);
          if (!layer || !item) continue;
          if (!link.visible) builder.exclude("hidden", layer, item);
          else if (link.countedInTakeoff === false) builder.exclude("excluded", layer, item);
          else builder.exclude("missingScale", layer, item);
        }
      }
    }
    return {
      ...finish(builder, roleMissing, rooms.length === 0),
      breakdown: {
        net: value,
        order: value,
        unit: cardId === "rooms" ? t("unit.pcs") : "m²",
      },
    };
  }

  const wallCategories = new Set(
    project.categories.filter((category) => category.summaryRole === "wall").map((c) => c.id),
  );
  const doorTypes = new Set(
    project.countTypes.filter((type) => type.summaryRole === "door").map((type) => type.id),
  );
  if (cardId === "wallLength") roleMissing = wallCategories.size === 0;
  if (cardId === "doors") roleMissing = doorTypes.size === 0;
  if (roleMissing) builder.excludeEntity("missingSource", "", "");
  const empty = roleMissing;

  for (const layer of project.layers) {
    for (const item of layer.items) {
      const inPool =
        cardId === "doors"
          ? item.kind === "count" && doorTypes.has(item.countType ?? "other")
          : LENGTH_KINDS.has(item.kind) &&
            wallCategories.has(categoryForItem(project, item)?.id ?? "");
      if (!inPool) continue;
      if (!itemIsVisible(item, layer, hierarchy)) {
        builder.exclude("hidden", layer, item);
        continue;
      }
      if (!isCountedInTakeoff(item)) {
        builder.exclude("excluded", layer, item);
        continue;
      }
      if (filter && !itemMatchesViewFilters(item, context, [filter])) {
        builder.exclude("filtered", layer, item);
        continue;
      }
      if (cardId === "wallLength" && !hasScale(item, project)) {
        builder.exclude("missingScale", layer, item);
        continue;
      }
      builder.include(layer, item);
      if (cardId === "doors") value += countQuantityOf(item);
      else {
        const scale = itemScale(item, project);
        const points = measurementValue(item) ?? polylineLength(item.points);
        if (scale) value += lengthInUnit(points, scale.pointsPerMeter, project.settings.lengthUnit);
      }
    }
  }

  const unit = cardId === "doors" ? t("unit.pcs") : (project.settings.lengthUnit as string);
  return {
    ...finish(builder, roleMissing, empty),
    breakdown: { net: value, order: value, unit },
  };
}

export function groupsForSchedule(
  project: Project,
  definition: ScheduleDefinition,
  extra?: ScheduleFilter,
): QuantityTraceResult {
  const builder = new TraceBuilder(project);
  const context = scheduleFilterContext(project);
  if (definition.source === "spaces") {
    for (const space of project.spaces) {
      if (spaceMatchesFilters(space, context, [definition.filters, extra])) {
        builder.includeEntity(space.id);
      } else {
        builder.excludeEntity("filtered", space.id, space.name);
      }
    }
    return finish(builder, false, project.spaces.length === 0);
  }
  const hierarchy: LayerHierarchy = buildLayerHierarchy(project.layers);
  for (const layer of project.layers) {
    for (const item of layer.items) {
      if (!itemIsVisible(item, layer, hierarchy)) {
        builder.exclude("hidden", layer, item);
      } else if (!isCountedInTakeoff(item)) {
        builder.exclude("excluded", layer, item);
      } else if (!itemMatchesViewFilters(item, context, [definition.filters, extra])) {
        builder.exclude("filtered", layer, item);
      } else {
        builder.include(layer, item);
      }
    }
  }
  return finish(builder, false, false);
}
