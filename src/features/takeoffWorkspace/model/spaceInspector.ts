import { categoryForItem } from "../../../model/categories";
import { buildLayerHierarchy } from "../../../model/layerHierarchy";
import { findItem, itemIsVisible } from "../../../model/layers";
import { itemLabel } from "../../../model/measure";
import { pageDisplayName, pageNumber } from "../../../model/pages";
import type { MarkupItem, PageId, Project, SelectionRef, Space } from "../../../model/types";
import {
  linkProblem,
  measurementAreaM2,
  spaceArea,
  spaceMeasurements,
  type SpaceArea,
} from "../../spaces";

/** Pure Utrymmen inspector selector over shared spaces rules; no DOM or store access. */

export interface TakeoffSpaceInspectorEntryContext {
  pageId: PageId;
  pageNumber: number;
  pageName: string | null;
  label: string;
  categoryName: string | null;
  room: string | null;
  areaM2: number | null;
  subtract: boolean;
}

export interface TakeoffSpaceInspectorLink extends TakeoffSpaceInspectorEntryContext {
  ref: SelectionRef;
  visible: boolean;
  locked: boolean;
  countedInTakeoff: boolean;
}

export interface TakeoffSpaceInspectorCandidate extends TakeoffSpaceInspectorEntryContext {
  ref: SelectionRef;
  visible: boolean;
  linkedSpaceId: string | null;
  linkedSpaceName: string | null;
}

export interface TakeoffSpaceInspectorModel {
  spaceId: string;
  space: Space;
  area: SpaceArea;
  links: TakeoffSpaceInspectorLink[];
  candidates: TakeoffSpaceInspectorCandidate[];
  /** First linked measurement that is visible and still resolves for reveal/properties. */
  visibleLink: TakeoffSpaceInspectorLink | null;
}

function entryContext(
  project: Project,
  item: MarkupItem | undefined,
  fallback: { itemId: string; pageId: PageId; areaM2: number | null; subtract: boolean },
): TakeoffSpaceInspectorEntryContext {
  const pageId = item?.pageId ?? fallback.pageId;
  return {
    pageId,
    pageNumber: pageNumber(project, pageId),
    pageName: pageDisplayName(project, pageId) ?? null,
    label: item ? itemLabel(item, project) : fallback.itemId,
    categoryName: item ? (categoryForItem(project, item)?.name ?? null) : null,
    room: item?.room?.trim() || null,
    areaM2: fallback.areaM2,
    subtract: fallback.subtract,
  };
}

/** Linked entries, candidates and visible-link flag for one persisted space. */
export function takeoffSpaceInspector(
  project: Project | null | undefined,
  spaceId: string | null | undefined,
): TakeoffSpaceInspectorModel | null {
  if (!project || typeof spaceId !== "string" || !spaceId) return null;
  const space = project.spaces.find((entry) => entry.id === spaceId);
  if (!space) return null;
  const area = spaceArea(space, spaceMeasurements(project).get(space.id) ?? []);
  const links = area.links.map((link): TakeoffSpaceInspectorLink => {
    const found = findItem(project, link.itemId);
    const item = found && found.layer.id === link.layerId ? found.item : undefined;
    return {
      ref: { layerId: link.layerId, itemId: link.itemId },
      ...entryContext(project, item, link),
      visible: link.visible && Boolean(item),
      locked: link.locked,
      countedInTakeoff: link.countedInTakeoff,
    };
  });
  const visibleLink = links.find((entry) => entry.visible) ?? null;
  const hierarchy = buildLayerHierarchy(project.layers);
  const candidates: TakeoffSpaceInspectorCandidate[] = [];
  for (const layer of project.layers) {
    for (const item of layer.items) {
      if (item.kind !== "area" || item.spaceId === space.id) continue;
      const ref: SelectionRef = { layerId: layer.id, itemId: item.id };
      if (linkProblem(project, space.id, ref)) continue;
      const linkedSpace = item.spaceId
        ? project.spaces.find((entry) => entry.id === item.spaceId)
        : undefined;
      candidates.push({
        ref,
        ...entryContext(project, item, {
          itemId: item.id,
          pageId: item.pageId,
          areaM2: measurementAreaM2(project, item),
          subtract: item.areaMode === "subtract",
        }),
        visible: itemIsVisible(item, layer, hierarchy),
        linkedSpaceId: linkedSpace?.id ?? null,
        linkedSpaceName: linkedSpace?.name ?? null,
      });
    }
  }
  return { spaceId: space.id, space, area, links, candidates, visibleLink };
}
