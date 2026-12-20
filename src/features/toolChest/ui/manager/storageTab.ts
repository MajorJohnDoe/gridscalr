import { t } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { LibraryErrorCode } from "../../model/libraryPort";
import {
  initializeLocalLibrary,
  localResourceGcSummary,
  localThumbnailStats,
} from "../../io/localLibrary";
import type { ManagerContext } from "./context";
import { buildManagerStorageData } from "./storageData";
import {
  clearThumbnailCacheWithConfirm,
  cleanUnusedResourcesWithConfirm,
} from "./storageTabActions";
import { buildStorageCards } from "./storageTabCards";
import { buildStorageTable } from "./storageTabTable";

/**
 * Storage tab in the workspace shell (v7 layout): the secondary local-library
 * explanation, the three real-data budget cards, the per-set resource table
 * and the confirmed unused-resource cleanup summary. Every figure comes from
 * the active project and local snapshot; keys come from the storerooms above.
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

function storageErrorText(reason: LibraryErrorCode): string {
  if (reason === "quota") return t("toolChest.storage.error.quota");
  if (reason === "unavailable") return t("toolChest.storage.error.unavailable");
  if (reason === "setBudget" || reason === "storeBudget") {
    return t("toolChest.storage.error.budget");
  }
  if (reason === "corrupt") return t("toolChest.storage.error.corrupt");
  return t("toolChest.storage.error.generic");
}

function storageStateRow(data: ReturnType<typeof buildManagerStorageData>): HTMLElement {
  const state = el("div", "mgr-storage-state");
  const backend = el(
    "p",
    "modal-message toolchest-storage-backend mgr-storage-backend",
    t("toolChest.storage.backend", { kind: t(storageKindKey(data.storage)) }),
  );
  backend.dataset.storage = data.storage;
  state.append(backend);
  if (data.storage === "unavailable") {
    state.append(el("p", "modal-message mgr-storage-warning", t("toolChest.storage.unavailable")));
  } else if (data.storage === "localstorage" && data.lastError) {
    state.append(el("p", "modal-message mgr-storage-warning", t("toolChest.storage.fallback")));
  }
  if (data.lastError) {
    state.append(
      el(
        "p",
        "settings-note toolchest-storage-error mgr-storage-error",
        `${storageErrorText(data.lastError)}.`,
      ),
    );
  }
  if (data.migrated) {
    state.append(el("p", "settings-note mgr-storage-migrated", t("toolChest.storage.migrated")));
  }
  return state;
}

export function renderStorageTab(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const panel = el("div", "mgr-secondary mgr-storage-tab secondary-panel");
  panel.setAttribute("role", "tabpanel");
  panel.id = "mgr-panel-storage";
  panel.setAttribute("aria-labelledby", "mgr-tab-storage");
  host.append(panel);

  const data = buildManagerStorageData(ctx);
  if (!data.initialized) {
    panel.append(el("p", "modal-message", t("toolChest.storage.intro")));
    void initializeLocalLibrary().then(() => {
      if (host.isConnected) ctx.refresh();
    });
    return;
  }

  const intro = el("div", "mgr-secondary-intro secondary-intro");
  const introIcon = el("span", "mgr-intro-ic") as HTMLElement;
  introIcon.innerHTML = icon("storage", 14);
  introIcon.setAttribute("aria-hidden", "true");
  intro.append(introIcon, el("span", "", t("toolChest.mgr.storage.intro")));
  panel.append(intro, storageStateRow(data));

  const cards = buildStorageCards(data, () => {
    void clearThumbnailCacheWithConfirm().then((changed) => {
      if (changed && host.isConnected) ctx.refresh();
    });
  });
  panel.append(cards.grid);
  void localThumbnailStats().then((stats) => {
    if (panel.isConnected) cards.updateThumbnailStats(stats);
  });

  const gc = localResourceGcSummary();
  panel.append(
    buildStorageTable(data.rows, data.maxRowBytes, gc, () => {
      void cleanUnusedResourcesWithConfirm(gc).then((changed) => {
        if (changed && host.isConnected) ctx.refresh();
      });
    }),
  );
}
