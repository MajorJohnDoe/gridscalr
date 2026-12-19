/**
 * Non-blocking status notices for raw SVG render failures. Installed once at
 * app startup; the controller stays UI-free and tests can subscribe directly.
 */

import { toast } from "../../ui/toast";
import { rawSvgRasterController } from "./controller";
import { rawSvgFailureReason } from "./messages";

export function installRawSvgRasterNotices(): () => void {
  return rawSvgRasterController.subscribeNotices((notice) => {
    const kind = notice.failure.code === "svgRenderTimeout" ? "warning" : "error";
    toast(rawSvgFailureReason(notice.failure), kind);
  });
}
