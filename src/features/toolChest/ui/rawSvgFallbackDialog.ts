import { t, type MessageKey } from "../../../i18n";
import { formatBytes } from "../../../io/platform";
import { openDlg, v5Check, v5Stack, v5TableHead } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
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
  const body = v5Stack("toolchest-raw-dialog");
  body.append(el("p", "d-copy", t("toolChest.rawSvg.confirmIntro")));

  const table = el("table", "d-table toolchest-raw-file-table");
  table.setAttribute("aria-label", t("toolChest.rawSvg.confirmFilesLabel"));
  const thead = el("thead");
  thead.append(
    v5TableHead([
      t("toolChest.rawSvg.confirmFileHeader"),
      t("toolChest.rawSvg.confirmSizeHeader"),
      t("toolChest.rawSvg.confirmResultHeader"),
    ]),
  );
  const tbody = el("tbody");
  const fileRow = el("tr", "toolchest-raw-file-item");
  const nameCell = el("td");
  const nameMain = el("span", "cell-main");
  const fileIcon = el("span");
  fileIcon.setAttribute("aria-hidden", "true");
  fileIcon.innerHTML = icon("file", 14);
  nameMain.append(fileIcon, el("strong", "toolchest-raw-file-name", candidate.name));
  nameCell.append(nameMain);
  const resultCell = el("td");
  resultCell.append(el("span", "d-pill is-warn", t("toolChest.rawSvg.badge")));
  fileRow.append(nameCell, el("td", "num", formatBytes(candidate.bytes.byteLength)), resultCell);
  tbody.append(fileRow);
  table.append(thead, tbody);
  const wrap = el("div", "d-table-wrap");
  wrap.append(table);
  body.append(wrap);

  const facts = el("div", "d-card");
  const factsPad = el("div", "d-card-pad d-stack");
  const warningKeys: MessageKey[] = [
    "toolChest.rawSvg.confirmStored",
    "toolChest.rawSvg.confirmNative",
    "toolChest.rawSvg.confirmPaint",
    "toolChest.rawSvg.confirmRaster",
  ];
  for (const key of warningKeys) factsPad.append(el("p", "d-hint", t(key)));
  facts.append(factsPad);
  body.append(facts);

  let dismissed = false;
  let outcome: SvgToolAddResult | null = null;
  let convertButton: HTMLButtonElement | null = null;
  const consent = v5Check(
    t("toolChest.rawSvg.confirmConsent", { name: candidate.name }),
    false,
    (checked) => {
      if (convertButton) convertButton.disabled = !checked;
    },
    { className: "raw-svg-consent" },
  );
  body.append(consent.element);

  const result = await openDlg({
    title: t("toolChest.rawSvg.confirmTitle"),
    subtitle: t("toolChest.rawSvg.confirmSubtitle", { name: candidate.name }),
    icon: "shapes",
    iconTone: "warn",
    archetype: "standard",
    className: "raw-svg-fallback-dialog",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.rawSvg.confirmAction"), value: "convert", primary: true },
    ],
    onMount: (modal) => {
      convertButton = modal.querySelector<HTMLButtonElement>(
        '.dlg-foot button[data-action="convert"]',
      );
      if (convertButton) convertButton.disabled = !consent.input.checked;
    },
    onClose: () => {
      dismissed = true;
    },
    onValidate: async (value) => {
      if (value !== "convert") return null;
      if (!consent.input.checked) return t("toolChest.rawSvg.confirmConsentRequired");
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
