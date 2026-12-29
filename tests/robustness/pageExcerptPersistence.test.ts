// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { t } from "../../src/i18n";
import {
  managedDrawingsFolder,
  parseProject,
  resolveRelativePath,
  serializeProject,
} from "../../src/io/projectFile";
import { validateProject } from "../../src/model/integrity";
import { createProject, defaultDocument } from "../../src/model/layers";
import { store } from "../../src/state/store";
import {
  saveProjectWithIntegrity,
  type ProjectFileStamp,
  type SaveIntegrityPorts,
} from "../../src/features/saveIntegrity";
import { ProjectSession, type ProjectSessionHost } from "../../src/app/projectSession";
import { deriveExcerptDocument } from "../../src/features/pageExcerpt/controller/excerpt";
import { paperSizePt } from "../../src/features/pageExcerpt/model/paper";
import { largestCenteredCrop } from "../../src/features/pageExcerpt/model/crop";
import { excerptFileName } from "../../src/features/pageExcerpt/model/document";
import {
  clearAllPendingExcerpts,
  excerptDocumentBytes,
  pendingExcerptBytes,
  persistExcerptDocument,
} from "../../src/features/pageExcerpt/io/managedStore";

interface ExcerptWriteCall {
  path: string;
  bytes: Uint8Array;
  protectedPaths: readonly string[];
}

const fsState = vi.hoisted(() => ({
  writes: [] as ExcerptWriteCall[],
  excerptFail: null as Error | null,
  corrupt: false,
  textWrites: [] as string[],
  toasts: [] as Array<{ message: string; kind?: string }>,
  dialogs: [] as Array<{ title: string; message: string }>,
}));

const platformState = vi.hoisted(() => ({
  choosePath: null as string | null,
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
      if (fsState.excerptFail) throw fsState.excerptFail;
      const data = fsState.corrupt ? new Uint8Array([1, 2, 3]) : bytes;
      await mkdir(nodePath.dirname(target), { recursive: true });
      await writeFile(target, data);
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
    chooseSavePath: async () => platformState.choosePath,
    writeTextFile: async (target: string, contents: string) => {
      fs.writeFileSync(target, contents);
      fsState.textWrites.push(target);
    },
    saveTextFile: async () => "downloaded.gridscalr",
    addRecent: () => undefined,
  };
});

vi.mock("../../src/ui/toast", () => ({
  toast: (message: string, kind?: string) => {
    fsState.toasts.push({ message, kind });
  },
}));

vi.mock("../../src/ui/dialogs", () => ({
  messageDialog: async (title: string, message: string) => {
    fsState.dialogs.push({ title, message });
  },
  unsavedChangesDialog: async () => "cancel",
  confirmDialog: async () => false,
}));

vi.mock("../../src/app/documentImport", () => ({
  openDocument: vi.fn(async () => null),
}));

const temporaryDirectories: string[] = [];

function temporaryDirectory(): string {
  const directory = mkdtempSync(path.join(tmpdir(), "gridscalr-excerpt-copy-"));
  temporaryDirectories.push(directory);
  return directory;
}

function hash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

type ExcerptSetup = Awaited<ReturnType<typeof projectWithExcerpt>>;

function pendingFor(setup: ExcerptSetup): Uint8Array {
  return pendingExcerptBytes(setup.derived.documentRef.id, setup.project.id)!.slice();
}

function stampFor(contents: string): ProjectFileStamp {
  const bytes = Buffer.from(contents, "utf8");
  return {
    sha256: hash(bytes),
    sizeBytes: bytes.byteLength,
    modifiedAt: 1_700_000_000_000,
  };
}

async function samplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText("COPY SOURCE DRAWING", { x: 50, y: 150, size: 14, font });
  page.drawRectangle({ x: 20, y: 20, width: 80, height: 60, borderWidth: 2 });
  return doc.save();
}

async function projectWithExcerpt() {
  const directory = temporaryDirectory();
  const sourcePath = path.join(directory, "Source.pdf");
  const sourceBytes = await samplePdf();
  writeFileSync(sourcePath, sourceBytes);
  const sourceDocument = defaultDocument("Source.pdf", 1);
  sourceDocument.path = sourcePath;
  sourceDocument.relativePath = "Source.pdf";
  sourceDocument.sha256 = hash(sourceBytes);
  sourceDocument.sizeBytes = sourceBytes.byteLength;
  const project = createProject(sourceDocument);
  project.id = "project_copy_test";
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

function fakePorts(
  disk: Map<string, string>,
  options: {
    conflictQueue?: string[];
    writeError?: Error | null;
    errors?: string[];
  } = {},
): SaveIntegrityPorts {
  return {
    desktop: true,
    chooseSavePath: async () => platformState.choosePath,
    readStamp: async (target) => {
      const contents = disk.get(target);
      if (contents !== undefined) return stampFor(contents);
      return existsSync(target) ? stampFor(readFileSync(target, "utf8")) : null;
    },
    write: async (target, contents) => {
      if (options.writeError) throw options.writeError;
      disk.set(target, contents);
      writeFileSync(target, contents);
      return stampFor(contents);
    },
    pathExists: async (target) => existsSync(target),
    locateDrawing: async () => null,
    readText: async (target) => disk.get(target) ?? readFileSync(target, "utf8"),
    browserSave: async () => true,
    loadProjectText: async () => true,
    loadProjectData: async () => true,
    afterSave: () => undefined,
    notify: () => undefined,
    notifyError: (_title, message) => {
      options.errors?.push(message);
    },
    conflict: async () => (options.conflictQueue?.shift() ?? "cancel") as never,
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
  };
}

beforeEach(() => {
  store.closeProject();
  clearAllPendingExcerpts();
  fsState.writes.length = 0;
  fsState.excerptFail = null;
  fsState.corrupt = false;
  fsState.textWrites.length = 0;
  fsState.toasts.length = 0;
  fsState.dialogs.length = 0;
  platformState.choosePath = null;
});

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("page excerpt copy and desktop save persistence", () => {
  it("materializes pending excerpts into a save-copy folder without touching the open project", async () => {
    const setup = await projectWithExcerpt();
    delete setup.project.documents[1].embeddedPdf;
    const beforeProject = JSON.stringify(setup.project);
    const beforePending = pendingFor(setup);
    store.setProject(setup.project, null, true);
    const session = new ProjectSession({} as ProjectSessionHost);
    const copyPath = path.join(setup.directory, "Plan copy.gridscalr");
    platformState.choosePath = copyPath;

    expect(await session.saveProjectCopyOf(setup.project, "-copy")).toBe(true);
    expect(existsSync(copyPath)).toBe(true);
    const copy = parseProject(readFileSync(copyPath, "utf8"));
    expect(validateProject(copy).filter((issue) => issue.severity === "error")).toEqual([]);
    const excerptDoc = copy.documents.find((entry) => entry.id === setup.derived.documentRef.id)!;
    const expectedName = excerptFileName(setup.derived.documentRef.name, setup.derived.sha256);
    expect(excerptDoc.storage).toBe("managed");
    expect(excerptDoc.embeddedPdf).toBeUndefined();
    expect(excerptDoc.relativePath).toBe(`Plan copy.drawings/${expectedName}`);
    expect(excerptDoc.path).toBe(path.join(managedDrawingsFolder(copyPath)!, expectedName));
    expect(readFileSync(excerptDoc.path!)).toEqual(Buffer.from(setup.derived.bytes));
    expect(resolveRelativePath(copyPath, excerptDoc.relativePath)).toBe(excerptDoc.path);
    expect(copy.documents[0].path).toBe(setup.sourcePath);
    expect(JSON.stringify(setup.project)).toBe(beforeProject);
    expect(pendingFor(setup)).toEqual(beforePending);
    expect(store.projectPath).toBeNull();
    expect(store.dirty).toBe(true);
    expect(readFileSync(setup.sourcePath)).toEqual(Buffer.from(setup.sourceBytes));

    const repairedPath = path.join(setup.directory, "Plan repaired.gridscalr");
    platformState.choosePath = repairedPath;
    expect(await session.saveProjectCopyOf(setup.project, "-repaired")).toBe(true);
    const repaired = parseProject(readFileSync(repairedPath, "utf8"));
    const repairedDoc = repaired.documents.find(
      (entry) => entry.id === setup.derived.documentRef.id,
    )!;
    expect(repairedDoc.relativePath).toMatch(/^Plan repaired\.drawings\//);
    expect(readFileSync(repairedDoc.path!)).toEqual(Buffer.from(setup.derived.bytes));
    expect(JSON.stringify(setup.project)).toBe(beforeProject);
    expect(pendingFor(setup)).toEqual(beforePending);
    expect(readFileSync(setup.sourcePath)).toEqual(Buffer.from(setup.sourceBytes));
  });

  it("fails a copy without false success when the excerpt file cannot be written", async () => {
    const setup = await projectWithExcerpt();
    delete setup.project.documents[1].embeddedPdf;
    const beforeProject = JSON.stringify(setup.project);
    const beforePending = pendingFor(setup);
    store.setProject(setup.project, null, true);
    const session = new ProjectSession({} as ProjectSessionHost);
    const copyPath = path.join(setup.directory, "Plan copy.gridscalr");
    platformState.choosePath = copyPath;
    fsState.excerptFail = new Error("disk full");

    expect(await session.saveProjectCopyOf(setup.project, "-copy")).toBe(false);
    expect(existsSync(copyPath)).toBe(false);
    expect(fsState.textWrites).toEqual([]);
    expect(fsState.dialogs.at(-1)?.title).toBe(t("app.couldNotSaveCopy"));
    expect(fsState.dialogs.at(-1)?.message).toContain("disk full");
    expect(fsState.toasts.some((entry) => entry.kind === "success")).toBe(false);
    expect(JSON.stringify(setup.project)).toBe(beforeProject);
    expect(pendingFor(setup)).toEqual(beforePending);
    expect(store.dirty).toBe(true);
    expect(store.projectPath).toBeNull();
  });

  it("materializes excerpts into a conflicted copy's drawings folder", async () => {
    const setup = await projectWithExcerpt();
    const targetPath = path.join(setup.directory, "Project.gridscalr");
    const diskText = serializeProject(createProject(defaultDocument("Remote.pdf", 1)));
    writeFileSync(targetPath, diskText);
    store.setProject(setup.project, targetPath, true);
    store.fileStamp = stampFor("previous disk version");
    const pendingBefore = pendingExcerptBytes(
      setup.derived.documentRef.id,
      setup.project.id,
    )!.slice();
    const beforeProject = JSON.stringify(setup.project);
    const disk = new Map([[targetPath, diskText]]);
    const errors: string[] = [];

    expect(
      await saveProjectWithIntegrity(
        fakePorts(disk, { conflictQueue: ["conflicted-copy"], errors }),
        false,
      ),
    ).toBe(true);
    expect(readFileSync(targetPath, "utf8")).toBe(diskText);
    const copyPath = [...disk.keys()].find((key) => key !== targetPath)!;
    expect(copyPath).toBeTruthy();
    expect(existsSync(copyPath)).toBe(true);
    const copy = parseProject(readFileSync(copyPath, "utf8"));
    const excerptDoc = copy.documents.find((entry) => entry.id === setup.derived.documentRef.id)!;
    const copyFolder = path.basename(copyPath).replace(/\.gridscalr$/i, "");
    expect(excerptDoc.storage).toBe("managed");
    expect(excerptDoc.embeddedPdf).toBeUndefined();
    expect(excerptDoc.relativePath?.startsWith(`${copyFolder}.drawings/`) ?? false).toBe(true);
    expect(readFileSync(excerptDoc.path!)).toEqual(Buffer.from(setup.derived.bytes));
    expect(resolveRelativePath(copyPath, excerptDoc.relativePath)).toBe(excerptDoc.path);
    expect(validateProject(copy).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(errors).toEqual([]);
    expect(JSON.stringify(setup.project)).toBe(beforeProject);
    expect(pendingFor(setup)).toEqual(pendingBefore);
    expect(store.projectPath).toBe(targetPath);
    expect(store.dirty).toBe(true);
    expect(readFileSync(setup.sourcePath)).toEqual(Buffer.from(setup.sourceBytes));
  });

  it("reports a conflicted-copy write failure instead of claiming success", async () => {
    const setup = await projectWithExcerpt();
    const targetPath = path.join(setup.directory, "Project.gridscalr");
    const diskText = serializeProject(createProject(defaultDocument("Remote.pdf", 1)));
    writeFileSync(targetPath, diskText);
    store.setProject(setup.project, targetPath, true);
    store.fileStamp = stampFor("previous disk version");
    const disk = new Map([[targetPath, diskText]]);
    const errors: string[] = [];
    fsState.excerptFail = new Error("copy disk full");

    expect(
      await saveProjectWithIntegrity(
        fakePorts(disk, { conflictQueue: ["conflicted-copy"], errors }),
        false,
      ),
    ).toBe(false);
    expect(errors.at(-1)).toContain("copy disk full");
    expect(fsState.writes).toEqual([]);
    expect([...disk.keys()]).toEqual([targetPath]);
    expect(readFileSync(targetPath, "utf8")).toBe(diskText);
    expect(store.dirty).toBe(true);
  });

  it("restores an embedded excerpt from a recovery snapshot and materializes it on desktop save", async () => {
    const setup = await projectWithExcerpt();
    const snapshot = JSON.stringify(setup.project);
    clearAllPendingExcerpts();
    const restored = parseProject(snapshot);
    const excerptDoc = restored.documents.find(
      (entry) => entry.id === setup.derived.documentRef.id,
    )!;
    expect(excerptDocumentBytes(excerptDoc, restored.id)).toEqual(setup.derived.bytes);
    store.setProject(restored, null, true);
    platformState.choosePath = path.join(setup.directory, "Restored.gridscalr");

    expect(await saveProjectWithIntegrity(fakePorts(new Map()), false)).toBe(true);
    const savedPath = platformState.choosePath!;
    const saved = parseProject(readFileSync(savedPath, "utf8"));
    expect(validateProject(saved).filter((issue) => issue.severity === "error")).toEqual([]);
    const savedDoc = saved.documents.find((entry) => entry.id === setup.derived.documentRef.id)!;
    expect(savedDoc.storage).toBe("managed");
    expect(savedDoc.embeddedPdf).toBeUndefined();
    expect(savedDoc.relativePath).toMatch(/^Restored\.drawings\//);
    expect(readFileSync(savedDoc.path!)).toEqual(Buffer.from(setup.derived.bytes));
    expect(pendingExcerptBytes(savedDoc.id)).toBeNull();
    expect(readFileSync(setup.sourcePath)).toEqual(Buffer.from(setup.sourceBytes));
  });
});
