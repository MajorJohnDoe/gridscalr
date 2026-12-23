import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import { confirmDialog } from "../../../../ui/dialogs";
import { toast } from "../../../../ui/toast";
import type { ResourceGcPlan } from "../../model/resources";
import {
  cleanupUnusedLocalResources,
  clearLocalThumbnailCache,
  localThumbnailStats,
} from "../../io/localLibrary";

/**
 * Confirmed storage actions shared by the manager Storage tab controls:
 * clearing the evictable thumbnail cache and removing zero-referenced local
 * resources. Both keep their existing confirmations and notifications.
 */

export async function clearThumbnailCacheWithConfirm(): Promise<boolean> {
  const stats = await localThumbnailStats();
  if (!stats.count) {
    toast(t("toolChest.mgr.storage.thumbCleanupNone"), "info");
    return false;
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
  if (!confirmed) return false;
  const outcome = await clearLocalThumbnailCache();
  if (outcome.ok) {
    toast(t("toolChest.mgr.storage.thumbCleanupDone", { count: outcome.removed }), "success");
  } else {
    toast(t("toolChest.storage.cleanupFailed"), "warning");
  }
  return true;
}

export async function cleanUnusedResourcesWithConfirm(gc: ResourceGcPlan): Promise<boolean> {
  if (!gc.unusedHashes.length) return false;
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
  if (!confirmed) return false;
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
  return true;
}
