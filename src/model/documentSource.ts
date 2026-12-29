import type { DocumentRef } from "./types";

/**
 * True when a PDF document carries pending derived page-excerpt PDF bytes and
 * has no source/materialized path. Once a path or relative path exists the
 * document uses that source; embedded bytes beside it are stale and ignored.
 */
export function isPendingPdfExcerpt(document: DocumentRef): boolean {
  return (
    document.kind === "pdf" &&
    Boolean(document.embeddedPdf) &&
    !document.path &&
    !document.relativePath
  );
}
