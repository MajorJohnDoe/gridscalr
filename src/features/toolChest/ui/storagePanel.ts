import { t } from "../../../i18n";
import { formatBytes } from "../../../io/platform";
import { el } from "../../../ui/dom";
import { confirmDialog } from "../../../ui/dialogs";
import { toast } from "../../../ui/toast";
import type { LibraryErrorCode } from "../model/libraryPort";
import { setResourceBytes } from "../model/storageBudget";
import { toolSetApproxBytes, toolSetForExport } from "../io/toolsFile";
import {
  cleanupUnusedLocalResources,
  clearLocalThumbnailCache,
  initializeLocalLibrary,
  localLibrarySnapshotView,
  localResourceGcSummary,
  localStorageBudgetSummary,
  localThumbnailStats,
} from "../io/localLibrary";

/**
 * Manager storage view (ADR 0019): per-set and total resource sizes, budget
 * usage, the unavailable/fallback storage state and the explicit confirmed
 * cleanup of zero-referenced local resources. Presentation and events only;
 * every number and action comes from the storage controller/model.
 */

function storageKindKey(
  kind: string,
):
  | "toolChest.storage.kindIndexedDb"
  | "toolChest.storage.kindLocalStorage"
  | "toolChest.storage.kindUnavailable" {
  if (kind === "indexeddb") return "toolChest.storage.kindIndexedDb";
  if (kind === "localstorage") return "toolChest.storage.kindLocalStorage";
  return "toolChest.storage.kindUnavailable";
}

function storageErrorText(reason: LibraryErrorCode | null): string {
  if (reason === "quota") return t("toolChest.storage.error.quota");
  if (reason === "unavailable") return t("toolChest.storage.error.unavailable");
  if (reason === "setBudget" || reason === "storeBudget") {
    return t("toolChest.storage.error.budget");
  }
  if (reason === "corrupt") return t("toolChest.storage.error.corrupt");
  return t("toolChest.storage.error.generic");
}

export function renderStoragePanel(host: HTMLElement, onChanged?: () => void): void {
  const view = localLibrarySnapshotView();
  if (!view.initialized) {
    host.replaceChildren(el("p", "modal-message", t("toolChest.storage.intro")));
    void initializeLocalLibrary().then(() => {
      if (host.isConnected) renderStoragePanel(host, onChanged);
    });
    return;
  }
  host.replaceChildren();
  const summary = localStorageBudgetSummary();
  host.append(el("p", "modal-message", t("toolChest.storage.intro")));

  const backend = el(
    "p",
    "modal-message toolchest-storage-backend",
    t("toolChest.storage.backend", { kind: t(storageKindKey(summary.storage)) }),
  );
  backend.dataset.storage = summary.storage;
  host.append(backend);
  if (summary.storage === "unavailable") {
    host.append(el("p", "modal-message toolchest-warning", t("toolChest.storage.unavailable")));
  } else if (summary.storage === "localstorage" && summary.lastError) {
    host.append(el("p", "modal-message toolchest-warning", t("toolChest.storage.fallback")));
  }
  if (summary.lastError) {
    host.append(
      el("p", "settings-note toolchest-storage-error", `${storageErrorText(summary.lastError)}.`),
    );
  }
  if (summary.migrated) {
    host.append(el("p", "settings-note", t("toolChest.storage.migrated")));
  }

  const usageLine = el(
    "p",
    "modal-message toolchest-storage-usage",
    t("toolChest.storage.usage", {
      used: formatBytes(summary.resourceBytes),
      limit: formatBytes(summary.resourceBudget.maxBytes),
      count: summary.resourceCount,
    }),
  );
  const bar = el("progress", "toolchest-storage-bar");
  bar.setAttribute("aria-hidden", "true");
  bar.max = 100;
  bar.value = Math.round(summary.resourceBudget.ratio * 100);
  host.append(usageLine, bar);

  const thumbnailLine = el(
    "p",
    "settings-note toolchest-storage-thumbnails",
    t("toolChest.storage.thumbnails", {
      used: formatBytes(0),
      limit: formatBytes(summary.thumbnailMaxBytes),
      count: 0,
    }),
  );
  host.append(thumbnailLine);
  void localThumbnailStats().then((stats) => {
    if (!thumbnailLine.isConnected) return;
    thumbnailLine.textContent = t("toolChest.storage.thumbnails", {
      used: formatBytes(stats.bytes),
      limit: formatBytes(stats.maxBytes),
      count: stats.count,
    });
  });
  const clearThumbnails = el(
    "button",
    "btn btn-small toolchest-storage-thumbnail-clear-btn",
    t("toolChest.mgr.storage.thumbCleanup"),
  ) as HTMLButtonElement;
  clearThumbnails.type = "button";
  clearThumbnails.addEventListener("click", () => {
    void (async () => {
      const stats = await localThumbnailStats();
      if (!stats.count) {
        toast(t("toolChest.mgr.storage.thumbCleanupNone"), "info");
        return;
      }
      const confirmed = await confirmDialog(
        t("toolChest.mgr.storage.thumbCleanupTitle"),
        t("toolChest.mgr.storage.thumbCleanupMessage", {
          count: stats.count,
          bytes: formatBytes(stats.bytes),
        }),
        t("toolChest.mgr.storage.thumbCleanup"),
        {
          danger: true,
          subtitle: t("toolChest.mgr.storage.thumbCleanupSubtitle", { count: stats.count }),
        },
      );
      if (!confirmed) return;
      const outcome = await clearLocalThumbnailCache();
      if (outcome.ok) {
        toast(t("toolChest.mgr.storage.thumbCleanupDone", { count: outcome.removed }), "success");
      } else {
        toast(t("toolChest.storage.cleanupFailed"), "warning");
      }
      if (onChanged) onChanged();
      else if (host.isConnected) renderStoragePanel(host);
    })();
  });
  host.append(clearThumbnails);

  host.append(el("h3", "settings-subtitle", t("toolChest.storage.setsHeading")));
  if (!view.sets.length) {
    host.append(el("p", "modal-message", t("toolChest.noLocalLibrary")));
  } else {
    const list = el("div", "toolchest-manager-list");
    for (const set of view.sets) {
      const size =
        toolSetApproxBytes(toolSetForExport(set).set) + setResourceBytes(set, view.resources);
      list.append(
        el(
          "p",
          "toolchest-storage-set",
          t("toolChest.storage.setLine", {
            name: set.name,
            tools: t("toolChest.toolCount", { count: set.tools.length }),
            size: formatBytes(size),
          }),
        ),
      );
    }
    host.append(list);
  }

  host.append(el("h3", "settings-subtitle", t("toolChest.storage.cleanupHeading")));
  const gc = localResourceGcSummary();
  if (!gc.unusedHashes.length) {
    host.append(el("p", "modal-message", t("toolChest.storage.cleanupNone")));
    return;
  }
  host.append(
    el(
      "p",
      "modal-message toolchest-storage-cleanup",
      t("toolChest.storage.cleanupSummary", {
        bytes: formatBytes(gc.unusedBytes + gc.unusedThumbnailBytes),
        count: gc.unusedHashes.length,
      }),
    ),
  );
  const cleanup = el(
    "button",
    "btn btn-small toolchest-storage-cleanup-btn",
    t("toolChest.storage.cleanupAction"),
  ) as HTMLButtonElement;
  cleanup.type = "button";
  cleanup.addEventListener("click", () => {
    void (async () => {
      cleanup.disabled = true;
      const confirmed = await confirmDialog(
        t("toolChest.storage.cleanupConfirmTitle"),
        t("toolChest.storage.cleanupConfirmMessage", {
          count: gc.unusedHashes.length,
          bytes: formatBytes(gc.unusedBytes + gc.unusedThumbnailBytes),
        }),
        t("toolChest.storage.cleanupAction"),
        {
          danger: true,
          subtitle: t("toolChest.storage.cleanupSubtitle", { count: gc.unusedHashes.length }),
        },
      );
      if (!confirmed) {
        cleanup.disabled = false;
        return;
      }
      const outcome = await cleanupUnusedLocalResources();
      if (outcome.ok) {
        toast(
          t("toolChest.storage.cleanupDone", {
            count: outcome.removedResources,
            bytes: formatBytes(outcome.removedBytes),
          }),
          "success",
        );
      } else {
        toast(t("toolChest.storage.cleanupFailed"), "warning");
      }
      if (onChanged) onChanged();
      else if (host.isConnected) renderStoragePanel(host);
    })();
  });
  host.append(cleanup);
}
