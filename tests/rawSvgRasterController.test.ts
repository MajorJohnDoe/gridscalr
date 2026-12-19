import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RawSvgRasterController,
  parsePngDimensions,
  type RawSvgDisplayLookupRequest,
  type RawSvgRasterBitmap,
  type RawSvgRasterClient,
  type RawSvgRasterControllerOptions,
  type RawSvgRasterFailure,
  type RawSvgRenderOutcome,
  type RawSvgRenderRequest,
  type RawSvgRenderIpcRequest,
  rawSvgRasterKey,
} from "../src/features/rawSvgRaster";
import { normalizeRawSvgError, pngBytesFromResponse } from "../src/features/rawSvgRaster/ipc";
import { RAW_SVG_DATA, RAW_SVG_HASH, pngHeader } from "./helpers/rawSvg";

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flush(): Promise<void> {
  for (let index = 0; index < 30; index += 1) await Promise.resolve();
}

interface PendingCall {
  request: RawSvgRenderIpcRequest;
  deferred: ReturnType<typeof deferred<Uint8Array>>;
}

function pendingClient(available = true) {
  const calls: PendingCall[] = [];
  const client: RawSvgRasterClient = {
    available: () => available,
    render: vi.fn((request: RawSvgRenderIpcRequest) => {
      const pending = deferred<Uint8Array>();
      calls.push({ request, deferred: pending });
      return pending.promise;
    }),
  };
  return { client, calls };
}

function immediateClient(available = true) {
  const requests: RawSvgRenderIpcRequest[] = [];
  const client: RawSvgRasterClient = {
    available: () => available,
    render: vi.fn(async (request: RawSvgRenderIpcRequest) => {
      requests.push(request);
      return pngHeader(request.targetWidth, request.targetHeight);
    }),
  };
  return { client, requests };
}

function fakeDecoder() {
  const bitmaps: Array<{ width: number; height: number; close: ReturnType<typeof vi.fn> }> = [];
  const decodePng = vi.fn(async (bytes: Uint8Array) => {
    const dims = parsePngDimensions(bytes);
    if (!dims) throw new Error("invalid-png");
    const bitmap = { width: dims.width, height: dims.height, close: vi.fn() };
    bitmaps.push(bitmap);
    return bitmap as unknown as RawSvgRasterBitmap;
  });
  return { decodePng, bitmaps };
}

function lookupRequest(overrides: Partial<RawSvgDisplayLookupRequest> = {}) {
  return {
    sha256: RAW_SVG_HASH,
    data: RAW_SVG_DATA,
    width: 24,
    height: 12,
    widthPt: 300,
    heightPt: 100,
    color: "#AABBCC",
    zoom: 1,
    dpr: 1,
    gesture: false,
    placementKey: "item_raw",
    ...overrides,
  } satisfies RawSvgDisplayLookupRequest;
}

function renderRequest(overrides: Partial<RawSvgRenderRequest> = {}): RawSvgRenderRequest {
  return {
    sha256: RAW_SVG_HASH,
    data: RAW_SVG_DATA,
    width: 24,
    height: 12,
    targetWidth: 800,
    targetHeight: 600,
    color: "#A1B2C3",
    ...overrides,
  };
}

function makeController(options: RawSvgRasterControllerOptions = {}) {
  const notices: Array<{ failure: RawSvgRasterFailure }> = [];
  const controller = new RawSvgRasterController({
    ...options,
    onNotice: (notice) => {
      notices.push(notice);
      options.onNotice?.(notice);
    },
  });
  return { controller, notices };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("raw SVG raster controller display scheduling", () => {
  it("requests preview immediately, debounces the sharp bucket, reuses cache hits and stays silent while drawing", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const ready = vi.fn();

    expect(controller.lookupDisplay(lookupRequest({ onReady: ready }))).toBeNull();
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      targetWidth: 256,
      targetHeight: 256,
      defaultColor: "#aabbcc",
      sha256: RAW_SVG_HASH,
    });
    for (let index = 0; index < 20; index += 1) {
      controller.lookupDisplay(lookupRequest({ onReady: ready }));
    }
    expect(requests).toHaveLength(1);
    await flush();
    expect(ready).toHaveBeenCalledTimes(1);
    expect(controller.stats()).toMatchObject({ entries: 1, bytes: 256 * 256 * 4 });

    const underlay = controller.lookupDisplay(lookupRequest({ onReady: ready }));
    expect(underlay).toBe(decoder.bitmaps[0]);
    for (let index = 0; index < 20; index += 1) controller.lookupDisplay(lookupRequest());
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(119);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(2);
    expect(requests[1]).toMatchObject({
      targetWidth: 512,
      targetHeight: 512,
      defaultColor: "#aabbcc",
    });
    await flush();
    expect(ready).toHaveBeenCalledTimes(2);
    const sharp = controller.lookupDisplay(lookupRequest());
    expect(sharp).toBe(decoder.bitmaps[1]);
    expect(controller.stats()).toMatchObject({
      entries: 2,
      bytes: 256 * 256 * 4 + 512 * 512 * 4,
    });
    for (let index = 0; index < 100; index += 1) {
      expect(controller.lookupDisplay(lookupRequest({ gesture: index % 2 === 0 }))).toBe(sharp);
    }
    expect(requests).toHaveLength(2);
  });

  it("issues no render during a gesture and schedules only after the view settles", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    for (let index = 0; index < 50; index += 1) {
      expect(controller.lookupDisplay(lookupRequest({ gesture: true }))).toBeNull();
    }
    await vi.advanceTimersByTimeAsync(5_000);
    expect(requests).toHaveLength(0);
    await flush();

    controller.lookupDisplay(lookupRequest());
    expect(requests).toHaveLength(1);
    await flush();
    await vi.advanceTimersByTimeAsync(120);
    expect(requests).toHaveLength(2);
    await flush();

    controller.lookupDisplay(lookupRequest({ gesture: true, widthPt: 700 }));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(requests).toHaveLength(2);
    expect(decoder.bitmaps).toHaveLength(2);
  });

  it("re-renders with the new default colour and keeps distinct cache entries", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const narrow = { widthPt: 80, heightPt: 40 };
    expect(controller.lookupDisplay(lookupRequest({ ...narrow, color: "#FF0000" }))).toBeNull();
    await flush();
    const red = controller.lookupDisplay(lookupRequest({ ...narrow, color: "#FF0000" }));
    expect(requests).toHaveLength(1);
    expect(requests[0].defaultColor).toBe("#ff0000");
    expect(controller.lookupDisplay(lookupRequest({ ...narrow, color: "#0000FF" }))).toBeNull();
    await flush();
    const blue = controller.lookupDisplay(lookupRequest({ ...narrow, color: "#0000FF" }));
    expect(requests).toHaveLength(2);
    expect(requests[1].defaultColor).toBe("#0000ff");
    expect(red).not.toBeNull();
    expect(blue).not.toBeNull();
    expect(red).not.toBe(blue);
    expect(controller.lookupDisplay(lookupRequest({ ...narrow, color: "#FF0000" }))).toBe(red);
    expect(requests).toHaveLength(2);
    expect(controller.stats().entries).toBe(2);
  });

  it("notifies two stable ready callbacks once per completion and ignores repeated lookups", async () => {
    const { client, calls } = pendingClient();
    const { controller } = makeController({ client, decodePng: fakeDecoder().decodePng });
    const primary = vi.fn();
    const reference = vi.fn();
    for (let index = 0; index < 20; index += 1) {
      controller.lookupDisplay(
        lookupRequest({
          widthPt: 300 + (index % 2) * 20,
          heightPt: 100,
          onReady: index % 2 === 0 ? primary : reference,
        }),
      );
    }
    expect(calls).toHaveLength(1);
    expect(calls[0].request.targetWidth).toBe(256);
    calls[0].deferred.resolve(pngHeader(256, 256));
    await flush();
    expect(primary).toHaveBeenCalledTimes(1);
    expect(reference).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(2);
    expect(calls[1].request.targetWidth).toBe(512);
    const late = vi.fn();
    for (let index = 0; index < 20; index += 1) {
      controller.lookupDisplay(
        lookupRequest({
          widthPt: 300 + (index % 2) * 20,
          heightPt: 100,
          onReady: index % 2 === 0 ? primary : reference,
        }),
      );
    }
    controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100, onReady: late }));
    expect(calls).toHaveLength(2);
    calls[1].deferred.resolve(pngHeader(512, 512));
    await flush();
    expect(primary).toHaveBeenCalledTimes(2);
    expect(reference).toHaveBeenCalledTimes(2);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("keeps a larger pending sharp bucket while a smaller cached placement is looked up", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100, placementKey: "small" }));
    await flush();
    await vi.advanceTimersByTimeAsync(120);
    await flush();
    expect(requests.map((request) => request.targetWidth)).toEqual([256, 512]);
    const key512 = rawSvgRasterKey(RAW_SVG_HASH, 512, 512, "#aabbcc")!;
    const key1024 = rawSvgRasterKey(RAW_SVG_HASH, 1024, 1024, "#aabbcc")!;
    expect(controller.peek(key512)).not.toBeNull();
    expect(controller.peek(key1024)).toBeNull();

    const ready = vi.fn();
    controller.lookupDisplay(
      lookupRequest({ widthPt: 700, heightPt: 100, placementKey: "large", onReady: ready }),
    );
    for (let index = 0; index < 10; index += 1) {
      expect(
        controller.lookupDisplay(
          lookupRequest({ widthPt: 300, heightPt: 100, placementKey: "small" }),
        ),
      ).toBe(decoder.bitmaps[1]);
    }
    expect(requests).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(119);
    expect(requests).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(3);
    expect(requests[2].targetWidth).toBe(1024);
    await flush();
    expect(ready).toHaveBeenCalledTimes(1);
    expect(controller.peek(key512)).not.toBeNull();
    expect(controller.peek(key1024)).not.toBeNull();
    expect(
      controller.lookupDisplay(
        lookupRequest({ widthPt: 700, heightPt: 100, placementKey: "large" }),
      ),
    ).toBe(decoder.bitmaps[2]);
    for (let index = 0; index < 5; index += 1) {
      expect(
        controller.lookupDisplay(
          lookupRequest({ widthPt: 300, heightPt: 100, placementKey: "small" }),
        ),
      ).toBe(decoder.bitmaps[1]);
    }
    expect(requests).toHaveLength(3);
  });

  it("drops a placement's superseded pending sharp bucket when its target is already cached", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100, placementKey: "A" }));
    await flush();
    await vi.advanceTimersByTimeAsync(120);
    await flush();
    expect(requests.map((request) => request.targetWidth)).toEqual([256, 512]);

    const ready = vi.fn();
    controller.lookupDisplay(
      lookupRequest({ widthPt: 700, heightPt: 100, placementKey: "A", onReady: ready }),
    );
    expect(
      controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100, placementKey: "A" })),
    ).toBe(decoder.bitmaps[1]);
    await vi.advanceTimersByTimeAsync(120);
    await flush();
    expect(requests).toHaveLength(2);
    expect(ready).not.toHaveBeenCalled();
  });

  it("retries display after a decode-less null-bitmap cache entry", async () => {
    const { client, requests } = immediateClient();
    const bitmap = { width: 256, height: 256, close: vi.fn() } as unknown as RawSvgRasterBitmap;
    const decodePng = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(bitmap);
    const { controller } = makeController({ client, decodePng });
    expect(
      controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50, placementKey: "A" })),
    ).toBeNull();
    await flush();
    const key = rawSvgRasterKey(RAW_SVG_HASH, 256, 256, "#aabbcc")!;
    expect(controller.peek(key)?.bitmap).toBeNull();
    expect(
      controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50, placementKey: "A" })),
    ).toBeNull();
    await flush();
    expect(requests).toHaveLength(2);
    expect(
      controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50, placementKey: "A" })),
    ).toBe(bitmap);
  });

  it("schedules independent sharp buckets for different placements of one asset and colour", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    controller.lookupDisplay(lookupRequest({ widthPt: 80, heightPt: 50, placementKey: "small" }));
    await flush();
    expect(requests.map((request) => request.targetWidth)).toEqual([256]);
    controller.lookupDisplay(
      lookupRequest({ widthPt: 300, heightPt: 100, placementKey: "medium" }),
    );
    controller.lookupDisplay(lookupRequest({ widthPt: 700, heightPt: 100, placementKey: "large" }));
    for (let index = 0; index < 5; index += 1) {
      controller.lookupDisplay(
        lookupRequest({ widthPt: 300, heightPt: 100, placementKey: "medium" }),
      );
    }
    await vi.advanceTimersByTimeAsync(120);
    await flush();
    expect(
      requests.map((request) => request.targetWidth).sort((left, right) => left - right),
    ).toEqual([256, 512, 1024]);
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 512, 512, "#aabbcc")!)).not.toBeNull();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 1024, 1024, "#aabbcc")!)).not.toBeNull();
    expect(decoder.bitmaps.length).toBeGreaterThanOrEqual(3);
  });

  it("keeps a cached higher bucket as a sharp hit and never requests a lower bucket", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    controller.lookupDisplay(lookupRequest({ widthPt: 900, heightPt: 100 }));
    await flush();
    controller.lookupDisplay(lookupRequest({ widthPt: 900, heightPt: 100 }));
    await vi.advanceTimersByTimeAsync(120);
    await flush();
    expect(requests.map((request) => request.targetWidth)).toEqual([256, 1024]);
    const higher = controller.lookupDisplay(lookupRequest({ widthPt: 900, heightPt: 100 }));
    expect(higher).toBe(decoder.bitmaps[1]);
    const lower = controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100 }));
    expect(lower).toBe(decoder.bitmaps[1]);
    expect(requests).toHaveLength(2);
  });
});

describe("raw SVG raster controller export requests", () => {
  it("coalesces identical export requests, caches the validated result and rejects invalid input cleanly", async () => {
    const { client, calls } = pendingClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const first = controller.renderRaster(renderRequest());
    const second = controller.renderRaster(renderRequest());
    expect(calls).toHaveLength(1);
    expect(calls[0].request).toMatchObject({
      targetWidth: 800,
      targetHeight: 600,
      defaultColor: "#a1b2c3",
      sha256: RAW_SVG_HASH,
    });
    calls[0].deferred.resolve(pngHeader(800, 600));
    const [left, right] = await Promise.all([first, second]);
    expect(left.ok && right.ok).toBe(true);
    if (left.ok && right.ok) {
      expect(left.entry).toBe(right.entry);
      expect(left.entry.width).toBe(800);
      expect(left.entry.bytes).toBe(800 * 600 * 4);
      expect(left.entry.png.byteLength).toBe(24);
    }
    const third = await controller.renderRaster(renderRequest());
    expect(third.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(decoder.bitmaps).toHaveLength(1);

    const badSource = await controller.renderRaster(renderRequest({ data: "not-a-data-url" }));
    expect(badSource).toMatchObject({ ok: false, failure: { code: "rawSvgInvalidAsset" } });
    const badColor = await controller.renderRaster(renderRequest({ color: "red" }));
    expect(badColor).toMatchObject({ ok: false, failure: { code: "svgInvalidColor" } });
    const badTarget = await controller.renderRaster(renderRequest({ targetWidth: 5000 }));
    expect(badTarget).toMatchObject({ ok: false, failure: { code: "svgOutputTooLarge" } });
    expect(calls).toHaveLength(1);

    const unavailable = makeController({
      client: { available: () => false, render: vi.fn() },
      decodePng: decoder.decodePng,
    });
    const result = await unavailable.controller.renderRaster(renderRequest());
    expect(result).toMatchObject({ ok: false, failure: { code: "rawSvgRendererUnavailable" } });
  });

  it("keeps only one backend render active and starts queued requests after the active one finishes", async () => {
    const { client, calls } = pendingClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const outcomes: Array<Promise<RawSvgRenderOutcome>> = [
      controller.renderRaster(renderRequest({ sha256: "1".repeat(64) })),
      controller.renderRaster(renderRequest({ sha256: "2".repeat(64) })),
      controller.renderRaster(renderRequest({ sha256: "3".repeat(64) })),
    ];
    expect(calls).toHaveLength(1);
    calls[0].deferred.resolve(pngHeader(10, 10));
    await outcomes[0];
    await flush();
    expect(calls).toHaveLength(2);
    calls[1].deferred.resolve(pngHeader(10, 10));
    await outcomes[1];
    await flush();
    expect(calls).toHaveLength(3);
    calls[2].deferred.resolve(pngHeader(10, 10));
    await outcomes[2];
    expect((await Promise.all(outcomes)).every((outcome) => outcome.ok)).toBe(true);
  });

  it("bounds the cache by bytes, evicts the LRU entry, closes its bitmap and respects budget retention", async () => {
    let activeHash = "";
    const hashes: string[] = [];
    const bitmaps: Array<{ close: ReturnType<typeof vi.fn> }> = [];
    const decodePng = vi.fn(async (bytes: Uint8Array) => {
      const dims = parsePngDimensions(bytes);
      if (!dims) throw new Error("bad-png");
      const bitmap = { width: dims.width, height: dims.height, close: vi.fn() };
      bitmaps.push(bitmap);
      return bitmap as unknown as RawSvgRasterBitmap;
    });
    const client: RawSvgRasterClient = {
      available: () => true,
      render: vi.fn(async (request: RawSvgRenderIpcRequest) => {
        activeHash = request.sha256;
        hashes.push(activeHash);
        return pngHeader(request.targetWidth, request.targetHeight);
      }),
    };
    const { controller } = makeController({
      client,
      decodePng,
      budgetBytes: 8192,
    });
    const requestFor = (hash: string) =>
      renderRequest({
        sha256: hash,
        targetWidth: 32,
        targetHeight: 32,
        color: "#000000",
      });
    const first = await controller.renderRaster(requestFor("1".repeat(64)));
    const second = await controller.renderRaster(requestFor("2".repeat(64)));
    expect(first.ok && second.ok).toBe(true);
    expect(controller.stats()).toMatchObject({ entries: 2, bytes: 8192, budgetBytes: 8192 });
    const third = await controller.renderRaster(requestFor("3".repeat(64)));
    expect(third.ok).toBe(true);
    expect(controller.stats()).toMatchObject({ entries: 2, bytes: 8192 });
    expect(controller.peek(rawSvgRasterKey("1".repeat(64), 32, 32, "#000000")!)).toBeNull();
    expect(bitmaps[0].close).toHaveBeenCalledTimes(1);

    await controller.renderRaster(requestFor("2".repeat(64)));
    await controller.renderRaster(requestFor("4".repeat(64)));
    expect(controller.peek(rawSvgRasterKey("2".repeat(64), 32, 32, "#000000")!)).not.toBeNull();
    expect(controller.peek(rawSvgRasterKey("3".repeat(64), 32, 32, "#000000")!)).toBeNull();
    expect(bitmaps[2].close).toHaveBeenCalledTimes(1);
    expect(hashes).toHaveLength(4);
  });

  it("rejects invalid PNG bytes, oversized output dimensions and decoder failures without caching", async () => {
    const invalidClient: RawSvgRasterClient = {
      available: () => true,
      render: vi.fn(async () => new Uint8Array([1, 2, 3])),
    };
    const decoder = fakeDecoder();
    const invalid = makeController({ client: invalidClient, decodePng: decoder.decodePng });
    expect(
      await invalid.controller.renderRaster(renderRequest({ targetWidth: 10, targetHeight: 10 })),
    ).toMatchObject({ ok: false, failure: { code: "svgRenderFailed", detail: "png-header" } });

    const hugeClient: RawSvgRasterClient = {
      available: () => true,
      render: vi.fn(async () => pngHeader(500, 500)),
    };
    const huge = makeController({ client: hugeClient, decodePng: decoder.decodePng });
    expect(
      await huge.controller.renderRaster(renderRequest({ targetWidth: 256, targetHeight: 256 })),
    ).toMatchObject({ ok: false, failure: { code: "svgRenderFailed", detail: "png-target" } });

    const badDecodeClient: RawSvgRasterClient = {
      available: () => true,
      render: vi.fn(async () => pngHeader(10, 10)),
    };
    const badDecode = makeController({
      client: badDecodeClient,
      decodePng: vi.fn(async () => {
        throw new Error("decode");
      }),
    });
    expect(
      await badDecode.controller.renderRaster(renderRequest({ targetWidth: 10, targetHeight: 10 })),
    ).toMatchObject({ ok: false, failure: { code: "svgRenderFailed", detail: "decode" } });

    const mismatch = { width: 5, height: 5, close: vi.fn() };
    const mismatchResult = makeController({
      client: badDecodeClient,
      decodePng: vi.fn(async () => mismatch as unknown as RawSvgRasterBitmap),
    });
    expect(
      await mismatchResult.controller.renderRaster(
        renderRequest({ targetWidth: 10, targetHeight: 10 }),
      ),
    ).toMatchObject({ ok: false, failure: { code: "svgRenderFailed", detail: "decode" } });
    expect(mismatch.close).toHaveBeenCalledTimes(1);
  });
});

describe("raw SVG raster controller cancellation, staleness and timeouts", () => {
  it("cancels an older pending sharp bucket before the debounce fires", async () => {
    const { client, calls } = pendingClient();
    const { controller } = makeController({ client, decodePng: fakeDecoder().decodePng });
    controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100 }));
    expect(calls).toHaveLength(1);
    calls[0].deferred.resolve(pngHeader(256, 256));
    await flush();
    controller.lookupDisplay(lookupRequest({ widthPt: 700, heightPt: 100 }));
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(2);
    expect(calls[1].request.targetWidth).toBe(1024);
    calls[1].deferred.resolve(pngHeader(1024, 1024));
    await flush();
    expect(controller.stats().entries).toBe(2);
  });

  it("discards an in-flight stale sharp response when the requested bucket changes", async () => {
    const { client, calls } = pendingClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const ready = vi.fn();
    controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100, onReady: ready }));
    calls[0].deferred.resolve(pngHeader(256, 256));
    await flush();
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(2);
    expect(calls[1].request.targetWidth).toBe(512);

    controller.lookupDisplay(lookupRequest({ widthPt: 700, heightPt: 100, onReady: ready }));
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(2);
    calls[1].deferred.resolve(pngHeader(512, 512));
    await flush();
    expect(calls).toHaveLength(3);
    expect(calls[2].request.targetWidth).toBe(1024);
    calls[2].deferred.resolve(pngHeader(1024, 1024));
    await flush();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 512, 512, "#aabbcc")!)).toBeNull();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 1024, 1024, "#aabbcc")!)).not.toBeNull();
    expect(decoder.bitmaps).toHaveLength(2);
    expect(ready).toHaveBeenCalledTimes(2);
    expect(controller.stats().entries).toBe(2);
  });

  it("discards an in-flight old-colour preview response after a placement changes colour", async () => {
    const { client, calls } = pendingClient();
    const decoder = fakeDecoder();
    const { controller, notices } = makeController({ client, decodePng: decoder.decodePng });
    const ready = vi.fn();
    controller.lookupDisplay(
      lookupRequest({
        widthPt: 100,
        heightPt: 50,
        color: "#ff0000",
        placementKey: "A",
        onReady: ready,
      }),
    );
    expect(calls).toHaveLength(1);
    controller.lookupDisplay(
      lookupRequest({
        widthPt: 100,
        heightPt: 50,
        color: "#00ff00",
        placementKey: "A",
        onReady: ready,
      }),
    );
    expect(calls).toHaveLength(1);
    calls[0].deferred.reject({ code: "svgRenderTimeout", detail: "" });
    await flush();
    expect(notices).toEqual([]);
    expect(calls).toHaveLength(2);
    expect(calls[1].request).toMatchObject({ defaultColor: "#00ff00", targetWidth: 256 });
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 256, 256, "#ff0000")!)).toBeNull();
    calls[1].deferred.resolve(pngHeader(256, 256));
    await flush();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 256, 256, "#ff0000")!)).toBeNull();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 256, 256, "#00ff00")!)).not.toBeNull();
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it("discards an in-flight old-colour sharp response after a placement changes colour", async () => {
    const { client, calls } = pendingClient();
    const decoder = fakeDecoder();
    const { controller, notices } = makeController({ client, decodePng: decoder.decodePng });
    const red = lookupRequest({
      widthPt: 300,
      heightPt: 100,
      color: "#ff0000",
      placementKey: "A",
    });
    const blue = lookupRequest({
      widthPt: 300,
      heightPt: 100,
      color: "#00ff00",
      placementKey: "A",
    });
    controller.lookupDisplay(red);
    calls[0].deferred.resolve(pngHeader(256, 256));
    await flush();
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(2);
    expect(calls[1].request).toMatchObject({ defaultColor: "#ff0000", targetWidth: 512 });

    controller.lookupDisplay(blue);
    expect(calls).toHaveLength(2);
    calls[1].deferred.reject({ code: "svgRenderTimeout", detail: "" });
    await flush();
    expect(notices).toEqual([]);
    expect(calls).toHaveLength(3);
    expect(calls[2].request).toMatchObject({ defaultColor: "#00ff00", targetWidth: 256 });
    calls[2].deferred.resolve(pngHeader(256, 256));
    await flush();
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(4);
    expect(calls[3].request).toMatchObject({ defaultColor: "#00ff00", targetWidth: 512 });
    calls[3].deferred.resolve(pngHeader(512, 512));
    await flush();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 512, 512, "#ff0000")!)).toBeNull();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 512, 512, "#00ff00")!)).not.toBeNull();
  });

  it("starts the timeout only after a queued request acquires the single-flight slot", async () => {
    const { client, calls } = pendingClient();
    const { controller } = makeController({
      client,
      decodePng: fakeDecoder().decodePng,
      timeoutMs: 1000,
    });
    const first = controller.renderRaster(
      renderRequest({ sha256: "a".repeat(64), targetWidth: 10, targetHeight: 10 }),
    );
    const second = controller.renderRaster(
      renderRequest({ sha256: "b".repeat(64), targetWidth: 10, targetHeight: 10 }),
    );
    expect(calls).toHaveLength(1);
    let secondSettled = false;
    void second.then(() => {
      secondSettled = true;
    });
    await vi.advanceTimersByTimeAsync(999);
    await flush();
    expect(secondSettled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(first).resolves.toMatchObject({
      ok: false,
      failure: { code: "svgRenderTimeout" },
    });
    await flush();
    expect(calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(999);
    await flush();
    expect(secondSettled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(second).resolves.toMatchObject({
      ok: false,
      failure: { code: "svgRenderTimeout" },
    });
  });

  it("cancels sharp work during a gesture, paints the cached underlay, and requests sharp once after settle", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const owner = {};
    expect(controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100 }))).toBeNull();
    await flush();
    expect(requests).toHaveLength(1);
    expect(requests[0].targetWidth).toBe(256);

    controller.setGestureActive(owner, true);
    expect(controller.isGestureActive()).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(requests).toHaveLength(1);
    const underlay = controller.lookupDisplay(
      lookupRequest({ widthPt: 300, heightPt: 100, gesture: false }),
    );
    expect(underlay).toBe(decoder.bitmaps[0]);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(requests).toHaveLength(1);

    controller.setGestureActive(owner, false);
    expect(controller.isGestureActive()).toBe(false);
    await vi.advanceTimersByTimeAsync(119);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(requests).toHaveLength(2);
    expect(requests[1].targetWidth).toBe(512);
    await flush();
    expect(controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100 }))).toBe(
      decoder.bitmaps[1],
    );
  });

  it("returns the placeholder without IPC for a first-visible item during a gesture", async () => {
    const { client, requests } = immediateClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const owner = {};
    const ready = vi.fn();
    controller.setGestureActive(owner, true);
    expect(
      controller.lookupDisplay(
        lookupRequest({ widthPt: 100, heightPt: 50, gesture: true, onReady: ready }),
      ),
    ).toBeNull();
    expect(
      controller.lookupDisplay(
        lookupRequest({ widthPt: 100, heightPt: 50, gesture: false, onReady: ready }),
      ),
    ).toBeNull();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(requests).toHaveLength(0);
    expect(ready).not.toHaveBeenCalled();
    controller.setGestureActive(owner, false);
    expect(controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50 }))).toBeNull();
    await flush();
    expect(requests).toHaveLength(1);
    expect(requests[0].targetWidth).toBe(256);
    expect(controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50 }))).toBe(
      decoder.bitmaps[0],
    );
  });

  it("does not start a queued sharp job that was waiting behind a preview when a gesture begins", async () => {
    const { client, calls } = pendingClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const owner = {};
    controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100 }));
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(1);
    controller.setGestureActive(owner, true);
    calls[0].deferred.resolve(pngHeader(256, 256));
    await flush();
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(calls).toHaveLength(1);
    controller.setGestureActive(owner, false);
    controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100 }));
    await vi.advanceTimersByTimeAsync(119);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(2);
    expect(calls[1].request.targetWidth).toBe(512);
    calls[1].deferred.resolve(pngHeader(512, 512));
    await flush();
    expect(controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100 }))).toBe(
      decoder.bitmaps[1],
    );
  });

  it("keeps gesture ownership until every active canvas releases it", async () => {
    const { client, requests } = immediateClient();
    const { controller } = makeController({ client, decodePng: fakeDecoder().decodePng });
    const first = {};
    const second = {};
    controller.lookupDisplay(lookupRequest({ widthPt: 300, heightPt: 100 }));
    await flush();
    controller.setGestureActive(first, true);
    controller.setGestureActive(second, true);
    controller.setGestureActive(first, false);
    expect(controller.isGestureActive()).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(requests).toHaveLength(1);
    controller.setGestureActive(second, false);
    await vi.advanceTimersByTimeAsync(120);
    expect(requests).toHaveLength(2);
  });

  it("times out at 15 s into a failed bucket, keeps the preview underlay, notifies once and retries explicitly", async () => {
    const { client, calls } = pendingClient();
    const decoder = fakeDecoder();
    const { controller, notices } = makeController({
      client,
      decodePng: decoder.decodePng,
      timeoutMs: 15_000,
    });
    const ready = vi.fn();
    controller.lookupDisplay(lookupRequest({ onReady: ready }));
    calls[0].deferred.resolve(pngHeader(256, 256));
    await flush();
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(2);
    expect(calls[1].request.targetWidth).toBe(512);
    await vi.advanceTimersByTimeAsync(15_000);
    await flush();
    expect(notices).toHaveLength(1);
    expect(notices[0].failure.code).toBe("svgRenderTimeout");
    expect(controller.stats().entries).toBe(1);
    expect(ready).toHaveBeenCalledTimes(1);
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 512, 512, "#aabbcc")!)).toBeNull();

    const underlay = controller.lookupDisplay(lookupRequest({ onReady: ready }));
    expect(underlay).toBe(decoder.bitmaps[0]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toHaveLength(2);
    expect(notices).toHaveLength(1);

    calls[1].deferred.resolve(pngHeader(512, 512));
    await flush();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 512, 512, "#aabbcc")!)).toBeNull();
    expect(notices).toHaveLength(1);

    controller.retryRaster(RAW_SVG_HASH);
    controller.lookupDisplay(lookupRequest({ onReady: ready }));
    await vi.advanceTimersByTimeAsync(120);
    expect(calls).toHaveLength(3);
    expect(calls[2].request.targetWidth).toBe(512);
    calls[2].deferred.resolve(pngHeader(512, 512));
    await flush();
    expect(controller.peek(rawSvgRasterKey(RAW_SVG_HASH, 512, 512, "#aabbcc")!)).not.toBeNull();
    expect(controller.stats().entries).toBe(2);
  });

  it("maps structured command errors into one notice and never retries the failed bucket automatically", async () => {
    const failure = { code: "svgComplexityLimit", detail: "filter" };
    const render = vi.fn(async () => {
      throw failure;
    });
    const { controller, notices } = makeController({
      client: { available: () => true, render },
      decodePng: fakeDecoder().decodePng,
    });
    controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50 }));
    await flush();
    expect(notices[0].failure).toEqual(failure);
    for (let index = 0; index < 10; index += 1) {
      controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50 }));
    }
    await flush();
    expect(render).toHaveBeenCalledTimes(1);
    expect(notices).toHaveLength(1);
  });

  it("reports the browser fallback as unavailable with a notice and no IPC or rejection", async () => {
    const render = vi.fn();
    const { controller, notices } = makeController({
      client: { available: () => false, render },
      decodePng: fakeDecoder().decodePng,
    });
    expect(controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50 }))).toBeNull();
    expect(controller.lookupDisplay(lookupRequest({ widthPt: 100, heightPt: 50 }))).toBeNull();
    expect(render).not.toHaveBeenCalled();
    expect(notices).toHaveLength(1);
    expect(notices[0].failure.code).toBe("rawSvgRendererUnavailable");
    const outcome = await controller.renderRaster(renderRequest());
    expect(outcome).toMatchObject({ ok: false, failure: { code: "rawSvgRendererUnavailable" } });
    expect(render).not.toHaveBeenCalled();
  });

  it("clears cached bitmaps and resolves pending waiters when the project closes", async () => {
    const { client, calls } = pendingClient();
    const decoder = fakeDecoder();
    const { controller } = makeController({ client, decodePng: decoder.decodePng });
    const first = controller.renderRaster(renderRequest({ targetWidth: 10, targetHeight: 10 }));
    calls[0].deferred.resolve(pngHeader(10, 10));
    await first;
    expect(controller.stats().entries).toBe(1);
    const pending = controller.renderRaster(
      renderRequest({ sha256: "b".repeat(64), targetWidth: 10, targetHeight: 10 }),
    );
    expect(calls).toHaveLength(2);
    controller.clear();
    await expect(pending).resolves.toMatchObject({
      ok: false,
      failure: { code: "svgRenderFailed", detail: "cancelled" },
    });
    expect(controller.stats()).toMatchObject({ entries: 0, bytes: 0 });
    expect(decoder.bitmaps[0].close).toHaveBeenCalledTimes(1);
    calls[1].deferred.resolve(pngHeader(10, 10));
    await flush();
    expect(controller.stats()).toMatchObject({ entries: 0, bytes: 0 });
    const afterClear = controller.renderRaster(
      renderRequest({ sha256: "c".repeat(64), targetWidth: 10, targetHeight: 10 }),
    );
    expect(calls).toHaveLength(3);
    calls[2].deferred.resolve(pngHeader(10, 10));
    await expect(afterClear).resolves.toMatchObject({ ok: true });
  });
});

describe("raw SVG native IPC helpers", () => {
  it("converts ArrayBuffer, ArrayBufferView and number arrays to PNG bytes", () => {
    const bytes = pngHeader(1, 1);
    expect([...pngBytesFromResponse(bytes.buffer.slice(0))]).toEqual([...bytes]);
    const padded = new Uint8Array([9, 9, ...bytes]);
    expect([...pngBytesFromResponse(padded.subarray(2))]).toEqual([...bytes]);
    expect([...pngBytesFromResponse([...bytes])]).toEqual([...bytes]);
    expect(() => pngBytesFromResponse({})).toThrow();
  });

  it("normalizes structured errors and missing native commands without throwing", () => {
    expect(normalizeRawSvgError({ code: "svgScriptForbidden", detail: "script" })).toEqual({
      code: "svgScriptForbidden",
      detail: "script",
    });
    expect(normalizeRawSvgError("Command svg_render_raw not found")).toEqual({
      code: "rawSvgRendererUnavailable",
      detail: "",
    });
    expect(normalizeRawSvgError(new Error("unknown command"))).toEqual({
      code: "rawSvgRendererUnavailable",
      detail: "",
    });
    expect(normalizeRawSvgError(new Error("boom"))).toEqual({
      code: "svgRenderFailed",
      detail: "",
    });
  });
});
