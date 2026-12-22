import { t } from "../../../i18n";
import { pickImages } from "../../../io/platform";
import { store } from "../../../state/store";
import { openDlg } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { addImageFilesToSet, type ImageToolAddResult } from "../imageTools";
import type { ImageToolInput } from "../io/imageToolIntake";
import type { ToolChestSource } from "../model/sourceFilter";

/**
 * "Lägg till bildverktyg…" picker and the per-file drop/picker result dialog.
 * The controller owns the intake and writes; this module renders the outcome
 * with clear per-file success and rejection reasons.
 */

export async function showImageToolResults(results: readonly ImageToolAddResult[]): Promise<void> {
  if (!results.length) return;
  const added = results.filter((entry) => entry.status !== "rejected").length;
  const failed = results.length - added;
  const body = el("div", "d-stack toolchest-image-results");
  const summary = el(
    "p",
    "d-lead toolchest-image-results-summary",
    t("toolChest.image.resultsSummary", { added, failed }),
  );
  const list = el("ul", "toolchest-image-result-list d-result-list");
  for (const result of results) {
    const item = el("li", `toolchest-image-result d-result-row is-${result.status}`);
    const mark = el("span", "toolchest-image-result-icon d-result-icon");
    mark.innerHTML = icon(result.status === "rejected" ? "warning" : "check", 14);
    mark.setAttribute("aria-hidden", "true");
    item.append(mark, el("span", "toolchest-image-result-text", result.message));
    list.append(item);
  }
  body.append(summary, list);
  await openDlg({
    title: t("toolChest.image.resultsTitle"),
    icon: "image",
    archetype: "standard",
    className: "toolchest-image-results-window",
    body,
    actions: [{ label: t("common.close"), value: "close", primary: true }],
  });
}

/**
 * Runs intake for dropped or picked files and shows the shared result dialog.
 * Returns true when at least one tool was added or reused.
 */
export async function addImageFilesWithDialog(
  home: ToolChestSource,
  setId: string,
  inputs: readonly ImageToolInput[],
  options: { groupId?: string } = {},
): Promise<boolean> {
  if (!inputs.length) return false;
  const results = await addImageFilesToSet(home, setId, inputs, options);
  if (!results.length) return false;
  store.emit("tool");
  await showImageToolResults(results);
  return results.some((result) => result.status !== "rejected");
}

/** Picks one or more PNG/JPEG files and adds them to the chosen set. */
export async function openAddImageToolsFlow(
  home: ToolChestSource,
  setId: string,
  groupId?: string,
): Promise<boolean> {
  let files: File[];
  try {
    files = await pickImages();
  } catch {
    toast(t("toolChest.image.pickFailed"), "warning");
    return false;
  }
  if (!files.length) return false;
  return addImageFilesWithDialog(
    home,
    setId,
    files.map((file) => ({ name: file.name, file })),
    { groupId },
  );
}
