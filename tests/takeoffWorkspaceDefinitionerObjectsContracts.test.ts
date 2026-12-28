// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import { objectKindCounts, objectNameMatches } from "../src/features/takeoffSettings";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import { addItem, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { store } from "../src/state/store";
import type { InspectorContext } from "../src/ui/inspector/context";
import { appendMeasurement } from "../src/ui/inspector/measurement";
import { pageIdFor } from "./helpers/pages";
import {
  NOW,
  makeWorkspaceProject,
  mountWorkspace,
  nextFrame,
  sectionButton,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

const rootDir = resolve(__dirname, "..");

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;
afterEach(() => {
  closeAllDialogs();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
});

function mountObjects(project: Project): { root: HTMLElement; objects: HTMLElement } {
  store.setProject(project, null);
  mounted = mountWorkspace();
  openTakeoffWorkspace({ view: "definitions", section: "objects" });
  const root = tws(mounted.host);
  const objects = root.querySelector<HTMLElement>(".takeoff-objects");
  if (!objects) throw new Error("Objects section did not mount");
  return { root, objects };
}

function editRow(root: ParentNode, id: string): HTMLTableRowElement {
  const node = root.querySelector<HTMLTableRowElement>(`tr[data-edit-for="${id}"]`);
  if (!node) throw new Error(`missing edit row ${id}`);
  return node;
}

function mountMeasurement(project: Project, item: MarkupItem, layerId: string): HTMLElement {
  const layer = project.layers.find((entry) => entry.id === layerId)!;
  const section = document.createElement("section");
  document.body.append(section);
  appendMeasurement(section, {
    project,
    selection: { layerId: layer.id, itemId: item.id },
    item,
    layer,
    actions: {} as InspectorContext["actions"],
    locked: false,
    hidden: false,
    metrics: {} as InspectorContext["metrics"],
    section,
  });
  return section;
}

function readCss(path: string): string {
  return readFileSync(resolve(rootDir, path), "utf8");
}

function declarationBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`\\n${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[1];
}

function expectBlock(css: string, selector: string, ...fragments: string[]): string {
  const block = declarationBlock(css, selector);
  for (const fragment of fragments) expect(block).toContain(fragment);
  return block;
}

describe("takeoff workspace Definitioner Objekt layout and links", () => {
  it("keeps the Actions column last on every row and header", () => {
    const { objects } = mountObjects(makeWorkspaceProject());
    const head = objects.querySelector<HTMLTableRowElement>(".takeoff-object-table thead tr")!;
    expect(head.lastElementChild?.textContent).toBe(t("takeoffSettings.objects.actionsColumn"));
    const rows = [...objects.querySelectorAll<HTMLTableRowElement>(".takeoff-object-row")];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const cell = row.lastElementChild as HTMLElement;
      expect(cell.classList.contains("takeoff-object-actions")).toBe(true);
      const buttons = [...cell.querySelectorAll("button")];
      expect(buttons).toHaveLength(2);
      expect(buttons.map((button) => button.getAttribute("data-object-control"))).toEqual([
        "edit",
        "more",
      ]);
      expect(row.querySelector("input, select")).toBeNull();
    }
    expect(objects.querySelectorAll(".takeoff-object-edit-row")).toHaveLength(rows.length);
  });

  it("keeps the shared V5 non-sticky Objects table and control CSS contracts live", () => {
    const settingsCss = readCss("src/styles/takeoffSettings.css");
    for (const gone of [
      "takeoff-object-sticky",
      "position: sticky",
      ".takeoff-object-table thead th",
      ".takeoff-object-glyph",
      ".takeoff-object-symbol",
      "category-action",
      ".takeoff-objects .d-head-row",
      ".takeoff-object-head-text",
      ".takeoff-object-head-actions",
      ".takeoff-object-empty td",
      ".takeoff-field-scope",
      ".takeoff-table-list",
      ".takeoff-table-row",
      ".takeoff-card-list",
      ".takeoff-card-head",
      ".takeoff-card-feed",
      ".takeoff-card-toggle",
      ".takeoff-cards-later",
      ".chip-toggle",
      ".takeoff-custom-card h5",
      ".takeoff-custom-card-delete",
    ]) {
      expect(settingsCss).not.toContain(gone);
    }
    const cards = readCss("src/styles/dialogCards.css");
    expectBlock(
      cards,
      ".d-table-wrap",
      "border: 1px solid var(--dialog-border)",
      "border-radius: var(--radius-card)",
    );
    expectBlock(cards, ".d-table th", "background: var(--dialog-head)");
    const blocks: Array<[string, string[]]> = [
      [".takeoff-object-actions", ["text-align: right", "white-space: nowrap"]],
      [".takeoff-object-standard", ["min-width: 120px"]],
      [".takeoff-object-standard-hint", ["font-size: 10px"]],
      [".takeoff-object-edit-glyph", ["flex: 0 1 150px"]],
      [".takeoff-object-group-label", ["display: inline"]],
      [".takeoff-object-group-cell .help-tip", ["margin-left: 4px"]],
      [".takeoff-object-table-wrap", ["overflow-x: auto"]],
      [
        ".takeoff-object-table tbody tr.takeoff-object-row:hover",
        ["background: var(--dialog-hover)"],
      ],
      [
        ".takeoff-object-table tbody tr.takeoff-object-row:focus-within",
        ["background: var(--dialog-accent-soft)"],
      ],
      [".takeoff-object-add .input-row", ["flex-wrap: wrap"]],
      [".takeoff-object-add[hidden]", ["display: none"]],
      [".takeoff-object-edit-row[hidden]", ["display: none"]],
      [".takeoff-object-edit", ["display: flex", "flex-wrap: wrap"]],
      [".takeoff-object-edit-control .category-override-input", ["width: 104px"]],
      [".takeoff-custom-card-form", ["border: 0", "background: transparent"]],
    ];
    for (const [selector, fragments] of blocks) expectBlock(settingsCss, selector, ...fragments);
    const defaults = expectBlock(
      settingsCss,
      ".takeoff-object-defaults",
      "border: 1px solid var(--dialog-border)",
      "background: var(--dialog-inset)",
    );
    expect(defaults).not.toContain("position: sticky");
    const rest = expectBlock(
      settingsCss,
      ".takeoff-object-name .category-name",
      "background: var(--dialog-inset)",
      "border-color: var(--dialog-border)",
    );
    expect(rest).not.toContain("background: transparent");
    expectBlock(
      settingsCss,
      ".takeoff-object-name .category-name:read-only",
      "background: transparent",
      "border-color: transparent",
    );
    expectBlock(
      settingsCss,
      ".takeoff-object-name .category-name:not(:read-only):not(:disabled):hover",
      "background: var(--dialog-inset)",
      "border-color: var(--dialog-border-strong)",
    );
    expectBlock(
      settingsCss,
      ".takeoff-object-name .category-name:not(:read-only):focus",
      "background: var(--dialog-inset)",
    );
    const applies = expectBlock(
      settingsCss,
      ".takeoff-object-applies",
      "color: var(--dialog-text-3)",
    );
    expect(applies).not.toContain("border-radius");
    const settings = readCss("src/styles/settings.css");
    expectBlock(settings, ".settings-section", "background: transparent", "border: 0");
    expectBlock(settings, ".settings-section h3", "text-transform: none");
    const chrome = readCss("src/styles/themes/chrome.css");
    const start = chrome.indexOf(".takeoff-object-name\n  .category-name");
    expect(start).toBeGreaterThanOrEqual(0);
    const chromeName = chrome.slice(start);
    expect(chromeName).toContain("background: var(--dialog-inset)");
    expect(chromeName).not.toContain("background: var(--dialog-head)");
    expect(chromeName).toContain(".category-name:not(:read-only):focus");
  });

  it("derives object kind counts and case-insensitive name matching from the lists", () => {
    const project = makeWorkspaceProject();
    expect(objectKindCounts(project)).toEqual({
      all: project.categories.length + project.countTypes.length,
      measured: project.categories.length,
      counted: project.countTypes.length,
    });
    expect(objectNameMatches("Wall", " wal ")).toBe(true);
    expect(objectNameMatches("Wall", "")).toBe(true);
    expect(objectNameMatches("Wall", "door")).toBe(false);
  });

  it("routes live inspector category and count-type edit links to Definitioner Objects", async () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    const layer = layersForKind(project, "measure")[0]!;
    const wallItem = layer.items[0]!;
    const doorItem: MarkupItem = {
      id: "item_door",
      pageId: pageIdFor(1),
      kind: "count",
      points: [{ x: 0, y: 0 }],
      color: "#e30613",
      strokeWidth: 2,
      countType: "door",
      countQuantity: 2,
      createdAt: NOW,
      updatedAt: NOW,
      categoryId: wall.id,
    };
    addItem(project, layer.id, doorItem);
    const { root } = mountObjects(project);
    const wallSection = mountMeasurement(project, wallItem, layer.id);
    const doorSection = mountMeasurement(project, doorItem, layer.id);
    const editButton = (section: HTMLElement, name: string) =>
      [...section.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
        entry
          .getAttribute("aria-label")
          ?.includes(t("takeoffSettings.inspector.editObject", { name })),
      )!;

    editButton(wallSection, "Wall").click();
    await nextFrame();
    expect(mounted!.host.hidden).toBe(false);
    expect(
      root
        .querySelector<HTMLButtonElement>('[data-tws-tab="definitions"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(root.querySelector<HTMLElement>(".tws-view-definitions")?.hidden).toBe(false);
    expect(sectionButton(mounted!.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".takeoff-settings-window")).toBeNull();
    expect(editRow(root, wall.id).hidden).toBe(false);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      t("category.nameAria", { name: "Wall" }),
    );

    editButton(doorSection, "Door").click();
    await nextFrame();
    expect(mounted!.host.hidden).toBe(false);
    expect(sectionButton(mounted!.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(editRow(root, "door").hidden).toBe(false);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      t("countTypeUi.nameAria", { name: t("countType.door") }),
    );
  });
});
