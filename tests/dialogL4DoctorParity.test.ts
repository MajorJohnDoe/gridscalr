// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import {
  availableRepairs,
  buildSourceSnapshot,
  confirmProjectValidationWarnings,
  DEFAULT_DOCTOR_FILTER,
  projectDoctorDialog,
  validateProject,
} from "../src/features/projectIntegrity";
import { createProject, defaultDocument } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import { button, cleanupL3, expectL3Shell, nextFrame } from "./helpers/dialogL3";

const NOW = "2026-01-01T00:00:00.000Z";

function footerButton(root: ParentNode, label: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>(".dlg-foot button")].find(
    (entry) => entry.textContent === label,
  );
}

function damagedProject(): Project {
  const document = defaultDocument("Plan.pdf", 3);
  document.sha256 = "a".repeat(64);
  document.path = "/drawings/Plan.pdf";
  const project = withTestPageIds(createProject(document));
  const measure = project.layers.find((layer) => layer.kind === "measure")!;
  const base: MarkupItem = {
    id: "item_ok",
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 10, y: 10 },
      { x: 110, y: 10 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    categoryId: project.settings.quantity.defaultCategoryId,
    createdAt: NOW,
    updatedAt: NOW,
  };
  measure.items.push(
    base,
    { ...base },
    { ...base, id: "item_missing_page", pageId: "page_missing" },
  );
  project.pages.push({ id: pageIdFor(1), documentId: document.id, localPage: 3, state: {} });
  return project;
}

function doctorSources() {
  return buildSourceSnapshot({
    checked: true,
    statuses: [
      {
        documentId: "doc_missing",
        name: "Plan.pdf",
        path: "/drawings/Plan.pdf",
        state: "missing",
        storage: "reference",
      },
    ],
    managed: [
      { path: "/drawings/Unused.pdf", fileName: "Unused.pdf", sizeBytes: 128, modifiedAt: 0 },
    ],
    orphans: [
      { path: "/drawings/Unused.pdf", fileName: "Unused.pdf", sizeBytes: 128, modifiedAt: 0 },
    ],
  });
}

afterEach(() => {
  cleanupL3();
});

describe("L4 project doctor parity (#649)", () => {
  it("organizes project, sources, loading and repairs into four V5 top tabs with preserved actions", async () => {
    const project = damagedProject();
    const before = JSON.stringify(project);
    const issues = validateProject(project);
    const repairs = availableRepairs(issues);
    expect(repairs.length).toBeGreaterThan(0);
    const sources = doctorSources();
    const pending = projectDoctorDialog({
      project,
      issues,
      repairs,
      canOpen: true,
      canOpenReadOnly: true,
      loadReport: {
        warnings: [],
        dropped: [{ code: "droppedFieldDefinition", count: 2 }],
        repaired: [{ code: "repairedFieldId", count: 1 }],
      },
      notice: { repairs: repairs.slice(0, 1), changed: 2 },
      sources,
      canChangeSources: true,
      canRelinkSources: true,
      canCopySources: true,
    });
    const root = expectL3Shell(document.querySelector(".project-doctor-dialog"), {
      className: "project-doctor-dialog",
      archetype: "a-settings",
      footer: 5,
    });
    expect(root.classList.contains("a-settings")).toBe(true);
    expect(root.classList.contains("h-settings")).toBe(true);
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(
      t("projectIntegrity.doctor.subtitle", { name: project.name }),
    );
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      t("projectIntegrity.doctor.tabProject") + "3",
      t("projectIntegrity.doctor.tabSources") + "2",
      t("projectIntegrity.doctor.tabLoad"),
      t("projectIntegrity.doctor.tabRepairs") + "2",
    ]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    const panels = [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    expect(panels).toHaveLength(4);
    expect(panels.filter((panel) => !panel.hidden)).toHaveLength(1);
    expect(root.querySelector(".d-notice.is-success")?.textContent).toContain("2");
    const projectPanel = panels[0];
    expect(projectPanel.querySelector(".d-head-row .d-section-title")?.textContent).toBe(
      t("projectIntegrity.doctor.tabProject"),
    );
    expect(projectPanel.querySelector(".d-head-row .d-lead")?.textContent).toContain(
      t("projectIntegrity.doctor.summary", {
        errors: issues.filter((entry) => entry.severity === "error").length,
        warnings: issues.filter((entry) => entry.severity === "warning").length,
        pages: project.pages.length,
        items: project.layers.reduce((total, layer) => total + layer.items.length, 0),
      }),
    );
    expect(projectPanel.querySelector(".d-notice.is-success")?.textContent).toContain("2");
    expect(button(root, t("projectIntegrity.doctor.open"))?.classList.contains("is-danger")).toBe(
      true,
    );
    expect(
      button(root, t("projectIntegrity.doctor.openReadOnly"))?.classList.contains("is-primary"),
    ).toBe(true);
    expect(
      button(root, t("projectIntegrity.doctor.saveRepaired"))?.classList.contains("is-primary"),
    ).toBe(false);
    expect(button(root, t("common.cancel"))?.classList.contains("is-ghost")).toBe(true);

    tabs[1].click();
    expect(panels[1].hidden).toBe(false);
    expect(panels[0].hidden).toBe(true);
    expect(panels[1].querySelector(".d-head-row .d-lead")?.textContent).toBe(
      t("projectIntegrity.sources.summary", {
        missing: 1,
        changed: 0,
        managed: 1,
        unused: 1,
      }),
    );
    const sourceTable = panels[1].querySelector(".d-table.doctor-sources-table");
    expect(sourceTable?.querySelector("thead")?.textContent).toContain(
      t("projectIntegrity.sources.colSource"),
    );
    expect(sourceTable?.querySelector("thead")?.textContent).toContain(
      t("projectIntegrity.sources.colActions"),
    );
    expect(panels[1].querySelectorAll(".doctor-source-row")).toHaveLength(1);
    expect(panels[1].querySelector(".doctor-source-row .d-pill")?.textContent).toBe(
      t("projectIntegrity.sources.state.missing"),
    );
    expect(panels[1].querySelector(".doctor-source-actions .d-btn")?.textContent).toBe(
      t("projectIntegrity.sources.relink"),
    );
    expect(panels[1].querySelectorAll(".doctor-orphan-row")).toHaveLength(1);
    expect(panels[1].querySelector(".d-btn.is-danger")?.textContent).toBe(
      t("projectIntegrity.sources.unused.remove"),
    );
    tabs[2].click();
    expect(panels[2].hidden).toBe(false);
    expect(panels[2].querySelector(".d-head-row .d-section-title")?.textContent).toBe(
      t("projectIntegrity.load.title"),
    );
    const loadRows = [
      ...panels[2].querySelectorAll<HTMLElement>(".doctor-load-list .doctor-load-row"),
    ];
    expect(loadRows).toHaveLength(2);
    expect(loadRows[0].classList.contains("is-warn")).toBe(true);
    expect(loadRows[1].classList.contains("is-success")).toBe(true);
    expect(panels[2].textContent).toContain(
      t("projectIntegrity.load.dropped", { count: 2, code: "droppedFieldDefinition" }),
    );
    expect(panels[2].textContent).toContain(
      t("projectIntegrity.load.repaired", { count: 1, code: "repairedFieldId" }),
    );
    tabs[3].click();
    expect(panels[3].hidden).toBe(false);
    expect(panels[3].querySelector(".d-head-row .d-section-title")?.textContent).toBe(
      t("projectIntegrity.repair.title"),
    );
    expect(panels[3].querySelector(".doctor-issue-list.d-card")).not.toBeNull();
    expect(panels[3].querySelectorAll(".doctor-issue-row[data-issue-code]").length).toBeGreaterThan(
      0,
    );
    expect(panels[3].querySelectorAll(".doctor-repair-row")).toHaveLength(repairs.length);
    const preview = panels[3].querySelector(".doctor-preview.d-card");
    expect(preview).not.toBeNull();
    expect(preview?.querySelectorAll(".doctor-change-row").length).toBeGreaterThan(0);
    expect(button(panels[3], t("projectIntegrity.repair.apply"))?.disabled).toBe(false);

    footerButton(root, t("common.cancel"))!.click();
    await expect(pending).resolves.toEqual({ kind: "close" });
    expect(JSON.stringify(project)).toBe(before);

    const readonly = projectDoctorDialog({
      project,
      issues,
      repairs: [],
      canOpen: false,
      canOpenReadOnly: true,
      loadReport: undefined,
      sources: undefined,
    });
    const readonlyRoot = expectL3Shell(document.querySelector(".project-doctor-dialog"), {
      className: "project-doctor-dialog",
      archetype: "a-settings",
      footer: 4,
    });
    const readonlyPanels = [...readonlyRoot.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    const issueCard = readonlyPanels[0].querySelector(".doctor-issue-card.d-card");
    expect(
      issueCard?.querySelectorAll(".doctor-issue-row[data-issue-code]").length,
    ).toBeGreaterThan(0);
    expect(issueCard?.querySelector(".doctor-issue-thumb")).not.toBeNull();
    expect(readonlyPanels[2].textContent).toContain(t("projectIntegrity.load.empty"));
    expect(readonlyPanels[1].textContent).toContain(t("projectIntegrity.sources.unchecked"));
    expect(readonlyPanels[3].textContent).toContain(t("projectIntegrity.repair.none"));
    expect(
      button(readonlyRoot, t("projectIntegrity.doctor.openReadOnly"))?.classList.contains(
        "is-primary",
      ),
    ).toBe(true);
    button(readonlyRoot, t("projectIntegrity.doctor.openReadOnly"))!.click();
    await expect(readonly).resolves.toEqual({ kind: "open-read-only" });
  });

  it("returns explicit source and repair requests without mutating the project", async () => {
    const project = damagedProject();
    const before = JSON.stringify(project);
    const issues = validateProject(project);
    const repairs = availableRepairs(issues);
    const sources = doctorSources();

    const sourceRequest = projectDoctorDialog({
      project,
      issues,
      repairs: [],
      canOpen: false,
      canOpenReadOnly: false,
      sources,
      canChangeSources: true,
      canRelinkSources: true,
    });
    let root = expectL3Shell(document.querySelector(".project-doctor-dialog"), {
      className: "project-doctor-dialog",
      archetype: "a-settings",
      footer: 3,
    });
    root.querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')[1].click();
    const relink = root.querySelector<HTMLButtonElement>(".doctor-source-actions .d-btn")!;
    expect(relink.textContent).toBe(t("projectIntegrity.sources.relink"));
    relink.click();
    await expect(sourceRequest).resolves.toEqual({
      kind: "source-action",
      action: "relink",
      documentId: "doc_missing",
    });
    expect(JSON.stringify(project)).toBe(before);

    const cleanupRequest = projectDoctorDialog({
      project,
      issues,
      repairs: [],
      canOpen: false,
      canOpenReadOnly: false,
      sources,
      canChangeSources: true,
    });
    root = expectL3Shell(document.querySelector(".project-doctor-dialog"), {
      className: "project-doctor-dialog",
      archetype: "a-settings",
      footer: 3,
    });
    root.querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')[1].click();
    const remove = root.querySelector<HTMLButtonElement>(".doctor-orphan-list + .d-btn.is-danger")!;
    expect(remove.disabled).toBe(false);
    remove.click();
    await expect(cleanupRequest).resolves.toEqual({
      kind: "cleanup-sources",
      files: [
        { path: "/drawings/Unused.pdf", fileName: "Unused.pdf", sizeBytes: 128, modifiedAt: 0 },
      ],
    });
    expect(JSON.stringify(project)).toBe(before);

    const repairRequest = projectDoctorDialog({
      project,
      issues,
      repairs,
      canOpen: false,
      canOpenReadOnly: false,
    });
    root = expectL3Shell(document.querySelector(".project-doctor-dialog"), {
      className: "project-doctor-dialog",
      archetype: "a-settings",
      footer: 3,
    });
    root.querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')[3].click();
    const apply = button(root, t("projectIntegrity.repair.apply"))!;
    expect(apply.disabled).toBe(false);
    apply.click();
    await expect(repairRequest).resolves.toEqual({
      kind: "repair",
      repairs,
      filter: DEFAULT_DOCTOR_FILTER,
    });
    expect(JSON.stringify(project)).toBe(before);

    const cancelled = confirmProjectValidationWarnings([
      { severity: "warning", code: "missingItemPage", message: "missingItemPage" },
    ]);
    await nextFrame();
    const warning = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 2,
    });
    expect(warning.textContent).toContain(t("projectIntegrity.saveWarnings.intro"));
    button(warning, t("common.cancel"))!.click();
    await expect(cancelled).resolves.toBe(false);
  });
});
