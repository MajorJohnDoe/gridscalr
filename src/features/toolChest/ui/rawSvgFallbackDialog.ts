import { t, type MessageKey } from "../../../i18n";
import { showModal } from "../../../ui/dialogs";
import { el } from "../../../ui/dom";
import { rawSvgRendererAvailable } from "../../rawSvgRaster";
import type { RawSvgFallbackCandidate } from "../model/rawSvgTool";
import type { ToolChestSource } from "../model/sourceFilter";
import { addRawSvgFilesToSet } from "../rawSvgTools";
import { rawSvgRejectionMessage } from "../svgRejection";
import type { SvgToolAddResult } from "../svgTools";

/**
 * Explicit per-file raw SVG fallback confirmation (ADR 0021, Phase 4). Lists
 * exactly the file being converted, states storage/renderer/paint/limits and
 * raster-PDF/browser behaviour, and runs `svg_inspect_raw`, the native preview
 * render and the single project or library write only after confirmation. A
 * native rejection keeps the dialog open with the localized reason and no
 * partial data; Cancel, Escape or the header close while an inspection/render
 * is pending aborts before any write and stores nothing.
 */

export interface RawSvgFallbackDialogRequest {
  home: ToolChestSource;
  setId: string;
  groupId?: string;
  candidate: RawSvgFallbackCandidate;
}

function disabledRejection(candidate: RawSvgFallbackCandidate): SvgToolAddResult {
  return {
    name: candidate.name,
    status: "rejected",
    code: "rawSvgRendererUnavailable",
    message: rawSvgRejectionMessage("rawSvgRendererUnavailable"),
  };
}

export async function openRawSvgFallbackDialog(
  request: RawSvgFallbackDialogRequest,
): Promise<SvgToolAddResult | null> {
  const { home, setId, groupId, candidate } = request;
  if (!rawSvgRendererAvailable()) return disabledRejection(candidate);
  const body = el("div", "form-stack toolchest-raw-dialog");
  body.append(el("p", "modal-message", t("toolChest.rawSvg.confirmIntro")));
  const files = el("ul", "toolchest-raw-file-list");
  files.setAttribute("aria-label", t("toolChest.rawSvg.confirmFilesLabel"));
  const file = el("li", "toolchest-raw-file-item", candidate.name);
  files.append(file);
  const warnings = el("div", "toolchest-raw-warning-list");
  const warningKeys: MessageKey[] = [
    "toolChest.rawSvg.confirmStored",
    "toolChest.rawSvg.confirmNative",
    "toolChest.rawSvg.confirmPaint",
    "toolChest.rawSvg.confirmRaster",
  ];
  for (const key of warningKeys) warnings.append(el("p", "settings-note", t(key)));
  body.append(files, warnings);

  let dismissed = false;
  let outcome: SvgToolAddResult | null = null;
  const result = await showModal({
    title: t("toolChest.rawSvg.confirmTitle"),
    body,
    wide: true,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.rawSvg.confirmAction"), value: "convert", primary: true },
    ],
    onClose: () => {
      dismissed = true;
    },
    onValidate: async (value) => {
      if (value !== "convert") return null;
      const results = await addRawSvgFilesToSet(home, setId, [candidate], {
        groupId,
        isCancelled: () => dismissed,
      });
      if (dismissed) return null;
      const entry = results[0];
      if (!entry || entry.status === "rejected") {
        return entry?.message ?? rawSvgRejectionMessage("noSets");
      }
      outcome = entry;
      return null;
    },
  });
  return result === "convert" ? outcome : null;
}
