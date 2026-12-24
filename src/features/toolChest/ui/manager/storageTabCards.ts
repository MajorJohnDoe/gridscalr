import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { v5Button } from "../../../dialogHost";
import type { LocalThumbnailStats } from "../../io/localLibrary";
import type { ManagerStorageData } from "./storageData";

/** Three real-data storage budget cards using V5 KPI primitives. */

function iconSpan(name: string): HTMLElement {
  const span = el("span", "sc-ic mgr-sc-ic") as HTMLElement;
  span.innerHTML = icon(name, 14);
  span.setAttribute("aria-hidden", "true");
  return span;
}

function progressBar(ratio: number, label: string): HTMLElement {
  const percent = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  const bar = el("div", "mgr-progress progress d-progress") as HTMLElement;
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", "100");
  bar.setAttribute("aria-valuenow", String(percent));
  bar.setAttribute("aria-label", label);
  const fill = el("i") as HTMLElement;
  const visual = ratio > 0 ? Math.max(2, percent) : 0;
  fill.style.width = `${visual}%`;
  bar.append(fill);
  return bar;
}

function valueNode(used: string, suffix: string): HTMLElement {
  const value = el("div", "sc-v mgr-sc-value d-kpi-value");
  value.append(el("span", "mgr-sc-value-num", used), el("small", "", ` ${suffix}`));
  return value;
}

function card(
  iconName: string,
  title: string,
  used: string,
  suffix: string,
  ratio: number,
  note: string,
): { root: HTMLElement; value: HTMLElement; bar: HTMLElement } {
  const root = el("article", "storage-card mgr-storage-card d-kpi");
  const head = el("div", "sc-k mgr-sc-k d-kpi-label");
  head.append(iconSpan(iconName), el("span", "", title));
  const value = valueNode(used, suffix);
  const bar = progressBar(ratio, title);
  root.append(head, value, bar, el("p", "d-kpi-note mgr-storage-note", note));
  return { root, value, bar };
}

export interface StorageCardsHandle {
  grid: HTMLElement;
  updateThumbnailStats: (stats: LocalThumbnailStats) => void;
}

export function buildStorageCards(
  data: ManagerStorageData,
  onClearThumbnails: () => void,
): StorageCardsHandle {
  const grid = el("div", "storage-grid mgr-storage-grid d-kpi-grid");

  const local = card(
    "monitor",
    t("toolChest.mgr.storage.localLibraryTitle"),
    formatBytes(data.localBytes),
    t("toolChest.mgr.storage.of", { limit: formatBytes(data.localBudgetMax) }),
    data.localRatio,
    t("toolChest.mgr.storage.localNote", {
      sets: t("toolChest.mgr.storage.localSets", { count: data.localSetCount }),
      size: formatBytes(data.setResourceMaxBytes),
    }),
  );

  const project = card(
    "folder",
    t("toolChest.mgr.storage.projectTitle"),
    formatBytes(data.projectBytes),
    t("toolChest.mgr.storage.inProjectFile"),
    data.projectRatio,
    t("toolChest.mgr.storage.projectNote", {
      sets: t("toolChest.mgr.storage.projectSets", { count: data.projectSetCount }),
    }),
  );

  const thumbnail = card(
    "image",
    t("toolChest.mgr.storage.thumbTitle"),
    formatBytes(0),
    t("toolChest.mgr.storage.of", { limit: formatBytes(data.thumbMaxBytes) }),
    0,
    t("toolChest.mgr.storage.thumbNote"),
  );
  const clear = v5Button(
    t("toolChest.mgr.storage.thumbCleanup"),
    "is-small is-outline mgr-thumb-clear toolchest-storage-thumbnail-clear-btn",
    onClearThumbnails,
  );
  thumbnail.root.append(clear);

  grid.append(local.root, project.root, thumbnail.root);

  return {
    grid,
    updateThumbnailStats(stats) {
      const limit = formatBytes(stats.maxBytes);
      thumbnail.value.replaceChildren(
        el("span", "mgr-sc-value-num", formatBytes(stats.bytes)),
        el("small", "", ` ${t("toolChest.mgr.storage.of", { limit })}`),
      );
      const ratio = stats.maxBytes > 0 ? Math.min(1, stats.bytes / stats.maxBytes) : 0;
      const percent = Math.round(ratio * 100);
      const fill = thumbnail.bar.querySelector("i");
      if (fill instanceof HTMLElement) {
        fill.style.width = `${ratio > 0 ? Math.max(2, percent) : 0}%`;
      }
      thumbnail.bar.setAttribute("aria-valuenow", String(percent));
      thumbnail.bar.setAttribute(
        "aria-label",
        t("toolChest.storage.thumbnails", {
          used: formatBytes(stats.bytes),
          limit,
          count: stats.count,
        }),
      );
    },
  };
}
