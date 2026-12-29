// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../src/state/store";
import { createProject, defaultDocument } from "../../src/model/layers";
import type { DocumentRef } from "../../src/model/types";
import { validateProject } from "../../src/model/integrity";
import { parseProject } from "../../src/io/projectFile";
import { checkSourceStatuses } from "../../src/source/sourceStatus";
import { SourceStorageController, type SourceStorageHost } from "../../src/features/sourceStorage";
import {
  documentArchivePaths,
  portableProjectJson,
  validatePackagedProjectJson,
} from "../../src/features/projectPackage/model";
import {
  clearAllPendingExcerpts,
  excerptDocumentBytes,
  pendingExcerptBytes,
  persistExcerptDocument,
} from "../../src/features/pageExcerpt/io/managedStore";
import {
  saveProjectWithIntegrity,
  type ProjectFileStamp,
  type SaveIntegrityPorts,
} from "../../src/features/saveIntegrity";
import { syntheticPdf } from "../helpers/pageExcerptPdf";

const mocks = vi.hoisted(() => ({
  sourceFileHash: vi.fn(),
  findSourceByHash: vi.fn(),
  confirmDialog: vi.fn(),
  messageDialog: vi.fn(),
  pickPdf: vi.fn(),
  chooseSavePath: vi.fn(),
}));

vi.mock("../../src/features/sourceStorage/files", () => ({
  copySourceToProject: vi.fn(),
  sourceFileHash: mocks.sourceFileHash,
  findSourceByHash: mocks.findSourceByHash,
}));

vi.mock("../../src/ui/dialogs", () => ({
  confirmDialog: mocks.confirmDialog,
  messageDialog: mocks.messageDialog,
}));

vi.mock("../../src/io/platform", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  const fs = await import("node:fs");
  const crypto = await import("node:crypto");
  return {
    ...actual,
    isTauri: true,
    pathExists: async (target: string) => fs.existsSync(target),
    fileSize: async (target: string) => (fs.existsSync(target) ? fs.statSync(target).size : null),
    readFileBytes: async (target: string) => new Uint8Array(fs.readFileSync(target)),
    sha256Hex: async (bytes: Uint8Array) => crypto.createHash("sha256").update(bytes).digest("hex"),
    pickPdf: mocks.pickPdf,
    chooseSavePath: mocks.chooseSavePath,
  };
});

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

const temporaryDirectories: string[] = [];

function temporaryDirectory(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "gridscalr-source-change-"));
  temporaryDirectories.push(directory);
  return directory;
}

function hash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function stampFor(contents: string): ProjectFileStamp {
  const bytes = Buffer.from(contents, "utf8");
  return {
    sha256: hash(bytes),
    sizeBytes: bytes.byteLength,
    modifiedAt: 1_700_000_000_000,
  };
}

async function excerptProject() {
  const project = createProject();
  project.id = "project_source_change";
  const document = defaultDocument("Excerpt.pdf", 1);
  document.path = null;
  document.relativePath = null;
  project.documents.push(document);
  project.pages.push({ id: "page_excerpt", documentId: document.id, localPage: 1, state: {} });
  const bytes = await syntheticPdf({ text: "OLD EXCERPT" });
  await persistExcerptDocument(project, null, document, bytes);
  return { project, document, bytes };
}

function storageHost(overrides: Partial<SourceStorageHost> = {}): SourceStorageHost {
  return {
    desktop: true,
    bannerHost: document.createElement("div"),
    notify: vi.fn(),
    ensureSaved: async () => true,
    probePdf: async () => 1,
    reloadDocument: async () => true,
    replaceSource: vi.fn(),
    checkpoint: async () => undefined,
    afterChange: vi.fn(),
    ...overrides,
  };
}

function fakeSavePorts(overrides: Partial<SaveIntegrityPorts> = {}): SaveIntegrityPorts {
  return {
    desktop: true,
    chooseSavePath: async () => null,
    readStamp: async () => null,
    write: async () => stampFor(""),
    pathExists: async () => false,
    locateDrawing: async () => null,
    readText: async () => "",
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
    saveBackup: async () => undefined,
    deleteBackup: async () => undefined,
    deleteAllBackups: async () => undefined,
    confirm: async () => true,
    confirmDiscard: async () => true,
    ...overrides,
  };
}

beforeEach(() => {
  store.closeProject();
  clearAllPendingExcerpts();
  vi.clearAllMocks();
  mocks.confirmDialog.mockResolvedValue(true);
  mocks.messageDialog.mockResolvedValue(undefined);
  mocks.findSourceByHash.mockResolvedValue(null);
});

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("page excerpt source changes", () => {
  it("relinks a pending excerpt to a new PDF and clears stale bytes for save, package and status", async () => {
    const directory = temporaryDirectory();
    const newPath = path.join(directory, "New source.pdf");
    const newBytes = await syntheticPdf({ text: "NEW SOURCE" });
    writeFileSync(newPath, newBytes);
    const setup = await excerptProject();
    const { project, document } = setup;
    const oldEmbedded = document.embeddedPdf;
    store.setProject(project, null, false);
    mocks.pickPdf.mockResolvedValue({ name: "New source.pdf", path: newPath, bytes: newBytes });

    const controller = new SourceStorageController(storageHost());
    await controller.relink(document.id);

    expect(document.path).toBe(newPath);
    expect(document.sha256).toBe(hash(newBytes));
    expect(document.sizeBytes).toBe(newBytes.byteLength);
    expect(document.storage).toBe("reference");
    expect(document.embeddedPdf).toBeUndefined();
    expect(pendingExcerptBytes(document.id, project.id)).toBeNull();
    expect(excerptDocumentBytes(document, project.id)).toBeNull();
    expect(excerptDocumentBytes(document, project.id)).not.toEqual(setup.bytes);
    expect(oldEmbedded).toBeTruthy();
    expect(readFileSync(newPath)).toEqual(Buffer.from(newBytes));

    const savePath = path.join(directory, "Saved.gridscalr");
    const written: string[] = [];
    mocks.chooseSavePath.mockResolvedValue(savePath);
    store.dirty = true;
    expect(
      await saveProjectWithIntegrity(
        fakeSavePorts({
          chooseSavePath: async () => savePath,
          write: async (target, contents) => {
            written.push(target);
            writeFileSync(target, contents);
            return stampFor(contents);
          },
          pathExists: async (target) => existsSync(target),
        }),
        false,
      ),
    ).toBe(true);
    expect(written).toEqual([savePath]);
    const saved = parseProject(readFileSync(savePath, "utf8"));
    const savedDoc = saved.documents.find((entry) => entry.id === document.id)!;
    expect(savedDoc.path).toBe(newPath);
    expect(savedDoc.embeddedPdf).toBeUndefined();
    expect(validateProject(saved).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(validateProject(saved).filter((issue) => issue.severity === "warning")).toEqual([]);

    const archived = documentArchivePaths(saved);
    expect(archived.get(document.id)).toBe("documents/Excerpt.pdf");
    const portable = portableProjectJson(saved, archived);
    expect(portable).not.toContain("embeddedPdf");
    expect(portable).toContain("documents/Excerpt.pdf");
    expect(() => validatePackagedProjectJson(portable)).not.toThrow();
    const statuses = await checkSourceStatuses(saved, savePath);
    expect(statuses.find((entry) => entry.documentId === document.id)).toMatchObject({
      state: "ok",
      path: newPath,
    });
  });

  it("keeps a replaced source through browser save/reopen without old embedded bytes", async () => {
    const directory = temporaryDirectory();
    const newPath = path.join(directory, "Browser source.pdf");
    const newBytes = await syntheticPdf({ text: "BROWSER REPLACEMENT" });
    writeFileSync(newPath, newBytes);
    const setup = await excerptProject();
    const { project, document } = setup;
    store.setProject(project, null, false);
    mocks.pickPdf.mockResolvedValue({ name: "Browser source.pdf", path: newPath, bytes: newBytes });
    await new SourceStorageController(storageHost()).relink(document.id);
    store.dirty = true;
    let downloaded = "";
    expect(
      await saveProjectWithIntegrity(
        fakeSavePorts({
          desktop: false,
          browserSave: async (contents) => {
            downloaded = contents;
            return true;
          },
        }),
        false,
      ),
    ).toBe(true);
    expect(downloaded).not.toContain(oldEmbedded(setup));
    expect(downloaded).not.toContain("embeddedPdf");
    const reopened = parseProject(downloaded);
    const reopenedDoc = reopened.documents.find((entry) => entry.id === document.id)!;
    expect(reopenedDoc.path).toBe(newPath);
    expect(reopenedDoc.sha256).toBe(hash(newBytes));
    expect(reopenedDoc.embeddedPdf).toBeUndefined();
    expect(excerptDocumentBytes(reopenedDoc, reopened.id)).toBeNull();
    expect(validateProject(reopened).filter((issue) => issue.severity === "error")).toEqual([]);
    const portable = portableProjectJson(reopened, documentArchivePaths(reopened));
    expect(portable).not.toContain("embeddedPdf");
    expect(portable).toContain("documents/Excerpt.pdf");
  });

  it("restores embedded and pending bytes when relink or reload fails", async () => {
    const directory = temporaryDirectory();
    const newPath = path.join(directory, "Failed.pdf");
    const newBytes = await syntheticPdf({ text: "FAILED SOURCE" });
    writeFileSync(newPath, newBytes);
    const setup = await excerptProject();
    const { project, document } = setup;
    const originalEmbedded = document.embeddedPdf;
    const originalHash = document.sha256;
    store.setProject(project, null, false);
    mocks.pickPdf.mockResolvedValue({ name: "Failed.pdf", path: newPath, bytes: newBytes });
    await new SourceStorageController(storageHost({ reloadDocument: async () => false })).relink(
      document.id,
    );

    expect(document.path).toBeNull();
    expect(document.relativePath).toBeNull();
    expect(document.sha256).toBe(originalHash);
    expect(document.embeddedPdf).toBe(originalEmbedded);
    expect(pendingExcerptBytes(document.id, project.id)).toEqual(setup.bytes);
    expect(document.embeddedPdf).toBeTruthy();
  });

  it("reloads a changed file path while restoring state if the renderer reload fails", async () => {
    const directory = temporaryDirectory();
    const sourcePath = path.join(directory, "Changed.pdf");
    const oldBytes = await syntheticPdf({ text: "OLD RELOAD" });
    const newBytes = await syntheticPdf({ text: "NEW RELOAD" });
    writeFileSync(sourcePath, newBytes);
    const setup = await excerptProject();
    const { project, document } = setup;
    document.path = sourcePath;
    document.relativePath = null;
    document.sha256 = hash(oldBytes);
    document.sizeBytes = oldBytes.byteLength;
    document.embeddedPdf = Buffer.from(oldBytes).toString("base64");
    store.setProject(project, null, false);
    mocks.sourceFileHash.mockResolvedValue({
      path: sourcePath,
      sha256: hash(newBytes),
      sizeBytes: newBytes.byteLength,
    });

    await new SourceStorageController(storageHost({ reloadDocument: async () => false })).reload(
      document.id,
    );
    expect(document.path).toBe(sourcePath);
    expect(document.sha256).toBe(hash(oldBytes));
    expect(document.embeddedPdf).toBe(Buffer.from(oldBytes).toString("base64"));
    expect(pendingExcerptBytes(document.id, project.id)).toEqual(setup.bytes);

    await new SourceStorageController(storageHost()).reload(document.id);
    expect(document.path).toBe(sourcePath);
    expect(document.sha256).toBe(hash(newBytes));
    expect(document.sizeBytes).toBe(newBytes.byteLength);
    expect(document.embeddedPdf).toBeUndefined();
    expect(pendingExcerptBytes(document.id, project.id)).toBeNull();
    expect(readFileSync(sourcePath)).toEqual(Buffer.from(newBytes));
  });
});

function oldEmbedded(setup: { document: DocumentRef; bytes: Uint8Array }): string {
  // The embedded value before relink is gone from the document; recompute the
  // exact base64 text the old excerpt carried.
  return Buffer.from(setup.bytes).toString("base64");
}
