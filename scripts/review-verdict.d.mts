export interface ReviewComment {
  id?: number | null;
  body?: string | null;
  created_at?: string | null;
}

export interface ParsedReviewComment {
  id: number | null;
  createdAt: string | null;
  reviewedCommit: string | null;
  verdict: string | null;
  openP12: string | null;
  reviewer: string | null;
  findings: string | null;
}

export interface ReviewResult {
  ok: boolean;
  reason: string;
  reviewedCommit?: string;
  verdict?: string;
}

export const REVIEW_MARKER: string;

export function parseReviewComment(comment: ReviewComment | null | undefined): ParsedReviewComment | null;

export function evaluateReviewComments(
  comments: readonly ReviewComment[],
  headSha: string,
): ReviewResult;

export function verdictExitCode(result: Pick<ReviewResult, "ok">, enforce: boolean): number;

export function reviewEnforceEnabled(value: string | undefined): boolean;
