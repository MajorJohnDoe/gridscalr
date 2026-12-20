export type LaneSummary = {
  lane: "fast" | "full" | "other";
  count: number;
  success: number;
  failed: number;
  cancelled: number;
  failedPercent: number;
  cancelledPercent: number;
  p50Seconds: number | null;
  p95Seconds: number | null;
};

export type VerdictComment = {
  reviewedCommit: string | null;
  verdict: string | null;
  openP1P2: string | null;
  reviewer: string | null;
  findings: string;
  findingsCount: number;
};

export type LocalOnlyField =
  | { available: false; reason: string }
  | { available: true; value: unknown };

export type MetricsReport = {
  ci: { total: number; lanes: LaneSummary[] };
  pulls: {
    mergedCount: number;
    size: {
      medianLines: number | null;
      p95Lines: number | null;
      averageLines: number | null;
      averageChangedFiles: number | null;
    };
    runsPerMergedPr: { total: number; average: number | null };
    reviewRounds: { total: number; averagePerPull: number | null };
    findings: {
      total: number;
      averagePerPull: number | null;
      verdicts: { pass: number; "pass-with-findings": number; fail: number; other: number };
    };
    reviewToMergeHours: {
      samples: number;
      median: number | null;
      p95: number | null;
      average: number | null;
    };
  };
  reverts: number;
  agents: { lines: number | null; bytes: number | null };
  localOnly: Record<string, LocalOnlyField>;
};

export const LOCAL_ONLY_FIELDS: readonly string[];
export function percentile(values: readonly number[], p: number): number | null;
export function classifyRunLane(frontendJob: unknown): "fast" | "full";
// Accepts a single job object or an array of jobs from `gh run view --json jobs`.
export function summarizeRuns(runs?: readonly object[]): MetricsReport["ci"];
export function countReverts(subjects?: readonly string[]): number;
export function parseVerdictComment(body: unknown): VerdictComment | null;
export function summarizePulls(
  pulls?: readonly object[],
  runs?: readonly object[],
): MetricsReport["pulls"];
export function textSize(text: unknown): { lines: number; bytes: number };
export function buildMetricsReport(input?: object): MetricsReport;
export function formatMetricsReport(report: MetricsReport): string;
