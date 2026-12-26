import { pageScale } from "../../../model/calibration";
import { itemIsVisible } from "../../../model/layers";
import { buildLayerHierarchy } from "../../../model/layerHierarchy";
import { isCountedInTakeoff } from "../../../model/takeoff";
import type { PageId, Project } from "../../../model/types";
import { roomTextCandidates, spaceAreas } from "../../spaces";
/**
 * Pure derived readiness for the takeoff workspace strip. Every count is read
 * from the live project through the existing visibility, takeoff-exclusion,
 * room-text and space-area rules; nothing is stored, cached or mutated, and
 * no i18n/store/DOM dependency is involved.
 */
export interface TakeoffReadinessMissingSpaceItem {
  itemId: string;
  layerId: string;
  pageId: PageId;
  name: string;
}
export interface TakeoffReadinessMissingAreaRoom {
  id: string;
  name: string;
}
export interface TakeoffReadinessMissingScalePage {
  id: PageId;
  /** 1-based display page number in the current project order. */
  number: number;
}
export type TakeoffReadinessAction = "missing-space" | "missing-area" | "room-names" | "page-scale";

export interface TakeoffWorkspaceReadiness {
  areasMissingSpace: {
    count: number;
    items: TakeoffReadinessMissingSpaceItem[];
  };
  roomsMissingArea: {
    count: number;
    rooms: TakeoffReadinessMissingAreaRoom[];
  };
  roomNamesMissingSpace: {
    count: number;
    names: string[];
  };
  pageScale: {
    count: number;
    pages: TakeoffReadinessMissingScalePage[];
    total: number;
  };
}
function emptyReadiness(): TakeoffWorkspaceReadiness {
  return {
    areasMissingSpace: { count: 0, items: [] },
    roomsMissingArea: { count: 0, rooms: [] },
    roomNamesMissingSpace: { count: 0, names: [] },
    pageScale: { count: 0, pages: [], total: 0 },
  };
}
function hasUsableScale(project: Project, pageId: PageId): boolean {
  const scale = pageScale(project, pageId);
  return scale !== null && Number.isFinite(scale.pointsPerMeter) && scale.pointsPerMeter > 0;
}
/**
 * Hidden items/layers and takeoff-excluded items never count; locked visible
 * items do. A link to a space that is not in `project.spaces` is missing.
 */
function missingSpaceAreas(project: Project): TakeoffReadinessMissingSpaceItem[] {
  const hierarchy = buildLayerHierarchy(project.layers);
  const spaceIds = new Set(project.spaces.map((space) => space.id));
  const items: TakeoffReadinessMissingSpaceItem[] = [];
  for (const layer of project.layers) {
    for (const item of layer.items) {
      if (item.kind !== "area") continue;
      if (!itemIsVisible(item, layer, hierarchy)) continue;
      if (!isCountedInTakeoff(item)) continue;
      if (item.spaceId && spaceIds.has(item.spaceId)) continue;
      items.push({
        itemId: item.id,
        layerId: layer.id,
        pageId: item.pageId,
        name: item.label?.trim() || item.id,
      });
    }
  }
  return items;
}
function missingAreaRooms(project: Project): TakeoffReadinessMissingAreaRoom[] {
  const areas = spaceAreas(project);
  const rooms: TakeoffReadinessMissingAreaRoom[] = [];
  for (const space of project.spaces) {
    if (space.kind !== "room") continue;
    const areaM2 = areas.get(space.id)?.areaM2;
    if (areaM2 !== null && areaM2 !== undefined) continue;
    rooms.push({ id: space.id, name: space.name });
  }
  return rooms;
}
function missingRoomNames(project: Project): string[] {
  return roomTextCandidates(project)
    .filter((candidate) => !candidate.existing)
    .map((candidate) => candidate.room);
}
function missingScalePages(project: Project): TakeoffReadinessMissingScalePage[] {
  const pages: TakeoffReadinessMissingScalePage[] = [];
  project.pages.forEach((record, index) => {
    if (hasUsableScale(project, record.id)) return;
    pages.push({ id: record.id, number: index + 1 });
  });
  return pages;
}
/** Fresh readiness snapshot; null/empty projects yield zero counts. */
export function takeoffWorkspaceReadiness(
  project: Project | null | undefined,
): TakeoffWorkspaceReadiness {
  if (!project) return emptyReadiness();
  const items = missingSpaceAreas(project);
  const rooms = missingAreaRooms(project);
  const names = missingRoomNames(project);
  const pages = missingScalePages(project);
  return {
    areasMissingSpace: { count: items.length, items },
    roomsMissingArea: { count: rooms.length, rooms },
    roomNamesMissingSpace: { count: names.length, names },
    pageScale: { count: pages.length, pages, total: project.pages.length },
  };
}
