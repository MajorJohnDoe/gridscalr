import { t } from "../../i18n";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { openDlg, v5Stack } from "../dialogHost";
import type { RestoreLinkEntry } from "./restoreLinks";

export type RestoreLinkDecision = "relink" | "cancel";

function detail(entry: RestoreLinkEntry): string {
  if (entry.reason === "staleAbsolute") {
    return t("saveIntegrity.restoreStaleAbsolute", { name: entry.name });
  }
  if (entry.reason === "noLink") return t("saveIntegrity.restoreNoLink", { name: entry.name });
  return t("saveIntegrity.restoreMissing", {
    name: entry.name,
    path: entry.candidates[0] ?? "",
  });
}

/**
 * Lists the drawings of a restored backup that could not be resolved from the
 * backup's origin or the open project's folder. Nothing is restored until the
 * user either locates them or cancels; a missing drawing is never substituted
 * silently.
 */
export async function showRestoreLinkReport(
  entries: readonly RestoreLinkEntry[],
  originPath: string | null,
  totalCount = entries.length,
): Promise<RestoreLinkDecision> {
  const body = v5Stack("restore-links-body");
  body.append(
    el(
      "p",
      "d-copy",
      originPath
        ? t("saveIntegrity.restoreLinksIntroOrigin", { count: entries.length, path: originPath })
        : t("saveIntegrity.restoreLinksIntro", { count: entries.length }),
    ),
  );
  const list = el("div", "d-list");
  for (const entry of entries) {
    const row = el("div", "d-list-row restore-links-row");
    const thumb = el("span", "d-thumb");
    thumb.setAttribute("aria-hidden", "true");
    thumb.innerHTML = icon("file", 16);
    row.append(thumb, el("span", "d-grow", detail(entry)));
    list.append(row);
  }
  body.append(list, el("p", "d-hint", t("saveIntegrity.restoreLinksNote")));
  const value = await openDlg({
    title: t("saveIntegrity.restoreLinksTitle"),
    subtitle: t("saveIntegrity.restoreLinksSubtitle", {
      missing: entries.length,
      total: totalCount,
    }),
    icon: "file",
    iconTone: "warn",
    archetype: "form",
    className: "restore-links-dialog",
    body,
    actions: [
      { label: t("common.cancel"), value: "cancel", ghost: true },
      { label: t("saveIntegrity.restoreLinksLocate"), value: "relink", primary: true },
    ],
  });
  return value === "relink" ? "relink" : "cancel";
}
