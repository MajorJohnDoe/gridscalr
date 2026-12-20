/**
 * Verifies that the exact head commit of a pull request has a recorded
 * independent review verdict. The `<-- gridscalr-review -->` comment is read
 * from the PR, where the conductor posts it after the reviewer reports.
 *
 * The script is self-contained so CI can run the copy from the base commit
 * instead of executing a pull request's own version of the check. Missing or
 * stale verdicts fail closed once REVIEW_VERDICT_ENFORCE is "true"; before
 * that the job runs in observe mode and reports a warning without failing.
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const REVIEW_MARKER = "<!-- gridscalr-review -->";
const FULL_SHA = /^[0-9a-f]{40}$/i;
const PASSING_VERDICTS = new Set(["pass", "pass-with-findings"]);

function field(body, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`^\\s*${escaped}\\s*:\\s*(.*?)\\s*$`, "im").exec(body);
  return match ? match[1].trim() : null;
}

/** Parses one GitHub issue-comment object if it carries the review marker. */
export function parseReviewComment(comment) {
  const body = typeof comment?.body === "string" ? comment.body : "";
  if (!body.includes(REVIEW_MARKER)) return null;
  return {
    id: Number.isFinite(comment?.id) ? comment.id : null,
    createdAt: typeof comment?.created_at === "string" ? comment.created_at : null,
    reviewedCommit: field(body, "Reviewed-commit"),
    verdict: field(body, "Verdict")?.toLowerCase() ?? null,
    openP12: field(body, "Open P1/P2"),
    reviewer: field(body, "Reviewer"),
    findings: field(body, "Findings"),
  };
}

function commentOrder(comment) {
  const timestamp = comment.createdAt ? Date.parse(comment.createdAt) : 0;
  return [Number.isFinite(timestamp) ? timestamp : 0, comment.id ?? 0];
}

/**
 * The latest marked review comment decides. A pass on an older SHA is stale
 * when the head commit changes, and a later fail overrides an earlier pass.
 */
export function evaluateReviewComments(comments, headSha) {
  const reviews = comments
    .map(parseReviewComment)
    .filter(Boolean)
    .sort((left, right) => {
      const [leftTime, leftId] = commentOrder(left);
      const [rightTime, rightId] = commentOrder(right);
      return leftTime - rightTime || leftId - rightId;
    });
  const latest = reviews.at(-1);
  if (!latest) {
    return { ok: false, reason: `No ${REVIEW_MARKER} verdict comment found.` };
  }
  if (!latest.reviewedCommit || !FULL_SHA.test(latest.reviewedCommit)) {
    return {
      ok: false,
      reason: "Latest review verdict has no valid full 40-character Reviewed-commit SHA.",
    };
  }
  if (latest.reviewedCommit.toLowerCase() !== headSha.toLowerCase()) {
    return {
      ok: false,
      reason: `Review verdict is stale for ${headSha.slice(0, 12)}: it reviewed ${latest.reviewedCommit.slice(0, 12)}.`,
    };
  }
  if (!PASSING_VERDICTS.has(latest.verdict ?? "")) {
    return {
      ok: false,
      reason: `Review verdict is ${latest.verdict ?? "missing"}; expected pass or pass-with-findings.`,
    };
  }
  if ((latest.openP12 ?? "").trim().toLowerCase() !== "none") {
    return {
      ok: false,
      reason: "Review verdict must record Open P1/P2: none.",
    };
  }
  return {
    ok: true,
    reason: `Review verdict ${latest.verdict} recorded for ${headSha.slice(0, 12)}.`,
    reviewedCommit: latest.reviewedCommit,
    verdict: latest.verdict,
  };
}

/** Observe mode exits 0; enforcement turns a failed verdict into a failure. */
export function verdictExitCode(result, enforce) {
  return result.ok ? 0 : enforce ? 1 : 0;
}

export function reviewEnforceEnabled(value) {
  return value === "true";
}

function apiHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function apiJson(url, token) {
  const response = await fetch(url, { headers: apiHeaders(token) });
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status} for ${url}: ${await response.text()}`);
  }
  return response.json();
}

async function fetchComments(repo, token, pullNumber, apiBase) {
  const comments = [];
  for (let page = 1; ; page += 1) {
    const batch = await apiJson(
      `${apiBase}/repos/${repo}/issues/${pullNumber}/comments?per_page=100&page=${page}`,
      token,
    );
    if (!Array.isArray(batch)) throw new Error("GitHub issue comments response was not an array.");
    comments.push(...batch);
    if (batch.length < 100) return comments;
  }
}

async function fetchMergeGroupPulls(repo, token, headSha, apiBase) {
  const pulls = await apiJson(`${apiBase}/repos/${repo}/commits/${headSha}/pulls`, token);
  if (!Array.isArray(pulls))
    throw new Error("GitHub commit pull-requests response was not an array.");
  return pulls;
}

async function main() {
  const eventName = process.env.GITHUB_EVENT_NAME ?? "";
  const enforce = reviewEnforceEnabled(process.env.REVIEW_VERDICT_ENFORCE);
  if (eventName !== "pull_request" && eventName !== "merge_group") {
    console.log(
      `Review verdict check has no pull request target on ${eventName || "unknown"} event.`,
    );
    return;
  }
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) {
    throw new Error("Missing GITHUB_REPOSITORY or GITHUB_TOKEN.");
  }
  if (!process.env.GITHUB_EVENT_PATH) throw new Error("Missing GITHUB_EVENT_PATH.");
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const apiBase = process.env.GITHUB_API_URL ?? "https://api.github.com";
  const targets = [];

  if (eventName === "pull_request") {
    const pull = event.pull_request;
    if (!pull?.number || !pull?.head?.sha) {
      throw new Error("Pull request event has no number or head SHA.");
    }
    targets.push({ label: `PR #${pull.number}`, number: pull.number, headSha: pull.head.sha });
  } else {
    const mergeSha = event.merge_group?.head_sha;
    if (!mergeSha) throw new Error("Merge group event has no head SHA.");
    const pulls = await fetchMergeGroupPulls(repo, token, mergeSha, apiBase);
    if (pulls.length === 0) {
      throw new Error(`Could not resolve pull requests for merge group head ${mergeSha}.`);
    }
    for (const pull of pulls) {
      if (!pull?.number || !pull?.head?.sha) {
        throw new Error("An associated pull request has no number or head SHA.");
      }
      targets.push({ label: `PR #${pull.number}`, number: pull.number, headSha: pull.head.sha });
    }
  }

  let allPassed = true;
  for (const target of targets) {
    const comments = await fetchComments(repo, token, target.number, apiBase);
    const result = evaluateReviewComments(comments, target.headSha);
    if (result.ok) {
      console.log(`PASS ${target.label} ${target.headSha}: ${result.reason}`);
    } else {
      allPassed = false;
      const line = `${target.label} ${target.headSha}: ${result.reason}`;
      console.log(enforce ? `::error::${line}` : `::warning::${line}`);
    }
  }
  if (!allPassed && !enforce) {
    console.log(
      "Review verdict is in observe mode. Set the repository variable REVIEW_VERDICT_ENFORCE=true to enforce it.",
    );
  }
  process.exitCode = verdictExitCode({ ok: allPassed }, enforce);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  });
}
