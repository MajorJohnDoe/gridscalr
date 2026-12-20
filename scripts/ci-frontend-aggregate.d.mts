export interface FrontendAggregateNeed {
  result?: string;
  outputs?: Record<string, string | boolean | undefined>;
}

export type FrontendAggregateNeeds = Record<string, FrontendAggregateNeed>;

export const AGGREGATE_REQUIRED_JOB_IDS: readonly string[];

export function frontendAggregateProblems(input?: {
  needs?: FrontendAggregateNeeds;
  eventName?: string;
  pullRequestDraft?: boolean | string;
}): string[];
