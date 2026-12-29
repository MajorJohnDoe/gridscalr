import { hitTest, type HitResult } from "../../model/hitTest";
import { buildLayerHierarchy, type LayerHierarchy } from "../../model/layerHierarchy";
import { findItem, itemIsLocked, itemIsVisible } from "../../model/layers";
import { itemLabel } from "../../model/measure";
import { pageDisplayName, pageIdAt, pageNumber } from "../../model/pages";
import { isCountedInTakeoff } from "../../model/takeoff";
import type { Layer, MarkupItem, PageId, Point, Project, SelectionRef } from "../../model/types";
import { linkMeasurement, measurementAreaM2, unlinkMeasurement } from "../spaces";

/**
 * Pure model for the drawing-side link/unlink flow. It resolves stable
 * measurement refs against the live project, applies the existing spaces link
 * rules (area-only, visible and unlocked, link/unlink state, excluded/no-scale
 * warnings) and plans the single caller-owned mutation. No DOM or store here.
 */

export type SpaceLinkFlowMode = "link" | "unlink";

export type SpaceLinkFlowReason =
  "missing" | "hidden" | "locked" | "notArea" | "alreadyLinked" | "notLinked" | "spaceMissing";

export type SpaceLinkFlowFlag = "hidden" | "locked" | "excluded" | "noScale";

export type SpaceLinkFlowConfirmReason =
  "spaceMissing" | "viewOnly" | "select" | "noArea" | "noEligible" | "ineligibleSelection";

export interface SpaceLinkFlowEntry {
  ref: SelectionRef;
  label: string;
  pageId: PageId;
  pageNumber: number;
  pageName: string | null;
  areaM2: number | null;
  subtract: boolean;
  linkedSpaceId: string | null;
  linkedSpaceName: string | null;
  eligible: boolean;
  reason: SpaceLinkFlowReason | null;
  flags: SpaceLinkFlowFlag[];
}

export interface SpaceLinkFlowCandidate extends SpaceLinkFlowEntry {
  selected: boolean;
}

export interface SpaceLinkFlowState {
  mode: SpaceLinkFlowMode;
  targetSpaceId: string;
  spaceName: string | null;
  spaceExists: boolean;
  pageId: PageId | null;
  pageNumber: number;
  candidates: SpaceLinkFlowCandidate[];
  selected: SpaceLinkFlowEntry[];
  selectedRefs: SelectionRef[];
  eligibleSelectedCount: number;
  ineligibleSelectedCount: number;
  emptyReason: "noArea" | "noneEligible" | null;
  confirmEnabled: boolean;
  confirmReason: SpaceLinkFlowConfirmReason | null;
  readOnly: boolean;
}

export interface SpaceLinkFlowVisual {
  colorToken: "--jade" | "--danger";
  fillAlpha: number;
  strokeAlpha: number;
  dash: readonly number[] | null;
  icon: "plus" | "minus";
}

/** Selected link is accent solid; selected unlink is danger dashed. */
export function spaceLinkFlowVisual(mode: SpaceLinkFlowMode): SpaceLinkFlowVisual {
  return mode === "link"
    ? { colorToken: "--jade", fillAlpha: 0.2, strokeAlpha: 0.95, dash: null, icon: "plus" }
    : { colorToken: "--danger", fillAlpha: 0.2, strokeAlpha: 0.95, dash: [7, 4], icon: "minus" };
}

export const SPACE_LINK_FLOW_HOVER = { fillAlpha: 0.1, strokeAlpha: 0.8 } as const;
export const SPACE_LINK_FLOW_BLOCKED = {
  colorToken: "--warning",
  fillAlpha: 0.07,
  strokeAlpha: 0.85,
  dash: [3, 4],
} as const;

export function sameSelectionRef(a: SelectionRef, b: SelectionRef): boolean {
  return a.layerId === b.layerId && a.itemId === b.itemId;
}

export function toggleSpaceLinkSelection(
  selected: readonly SelectionRef[],
  ref: SelectionRef,
): SelectionRef[] {
  return selected.some((entry) => sameSelectionRef(entry, ref))
    ? selected.filter((entry) => !sameSelectionRef(entry, ref))
    : [...selected, { layerId: ref.layerId, itemId: ref.itemId }];
}

export function removeSpaceLinkSelection(
  selected: readonly SelectionRef[],
  ref: SelectionRef,
): SelectionRef[] {
  return selected.filter((entry) => !sameSelectionRef(entry, ref));
}

export function spaceLinkFlowProjectIdentity(
  project: Pick<Project, "id" | "documents"> | null | undefined,
): string {
  if (!project || typeof project.id !== "string" || !project.id) return "";
  const hashes = (project.documents ?? []).map((document) => document.sha256 ?? "");
  return `${project.id}\u0000${hashes.join("+")}`;
}

function flagsFor(visible: boolean, locked: boolean, item: MarkupItem, areaM2: number | null) {
  const flags: SpaceLinkFlowFlag[] = [];
  if (!visible) flags.push("hidden");
  if (locked) flags.push("locked");
  if (item.kind === "area" && !isCountedInTakeoff(item)) flags.push("excluded");
  if (item.kind === "area" && areaM2 === null) flags.push("noScale");
  return flags;
}

export function spaceLinkFlowEntry(
  project: Project,
  targetSpaceId: string,
  mode: SpaceLinkFlowMode,
  ref: SelectionRef,
  hierarchy: LayerHierarchy = buildLayerHierarchy(project.layers),
): SpaceLinkFlowEntry {
  const found = findItem(project, ref.itemId);
  if (!found || found.layer.id !== ref.layerId) {
    return {
      ref: { layerId: ref.layerId, itemId: ref.itemId },
      label: ref.itemId,
      pageId: "",
      pageNumber: 0,
      pageName: null,
      areaM2: null,
      subtract: false,
      linkedSpaceId: null,
      linkedSpaceName: null,
      eligible: false,
      reason: "missing",
      flags: [],
    };
  }
  const { item, layer } = found;
  const visible = itemIsVisible(item, layer, hierarchy);
  const locked = itemIsLocked(item, layer, hierarchy);
  const areaM2 = item.kind === "area" ? measurementAreaM2(project, item) : null;
  const linkedSpace = item.spaceId
    ? project.spaces.find((space) => space.id === item.spaceId)
    : undefined;
  let reason: SpaceLinkFlowReason | null = null;
  if (item.kind !== "area") reason = "notArea";
  else if (!visible) reason = "hidden";
  else if (locked) reason = "locked";
  else if (mode === "link" && item.spaceId === targetSpaceId) reason = "alreadyLinked";
  else if (mode === "unlink" && item.spaceId !== targetSpaceId) reason = "notLinked";
  return {
    ref: { layerId: layer.id, itemId: item.id },
    label: itemLabel(item, project),
    pageId: item.pageId,
    pageNumber: pageNumber(project, item.pageId),
    pageName: pageDisplayName(project, item.pageId) ?? null,
    areaM2,
    subtract: item.areaMode === "subtract",
    linkedSpaceId: linkedSpace?.id ?? null,
    linkedSpaceName: linkedSpace?.name.trim() || null,
    eligible: reason === null,
    reason,
    flags: flagsFor(visible, locked, item, areaM2),
  };
}

function layerItems(layer: Layer): readonly MarkupItem[] {
  return layer.items;
}

export function spaceLinkFlowCandidates(
  project: Project,
  targetSpaceId: string,
  mode: SpaceLinkFlowMode,
  pageId: PageId | null,
  selected: readonly SelectionRef[],
  hierarchy: LayerHierarchy = buildLayerHierarchy(project.layers),
): SpaceLinkFlowCandidate[] {
  if (!pageId) return [];
  const eligible: SpaceLinkFlowCandidate[] = [];
  const unavailable: SpaceLinkFlowCandidate[] = [];
  for (const layer of project.layers) {
    for (const item of layerItems(layer)) {
      if (item.pageId !== pageId || item.kind !== "area") continue;
      const ref: SelectionRef = { layerId: layer.id, itemId: item.id };
      const entry = {
        ...spaceLinkFlowEntry(project, targetSpaceId, mode, ref, hierarchy),
        selected: selected.some((selectedRef) => sameSelectionRef(selectedRef, ref)),
      };
      (entry.eligible ? eligible : unavailable).push(entry);
    }
  }
  return [...eligible, ...unavailable];
}

export function spaceLinkFlowState(
  project: Project,
  targetSpaceId: string,
  mode: SpaceLinkFlowMode,
  page: number,
  selectedRefs: readonly SelectionRef[],
  readOnly = false,
): SpaceLinkFlowState {
  const hierarchy = buildLayerHierarchy(project.layers);
  const space = project.spaces.find((entry) => entry.id === targetSpaceId);
  const pageId = pageIdAt(project, page) ?? null;
  const candidates = spaceLinkFlowCandidates(
    project,
    targetSpaceId,
    mode,
    pageId,
    selectedRefs,
    hierarchy,
  );
  const selected = selectedRefs.map((ref) =>
    spaceLinkFlowEntry(project, targetSpaceId, mode, ref, hierarchy),
  );
  const eligibleOnPage = candidates.filter((entry) => entry.eligible).length;
  const eligibleSelectedCount = selected.filter((entry) => entry.eligible).length;
  const emptyReason =
    candidates.length === 0 ? "noArea" : eligibleOnPage === 0 ? "noneEligible" : null;
  let confirmReason: SpaceLinkFlowConfirmReason | null = null;
  if (!space) confirmReason = "spaceMissing";
  else if (readOnly) confirmReason = "viewOnly";
  else if (!selected.length) {
    confirmReason =
      emptyReason === "noArea"
        ? "noArea"
        : emptyReason === "noneEligible"
          ? "noEligible"
          : "select";
  } else if (eligibleSelectedCount === 0) confirmReason = "ineligibleSelection";
  return {
    mode,
    targetSpaceId,
    spaceName: space?.name.trim() || null,
    spaceExists: Boolean(space),
    pageId,
    pageNumber: pageNumber(project, pageId),
    candidates,
    selected,
    selectedRefs: selectedRefs.map((ref) => ({ layerId: ref.layerId, itemId: ref.itemId })),
    eligibleSelectedCount,
    ineligibleSelectedCount: selected.length - eligibleSelectedCount,
    emptyReason,
    confirmEnabled: confirmReason === null,
    confirmReason,
    readOnly,
  };
}

export function hitSpaceLinkTarget(
  project: Project,
  pageId: PageId,
  point: Point,
  tolerance: number,
): HitResult | null {
  // Hidden items stay un-hittable per the product rule; locked visible items
  // are returned so the flow can explain why they cannot be selected.
  return hitTest(project, pageId, point, tolerance, { includeLocked: true });
}

export interface SpaceLinkFlowApplyResult {
  changed: number;
  skipped: Array<{ ref: SelectionRef; reason: SpaceLinkFlowReason }>;
  excluded: number;
  noScale: number;
}

/**
 * Revalidates the selected stable refs and applies one link/unlink pass in
 * place. The caller owns the single store mutation and undo step; a zero
 * result never adds history.
 */
export function applySpaceLinkFlow(
  project: Project,
  targetSpaceId: string,
  mode: SpaceLinkFlowMode,
  selectedRefs: readonly SelectionRef[],
  now: string = new Date().toISOString(),
): SpaceLinkFlowApplyResult {
  const result: SpaceLinkFlowApplyResult = { changed: 0, skipped: [], excluded: 0, noScale: 0 };
  if (!project.spaces.some((space) => space.id === targetSpaceId)) {
    for (const ref of selectedRefs) result.skipped.push({ ref, reason: "spaceMissing" });
    return result;
  }
  const hierarchy = buildLayerHierarchy(project.layers);
  for (const ref of selectedRefs) {
    const entry = spaceLinkFlowEntry(project, targetSpaceId, mode, ref, hierarchy);
    if (!entry.eligible) {
      result.skipped.push({ ref, reason: entry.reason ?? "missing" });
      continue;
    }
    if (mode === "link") {
      if (!linkMeasurement(project, targetSpaceId, ref, now).linked) {
        result.skipped.push({ ref, reason: "missing" });
        continue;
      }
    } else if (!unlinkMeasurement(project, ref, now)) {
      result.skipped.push({ ref, reason: "notLinked" });
      continue;
    }
    result.changed += 1;
    if (entry.flags.includes("excluded")) result.excluded += 1;
    if (entry.flags.includes("noScale")) result.noScale += 1;
  }
  return result;
}
