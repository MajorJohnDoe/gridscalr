import { isTiff } from "../../../io/tiff";

/**
 * Returns PDF bytes for an excerpt source. PDFs are used as-is; a TIF is
 * converted with the existing derived-PDF converter, leaving the scan intact.
 */
export async function sourcePdfBytes(bytes: Uint8Array): Promise<Uint8Array> {
  if (!isTiff(bytes)) return bytes;
  const { tiffToPdf } = await import("../../../io/tiffImport");
  const conversion = await tiffToPdf(bytes);
  return conversion.bytes;
}
