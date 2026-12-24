// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectSession, type ProjectSessionHost } from "../src/app/projectSession";
import { setLanguagePreference } from "../src/i18n";
import {
  assignToolsToGroupForHome,
  createGroupForHome,
  createSetForHome,
  dropFilesOnToolChestManager,
  dropImageFilesOnToolChest,
  getProjectToolSets,
  initializeLocalLibrary,
  insertToolForHome,
  overToolChestManager,
  openToolChestManagerDialog,
  resetLocalLibraryForTests,
  serializeToolsFile,
} from "../src/features/toolChest";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project, ToolChestTool, ToolSet } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function nextFrame(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

function waitFor<T>(read: () => T | null | undefined): Promise<T> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const value = read();
      if (value) {
        resolve(value);
        return;
      }
      if (Date.now() - started > 1500) {
        reject(new Error("timed out waiting for condition"));
        return;
      }
      setTimeout(tick, 10);
    };
    tick();
  });
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function tool(id: string, name: string, overrides: Partial<ToolChestTool> = {}): ToolChestTool {
  return {
    id,
    name,
    type: "measure",
    mode: "properties",
    payload: { measurementKind: "length", color: "#e30613", strokeWidth: 2 },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeSet(
  home: "project" | "local",
  input: { name: string; tools?: ToolChestTool[]; groups?: string[] },
): ToolSet {
  const set = createSetForHome(home, { name: input.name });
  if (!set) throw new Error("set creation failed");
  for (const name of input.groups ?? []) createGroupForHome(home, set.id, name);
  for (const entry of input.tools ?? []) insertToolForHome(home, set.id, entry);
  return (home === "project" ? getProjectToolSets() : []).find((entry) => entry.id === set.id)!;
}

function manager(): HTMLElement {
  const modal = document.querySelector<HTMLElement>(".toolchest-manager-dialog");
  if (!modal) throw new Error("manager dialog is not open");
  return modal;
}

function hint(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".mgr-drag-hint");
  if (!node) throw new Error("missing drag hint");
  return node;
}

function toastText(): string {
  return document.querySelector(".toast-stack")?.textContent ?? "";
}

function buttonByText(root: ParentNode, text: string): HTMLButtonElement {
  const button = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent?.trim() === text,
  );
  if (!button) throw new Error(`missing button ${text}`);
  return button;
}

function modalWithTitle(title: string): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>(".dialog-layer .dlg, .dialog-layer .modal")].find(
      (modal) => modal.querySelector(".dlg-titles h2, .modal-titles h2")?.textContent === title,
    ) ?? null
  );
}

function waitForDialog(title: string): Promise<HTMLElement> {
  return waitFor(() => modalWithTitle(title));
}

function svgFile(name = "Sign.svg"): File {
  return new File(
    [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" fill="#e30613"/></svg>',
    ],
    name,
    { type: "image/svg+xml" },
  );
}

function fileDropEvent(type: string, files: File[], x = 10, y = 10): DragEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent;
  Object.defineProperty(event, "clientX", { value: x });
  Object.defineProperty(event, "clientY", { value: y });
  Object.defineProperty(event, "dataTransfer", {
    value: {
      types: ["Files"],
      files,
      items: [],
      effectAllowed: "",
      dropEffect: "",
      setData: () => undefined,
      getData: () => "",
    },
  });
  return event;
}

function fakeHost(): ProjectSessionHost {
  return {
    pageDrop: { over: vi.fn(), leave: vi.fn(), drop: vi.fn(async () => true) },
  } as unknown as ProjectSessionHost;
}

const elementFromPointDescriptor = Object.getOwnPropertyDescriptor(document, "elementFromPoint");

function stubElementFromPoint(element: Element): void {
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    writable: true,
    value: vi.fn(() => element),
  });
}

function restoreElementFromPoint(): void {
  if (elementFromPointDescriptor) {
    Object.defineProperty(document, "elementFromPoint", elementFromPointDescriptor);
  } else {
    delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
  }
}

beforeEach(async () => {
  localStorage.clear();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  closeAllDialogs();
  store.closeProject();
  await setLanguagePreference("en");
  store.setProject(makeProject(), null);
});

afterEach(() => {
  restoreElementFromPoint();
  closeAllDialogs();
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("Tool Chest manager file-drop routing", () => {
  it("resolves targets on set rows, subgroup rows, headings, cards, the library surface and empty drop zones", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition", "Fire protection"],
      tools: [tool("t_a", "Alpha")],
    });
    const groups = getProjectToolSets()[0].groups!;
    assignToolsToGroupForHome("project", set.id, ["t_a"], groups[0].id);
    const empty = makeSet("project", { name: "Empty set" });
    openToolChestManagerDialog();
    await nextFrame();
    const svg = svgFile();

    const modal = manager();
    const setRow = modal.querySelector<HTMLElement>(`.mgr-set-row[data-set-id="${set.id}"]`)!;
    setRow.dispatchEvent(fileDropEvent("dragover", [svg]));
    expect(hint().hidden).toBe(false);
    expect(hint().textContent).toBe("Drop files to add them to ISO 7010");

    modal
      .querySelector<HTMLButtonElement>(`.mgr-set-row[data-set-id="${set.id}"] .mgr-set-toggle`)!
      .click();
    await nextFrame();
    const childRow = modal.querySelector<HTMLElement>(
      `.mgr-tree-group-row[data-tree-group="${groups[0].id}"]`,
    )!;
    childRow.dispatchEvent(fileDropEvent("dragover", [svg]));
    expect(hint().textContent).toBe("Drop files to add them to ISO 7010 · Safe condition");

    const heading = modal.querySelector<HTMLElement>(
      `.mgr-group-head[data-drop-group-id="${groups[0].id}"]`,
    )!;
    heading.dispatchEvent(fileDropEvent("dragover", [svg]));
    expect(hint().textContent).toBe("Drop files to add them to ISO 7010 · Safe condition");

    const card = modal.querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_a"]')!;
    card.dispatchEvent(fileDropEvent("dragover", [svg]));
    expect(hint().textContent).toBe("Drop files to add them to ISO 7010 · Safe condition");

    const content = modal.querySelector<HTMLElement>(".mgr-content")!;
    content.dispatchEvent(fileDropEvent("dragover", [svg]));
    expect(hint().textContent).toBe("Drop files to add them to ISO 7010");

    modal.querySelector<HTMLElement>(`.mgr-set-row[data-set-id="${empty.id}"]`)!.click();
    await nextFrame();
    const zone = manager().querySelector<HTMLElement>(".mgr-empty-dropzone")!;
    zone.dispatchEvent(fileDropEvent("dragover", [svg]));
    expect(hint().textContent).toBe("Drop files to add them to Empty set");
  });

  it("drops files on an empty subgroup chip into that subgroup", async () => {
    const set = makeSet("project", { name: "Empty set", groups: ["Safe condition"] });
    const group = getProjectToolSets().find((entry) => entry.id === set.id)!.groups![0];
    openToolChestManagerDialog();
    await nextFrame();
    const chip = manager().querySelector<HTMLElement>(".mgr-empty-group-chip")!;
    const svg = svgFile();
    chip.dispatchEvent(fileDropEvent("dragover", [svg]));
    expect(hint().hidden).toBe(false);
    expect(hint().textContent).toBe("Drop files to add them to Empty set · Safe condition");
    expect(chip.classList.contains("is-drop")).toBe(true);
    chip.dispatchEvent(fileDropEvent("drop", [svg]));
    await waitFor(() =>
      getProjectToolSets()[0].tools.some((entry) => entry.name === "Sign.svg") ? true : null,
    );
    const added = getProjectToolSets()[0].tools.find((entry) => entry.name === "Sign.svg")!;
    expect(added.groupId).toBe(group.id);
    const results = await waitForDialog("SVG tool results");
    buttonByText(results, "Close").click();
    await nextFrame();
  });

  it("adds browser-dropped files to the card's subgroup and keeps rejected files listed with reasons", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_a", "Alpha")],
    });
    const groups = getProjectToolSets()[0].groups!;
    assignToolsToGroupForHome("project", set.id, ["t_a"], groups[0]!.id);
    openToolChestManagerDialog();
    await nextFrame();
    const card = manager().querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_a"]')!;
    const windowDrop = vi.fn();
    window.addEventListener("drop", windowDrop);
    try {
      const svg = svgFile();
      const drop = fileDropEvent("drop", [svg]);
      card.dispatchEvent(drop);
      expect(drop.defaultPrevented).toBe(true);
      expect(windowDrop).not.toHaveBeenCalled();
      await waitFor(() =>
        getProjectToolSets()[0].tools.some((entry) => entry.name === "Sign.svg") ? true : null,
      );
      const results = await waitForDialog("SVG tool results");
      expect(results.textContent).toContain("Sign.svg");
      buttonByText(results, "Close").click();
      await nextFrame();
      await nextFrame();
      expect(
        getProjectToolSets()[0].tools.find((entry) => entry.name === "Sign.svg")?.groupId,
      ).toBe(groups[0]!.id);
      expect(toastText()).not.toContain("Drop a PDF or TIF drawing");

      // A rejected file stays listed with its reason and adds no tool.
      const before = getProjectToolSets()[0].tools.length;
      const rejected = new File(["not an image"], "notes.txt", { type: "text/plain" });
      const currentCard = manager().querySelector<HTMLElement>(
        '.mgr-tool-card[data-tool-id="t_a"]',
      )!;
      currentCard.dispatchEvent(fileDropEvent("drop", [rejected]));
      const imageResults = await waitForDialog("Image tool results");
      expect(imageResults.textContent).toContain("1 rejected");
      expect(imageResults.textContent).toContain("Not a PNG or JPEG image.");
      buttonByText(imageResults, "Close").click();
      await nextFrame();
      expect(getProjectToolSets()[0].tools).toHaveLength(before);
      expect(toastText()).not.toContain("Drop a PDF or TIF drawing");
    } finally {
      window.removeEventListener("drop", windowDrop);
    }
  });

  it("stops browser manager drops before the window fallback opens them", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_a", "Alpha")],
    });
    openToolChestManagerDialog();
    await nextFrame();
    const card = manager().querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_a"]')!;
    const session = new ProjectSession(fakeHost());
    await session.setupDragDrop();
    try {
      const drop = fileDropEvent("drop", [svgFile("Windowed.svg")]);
      card.dispatchEvent(drop);
      expect(drop.defaultPrevented).toBe(true);
      await waitFor(() =>
        getProjectToolSets()[0].tools.some((entry) => entry.name === "Windowed.svg") ? true : null,
      );
      const results = await waitForDialog("SVG tool results");
      buttonByText(results, "Close").click();
      await nextFrame();
      await nextFrame();
      expect(toastText()).not.toContain("Drop a PDF or TIF drawing");
    } finally {
      session.dispose();
    }
  });

  it("intercepts HTML5 file drops on the V5 dialog chrome so they never reach the window opener", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_chrome", "Alpha")],
    });
    openToolChestManagerDialog();
    await nextFrame();
    const header = manager().querySelector<HTMLElement>(".dlg-head")!;
    const svg = svgFile("Chrome.svg");
    const windowOver = vi.fn();
    const windowDrop = vi.fn();
    window.addEventListener("dragover", windowOver);
    window.addEventListener("drop", windowDrop);
    try {
      const over = fileDropEvent("dragover", [svg]);
      header.dispatchEvent(over);
      expect(over.defaultPrevented).toBe(true);
      expect(windowOver).not.toHaveBeenCalled();
      const drop = fileDropEvent("drop", [svg]);
      header.dispatchEvent(drop);
      expect(drop.defaultPrevented).toBe(true);
      expect(windowDrop).not.toHaveBeenCalled();
      await waitFor(() =>
        getProjectToolSets()[0].tools.some((entry) => entry.name === "Chrome.svg") ? true : null,
      );
      const results = await waitForDialog("SVG tool results");
      buttonByText(results, "Close").click();
      await nextFrame();
      expect(toastText()).not.toContain("Drop a PDF or TIF drawing");
    } finally {
      window.removeEventListener("dragover", windowOver);
      window.removeEventListener("drop", windowDrop);
    }
  });

  it("shows localized manager messages for unsupported, target-less and read-only drops", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      tools: [tool("t_a", "Alpha")],
    });
    openToolChestManagerDialog();
    await nextFrame();
    const card = manager().querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_a"]')!;

    // A .gridscalr-tools file dropped on Library is unsupported there.
    const toolsLike = new File(["{}"], "Set.gridscalr-tools", { type: "application/json" });
    card.dispatchEvent(fileDropEvent("drop", [toolsLike]));
    await waitFor(() => (toastText().includes("Import & export") ? true : null));
    expect(document.querySelectorAll(".dialog-layer .dlg")).toHaveLength(1);

    // Import & export rejects non-tools files with a manager message.
    manager().querySelector<HTMLButtonElement>('.dlg-tabs .dlg-tab[data-tab="exchange"]')!.click();
    await nextFrame();
    manager()
      .querySelector<HTMLElement>(".mgr-dropzone")!
      .dispatchEvent(fileDropEvent("drop", [svgFile()]));
    await waitFor(() => (toastText().includes("Only .gridscalr-tools") ? true : null));
    expect(toastText()).not.toContain("Drop a PDF or TIF drawing");

    // No set in the project: the library surface reports that there is no target.
    store.setProject(makeProject(), null);
    closeAllDialogs();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
    openToolChestManagerDialog();
    await nextFrame();
    const root = manager().querySelector<HTMLElement>(".mgr-root")!;
    root.dispatchEvent(fileDropEvent("drop", [svgFile()]));
    await waitFor(() => (toastText().includes("There is no set") ? true : null));

    // A read-only project set rejects additions with its own reason.
    store.setProject(makeProject(), null);
    const ro = makeSet("project", { name: "Read only", tools: [tool("t_ro", "Locked")] });
    void ro;
    closeAllDialogs();
    document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
    store.setProject(store.project!, null);
    openToolChestManagerDialog();
    await nextFrame();
    store.setReadOnly(true);
    const roRoot = manager().querySelector<HTMLElement>(".mgr-root")!;
    roRoot.dispatchEvent(fileDropEvent("drop", [svgFile()]));
    await waitFor(() => (toastText().includes("read-only") ? true : null));
    store.setReadOnly(false);
    void set;
  });

  it("imports dropped .gridscalr-tools files on Import & export and enforces the 20 MB cap", async () => {
    const source = makeSet("project", {
      name: "Imported set",
      tools: [tool("t_imported", "Imported tool")],
    });
    const text = await serializeToolsFile([source], {
      exportedWith: "test",
      exportedAt: NOW,
      sourceHome: "project",
    });
    store.setProject(makeProject(), null);
    openToolChestManagerDialog();
    await nextFrame();
    manager().querySelector<HTMLButtonElement>('.dlg-tabs .dlg-tab[data-tab="exchange"]')!.click();
    await nextFrame();
    const dropzone = manager().querySelector<HTMLElement>(".mgr-dropzone")!;

    const windowDrop = vi.fn();
    window.addEventListener("drop", windowDrop);
    try {
      const file = new File([text], "Imported.gridscalr-tools", {
        type: "application/json",
      });
      const event = fileDropEvent("drop", [file]);
      dropzone.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(windowDrop).not.toHaveBeenCalled();
      const preview = await waitForDialog("Import tool set");
      expect(preview.textContent).toContain("Imported set");
      buttonByText(preview, "Import set…").click();
      await nextFrame();
      await nextFrame();
      expect(getProjectToolSets().some((entry) => entry.name === "Imported set")).toBe(true);
      expect(toastText()).not.toContain("Drop a PDF or TIF drawing");

      const oversized = new File(["x"], "Huge.gridscalr-tools", {
        type: "application/json",
      });
      Object.defineProperty(oversized, "size", { value: 20 * 1024 * 1024 + 1 });
      dropzone.dispatchEvent(fileDropEvent("drop", [oversized]));
      await waitFor(() => (toastText().includes("larger than") ? true : null));
      expect(modalWithTitle("Import tool set")).toBeNull();
    } finally {
      window.removeEventListener("drop", windowDrop);
    }
  });
});

describe("Tool Chest manager native drop bridge", () => {
  it("owns the topmost manager dialog over the panel and routes files to the target subgroup", async () => {
    const set = makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_a", "Alpha")],
    });
    const groups = getProjectToolSets()[0].groups!;
    assignToolsToGroupForHome("project", set.id, ["t_a"], groups[0]!.id);
    openToolChestManagerDialog();
    await nextFrame();
    const card = manager().querySelector<HTMLElement>('.mgr-tool-card[data-tool-id="t_a"]')!;
    const point = { x: 40, y: 40 };
    stubElementFromPoint(card);
    const svg = svgFile("Native.svg");

    expect(overToolChestManager([{ name: svg.name, file: svg }], point)).toBe(true);
    expect(card.classList.contains("is-file-drop")).toBe(true);

    // An overlapping docked panel does not own the drop point while the
    // manager dialog is topmost.
    const panel = document.createElement("div");
    panel.className = "toolchest-panel";
    panel.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 100,
        bottom: 100,
        width: 100,
        height: 100,
        x: 0,
        y: 0,
      }) as DOMRect;
    document.body.append(panel);
    try {
      expect(dropImageFilesOnToolChest([{ name: svg.name, file: svg }], point)).toBe(false);

      const host = fakeHost();
      const session = new ProjectSession(host);
      await (
        session as unknown as {
          handleNativeDrop(files: unknown[], point: { x: number; y: number }): Promise<void>;
        }
      ).handleNativeDrop([{ name: svg.name, path: null, file: svg }], point);
      expect(host.pageDrop.drop).not.toHaveBeenCalled();
      await waitFor(() =>
        getProjectToolSets()[0].tools.some((entry) => entry.name === "Native.svg") ? true : null,
      );
      const results = await waitForDialog("SVG tool results");
      buttonByText(results, "Close").click();
      await nextFrame();
      await nextFrame();
      expect(
        getProjectToolSets()[0].tools.find((entry) => entry.name === "Native.svg")?.groupId,
      ).toBe(groups[0]!.id);
      expect(toastText()).not.toContain("Drop a PDF or TIF drawing");
      session.dispose();
    } finally {
      panel.remove();
      restoreElementFromPoint();
    }

    stubElementFromPoint(document.body);
    expect(dropFilesOnToolChestManager([], point)).toBe(false);
    expect(overToolChestManager([], point)).toBe(false);
  });

  it("owns native drops on the V5 dialog chrome so they never reach the drawing opener", async () => {
    makeSet("project", {
      name: "ISO 7010",
      groups: ["Safe condition"],
      tools: [tool("t_chrome", "Alpha")],
    });
    openToolChestManagerDialog();
    await nextFrame();
    const header = manager().querySelector<HTMLElement>(".dlg-head")!;
    const root = manager().querySelector<HTMLElement>(".mgr-root")!;
    stubElementFromPoint(header);
    try {
      expect(
        overToolChestManager([{ name: "Chrome.svg", file: svgFile() }], { x: 40, y: 40 }),
      ).toBe(true);
      expect(root.classList.contains("is-file-drop")).toBe(true);
      expect(header.closest(".dlg")).not.toBeNull();
    } finally {
      restoreElementFromPoint();
    }
  });

  it("routes a native .gridscalr-tools drop on Import & export to the existing import action", async () => {
    const source = makeSet("project", {
      name: "Native import",
      tools: [tool("t_native", "Native tool")],
    });
    const text = await serializeToolsFile([source], {
      exportedWith: "test",
      exportedAt: NOW,
      sourceHome: "project",
    });
    store.setProject(makeProject(), null);
    openToolChestManagerDialog();
    await nextFrame();
    manager().querySelector<HTMLButtonElement>('.dlg-tabs .dlg-tab[data-tab="exchange"]')!.click();
    await nextFrame();
    const dropzone = manager().querySelector<HTMLElement>(".mgr-dropzone")!;
    stubElementFromPoint(dropzone);
    const file = new File([text], "Native.gridscalr-tools", { type: "application/json" });
    expect(dropFilesOnToolChestManager([{ name: file.name, file }], { x: 20, y: 20 })).toBe(true);
    const preview = await waitForDialog("Import tool set");
    expect(preview.textContent).toContain("Native import");
    buttonByText(preview, "Import set…").click();
    await nextFrame();
    await nextFrame();
    expect(getProjectToolSets().some((entry) => entry.name === "Native import")).toBe(true);
    expect(toastText()).not.toContain("Drop a PDF or TIF drawing");
  });
});
