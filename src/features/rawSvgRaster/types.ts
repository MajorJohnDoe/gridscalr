/**
 * Shared controller, scheduler and notice types for the raw SVG raster
 * pipeline (ADR 0021, Phase 3). Type-only module; no runtime dependencies.
 */

import type {
  RawSvgRasterClient,
  RawSvgRasterFailure,
  RawSvgRasterLookupInput,
  RawSvgRenderIpcRequest,
} from "./model";
import type { RawSvgRasterBitmap, RawSvgRasterEntry } from "./cache";

export type RawSvgRenderOutcome =
  { ok: true; entry: RawSvgRasterEntry } | { ok: false; failure: RawSvgRasterFailure };

export interface RawSvgNotice {
  key: string;
  sha256: string;
  defaultColor: string;
  failure: RawSvgRasterFailure;
}

export interface RawSvgDisplayLookupRequest extends RawSvgRasterLookupInput {
  zoom: number;
  dpr: number;
  gesture: boolean;
  onReady?: () => void;
}

export interface RawSvgRenderRequest {
  sha256: string;
  data: string;
  width: number;
  height: number;
  targetWidth: number;
  targetHeight: number;
  color: string;
}

export interface RawSvgRasterControllerOptions {
  client?: RawSvgRasterClient;
  decodePng?: (bytes: Uint8Array) => Promise<RawSvgRasterBitmap | null>;
  budgetBytes?: number;
  timeoutMs?: number;
  settleMs?: number;
  onNotice?: (notice: RawSvgNotice) => void;
}

export type SchedulerJobKind = "export" | "preview" | "sharp";

export interface RenderJob {
  key: string;
  sha256: string;
  defaultColor: string;
  renderer: string;
  ipc: RawSvgRenderIpcRequest;
  targetWidth: number;
  targetHeight: number;
  kind: SchedulerJobKind;
  displayGroup: string | null;
  displayEpoch: number;
  generation: number;
  durable: boolean;
  superseded: boolean;
  cancelled: boolean;
  started: boolean;
  /** Single latest completion callback; repeated lookups replace it. */
  ready: (() => void) | null;
  waiters: Array<(outcome: RawSvgRenderOutcome) => void>;
}

export interface RawSvgRenderSchedulerOptions {
  client: RawSvgRasterClient;
  decodePng: (bytes: Uint8Array) => Promise<RawSvgRasterBitmap | null>;
  budgetBytes: number;
  timeoutMs: number;
  onNotice?: (notice: RawSvgNotice) => void;
}
