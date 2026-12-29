export type ExcerptPaper = "A4" | "A3" | "A2";
export type ExcerptOrientation = "portrait" | "landscape";

export const EXCERPT_PAPERS: readonly ExcerptPaper[] = ["A4", "A3", "A2"];
export const EXCERPT_ORIENTATIONS: readonly ExcerptOrientation[] = ["portrait", "landscape"];
export const MM_TO_PT = 72 / 25.4;

const PAPER_MM: Record<ExcerptPaper, { short: number; long: number }> = {
  A4: { short: 210, long: 297 },
  A3: { short: 297, long: 420 },
  A2: { short: 420, long: 594 },
};

export interface PaperSize {
  width: number;
  height: number;
}

/** Target page size in PDF points for a paper format and orientation. */
export function paperSizePt(paper: ExcerptPaper, orientation: ExcerptOrientation): PaperSize {
  const size = PAPER_MM[paper];
  const widthMm = orientation === "landscape" ? size.long : size.short;
  const heightMm = orientation === "landscape" ? size.short : size.long;
  return { width: widthMm * MM_TO_PT, height: heightMm * MM_TO_PT };
}

export function paperAspect(paper: ExcerptPaper, orientation: ExcerptOrientation): number {
  const size = paperSizePt(paper, orientation);
  return size.width / size.height;
}

/** Default orientation follows the source page: wide pages are landscape. */
export function defaultOrientationFor(width: number, height: number): ExcerptOrientation {
  return width > height ? "landscape" : "portrait";
}
