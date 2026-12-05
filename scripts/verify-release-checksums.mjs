/**
 * Verifies the merged `SHA256SUMS.txt` against the artifacts CI just built.
 *
 * The `checksums` job downloads every platform artifact, merges the per-platform
 * listings and runs this script. It recomputes each file's SHA-256 and requires
 * the listing and the artifact set to match in both directions: no artifact
 * without a line, no line without an artifact, and no wrong hash. Windows is
 * mandatory, so a release without the portable `.exe`, the NSIS installer and
 * the MSI fails. macOS and Linux are best-effort: a platform that produced no
 * artifact is named in the log and the step summary instead of failing the
 * release. The macOS names are still required whenever macOS produced files, so
 * a renamed or dropped DMG fails here as well as in the macOS job.
 *
 * This is the job that proves the published checksum file covers every artifact
 * that was actually published; see `docs/releasing.md` section 5.
 */
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BEST_EFFORT_PLATFORMS,
  MANDATORY_PLATFORM,
  PLATFORM_LABELS,
  classifyReleaseArtifacts,
  describeIssues,
  requiredChecksumNames,
  verifyChecksumListing,
} from "./release-artifact-rules.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function argument(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} needs a value.`);
  return value;
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** Collects every downloaded artifact by file name; per-platform folders flatten. */
function collectArtifacts(directory, files) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      collectArtifacts(path, files);
      continue;
    }
    if (/^SHA256SUMS.*\.txt$/.test(entry.name)) continue;
    if (files.has(entry.name)) {
      throw new Error(`Two downloaded artifacts share the name ${entry.name}.`);
    }
    files.set(entry.name, sha256(path));
  }
  return files;
}

function platformSummary(platforms) {
  const rows = [`| ${PLATFORM_LABELS[MANDATORY_PLATFORM]} | mandatory | yes |`];
  for (const platform of BEST_EFFORT_PLATFORMS) {
    const published = platforms.present.includes(platform) ? "yes" : "no — not produced";
    rows.push(`| ${PLATFORM_LABELS[platform]} | best-effort | ${published} |`);
  }
  return [
    "## Release platforms",
    "",
    "| Platform | Policy | Published |",
    "| --- | --- | --- |",
    ...rows,
    "",
    "A missing best-effort platform is named here, in the workflow log and in",
    "the release notes. Windows is mandatory; a Windows build failure fails the",
    "release.",
    "",
  ].join("\n");
}

const sumsPath = resolve(root, argument("--sums", "SHA256SUMS.txt"));
const artifactsDir = resolve(root, argument("--artifacts", "artifacts"));
const packagePath = resolve(root, argument("--package", "package.json"));

if (!existsSync(sumsPath)) {
  console.error(`::error::Missing merged checksum file ${sumsPath}.`);
  process.exit(1);
}
if (!existsSync(artifactsDir)) {
  console.error(`::error::Missing downloaded artifacts folder ${artifactsDir}.`);
  process.exit(1);
}

const version = JSON.parse(readFileSync(packagePath, "utf8")).version;
const files = collectArtifacts(artifactsDir, new Map());
const platforms = classifyReleaseArtifacts([...files.keys()]);

if (!platforms.mandatoryPresent) {
  console.error(
    "::error::Windows is the mandatory release platform and no Windows artifacts were downloaded. The release cannot continue.",
  );
  process.exit(1);
}

for (const platform of platforms.missingBestEffort) {
  console.log(
    `::warning::${PLATFORM_LABELS[platform]} is best-effort and produced no artifacts; the release is published without it.`,
  );
}

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, platformSummary(platforms));
}

for (const [name, hash] of files) console.log(`${hash}  ${name}`);

const listing = verifyChecksumListing({
  text: readFileSync(sumsPath, "utf8"),
  files: Object.fromEntries(files),
  requiredNames: requiredChecksumNames({ version, present: platforms.present }),
});

if (!listing.ok) {
  console.error(`Merged checksum file ${sumsPath} does not match the artifacts:`);
  console.error(describeIssues(listing.issues));
  console.log(
    "::error::The merged SHA256SUMS.txt does not cover the downloaded release artifacts.",
  );
  process.exit(1);
}

const published = platforms.present.map((platform) => PLATFORM_LABELS[platform]).join(", ");
console.log(
  `Merged SHA256SUMS.txt verified: ${listing.entries.length} artifacts from ${published}.`,
);
if (platforms.missingBestEffort.length > 0) {
  console.log(
    `Not published (best-effort): ${platforms.missingBestEffort
      .map((platform) => PLATFORM_LABELS[platform])
      .join(", ")}.`,
  );
}
