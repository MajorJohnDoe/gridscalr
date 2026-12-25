import { formatBytes } from "../../io/platform";
import { openDlg, v5Check, v5Notice } from "../dialogHost";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import {
  DEFAULT_PACKAGE_OPTIONS,
  PACKAGE_WARNING_LOCAL_SET_BYTES,
  PACKAGE_WARNING_TOTAL_BYTES,
  desktopOnlyMessage,
  normalizePackageFailure,
  type PackageFailure,
  type PackageOptions,
  type PackageProgress,
} from "./model";
import { t } from "../../i18n";

function checkboxRow(
  label: string,
  note: string,
  checked: boolean,
  disabled = false,
): { row: HTMLElement; input: HTMLInputElement } {
  const check = v5Check(label, checked, () => undefined, { help: note, disabled });
  return { row: check.element, input: check.input };
}

export interface PackageLocalToolSetOption {
  id: string;
  name: string;
  count: number;
  sizeBytes: number;
  /** Template references stripped from this set before export. */
  skippedTemplateRefs?: number;
}

function localSetRow(set: PackageLocalToolSetOption): {
  row: HTMLLabelElement;
  input: HTMLInputElement;
} {
  const row = el("label", "d-check package-local-set-row");
  const input = el("input") as HTMLInputElement;
  input.type = "checkbox";
  const title = t("toolChest.packageSetLine", {
    name: set.name,
    count: t("toolChest.toolCount", { count: set.count }),
    size: formatBytes(set.sizeBytes),
  });
  const help = el("small", "d-inline package-local-home");
  const mark = el("span");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon("monitor", 12);
  help.append(mark, `${t("toolChest.sources.local")} · ${t("toolChest.manager.packageInclude")}`);
  const text = el("span");
  text.append(el("strong", "", title), help);
  row.append(input, text);
  return { row, input };
}

function hiddenNotice(kind: "warn" | "danger", className: string) {
  const element = v5Notice(kind, "");
  element.hidden = true;
  element.setAttribute("role", "status");
  element.classList.add(className);
  return { element, text: element.lastElementChild as HTMLElement };
}

/** Options shown before a package is written. Everything optional is off. */
export function packageOptionsDialog(
  documentCount: number,
  tifCount: number,
  desktop: boolean,
  estimateBytes?: (options: PackageOptions) => number,
  localToolSets: readonly PackageLocalToolSetOption[] = [],
): Promise<PackageOptions | null> {
  const body = el("div", "d-stack package-options-body");
  body.append(el("p", "d-lead", t("package.optionsIntro", { count: documentCount })));

  const contents = el("div", "d-card package-contents-card");
  const contentsHead = el("div", "d-card-head");
  contentsHead.append(el("span", "d-grow", t("package.contentsTitle")));
  const contentsPad = el("div", "d-card-pad d-stack package-contents-rows");
  contents.append(contentsHead, contentsPad);

  const quantity = checkboxRow(
    t("package.includeQuantity"),
    t("package.includeQuantityNote"),
    DEFAULT_PACKAGE_OPTIONS.includeQuantityExports,
  );
  const drawing = checkboxRow(
    t("package.includeDrawing"),
    t("package.includeDrawingNote"),
    DEFAULT_PACKAGE_OPTIONS.includeDrawingPdf,
  );
  const scans = checkboxRow(
    t("package.includeScans"),
    tifCount ? t("package.includeScansNote") : t("package.noScans"),
    DEFAULT_PACKAGE_OPTIONS.includeSourceScans,
    tifCount === 0,
  );
  contentsPad.append(quantity.row, drawing.row, scans.row);

  const toolSetRows: Array<{ id: string; input: HTMLInputElement }> = [];
  let skippedNotice: { element: HTMLElement; text: HTMLElement } | null = null;
  if (localToolSets.length) {
    contentsPad.append(el("p", "d-hint package-local-note", t("toolChest.manager.packageNote")));
    for (const set of localToolSets) {
      const row = localSetRow(set);
      toolSetRows.push({ id: set.id, input: row.input });
      contentsPad.append(row.row);
    }
    skippedNotice = hiddenNotice("warn", "package-tool-skipped");
  }

  const selected = (): PackageOptions => {
    const ids = toolSetRows.filter((row) => row.input.checked).map((row) => row.id);
    return {
      includeQuantityExports: quantity.input.checked,
      includeDrawingPdf: drawing.input.checked,
      includeSourceScans: scans.input.checked,
      includeLocalToolSets: ids.length > 0,
      localToolSetIds: ids,
    };
  };

  const updateSkippedNotice = () => {
    if (!skippedNotice) return;
    const selectedIds = new Set(
      toolSetRows.filter((row) => row.input.checked).map((row) => row.id),
    );
    const skipped = localToolSets
      .filter((set) => selectedIds.has(set.id))
      .reduce((total, set) => total + (set.skippedTemplateRefs ?? 0), 0);
    skippedNotice.element.hidden = skipped === 0;
    skippedNotice.text.textContent =
      skipped > 0 ? t("toolChest.templateRefsSkipped", { count: skipped }) : "";
  };

  // The expected uncompressed size is known before anything is written, so the
  // user sees it here instead of discovering an over-limit package later (F-044).
  let sizeLine: HTMLElement | null = null;
  const warningLine = hiddenNotice("warn", "package-size-warning");
  const updateSize = () => {
    if (!sizeLine || !estimateBytes) return;
    const current = selected();
    const totalBytes = estimateBytes(current);
    sizeLine.textContent = t("package.expectedSize", { size: formatBytes(totalBytes) });
    const warnings: string[] = [];
    if (totalBytes > PACKAGE_WARNING_TOTAL_BYTES) {
      warnings.push(t("package.warningTotal", { limit: formatBytes(PACKAGE_WARNING_TOTAL_BYTES) }));
    }
    const selectedIds = new Set(current.localToolSetIds ?? []);
    for (const set of localToolSets) {
      if (!selectedIds.has(set.id) || set.sizeBytes <= PACKAGE_WARNING_LOCAL_SET_BYTES) continue;
      warnings.push(
        t("package.warningLocalSet", {
          name: set.name,
          limit: formatBytes(PACKAGE_WARNING_LOCAL_SET_BYTES),
        }),
      );
    }
    warningLine.element.hidden = warnings.length === 0;
    warningLine.text.textContent = warnings.join(" ");
  };
  if (estimateBytes) {
    sizeLine = el("p", "d-hint package-estimated-size", "");
    contentsPad.append(sizeLine);
  }
  for (const input of [
    quantity.input,
    drawing.input,
    scans.input,
    ...toolSetRows.map((row) => row.input),
  ]) {
    input.addEventListener("change", () => {
      updateSize();
      updateSkippedNotice();
    });
  }
  updateSize();
  updateSkippedNotice();

  body.append(contents);
  if (skippedNotice) body.append(skippedNotice.element);
  if (estimateBytes) body.append(warningLine.element);
  body.append(v5Notice("info", t("package.localOnlyNotice")));
  if (!desktop) {
    body.append(v5Notice("danger", desktopOnlyMessage()));
  }

  return openDlg({
    title: t("package.optionsTitle"),
    subtitle: t("package.optionsSubtitle"),
    icon: "package",
    archetype: "form",
    className: "package-options-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("package.createAction"), value: "create", primary: true },
    ],
    onValidate: () => (desktop ? null : desktopOnlyMessage()),
    onMount: (modal) => {
      if (desktop) return;
      const create = modal.querySelector<HTMLButtonElement>(
        '.dlg-foot button[data-action="create"]',
      );
      if (create) create.disabled = true;
    },
  }).then((value) => (value === "create" ? selected() : null));
}

export type PackageDestinationChoice = "extract" | "replace" | "reuse" | "choose";

export function packageDestinationDialog(
  projectName: string,
  destination: string,
  exists: boolean,
  uncompressedBytes = 0,
): Promise<PackageDestinationChoice | null> {
  const body = el("div", "d-stack package-destination-body");
  body.append(el("p", "d-lead", t("package.destinationIntro", { name: projectName })));
  const card = el("div", "d-card package-destination-card");
  const head = el("div", "d-card-head");
  head.append(el("span", "d-grow", t("package.destinationFolder")));
  const pad = el("div", "d-card-pad d-stack package-destination-pad");
  pad.append(el("p", "package-destination", destination));
  if (uncompressedBytes > 0) {
    pad.append(
      el(
        "p",
        "d-hint package-destination-size",
        t("package.uncompressedSize", { size: formatBytes(uncompressedBytes) }),
      ),
    );
  }
  card.append(head, pad);
  body.append(card);
  if (exists) {
    body.append(v5Notice("warn", t("package.destinationExists")));
  }

  const actions: {
    label: string;
    value: string;
    primary?: boolean;
    danger?: boolean;
    ghost?: boolean;
  }[] = [
    { label: t("common.cancel"), value: "__cancel__", ghost: true },
    { label: t("package.chooseAnother"), value: "choose" },
  ];
  if (exists) {
    actions.push(
      { label: t("package.replaceFolder"), value: "replace", danger: true },
      { label: t("package.openExisting"), value: "reuse", primary: true },
    );
  } else {
    actions.push({ label: t("package.extractHere"), value: "extract", primary: true });
  }

  return openDlg({
    title: t("package.openTitle"),
    icon: "package",
    archetype: "form",
    className: "package-destination-window",
    body,
    actions,
  }).then((value) =>
    value === "extract" || value === "replace" || value === "reuse" || value === "choose"
      ? value
      : null,
  );
}

export interface PackageJobReporter {
  update(progress: PackageProgress): void;
  phase(text: string): void;
}

export type PackageJobOutcome<T> =
  { status: "ok"; value: T } | { status: "cancelled" } | { status: "error"; error: PackageFailure };

/**
 * Shows a blocking progress dialog around a Rust package job. Cancel asks the
 * Rust job to stop; the modal stays until the job has cleaned up.
 */
export function runPackageJob<T>(
  title: string,
  start: (report: PackageJobReporter, isCancelled: () => boolean) => Promise<T>,
  cancel: () => void,
): Promise<PackageJobOutcome<T>> {
  return new Promise((resolve) => {
    let done = false;
    let cancelRequested = false;
    let closeModal: (() => void) | null = null;

    const finish = (outcome: PackageJobOutcome<T>) => {
      if (done) return;
      done = true;
      closeModal?.();
      resolve(outcome);
    };

    const body = el("div", "d-stack package-progress");
    const card = el("div", "d-card package-progress-card");
    const pad = el("div", "d-card-pad d-stack package-progress-body");
    const status = el("span", "d-row-title package-progress-status", t("package.starting"));
    const bar = el("progress", "d-progress package-progress-bar");
    bar.max = 100;
    bar.value = 0;
    const file = el("p", "d-progress-file package-progress-file", "");
    pad.append(status, bar, file);
    card.append(pad);
    body.append(card);

    const report: PackageJobReporter = {
      update(progress) {
        status.textContent = progress.phase;
        file.textContent = progress.currentFile;
        if (progress.totalBytes > 0) {
          bar.value = Math.min(
            100,
            Math.round((progress.processedBytes / progress.totalBytes) * 100),
          );
        } else {
          bar.removeAttribute("value");
        }
        if (progress.totalBytes > 0) {
          file.textContent = t("package.progressBytes", {
            file: progress.currentFile || t("package.progressFallback"),
            processed: formatBytes(progress.processedBytes),
            total: formatBytes(progress.totalBytes),
          });
        }
      },
      phase(text) {
        status.textContent = text;
        bar.removeAttribute("value");
        file.textContent = "";
      },
    };

    let cancelButton: HTMLButtonElement | null = null;
    const requestCancel = () => {
      if (cancelRequested) return;
      cancelRequested = true;
      if (cancelButton) cancelButton.disabled = true;
      status.textContent = t("package.cancelling");
      cancel();
    };

    const run = async () => {
      try {
        const value = await start(report, () => cancelRequested);
        finish({ status: "ok", value });
      } catch (error) {
        const failure = normalizePackageFailure(error);
        finish(
          failure.kind === "cancelled"
            ? { status: "cancelled" }
            : { status: "error", error: failure },
        );
      }
    };

    void openDlg({
      title,
      icon: "package",
      archetype: "form",
      className: "package-progress-window",
      body,
      actions: [{ label: t("common.cancel"), value: "cancel", ghost: true }],
      onAction: (value) => {
        if (value === "cancel") {
          requestCancel();
          return false;
        }
        return undefined;
      },
      onClose: () => {
        if (!done) requestCancel();
      },
      onMount: (modal, close) => {
        closeModal = close;
        cancelButton = modal.querySelector<HTMLButtonElement>(
          '.dlg-foot button[data-action="cancel"]',
        );
        void run();
      },
    });
  });
}
