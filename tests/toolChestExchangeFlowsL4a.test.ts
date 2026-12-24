// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as Platform from "../src/io/platform";

const platformMock = vi.hoisted(() => ({
  saved: [] as unknown[][],
  savePath: "/tmp/exported.gridscalr-tools" as string | null,
}));

vi.mock("../src/io/platform", async (importOriginal) => {
  const actual = await importOriginal<typeof Platform>();
  return {
    ...actual,
    pickToolsFile: vi.fn(async () => null),
    saveTextFile: vi.fn(async (...args: unknown[]) => {
      platformMock.saved.push(args);
      return platformMock.savePath;
    }),
  };
});

import { setLanguagePreference, t } from "../src/i18n";
import {
  createSetForHome,
  exportSetFlow,
  getProjectToolSets,
  importSetFlow,
  initializeLocalLibrary,
  insertToolForHome,
  promptForPackagedToolSets,
  resetLocalLibraryForTests,
  serializeToolsFile,
} from "../src/features/toolChest";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project, ToolChestTool, ToolSet } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { withTestPageIds } from "./helpers/pages";
import { expectL3Shell, nextFrame, pressEscape } from "./helpers/dialogL3";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function tool(id: string, name: string): ToolChestTool {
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
  };
}

function toolSet(id: string, name: string): ToolSet {
  return {
    id,
    name,
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools: [tool("tool_in_set", "Length")],
  };
}

function makeProjectSet(name: string): ToolSet {
  const set = createSetForHome("project", { name });
  if (!set) throw new Error("set creation failed");
  insertToolForHome("project", set.id, tool("tool_project", "Alpha"));
  return getProjectToolSets().find((entry) => entry.id === set.id)!;
}

beforeEach(async () => {
  platformMock.saved = [];
  platformMock.savePath = "/tmp/exported.gridscalr-tools";
  localStorage.clear();
  resetLocalLibraryForTests();
  await initializeLocalLibrary();
  closeAllDialogs();
  await setLanguagePreference("en");
  store.closeProject();
  store.setProject(makeProject(), "/work/plan.gridscalr");
});

afterEach(() => {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("Tool Chest L4a exchange/package flow dialogs", () => {
  it("opens the export preview as a V5 standard dialog and keeps Escape and confirmed export", async () => {
    const set = makeProjectSet("Exportable");
    const pending = exportSetFlow("project", set.id);
    await nextFrame();
    const root = expectL3Shell(document.querySelector(".toolchest-export-set-window"), {
      className: "toolchest-export-set-window",
      archetype: "a-std",
      footer: 2,
    });
    expect(root.querySelector(".dlg-titles h2")?.textContent).toBe(t("toolChest.exportSet"));
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(
      `${set.name} · ${t("toolChest.sources.project")}`,
    );
    expect(root.textContent).toContain(
      t("toolChest.exportCreated", { source: t("toolChest.sources.project") }),
    );
    expect(root.querySelector(".d-card .d-card-pad")?.textContent).toContain(set.name);
    expect(root.querySelector(".d-card .d-pill")?.textContent).toBe(
      t("toolChest.toolCount", { count: 1 }),
    );
    const [checksumPrefix] = t("toolChest.exportChecksum", { checksum: "TOKEN" }).split("TOKEN");
    expect(
      [...root.querySelectorAll(".d-card .d-hint")].some((node) =>
        node.textContent?.startsWith(checksumPrefix),
      ),
    ).toBe(true);
    expect(root.querySelector(".d-notice")).not.toBeNull();
    pressEscape();
    await expect(pending).resolves.toBe(false);
    expect(platformMock.saved).toHaveLength(0);
    expect(document.querySelector(".toolchest-export-set-window")).toBeNull();

    const confirmed = exportSetFlow("project", set.id);
    await nextFrame();
    const dialog = document.querySelector<HTMLElement>(".toolchest-export-set-window")!;
    dialog.querySelector<HTMLButtonElement>('button[data-action="export"]')!.click();
    await expect(confirmed).resolves.toBe(true);
    expect(platformMock.saved).toHaveLength(1);
    const args = platformMock.saved[0]!;
    expect(String(args[0])).toContain("Exportable");
    expect(String(args[1])).toMatch(/exportable\.gridscalr-tools$/);
    expect(Array.isArray(args[2])).toBe(true);
    expect((args[3] as { forbiddenPaths?: string[] }).forbiddenPaths).toContain(
      "/work/plan.gridscalr",
    );
  });

  it("opens the import preview as a V5 standard dialog with target/conflict fields and validation", async () => {
    makeProjectSet("Existing");
    const text = await serializeToolsFile([toolSet("set_import", "Imported set")], {
      exportedWith: "test",
      exportedAt: NOW,
      sourceHome: "local",
    });
    const picked = { name: "Imported.gridscalr-tools", path: null, text };
    const initialCount = getProjectToolSets().length;
    const pending = importSetFlow({ picked });
    await nextFrame();
    const root = expectL3Shell(document.querySelector(".toolchest-import-set-window"), {
      className: "toolchest-import-set-window",
      archetype: "a-std",
      footer: 2,
    });
    expect(root.querySelector(".dlg-titles h2")?.textContent).toBe(
      t("toolChest.importPreviewTitle"),
    );
    expect(root.querySelector(".d-card .d-row")?.textContent).toContain("Imported set");
    expect(root.querySelector(".d-notice.is-success")?.textContent).toBe(
      t("toolChest.importChecksumOk"),
    );
    const homeSelect = root.querySelector<HTMLSelectElement>(
      `select[aria-label="${t("toolChest.setHome")}"]`,
    )!;
    expect(homeSelect.value).toBe("project");
    expect(homeSelect.querySelector<HTMLOptionElement>('option[value="project"]')?.disabled).toBe(
      false,
    );
    const conflictLabel = t("toolChest.conflictTitle", {
      target: t("toolChest.sources.project"),
    });
    const choiceSelect = root.querySelector<HTMLSelectElement>(
      `select[aria-label="${conflictLabel}"]`,
    )!;
    expect([...choiceSelect.options].map((option) => option.value)).toEqual([
      "copy",
      "replace",
      "skip",
    ]);
    const notice = root.querySelector<HTMLElement>('[role="status"]')!;
    expect(notice.textContent).toBe(
      t("toolChest.importCreated", { target: t("toolChest.sources.project") }),
    );
    homeSelect.value = "local";
    homeSelect.dispatchEvent(new Event("change", { bubbles: true }));
    expect(notice.textContent).toBe(
      t("toolChest.importCreated", { target: t("toolChest.sources.local") }),
    );
    pressEscape();
    await expect(pending).resolves.toBe(false);
    expect(getProjectToolSets()).toHaveLength(initialCount);
    expect(document.querySelector(".toolchest-import-set-window")).toBeNull();

    const confirmed = importSetFlow({ picked });
    await nextFrame();
    const dialog = document.querySelector<HTMLElement>(".toolchest-import-set-window")!;
    dialog.querySelector<HTMLButtonElement>('button[data-action="import"]')!.click();
    await expect(confirmed).resolves.toBe(true);
    expect(getProjectToolSets()).toHaveLength(initialCount + 1);
    expect(getProjectToolSets().some((entry) => entry.name === "Imported set")).toBe(true);
  });

  it("disables the project target in the import preview for a read-only project", async () => {
    store.setReadOnly(true);
    const text = await serializeToolsFile([toolSet("set_ro", "Read-only import")], {
      exportedWith: "test",
      exportedAt: NOW,
      sourceHome: "local",
    });
    const pending = importSetFlow({
      picked: { name: "Read-only.gridscalr-tools", path: null, text },
      preferredHome: "project",
    });
    await nextFrame();
    const root = expectL3Shell(document.querySelector(".toolchest-import-set-window"), {
      className: "toolchest-import-set-window",
      archetype: "a-std",
      footer: 2,
    });
    const homeSelect = root.querySelector<HTMLSelectElement>(
      `select[aria-label="${t("toolChest.setHome")}"]`,
    )!;
    expect(homeSelect.value).toBe("local");
    expect(homeSelect.querySelector<HTMLOptionElement>('option[value="project"]')?.disabled).toBe(
      true,
    );
    expect(root.querySelector('[role="status"]')?.textContent).toBe(
      t("toolChest.importCreated", { target: t("toolChest.sources.local") }),
    );
    pressEscape();
    await expect(pending).resolves.toBe(false);
    expect(getProjectToolSets()).toHaveLength(0);
  });

  it("opens the package recipient prompt as a V5 form and omits the project action when read-only", async () => {
    const text = await serializeToolsFile([toolSet("set_pkg", "Bundled set")], {
      exportedWith: "test",
      exportedAt: NOW,
      sourceHome: "local",
    });
    const pending = promptForPackagedToolSets([text]);
    await nextFrame();
    const root = expectL3Shell(document.querySelector(".toolchest-package-prompt-window"), {
      className: "toolchest-package-prompt-window",
      archetype: "a-form",
      footer: 3,
    });
    expect(root.querySelector(".dlg-titles h2")?.textContent).toBe(
      t("toolChest.packagePromptTitle"),
    );
    expect(root.querySelector(".d-notice")?.textContent).toBe(
      t("toolChest.packagePromptMessage", { count: 1 }),
    );
    expect(root.querySelector(".d-card .d-card-pad")?.textContent).toContain("Bundled set");
    expect(
      [...root.querySelectorAll(".dlg-foot button")].map((button) => button.textContent),
    ).toEqual([
      t("toolChest.packageSkip"),
      t("toolChest.packageToProject"),
      t("toolChest.packageToLocal"),
    ]);
    expect(root.querySelector(".dlg-foot .is-primary")?.textContent).toBe(
      t("toolChest.packageToLocal"),
    );
    pressEscape();
    await expect(pending).resolves.toBe(0);
    expect(document.querySelector(".toolchest-package-prompt-window")).toBeNull();

    store.setReadOnly(true);
    const readOnlyPending = promptForPackagedToolSets([text]);
    await nextFrame();
    const readOnly = expectL3Shell(document.querySelector(".toolchest-package-prompt-window"), {
      className: "toolchest-package-prompt-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(
      [...readOnly.querySelectorAll(".dlg-foot button")].map((button) => button.textContent),
    ).toEqual([t("toolChest.packageSkip"), t("toolChest.packageToLocal")]);
    pressEscape();
    await expect(readOnlyPending).resolves.toBe(0);
  });
});
