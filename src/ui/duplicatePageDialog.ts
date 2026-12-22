import {
  openDlg,
  v5Card,
  v5Check,
  v5Field,
  v5Input,
  v5Notice,
  v5Stack,
} from "../features/dialogHost";
import type { DuplicatePageOptions } from "../features/pageModel";
import { t } from "../i18n";

interface DuplicatePageDialogInput {
  page: number;
  newPage: number;
  defaultName: string;
  hasScale: boolean;
}

function optionChecks(options: {
  hasScale: boolean;
  copyName: boolean;
  copyScale: boolean;
  copyMarkups: boolean;
  onCopyName: (checked: boolean) => void;
  onCopyScale: (checked: boolean) => void;
  onCopyMarkups: (checked: boolean) => void;
  includeName: boolean;
}): HTMLElement {
  const card = v5Card();
  const head = document.createElement("div");
  head.className = "d-card-head";
  const title = document.createElement("span");
  title.className = "d-grow";
  title.textContent = t("duplicate.optionsTitle");
  head.append(title);
  const pad = document.createElement("div");
  pad.className = "d-card-pad d-stack";
  if (options.includeName) {
    pad.append(
      v5Check(t("duplicate.copyName"), options.copyName, options.onCopyName, {
        help: t("duplicate.copyNameNote"),
        className: "duplicate-copy-name",
      }).element,
    );
  }
  const scale = v5Check(t("duplicate.copyScale"), options.hasScale, options.onCopyScale, {
    help: t("duplicate.copyScaleNote"),
    disabled: !options.hasScale,
    title: options.hasScale ? undefined : t("duplicate.noScale"),
    className: "duplicate-copy-scale",
  });
  const markup = v5Check(t("duplicate.copyMarkups"), false, options.onCopyMarkups, {
    help: t("duplicate.copyMarkupsNote"),
    className: "duplicate-copy-markups",
  });
  pad.append(scale.element, markup.element);
  card.append(head, pad);
  return card;
}

export function duplicatePageDialog(
  input: DuplicatePageDialogInput,
): Promise<DuplicatePageOptions | null> {
  const body = v5Stack("duplicate-dialog");
  const note = v5Notice(
    "info",
    t("duplicate.copyNote", { page: input.page, newPage: input.newPage }),
  );

  const nameInput = v5Input("text", input.defaultName, {
    ariaLabel: t("duplicate.nameAria"),
    maxLength: 80,
  });
  const nameField = v5Field(t("duplicate.pageName"), nameInput, {
    hint: t("duplicate.nameHint"),
  });

  let copyName = true;
  let copyScale = input.hasScale;
  let copyMarkups = false;

  const checks = optionChecks({
    hasScale: input.hasScale,
    copyName: true,
    copyScale: input.hasScale,
    copyMarkups: false,
    includeName: true,
    onCopyName: (checked) => {
      copyName = checked;
      nameInput.disabled = !checked;
      if (checked) nameInput.focus();
    },
    onCopyScale: (checked) => {
      copyScale = checked;
    },
    onCopyMarkups: (checked) => {
      copyMarkups = checked;
    },
  });
  // The combined option card holds all three copy choices.
  checks.querySelector(".d-card-pad")?.prepend(nameField);
  body.append(note, checks);

  return openDlg({
    title: t("duplicate.title"),
    subtitle: t("duplicate.subtitle", { page: input.page, newPage: input.newPage }),
    icon: "copy",
    archetype: "form",
    className: "duplicate-page-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "cancel", ghost: true },
      { label: t("duplicate.title"), value: "duplicate", primary: true },
    ],
    onMount: () => {
      nameInput.focus();
      nameInput.select();
    },
  }).then((value) => {
    if (value !== "duplicate") return null;
    return {
      copyMarkups,
      copyScale,
      copyName,
      name: copyName ? nameInput.value : "",
    };
  });
}

export interface BulkDuplicatePageDialogInput {
  count: number;
  firstNewPage: number;
  lastNewPage: number;
  hasScale: boolean;
}

/** Options for a page multi-selection; each copy keeps its source name. */
export function bulkDuplicatePageDialog(
  input: BulkDuplicatePageDialogInput,
): Promise<Omit<DuplicatePageOptions, "names"> | null> {
  const body = v5Stack("duplicate-dialog");
  body.append(
    v5Notice(
      "info",
      t("duplicate.bulkNote", {
        count: input.count,
        first: input.firstNewPage,
        last: input.lastNewPage,
      }),
    ),
  );

  let copyName = true;
  let copyScale = input.hasScale;
  let copyMarkups = false;
  body.append(
    optionChecks({
      hasScale: input.hasScale,
      copyName: true,
      copyScale: input.hasScale,
      copyMarkups: false,
      includeName: false,
      onCopyName: (checked) => {
        copyName = checked;
      },
      onCopyScale: (checked) => {
        copyScale = checked;
      },
      onCopyMarkups: (checked) => {
        copyMarkups = checked;
      },
    }),
    v5Notice("info", t("duplicate.note")),
  );

  return openDlg({
    title: t("duplicate.bulkTitle"),
    subtitle: t("duplicate.bulkSubtitle", { count: input.count }),
    icon: "copy",
    archetype: "form",
    className: "duplicate-page-window duplicate-page-window-bulk",
    body,
    actions: [
      { label: t("common.cancel"), value: "cancel", ghost: true },
      { label: t("duplicate.title"), value: "duplicate", primary: true },
    ],
  }).then((value) => {
    if (value !== "duplicate") return null;
    return {
      copyMarkups,
      copyScale,
      copyName,
      name: "",
    };
  });
}
