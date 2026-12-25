import { t } from "../../i18n";
import type { ProjectIssue } from "../../model/integrity";
import type { Project } from "../../model/types";
import { confirmDialog } from "../../ui/dialogs";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { openDlg, v5Notice, type DlgSection } from "../dialogHost";
import type { DoctorLoadReport } from "./doctor";
import { issueMessage, repairLabel } from "./issueText";
import type { DoctorIssueFilter } from "./repairFilter";
import type { RepairKind } from "./repairPlan";
import { addRepairSection, type DoctorRepairRequest } from "./repairUi";
import type { DoctorSourceCleanupResult } from "./sourceAvailability";
import type { DoctorSourceSnapshot } from "./sourceModel";
import { addDoctorSources, type DoctorSourceRequest } from "./sourceUi";

type MessageKey = Parameters<typeof t>[0];

export type ProjectDoctorDialogResult =
  | { kind: "close" | "save" | "export" | "open" | "open-read-only" }
  | DoctorRepairRequest
  | DoctorSourceRequest;

export interface ProjectDoctorDialogOptions {
  project: Project;
  issues: readonly ProjectIssue[];
  repairs: readonly RepairKind[];
  canOpen: boolean;
  canOpenReadOnly: boolean;
  loadReport?: DoctorLoadReport;
  notice?: { repairs: readonly RepairKind[]; changed: number };
  filter?: DoctorIssueFilter;
  sources?: DoctorSourceSnapshot;
  sourceNotice?: DoctorSourceCleanupResult;
  canChangeSources?: boolean;
  canRelinkSources?: boolean;
  canCopySources?: boolean;
}

function totalItems(project: Project): number {
  return project.layers.reduce((total, layer) => total + layer.items.length, 0);
}

function addIssueGroup(body: HTMLElement, title: string, issues: readonly ProjectIssue[]): void {
  if (!issues.length) return;
  body.append(el("h4", "d-section-title doctor-group-title", title));
  const card = el("div", "d-card doctor-issue-card");
  for (const issue of issues) {
    const row = el("div", "d-row doctor-issue-row");
    row.dataset.issueCode = issue.code;
    const thumb = el("span", `d-thumb doctor-issue-thumb is-${issue.severity}`);
    thumb.setAttribute("aria-hidden", "true");
    thumb.innerHTML = icon("warning", 18);
    row.append(thumb, el("span", "d-row-text doctor-issue-message", issueMessage(issue)));
    card.append(row);
  }
  body.append(card);
}

function addLoadReport(body: HTMLElement, report: DoctorLoadReport): void {
  if (!report.warnings.length && !report.dropped.length && !report.repaired.length) {
    body.append(el("p", "d-hint", t("projectIntegrity.load.empty")));
    return;
  }
  const card = el("div", "d-card doctor-load-list");
  const addRow = (kind: "warn" | "success", text: string): void => {
    const row = el("div", `d-row doctor-load-row is-${kind}`);
    row.dataset.loadKind = kind;
    const thumb = el("span", `d-thumb doctor-load-thumb is-${kind}`);
    thumb.setAttribute("aria-hidden", "true");
    thumb.innerHTML = icon(kind === "warn" ? "warning" : "check", 18);
    row.append(thumb, el("span", "d-row-text doctor-load-message", text));
    card.append(row);
  };
  for (const key of report.warnings) addRow("warn", t(key as MessageKey));
  for (const entry of report.dropped) {
    addRow("warn", t("projectIntegrity.load.dropped", { count: entry.count, code: entry.code }));
  }
  for (const entry of report.repaired) {
    addRow(
      "success",
      t("projectIntegrity.load.repaired", { count: entry.count, code: entry.code }),
    );
  }
  body.append(card);
}

/** One doctor view. The controller reopens it after every explicit repair. */
export async function projectDoctorDialog(
  options: ProjectDoctorDialogOptions,
): Promise<ProjectDoctorDialogResult> {
  const errors = options.issues.filter((entry) => entry.severity === "error");
  const warnings = options.issues.filter((entry) => entry.severity === "warning");
  let pending: ProjectDoctorDialogResult | null = null;
  let closeDialog: () => void = () => undefined;
  const request = (next: DoctorRepairRequest | DoctorSourceRequest): void => {
    pending = next;
    closeDialog();
  };

  const projectPanel = el("section", "d-stack doctor-panel");
  const projectHead = el("div", "d-head-row doctor-head-row");
  const projectTitles = el("div");
  projectTitles.append(
    el("h3", "d-section-title", t("projectIntegrity.doctor.tabProject")),
    el(
      "p",
      "d-lead",
      t("projectIntegrity.doctor.summary", {
        errors: errors.length,
        warnings: warnings.length,
        pages: options.project.pages.length,
        items: totalItems(options.project),
      }),
    ),
  );
  projectHead.append(projectTitles);
  projectPanel.append(projectHead);
  if (options.notice) {
    projectPanel.append(
      v5Notice(
        "success",
        t("projectIntegrity.repair.applied", {
          count: options.notice.changed,
          repairs: options.notice.repairs.map(repairLabel).join(", "),
        }),
      ),
    );
  }
  if (!options.issues.length) {
    projectPanel.append(el("p", "d-copy", t("projectIntegrity.doctor.clean")));
  }
  if (!options.repairs.length) {
    addIssueGroup(projectPanel, t("projectIntegrity.severity.error"), errors);
    addIssueGroup(projectPanel, t("projectIntegrity.severity.warning"), warnings);
  }

  const sourcesPanel = el("section", "d-stack doctor-panel");
  if (options.sources) {
    addDoctorSources(sourcesPanel, {
      snapshot: options.sources,
      notice: options.sourceNotice,
      canChange: options.canChangeSources ?? false,
      canRelink: options.canRelinkSources ?? false,
      canCopy: options.canCopySources ?? false,
      request,
    });
  } else {
    const sourcesHead = el("div", "d-head-row doctor-head-row");
    const sourcesTitles = el("div");
    sourcesTitles.append(
      el("h3", "d-section-title", t("projectIntegrity.sources.title")),
      el("p", "d-hint", t("projectIntegrity.sources.unchecked")),
    );
    sourcesHead.append(sourcesTitles);
    sourcesPanel.append(sourcesHead);
  }

  const loadPanel = el("section", "d-stack doctor-panel");
  const loadHead = el("div", "d-head-row doctor-head-row");
  loadHead.append(el("h3", "d-section-title", t("projectIntegrity.load.title")));
  loadPanel.append(loadHead);
  if (options.loadReport) {
    addLoadReport(loadPanel, options.loadReport);
  } else {
    loadPanel.append(el("p", "d-hint", t("projectIntegrity.load.empty")));
  }

  const repairsPanel = el("section", "d-stack doctor-panel");
  if (options.repairs.length) {
    addRepairSection(repairsPanel, {
      project: options.project,
      issues: options.issues,
      repairs: options.repairs,
      filter: options.filter,
      request,
    });
  } else {
    const repairsHead = el("div", "d-head-row doctor-head-row");
    const repairsTitles = el("div");
    repairsTitles.append(
      el("h3", "d-section-title", t("projectIntegrity.doctor.tabRepairs")),
      el("p", "d-hint", t("projectIntegrity.repair.none")),
    );
    repairsHead.append(repairsTitles);
    repairsPanel.append(repairsHead);
  }

  const sourceCount = options.sources
    ? options.sources.statuses.length + options.sources.orphans.length
    : 0;
  const sections: DlgSection[] = [
    {
      id: "project",
      label: t("projectIntegrity.doctor.tabProject"),
      icon: "activity",
      panel: projectPanel,
      ...(options.issues.length ? { count: String(options.issues.length) } : {}),
    },
    {
      id: "sources",
      label: t("projectIntegrity.doctor.tabSources"),
      icon: "folder",
      panel: sourcesPanel,
      ...(sourceCount ? { count: String(sourceCount) } : {}),
    },
    {
      id: "load",
      label: t("projectIntegrity.doctor.tabLoad"),
      icon: "file",
      panel: loadPanel,
    },
    {
      id: "repairs",
      label: t("projectIntegrity.doctor.tabRepairs"),
      icon: "refresh",
      panel: repairsPanel,
      ...(options.repairs.length ? { count: String(options.repairs.length) } : {}),
    },
  ];

  const actions = [
    { label: t("common.cancel"), value: "cancel", ghost: true },
    { label: t("projectIntegrity.doctor.exportDiagnostics"), value: "export" },
    { label: t("projectIntegrity.doctor.saveRepaired"), value: "save" },
    ...(options.canOpen
      ? [
          {
            label: t("projectIntegrity.doctor.open"),
            value: "open",
            danger: errors.length > 0,
          },
        ]
      : []),
    ...(options.canOpenReadOnly
      ? [
          {
            label: t("projectIntegrity.doctor.openReadOnly"),
            value: "open-read-only",
            primary: true,
          },
        ]
      : []),
  ];
  if (!options.canOpenReadOnly) {
    const save = actions.find((action) => action.value === "save") as {
      primary?: boolean;
    };
    save.primary = true;
  }

  const value = await openDlg({
    title: t("projectIntegrity.doctor.title"),
    subtitle: t("projectIntegrity.doctor.subtitle", { name: options.project.name }),
    icon: "activity",
    archetype: "settings",
    height: "settings",
    className: "project-doctor-dialog",
    sections,
    actions,
    onMount: (_modal, close) => {
      closeDialog = close;
    },
  });
  if (pending) return pending;
  if (value === "save" || value === "export" || value === "open" || value === "open-read-only") {
    return { kind: value };
  }
  return { kind: "close" };
}

/** Shows the warning issues that a normal save is allowed to accept. */
export async function confirmProjectValidationWarnings(
  issues: readonly ProjectIssue[],
): Promise<boolean> {
  const counts = new Map<string, number>();
  for (const issue of issues) {
    if (issue.severity !== "warning") continue;
    counts.set(issue.code, (counts.get(issue.code) ?? 0) + 1);
  }
  const lines = [...counts.entries()].map(([code, count]) =>
    t("projectIntegrity.issue.count", {
      count,
      message: t(`projectIntegrity.issue.${code}` as MessageKey),
    }),
  );
  return confirmDialog(
    t("projectIntegrity.saveWarnings.title"),
    [t("projectIntegrity.saveWarnings.intro"), ...lines].join("\n\n"),
    t("common.save"),
  );
}
