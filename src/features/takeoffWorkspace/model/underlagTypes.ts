import type { ScheduleViewState } from "../../../model/scheduleView";
import type {
  ItemKind,
  Layer,
  MarkupItem,
  PageId,
  Project,
  ScheduleDefinition,
  ScheduleFieldRef,
  ScheduleSource,
  SelectionRef,
  Space,
  SpaceKind,
} from "../../../model/types";
import type {
  ResolvedScheduleView,
  ScheduleResult,
  ScheduleRow,
  TraceReason,
} from "../../schedules";
import type { SpaceArea, SpaceAreaWarning, SpaceMeasurement } from "../../spaces";

/**
 * Pure Radens underlag shapes: structured derived data plus existing localized
 * labels so L4a2c owns copy and never re-derives business rules.
 */
export interface TakeoffRowUnderlagMeasurementSource {
  itemId: string;
  layerId: string | null;
  pageId: PageId | null;
  live: boolean;
}
export type TakeoffRowUnderlagSpaceSource = { spaceId: string; live: boolean };
export interface TakeoffRowUnderlagIdentity {
  rowId: string;
  source: ScheduleSource;
  entityId: string;
  inResult: boolean;
  resolution: "resolved" | "stale";
  measurement: TakeoffRowUnderlagMeasurementSource | null;
  space: TakeoffRowUnderlagSpaceSource | null;
  pageId: PageId | null;
  /** 1-based display page number, or 0 when the page id no longer resolves. */
  pageNumber: number;
}
export interface TakeoffRowUnderlagField {
  field: ScheduleFieldRef;
  label: string;
  text: string;
  value: number | null;
  invalid: boolean;
}
export interface TakeoffRowUnderlagBasics {
  /** Existing item label or space name; empty when the source no longer resolves. */
  title: string;
  pageId: PageId | null;
  pageNumber: number;
  layerId: string | null;
  layerName: string | null;
  categoryName: string | null;
  room: string | null;
  linkedSpaceId: string | null;
  linkedSpaceName: string | null;
  itemKind: ItemKind | null;
  itemKindLabel: string | null;
  spaceKind: SpaceKind | null;
  spaceKindLabel: string | null;
  spaceNumber: string | null;
  unit: string | null;
  valueText: string | null;
  value: number | null;
  fields: TakeoffRowUnderlagField[];
}
/** Included entry using the schedule signed/prefixed subtract convention. */
export interface TakeoffRowUnderlagIncludedEntry {
  kind: "measurement" | "manualArea";
  ref: SelectionRef | null;
  entityId: string;
  itemKind: ItemKind | null;
  label: string;
  /** Signed display text; subtract entries carry the subtract prefix and empty stays empty. */
  valueText: string;
  unit: string;
  /** Signed numeric value (negative for subtract entries), or null when unavailable. */
  value: number | null;
  /** True for deduction entries; `valueText` and `value` already carry the sign. */
  subtract: boolean;
}
export interface TakeoffRowUnderlagExcludedGroup {
  reason: TraceReason;
  /** Row-scope reasons belong to this row/its links; schedule-scope reasons do not. */
  scope: "row" | "schedule";
  refs: SelectionRef[];
  entityIds: string[];
  sampleNames: string[];
  count: number;
}
export interface TakeoffRowUnderlagExcluded {
  /** Exclusions attributable to the selected row (space links). */
  row: TakeoffRowUnderlagExcludedGroup[];
  /** Schedule-level trace exclusions; applies to the table, not this row alone. */
  schedule: TakeoffRowUnderlagExcludedGroup[];
}
export type TakeoffRowUnderlagNoticeCode =
  | "staleSource"
  | "rowNotInResult"
  | "missingSpace"
  | "missingArea"
  | "manualArea"
  | "manualAreaUnused"
  | "missingScale"
  | "clampedArea";
export interface TakeoffRowUnderlagNotice {
  code: TakeoffRowUnderlagNoticeCode;
  severity: "info" | "warning";
  warning?: SpaceAreaWarning;
  count?: number;
  spaceId?: string;
  itemRef?: SelectionRef;
  amount?: number | null;
}
export interface TakeoffRowUnderlagGrouping {
  field: ScheduleFieldRef | null;
  fieldLabel: string | null;
  invalid: boolean;
  grouped: boolean;
  path: string[];
  label: string | null;
}
export type TakeoffRowUnderlagSpaceArea = Omit<SpaceArea, "links">;
export type TakeoffRowUnderlagItemTarget = SelectionRef & { pageId: PageId; live: boolean };
export type TakeoffRowUnderlagPageTarget = { pageId: PageId; page: number; live: boolean };
export type TakeoffRowUnderlagRevealTarget =
  | ({ kind: "item" } & TakeoffRowUnderlagItemTarget)
  | ({ kind: "page" } & TakeoffRowUnderlagPageTarget);
export type TakeoffRowUnderlagSpaceTarget = { spaceId: string; live: boolean };
export interface TakeoffRowUnderlagNavigation {
  reveal: TakeoffRowUnderlagRevealTarget | null;
  properties: TakeoffRowUnderlagItemTarget | null;
  space: TakeoffRowUnderlagSpaceTarget | null;
}
export type TakeoffRowSpaceLinkReason =
  "grouped" | "nonMeasurement" | "nonArea" | "locked" | "hidden" | "missing" | "other";
export type TakeoffRowSpaceLinkResolution =
  | {
      eligible: true;
      reason: null;
      ref: SelectionRef;
      pageId: PageId;
      /** Current stored space link on the measurement, or null when unlinked. */
      spaceId: string | null;
    }
  | {
      eligible: false;
      reason: TakeoffRowSpaceLinkReason;
      ref: SelectionRef | null;
      pageId: PageId | null;
      spaceId: string | null;
    };
export interface TakeoffRowUnderlag {
  rowId: string;
  source: ScheduleSource;
  identity: TakeoffRowUnderlagIdentity;
  basics: TakeoffRowUnderlagBasics;
  grouping: TakeoffRowUnderlagGrouping;
  included: TakeoffRowUnderlagIncludedEntry[];
  excluded: TakeoffRowUnderlagExcluded;
  notices: TakeoffRowUnderlagNotice[];
  /** Present for live space rows with derived space-area data; null otherwise. */
  spaceArea: TakeoffRowUnderlagSpaceArea | null;
  navigation: TakeoffRowUnderlagNavigation;
  /** Minimal pure L4a3 link eligibility metadata for this row. */
  link: TakeoffRowSpaceLinkResolution;
}
export interface TakeoffRowUnderlagInput {
  project: Project | null | undefined;
  schedule: ScheduleDefinition | null | undefined;
  /** Resolved view or raw session state; omitted uses the saved definition. */
  view?: ResolvedScheduleView | Partial<ScheduleViewState> | null;
  /** Current computed result; omitted computes from the resolved view. */
  result?: ScheduleResult | null;
  rowId?: string | null;
}
export interface ResolvedUnderlagRow {
  rowId: string;
  row: ScheduleRow | null;
  source: ScheduleSource;
  entityId: string;
  measurement: { layer: Layer; item: MarkupItem } | null;
  space: Space | null;
  links: SpaceMeasurement[];
}
export interface TakeoffRowSpaceLinkInput {
  project: Project | null | undefined;
  schedule: Pick<ScheduleDefinition, "source"> | null | undefined;
  result: Pick<ScheduleResult, "source" | "rowMode" | "rows"> | null | undefined;
  rowId: unknown;
}
