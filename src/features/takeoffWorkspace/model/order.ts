/**
 * Quantity report export kinds owned by the existing App export action. The
 * Beställning view only forwards these kinds to the host; export and IO stay
 * in the existing export flow.
 */
export const TAKEOFF_QUANTITY_EXPORT_KINDS = [
  "quantity-csv",
  "quantity-xlsx",
  "quantity-pdf",
] as const;

export type TakeoffQuantityExportKind = (typeof TAKEOFF_QUANTITY_EXPORT_KINDS)[number];
