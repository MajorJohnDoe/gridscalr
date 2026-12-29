// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { t } from "../../src/i18n";
import { managedDrawingsFolder, parseProject } from "../../src/io/projectFile";
import { validateProject } from "../../src/model/integrity";
import { createProject, defaultDocument } from "../../src/model/layers";
import type { DocumentRef } from "../../src/model/types";
import { store } from "../../src/state/store";
import {
  saveProjectWithIntegrity,
  type SaveIntegrityPorts,
} from "../../src/features/saveIntegrity/controller";
import { deriveExcerptDocument } from "../../src/features/pageExcerpt/controller/excerpt";
import { paperSizePt } from "../../src/features/pageExcerpt/model/paper";
import { largestCenteredCrop } from "../../src/features/pageExcerpt/model/crop";
import { excerptFileName } from "../../src/features/pageExcerpt/model/document";
import {
  clearAllPendingExcerpts,
  materializeProjectExcerpts,
  pendingExcerptBytes,
  retainPendingExcerpts,
  storePendingExcerpt,
  writeExcerptToProject,
} from "../../src/features/pageExcerpt/io/managedStore";

interface ExcerptWriteCall {
  path: string;
  bytes: Uint8Array;
  protectedPaths: readonly string[];
}

const fsState = vi.hoisted(() => ({
  writes: [] as ExcerptWriteCall[],
  fail: null as Error | null,
  corrupt: false,
  order: [] as string[],
}));

vi.mock("../../src/features/pageExcerpt/io/files", async () => {
  const { mkdir, writeFile } = await import("node:fs/promises");
  const nodePath = await import("node:path");
  return {
    writeExcerptBinary: async (
      target: string,
      bytes: Uint8Array,
      protectedPaths: readonly string[],
    ) => {
      if (fsState.fail) throw fsState.fail;
      const data = fsState.corrupt ? new Uint8Array([1, 2, 3]) : bytes;
      await mkdir(nodePath.dirname(target), { recursive: true });
      await writeFile(target, data);
      fsState.order.push("excerpt");
      fsState.writes.push({ path: target, bytes: data, protectedPaths: [...protectedPaths] });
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
  const directory = mkdtempSync(path.join(tmpdir(), "gridscalr-excerpt-"));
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
  page.drawText("SOURCE DRAWING", { x: 50, y: 150, size: 14, font });
  page.drawRectangle({ x: 20, y: 20, width: 80, height: 60, borderWidth: 2 });
  return doc.save();
}

async function derivedDocument(sourceBytes: Uint8Array, sourceName = "Source.pdf") {
  const geometry = { width: 400, height: 300 };
  const target = paperSizePt("A4", "portrait");
  const crop = largestCenteredCrop(geometry.width, geometry.height, target.width / target.height);
  return deriveExcerptDocument({
    sourceName,
    sourceBytes,
    sourcePage: 1,
    crop,
    paper: "A4",
    orientation: "portrait",
  });
}

async function projectWithPendingExcerpt() {
  const directory = temporaryDirectory();
  const projectPath = path.join(directory, "Drawing.gridscalr");
  const sourcePath = path.join(directory, "Source.pdf");
  const sourceBytes = await samplePdf();
  writeFileSync(sourcePath, sourceBytes);
  const sourceDocument = defaultDocument("Source.pdf", 1);
  sourceDocument.path = sourcePath;
  sourceDocument.relativePath = "Source.pdf";
  sourceDocument.sha256 = hash(sourceBytes);
  sourceDocument.sizeBytes = sourceBytes.byteLength;
  const project = createProject(sourceDocument);
  project.id = "project_excerpt_test";
  const derived = await derivedDocument(sourceBytes);
  project.documents.push(derived.documentRef);
  project.pages.push({
    id: "page_excerpt",
    documentId: derived.documentRef.id,
    localPage: 1,
    state: {},
  });
  return { directory, projectPath, sourcePath, sourceBytes, project, derived };
}

function stampFor(contents: string) {
  const bytes = Buffer.from(contents, "utf8");
  return {
    sha256: hash(bytes),
    sizeBytes: bytes.byteLength,
    modifiedAt: 1_700_000_000_000,
  };
}

function fakePorts(
  projectPath: string,
  disk: Map<string, string>,
  order: string[],
  failWrite: { value: Error | null } = { value: null },
): SaveIntegrityPorts {
  return {
    desktop: true,
    chooseSavePath: async () => projectPath,
    readStamp: async (target) => {
      const contents = disk.get(target);
      return contents === undefined ? null : stampFor(contents);
    },
    write: async (target, contents) => {
      if (failWrite.value) throw failWrite.value;
      order.push("project");
      disk.set(target, contents);
      writeFileSync(target, contents, "utf8");
      return stampFor(contents);
    },
    pathExists: async (target) => existsSync(target),
    locateDrawing: async () => null,
    readText: async (target) => {
      const contents = disk.get(target) ?? readFileSync(target, "utf8");
      return contents;
    },
    browserSave: async () => true,
    loadProjectText: async () => true,
    loadProjectData: async () => true,
    afterSave: () => undefined,
    notify: () => undefined,
    notifyError: () => undefined,
    conflict: async () => "cancel",
    compare: async () => undefined,
    confirmValidationWarnings: async () => true,
    reportValidationErrors: async () => undefined,
    backupRetention: () => 3,
    listBackups: async () => [],
    saveBackup: async () => {
      order.push("backup");
    },
    deleteBackup: async () => undefined,
    deleteAllBackups: async () => undefined,
    confirm: async () => true,
    confirmDiscard: async () => true,
  };
}

beforeEach(() => {
  store.closeProject();
  clearAllPendingExcerpts();
  fsState.writes.length = 0;
  fsState.fail = null;
  fsState.corrupt = false;
  fsState.order.length = 0;
});

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("page excerpt managed storage and save robustness", () => {
  it("materializes a pending derived PDF into the drawings folder without touching the source", async () => {
    const setup = await projectWithPendingExcerpt();
    const sourceBefore = readFileSync(setup.sourcePath);
    storePendingExcerpt(setup.derived.documentRef.id, setup.derived.bytes);

    const result = await materializeProjectExcerpts(setup.project, setup.projectPath);
    expect(result.written).toBe(1);
    expect(fsState.writes).toHaveLength(1);

    const folder = managedDrawingsFolder(setup.projectPath)!;
    const expectedName = excerptFileName(setup.derived.documentRef.name, setup.derived.sha256);
    const target = path.join(folder, expectedName);
    const documentRef = setup.project.documents[1];
    expect(documentRef.storage).toBe("managed");
    expect(documentRef.path).toBe(target);
    expect(documentRef.relativePath).toBe(`Drawing.drawings/${expectedName}`);
    expect(documentRef.sha256).toBe(setup.derived.sha256);
    expect(documentRef.sizeBytes).toBe(setup.derived.bytes.byteLength);
    expect(pendingExcerptBytes(documentRef.id)).toBeNull();
    expect(readFileSync(target)).toEqual(Buffer.from(setup.derived.bytes));
    expect(fsState.writes[0].protectedPaths).toContain(setup.sourcePath);
    expect(fsState.writes[0].path).toBe(target);
    expect(validateProject(setup.project).filter((issue) => issue.severity === "error")).toEqual(
      [],
    );
    expect(readFileSync(setup.sourcePath)).toEqual(sourceBefore);
    expect(setup.project.documents[0].path).toBe(setup.sourcePath);
    expect(setup.project.documents[0].storage).toBe("reference");

    const second = await materializeProjectExcerpts(setup.project, setup.projectPath);
    expect(second.written).toBe(0);
    expect(fsState.writes).toHaveLength(1);
    expect(readFileSync(setup.sourcePath)).toEqual(sourceBefore);
  });

  it("reuses identical unreferenced files and suffixes collisions instead of overwriting", async () => {
    const setup = await projectWithPendingExcerpt();
    const folder = managedDrawingsFolder(setup.projectPath)!;
    mkdirSync(folder, { recursive: true });
    const baseName = excerptFileName(setup.derived.documentRef.name, setup.derived.sha256);
    const basePath = path.join(folder, baseName);

    // Identical unreferenced file in the drawings folder is reused.
    writeFileSync(basePath, setup.derived.bytes);
    storePendingExcerpt(setup.derived.documentRef.id, setup.derived.bytes);
    const reused = await writeExcerptToProject({
      project: setup.project,
      projectPath: setup.projectPath,
      document: setup.derived.documentRef,
      bytes: setup.derived.bytes,
      sha256: setup.derived.sha256,
    });
    expect(reused.path).toBe(basePath);
    expect(fsState.writes).toHaveLength(0);

    // A second document with the same name/bytes gets its own suffixed file.
    const secondDerived = await derivedDocument(setup.sourceBytes);
    const secondDoc: DocumentRef = { ...secondDerived.documentRef, id: "doc_second_excerpt" };
    setup.project.documents.push(secondDoc);
    storePendingExcerpt(secondDoc.id, secondDerived.bytes);
    const second = await writeExcerptToProject({
      project: setup.project,
      projectPath: setup.projectPath,
      document: secondDoc,
      bytes: secondDerived.bytes,
      sha256: secondDerived.sha256,
    });
    expect(second.path).toBe(basePath.replace(/\.pdf$/, "-2.pdf"));
    expect(secondDoc.path).not.toBe(basePath);
    expect(fsState.writes).toHaveLength(1);
    expect(readFileSync(basePath)).toEqual(Buffer.from(setup.derived.bytes));

    // A different-content file at the hash-qualified name is left intact.
    const collisionDir = temporaryDirectory();
    const collisionProjectPath = path.join(collisionDir, "Collision.gridscalr");
    const collisionFolder = managedDrawingsFolder(collisionProjectPath)!;
    mkdirSync(collisionFolder, { recursive: true });
    const collisionBase = path.join(collisionFolder, baseName);
    writeFileSync(collisionBase, "different content");
    const collisionProject = createProject(defaultDocument("Source.pdf", 1));
    const collisionDoc: DocumentRef = {
      ...secondDerived.documentRef,
      id: "doc_collision_excerpt",
    };
    collisionProject.documents.push(collisionDoc);
    storePendingExcerpt(collisionDoc.id, secondDerived.bytes);
    const collision = await writeExcerptToProject({
      project: collisionProject,
      projectPath: collisionProjectPath,
      document: collisionDoc,
      bytes: secondDerived.bytes,
      sha256: secondDerived.sha256,
    });
    expect(collision.path).toBe(collisionBase.replace(/\.pdf$/, "-2.pdf"));
    expect(readFileSync(collisionBase, "utf8")).toBe("different content");
    expect(fsState.writes).toHaveLength(2);
  });

  it("keeps the document pending when write verification fails", async () => {
    const setup = await projectWithPendingExcerpt();
    storePendingExcerpt(setup.derived.documentRef.id, setup.derived.bytes);
    fsState.corrupt = true;
    await expect(materializeProjectExcerpts(setup.project, setup.projectPath)).rejects.toThrow(
      t("pageExcerpt.writeVerifyFailed"),
    );
    const documentRef = setup.project.documents[1];
    expect(documentRef.storage).toBe("reference");
    expect(documentRef.path).toBeNull();
    expect(documentRef.relativePath).toBeNull();
    expect(pendingExcerptBytes(documentRef.id)).toEqual(setup.derived.bytes);
    expect(validateProject(setup.project).filter((issue) => issue.severity === "error")).toEqual(
      [],
    );
  });

  it("writes pending excerpt files before serializing the project on save", async () => {
    const setup = await projectWithPendingExcerpt();
    storePendingExcerpt(setup.derived.documentRef.id, setup.derived.bytes);
    store.setProject(setup.project, null, true);
    const disk = new Map<string, string>();
    const saved = await saveProjectWithIntegrity(
      fakePorts(setup.projectPath, disk, fsState.order),
      false,
    );
    expect(saved).toBe(true);

    expect(fsState.order.slice(0, 2)).toEqual(["excerpt", "project"]);
    expect(store.projectPath).toBe(setup.projectPath);
    expect(store.dirty).toBe(false);
    const text = disk.get(setup.projectPath)!;
    const parsed = parseProject(text);
    expect(validateProject(parsed).filter((issue) => issue.severity === "error")).toEqual([]);
    const savedDoc = parsed.documents[1];
    const folder = managedDrawingsFolder(setup.projectPath)!;
    expect(savedDoc.storage).toBe("managed");
    expect(savedDoc.relativePath).toBe(
      `Drawing.drawings/${excerptFileName(savedDoc.name, setup.derived.sha256)}`,
    );
    expect(savedDoc.path).toBe(
      path.join(folder, excerptFileName(savedDoc.name, setup.derived.sha256)),
    );
    expect(existsSync(savedDoc.path!)).toBe(true);
    expect(readFileSync(savedDoc.path!)).toEqual(Buffer.from(setup.derived.bytes));
    expect(pendingExcerptBytes(savedDoc.id)).toBeNull();
    expect(readFileSync(setup.sourcePath)).toEqual(Buffer.from(setup.sourceBytes));
  });

  it("aborts the save without writing the project when the excerpt file cannot be written", async () => {
    const setup = await projectWithPendingExcerpt();
    storePendingExcerpt(setup.derived.documentRef.id, setup.derived.bytes);
    store.setProject(setup.project, null, true);
    const disk = new Map<string, string>();
    const errors: string[] = [];
    const ports = fakePorts(setup.projectPath, disk, fsState.order);
    ports.notifyError = (title, message) => {
      errors.push(`${title}: ${message}`);
    };
    fsState.fail = new Error("disk full");

    const saved = await saveProjectWithIntegrity(ports, false);
    expect(saved).toBe(false);
    expect(fsState.order).toEqual([]);
    expect(disk.has(setup.projectPath)).toBe(false);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("disk full");
    expect(store.projectPath).toBeNull();
    expect(store.dirty).toBe(true);
    expect(pendingExcerptBytes(setup.derived.documentRef.id)).toEqual(setup.derived.bytes);
    expect(setup.project.documents[1].storage).toBe("reference");
    expect(setup.project.documents[1].path).toBeNull();
    expect(readFileSync(setup.sourcePath)).toEqual(Buffer.from(setup.sourceBytes));
  });

  it("prunes pending bytes that do not belong to the installed project", async () => {
    const setup = await projectWithPendingExcerpt();
    storePendingExcerpt(setup.derived.documentRef.id, setup.derived.bytes);
    storePendingExcerpt("doc_stale", new Uint8Array([1]));
    retainPendingExcerpts(setup.project);
    expect(pendingExcerptBytes(setup.derived.documentRef.id)).not.toBeNull();
    expect(pendingExcerptBytes("doc_stale")).toBeNull();
    retainPendingExcerpts(null);
    expect(pendingExcerptBytes(setup.derived.documentRef.id)).toBeNull();
  });
});
