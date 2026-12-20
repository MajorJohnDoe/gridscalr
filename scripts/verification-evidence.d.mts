export declare const EVIDENCE_MARKER: string;
export declare function verificationEvidenceMode(
  value: unknown,
): "off" | "observe" | "enforce";
export interface VerificationEvidenceEntry {
  line: number;
  command: string;
  exitCode: number;
  artifact: string;
}
export interface VerificationEvidenceResult {
  entries: VerificationEvidenceEntry[];
  problems: string[];
}
export declare function parseVerificationEvidence(text: string): VerificationEvidenceResult;
export declare function evaluateVerificationEvidence(
  text: string,
): VerificationEvidenceResult & { ok: boolean };
export declare function evidenceExitCode(
  result: { ok?: boolean } | null | undefined,
  mode: "off" | "observe" | "enforce",
): number;
