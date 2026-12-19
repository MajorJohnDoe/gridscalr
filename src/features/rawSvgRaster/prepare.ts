/**
 * PNG view-export preparation: awaits every visible raw SVG item's display
 * bucket (quantized by the current zoom/DPR and intrinsic aspect) inside the
 * visible viewport and fails explicitly if one cannot be produced or is no
 * longer cached as a bitmap, never exporting a placeholder or black rectangle.
 */

import type { Bounds } from "../../model/geometry";
import type { Project } from "../../model/types";
import { displayRasterTarget } from "./model";
import { collectVisibleRawSvgItems } from "./items";
import { planRawSvgRenderGroups, renderRawSvgGroups } from "./groups";
import { rawSvgRasterController } from "./controller";
import { rawSvgExportFailureMessage, type RawSvgExportFailure } from "./messages";

export interface RawSvgPageView {
  zoom: number;
  dpr: number;
  /** Page-space viewport bounds used for the same culling as the canvas draw. */
  visible?: Bounds;
}

export async function prepareRawSvgPageRasters(
  project: Project | null,
  pageId: string | null,
  view: RawSvgPageView,
  controller: Pick<typeof rawSvgRasterController, "renderRaster" | "peek"> = rawSvgRasterController,
): Promise<void> {
  if (!project || !pageId) return;
  const items = collectVisibleRawSvgItems(project, {
    pageIds: new Set([pageId]),
    visible: view.visible,
  });
  if (!items.length) return;
  const plan = planRawSvgRenderGroups(items, (entry, source) =>
    displayRasterTarget({
      widthPt: entry.widthPt,
      heightPt: entry.heightPt,
      zoom: view.zoom,
      dpr: view.dpr,
      intrinsicWidth: source.width,
      intrinsicHeight: source.height,
    }),
  );
  const { rendered, failures: renderFailures } = await renderRawSvgGroups(plan.groups, controller);
  const failures: RawSvgExportFailure[] = [...plan.failures, ...renderFailures];
  for (const { group, outcome } of rendered) {
    if (!outcome.ok) continue;
    const cached = controller.peek(group.key);
    if (!outcome.entry.bitmap || !cached?.bitmap) {
      const detail = outcome.entry.bitmap ? "cache" : "decode";
      for (const name of group.names) {
        failures.push({ name, code: "svgRenderFailed", detail });
      }
    }
  }
  if (failures.length) throw new Error(rawSvgExportFailureMessage(failures));
}
