import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION } from "../../src/model/types";

/**
 * Schema 28 is the frozen 1.0 project-file format (issue #430).
 *
 * Changing this constant is a format decision, not a routine bump. It requires a
 * deterministic migration from 28, a committed fixture for the new schema,
 * round-trip and determinism tests, the extended corpus, and the schema status
 * lines in docs/project-file.md, README.md, docs/roadmap.md and AGENTS.md.
 */
const FROZEN_SCHEMA_VERSION = 28;

const FIXTURE_DIR = new URL("../../fixtures/legacy/", import.meta.url);
const PROJECT_FILE_DOC = new URL("../../docs/project-file.md", import.meta.url);

const FREEZE_BROKEN = [
  `SCHEMA_VERSION moved away from the frozen 1.0 schema ${FROZEN_SCHEMA_VERSION}.`,
  "The 1.0 format is a promise, not a routine bump.",
  "A later schema needs a deterministic migration from 28, a committed fixture for the new",
  "schema, round-trip and determinism tests, the extended 1..N corpus, and updated status",
  "lines in docs/project-file.md, README.md, docs/roadmap.md and AGENTS.md.",
  "When that work is complete, raise FROZEN_SCHEMA_VERSION here in the same change.",
].join(" ");

/** Files are named schema-<version>.gridscalr or schema-<version>-<variant>.gridscalr. */
function committedFixtureVersions(): Map<number, string[]> {
  const versions = new Map<number, string[]>();
  for (const file of readdirSync(FIXTURE_DIR)) {
    const match = /^schema-(\d+)(?:-[a-z0-9-]+)?\.gridscalr$/.exec(file);
    if (!match) continue;
    const version = Number(match[1]);
    versions.set(version, [...(versions.get(version) ?? []), file]);
  }
  return versions;
}

describe("frozen 1.0 schema", () => {
  it("pins SCHEMA_VERSION to the frozen 1.0 schema", () => {
    expect(SCHEMA_VERSION, FREEZE_BROKEN).toBe(FROZEN_SCHEMA_VERSION);
  });

  it("has a committed fixture for every schema from 1 to the frozen version", () => {
    const versions = committedFixtureVersions();
    const missing = Array.from({ length: FROZEN_SCHEMA_VERSION }, (_, index) => index + 1).filter(
      (version) => !versions.has(version),
    );
    expect(
      missing,
      `The committed migration corpus must run from schema 1 to ${FROZEN_SCHEMA_VERSION}. ` +
        `Add fixtures/legacy/schema-<version>.gridscalr for: ${missing.join(", ") || "none"}. ` +
        "The corpus extends; it is never replaced.",
    ).toEqual([]);
  });

  it("names every fixture for the schema version it actually stores", () => {
    for (const [version, files] of committedFixtureVersions()) {
      for (const file of files) {
        const raw = JSON.parse(readFileSync(new URL(file, FIXTURE_DIR), "utf8")) as {
          schemaVersion?: unknown;
        };
        expect(
          raw.schemaVersion,
          `${file} is named for schema ${version} but stores schemaVersion ${String(raw.schemaVersion)}.`,
        ).toBe(version);
      }
    }
  });

  it("keeps the documented freeze marker in step with the code", () => {
    const docs = readFileSync(PROJECT_FILE_DOC, "utf8");
    const marker = /<!--\s*schema-freeze:\s*(\d+)\s*-->/.exec(docs);
    expect(
      marker,
      `docs/project-file.md must carry <!-- schema-freeze: ${FROZEN_SCHEMA_VERSION} --> ` +
        "in its Frozen 1.0 format section so the document cannot drift from the constant.",
    ).not.toBeNull();
    expect(
      Number(marker![1]),
      "The documented schema freeze marker disagrees with FROZEN_SCHEMA_VERSION. " +
        "Move the marker and every status line together with the format decision.",
    ).toBe(FROZEN_SCHEMA_VERSION);
  });
});
