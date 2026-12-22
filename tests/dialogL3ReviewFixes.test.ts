// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import { createField, emptyFieldDraft, openFieldsDialog } from "../src/features/fields";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { bulkDuplicatePageDialog, duplicatePageDialog } from "../src/ui/duplicatePageDialog";
import { button, cleanupL3, expectL3Shell, pressEscape } from "./helpers/dialogL3";
import { withTestPageIds } from "./helpers/pages";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function addField(project: Project, id: string, label: string, key: string) {
  const result = createField(
    project,
    { ...emptyFieldDraft(), label, key, scope: "measurement" },
    id,
  );
  expect(result.problems).toEqual([]);
  return result.field!;
}

function labelledButton(root: ParentNode, label: string): HTMLButtonElement {
  const node = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.getAttribute("aria-label") === label,
  );
  if (!node) throw new Error(`missing button ${label}`);
  return node;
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

describe("L3 review fixes parity (#649)", () => {
  it("keeps the fields split list beside the editor and refreshes count pill and tab badge on delete", async () => {
    const project = makeProject();
    addField(project, "field_fire", "Fire class", "fireClass");
    addField(project, "field_smoke", "Smoke", "smoke");
    store.setProject(project, null);
    const done = openFieldsDialog();
    const root = expectL3Shell(document.querySelector(".fields-dialog"), {
      className: "fields-dialog",
      archetype: "a-std",
      footer: 1,
    });
    const split = root.querySelector<HTMLElement>(".fields-panel .d-split.fields-split")!;
    expect(split).not.toBeNull();
    const listCol = split.querySelector<HTMLElement>(".fields-list-col")!;
    const editorHost = split.querySelector<HTMLElement>(".fields-editor-host")!;
    expect([...split.children]).toEqual([listCol, editorHost]);
    expect(editorHost.hidden).toBe(true);
    expect(root.querySelectorAll(".fields-list-host .field-row-item")).toHaveLength(2);
    expect(
      [...root.querySelectorAll(".fields-list-host .field-row-item")].every((row) =>
        row.classList.contains("d-row"),
      ),
    ).toBe(true);
    expect(root.querySelector(".fields-count")?.textContent).toBe(
      t("fields.listNote", { count: 2 }),
    );
    expect(root.querySelector(".dlg-tab .dlg-count")?.textContent).toBe("2");

    labelledButton(root, t("fields.editFieldAria", { name: "Fire class" })).click();
    expect(editorHost.hidden).toBe(false);
    expect(editorHost.querySelector(".field-form.d-card .field-form-type.d-pill")).not.toBeNull();
    expect(editorHost.querySelector(".field-form-type")?.textContent).toBe(t("fields.type.text"));
    expect(split.querySelector(".fields-list-col")).toBe(listCol);
    expect(root.querySelectorAll(".fields-list-host .field-row-item")).toHaveLength(2);
    expect(
      root.querySelector(".fields-list-host .field-row-item.is-selected")?.textContent,
    ).toContain("Fire class");

    labelledButton(root, t("fields.deleteFieldAria", { name: "Smoke" })).click();
    expect(store.project!.fieldDefinitions.map((entry) => entry.id)).toEqual(["field_fire"]);
    expect(root.querySelector(".fields-count")?.textContent).toBe(
      t("fields.listNote", { count: 1 }),
    );
    expect(root.querySelector(".dlg-tab .dlg-count")?.textContent).toBe("1");
    expect(root.querySelectorAll(".fields-list-host .field-row-item")).toHaveLength(1);
    expect(editorHost.hidden).toBe(false);

    labelledButton(root, t("fields.deleteFieldAria", { name: "Fire class" })).click();
    expect(store.project!.fieldDefinitions).toEqual([]);
    expect(editorHost.hidden).toBe(true);
    expect(root.querySelector(".field-form")).toBeNull();
    expect(root.querySelector(".fields-count")?.textContent).toBe(
      t("fields.listNote", { count: 0 }),
    );
    expect(root.querySelector(".dlg-tab .dlg-count")?.textContent).toBe("0");
    expect(root.querySelector(".field-list-empty")?.textContent).toBe(t("fields.empty"));
    pressEscape();
    await done;
  });

  it("orders Duplicera sida notes/name/options/card and keeps bulk copy-name", async () => {
    const single = duplicatePageDialog({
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
    const stack = root.querySelector<HTMLElement>(".dlg-body .duplicate-dialog")!;
    const children = [...stack.children];
    expect(children).toHaveLength(4);
    expect(children[0].classList.contains("d-notice")).toBe(true);
    expect(children[0].textContent).toContain(t("duplicate.copyNote", { page: 1, newPage: 2 }));
    expect(children[1].classList.contains("d-field")).toBe(true);
    expect(children[2].classList.contains("d-card")).toBe(true);
    expect(children[2].querySelectorAll(".d-check")).toHaveLength(3);
    expect(children[3].classList.contains("d-notice")).toBe(true);
    expect(children[3].textContent).toBe(t("duplicate.note"));
    pressEscape();
    await expect(single).resolves.toBeNull();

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
    const bulkStack = bulkRoot.querySelector<HTMLElement>(".dlg-body .duplicate-dialog")!;
    const bulkChildren = [...bulkStack.children];
    expect(bulkChildren).toHaveLength(3);
    expect(bulkChildren[0].classList.contains("d-notice")).toBe(true);
    expect(bulkChildren[0].textContent).toContain(
      t("duplicate.bulkNote", { count: 2, first: 2, last: 3 }),
    );
    expect(bulkChildren[1].classList.contains("d-card")).toBe(true);
    expect(bulkChildren[1].querySelectorAll(".d-check")).toHaveLength(3);
    expect(bulkChildren[2].textContent).toBe(t("duplicate.note"));
    expect(bulkRoot.querySelector(".d-field")).toBeNull();
    const copyName = bulkRoot.querySelector<HTMLInputElement>(".duplicate-copy-name input")!;
    expect(copyName.checked).toBe(true);
    copyName.click();
    button(bulkRoot, t("duplicate.title"))!.click();
    await expect(bulk).resolves.toEqual({
      copyMarkups: false,
      copyScale: false,
      copyName: false,
      name: "",
    });
  });
});
