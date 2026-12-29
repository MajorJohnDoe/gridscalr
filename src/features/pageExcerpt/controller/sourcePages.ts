import type { PDFDocumentProxy } from "pdfjs-dist";
import { pageDisplayName, pageNumber } from "../../../model/pages";
import type { Project } from "../../../model/types";
import { t } from "../../../i18n";
import type { ExcerptSourcePage } from "../sourcePage";

export interface ProjectDocumentSource {
  proxy: PDFDocumentProxy;
  loadBytes(): Promise<Uint8Array>;
}

export interface ProjectSourceHost {
  sourceDocument(documentIndex: number): ProjectDocumentSource | null;
}

export function projectSourcePages(
  project: Project,
  host: ProjectSourceHost,
  currentPage: number,
): { pages: ExcerptSourcePage[]; initialPageId: string; sourceName: string } {
  const multipleDocs = project.documents.length > 1;
  const pages: ExcerptSourcePage[] = [];
  for (const record of project.pages) {
    const documentIndex = project.documents.findIndex((entry) => entry.id === record.documentId);
    const document = project.documents[documentIndex];
    const source = documentIndex >= 0 ? host.sourceDocument(documentIndex) : null;
    if (!document || !source) continue;
    const displayPage = pageNumber(project, record.id);
    const pageName = pageDisplayName(project, record.id);
    const label = pageName
      ? t("pageExcerpt.sourcePageNamed", { page: displayPage, name: pageName })
      : multipleDocs
        ? t("pageExcerpt.sourcePageDocument", { page: displayPage, name: document.name })
        : t("pageExcerpt.sourcePageOption", { page: displayPage });
    pages.push({
      id: record.id,
      label,
      pageNumber: record.localPage,
      sourceName: document.name,
      loadPage: () => source.proxy.getPage(record.localPage),
      loadBytes: () => source.loadBytes(),
      pointsPerMeter: record.state.calibration?.pointsPerMeter,
    });
  }
  const currentRecord = project.pages[Math.max(0, Math.round(currentPage) - 1)];
  const initialPageId =
    pages.find((page) => page.id === currentRecord?.id)?.id ?? pages[0]?.id ?? "";
  const currentDocument = project.documents.find((entry) => entry.id === currentRecord?.documentId);
  return {
    pages,
    initialPageId,
    sourceName: currentDocument?.name ?? project.name,
  };
}

export function pickedSourcePages(
  proxy: PDFDocumentProxy,
  pdfBytes: Uint8Array,
  sourceName: string,
): ExcerptSourcePage[] {
  const count = Math.max(0, proxy.numPages);
  return Array.from({ length: count }, (_, index) => {
    const page = index + 1;
    return {
      id: `picked:${page}`,
      label: t("pageExcerpt.sourcePageOption", { page }),
      pageNumber: page,
      sourceName,
      loadPage: () => proxy.getPage(page),
      loadBytes: async () => pdfBytes,
    };
  });
}
