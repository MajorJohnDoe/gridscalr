/** Normalizes a wheel delta to pixels, independent of the event's delta mode. */
export function wheelDeltaPixels(value: number, deltaMode: number): number {
  if (!Number.isFinite(value)) return 0;
  if (deltaMode === 1) return value * 16;
  if (deltaMode === 2) return value * 100;
  return value;
}

const WHEEL_ZOOM_SENSITIVITY = 0.006;
const MAX_WHEEL_ZOOM_LOG = Math.log(1.25);

/** Zoom factor for a wheel event, with a symmetric cap for mouse and touchpad deltas. */
export function wheelZoomFactor(event: Pick<WheelEvent, "deltaY" | "deltaMode">): number {
  const delta = wheelDeltaPixels(event.deltaY, event.deltaMode);
  if (delta === 0) return 1;
  const logChange = Math.max(
    -MAX_WHEEL_ZOOM_LOG,
    Math.min(MAX_WHEEL_ZOOM_LOG, -delta * WHEEL_ZOOM_SENSITIVITY),
  );
  return Math.exp(logChange);
}
