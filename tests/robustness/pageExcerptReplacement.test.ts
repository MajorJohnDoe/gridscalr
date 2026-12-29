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
import { parseProject, serializeProject } from "../../src/io/projectFile";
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
  ProjectWriteConflictError,
  saveProjectWithIntegrity,
  type ProjectFileStamp,
  type SaveIntegrityPorts,
} from "../../src/features/saveIntegrity";
import { replaceSourceFlow, type ReplacementFlowHost } from "../../src/app/replacementFlows";
import { syntheticPdf } from "../helpers/pageExcerptPdf";

const mocks = vi.hoisted(() => ({
  pickDrawing: vi.fn(),
  openDocument: vi.fn(),
  createImportedDocument: vi.fn(),
  sourceReplacementDialog: vi.fn(),
}));

vi.mock("../../src/features/sourceStorage/files", () => ({
  copySourceToProject: vi.fn(),
  sourceFileHash: vi.fn(),
  findSourceByHash: vi.fn(),
}));

vi.mock("../../src/ui/dialogs", () => ({
  confirmDialog: vi.fn(async () => true),
  messageDialog: vi.fn(async () => undefined),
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
    pickDrawing: mocks.pickDrawing,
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

vi.mock("../../src/app/documentImport", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    openDocument: mocks.openDocument,
    createImportedDocument: mocks.createImportedDocument,
  };
});

vi.mock("../../src/features/pageModel", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, sourceReplacementDialog: mocks.sourceReplacementDialog };
});

vi.mock("../../src/features/sessionRecovery", () => ({
  recordStructuralCheckpoint: vi.fn(async () => undefined),
}));

vi.mock("../../src/pdf/pdfRenderer", () => ({
  PdfRenderer: class {
    async renderPageThumbnail() {
      return { toDataURL: () => "data:image/jpeg;base64,AA==" };
    }
    cancel() {}
  },
}));

vi.mock("../../src/ui/toast", () => ({ toast: vi.fn() }));

const temporaryDirectories: string[] = [];

function temporaryDirectory(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "gridscalr-excerpt-replace-"));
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
  project.id = "project_replace_test";
  const document = defaultDocument("Excerpt.pdf", 1);
  document.path = null;
  document.relativePath = null;
  project.documents.push(document);
  project.pages.push({ id: "page_excerpt", documentId: document.id, localPage: 1, state: {} });
  const bytes = await syntheticPdf({ text: "OLD EXCERPT" });
  await persistExcerptDocument(project, null, document, bytes);
  return { project, document, bytes };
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
});

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("page excerpt source replacement", () => {
  it("replaces an excerpt document's source in place and drops the pending old PDF", async () => {
    const directory = temporaryDirectory();
    const replacementPath = path.join(directory, "Replacement.pdf");
    const replacementBytes = await syntheticPdf({ text: "REPLACEMENT SOURCE" });
    writeFileSync(replacementPath, replacementBytes);
    const setup = await excerptProject();
    const { project, document } = setup;
    const oldEmbedded = document.embeddedPdf!;
    store.setProject(project, null, false);
    const proxy = {
      numPages: 1,
      getPage: async () => ({ getViewport: () => ({ width: 400, height: 300 }) }),
      loadingTask: { destroy: async () => undefined },
    };
    const newDocument: DocumentRef = {
      ...defaultDocument("Replacement.pdf", 1),
      id: "doc_replacement_new",
      path: replacementPath,
      relativePath: null,
      sha256: hash(replacementBytes),
      sizeBytes: replacementBytes.byteLength,
      storage: "reference",
    };
    mocks.pickDrawing.mockResolvedValue({
      name: "Replacement.pdf",
      path: replacementPath,
      bytes: replacementBytes,
    });
    mocks.createImportedDocument.mockResolvedValue({
      documentRef: newDocument,
      pdfBytes: replacementBytes,
      dpiWarning: false,
    });
    mocks.openDocument.mockResolvedValue(proxy);
    mocks.sourceReplacementDialog.mockImplementation(
      async (input: { defaultMappings: unknown }) => ({ mappings: input.defaultMappings }),
    );
    const renderer = { documents: [proxy], replaceDocument: vi.fn(), addDocument: vi.fn() };
    const host: ReplacementFlowHost = {
      renderer: () => renderer as never,
      thumbnails: () => null,
      resetPageSizes: vi.fn(),
      enqueuePageSize: async () => undefined,
      fitPage: vi.fn(),
      invalidate: vi.fn(),
      renderAll: vi.fn(),
    };

    await replaceSourceFlow(host, document.id);

    expect(document.path).toBe(replacementPath);
    expect(document.relativePath).toBeNull();
    expect(document.sha256).toBe(hash(replacementBytes));
    expect(document.sizeBytes).toBe(replacementBytes.byteLength);
    expect(document.storage).toBe("reference");
    expect(document.embeddedPdf).toBeUndefined();
    expect(pendingExcerptBytes(document.id, project.id)).toBeNull();
    expect(excerptDocumentBytes(document, project.id)).toBeNull();
    expect(serializeProject(project)).not.toContain(oldEmbedded);
    expect(serializeProject(project)).not.toContain("embeddedPdf");
    expect(renderer.replaceDocument).toHaveBeenCalled();
    expect(readFileSync(replacementPath)).toEqual(Buffer.from(replacementBytes));
    expect(validateProject(project).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(validateProject(project).filter((issue) => issue.severity === "warning")).toEqual([]);
    expect(documentArchivePaths(project).has(document.id)).toBe(true);
    const portable = portableProjectJson(project, documentArchivePaths(project));
    expect(portable).not.toContain(oldEmbedded);
    expect(() => validatePackagedProjectJson(portable)).not.toThrow();
  });

  it("restores document state and pending bytes when a conflicted copy follows a write race", async () => {
    const directory = temporaryDirectory();
    const targetPath = path.join(directory, "Race.gridscalr");
    const setup = await excerptProject();
    const { project, document } = setup;
    const diskText = serializeProject(createProject(defaultDocument("Remote.pdf", 1)));
    const conflicted = serializeProject(createProject(defaultDocument("Remote 2.pdf", 1)));
    writeFileSync(targetPath, diskText);
    store.setProject(project, targetPath, true);
    store.fileStamp = stampFor(diskText);
    const written = new Map<string, string>();
    let conflictThrown = false;
    const ports = fakeSavePorts({
      desktop: true,
      chooseSavePath: async () => targetPath,
      readStamp: async () => stampFor(diskText),
      readText: async () => conflicted,
      pathExists: async (target) => written.has(target) || existsSync(target),
      conflict: async () => "conflicted-copy",
      write: async (target, contents) => {
        if (target === targetPath && !conflictThrown) {
          conflictThrown = true;
          throw new ProjectWriteConflictError(stampFor(conflicted));
        }
        written.set(target, contents);
        return stampFor(contents);
      },
    });

    expect(await saveProjectWithIntegrity(ports, false)).toBe(true);
    expect(conflictThrown).toBe(true);
    expect(document.path).toBeNull();
    expect(document.relativePath).toBeNull();
    expect(document.embeddedPdf).toBeTruthy();
    expect(pendingExcerptBytes(document.id, project.id)).toEqual(setup.bytes);
    expect(JSON.stringify(project)).not.toContain("Race.drawings");
    expect(written.has(targetPath)).toBe(false);
    const [copyPath, copyText] = [...written.entries()].find(([key]) => key !== targetPath)!;
    expect(copyPath).toBeTruthy();
    const copy = parseProject(copyText);
    const copyDoc = copy.documents.find((entry) => entry.id === document.id)!;
    const copyFolder = path.basename(copyPath).replace(/\.gridscalr$/i, "");
    expect(copyDoc.storage).toBe("managed");
    expect(copyDoc.embeddedPdf).toBeUndefined();
    expect(copyDoc.relativePath?.startsWith(`${copyFolder}.drawings/`) ?? false).toBe(true);
    expect(copyDoc.path?.startsWith(path.join(directory, `${copyFolder}.drawings`)) ?? false).toBe(
      true,
    );
    expect(existsSync(copyDoc.path!)).toBe(true);
    expect(readFileSync(copyDoc.path!)).toEqual(Buffer.from(setup.bytes));
    expect(validateProject(copy).filter((issue) => issue.severity === "error")).toEqual([]);
  });
});
