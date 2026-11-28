// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { OpenPagesController } from "../src/features/openPages";
import { applySourceReplacement, removeDocumentAndPages } from "../src/features/pageModel";
import { createProject, defaultDocument } from "../src/model/layers";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

function projectWithPages(count: number): ReturnType<typeof createProject> {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", count)));
}

function tabIds(mount: HTMLElement): Array<string | undefined> {
  return [...mount.querySelectorAll<HTMLElement>('[role="tab"]')].map((tab) => tab.dataset.pageId);
}

function activeId(mount: HTMLElement): string | undefined {
  return [...mount.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (tab) => tab.getAttribute("aria-selected") === "true",
  )?.dataset.pageId;
}

interface Mounted {
  mount: HTMLElement;
  controller: OpenPagesController;
  visited: number[];
}

let current: OpenPagesController | null = null;

function mountController(): Mounted {
  const mount = document.createElement("div");
  document.body.append(mount);
  const visited: number[] = [];
  const controller = new OpenPagesController({
    mount,
    goToPage: (page) => {
      visited.push(page);
      store.setPage(page);
    },
  });
  current = controller;
  controller.start();
  return { mount, controller, visited };
}

afterEach(() => {
  current?.dispose();
  current = null;
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  store.closeProject();
  document.body.replaceChildren();
});

describe("open-pages lifecycle beyond page delete and reorder", () => {
  it("keeps the open set when a document import appends pages", () => {
    const { mount } = mountController();
    store.setProject(projectWithPages(2), null);
    store.setPage(2);
    current!.pinPage(pageIdFor(2));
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
    const { mount } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(1);
    current!.pinPage(pageIdFor(1));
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
    store.emit("project");

    expect(result?.updatedDocument).toBe(true);
    expect(store.projectLoadId).toBe(loadId);
    expect(tabIds(mount)).toEqual([pageIdFor(1), pageIdFor(3)]);
    expect(activeId(mount)).toBe(pageIdFor(3));
  });

  it("prunes only the pages removed after a partial source replacement", async () => {
    const { mount } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(1);
    current!.pinPage(pageIdFor(1));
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
    store.emit("project");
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

  it("keeps a working row in a read-only session without touching the project", () => {
    const { mount } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setReadOnly(true);

    current!.pinPage(pageIdFor(1));
    store.setPage(2);
    expect(tabIds(mount)).toEqual([pageIdFor(1), pageIdFor(2)]);
    expect(activeId(mount)).toBe(pageIdFor(2));

    current!.close(pageIdFor(1));
    expect(tabIds(mount)).toEqual([pageIdFor(2)]);
    expect(activeId(mount)).toBe(pageIdFor(2));
    expect(store.ui.page).toBe(2);
    expect(store.project!.pages).toHaveLength(3);
    expect(store.dirty).toBe(false);
  });

  it("keeps tab identity and order across reorder undo and redo", () => {
    const { mount } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    current!.pinPage(pageIdFor(2));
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
    const { mount } = mountController();
    store.setProject(projectWithPages(3), null);
    store.setPage(2);
    current!.pinPage(pageIdFor(2));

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
