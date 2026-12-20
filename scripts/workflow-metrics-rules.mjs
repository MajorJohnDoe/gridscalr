/**
 * Pure parser and aggregation rules for `scripts/workflow-metrics.mjs`.
 * Deterministic and side-effect free so the synthetic-fixture tests never need
 * network, credentials or a GitHub token.
 */

export const LOCAL_ONLY_FIELDS = Object.freeze(["workerContextTokens", "compactions"]);

function round1(value) {
  return Math.round(value * 10) / 10;
}

/** Linear-interpolation percentile; null for an empty sample. */
export function percentile(values, p) {
  const sorted = [...values].filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const clamped = Math.min(1, Math.max(0, p));
  const position = (sorted.length - 1) * clamped;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const weight = position - lower;
  return round1(sorted[lower] + (sorted[upper] - sorted[lower]) * weight);
}

function secondsBetween(start, end) {
  if (!start || !end) return null;
  const ms = Date.parse(end) - Date.parse(start);
  if (!Number.isFinite(ms) || ms < 0) return null;
  return ms / 1000;
}

/**
 * Classifies a CI run as the full lane when a coverage/browser/full-gate step
 * ran on the frontend job, its split guards job or a browser shard, otherwise
 * the fast lane. Accepts one job object (the pre-shard shape) or a job array.
 */
export function classifyRunLane(frontendJob) {
  const jobs = Array.isArray(frontendJob) ? frontendJob : [frontendJob];
  const steps = jobs.flatMap((job) => (Array.isArray(job?.steps) ? job.steps : []));
  const fullMarkers =
    /coverage|install chromium|browser smoke|accessibility|touch targets|ui scale|visual regression|performance budget|full gate|open-pages tab|project import|canvas regression|count workflow|touch regression|csp regression/i;
  const ranFull = steps.some(
    (step) =>
      step?.conclusion !== "skipped" &&
      typeof step?.name === "string" &&
      fullMarkers.test(step.name),
  );
  return ranFull ? "full" : "fast";
}

/** Aggregates CI run durations and outcomes per fast/full lane. */
export function summarizeRuns(runs = []) {
  const groups = new Map();
  for (const run of runs) {
    const lane = run?.lane === "full" ? "full" : run?.lane === "fast" ? "fast" : "other";
    if (!groups.has(lane)) groups.set(lane, []);
    groups.get(lane).push(run);
  }
  const order = { fast: 0, full: 1, other: 2 };
  const lanes = [...groups.keys()]
    .sort((left, right) => order[left] - order[right])
    .map((lane) => {
      const items = groups.get(lane);
      const cancelled = items.filter((run) => run.conclusion === "cancelled").length;
      // Duration percentiles exclude cancelled runs: an aborted run's elapsed
      // time says nothing about how long the lane takes to complete.
      const durations = items
        .filter((run) => run.conclusion !== "cancelled")
        .map((run) => secondsBetween(run.createdAt, run.updatedAt))
        .filter((value) => value !== null);
      const success = items.filter((run) => run.conclusion === "success").length;
      const failed = items.length - cancelled - success;
      const percent = (count) => (items.length ? round1((count / items.length) * 100) : 0);
      return {
        lane,
        count: items.length,
        success,
        failed,
        cancelled,
        failedPercent: percent(failed),
        cancelledPercent: percent(cancelled),
        p50Seconds: percentile(durations, 0.5),
        p95Seconds: percentile(durations, 0.95),
      };
    });
  return { total: runs.length, lanes };
}

/** Counts revert subjects (`Revert "..."`, `revert: ...`). */
export function countReverts(subjects = []) {
  return subjects.filter((subject) => /^revert\b/i.test(String(subject).trim())).length;
}

/** Parses one `<!-- gridscalr-review -->` verdict comment; null when absent. */
export function parseVerdictComment(body) {
  if (typeof body !== "string" || !body.includes("<!-- gridscalr-review -->")) return null;
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const field = (label) => {
    const pattern = new RegExp(`^\\s*${label}\\s*:\\s*(.*)$`, "i");
    for (const line of lines) {
      const match = pattern.exec(line);
      if (match) return match[1].trim();
    }
    return null;
  };
  const findingsText = field("Findings") ?? "";
  let findingsCount = 0;
  if (findingsText && !/^none\b/i.test(findingsText)) {
    const numeric = /(\d+)/.exec(findingsText);
    findingsCount = numeric
      ? Number(numeric[1])
      : lines.filter((line) => /^\s*[-*]\s*\S/.test(line)).length;
  }
  return {
    reviewedCommit: field("Reviewed-commit"),
    verdict: field("Verdict")?.toLowerCase() ?? null,
    openP1P2: field("Open P1/P2"),
    reviewer: field("Reviewer"),
    findings: findingsText,
    findingsCount,
  };
}

function inPullWindow(run, pull) {
  if (!run?.headBranch || !pull?.headRefName || run.headBranch !== pull.headRefName) return false;
  if (!run.createdAt || !pull.createdAt || !pull.mergedAt) return true;
  const created = Date.parse(run.createdAt);
  return created >= Date.parse(pull.createdAt) && created <= Date.parse(pull.mergedAt);
}

/** PR size, review rounds/findings, review->merge time and CI runs per PR. */
export function summarizePulls(pulls = [], runs = []) {
  const merged = pulls.filter((pull) => pull?.mergedAt);
  const sizes = [];
  const files = [];
  const reviewToMergeHours = [];
  let roundsTotal = 0;
  let findingsTotal = 0;
  let runsTotal = 0;
  const verdicts = { pass: 0, "pass-with-findings": 0, fail: 0, other: 0 };
  for (const pull of merged) {
    sizes.push((pull.additions ?? 0) + (pull.deletions ?? 0));
    files.push(pull.changedFiles ?? 0);
    const comments = Array.isArray(pull.comments) ? pull.comments : [];
    const parsed = comments.map((comment) => ({
      comment,
      parsed: parseVerdictComment(comment?.body),
    }));
    const verdictComments = parsed.filter((entry) => entry.parsed);
    roundsTotal += verdictComments.length;
    for (const entry of verdictComments) {
      findingsTotal += entry.parsed.findingsCount;
      const verdict = entry.parsed.verdict;
      if (verdict && Object.hasOwn(verdicts, verdict)) verdicts[verdict] += 1;
      else verdicts.other += 1;
    }
    const reviewTimes = [
      ...(Array.isArray(pull.reviews) ? pull.reviews : []).map((review) => review?.submittedAt),
      ...verdictComments.map((entry) => entry.comment?.createdAt),
    ]
      .filter(Boolean)
      .sort();
    if (reviewTimes.length > 0) {
      const hours = secondsBetween(reviewTimes[0], pull.mergedAt);
      if (hours !== null) reviewToMergeHours.push(hours / 3600);
    }
    runsTotal += (runs ?? []).filter((run) => inPullWindow(run, pull)).length;
  }
  const average = (values) =>
    values.length ? round1(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
  return {
    mergedCount: merged.length,
    size: {
      medianLines: percentile(sizes, 0.5),
      p95Lines: percentile(sizes, 0.95),
      averageLines: average(sizes),
      averageChangedFiles: average(files),
    },
    runsPerMergedPr: {
      total: runsTotal,
      average: merged.length ? round1(runsTotal / merged.length) : null,
    },
    reviewRounds: {
      total: roundsTotal,
      averagePerPull: merged.length ? round1(roundsTotal / merged.length) : null,
    },
    findings: {
      total: findingsTotal,
      averagePerPull: merged.length ? round1(findingsTotal / merged.length) : null,
      verdicts,
    },
    reviewToMergeHours: {
      samples: reviewToMergeHours.length,
      median: percentile(reviewToMergeHours, 0.5),
      p95: percentile(reviewToMergeHours, 0.95),
      average: average(reviewToMergeHours),
    },
  };
}

function localOnlySummary(provided = {}) {
  const result = {};
  for (const field of LOCAL_ONLY_FIELDS) {
    result[field] =
      provided?.[field] === undefined
        ? { available: false, reason: "Local-only telemetry; not collected from GitHub or git." }
        : { available: true, value: provided[field] };
  }
  return result;
}

/** Counts lines and bytes for an AGENTS.md text (trailing newline ends a line). */
export function textSize(text) {
  const value = String(text ?? "");
  const lines = value === "" ? 0 : value.split("\n").length - (value.endsWith("\n") ? 1 : 0);
  return { lines, bytes: Buffer.byteLength(value, "utf8") };
}

/** Pure full report from normalized input; CLI and tests both call this. */
export function buildMetricsReport(input = {}) {
  const runs = input.ciRuns ?? input.ci?.runs ?? [];
  return {
    ci: summarizeRuns(runs),
    pulls: summarizePulls(input.pulls ?? [], runs),
    reverts: countReverts(input.commitSubjects ?? []),
    agents: {
      lines: input.agents?.lines ?? null,
      bytes: input.agents?.bytes ?? null,
    },
    localOnly: localOnlySummary(input.localOnly),
  };
}

/** Deterministic human-readable summary of a report. */
export function formatMetricsReport(report) {
  const lines = ["GridScalr agent workflow metrics", `CI runs: ${report.ci.total}`];
  for (const lane of report.ci.lanes) {
    lines.push(
      `  ${lane.lane}: ${lane.count} runs, p50 ${lane.p50Seconds ?? "n/a"}s, ` +
        `p95 ${lane.p95Seconds ?? "n/a"}s, failed ${lane.failedPercent}%, cancelled ${lane.cancelledPercent}%`,
    );
  }
  const pulls = report.pulls;
  lines.push(
    `Merged PRs: ${pulls.mergedCount}`,
    `PR size: median ${pulls.size.medianLines ?? "n/a"} lines, p95 ${pulls.size.p95Lines ?? "n/a"} lines, ` +
      `average ${pulls.size.averageChangedFiles ?? "n/a"} files`,
    `Runs per merged PR: average ${pulls.runsPerMergedPr.average ?? "n/a"} (${pulls.runsPerMergedPr.total} total)`,
    `Review rounds: ${pulls.reviewRounds.total} total, average ${pulls.reviewRounds.averagePerPull ?? "n/a"} per PR`,
    `Findings: ${pulls.findings.total} total, average ${pulls.findings.averagePerPull ?? "n/a"} per PR ` +
      `(pass ${pulls.findings.verdicts.pass}, pass-with-findings ${pulls.findings.verdicts["pass-with-findings"]}, fail ${pulls.findings.verdicts.fail})`,
    `Review -> merge: median ${pulls.reviewToMergeHours.median ?? "n/a"} h, p95 ${pulls.reviewToMergeHours.p95 ?? "n/a"} h`,
    `Reverts: ${report.reverts}`,
    `AGENTS.md: ${report.agents.lines ?? "n/a"} lines, ${report.agents.bytes ?? "n/a"} bytes`,
  );
  for (const field of LOCAL_ONLY_FIELDS) {
    const entry = report.localOnly[field];
    lines.push(
      `Local-only ${field}: ${entry.available ? entry.value : `unavailable (${entry.reason})`}`,
    );
  }
  return lines.join("\n");
}
