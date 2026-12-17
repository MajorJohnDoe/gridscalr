import { t } from "../../../i18n";
import { pickSvgs } from "../../../io/platform";
import { store } from "../../../state/store";
import { showModal } from "../../../ui/dialogs";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { addSvgFilesToSet, type SvgToolAddResult } from "../svgTools";
import type { SvgToolInput } from "../io/svgToolIntake";
import type { ToolChestSource } from "../model/sourceFilter";
import { svgArtworkPreview } from "./svgPreview";

/**
 * "Lägg till SVG-verktyg…" picker and the batch drop/picker result dialog.
 * The controller owns sanitizer intake and writes; this module renders the
 * sanitized previews and clear per-file rejection reasons.
 */

export async function showSvgToolResults(results: readonly SvgToolAddResult[]): Promise<void> {
  if (!results.length) return;
  const added = results.filter((entry) => entry.status !== "rejected").length;
  const failed = results.length - added;
  const body = el("div", "form-stack toolchest-svg-results");
  body.append(
    el(
      "p",
      "modal-message toolchest-svg-results-summary",
      t("toolChest.svg.resultsSummary", { added, failed }),
    ),
  );
  const list = el("ul", "toolchest-svg-result-list");
  for (const result of results) {
    const item = el("li", `toolchest-svg-result is-${result.status}`);
    if (result.artwork) item.append(svgArtworkPreview(result.artwork));
    const mark = el("span", "toolchest-svg-result-icon");
    mark.innerHTML = icon(result.status === "rejected" ? "warning" : "check", 14);
    mark.setAttribute("aria-hidden", "true");
    item.append(mark, el("span", "toolchest-svg-result-text", result.message));
    list.append(item);
  }
  body.append(list);
  await showModal({
    title: t("toolChest.svg.resultsTitle"),
    body,
    wide: true,
    actions: [{ label: t("common.close"), value: "close", primary: true }],
  });
}

/** Runs intake for dropped or picked SVG files and shows the result dialog. */
export async function addSvgFilesWithDialog(
  home: ToolChestSource,
  setId: string,
  inputs: readonly SvgToolInput[],
): Promise<boolean> {
  if (!inputs.length) return false;
  const results = await addSvgFilesToSet(home, setId, inputs);
  if (!results.length) return false;
  store.emit("tool");
  await showSvgToolResults(results);
  return results.some((result) => result.status !== "rejected");
}

/** Picks one or more `.svg` files and adds them to the chosen set. */
export async function openAddSvgToolsFlow(home: ToolChestSource, setId: string): Promise<boolean> {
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
  );
}
