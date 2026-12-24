// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLanguagePreference, t } from "../src/i18n";
import {
  createTemplateDocument,
  openRailDialog,
  openSheetFieldsDialog,
  prefillSheetFields,
  SHEET_FIELD,
} from "../src/features/schematics";
import { createManualCalibration } from "../src/model/calibration";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { store } from "../src/state/store";
import { bulkDuplicatePageDialog, duplicatePageDialog } from "../src/ui/duplicatePageDialog";
import {
  button,
  cleanupL3,
  control,
  expectL3Shell,
  nextFrame,
  pressEscape,
} from "./helpers/dialogL3";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(pages = 1): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", pages)));
}

beforeEach(() => {
  localStorage.clear();
  store.setProject(makeProject(), null);
});

afterEach(() => {
  cleanupL3();
  localStorage.clear();
  store.closeProject();
});

describe("L3 editor and page V5 parity (#649)", () => {
  it("validates and persists I/O rail rows from the V5 table editor", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "draw")[0];
    const rail: MarkupItem = {
      id: "rail_ui",
      pageId: pageIdFor(1),
      kind: "rail",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      color: "#1a2024",
      strokeWidth: 1,
      rows: [{ id: "plc", label: "PLC" }],
      createdAt: NOW,
      updatedAt: NOW,
    };
    addItem(project, layer.id, rail);
    store.setProject(project, null);
    store.clearHistory();
    const done = openRailDialog("rail_ui");
    const root = expectL3Shell(document.querySelector(".rail-dialog-window"), {
      className: "rail-dialog-window",
      archetype: "a-std",
      footer: 2,
    });
    const table = root.querySelector<HTMLTableElement>(".rail-table")!;
    const headers = [...table.querySelectorAll("thead th")];
    expect(headers.map((th) => th.textContent)).toEqual([
      t("rail.dialog.row"),
      t("rail.dialog.label"),
      t("rail.dialog.legend"),
      t("rail.dialog.actions"),
    ]);
    for (const th of headers) expect(th.getAttribute("scope")).toBe("col");
    expect(root.querySelectorAll(".rail-row")).toHaveLength(1);
    expect(root.querySelector<HTMLButtonElement>(".rail-remove")!.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>(".rail-move-up")!.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>(".rail-move-down")!.disabled).toBe(true);
    const options = root.querySelectorAll<HTMLInputElement>(".rail-options input");
    expect(options).toHaveLength(2);
    expect([...options].every((input) => input.checked)).toBe(true);

    root.querySelector<HTMLButtonElement>(".rail-add-row button")!.click();
    expect(root.querySelectorAll(".rail-row")).toHaveLength(2);
    const labels = [
      ...root.querySelectorAll<HTMLInputElement>(
        `.rail-row input[aria-label="${t("rail.dialog.label")}"]`,
      ),
    ];
    expect(labels).toHaveLength(2);
    expect(labels[0]!.maxLength).toBe(20);
    expect(
      root.querySelector<HTMLInputElement>(
        `.rail-row input[aria-label="${t("rail.dialog.legend")}"]`,
      )!.maxLength,
    ).toBe(80);
    expect(root.querySelector<HTMLButtonElement>(".rail-row .rail-remove")!.disabled).toBe(false);
    expect(root.querySelectorAll<HTMLButtonElement>(".rail-move-up")[0]!.disabled).toBe(true);
    expect(root.querySelectorAll<HTMLButtonElement>(".rail-move-up")[1]!.disabled).toBe(false);
    expect(root.querySelectorAll<HTMLButtonElement>(".rail-move-down")[1]!.disabled).toBe(true);
    root.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="apply"]')!.click();
    await nextFrame();
    expect(document.querySelector(".rail-dialog-window")).toBe(root);
    expect(root.querySelector(".d-error:not([hidden])")?.textContent).toContain(
      t("rail.dialog.emptyLabel"),
    );
    expect(store.canUndo).toBe(false);

    labels[1].value = "DI";
    labels[1].dispatchEvent(new Event("input"));
    options[0].click();
    root.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="apply"]')!.click();
    await done;
    const stored = store
      .project!.layers.flatMap((entry) => entry.items)
      .find((entry) => entry.id === "rail_ui")!;
    expect(stored.rows?.map((row) => row.label)).toEqual(["PLC", "DI"]);
    expect(stored.showBadges).toBe(false);
    expect(stored.showLegend).not.toBe(false);
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(
      store
        .project!.layers.flatMap((entry) => entry.items)
        .find((entry) => entry.id === "rail_ui")!
        .rows?.map((row) => row.label),
    ).toEqual(["PLC"]);
  });

  it("resets I/O rail rows from the PLC and DUC presets", async () => {
    const project = makeProject();
    const layer = layersForKind(project, "draw")[0];
    addItem(project, layer.id, {
      id: "rail_preset",
      pageId: pageIdFor(1),
      kind: "rail",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      color: "#1a2024",
      strokeWidth: 1,
      rows: [{ id: "plc", label: "PLC" }],
      createdAt: NOW,
      updatedAt: NOW,
    });
    store.setProject(project, null);
    const done = openRailDialog("rail_preset");
    const root = expectL3Shell(document.querySelector(".rail-dialog-window"), {
      className: "rail-dialog-window",
      archetype: "a-std",
      footer: 2,
    });
    button(root, t("rail.dialog.presetDuc"))!.click();
    expect(root.querySelectorAll(".rail-row")).toHaveLength(6);
    expect(
      [...root.querySelectorAll<HTMLInputElement>(".rail-row .rail-label")].map(
        (input) => input.value,
      ),
    ).toEqual(["M-Bus", "DUC", "DI", "AI", "DU", "AU"]);
    expect(root.querySelector<HTMLInputElement>(".rail-row .rail-remove")!.disabled).toBe(false);
    expect(root.querySelectorAll<HTMLButtonElement>(".rail-row .rail-remove")[5]!.disabled).toBe(
      false,
    );
    button(root, t("rail.dialog.presetPlc"))!.click();
    expect(root.querySelectorAll(".rail-row")).toHaveLength(5);
    expect(
      [...root.querySelectorAll<HTMLInputElement>(".rail-row .rail-label")].map(
        (input) => input.value,
      ),
    ).toEqual(["PLC", "DI", "AI", "DU", "AU"]);
    pressEscape();
    await done;
    expect(
      store
        .project!.layers.flatMap((entry) => entry.items)
        .find((entry) => entry.id === "rail_preset")!
        .rows?.map((row) => row.label),
    ).toEqual(["PLC"]);
  });

  it("shows Bladfält fields, grids and the derived scale row and saves one mutation", async () => {
    const project = makeProject();
    project.name = "North wing";
    const sheet = createTemplateDocument("gridscalr.operation-card.data", "A3", "Sheet 1");
    prefillSheetFields(project, sheet, 1);
    project.documents.push(sheet);
    project.pages.push({
      id: "page_2",
      documentId: sheet.id,
      localPage: 1,
      state: { calibration: createManualCalibration(100) },
    });
    store.setProject(project, null);
    store.clearHistory();
    let paper: string | null = null;
    const done = openSheetFieldsDialog(2, {
      onChangePaper: (next) => {
        paper = next;
      },
    });
    const root = expectL3Shell(document.querySelector(".sheet-fields-dialog-window"), {
      className: "sheet-fields-dialog-window",
      archetype: "a-std",
      footer: 2,
    });
    const scaleRow = root.querySelector<HTMLElement>(".sheet-fields-scale-row")!;
    expect(scaleRow.textContent).toContain(t("sheet.dialog.scale", { scale: "1:100" }));
    expect(scaleRow.textContent).toContain(t("sheet.dialog.scaleHint"));
    expect(scaleRow.textContent).toContain(t("sheet.dialog.scaleDerived"));
    expect(scaleRow.querySelector("input")).toBeNull();
    expect(
      root.querySelectorAll(".sheet-fields-revisions-card input").length,
    ).toBeGreaterThanOrEqual(4);
    expect(root.querySelectorAll(".sheet-fields-table-card input").length).toBeGreaterThan(20);
    const projectName = root.querySelector<HTMLTextAreaElement>(
      `[data-field-id="${SHEET_FIELD.projectName}"]`,
    )!;
    expect(projectName.value).toBe("North wing");
    projectName.value = "North wing phase 2";
    root.querySelector<HTMLSelectElement>(".sheet-fields-paper-select")!.value = "A2";
    root.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="apply"]')!.click();
    await done;
    expect(
      store.project!.documents.find((entry) => entry.id === sheet.id)?.template?.fields[
        SHEET_FIELD.projectName
      ],
    ).toBe("North wing phase 2");
    expect(paper).toBe("A2");
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(
      store.project!.documents.find((entry) => entry.id === sheet.id)?.template?.fields[
        SHEET_FIELD.projectName
      ],
    ).toBe("North wing");
  });

  it("localizes Bladfält revision and table aria labels in English and Swedish", async () => {
    const project = makeProject();
    const sheet = createTemplateDocument("gridscalr.operation-card.data", "A3", "Sheet 1");
    prefillSheetFields(project, sheet, 1);
    project.documents.push(sheet);
    project.pages.push({
      id: "page_2",
      documentId: sheet.id,
      localPage: 1,
      state: { calibration: createManualCalibration(100) },
    });
    store.setProject(project, null);
    const expectLabels = async () => {
      const done = openSheetFieldsDialog(2);
      const root = expectL3Shell(document.querySelector(".sheet-fields-dialog-window"), {
        className: "sheet-fields-dialog-window",
        archetype: "a-std",
        footer: 2,
      });
      const revision = root.querySelector<HTMLInputElement>(".sheet-fields-revisions input")!;
      expect(revision.getAttribute("aria-label")).toBe(
        `${t("sheet.field.revision", { row: 1 })} · ${t("sheet.label.bet")}`,
      );
      const table = root.querySelector<HTMLInputElement>(".sheet-fields-table-card input")!;
      expect(table.getAttribute("aria-label")).toBe(
        `${t("sheet.dialog.table")} 1 · ${t("sheet.table.object")}`,
      );
      expect(table.getAttribute("aria-label")).not.toContain(":1");
      pressEscape();
      await done;
    };
    try {
      await setLanguagePreference("en");
      await expectLabels();
      await setLanguagePreference("sv");
      await expectLabels();
    } finally {
      await setLanguagePreference("en");
    }
  });

  it("handles single and bulk Duplicera sida forms, focus, disabled no-scale and results", async () => {
    const pending = duplicatePageDialog({
      page: 1,
      newPage: 2,
      defaultName: "Plan copy",
      hasScale: true,
    });
    const root = expectL3Shell(document.querySelector(".duplicate-page-window"), {
      className: "duplicate-page-window",
      archetype: "a-form",
      footer: 2,
    });
    const name = control<HTMLInputElement>(root, t("duplicate.nameAria"))!;
    expect(document.activeElement).toBe(name);
    const copyName = root.querySelector<HTMLInputElement>(".duplicate-copy-name input")!;
    copyName.click();
    expect(name.disabled).toBe(true);
    copyName.click();
    expect(name.disabled).toBe(false);
    const copyMarkups = root.querySelector<HTMLInputElement>(".duplicate-copy-markups input")!;
    copyMarkups.click();
    button(root, t("duplicate.title"))!.click();
    await expect(pending).resolves.toEqual({
      copyMarkups: true,
      copyScale: true,
      copyName: true,
      name: "Plan copy",
    });

    const bulk = bulkDuplicatePageDialog({
      count: 2,
      firstNewPage: 2,
      lastNewPage: 3,
      hasScale: false,
    });
    const bulkRoot = expectL3Shell(document.querySelector(".duplicate-page-window-bulk"), {
      className: "duplicate-page-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(control(bulkRoot, t("duplicate.nameAria"))).toBeNull();
    const scale = bulkRoot.querySelector<HTMLInputElement>(".duplicate-copy-scale input")!;
    expect(scale.disabled).toBe(true);
    expect(scale.title).toBe(t("duplicate.noScale"));
    button(bulkRoot, t("duplicate.title"))!.click();
    await expect(bulk).resolves.toEqual({
      copyMarkups: false,
      copyScale: false,
      copyName: true,
      name: "",
    });
  });
});
