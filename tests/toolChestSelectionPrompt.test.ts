// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DialogsModule from "../src/ui/dialogs";

const { textDialogMock } = vi.hoisted(() => ({ textDialogMock: vi.fn() }));
vi.mock("../src/ui/dialogs", async (importOriginal) => {
  const actual = await importOriginal<typeof DialogsModule>();
  return { ...actual, textDialog: textDialogMock };
});

import { store } from "../src/state/store";
import { createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import {
  analyzeSelectionComposition,
  armTool,
  buildSelectionTool,
  createSetForHome,
  disarmTool,
  flushLocalLibrary,
  initializeLocalLibrary,
  insertToolForHome,
  placeToolChestCopy,
  resetLocalLibraryForTests,
  saveDisplayName,
} from "../src/features/toolChest";
import { TOOL_LIBRARY_DB_NAME } from "../src/features/toolChest/io/toolLibraryDb";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function deleteToolLibraryDb(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(TOOL_LIBRARY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function projectWithUserToken(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  const layer = layersForKind(project, "draw")[0];
  const items: MarkupItem[] = [
    {
      id: "item_rect",
      pageId: pageIdFor(1),
      kind: "rect",
      points: [
        { x: 0, y: 0 },
        { x: 20, y: 10 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: "item_text",
      pageId: pageIdFor(1),
      kind: "text",
      points: [{ x: 5, y: 5 }],
      color: "#1a2024",
      strokeWidth: 1,
      text: "Reviewed Old",
      dynamicText: { template: "Reviewed {user}", resolved: "Reviewed Old", resolvedAt: NOW },
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  layer.items.push(...items);
  return project;
}

function toolForProject(project: Project) {
  const layer = layersForKind(project, "draw")[0];
  const analysis = analyzeSelectionComposition(project, [
    { layerId: layer.id, itemId: "item_rect" },
    { layerId: layer.id, itemId: "item_text" },
  ]);
  if (!analysis.ok) throw new Error(analysis.problem);
  return buildSelectionTool(analysis.composition.snapshot, {
    id: "tool_token",
    name: "Token comp",
    now: NOW,
  })!;
}

beforeEach(async () => {
  localStorage.clear();
  store.closeProject();
  disarmTool();
  textDialogMock.mockReset();
  await deleteToolLibraryDb();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  saveDisplayName("");
});

afterEach(async () => {
  disarmTool();
  await flushLocalLibrary().catch(() => undefined);
  store.closeProject();
  await deleteToolLibraryDb();
  localStorage.clear();
  resetLocalLibraryForTests();
});

describe("selection dynamic user token prompt", () => {
  it("prompts once at arm time when {user} has no stored value and resolves the placed snapshot", async () => {
    const project = projectWithUserToken();
    const tool = toolForProject(project);
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Tokens" })!;
    insertToolForHome("project", set.id, tool);
    store.setSelectionMany([]);
    textDialogMock.mockResolvedValueOnce("Bo");
    expect(await armTool("project", set.id, tool.id)).toBe(true);
    expect(textDialogMock).toHaveBeenCalledTimes(1);
    expect(placeToolChestCopy({ x: 200, y: 200 })).toBe(true);
    expect(textDialogMock).toHaveBeenCalledTimes(1);
    const placedIds = new Set(store.ui.selection.map((ref) => ref.itemId));
    const placedText = store
      .project!.layers.flatMap((layer) => layer.items)
      .find((item) => item.kind === "text" && placedIds.has(item.id))!;
    expect(placedText.text).toBe("Reviewed Bo");
    expect(placedText.dynamicText).toMatchObject({
      template: "Reviewed {user}",
      resolved: "Reviewed Bo",
    });
  });

  it("does not arm when the user cancels the prompt", async () => {
    const project = projectWithUserToken();
    const tool = toolForProject(project);
    store.setProject(project, null);
    const set = createSetForHome("project", { name: "Tokens" })!;
    insertToolForHome("project", set.id, tool);
    textDialogMock.mockResolvedValueOnce(null);
    expect(await armTool("project", set.id, tool.id)).toBe(false);
    expect(store.ui.activeTool).toBe("select");
  });
});
