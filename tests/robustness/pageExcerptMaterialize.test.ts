// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { managedDrawingsFolder } from "../../src/io/projectFile";
import { createProject, defaultDocument } from "../../src/model/layers";
import type { DocumentRef, Project } from "../../src/model/types";
import { deriveExcerptDocument } from "../../src/features/pageExcerpt/controller/excerpt";
import { paperSizePt } from "../../src/features/pageExcerpt/model/paper";
import { largestCenteredCrop } from "../../src/features/pageExcerpt/model/crop";
import { excerptFileName } from "../../src/features/pageExcerpt/model/document";
import {
  clearAllPendingExcerpts,
  materializeProjectExcerpts,
  pendingExcerptBytes,
  persistExcerptDocument,
  writeExcerptToProject,
} from "../../src/features/pageExcerpt/io/managedStore";

vi.mock("../../src/features/pageExcerpt/io/files", async () => {
  const { mkdir, writeFile } = await import("node:fs/promises");
  const nodePath = await import("node:path");
  return {
    writeExcerptBinary: async (target: string, bytes: Uint8Array) => {
      await mkdir(nodePath.dirname(target), { recursive: true });
      await writeFile(target, bytes);
    },
  };
});

vi.mock("../../src/io/platform", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  const fs = await import("node:fs");
  return {
    ...actual,
    isTauri: true,
    pathExists: async (target: string) => fs.existsSync(target),
    readFileBytes: async (target: string) => new Uint8Array(fs.readFileSync(target)),
  };
});

const temporaryDirectories: string[] = [];

function temporaryDirectory(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "gridscalr-excerpt-materialize-"));
  temporaryDirectories.push(directory);
  return directory;
}

function hash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function samplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText("MATERIALIZE DRAWING", { x: 50, y: 150, size: 14, font });
  page.drawRectangle({ x: 20, y: 20, width: 80, height: 60, borderWidth: 2 });
  return doc.save();
}

async function projectWithExcerpt() {
  const directory = temporaryDirectory();
  const sourcePath = path.join(directory, "Source.pdf");
  const sourceBytes = await samplePdf();
  writeFileSync(sourcePath, sourceBytes);
  const source = defaultDocument("Source.pdf", 1);
  source.path = sourcePath;
  source.relativePath = "Source.pdf";
  source.sha256 = hash(sourceBytes);
  source.sizeBytes = sourceBytes.byteLength;
  const project = createProject(source);
  project.id = "project_materialize_test";
  const target = paperSizePt("A4", "portrait");
  const crop = largestCenteredCrop(400, 300, target.width / target.height);
  const derived = await deriveExcerptDocument({
    sourceName: "Source.pdf",
    sourceBytes,
    sourcePage: 1,
    crop,
    paper: "A4",
    orientation: "portrait",
  });
  project.documents.push(derived.documentRef);
  project.pages.push({
    id: "page_excerpt",
    documentId: derived.documentRef.id,
    localPage: 1,
    state: {},
  });
  await persistExcerptDocument(project, null, derived.documentRef, derived.bytes);
  return { directory, sourcePath, sourceBytes, project, derived };
}

beforeEach(clearAllPendingExcerpts);

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("page excerpt materialization helpers", () => {
  it("reuses identical files and suffixes collisions in the copy folder", async () => {
    const setup = await projectWithExcerpt();
    const copyPath = path.join(setup.directory, "Same.gridscalr");
    const folder = managedDrawingsFolder(copyPath)!;
    const expected = excerptFileName(setup.derived.documentRef.name, setup.derived.sha256);
    mkdirSync(folder, { recursive: true });
    const samePath = path.join(folder, expected);
    writeFileSync(samePath, setup.derived.bytes);
    const secondDocument: DocumentRef = {
      ...setup.derived.documentRef,
      id: "doc_same_name",
    };
    const copyProject: Project = structuredClone(setup.project);
    copyProject.documents.push(secondDocument);
    const first = await writeExcerptToProject({
      project: copyProject,
      projectPath: copyPath,
      document: copyProject.documents[1],
      bytes: setup.derived.bytes,
      sha256: setup.derived.sha256,
      keepPending: true,
    });
    const second = await writeExcerptToProject({
      project: copyProject,
      projectPath: copyPath,
      document: copyProject.documents[2],
      bytes: setup.derived.bytes,
      sha256: setup.derived.sha256,
      keepPending: true,
    });
    expect(first.path).toBe(samePath);
    expect(second.path).toBe(path.join(folder, expected.replace(/\.pdf$/, "-2.pdf")));
    expect(existsSync(first.path)).toBe(true);
    expect(existsSync(second.path)).toBe(true);
    expect(pendingExcerptBytes(setup.derived.documentRef.id, setup.project.id)).not.toBeNull();
  });

  it("materializes project excerpts from embedded bytes without pending bytes", async () => {
    const setup = await projectWithExcerpt();
    const embedded = setup.derived.documentRef.embeddedPdf;
    clearAllPendingExcerpts();
    const target = path.join(setup.directory, "Embedded.gridscalr");
    const result = await materializeProjectExcerpts(setup.project, target);
    expect(result.written).toBe(1);
    expect(setup.project.documents[1].storage).toBe("managed");
    expect(setup.project.documents[1].embeddedPdf).toBeUndefined();
    expect(pendingExcerptBytes(setup.derived.documentRef.id, setup.project.id)).toBeNull();
    expect(embedded).toBeTruthy();
    expect(readFileSync(setup.project.documents[1].path!)).toEqual(
      Buffer.from(setup.derived.bytes),
    );
    expect(readFileSync(setup.sourcePath)).toEqual(Buffer.from(setup.sourceBytes));
  });

  it("never materializes or keeps stale embedded bytes whose hash disagrees with the document", async () => {
    const setup = await projectWithExcerpt();
    const document = setup.project.documents[1];
    document.sha256 = "0".repeat(64);
    const target = path.join(setup.directory, "Stale.gridscalr");
    const result = await materializeProjectExcerpts(setup.project, target);
    expect(result.written).toBe(0);
    expect(document.embeddedPdf).toBeUndefined();
    expect(document.path).toBeNull();
    expect(pendingExcerptBytes(document.id, setup.project.id)).toBeNull();
    expect(existsSync(managedDrawingsFolder(target)!)).toBe(false);
  });
});
