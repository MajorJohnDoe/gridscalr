/**
 * Verification-evidence check for pull requests and merge groups.
 *
 * Every PR records one or more evidence lines in the PR body or head commit
 * message:
 *
 *   - command: npm run check:local | exit: 0 | artifact: none
 *
 * The artifact may be a repository-relative path, `sha256:<64 hex>` or the
 * explicit word `none`. The parser is self-contained so CI can run the copy
 * from the base commit and never execute the pull request's own version of
 * this check.
 *
 * Rollout modes come from the repository variable VERIFICATION_EVIDENCE_MODE:
 *   off      no check, exits 0
 *   observe  default; warns and exits 0
 *   enforce  fails closed when evidence is missing or malformed
 */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const EVIDENCE_MARKER = "<!-- gridscalr-verification -->";
const ENTRY =
  /^\s*[-*]\s*command\s*:\s*(.*?)\s*\|\s*exit\s*:\s*(.*?)\s*\|\s*artifact\s*:\s*(.*?)\s*$/i;
const LOOKS_LIKE_ENTRY = /^\s*[-*]\s*command\s*:/i;
const SHA256_ARTIFACT = /^sha256:[0-9a-f]{64}$/i;

/** Normalizes the repository variable; unknown values fall back to observe. */
export function verificationEvidenceMode(value) {
  const mode = String(value ?? "")
    .trim()
    .toLowerCase();
  return mode === "off" || mode === "enforce" ? mode : "observe";
}

/** Strips HTML comments so the template's commented example is not evidence. */
function stripComments(text) {
  return String(text ?? "").replace(/<!--[\s\S]*?-->/g, "");
}

function artifactProblem(artifact) {
  if (!artifact) return "artifact is empty; use a path, sha256:<hash>, or none";
  if (/^none$/i.test(artifact)) return null;
  if (/^sha256:/i.test(artifact)) {
    return SHA256_ARTIFACT.test(artifact)
      ? null
      : "sha256 artifact must be sha256:<64 hex characters>";
  }
  if (/[<>]/.test(artifact)) return "artifact is still a placeholder";
  return null;
}

/**
 * Parses evidence entries from a PR body or commit message. Complete entries
 * are returned alongside every problem found; a body with no entries is a
 * missing-evidence problem rather than a silent pass.
 */
export function parseVerificationEvidence(text) {
  const entries = [];
  const problems = [];
  const lines = stripComments(text).replace(/\r\n?/g, "\n").split("\n");
  lines.forEach((line, index) => {
    const match = ENTRY.exec(line);
    if (!match) {
      if (LOOKS_LIKE_ENTRY.test(line)) {
        problems.push(
          `line ${index + 1}: expected "command: <cmd> | exit: <code> | artifact: <path|sha256:...|none>"`,
        );
      }
      return;
    }
    const command = match[1].trim();
    const exitText = match[2].trim();
    const artifact = match[3].trim();
    const lineProblems = [];
    if (!command || /[<>]/.test(command)) lineProblems.push("command is missing or a placeholder");
    if (!/^\d+$/.test(exitText)) lineProblems.push("exit code must be a non-negative integer");
    const artifactIssue = artifactProblem(artifact);
    if (artifactIssue) lineProblems.push(artifactIssue);
    if (lineProblems.length > 0) {
      for (const issue of lineProblems) problems.push(`line ${index + 1}: ${issue}`);
      return;
    }
    entries.push({
      line: index + 1,
      command,
      exitCode: Number(exitText),
      artifact: artifact.toLowerCase() === "none" ? "none" : artifact,
    });
  });
  if (entries.length === 0) {
    problems.push(
      "No verification evidence entries found; add at least one '- command: ... | exit: ... | artifact: ...' line.",
    );
  }
  return { entries, problems };
}

/** Evaluates one PR body or commit message. */
export function evaluateVerificationEvidence(text) {
  const { entries, problems } = parseVerificationEvidence(text);
  return { ok: problems.length === 0, entries, problems };
}

/** Observe and off exit 0; enforce fails closed. */
export function evidenceExitCode(result, mode) {
  if (result?.ok) return 0;
  return mode === "enforce" ? 1 : 0;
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

async function fetchPull(repo, token, number, apiBase) {
  return apiJson(`${apiBase}/repos/${repo}/pulls/${number}`, token);
}

async function fetchCommitMessage(repo, token, sha, apiBase) {
  const payload = await apiJson(`${apiBase}/repos/${repo}/commits/${sha}`, token);
  return typeof payload?.commit?.message === "string" ? payload.commit.message : "";
}

async function fetchMergeGroupPulls(repo, token, headSha, apiBase) {
  const pulls = await apiJson(`${apiBase}/repos/${repo}/commits/${headSha}/pulls`, token);
  if (!Array.isArray(pulls)) {
    throw new Error("GitHub commit pull-requests response was not an array.");
  }
  return pulls;
}

function localTextFile(args) {
  const index = args.indexOf("--text-file");
  if (index < 0) return null;
  return args[index + 1] ?? "";
}

async function main() {
  const args = process.argv.slice(2);
  const mode = verificationEvidenceMode(process.env.VERIFICATION_EVIDENCE_MODE);
  if (mode === "off") {
    console.log("Verification evidence check is off (VERIFICATION_EVIDENCE_MODE=off).");
    return;
  }
  const textFile = localTextFile(args);
  if (textFile !== null) {
    const result = evaluateVerificationEvidence(readFileSync(textFile, "utf8"));
    console.log(
      result.ok
        ? `PASS verification evidence: ${result.entries.length} entr${result.entries.length === 1 ? "y" : "ies"}.`
        : `FAIL verification evidence: ${result.problems.join("; ")}`,
    );
    if (!result.ok && mode === "observe") {
      console.log(
        "Verification evidence is in observe mode. Set VERIFICATION_EVIDENCE_MODE=enforce to enforce it.",
      );
    }
    process.exitCode = evidenceExitCode(result, mode);
    return;
  }
  const eventName = process.env.GITHUB_EVENT_NAME ?? "";
  if (eventName !== "pull_request" && eventName !== "merge_group") {
    console.log(
      `Verification evidence check has no pull request target on ${eventName || "unknown"} event.`,
    );
    return;
  }
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error("Missing GITHUB_REPOSITORY or GITHUB_TOKEN.");
  if (!process.env.GITHUB_EVENT_PATH) throw new Error("Missing GITHUB_EVENT_PATH.");
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const apiBase = process.env.GITHUB_API_URL ?? "https://api.github.com";
  const targets = [];

  if (eventName === "pull_request") {
    const pull = event.pull_request;
    if (!pull?.number || !pull?.head?.sha) {
      throw new Error("Pull request event has no number or head SHA.");
    }
    targets.push({
      label: `PR #${pull.number}`,
      headSha: pull.head.sha,
      body: typeof pull.body === "string" ? pull.body : "",
    });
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
      const full = await fetchPull(repo, token, pull.number, apiBase);
      targets.push({
        label: `PR #${pull.number}`,
        headSha: pull.head.sha,
        body: typeof full?.body === "string" ? full.body : "",
      });
    }
  }

  let allPassed = true;
  for (const target of targets) {
    const message = await fetchCommitMessage(repo, token, target.headSha, apiBase).catch(() => "");
    const result = evaluateVerificationEvidence(`${target.body}\n${message}`);
    if (result.ok) {
      console.log(
        `PASS ${target.label} ${target.headSha}: ${result.entries.length} evidence entr${result.entries.length === 1 ? "y" : "ies"}.`,
      );
    } else {
      allPassed = false;
      const detail = result.problems.join("; ");
      const line = `${target.label} ${target.headSha}: ${detail}`;
      console.log(mode === "enforce" ? `::error::${line}` : `::warning::${line}`);
    }
  }
  if (!allPassed && mode === "observe") {
    console.log(
      "Verification evidence is in observe mode. Set the repository variable VERIFICATION_EVIDENCE_MODE=enforce to enforce it.",
    );
  }
  process.exitCode = evidenceExitCode({ ok: allPassed }, mode);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  });
}
