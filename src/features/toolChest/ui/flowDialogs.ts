import { t, type MessageKey } from "../../../i18n";
import { formatBytes } from "../../../io/platform";
import type { ToolSet } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { v5Card, v5Field, v5Notice, v5Pill, v5Select, v5Stack } from "../../dialogHost";
import type { ToolChestSource } from "../model/sourceFilter";

/**
 * V5 body builders for the Tool Chest exchange/package prompts. Pure DOM and
 * localization; `flows.ts` owns file selection, validation, persistence and
 * dialog actions so the model rules stay in one place.
 */

function homeLabel(home: ToolChestSource): string {
  return t(home === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

function setIconTile(set: ToolSet): HTMLElement {
  const tile = el("span", "mgr-set-icon") as HTMLElement;
  tile.style.setProperty("--set-color", set.color ?? "var(--accent)");
  tile.innerHTML = icon(set.icon, 16);
  tile.setAttribute("aria-hidden", "true");
  return tile;
}

function summaryCard(
  set: ToolSet,
  sizeLabel: string,
  resourceKey: MessageKey,
  resourceCount: number,
  resourceBytes: number,
): { card: HTMLElement; pad: HTMLElement } {
  const card = v5Card();
  const pad = el("div", "d-card-pad");
  pad.append(el("strong", "d-row-title", set.name));
  const meta = el("div", "d-inline d-mt4");
  meta.append(v5Pill(t("toolChest.toolCount", { count: set.tools.length }), "accent"));
  if (sizeLabel) meta.append(el("span", "d-tiny d-muted", sizeLabel));
  pad.append(meta);
  if (resourceCount > 0) {
    pad.append(
      el(
        "p",
        "d-hint d-mt6",
        t(resourceKey, {
          count: resourceCount,
          size: formatBytes(resourceBytes),
        }),
      ),
    );
  }
  card.append(pad);
  return { card, pad };
}

export interface ExportPreviewInput {
  sourceLabel: string;
  set: ToolSet;
  sizeLabel: string;
  resourceCount: number;
  resourceBytes: number;
  checksum?: string;
  skippedRefs: number;
}

export function exportPreviewBody(input: ExportPreviewInput): HTMLElement {
  const body = v5Stack("toolchest-export-preview");
  body.append(v5Notice("info", t("toolChest.exportCreated", { source: input.sourceLabel })));
  const { card, pad } = summaryCard(
    input.set,
    input.sizeLabel,
    "toolChest.exportResources",
    input.resourceCount,
    input.resourceBytes,
  );
  if (input.checksum) {
    pad.append(
      el(
        "p",
        "d-hint d-mt4",
        t("toolChest.exportChecksum", { checksum: input.checksum.slice(0, 16) }),
      ),
    );
  }
  body.append(card);
  if (input.skippedRefs > 0) {
    body.append(v5Notice("warn", t("toolChest.templateRefsSkipped", { count: input.skippedRefs })));
  }
  return body;
}

export interface ImportPreviewInput {
  sets: readonly ToolSet[];
  resourceCount: number;
  resourceBytes: number;
  checksumOk: boolean;
  skippedRefs: number;
  hasProject: boolean;
  preferredHome?: ToolChestSource;
}

export interface ImportPreviewFields {
  body: HTMLElement;
  homeSelect: HTMLSelectElement;
  choiceSelect: HTMLSelectElement;
  noticeText: HTMLElement;
}

export function importPreviewFields(input: ImportPreviewInput): ImportPreviewFields {
  const body = v5Stack("toolchest-import-preview");
  const setsCard = v5Card();
  for (const set of input.sets) {
    const row = el("div", "d-row");
    const text = el("div", "d-row-text");
    text.append(
      el("span", "d-row-title", set.name),
      el("span", "d-row-help", t("toolChest.toolCount", { count: set.tools.length })),
    );
    row.append(setIconTile(set), text);
    setsCard.append(row);
  }
  body.append(setsCard);
  if (input.resourceCount > 0) {
    body.append(
      el(
        "p",
        "d-hint",
        t("toolChest.importResources", {
          count: input.resourceCount,
          size: formatBytes(input.resourceBytes),
        }),
      ),
    );
  }
  body.append(
    v5Notice(
      input.checksumOk ? "success" : "warn",
      t(input.checksumOk ? "toolChest.importChecksumOk" : "toolChest.importChecksumBad"),
    ),
  );
  if (input.skippedRefs > 0) {
    body.append(v5Notice("warn", t("toolChest.templateRefsSkipped", { count: input.skippedRefs })));
  }
  const initialHome: ToolChestSource =
    input.preferredHome === "local" || !input.hasProject ? "local" : "project";
  const homeSelect = v5Select(
    [
      { value: "project", label: t("toolChest.setHomeProject"), disabled: !input.hasProject },
      { value: "local", label: t("toolChest.setHomeLocal") },
    ],
    initialHome,
    t("toolChest.setHome"),
  );
  const homeField = v5Field(t("toolChest.setHome"), homeSelect);
  const choiceSelect = v5Select(
    [
      { value: "copy", label: t("toolChest.conflictCopy") },
      { value: "replace", label: t("toolChest.conflictReplace") },
      { value: "skip", label: t("toolChest.conflictSkip") },
    ],
    "copy",
    t("toolChest.conflictTitle", { target: homeLabel("project") }),
  );
  const choiceField = v5Field(t("toolChest.conflictChoice"), choiceSelect);
  const noticeText = el(
    "span",
    "",
    t("toolChest.importCreated", {
      target: homeLabel(homeSelect.value === "project" ? "project" : "local"),
    }),
  );
  const notice = v5Notice("info", noticeText);
  notice.setAttribute("role", "status");
  body.append(homeField, choiceField, notice);
  return { body, homeSelect, choiceSelect, noticeText };
}

export interface PackagePromptInput {
  packageSetCount: number;
  set: ToolSet;
  sizeLabel: string;
  resourceCount: number;
  resourceBytes: number;
}

export function packagePromptBody(input: PackagePromptInput): HTMLElement {
  const body = v5Stack("toolchest-package-prompt");
  body.append(
    v5Notice("info", t("toolChest.packagePromptMessage", { count: input.packageSetCount })),
  );
  const { card } = summaryCard(
    input.set,
    input.sizeLabel,
    "toolChest.importResources",
    input.resourceCount,
    input.resourceBytes,
  );
  body.append(card);
  return body;
}
