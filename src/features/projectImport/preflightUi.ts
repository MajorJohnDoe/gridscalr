import { t } from "../../i18n";
import { openDlg, v5Check, v5Notice, v5Pill, v5Stack } from "../dialogHost";
import { el } from "../../ui/dom";
import {
  preflightCountsCard,
  preflightSourcesTable,
  preflightSourceRow,
  type PreflightSourceAction,
} from "./preflightTable";
import { sourceNeedsConfirmation, summarizeImportPreflight } from "./relink";
import type { ImportPreflightSnapshot } from "./relink";
import { hasUnresolvedImport } from "./unresolved";

/** The dialog reports the import decision and the explicit clear choice. */
export interface ImportPreflightDecision {
  confirmed: boolean;
  clearUnresolved: boolean;
}

/**
 * The app wires these two actions to the in-memory import loader. Both return a
 * fresh snapshot and never touch the open project; `null` from `relink` means
 * the user closed the file picker, so the previous state stays.
 */
export interface ImportPreflightRelinkHost {
  relink(documentId: string): Promise<ImportPreflightSnapshot | null>;
  unrelink(documentId: string): Promise<ImportPreflightSnapshot>;
}

/**
 * Lists page, item, merge and source-file facts before an import mutates
 * anything. Missing PDF sources can be relinked here; a changed checksum or page
 * count blocks the commit until the user explicitly accepts it. Cancel returns
 * false and leaves the project and every source file untouched.
 */
export async function projectImportPreflightDialog(
  initial: ImportPreflightSnapshot,
  host?: ImportPreflightRelinkHost,
): Promise<ImportPreflightDecision> {
  let current = initial;
  let busy = false;
  /** Off by default: the copies keep their references unless the user opts in. */
  let clearUnresolved = false;
  let primary: HTMLButtonElement | null = null;
  let modal: HTMLElement | null = null;
  const confirmed = new Set<string>();
  const relinked = new Set<string>();
  /** Missing sources whose selected pages the user agreed to drop. */
  const acceptedSkips = new Set<string>();

  const sourcesTable = preflightSourcesTable();
  const attention = el("div", "preflight-attention");
  attention.hidden = true;
  const sourcesSection = el("section", "preflight-sources-section");
  const sourcesHead = el("div", "d-head-row preflight-sources-head");
  sourcesHead.append(
    el("h3", "d-section-title", t("projectImport.preflight.sourcesTitle")),
    sourcesTable.pill,
  );
  sourcesSection.append(sourcesHead, sourcesTable.element, attention);
  const notes = v5Stack("preflight-notes");
  const counts = el("div", "preflight-counts");
  const summary = el("div", "preflight-summary d-footer-note");
  summary.setAttribute("role", "status");
  summary.setAttribute("aria-live", "polite");
  const body = v5Stack("preflight-body");
  body.append(sourcesSection, notes, counts);

  const subtitleText = (): string =>
    t("projectImport.preflight.subtitle", {
      pages: current.preflight.pages,
      source: current.preflight.sourceName,
    });
  const countOpenIssues = (): number =>
    current.sources.filter(
      (state) =>
        (state.missing && !acceptedSkips.has(state.documentId)) ||
        (sourceNeedsConfirmation(state) && !confirmed.has(state.documentId)),
    ).length;
  const countIssues = (): number =>
    current.sources.filter((state) => state.missing || sourceNeedsConfirmation(state)).length;

  const renderCounts = (): void => {
    counts.replaceChildren(preflightCountsCard(current.preflight));
  };

  const renderNotes = (): void => {
    notes.replaceChildren();
    if (current.preflight.skippedPages.length) {
      notes.append(
        el(
          "p",
          "d-hint preflight-note",
          t("projectImport.preflight.skippedPages", {
            pages: current.preflight.skippedPages.join(", "),
          }),
        ),
      );
    }
    if (current.preflight.warnings.length) {
      notes.append(
        el(
          "p",
          "d-hint preflight-note",
          t("projectImport.preflight.importWarnings", {
            count: current.preflight.warnings.length,
          }),
        ),
      );
    }
    const unresolved = current.preflight.unresolved;
    if (unresolved.spaces) {
      notes.append(
        el(
          "p",
          "d-hint preflight-unresolved",
          t("projectImport.preflight.unresolvedSpaces", { count: unresolved.spaces }),
        ),
      );
    }
    if (unresolved.schedules) {
      notes.append(
        el(
          "p",
          "d-hint preflight-unresolved",
          t("projectImport.preflight.unresolvedSchedules", { count: unresolved.schedules }),
        ),
      );
    }
    if (unresolved.customValues) {
      notes.append(
        el(
          "p",
          "d-hint preflight-unresolved",
          t("projectImport.preflight.unresolvedCustomValues", {
            count: unresolved.customValues,
          }),
        ),
      );
    }
    if (hasUnresolvedImport(unresolved)) {
      notes.append(
        v5Check(
          t("projectImport.preflight.clearUnresolved"),
          clearUnresolved,
          (checked) => {
            clearUnresolved = checked;
          },
          {
            help: t("projectImport.preflight.clearUnresolvedNote"),
            className: "preflight-clear-unresolved",
          },
        ).element,
      );
    }
    notes.hidden = notes.childElementCount === 0;
  };

  const updateFooter = (): void => {
    const info = summarizeImportPreflight(current, confirmed, acceptedSkips);
    if (info.pages === 0) {
      summary.textContent = t("projectImport.preflight.summaryNothing");
    } else if (info.unconfirmedDocuments) {
      summary.textContent = t("projectImport.preflight.summaryBlocked", {
        count: info.unconfirmedDocuments,
      });
    } else if (info.pendingMissingDocuments) {
      summary.textContent = t("projectImport.preflight.summaryMissingPending", {
        documents: info.pendingMissingDocuments,
      });
    } else if (info.missingDocuments) {
      summary.textContent = t("projectImport.preflight.summaryMissing", {
        documents: info.missingDocuments,
        pages: info.skippedPages,
      });
    } else {
      summary.textContent = t("projectImport.preflight.summaryReady", { pages: info.pages });
    }
    if (primary) primary.disabled = busy || info.blocked;
    const sub = modal?.querySelector<HTMLElement>(".dlg-sub");
    if (sub) sub.textContent = subtitleText();
  };

  const setBusy = (value: boolean): void => {
    busy = value;
    for (const button of modal?.querySelectorAll<HTMLButtonElement>(".preflight-action") ?? []) {
      button.disabled = busy;
    }
    updateFooter();
  };

  const focusDocument = (documentId: string, fallback?: string): void => {
    const row = modal?.querySelector<HTMLElement>(
      `.preflight-document[data-document="${documentId}"]`,
    );
    const target =
      row?.querySelector<HTMLButtonElement>(".preflight-action") ??
      (fallback
        ? modal?.querySelector<HTMLButtonElement>(`[data-focus="${fallback}"]`)
        : undefined) ??
      primary;
    target?.focus();
  };

  const focusAction = (documentId: string, kind: "skip"): void => {
    const target =
      modal?.querySelector<HTMLButtonElement>(`[data-focus="${documentId}:${kind}"]`) ?? primary;
    target?.focus();
  };

  const runAction = async (
    documentId: string,
    kind: "relink" | "unrelink",
    task: () => Promise<ImportPreflightSnapshot | null>,
  ): Promise<void> => {
    if (busy || !host) return;
    setBusy(true);
    try {
      const next = await task();
      if (next) {
        current = next;
        confirmed.delete(documentId);
        acceptedSkips.delete(documentId);
        if (kind === "relink") relinked.add(documentId);
        else relinked.delete(documentId);
        renderCounts();
        renderSources();
        renderNotes();
      }
    } finally {
      setBusy(false);
      focusDocument(documentId, "import");
    }
  };

  const renderSourceStatus = (): void => {
    const total = current.sources.length;
    sourcesSection.hidden = total === 0;
    attention.replaceChildren();
    if (total === 0) {
      sourcesTable.pill.replaceChildren();
      attention.hidden = true;
      return;
    }
    const open = countOpenIssues();
    if (open > 0) {
      sourcesTable.pill.replaceChildren(
        v5Pill(t("projectImport.preflight.attentionCount", { count: open, total }), "warn"),
      );
    } else if (countIssues() > 0) {
      sourcesTable.pill.replaceChildren(
        v5Pill(
          t("projectImport.preflight.deviationsResolved", { count: countIssues() }),
          "success",
        ),
      );
    } else {
      sourcesTable.pill.replaceChildren(
        v5Pill(t("projectImport.preflight.allVerified"), "success"),
      );
    }
    if (open > 0) {
      const info = summarizeImportPreflight(current, confirmed, acceptedSkips);
      const text = el("span", "preflight-attention-text");
      text.append(el("strong", "", t("projectImport.preflight.noticeHeading", { count: open })));
      if (info.pendingMissingDocuments > 0 && info.pages > 0) {
        text.append(el("span", "", t("projectImport.preflight.skipHint")));
      }
      if (info.unconfirmedDocuments > 0) {
        text.append(el("span", "", t("projectImport.preflight.blockedHint")));
      }
      attention.append(v5Notice("warn", text, "preflight-attention-notice"));
    }
    attention.hidden = open === 0;
  };

  const renderSources = (): void => {
    sourcesTable.body.replaceChildren(
      ...current.sources.map((state) =>
        preflightSourceRow(state, {
          hasHost: Boolean(host),
          importablePages: current.preflight.pages,
          confirmed: confirmed.has(state.documentId),
          relinked: relinked.has(state.documentId),
          skipped: acceptedSkips.has(state.documentId),
          onAction: handleSourceAction,
        }),
      ),
    );
    renderSourceStatus();
  };

  const handleSourceAction = (kind: PreflightSourceAction, documentId: string): void => {
    if (kind === "relink" || kind === "unrelink") {
      if (!host) return;
      void runAction(documentId, kind, () =>
        kind === "relink" ? host.relink(documentId) : host.unrelink(documentId),
      );
      return;
    }
    if (kind === "confirm") {
      confirmed.add(documentId);
      renderSources();
      updateFooter();
      focusDocument(documentId, "import");
      return;
    }
    if (acceptedSkips.has(documentId)) acceptedSkips.delete(documentId);
    else acceptedSkips.add(documentId);
    renderSources();
    updateFooter();
    focusAction(documentId, "skip");
  };

  renderCounts();
  renderSources();
  renderNotes();

  const value = await openDlg({
    title: t("projectImport.preflight.title"),
    subtitle: subtitleText(),
    icon: "check",
    archetype: "standard",
    className: "project-import-preflight-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("projectImport.preflight.import"), value: "import", primary: true },
    ],
    onValidate: () => {
      const info = summarizeImportPreflight(current, confirmed, acceptedSkips);
      if (info.pendingMissingDocuments) return t("projectImport.preflight.skipHint");
      return info.blocked ? t("projectImport.preflight.blockedHint") : null;
    },
    onMount: (mount) => {
      modal = mount;
      primary = mount.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="import"]');
      const footer = mount.querySelector<HTMLElement>(".dlg-foot");
      footer?.insertBefore(summary, footer.firstChild);
      updateFooter();
    },
  });
  modal = null;
  primary = null;
  const accepted = value === "import";
  return { confirmed: accepted, clearUnresolved: accepted && clearUnresolved };
}
