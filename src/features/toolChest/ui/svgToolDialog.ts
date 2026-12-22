import { t } from "../../../i18n";
import { pickSvgs } from "../../../io/platform";
import { store } from "../../../state/store";
import { openDlg, v5Notice } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { rawSvgRendererAvailable } from "../../rawSvgRaster";
import { addSvgFilesToSet, type SvgToolAddResult } from "../svgTools";
import type { SvgToolInput } from "../io/svgToolIntake";
import type { ToolChestSource } from "../model/sourceFilter";
import { svgArtworkPreview } from "./svgPreview";
import { openRawSvgFallbackDialog } from "./rawSvgFallbackDialog";
import { rawSvgPreviewElement } from "./rawSvgPreview";

/**
 * "Lägg till SVG-verktyg…" picker and the batch drop/picker result dialog.
 * The controller owns sanitizer intake and writes; this module renders the
 * sanitized previews, clear per-file rejection reasons and the explicit
 * per-file raw SVG fallback action (browser fallback disables it with a
 * visible desktop-only explanation).
 */

let rawFallbackNoteSeq = 0;

export interface SvgToolResultOptions {
  home?: ToolChestSource;
  setId?: string;
  groupId?: string;
}

export async function showSvgToolResults(
  results: readonly SvgToolAddResult[],
  options: SvgToolResultOptions = {},
): Promise<boolean> {
  if (!results.length) return false;
  let changed = results.some((entry) => entry.status !== "rejected");
  let added = results.filter((entry) => entry.status !== "rejected").length;
  let failed = results.length - added;
  const body = el("div", "d-stack toolchest-svg-results");
  const summary = el(
    "p",
    "d-lead toolchest-svg-results-summary",
    t("toolChest.svg.resultsSummary", { added, failed }),
  );
  summary.setAttribute("role", "status");
  summary.setAttribute("aria-live", "polite");
  const hasRawCandidates = results.some((entry) => Boolean(entry.rawFallback));
  const rendererAvailable = hasRawCandidates ? rawSvgRendererAvailable() : true;
  const noteId = `toolchest-raw-disabled-${++rawFallbackNoteSeq}`;
  const list = el("ul", "toolchest-svg-result-list d-result-list");
  for (const result of results) {
    const item = el("li", `toolchest-svg-result d-result-row is-${result.status}`);
    if (result.status === "rejected" && result.rawFallback) item.classList.add("is-raw-candidate");
    if (result.artwork) item.append(svgArtworkPreview(result.artwork));
    if (result.rawPreviewPng) {
      item.append(
        rawSvgPreviewElement(result.rawPreviewPng, {
          className: "toolchest-raw-preview toolchest-svg-preview d-result-preview",
        }),
      );
    }
    const mark = el("span", "toolchest-svg-result-icon d-result-icon");
    mark.innerHTML = icon(result.status === "rejected" ? "warning" : "check", 14);
    mark.setAttribute("aria-hidden", "true");
    item.append(mark, el("span", "toolchest-svg-result-text", result.message));
    if (result.status === "rejected" && result.rawFallback && options.home && options.setId) {
      const home = options.home;
      const setId = options.setId;
      const candidate = result.rawFallback;
      const button = el(
        "button",
        "d-btn is-small is-outline toolchest-raw-fallback-btn",
        t("toolChest.rawSvg.useAction"),
      ) as HTMLButtonElement;
      button.type = "button";
      button.setAttribute(
        "aria-label",
        t("toolChest.rawSvg.useActionNamed", { name: candidate.name }),
      );
      button.disabled = !rendererAvailable;
      if (!rendererAvailable) {
        button.title = t("toolChest.rawSvg.desktopOnly");
        button.setAttribute("aria-describedby", noteId);
      }
      button.addEventListener("click", () => {
        if (button.disabled) return;
        void openRawSvgFallbackDialog({ home, setId, groupId: options.groupId, candidate }).then(
          (converted) => {
            if (!converted) return;
            if (converted.status === "rejected") {
              toast(converted.message, "warning");
              return;
            }
            changed = true;
            store.emit("tool");
            added += 1;
            failed = Math.max(0, failed - 1);
            summary.textContent = t("toolChest.svg.resultsSummary", { added, failed });
            const focusedInRow =
              document.activeElement instanceof Node && item.contains(document.activeElement);
            item.className = "toolchest-svg-result d-result-row is-added is-raw-added";
            item.replaceChildren();
            if (converted.rawPreviewPng) {
              item.append(
                rawSvgPreviewElement(converted.rawPreviewPng, {
                  className: "toolchest-raw-preview toolchest-svg-preview d-result-preview",
                }),
              );
            }
            const check = el("span", "toolchest-svg-result-icon d-result-icon");
            check.innerHTML = icon("check", 14);
            check.setAttribute("aria-hidden", "true");
            item.append(check, el("span", "toolchest-svg-result-text", converted.message));
            if (focusedInRow) {
              item.tabIndex = -1;
              item.focus({ preventScroll: true });
            }
            if (!list.querySelector(".toolchest-raw-fallback-btn")) {
              document.getElementById(noteId)?.remove();
            }
          },
        );
      });
      item.append(button);
    }
    list.append(item);
  }
  body.append(summary, list);
  if (hasRawCandidates && !rendererAvailable) {
    const note = v5Notice("warn", t("toolChest.rawSvg.desktopOnly"), "toolchest-raw-disabled-note");
    note.id = noteId;
    body.append(note);
  }
  await openDlg({
    title: t("toolChest.svg.resultsTitle"),
    icon: "shapes",
    archetype: "standard",
    className: "toolchest-svg-results-window",
    body,
    actions: [{ label: t("common.close"), value: "close", primary: true }],
  });
  return changed;
}

/** Runs intake for dropped or picked SVG files and shows the result dialog. */
export async function addSvgFilesWithDialog(
  home: ToolChestSource,
  setId: string,
  inputs: readonly SvgToolInput[],
  options: { groupId?: string } = {},
): Promise<boolean> {
  if (!inputs.length) return false;
  const results = await addSvgFilesToSet(home, setId, inputs, options);
  if (!results.length) return false;
  store.emit("tool");
  return showSvgToolResults(results, { home, setId, groupId: options.groupId });
}

/** Picks one or more `.svg` files and adds them to the chosen set. */
export async function openAddSvgToolsFlow(
  home: ToolChestSource,
  setId: string,
  groupId?: string,
): Promise<boolean> {
  let files: File[];
  try {
    files = await pickSvgs();
  } catch {
    toast(t("toolChest.svg.pickFailed"), "warning");
    return false;
  }
  if (!files.length) return false;
  return addSvgFilesWithDialog(
    home,
    setId,
    files.map((file) => ({ name: file.name, file })),
    { groupId },
  );
}
