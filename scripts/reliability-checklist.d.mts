export interface ReliabilityRow {
  id: string;
  trigger: string;
  patterns: readonly RegExp[];
  check: string;
  incident: string;
}
export declare const RELIABILITY_ROWS: readonly ReliabilityRow[];
export declare function selectReliabilityRows(
  files: readonly string[],
  rows?: readonly ReliabilityRow[],
): Array<ReliabilityRow & { files: string[] }>;
export declare function formatReliabilityChecklist(
  rows: ReadonlyArray<ReliabilityRow & { files: string[] }>,
): string;
