import type { ExcerptPaper } from "./paper";

const WINDOWS_RESERVED = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  "com1",
  "com2",
  "com3",
  "com4",
  "com5",
  "com6",
  "com7",
  "com8",
  "com9",
  "lpt1",
  "lpt2",
  "lpt3",
  "lpt4",
  "lpt5",
  "lpt6",
  "lpt7",
  "lpt8",
  "lpt9",
]);

function isControlCode(code: number): boolean {
  return code < 32 || (code >= 127 && code <= 159);
}

/** Source drawing name without folder or PDF/TIF extension. */
export function sourceStem(name: string): string {
  const leaf = name.split(/[\\/]/).pop() ?? "";
  return leaf
    .replace(/\.(pdf|tiff?)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function excerptDocumentName(sourceName: string, paper: ExcerptPaper): string {
  const stem = sourceStem(sourceName) || "Excerpt";
  return `${stem} – ${paper}.pdf`;
}

/** Sanitized base name for a managed-copy file in `<project>.drawings/`. */
export function safeExcerptFileBase(name: string): string {
  const leaf = name.split(/[\\/]/).pop() ?? "";
  const printable = [...leaf.replace(/\.(pdf|tiff?)$/i, "")]
    .map((character) => (isControlCode(character.codePointAt(0) ?? 0) ? "_" : character))
    .join("");
  let base = printable
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "");
  if (!base) base = "Excerpt";
  if (WINDOWS_RESERVED.has(base.toLowerCase())) base = `_${base}`;
  const truncated = [...base]
    .slice(0, 80)
    .join("")
    .replace(/[. ]+$/g, "");
  return truncated || "Excerpt";
}

/** `<safe-name>-<sha256 first 8>.pdf`, matching managed-copy naming. */
export function excerptFileName(documentName: string, sha256: string): string {
  const hash = /^[0-9a-f]{64}$/i.test(sha256) ? sha256.slice(0, 8).toLowerCase() : "00000000";
  return `${safeExcerptFileBase(documentName)}-${hash}.pdf`;
}
