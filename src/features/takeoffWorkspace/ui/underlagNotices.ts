import { t, type MessageKey } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import type {
  TakeoffRowUnderlag,
  TakeoffRowUnderlagNotice,
  TakeoffRowUnderlagSpaceArea,
} from "../model/underlag";

/**
 * Localized notice and space-area summary copy for the Radens underlag
 * inspector. Every line maps one-to-one to the pure underlag result.
 */

export interface UnderlagNoticeLine {
  code: TakeoffRowUnderlagNotice["code"];
  severity: TakeoffRowUnderlagNotice["severity"];
  text: string;
}

export interface UnderlagSpaceAreaSummary {
  areaText: string;
  sourceLabel: string;
  pillClass: string;
  warnings: string[];
  lines: string[];
}

function areaText(value: number): string {
  return t("spaces.areaValue", { area: formatNumber(value, 2) });
}

function noticeText(notice: TakeoffRowUnderlagNotice): string {
  switch (notice.code) {
    case "staleSource": {
      const id = notice.itemRef?.itemId || notice.spaceId || "";
      return id
        ? t("takeoffWorkspace.inspector.notice.staleSourceId", { id })
        : t("takeoffWorkspace.inspector.notice.staleSource");
    }
    case "rowNotInResult":
      return t("takeoffWorkspace.inspector.notice.rowNotInResult");
    case "missingSpace":
      return notice.spaceId
        ? t("takeoffWorkspace.inspector.notice.missingSpaceId", { id: notice.spaceId })
        : t("takeoffWorkspace.inspector.notice.missingSpaceNone");
    case "missingArea": {
      const warning = notice.warning;
      if (warning === "hiddenOnly" && typeof notice.count === "number") {
        return t("takeoffWorkspace.inspector.notice.missingArea.hiddenOnly", {
          count: notice.count,
        });
      }
      if (warning === "excludedOnly" && typeof notice.count === "number") {
        return t("takeoffWorkspace.inspector.notice.missingArea.excludedOnly", {
          count: notice.count,
        });
      }
      return warning
        ? t(`spaces.warning.${warning}` as MessageKey)
        : t("spaces.warning.noMeasurement");
    }
    case "manualArea":
      return typeof notice.amount === "number"
        ? t("takeoffWorkspace.inspector.notice.manualArea", { area: areaText(notice.amount) })
        : t("spaces.area.manual");
    case "manualAreaUnused":
      return typeof notice.amount === "number"
        ? t("takeoffWorkspace.inspector.notice.manualAreaUnused", {
            area: areaText(notice.amount),
          })
        : t("spaces.manualUnused");
    case "missingScale":
      if (notice.warning === "noScale" || typeof notice.spaceId === "string") {
        return typeof notice.count === "number"
          ? t("takeoffWorkspace.inspector.notice.missingScaleSpace", { count: notice.count })
          : t("spaces.warning.noScale");
      }
      return t("takeoffWorkspace.inspector.notice.missingScale");
    case "clampedArea": {
      const area =
        typeof notice.amount === "number" ? areaText(notice.amount) : t("spaces.area.missing");
      return typeof notice.count === "number"
        ? t("takeoffWorkspace.inspector.notice.clampedAreaCount", { area, count: notice.count })
        : t("takeoffWorkspace.inspector.notice.clampedArea", { area });
    }
  }
}

export function underlagNoticeLines(underlag: TakeoffRowUnderlag): UnderlagNoticeLine[] {
  return underlag.notices.map((notice) => ({
    code: notice.code,
    severity: notice.severity,
    text: noticeText(notice),
  }));
}

export function underlagSpaceAreaSummary(
  area: TakeoffRowUnderlagSpaceArea,
): UnderlagSpaceAreaSummary {
  const warnings: string[] = [];
  if (area.warning) warnings.push(t(`spaces.warning.${area.warning}` as MessageKey));
  if (area.manualUnused) warnings.push(t("spaces.manualUnused"));
  if (area.clamped) warnings.push(t("takeoffWorkspace.inspector.spaceArea.clamped"));
  const lines: string[] = [];
  if (area.measurementCount > 0) {
    lines.push(t("takeoffWorkspace.inspector.spaceArea.counted", { count: area.measurementCount }));
  }
  if (area.hiddenCount > 0) {
    lines.push(t("takeoffWorkspace.inspector.spaceArea.hidden", { count: area.hiddenCount }));
  }
  if (area.excludedCount > 0) {
    lines.push(t("takeoffWorkspace.inspector.spaceArea.excluded", { count: area.excludedCount }));
  }
  if (area.uncalibratedCount > 0) {
    lines.push(
      t("takeoffWorkspace.inspector.spaceArea.uncalibrated", { count: area.uncalibratedCount }),
    );
  }
  if (typeof area.manualM2 === "number") {
    lines.push(
      t("takeoffWorkspace.inspector.spaceArea.manualAvailable", { area: areaText(area.manualM2) }),
    );
  }
  return {
    areaText: typeof area.areaM2 === "number" ? areaText(area.areaM2) : t("spaces.areaMissing"),
    sourceLabel: t(`spaces.area.${area.source}` as MessageKey),
    pillClass:
      area.source === "missing" ? "is-warn" : area.source === "measured" ? "is-accent" : "",
    warnings,
    lines,
  };
}
