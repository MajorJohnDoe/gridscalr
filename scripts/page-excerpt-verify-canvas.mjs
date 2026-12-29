/**
 * Canvas pixel inspection for the page-excerpt browser verification.
 *
 * It measures the page interior of the primary canvas so a still-rendering
 * placeholder or blank page cannot pass as a rendered excerpt.
 */
export async function measureCanvasInk(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector("#canvas-pdf");
    const api = window.__gridscalr?.canvas;
    const size = api?.pageSize();
    if (!canvas || !api || !size) return null;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const scaleX = canvas.width / canvas.clientWidth;
    const scaleY = canvas.height / canvas.clientHeight;
    const a = api.pageToScreen({ x: 0, y: 0 });
    const b = api.pageToScreen({ x: size.width, y: size.height });
    const left = Math.max(0, Math.floor((Math.min(a.x, b.x) + 4) * scaleX));
    const top = Math.max(0, Math.floor((Math.min(a.y, b.y) + 4) * scaleY));
    const right = Math.min(canvas.width, Math.ceil((Math.max(a.x, b.x) - 4) * scaleX));
    const bottom = Math.min(canvas.height, Math.ceil((Math.max(a.y, b.y) - 4) * scaleY));
    const width = right - left;
    const height = bottom - top;
    if (width < 40 || height < 40) return null;
    const data = context.getImageData(left, top, width, height).data;
    let ink = 0;
    let total = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const offset = (y * width + x) * 4;
        total += 1;
        if (data[offset + 3] === 0) continue;
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        const saturation = Math.max(r, g, b) - Math.min(r, g, b);
        if (r + g + b < 690 || saturation > 45) {
          ink += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return {
      ink,
      total,
      coverage: ink / Math.max(1, total),
      spanX: ink ? (maxX - minX) / Math.max(1, width) : 0,
      spanY: ink ? (maxY - minY) / Math.max(1, height) : 0,
      pageWidth: size.width,
      pageHeight: size.height,
      loadingVisible: document.querySelector(".canvas-loading")?.classList.contains("is-visible"),
    };
  });
}

export async function waitForCanvasInk(page, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await measureCanvasInk(page);
    if (last && last.loadingVisible === false && last.ink > 400 && last.spanY > 0.12) {
      return last;
    }
    await page.waitForTimeout(100);
  }
  throw new Error(`canvas did not render excerpt content: ${JSON.stringify(last)}`);
}
