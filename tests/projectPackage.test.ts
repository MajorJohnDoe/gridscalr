import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { withTestPageIds } from "./helpers/pages";
import { createProject, defaultDocument } from "../src/model/layers";
import type { DocumentRef, Project } from "../src/model/types";
import { createTemplateDocument } from "../src/features/schematics/model/sheetDocument";
import {
  DEFAULT_PACKAGE_OPTIONS,
  describePackageFailure,
  derivedCacheArchivePaths,
  documentArchivePaths,
  estimatePackageBytes,
  MAX_PACKAGE_TOTAL_BYTES,
  normalizePackageFailure,
  parsePackageManifest,
  portableProjectJson,
  safeArchiveBase,
  sourceScanArchivePaths,
  suggestedPackageFileName,
  suggestedProjectFileName,
  uniqueArchiveName,
  validatePackagedProjectJson,
  validatePackageManifest,
  type PackageManifest,
} from "../src/features/projectPackage/model";

function projectWithDocuments(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  project.name = "Level 01";
  project.documents[0].path = "/home/ana/drawings/Plan.pdf";
  project.documents[0].relativePath = "../drawings/Plan.pdf";
  project.documents[0].sha256 = "a".repeat(64);
  project.documents[0].sizeBytes = 1200;
  const facade: DocumentRef = {
    ...defaultDocument("Fasad ö.pdf", 1),
    id: "doc_facade",
    path: "C:\\Ritningar\\Fasad ö.pdf",
    relativePath: "../Ritningar/Fasad ö.pdf",
    sha256: "b".repeat(64),
    sizeBytes: 800,
  };
  const scan: DocumentRef = {
    ...defaultDocument("Site plan.tif", 1),
    id: "doc_scan",
    kind: "tiff",
    path: "/home/ana/scans/Site plan.tif",
    relativePath: "../scans/Site plan.tif",
    sha256: "c".repeat(64),
    sizeBytes: 700,
    embeddedPdf: "JVBERi0xLjQK",
  };
  project.documents.push(facade, scan);
  return project;
}

function validManifest(): PackageManifest {
  return {
    format: "gridscalr-package",
    formatVersion: 1,
    createdAt: "2026-11-01T10:00:00.000Z",
    appVersion: "0.16.1",
    projectFile: "Level 01.gridscalr",
    projectSha256: "d".repeat(64),
    projectSchema: 21,
    documents: [
      {
        file: "documents/Plan.pdf",
        sha256: "a".repeat(64),
        sizeBytes: 1200,
        kind: "pdf",
      },
      {
        file: "documents/Fasad ö.pdf",
        sha256: "b".repeat(64),
        sizeBytes: 800,
        kind: "pdf",
      },
    ],
    exports: [],
    sourceScans: [],
    derivedCaches: [],
  };
}

describe("project package model", () => {
  it("keeps template sheets out of the archive document list", () => {
    const project = projectWithDocuments();
    const sheet = createTemplateDocument("gridscalr.operation-card.frame", "A2", "Sheet A2");
    sheet.template!.fields["title.card"] = "56-01-01";
    project.documents.push(sheet);

    const paths = documentArchivePaths(project);
    expect(paths.has(sheet.id)).toBe(false);

    const json = portableProjectJson(project, paths);
    const parsed = JSON.parse(json) as {
      documents: Array<Record<string, unknown>>;
    };
    const entry = parsed.documents.find((document) => document.id === sheet.id)!;
    expect(entry.kind).toBe("template");
    expect(entry.path).toBeNull();
    expect(entry.relativePath).toBeNull();
    expect(entry.template).toMatchObject({
      id: "gridscalr.operation-card.frame",
      paper: "A2",
      fields: { "title.card": "56-01-01" },
    });
    expect(() => validatePackagedProjectJson(json)).not.toThrow();
  });

  it("suggests safe package and project file names", () => {
    const project = projectWithDocuments();
    expect(suggestedProjectFileName(project)).toBe("Level 01.gridscalr");
    expect(suggestedPackageFileName(project)).toBe("Level 01.gridscalr.zip");
    expect(safeArchiveBase("A/B: Plan?.pdf")).toBe("B_ Plan_.pdf");
    expect(safeArchiveBase("CON")).toBe("_CON");
    expect(safeArchiveBase("   ")).toBe("Document");
  });

  it("keeps document archive names unique, Unicode-friendly and long-name safe", () => {
    const project = projectWithDocuments();
    project.documents.push(
      { ...defaultDocument("Plan.pdf"), id: "doc_duplicate", path: "/tmp/Plan.pdf" },
      {
        ...defaultDocument(`${"a".repeat(220)}.pdf`),
        id: "doc_long",
        path: "/tmp/Long.pdf",
      },
    );
    const paths = [...documentArchivePaths(project).values()];
    expect(paths[0]).toBe("documents/Plan.pdf");
    expect(paths[1]).toBe("documents/Fasad ö.pdf");
    expect(paths[2]).toBe("documents/Plan-2.pdf");
    expect(paths[3].length).toBeLessThan(240);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("includes each managed drawing once and clears sender provenance", () => {
    const project = projectWithDocuments();
    const [first, second] = project.documents;
    for (const document of [first, second]) {
      document.storage = "managed";
      document.path = null;
      document.relativePath = "Level 01.drawings/Plan-aaaaaaaa.pdf";
      document.originalPath = "/home/ana/OneDrive/Plan.pdf";
      document.originalSha256 = "a".repeat(64);
    }
    const paths = documentArchivePaths(project);
    expect(paths.get(first.id)).toBe("documents/Plan.pdf");
    expect(paths.get(second.id)).toBe(paths.get(first.id));
    expect(new Set(paths.values()).size).toBe(1);

    const json = portableProjectJson(project, paths);
    const copy = JSON.parse(json) as Project;
    expect(copy.documents[0].storage).toBe("managed");
    expect(copy.documents[0].originalPath).toBeNull();
    expect(copy.documents[0].originalSha256).toBe("a".repeat(64));
    expect(JSON.stringify(copy)).not.toContain("/home/ana/OneDrive");
    expect(() => validatePackagedProjectJson(json)).not.toThrow();
  });

  it("maps only TIF documents to optional source scans", () => {
    const project = projectWithDocuments();
    expect([...sourceScanArchivePaths(project).values()]).toEqual(["source-scans/Site plan.tif"]);
  });

  it("writes a portable project without sender paths and without mutating the project", () => {
    const project = projectWithDocuments();
    const paths = documentArchivePaths(project);
    const json = portableProjectJson(project, paths);
    const copy = JSON.parse(json) as Project;

    expect(copy.documents[0].path).toBeNull();
    expect(copy.documents[0].relativePath).toBe("documents/Plan.pdf");
    expect(copy.documents[1].relativePath).toBe("documents/Fasad ö.pdf");
    expect(copy.documents[2].path).toBeNull();
    expect(copy.documents[2].relativePath).toBeNull();
    expect(copy.documents[2].embeddedPdf).toBe("JVBERi0xLjQK");
    expect(json).not.toContain("/home/ana/");
    expect(json).not.toContain("C:\\\\Ritningar");

    expect(project.documents[0].path).toBe("/home/ana/drawings/Plan.pdf");
    expect(project.documents[1].path).toBe("C:\\Ritningar\\Fasad ö.pdf");
    expect(project.documents[0].sha256).toBe("a".repeat(64));
  });

  it("updates only the packaged copy when a checksum is accepted", () => {
    const project = projectWithDocuments();
    const json = portableProjectJson(project, documentArchivePaths(project), {
      [project.documents[0].id]: { sha256: "f".repeat(64), sizeBytes: 999 },
    });
    const copy = JSON.parse(json) as Project;
    const document = copy.documents.find((entry) => entry.sha256 === "f".repeat(64));
    expect(document?.sizeBytes).toBe(999);
    expect(project.documents[0].sha256).toBe("a".repeat(64));
    expect(project.documents[0].sizeBytes).toBe(1200);
  });

  it("keeps every optional package feature off by default", () => {
    expect(DEFAULT_PACKAGE_OPTIONS).toEqual({
      includeQuantityExports: false,
      includeDrawingPdf: false,
      includeSourceScans: false,
      includeLocalToolSets: false,
      localToolSetIds: [],
    });
  });

  it("accepts a valid manifest and rejects malformed or unsafe headers", () => {
    const manifest = validManifest();
    expect(validatePackageManifest(manifest)).toEqual(manifest);
    expect(parsePackageManifest(JSON.stringify(manifest)).projectFile).toBe("Level 01.gridscalr");

    expect(() => validatePackageManifest({ ...manifest, format: "other" })).toThrow(
      /not a GridScalr project package/i,
    );
    expect(() => validatePackageManifest({ ...manifest, formatVersion: 2 })).toThrow(
      /unsupported format version/i,
    );
    expect(() =>
      validatePackageManifest({
        ...manifest,
        documents: [{ ...manifest.documents[0], file: "documents/../Plan.pdf" }],
      }),
    ).toThrow(/unsafe file name/i);
    expect(() =>
      validatePackageManifest({
        ...manifest,
        documents: [manifest.documents[0], { ...manifest.documents[0] }],
      }),
    ).toThrow(/more than once/i);
    expect(() =>
      validatePackageManifest({
        ...manifest,
        documents: [{ ...manifest.documents[0], sha256: "not-a-hash" }],
      }),
    ).toThrow(/invalid checksum/i);
    expect(() =>
      validatePackageManifest({ ...manifest, projectFile: "../../Plan.gridscalr" }),
    ).toThrow(/invalid project file/i);
  });

  it("rejects an extracted project that keeps absolute or external document links", () => {
    const valid = JSON.stringify({
      schemaVersion: 21,
      documents: [
        { path: null, relativePath: "documents/Plan.pdf", kind: "pdf" },
        { path: null, relativePath: null, kind: "tiff" },
      ],
    });
    expect(() => validatePackagedProjectJson(valid)).not.toThrow();
    expect(() =>
      validatePackagedProjectJson(
        JSON.stringify({ documents: [{ path: "/home/ana/Plan.pdf", relativePath: null }] }),
      ),
    ).toThrow(/absolute document path/i);
    expect(() =>
      validatePackagedProjectJson(
        JSON.stringify({ documents: [{ path: null, relativePath: "../Plan.pdf" }] }),
      ),
    ).toThrow(/outside documents/i);
  });

  it("normalises structured Rust failures", () => {
    expect(normalizePackageFailure({ kind: "cancelled" })).toEqual({ kind: "cancelled" });
    expect(normalizePackageFailure({ kind: "sourceOverwrite" })).toEqual({
      kind: "sourceOverwrite",
    });
    expect(
      normalizePackageFailure({
        kind: "missingSource",
        files: [{ name: "Plan.pdf", path: "/tmp/Plan.pdf" }],
      }),
    ).toEqual({
      kind: "missingSource",
      files: [{ name: "Plan.pdf", path: "/tmp/Plan.pdf" }],
    });
    expect(normalizePackageFailure(new Error("boom"))).toEqual({
      kind: "unknown",
      message: "boom",
    });
    expect(
      normalizePackageFailure({
        kind: "insufficientSpace",
        requiredBytes: 1024,
        availableBytes: 512,
      }),
    ).toEqual({ kind: "insufficientSpace", requiredBytes: 1024, availableBytes: 512 });
  });

  it("explains an extraction that does not fit on the destination volume", () => {
    expect(
      describePackageFailure({
        kind: "insufficientSpace",
        requiredBytes: 2 * 1024 * 1024,
        availableBytes: 1024 * 1024,
      }),
    ).toContain("not enough free space");
  });

  it("refuses and explains a package over the uncompressed limit", () => {
    expect(
      normalizePackageFailure({
        kind: "tooLarge",
        requiredBytes: 4096,
        maxBytes: 2048,
      }),
    ).toEqual({ kind: "tooLarge", requiredBytes: 4096, maxBytes: 2048 });
    const message = describePackageFailure({
      kind: "tooLarge",
      requiredBytes: 3 * 1024 * 1024,
      maxBytes: 2 * 1024 * 1024,
    });
    expect(message).toContain("too large for a project package");
    expect(message).toContain("3.0 MB");
    expect(message).toContain("2.0 MB");
  });

  it("estimates the known package size from the project and its sources", () => {
    const project = projectWithDocuments();
    const withScans = estimatePackageBytes(project, {
      ...DEFAULT_PACKAGE_OPTIONS,
      includeSourceScans: true,
    });
    const withoutScans = estimatePackageBytes(project, DEFAULT_PACKAGE_OPTIONS);
    expect(withoutScans).toBeGreaterThan(1200 + 800);
    expect(withScans).toBe(withoutScans + 700);
    expect(withScans).toBeLessThan(MAX_PACKAGE_TOTAL_BYTES);
  });

  it("does not double-count an embedded excerpt PDF in the size estimate", () => {
    const project = withTestPageIds(createProject(defaultDocument("Excerpt.pdf", 1)));
    const document = project.documents[0];
    document.path = null;
    document.relativePath = null;
    document.sha256 = "e".repeat(64);
    document.sizeBytes = 1_000_000;
    document.embeddedPdf = Buffer.from("excerpt bytes").toString("base64");
    const paths = documentArchivePaths(project);
    expect(paths.has(document.id)).toBe(false);
    const json = portableProjectJson(project, paths);
    const projectBytes = new TextEncoder().encode(json).byteLength;
    expect(estimatePackageBytes(project, DEFAULT_PACKAGE_OPTIONS)).toBe(projectBytes + 4096);
  });

  it("keeps the documented package limit in step with the Rust command", () => {
    const source = readFileSync(
      new URL("../src-tauri/src/package/limits.rs", import.meta.url),
      "utf8",
    );
    expect(source).toContain("MAX_TOTAL_BYTES: u64 = 2 * 1024 * 1024 * 1024;");
    expect(MAX_PACKAGE_TOTAL_BYTES).toBe(2 * 1024 * 1024 * 1024);
  });

  it("localizes the package failure headline and keeps the technical detail", () => {
    expect(describePackageFailure({ kind: "sourceOverwrite" })).toBe(
      "GridScalr will not overwrite a source drawing. Choose a different file name.",
    );
    expect(
      describePackageFailure({
        kind: "invalidPackage",
        message: "The package manifest is not valid JSON: unexpected end",
      }),
    ).toBe("The package is invalid.\n\nThe package manifest is not valid JSON: unexpected end");
    expect(describePackageFailure({ kind: "io", message: "permission denied" })).toBe(
      "The package operation failed.\n\npermission denied",
    );
    expect(describePackageFailure({ kind: "invalidPackage", message: "" })).toBe(
      "The package is invalid.",
    );
  });

  it("carries a cache-backed scan as its derived cache, never both forms", () => {
    const project = projectWithDocuments();
    const scan = project.documents[2];
    scan.embeddedPdf = undefined;
    scan.derivedPdf = {
      sourceSha256: scan.sha256,
      converterVersion: 1,
      pageCount: 1,
      relativePath: "Level 01.derived/cccccccccccccccc-v1-p1.pdf",
    };
    const caches = derivedCacheArchivePaths(project);
    expect(caches.get(scan.id)).toBe("derived/Site plan.pdf");
    expect(caches.has(project.documents[0].id)).toBe(false);

    const json = portableProjectJson(project, documentArchivePaths(project), {}, caches);
    const stored = JSON.parse(json).documents.find((entry: DocumentRef) => entry.id === scan.id);
    expect(stored.path).toBeNull();
    expect(stored.relativePath).toBeNull();
    expect(stored.embeddedPdf).toBeUndefined();
    expect(stored.derivedPdf.relativePath).toBe("derived/Site plan.pdf");
    expect(stored.derivedPdf.sourceSha256).toBe(scan.sha256);

    // The estimate counts the cache even when original scans are not requested.
    const estimated = estimatePackageBytes(project, DEFAULT_PACKAGE_OPTIONS);
    expect(estimated).toBeGreaterThan(1200 + 800 + 700);
  });

  it("accepts a derived cache section and rejects a mislabelled one", () => {
    const manifest = validManifest();
    const cache = {
      file: "derived/Site plan.pdf",
      sha256: "e".repeat(64),
      sizeBytes: 512,
      kind: "derived",
    };
    expect(validatePackageManifest({ ...manifest, derivedCaches: [cache] }).derivedCaches).toEqual([
      cache,
    ]);
    expect(() =>
      validatePackageManifest({ ...manifest, derivedCaches: [{ ...cache, kind: "pdf" }] }),
    ).toThrow();
    expect(() =>
      validatePackageManifest({
        ...manifest,
        derivedCaches: [{ ...cache, file: "documents/Site plan.pdf" }],
      }),
    ).toThrow();
  });

  it("assigns a fresh suffix when a name is already used", () => {
    const used = new Set<string>(["plan.pdf"]);
    expect(uniqueArchiveName("Plan.pdf", ".pdf", used)).toBe("Plan-2.pdf");
    expect(uniqueArchiveName("Plan.pdf", ".pdf", used)).toBe("Plan-3.pdf");
  });
});
