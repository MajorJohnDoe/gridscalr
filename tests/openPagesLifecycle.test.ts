// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PDFDocumentProxy } from "pdfjs-dist";

vi.mock("../src/ui/dialogs", () => ({
  confirmDialog: vi.fn(async () => true),
  messageDialog: vi.fn(async () => undefined),
}));

vi.mock("../src/features/sessionRecovery", () => ({
  recordStructuralCheckpoint: vi.fn(async () => undefined),
}));

import { commitSourceReplacement } from "../src/app/replacementFlows";
import {
  applySourceReplacement,
  removeDocumentAndPages,
  type SourceReplacementResult,
} from "../src/features/pageModel";
import { defaultDocument } from "../src/model/layers";
import type { PdfRenderer } from "../src/pdf/pdfRenderer";
import { store } from "../src/state/store";
import {
  activeId,
  mountController,
  projectWithPages,
  resetOpenPages,
  tabIds,
} from "./helpers/openPages";
import { pageIdFor } from "./helpers/pages";

/**
 * Publishes a replacement through the app boundary the real flow uses, so a
 * change to the store notification inside `commitSourceReplacement` fails here
 * instead of being masked by a hand-written `store.emit`.
 */
function commitReplacement(result: SourceReplacementResult, newPageCount: number): void {
  const renderer = {
    replaceDocument: vi.fn(),
    addDocument: vi.fn(),
  } as unknown as PdfRenderer;
  commitSourceReplacement(result, renderer, 0, {} as PDFDocumentProxy, newPageCount);
}

afterEach(resetOpenPages);

describe("open-pages lifecycle beyond page delete and reorder", () => {
  it("keeps the open set when a document import appends pages", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(2), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(1);
    expect(tabIds(mount)).toEqual([pageIdFor(2), pageIdFor(1)]);
    const loadId = store.projectLoadId;

    store.addDocument({ ...defaultDocument("Added.pdf", 2), id: "doc_added" });

    expect(store.projectLoadId).toBe(loadId);
    expect(store.project!.pages).toHaveLength(4);
    expect(tabIds(mount)).toEqual([pageIdFor(2), pageIdFor(1)]);
    expect(activeId(mount)).toBe(pageIdFor(1));

    // The appended pages are live: opening one replaces the preview tab.
    const addedPageId = store.project!.pages[3].id;
    store.setPage(4);
    expect(tabIds(mount)).toEqual([pageIdFor(2), addedPageId]);
    expect(activeId(mount)).toBe(addedPageId);
  });

  it("keeps tabs through a full source replacement because every PageId survives", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(1);
    controller.pinPage(pageIdFor(1));
    store.setPage(3);
    expect(tabIds(mount)).toEqual([pageIdFor(1), pageIdFor(3)]);
    const loadId = store.projectLoadId;
    const project = store.project!;
    const documentId = project.documents[0].id;

    const result = applySourceReplacement(project, {
      documentId,
      newDocument: { ...defaultDocument("Revision.pdf", 3), id: "doc_revision" },
      mappings: [
        { pageId: pageIdFor(1), newLocalPage: 1 },
        { pageId: pageIdFor(2), newLocalPage: 2 },
        { pageId: pageIdFor(3), newLocalPage: 3 },
      ],
    });
    const reasons: string[] = [];
    const stop = store.subscribe((reason) => reasons.push(reason));
    commitReplacement(result!, 3);
    stop();

    // The boundary itself: `commitSourceReplacement` must notify the store, or
    // the controller never sees the replacement even when every tab survives.
    expect(reasons).toEqual(["project"]);
    expect(result?.updatedDocument).toBe(true);
    expect(store.projectLoadId).toBe(loadId);
    expect(tabIds(mount)).toEqual([pageIdFor(1), pageIdFor(3)]);
    expect(activeId(mount)).toBe(pageIdFor(3));
  });

  it("prunes only the pages removed after a partial source replacement", async () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(1);
    controller.pinPage(pageIdFor(1));
    store.setPage(3);
    const loadId = store.projectLoadId;
    const project = store.project!;
    const oldDocumentId = project.documents[0].id;

    // Only page 1 is mapped; pages 2 and 3 stay on the superseded source.
    const result = applySourceReplacement(project, {
      documentId: oldDocumentId,
      newDocument: { ...defaultDocument("Revision.pdf", 1), id: "doc_revision" },
      mappings: [{ pageId: pageIdFor(1), newLocalPage: 1 }],
    });
    const reasons: string[] = [];
    const stop = store.subscribe((reason) => reasons.push(reason));
    commitReplacement(result!, 1);
    stop();
    expect(reasons).toEqual(["project"]);
    expect(result?.supersededPages).toBe(2);
    expect(tabIds(mount)).toEqual([pageIdFor(1), pageIdFor(3)]);

    // The explicit Remove superseded pages action deletes the old source and
    // every page still on it. The shared prune path must drop only that tab.
    store.mutate(
      (next) => {
        removeDocumentAndPages(next, oldDocumentId);
      },
      "project",
      { history: false },
    );
    await Promise.resolve();

    expect(store.projectLoadId).toBe(loadId);
    expect(store.project!.pages).toHaveLength(1);
    expect(tabIds(mount)).toEqual([pageIdFor(1)]);
    expect(activeId(mount)).toBe(pageIdFor(1));
    expect(store.ui.page).toBe(1);
  });

  it("prunes every tab whose page a bulk delete removes", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(1);
    controller.pinPage(pageIdFor(1));
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);
    expect(tabIds(mount)).toEqual([pageIdFor(1), pageIdFor(2), pageIdFor(3)]);

    const summary = store.deletePages([pageIdFor(1), pageIdFor(2)]);

    expect(summary?.pageIds).toEqual([pageIdFor(1), pageIdFor(2)]);
    expect(store.project!.pages.map((page) => page.id)).toEqual([pageIdFor(3)]);
    expect(tabIds(mount)).toEqual([pageIdFor(3)]);
    expect(activeId(mount)).toBe(pageIdFor(3));
    expect(store.ui.page).toBe(1);
  });

  it("keeps a working row in a read-only session without touching the project", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setReadOnly(true);

    controller.pinPage(pageIdFor(1));
    store.setPage(2);
    expect(tabIds(mount)).toEqual([pageIdFor(1), pageIdFor(2)]);
    expect(activeId(mount)).toBe(pageIdFor(2));

    controller.close(pageIdFor(1));
    expect(tabIds(mount)).toEqual([pageIdFor(2)]);
    expect(activeId(mount)).toBe(pageIdFor(2));
    expect(store.ui.page).toBe(2);
    expect(store.project!.pages).toHaveLength(3);
    expect(store.dirty).toBe(false);
  });

  it("keeps tab identity and order across reorder undo and redo", () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));
    store.setPage(3);
    expect(tabIds(mount)).toEqual([pageIdFor(2), pageIdFor(3)]);

    store.reorderPage(pageIdFor(1), 1);
    expect(tabIds(mount)).toEqual([pageIdFor(2), pageIdFor(3)]);
    expect(activeId(mount)).toBe(pageIdFor(3));

    store.undo();
    expect(tabIds(mount)).toEqual([pageIdFor(2), pageIdFor(3)]);
    expect(activeId(mount)).toBe(pageIdFor(3));

    store.redo();
    expect(tabIds(mount)).toEqual([pageIdFor(2), pageIdFor(3)]);
    expect(activeId(mount)).toBe(pageIdFor(3));
  });

  it("prunes a preview tab for an inserted page that undo removes", async () => {
    const { mount, controller } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    controller.pinPage(pageIdFor(2));

    const inserted = store.insertPageRecord(pageIdFor(1), 0);
    expect(inserted).toBeTruthy();
    expect(tabIds(mount)).toEqual([pageIdFor(2), inserted]);
    expect(activeId(mount)).toBe(inserted);

    store.undo();
    await Promise.resolve();
    expect(store.project!.pages).toHaveLength(3);
    expect(tabIds(mount)).toEqual([pageIdFor(2)]);
    expect(activeId(mount)).toBe(pageIdFor(2));
    expect(store.ui.page).toBe(2);

    store.redo();
    expect(store.project!.pages).toHaveLength(4);
    expect(tabIds(mount)).toEqual([pageIdFor(2)]);
    expect(activeId(mount)).toBe(pageIdFor(2));
  });
});
