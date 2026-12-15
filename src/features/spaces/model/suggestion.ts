import { distanceToAreaShape, areaShapeOf, pointInAreaShape } from "../../../model/area";
import { itemIsVisible } from "../../../model/layers";
import { buildLayerHierarchy } from "../../../model/layerHierarchy";
import type { MarkupItem, PageId, Point, Project } from "../../../model/types";

/**
 * The room-link suggestion rule (creation assist). A point is "in" a linked
 * room area when it lies strictly inside an effectively-visible area item
 * linked to a space, on the same page. Lying on the boundary, lying in
 * overlapping areas of different rooms, or hitting nothing suggests nothing:
 * a guessed room is worse than a late one. An explicit link (or, callers
 * pass it, an explicit flyout room choice) always wins and yields null.
 * A locked source area may still suggest its room's name; linking is a
 * separate act on the new item and keeps its own locked refusal.
 */

export interface SpaceSuggestion {
  spaceId: string;
  spaceName: string;
  /** The linked area item that carried the hit. */
  sourceItemId: string;
}

const BOUNDARY_EPSILON = 0.01;

export interface SuggestedSpaceOptions {
  /** Never suggest a link to the item itself. */
  excludeItemId?: string;
  /** An existing explicit link/choice wins outright. */
  explicitSpaceId?: string;
}

/** The single suggested space for a point, or null when none is defensible. */
export function suggestedSpaceForPoint(
  project: Project,
  pageId: PageId,
  point: Point,
  options: SuggestedSpaceOptions = {},
): SpaceSuggestion | null {
  if (options.explicitSpaceId) return null;
  const spaceById = new Map(project.spaces.map((space) => [space.id, space]));
  const hierarchy = buildLayerHierarchy(project.layers);
  const found = new Map<string, SpaceSuggestion>();
  for (const layer of project.layers) {
    for (const item of layer.items) {
      if (item.kind !== "area" || item.pageId !== pageId) continue;
      if (!item.spaceId || item.id === options.excludeItemId) continue;
      const space = spaceById.get(item.spaceId);
      if (!space) continue;
      if (!itemIsVisible(item, layer, hierarchy)) continue;
      const shape = areaShapeOf(item);
      if (!pointInAreaShape(point, item.points, shape)) continue;
      // On the boundary is not inside: a click on a shared wall or in a
      // doorway threshold must not guess a room.
      if (distanceToAreaShape(point, item.points, shape) <= BOUNDARY_EPSILON) return null;
      found.set(space.id, { spaceId: space.id, spaceName: space.name, sourceItemId: item.id });
    }
  }
  // Overlapping areas of different rooms are ambiguous; one room is a hint.
  return found.size === 1 ? [...found.values()][0] : null;
}

/**
 * The suggestion for a measurement about to be linked: the space suggested
 * at its own centroid, unless the item already carries a link (explicit).
 * Only area measurements can link, so any other kind suggests nothing.
 */
export function suggestedSpaceForItem(
  project: Project,
  item: MarkupItem,
  point: Point,
): SpaceSuggestion | null {
  if (item.kind !== "area" || item.spaceId) return null;
  return suggestedSpaceForPoint(project, item.pageId, point, {
    excludeItemId: item.id,
    explicitSpaceId: item.spaceId,
  });
}
