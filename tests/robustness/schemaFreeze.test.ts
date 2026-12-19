import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION } from "../../src/model/types";

/**
 * Schema 34 is the current project-file format. Schema 28 was the frozen 1.0
 * format (issue #430); schema 29 superseded it additively (issue #546), schema
 * 30 superseded 29 for Verktygslådan (ADR 0018, issue #573), schema 31
 * superseded 30 additively for Tool Chest resources, content-addressed assets
 * and normalized SVG artwork (ADR 0019, issue #577), schema 32 superseded 31
 * additively for persisted local SVG clipPath data (ADR 0020, issue #601), and
 * schema 33 supersedes 32 additively for the raw SVG fallback asset/resource
 * kind (ADR 0021, issue #612), and schema 34 supersedes 33 additively for
 * ordered Tool Chest subgroups and tool membership (#624), each with a
 * deterministic migration from the previous schema. Changing this constant is a format decision, not a routine
 * bump.
 * It requires a deterministic migration from the previous schema, a committed
 * fixture for the new schema, round-trip and determinism tests, the extended
 * corpus, and the schema status lines in docs/project-file.md, README.md,
 * docs/roadmap.md and AGENTS.md.
 */
const FROZEN_SCHEMA_VERSION = 34;

const FIXTURE_DIR = new URL("../../fixtures/legacy/", import.meta.url);

/**
 * Every document that states the current schema carries a machine-checkable
 * freeze marker next to that status line. Add a file here when it starts
 * naming the schema version.
 */
const SCHEMA_STATUS_FILES = [
  { path: "docs/project-file.md", url: new URL("../../docs/project-file.md", import.meta.url) },
  { path: "README.md", url: new URL("../../README.md", import.meta.url) },
  { path: "docs/roadmap.md", url: new URL("../../docs/roadmap.md", import.meta.url) },
  { path: "AGENTS.md", url: new URL("../../AGENTS.md", import.meta.url) },
];

const FREEZE_BROKEN = [
  `SCHEMA_VERSION moved away from the current schema ${FROZEN_SCHEMA_VERSION}.`,
  "The schema format is a promise, not a routine bump.",
  "A later schema needs a deterministic migration from the previous schema, a committed fixture for the new",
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

describe("current project-file schema", () => {
  it("pins SCHEMA_VERSION to the current schema", () => {
    expect(SCHEMA_VERSION, FREEZE_BROKEN).toBe(FROZEN_SCHEMA_VERSION);
  });

  it("has a committed fixture for every schema from 1 to the current version", () => {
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

  it("keeps every documented freeze marker in step with the code", () => {
    const pattern = /<!--\s*schema-freeze:\s*(\d+)\s*-->/g;
    for (const file of SCHEMA_STATUS_FILES) {
      const markers = [...readFileSync(file.url, "utf8").matchAll(pattern)];
      expect(
        markers.length,
        `${file.path} must carry exactly one <!-- schema-freeze: ${SCHEMA_VERSION} --> marker ` +
          `next to its schema status line, found ${markers.length}.`,
      ).toBe(1);
      expect(
        Number(markers[0][1]),
        `${file.path} carries schema-freeze: ${markers[0][1]}, but the code expects schema ` +
          `${SCHEMA_VERSION}. Move the marker and the constant together with the format decision.`,
      ).toBe(SCHEMA_VERSION);
    }
  });
});
