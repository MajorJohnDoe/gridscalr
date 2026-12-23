import { t } from "../i18n";
import { createProject } from "../model/layers";
import { pageListOrderChanges, pageNumber } from "../model/pages";
import type { PageId, PageSize, Project } from "../model/types";
import type { PdfRenderer } from "../pdf/pdfRenderer";
import type { PageThumbnailService } from "../pdf/thumbnails";
import { store } from "../state/store";
import { recordStructuralCheckpoint } from "../features/sessionRecovery";
import { confirmDialog } from "../ui/dialogs";
import { toast } from "../ui/toast";
import { removeDocumentAndPages } from "../features/pageModel";

export interface PageActionHost {
  renderer(): PdfRenderer | null;
  thumbnails(): PageThumbnailService | null;
  resetPageSizes(): void;
  enqueuePageSize(page: number): Promise<PageSize | undefined>;
  fitPage(): void;
  invalidate(): void;
  renderAll(): void;
  closeSearch(): void;
  closeReference(): Promise<void>;
  afterStructuralChange(): void;
  /** Loads renderer documents for any template document the action created. */
  registerCreatedDocuments(knownDocuments: ReadonlySet<string>): Promise<void>;
  installProject(project: Project): Promise<void>;
  /** Detach one renderer document while project document indices still match. */
  detachDocument(documentId: string): void;
}

/** Small app-level page actions kept out of App.ts wiring. */

export async function createEmptyProject(host: PageActionHost): Promise<void> {
  const project = createProject();
  await host.installProject(project);
  toast(t("app.blankProjectOpened"), "success");
}

export async function reorderProjectPage(
  host: PageActionHost,
  pageId: PageId,
  targetIndex: number,
): Promise<boolean> {
  const project = store.project;
  if (!project) return false;
  await recordStructuralCheckpoint(
    t("sessionRecovery.checkpoint.reorderPage", { page: pageNumber(project, pageId) }),
  );
  if (!store.reorderPage(pageId, targetIndex)) return false;
  host.afterStructuralChange();
  return true;
}

/**
 * Moves the current page selection as one block. A drop is one structural
 * action, so it writes exactly one recovery checkpoint and one undo step
 * regardless of how many pages it moves.
 */
export async function reorderPages(
  host: PageActionHost,
  pageIds: readonly PageId[],
  insertionIndex: number,
): Promise<boolean> {
  const project = store.project;
  if (!project) return false;
  const selected = new Set(pageIds);
  if (!pageListOrderChanges(project.pages, selected, insertionIndex)) return false;
  await recordStructuralCheckpoint(
    t("sessionRecovery.checkpoint.reorderPages", { count: selected.size }),
  );
  if (!store.reorderPages([...selected], insertionIndex)) return false;
  host.afterStructuralChange();
  return true;
}

export async function insertProjectPage(
  host: PageActionHost,
  pageId: PageId,
  index: number,
): Promise<void> {
  const project = store.project;
  if (!project) return;
  const knownDocuments = new Set(project.documents.map((entry) => entry.id));
  await recordStructuralCheckpoint(
    t("sessionRecovery.checkpoint.insertPage", { page: pageNumber(project, pageId) }),
  );
  if (!store.insertPageRecord(pageId, index)) return;
  // A template insert clones the sheet document; register it before the page
  // size is resolved through the new order.
  await host.registerCreatedDocuments(knownDocuments);
  host.afterStructuralChange();
  void host.enqueuePageSize(store.ui.page);
}

export async function cleanupSupersededPages(
  host: PageActionHost,
  documentId: string,
): Promise<void> {
  const project = store.project;
  if (!project || store.readOnly) return;
  const document = project.documents.find((entry) => entry.id === documentId);
  if (!document?.superseded) return;
  const count = project.pages.filter((page) => page.documentId === documentId).length;
  if (!count) return;
  const confirmed = await confirmDialog(
    t("replace.cleanupTitle"),
    t("replace.cleanupMessage", { name: document.name, count }),
    t("replace.cleanupAction"),
    {
      danger: true,
      subtitle: t("dialogs.confirmSubtitle", {
        name: document.name,
        context: t("dialogs.projectContext"),
      }),
    },
  );
  if (!confirmed) return;
  await recordStructuralCheckpoint(t("sessionRecovery.checkpoint.deletePage", { page: count }));
  host.detachDocument(documentId);
  // Mutate through the store so its listener derives the new renderer page
  // order; a direct project mutation would leave the renderer on old indices.
  let removed = 0;
  store.mutate(
    (next) => {
      removed = removeDocumentAndPages(next, documentId);
    },
    "project",
    { history: false },
  );
  host.afterStructuralChange();
  toast(t("replace.cleanupDone", { count: removed }), "info");
}

export { reorderPages as reorderProjectPages };
