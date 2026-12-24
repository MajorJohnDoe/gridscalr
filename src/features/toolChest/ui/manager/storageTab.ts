import { t } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { LibraryErrorCode } from "../../model/libraryPort";
import {
  initializeLocalLibrary,
  localResourceGcSummary,
  localThumbnailStats,
} from "../../io/localLibrary";
import { v5Notice } from "../../../dialogHost";
import type { ManagerContext } from "./context";
import { buildManagerStorageData } from "./storageData";
import {
  clearThumbnailCacheWithConfirm,
  cleanUnusedResourcesWithConfirm,
} from "./storageTabActions";
import { buildStorageCards } from "./storageTabCards";
import { buildStorageTable } from "./storageTabTable";

/**
 * Storage tab in the workspace shell: V5 head/status/notices, the three
 * real-data budget cards, the per-set resource table and the confirmed
 * unused-resource cleanup summary. Every figure comes from the active project
 * and local snapshot; keys come from the storerooms above.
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

function backendPill(data: ReturnType<typeof buildManagerStorageData>): HTMLElement {
  const tone = data.storage === "indexeddb" ? "is-accent" : "is-warn";
  const pill = el(
    "span",
    `d-pill ${tone} mgr-storage-backend`,
    t("toolChest.storage.backend", { kind: t(storageKindKey(data.storage)) }),
  );
  pill.dataset.storage = data.storage;
  const mark = el("span") as HTMLElement;
  mark.innerHTML = icon("database", 12);
  mark.setAttribute("aria-hidden", "true");
  pill.prepend(mark);
  return pill;
}

function storageHead(data: ReturnType<typeof buildManagerStorageData>): HTMLElement {
  const head = el("div", "d-head-row mgr-storage-head");
  const titles = el("div", "mgr-storage-head-text");
  titles.append(
    el("h3", "d-section-title", t("toolChest.mgr.tab.storage")),
    el("p", "d-lead secondary-intro mgr-storage-intro", t("toolChest.mgr.storage.intro")),
  );
  head.append(titles, backendPill(data));
  return head;
}

function storageStateRow(data: ReturnType<typeof buildManagerStorageData>): HTMLElement {
  const state = el("div", "mgr-storage-state d-stack");
  if (data.storage === "unavailable") {
    state.append(v5Notice("warn", t("toolChest.storage.unavailable"), "mgr-storage-warning"));
  } else if (data.storage === "localstorage" && data.lastError) {
    state.append(v5Notice("warn", t("toolChest.storage.fallback"), "mgr-storage-warning"));
  }
  if (data.lastError) {
    state.append(
      v5Notice(
        "warn",
        `${storageErrorText(data.lastError)}.`,
        "toolchest-storage-error mgr-storage-error",
      ),
    );
  }
  if (data.migrated) {
    state.append(v5Notice("info", t("toolChest.storage.migrated"), "mgr-storage-migrated"));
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
    panel.append(el("p", "d-lead mgr-storage-loading", t("toolChest.storage.intro")));
    void initializeLocalLibrary().then(() => {
      if (host.isConnected) ctx.refresh();
    });
    return;
  }

  panel.append(storageHead(data));
  const state = storageStateRow(data);
  if (state.childElementCount) panel.append(state);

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
