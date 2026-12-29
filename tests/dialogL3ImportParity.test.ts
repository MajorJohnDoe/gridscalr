// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import { chooseProjectSource } from "../src/features/schematics";
import { sourceReplacementDialog } from "../src/features/pageModel";
import { projectImportDialog } from "../src/features/projectImport";
import { pageImportDialog } from "../src/ui/pageImportDialog";
import {
  button,
  cleanupL3,
  control,
  expectL3Shell,
  nextFrame,
  pressEscape,
} from "./helpers/dialogL3";

const originalIntersectionObserver = globalThis.IntersectionObserver;

function restoreIntersectionObserver(): void {
  globalThis.IntersectionObserver = originalIntersectionObserver as typeof IntersectionObserver;
}

function chooseRadio(root: ParentNode, name: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!;
  input.checked = true;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function stubIntersectionObserver(): { observed: Element[]; targets: Element[] } {
  const targets: Element[] = [];
  class ObserverStub {
    observe(element: Element): void {
      targets.push(element);
      this.callback(
        [{ isIntersecting: true, target: element } as IntersectionObserverEntry],
        this as never,
      );
    }
    unobserve(): void {}
    disconnect(): void {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
    constructor(private callback: IntersectionObserverCallback) {}
  }
  globalThis.IntersectionObserver = ObserverStub as unknown as typeof IntersectionObserver;
  return { observed: targets, targets };
}

afterEach(() => {
  cleanupL3();
  restoreIntersectionObserver();
  vi.restoreAllMocks();
});

describe("L3 import and source V5 parity (#649)", () => {
  it("migrates Nytt projekt / Lägg till sida source choices and keeps validation and results", async () => {
    const pending = chooseProjectSource("new");
    const root = expectL3Shell(document.querySelector(".sheet-source-window"), {
      className: "sheet-source-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(root.querySelectorAll('.source-options input[name="sheet-source"]')).toHaveLength(5);
    const sourceChoices = [...root.querySelectorAll<HTMLElement>(".source-options .d-choice")];
    expect(sourceChoices).toHaveLength(5);
    expect(
      sourceChoices.every((choice) =>
        choice.querySelector('.d-choice-icon svg[aria-hidden="true"]'),
      ),
    ).toBe(true);
    const fields = root.querySelector<HTMLElement>(".source-fields")!;
    expect(fields.hidden).toBe(true);
    const primary = root.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="continue"]',
    )!;
    expect(primary.textContent).toBe(t("sheet.source.chooseFile"));
    chooseRadio(root, "sheet-source", "sheet");
    expect(fields.hidden).toBe(false);
    const nameInput = control<HTMLInputElement>(root, t("sheet.source.name"))!;
    nameInput.value = "";
    primary.click();
    await nextFrame();
    expect(document.querySelector(".sheet-source-window")).toBe(root);
    expect(root.querySelector(".d-error:not([hidden])")?.textContent).toContain(
      t("sheet.source.nameRequired"),
    );
    nameInput.value = "Sheet 1";
    const templateSelect = root.querySelector<HTMLSelectElement>(".source-fields select")!;
    templateSelect.value = templateSelect.options[1].value;
    const paperSelect = root.querySelectorAll<HTMLSelectElement>(".source-fields select")[1]!;
    paperSelect.value = "A2";
    primary.click();
    await expect(pending).resolves.toEqual({
      kind: "sheet",
      templateId: templateSelect.value,
      paper: "A2",
      name: "Sheet 1",
    });

    const addPending = chooseProjectSource("add");
    const addRoot = expectL3Shell(document.querySelector(".sheet-source-window"), {
      className: "sheet-source-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(addRoot.querySelectorAll('.source-options input[name="sheet-source"]')).toHaveLength(4);
    const addChoices = [...addRoot.querySelectorAll<HTMLElement>(".source-options .d-choice")];
    expect(addChoices).toHaveLength(4);
    expect(
      addChoices.every((choice) => choice.querySelector('.d-choice-icon svg[aria-hidden="true"]')),
    ).toBe(true);
    chooseRadio(addRoot, "sheet-source", "blank");
    expect(control(addRoot, t("sheet.source.pageName"))?.value).toBe(t("sheet.untitled"));
    addRoot.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="continue"]')!.click();
    await expect(addPending).resolves.toEqual({
      kind: "sheet",
      templateId: "gridscalr.blank",
      paper: "A3",
      name: t("sheet.untitled"),
    });
  });

  it("offers Skapa från markering in both source dialogs and shows the excerpt note", async () => {
    const newPending = chooseProjectSource("new");
    const newRoot = expectL3Shell(document.querySelector(".sheet-source-window"), {
      className: "sheet-source-window",
      archetype: "a-form",
      footer: 2,
    });
    chooseRadio(newRoot, "sheet-source", "excerpt");
    expect(newRoot.querySelector<HTMLElement>(".source-fields")!.hidden).toBe(true);
    expect(newRoot.querySelector(".export-note")?.textContent).toBe(
      t("sheet.source.noteExcerptNew"),
    );
    const newPrimary = newRoot.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="continue"]',
    )!;
    expect(newPrimary.textContent).toBe(t("sheet.source.chooseFile"));
    newPrimary.click();
    await expect(newPending).resolves.toEqual({ kind: "excerpt" });

    const addPending = chooseProjectSource("add");
    const addRoot = expectL3Shell(document.querySelector(".sheet-source-window"), {
      className: "sheet-source-window",
      archetype: "a-form",
      footer: 2,
    });
    chooseRadio(addRoot, "sheet-source", "excerpt");
    expect(addRoot.querySelector(".export-note")?.textContent).toBe(
      t("sheet.source.noteExcerptAdd"),
    );
    const addPrimary = addRoot.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="continue"]',
    )!;
    expect(addPrimary.textContent).toBe(t("sheet.source.chooseArea"));
    addPrimary.click();
    await expect(addPending).resolves.toEqual({ kind: "excerpt" });

    const emptyAddPending = chooseProjectSource("add", { emptyProject: true });
    const emptyAddRoot = expectL3Shell(document.querySelector(".sheet-source-window"), {
      className: "sheet-source-window",
      archetype: "a-form",
      footer: 2,
    });
    chooseRadio(emptyAddRoot, "sheet-source", "excerpt");
    expect(emptyAddRoot.querySelector(".export-note")?.textContent).toBe(
      t("sheet.source.noteExcerptNew"),
    );
    const emptyPrimary = emptyAddRoot.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="continue"]',
    )!;
    expect(emptyPrimary.textContent).toBe(t("sheet.source.chooseFile"));
    emptyPrimary.click();
    await expect(emptyAddPending).resolves.toEqual({ kind: "excerpt" });
  });

  it("opens Välj sidor with lazy thumbnails, selection summary and validation/toggle state", async () => {
    const observer = stubIntersectionObserver();
    const requestThumbnail = vi.fn(async (page: number) => `data:image/png;base64,${page}`);
    const pending = pageImportDialog({
      fileName: "Plan.pdf",
      pageCount: 3,
      mode: "add",
      afterPage: 2,
      destinationPages: 2,
      requestThumbnail,
    });
    const root = expectL3Shell(document.querySelector(".page-import-window"), {
      className: "page-import-window",
      archetype: "a-std",
      footer: 2,
    });
    expect(observer.targets).toHaveLength(3);
    await nextFrame();
    expect(requestThumbnail).toHaveBeenCalledTimes(3);
    const tiles = [...root.querySelectorAll<HTMLElement>(".page-import-tile")];
    expect(tiles).toHaveLength(3);
    expect(tiles.every((tile) => tile.querySelector<HTMLInputElement>("input")!.checked)).toBe(
      true,
    );
    expect(
      tiles.every((tile) => tile.querySelector<HTMLImageElement>("img")!.hidden === false),
    ).toBe(true);
    expect(root.querySelector(".export-note")?.textContent).toBe(
      t("importDialog.noteAdd", { page: 2 }),
    );
    const primary = root.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="import"]',
    )!;
    expect(primary.textContent).toBe(t("importDialog.addPagesCount", { count: 3 }));
    button(root, t("importDialog.clearAll"))!.click();
    expect(primary.disabled).toBe(true);
    expect(root.querySelector(".page-import-summary")?.textContent).toBe(
      t("importDialog.summarySelected", { selected: 0, total: 3 }),
    );
    tiles[0].querySelector<HTMLInputElement>("input")!.click();
    expect(primary.disabled).toBe(false);
    expect(primary.textContent).toBe(t("importDialog.addOnePage"));
    primary.click();
    await expect(pending).resolves.toEqual([1]);
  });

  it("opens Importera sidor från projekt and Byt källritning with V5 shells and preserved mappings", async () => {
    const observer = stubIntersectionObserver();
    const importPending = projectImportDialog({
      sourceName: "Source",
      fileName: "Source.gridscalr",
      destinationPage: 4,
      groups: [
        {
          documentId: "doc_pdf",
          documentName: "Plan.pdf",
          documentKind: "pdf",
          pageCount: 2,
          canLocate: true,
          pages: [
            {
              page: 1,
              name: "Ground floor",
              building: "A",
              floor: "1",
              itemCount: 14,
              available: true,
            },
            { page: 2, name: "Upper floor", itemCount: 3, available: false },
          ],
        },
      ],
      requestThumbnail: vi.fn(async () => "data:image/png;base64,AAAA"),
      locateDocument: vi.fn(async () => true),
    });
    const importRoot = expectL3Shell(document.querySelector(".project-import-window"), {
      className: "project-import-window",
      archetype: "a-std",
      footer: 2,
    });
    expect(observer.targets).toHaveLength(2);
    await nextFrame();
    expect(importRoot.querySelectorAll(".project-import-group")).toHaveLength(1);
    expect(button(importRoot, t("projectImport.locate"))).toBeDefined();
    const tiles = [...importRoot.querySelectorAll<HTMLInputElement>(".project-import-tile input")];
    expect(tiles).toHaveLength(2);
    const importPrimary = importRoot.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="import"]',
    )!;
    expect(importPrimary.disabled).toBe(true);
    tiles[0].click();
    expect(importPrimary.disabled).toBe(false);
    importPrimary.click();
    await expect(importPending).resolves.toEqual([1]);
    restoreIntersectionObserver();

    const requestThumbnail = vi.fn(async (page: number) => `data:image/png;base64,${page}`);
    const replacePending = sourceReplacementDialog({
      documentName: "Plan.pdf",
      newFileName: "Plan B.pdf",
      newPageCount: 2,
      rows: [
        {
          pageId: "page_1",
          page: 1,
          localPage: 1,
          name: "Ground",
          calibrated: true,
          scaleLocked: false,
        },
        {
          pageId: "page_2",
          page: 2,
          localPage: 2,
          calibrated: false,
          scaleLocked: true,
        },
      ],
      defaultMappings: [{ pageId: "page_1", newLocalPage: 1 }],
      requestThumbnail,
    });
    const replaceRoot = expectL3Shell(document.querySelector(".replace-source-window"), {
      className: "replace-source-window",
      archetype: "a-form",
      footer: 2,
    });
    await nextFrame();
    const rows = [...replaceRoot.querySelectorAll<HTMLElement>(".replace-row")];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain(t("page.calibrated"));
    expect(rows[1].textContent).toContain(t("page.scaleLocked"));
    const selects = rows.map((row) => row.querySelector<HTMLSelectElement>("select")!);
    expect(selects.map((select) => select.value)).toEqual(["1", "keep"]);
    expect(rows[0].querySelector<HTMLImageElement>("img")?.hidden).toBe(false);
    expect(requestThumbnail).toHaveBeenCalledWith(1);
    expect(replaceRoot.textContent).toContain(t("replace.warningCalibration", { count: 1 }));
    expect(replaceRoot.textContent).toContain(t("replace.warningScaleLocked", { count: 1 }));
    selects[0].value = "keep";
    selects[0].dispatchEvent(new Event("change"));
    selects[1].value = "2";
    selects[1].dispatchEvent(new Event("change"));
    replaceRoot
      .querySelector<HTMLButtonElement>('.dlg-foot button[data-action="replace"]')!
      .click();
    await expect(replacePending).resolves.toEqual({
      mappings: [{ pageId: "page_2", newLocalPage: 2 }],
    });

    const cancelled = sourceReplacementDialog({
      documentName: "Plan.pdf",
      newFileName: "Plan C.pdf",
      newPageCount: 1,
      rows: [{ pageId: "page_1", page: 1, localPage: 1, calibrated: false, scaleLocked: false }],
      defaultMappings: [],
    });
    pressEscape();
    await expect(cancelled).resolves.toBeNull();
  });
});
