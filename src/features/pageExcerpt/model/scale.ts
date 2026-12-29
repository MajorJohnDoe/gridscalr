import { MANUAL_SCALE_POINTS_PER_METER } from "../../../model/calibration";

export interface DerivedExcerptScale {
  pointsPerMeter: number;
  /** Manual 1:N ratio stored on the new page. */
  ratio: number;
}

/**
 * Effective scale after the crop is placed on the target page. A source
 * calibration is required; an uncalibrated source stays not-to-scale.
 */
export function deriveExcerptScale(
  sourcePointsPerMeter: number | null | undefined,
  cropWidth: number,
  targetWidth: number,
): DerivedExcerptScale | null {
  if (
    typeof sourcePointsPerMeter !== "number" ||
    !Number.isFinite(sourcePointsPerMeter) ||
    sourcePointsPerMeter <= 0 ||
    !Number.isFinite(cropWidth) ||
    cropWidth <= 0 ||
    !Number.isFinite(targetWidth) ||
    targetWidth <= 0
  ) {
    return null;
  }
  const pointsPerMeter = sourcePointsPerMeter * (targetWidth / cropWidth);
  if (!Number.isFinite(pointsPerMeter) || pointsPerMeter <= 0) return null;
  const ratio = MANUAL_SCALE_POINTS_PER_METER / pointsPerMeter;
  if (!Number.isFinite(ratio) || ratio <= 0) return null;
  return { pointsPerMeter, ratio };
}
