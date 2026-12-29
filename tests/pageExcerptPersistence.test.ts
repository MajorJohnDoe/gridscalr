// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { loadProjectData, type DocumentFlowHost } from "../src/app/documentFlows";
import { RendererStoreSync } from "../src/app/rendererSync";
import { validateProject } from "../src/model/integrity";
import { createProject, defaultDocument } from "../src/model/layers";
import type { DocumentRef, Project } from "../src/model/types";
import { parseProject } from "../src/io/projectFile";
import { base64ToBytes } from "../src/io/base64";
import { store } from "../src/state/store";
import {
  saveProjectWithIntegrity,
  type SaveIntegrityPorts,
} from "../src/features/saveIntegrity/controller";
import { documentNeedsSource } from "../src/features/saveIntegrity/restoreLinks";
import {
  documentArchivePaths,
  portableProjectJson,
  validatePackagedProjectJson,
} from "../src/features/projectPackage/model";
import { deriveExcerptDocument } from "../src/features/pageExcerpt/controller/excerpt";
import { largestCenteredCrop } from "../src/features/pageExcerpt/model/crop";
import { pageGeometry } from "../src/features/pageExcerpt/model/geometry";
import { paperSizePt } from "../src/features/pageExcerpt/model/paper";
import {
  clearAllPendingExcerpts,
  excerptDocumentBytes,
  pendingExcerptBytes,
  persistExcerptDocument,
  retainPendingExcerpts,
  serializeProjectCopyWithExcerpts,
  storePendingExcerpt,
} from "../src/features/pageExcerpt/io/managedStore";
import { syntheticPdf } from "./helpers/pageExcerptPdf";

const opened = vi.hoisted(() => ({
  calls: [] as Array<{ bytes: Uint8Array; name: string }>,
}));

vi.mock("../src/app/documentImport", async () => {
  const { sha256Hex } = await import("../src/io/platform");
  return {
    hashBytes: async (bytes: Uint8Array) => sha256Hex(bytes),
    confirmChecksumMismatch: async (documentRef: DocumentRef, hash: string) =>
      !documentRef.sha256 || documentRef.sha256 === hash,
    openDocument: async (bytes: Uint8Array, name: string) => {
      opened.calls.push({ bytes: bytes.slice(), name });
      return {
        numPages: 1,
        loadingTask: { destroy: async () => undefined },
      } as unknown as PDFDocumentProxy;
    },
    createImportedDocument: vi.fn(),
    chooseImportPages: vi.fn(),
  };
});

function stampFor(contents: string) {
  const bytes = Buffer.from(contents, "utf8");
  return {
    sha256: createHash("sha256").update(bytes).digest("hex"),
    sizeBytes: bytes.byteLength,
    modifiedAt: 1_700_000_000_000,
  };
}

function fakePorts(overrides: Partial<SaveIntegrityPorts> = {}): SaveIntegrityPorts {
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

function hash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function projectWithExcerpt() {
  const sourceBytes = await syntheticPdf({ text: "EMBEDDED EXCERPT" });
  const source = defaultDocument("Plan.pdf", 1);
  source.path = "/drawings/Plan.pdf";
  source.relativePath = "Plan.pdf";
  source.sha256 = hash(sourceBytes);
  source.sizeBytes = sourceBytes.byteLength;
  const project = createProject(source);
  project.id = "project_persist";
  const target = paperSizePt("A4", "portrait");
  const geometry = pageGeometry({ x: 0, y: 0, width: 400, height: 300 }, null, 0);
  const crop = largestCenteredCrop(geometry.width, geometry.height, target.width / target.height);
  const derived = await deriveExcerptDocument({
    sourceName: "Plan.pdf",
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
  return { sourceBytes, project, derived };
}

function loadHost(
  installed: Array<{ documents: PDFDocumentProxy[]; project: Project; path: string | null }>,
): DocumentFlowHost {
  return {
    closeSearch: vi.fn(),
    confirmReplace: vi.fn(async () => true),
    rendererBusy: vi.fn(() => false),
    installDocuments: vi.fn(async (documents, project, path) => {
      installed.push({ documents, project, path });
    }),
    addDocumentToRenderer: vi.fn(),
    enqueuePageSize: vi.fn(async () => undefined),
    fitPage: vi.fn(),
    invalidate: vi.fn(),
    recommendSourceStorage: vi.fn(async () => false),
    applySourceStorage: vi.fn(async () => undefined),
    confirmLoadReport: vi.fn(async () => ({ decision: "open" as const })),
  };
}

beforeEach(() => {
  store.closeProject();
  clearAllPendingExcerpts();
  opened.calls.length = 0;
});

describe("page excerpt lossless persistence", () => {
  it("embeds derived excerpt bytes in browser downloads and reopens them", async () => {
    const setup = await projectWithExcerpt();
    await persistExcerptDocument(
      setup.project,
      null,
      setup.derived.documentRef,
      setup.derived.bytes,
    );
    expect(setup.derived.documentRef.embeddedPdf).toBeTruthy();
    store.setProject(setup.project, null, true);
    let downloaded = "";
    const ports = fakePorts({
      desktop: false,
      browserSave: async (contents) => {
        downloaded = contents;
        return true;
      },
    });
    expect(await saveProjectWithIntegrity(ports, false)).toBe(true);
    const reopened = parseProject(downloaded);
    expect(validateProject(reopened).filter((issue) => issue.severity === "error")).toEqual([]);
    const doc = reopened.documents.find((entry) => entry.id === setup.derived.documentRef.id)!;
    expect(doc.embeddedPdf).toBeTruthy();
    expect(base64ToBytes(doc.embeddedPdf!)).toEqual(setup.derived.bytes);
    expect(excerptDocumentBytes(doc, reopened.id)).toEqual(setup.derived.bytes);
    expect(reopened.documents[0].embeddedPdf).toBeUndefined();
    expect(reopened.pages.map((page) => page.documentId)).toContain(doc.id);
  });

  it("never embeds an ordinary source PDF in a browser save", async () => {
    const source = defaultDocument("Plan.pdf", 1);
    source.path = "/drawings/Plan.pdf";
    source.sha256 = "a".repeat(64);
    const project = createProject(source);
    store.setProject(project, null, true);
    let downloaded = "";
    expect(
      await saveProjectWithIntegrity(
        fakePorts({
          desktop: false,
          browserSave: async (contents) => {
            downloaded = contents;
            return true;
          },
        }),
        false,
      ),
    ).toBe(true);
    expect(downloaded).not.toContain("embeddedPdf");
  });

  it("loads and checksum-verifies embedded excerpt bytes on reopen", async () => {
    const setup = await projectWithExcerpt();
    await persistExcerptDocument(
      setup.project,
      null,
      setup.derived.documentRef,
      setup.derived.bytes,
    );
    const reopened = parseProject(JSON.stringify(setup.project));
    const excerptDoc = reopened.documents.find(
      (entry) => entry.id === setup.derived.documentRef.id,
    )!;
    reopened.documents = [excerptDoc];
    reopened.pages = reopened.pages.filter((page) => page.documentId === excerptDoc.id);
    const installed: Array<{
      documents: PDFDocumentProxy[];
      project: Project;
      path: string | null;
    }> = [];
    expect(await loadProjectData(loadHost(installed), reopened, null, false)).toBe(true);
    expect(installed).toHaveLength(1);
    expect(opened.calls).toHaveLength(1);
    expect(opened.calls[0].bytes).toEqual(setup.derived.bytes);
    expect(opened.calls[0].name).toBe(setup.derived.documentRef.name);
    const doc = installed[0].project.documents.find(
      (entry) => entry.id === setup.derived.documentRef.id,
    )!;
    expect(doc.path).toBeNull();
    expect(doc.sha256).toBe(setup.derived.sha256);
    expect(doc.embeddedPdf).toBeTruthy();

    excerptDoc.sha256 = "0".repeat(64);
    opened.calls.length = 0;
    expect(await loadProjectData(loadHost([]), reopened, null, false)).toBe(false);
    expect(opened.calls).toHaveLength(0);
  });

  it("prunes pending excerpts on project install and rejects another project's bytes", async () => {
    const setup = await projectWithExcerpt();
    await persistExcerptDocument(
      setup.project,
      null,
      setup.derived.documentRef,
      setup.derived.bytes,
    );
    const docId = setup.derived.documentRef.id;
    expect(pendingExcerptBytes(docId, setup.project.id)).toEqual(setup.derived.bytes);

    const other = structuredClone(setup.project);
    other.id = "project_other";
    delete other.documents[1].embeddedPdf;
    storePendingExcerpt("doc_stale", new Uint8Array([1, 2]));
    const sync = new RendererStoreSync({
      project: () => null,
      renderer: () => null,
      onPageOrderChanged: () => undefined,
      onDocumentsChanged: () => undefined,
      onSyncFailed: () => undefined,
    });
    sync.reset(other, null);
    expect(pendingExcerptBytes(docId)).toBeNull();
    expect(pendingExcerptBytes("doc_stale")).toBeNull();
    expect(excerptDocumentBytes(other.documents[1], other.id)).toBeNull();

    storePendingExcerpt(docId, setup.derived.bytes, setup.project.id);
    retainPendingExcerpts(setup.project);
    expect(pendingExcerptBytes(docId, setup.project.id)).toEqual(setup.derived.bytes);
  });

  it("serializes a browser copy with embedded pending bytes without consuming the original", async () => {
    const setup = await projectWithExcerpt();
    const document = setup.project.documents[1];
    delete document.embeddedPdf;
    storePendingExcerpt(document.id, setup.derived.bytes, setup.project.id);
    const json = await serializeProjectCopyWithExcerpts(setup.project, null);
    const copy = parseProject(json);
    const copied = copy.documents.find((entry) => entry.id === document.id)!;
    expect(copied.embeddedPdf).toBeTruthy();
    expect(base64ToBytes(copied.embeddedPdf!)).toEqual(setup.derived.bytes);
    expect(document.embeddedPdf).toBeUndefined();
    expect(pendingExcerptBytes(document.id, setup.project.id)).toEqual(setup.derived.bytes);
    expect(validateProject(copy).filter((issue) => issue.severity === "error")).toEqual([]);
  });

  it("ignores and reports stale embedded excerpt bytes beside a source path", () => {
    const project = createProject(defaultDocument("Plan.pdf", 1));
    project.id = "project_stale_excerpt";
    const doc = project.documents[0];
    doc.path = "/drawings/Plan.pdf";
    doc.relativePath = "Plan.pdf";
    doc.sha256 = "a".repeat(64);
    doc.embeddedPdf = "JVBERi0xLjQK";
    storePendingExcerpt(doc.id, new Uint8Array([1, 2, 3]), project.id, "b".repeat(64));
    expect(excerptDocumentBytes(doc, project.id)).toBeNull();
    retainPendingExcerpts(project);
    expect(pendingExcerptBytes(doc.id, project.id)).toBeNull();
    expect(validateProject(project)).toContainEqual(
      expect.objectContaining({
        code: "embeddedExcerptWithPath",
        severity: "warning",
        entity: { kind: "document", id: doc.id },
      }),
    );
  });

  it("keeps embedded excerpt PDFs self-contained in packages and backup restore checks", async () => {
    const setup = await projectWithExcerpt();
    await persistExcerptDocument(
      setup.project,
      null,
      setup.derived.documentRef,
      setup.derived.bytes,
    );
    const paths = documentArchivePaths(setup.project);
    expect(paths.has(setup.derived.documentRef.id)).toBe(false);
    const json = portableProjectJson(setup.project, paths);
    const packaged = parseProject(json);
    const doc = packaged.documents.find((entry) => entry.id === setup.derived.documentRef.id)!;
    expect(doc.relativePath).toBeNull();
    expect(base64ToBytes(doc.embeddedPdf!)).toEqual(setup.derived.bytes);
    expect(() => validatePackagedProjectJson(json)).not.toThrow();
    expect(documentNeedsSource(doc)).toBe(false);
    expect(documentNeedsSource(setup.project.documents[0])).toBe(true);
  });
});
