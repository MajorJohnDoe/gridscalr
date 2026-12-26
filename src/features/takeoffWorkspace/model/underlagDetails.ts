import { formatNumber } from "../../../i18n/format";
import { t } from "../../../i18n";
import { itemScale } from "../../../model/calibration";
import { findItem } from "../../../model/layers";
import { itemLabel, itemMetrics, itemNeedsPageScale } from "../../../model/measure";
import { pageNumber } from "../../../model/pages";
import type { MarkupItem, Project, SelectionRef } from "../../../model/types";
import { spaceArea, type SpaceArea } from "../../spaces";
import type {
  ResolvedUnderlagRow,
  TakeoffRowUnderlagExcludedGroup,
  TakeoffRowUnderlagIdentity,
  TakeoffRowUnderlagIncludedEntry,
  TakeoffRowUnderlagItemTarget,
  TakeoffRowUnderlagNavigation,
  TakeoffRowUnderlagNotice,
  TakeoffRowUnderlagSpaceArea,
} from "./underlagTypes";
import type { TraceReason } from "../../schedules";

export interface UnderlagSourceDetails {
  included: TakeoffRowUnderlagIncludedEntry[];
  excludedRow: TakeoffRowUnderlagExcludedGroup[];
  notices: TakeoffRowUnderlagNotice[];
  spaceArea: TakeoffRowUnderlagSpaceArea | null;
  navigation: TakeoffRowUnderlagNavigation;
}
interface ExcludedCandidate {
  ref: SelectionRef;
  entityId: string;
  label: string;
}
const SAMPLE_LIMIT = 3;
function textOrNull(value: string | null | undefined): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed ? trimmed : null;
}
function signedText(text: string | null | undefined, subtract: boolean): string {
  const value = textOrNull(text);
  if (!value) return "";
  return subtract ? `${t("schedules.value.subtractPrefix")}${value}` : value;
}
function usableScale(item: MarkupItem, project: Project): boolean {
  if (!itemNeedsPageScale(item)) return true;
  const scale = itemScale(item, project);
  return Boolean(scale && Number.isFinite(scale.pointsPerMeter) && scale.pointsPerMeter > 0);
}
function excludedGroup(
  reason: TraceReason,
  candidates: readonly ExcludedCandidate[],
): TakeoffRowUnderlagExcludedGroup {
  return {
    reason,
    scope: "row",
    refs: candidates.map((entry) => ({ ...entry.ref })),
    entityIds: candidates.map((entry) => entry.entityId),
    sampleNames: candidates.slice(0, SAMPLE_LIMIT).map((entry) => entry.label || entry.entityId),
    count: candidates.length,
  };
}

function warning(notice: Omit<TakeoffRowUnderlagNotice, "severity">): TakeoffRowUnderlagNotice {
  return { severity: "warning", ...notice };
}

function info(notice: Omit<TakeoffRowUnderlagNotice, "severity">): TakeoffRowUnderlagNotice {
  return { severity: "info", ...notice };
}

function itemTarget(
  pageId: string,
  layerId: string,
  itemId: string,
  live: boolean,
): TakeoffRowUnderlagItemTarget {
  return { pageId, layerId, itemId, live };
}

function measurementDetails(
  project: Project,
  ref: ResolvedUnderlagRow,
  identity: TakeoffRowUnderlagIdentity,
): UnderlagSourceDetails {
  const found = ref.measurement;
  if (!found) {
    const { row, entityId } = ref;
    const staleRef = row?.layerId && entityId ? { layerId: row.layerId, itemId: entityId } : {};
    const target =
      row?.pageId && row.layerId && entityId
        ? itemTarget(row.pageId, row.layerId, entityId, false)
        : null;
    return {
      included: [],
      excludedRow: [],
      notices: [
        warning({ code: "staleSource", ...(staleRef.itemId ? { itemRef: staleRef } : {}) }),
      ],
      spaceArea: null,
      navigation: {
        reveal: target ? { kind: "item", ...target } : null,
        properties: target,
        space: null,
      },
    };
  }
  const { layer, item } = found;
  const itemRef = { layerId: layer.id, itemId: item.id };
  const rowValue = ref.row?.values.value;
  const rowUnit = ref.row?.values.unit;
  const metrics = itemMetrics(item, project);
  const notices: TakeoffRowUnderlagNotice[] = [];
  if (!identity.inResult) notices.push(warning({ code: "rowNotInResult", itemRef }));
  if (item.kind === "area") {
    const linkedSpace = item.spaceId
      ? project.spaces.find((space) => space.id === item.spaceId)
      : undefined;
    if (!linkedSpace) {
      notices.push(
        warning({
          code: "missingSpace",
          itemRef,
          ...(item.spaceId ? { spaceId: item.spaceId } : {}),
        }),
      );
    }
  }
  if (!usableScale(item, project)) notices.push(warning({ code: "missingScale", itemRef }));
  const subtract = item.kind === "area" && item.areaMode === "subtract";
  const target = itemTarget(item.pageId, layer.id, item.id, true);
  return {
    included: [
      {
        kind: "measurement",
        ref: itemRef,
        entityId: item.id,
        itemKind: item.kind,
        label: itemLabel(item, project),
        valueText: textOrNull(rowValue?.text) ?? signedText(metrics?.primary, subtract),
        unit: textOrNull(rowUnit?.text) ?? textOrNull(metrics?.unit) ?? "",
        value: rowValue?.value ?? null,
        subtract,
      },
    ],
    excludedRow: [],
    notices,
    spaceArea: null,
    navigation: { reveal: { kind: "item", ...target }, properties: target, space: null },
  };
}

function areaSummary(area: SpaceArea): TakeoffRowUnderlagSpaceArea {
  const { links: _links, ...summary } = area;
  return summary;
}

function spaceDetails(
  project: Project,
  ref: ResolvedUnderlagRow,
  identity: TakeoffRowUnderlagIdentity,
): UnderlagSourceDetails {
  const space = ref.space;
  const notices: TakeoffRowUnderlagNotice[] = [];
  if (!space) notices.push(warning({ code: "staleSource", spaceId: ref.entityId }));
  else if (!identity.inResult) notices.push(warning({ code: "rowNotInResult", spaceId: space.id }));
  const included: TakeoffRowUnderlagIncludedEntry[] = [];
  const excludedRow: TakeoffRowUnderlagExcludedGroup[] = [];
  let area: SpaceArea | null = null;
  if (space) {
    area = spaceArea(space, ref.links);
    const hidden: ExcludedCandidate[] = [];
    const excluded: ExcludedCandidate[] = [];
    const missingScale: ExcludedCandidate[] = [];
    const subtractLinks: ExcludedCandidate[] = [];
    for (const link of area.links) {
      const found = findItem(project, link.itemId);
      const item = found?.item;
      const candidate: ExcludedCandidate = {
        ref: { layerId: link.layerId, itemId: link.itemId },
        entityId: link.itemId,
        label: item ? itemLabel(item, project) : link.itemId,
      };
      if (!link.visible) hidden.push(candidate);
      else if (link.countedInTakeoff === false) excluded.push(candidate);
      else if (link.areaM2 === null) missingScale.push(candidate);
      else if (area.source === "measured") {
        const metrics = item ? itemMetrics(item, project) : null;
        included.push({
          kind: "measurement",
          ref: candidate.ref,
          entityId: link.itemId,
          itemKind: item?.kind ?? "area",
          label: candidate.label,
          valueText: signedText(metrics?.primary, link.subtract),
          unit: textOrNull(metrics?.unit) ?? "",
          value: link.subtract ? -link.areaM2 : link.areaM2,
          subtract: link.subtract,
        });
        if (link.subtract) subtractLinks.push(candidate);
      }
    }
    if (area.source === "manual" && area.areaM2 !== null) {
      included.push({
        kind: "manualArea",
        ref: null,
        entityId: space.id,
        itemKind: null,
        label: t("spaces.area.manual"),
        valueText: t("spaces.areaValue", { area: formatNumber(area.areaM2, 2) }),
        unit: "",
        value: area.areaM2,
        subtract: false,
      });
    }
    if (hidden.length) excludedRow.push(excludedGroup("hidden", hidden));
    if (excluded.length) excludedRow.push(excludedGroup("excluded", excluded));
    if (missingScale.length) excludedRow.push(excludedGroup("missingScale", missingScale));
    if (area.clamped && subtractLinks.length) {
      excludedRow.push(excludedGroup("clamped", subtractLinks));
    }
    if (area.warning === "noScale") {
      notices.push(
        warning({
          code: "missingScale",
          warning: area.warning,
          count: area.uncalibratedCount,
          spaceId: space.id,
        }),
      );
    } else if (area.warning) {
      const count =
        area.warning === "hiddenOnly"
          ? area.hiddenCount
          : area.warning === "excludedOnly"
            ? area.excludedCount
            : undefined;
      notices.push(
        warning({
          code: "missingArea",
          warning: area.warning,
          spaceId: space.id,
          ...(count !== undefined ? { count } : {}),
        }),
      );
    }
    if (area.source === "manual" && area.areaM2 !== null) {
      notices.push(info({ code: "manualArea", spaceId: space.id, amount: area.areaM2 }));
    }
    if (area.manualUnused) {
      notices.push(warning({ code: "manualAreaUnused", spaceId: space.id, amount: area.manualM2 }));
    }
    if (area.clamped) {
      notices.push(
        warning({
          code: "clampedArea",
          spaceId: space.id,
          amount: area.areaM2,
          ...(subtractLinks.length ? { count: subtractLinks.length } : {}),
        }),
      );
    }
  }
  let reveal: TakeoffRowUnderlagNavigation["reveal"] = null;
  const visibleLink = ref.links.find((link) => link.visible);
  if (visibleLink) {
    reveal = {
      kind: "item",
      ...itemTarget(visibleLink.pageId, visibleLink.layerId, visibleLink.itemId, true),
    };
  } else {
    const fallbackPageId = ref.row?.pageId ?? space?.pageId ?? null;
    if (fallbackPageId) {
      const page = pageNumber(project, fallbackPageId);
      reveal = { kind: "page", pageId: fallbackPageId, page, live: page > 0 };
    }
  }
  return {
    included,
    excludedRow,
    notices,
    spaceArea: area ? areaSummary(area) : null,
    navigation: {
      reveal,
      properties: null,
      space: { spaceId: space?.id ?? ref.entityId, live: Boolean(space) },
    },
  };
}

/** Builds included/excluded/notices/space-area/navigation for one resolved row. */
export function buildSourceDetails(
  project: Project,
  ref: ResolvedUnderlagRow,
  identity: TakeoffRowUnderlagIdentity,
): UnderlagSourceDetails {
  return ref.source === "measurements"
    ? measurementDetails(project, ref, identity)
    : spaceDetails(project, ref, identity);
}
