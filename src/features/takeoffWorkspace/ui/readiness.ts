import { t } from "../../../i18n";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { TakeoffWorkspaceReadiness } from "../model/readiness";
/** Derived status strip above the workspace views. */
export interface ReadinessStripCallbacks {
  onMissingSpace: () => void;
  onMissingArea: () => void;
  onRoomNames: () => void;
  onPageScale: () => void;
}
export interface ReadinessStrip {
  element: HTMLElement;
  render: (readiness: TakeoffWorkspaceReadiness | null, definitions: boolean) => void;
  dispose: () => void;
}
function labelNode(iconName: string) {
  const root = el("span", "readiness-label");
  root.innerHTML = icon(iconName, 13);
  const text = el("span", "", "");
  root.append(text);
  return { root, text };
}
function pillNode(id: string, readiness: string, onClick: () => void): HTMLButtonElement {
  const button = el("button", "readiness-pill") as HTMLButtonElement;
  button.type = "button";
  button.id = id;
  button.dataset.readiness = readiness;
  button.addEventListener("click", onClick);
  return button;
}
function applyPill(
  button: HTMLButtonElement,
  tone: "is-warn" | "is-success" | "is-neutral",
  iconName: string,
  text: string,
): void {
  button.className = `readiness-pill ${tone}`;
  button.innerHTML = icon(iconName, 12);
  button.append(el("span", "", text));
  button.setAttribute("aria-label", text);
}
export function createReadinessStrip(callbacks: ReadinessStripCallbacks): ReadinessStrip {
  const element = el("div", "tws-readiness");
  element.id = "tws-readiness";
  element.setAttribute("role", "group");
  const primaryLabel = labelNode("layers");
  const missingSpace = pillNode(
    "tws-readiness-missing-space",
    "missing-space",
    callbacks.onMissingSpace,
  );
  const missingArea = pillNode(
    "tws-readiness-missing-area",
    "missing-area",
    callbacks.onMissingArea,
  );
  const pageScale = pillNode("tws-readiness-page-scale", "scale", callbacks.onPageScale);
  const roomNames = pillNode("tws-readiness-room-names", "missing-names", callbacks.onRoomNames);
  const primaryNote = el("span", "readiness-note", "");
  const primaryNodes = [
    primaryLabel.root,
    missingSpace,
    missingArea,
    pageScale,
    roomNames,
    el("span", "readiness-spacer"),
    primaryNote,
  ];
  const definitionsLabel = labelNode("settings");
  const definitionsCopy = el("span", "defs-strip-copy", "");
  const definitionsNote = el("span", "readiness-note", "");
  const definitionsNodes = [
    definitionsLabel.root,
    definitionsCopy,
    el("span", "readiness-spacer"),
    definitionsNote,
  ];
  let mode: "primary" | "definitions" | null = null;
  const render = (
    readiness: TakeoffWorkspaceReadiness | null,
    definitionsActive: boolean,
  ): void => {
    if (!readiness) {
      clear(element);
      mode = null;
      return;
    }
    const next = definitionsActive ? "definitions" : "primary";
    if (mode !== next) {
      clear(element);
      element.append(...(definitionsActive ? definitionsNodes : primaryNodes));
      mode = next;
    }
    element.setAttribute(
      "aria-label",
      t(definitionsActive ? "takeoffWorkspace.tab.definitions" : "takeoffWorkspace.readiness.aria"),
    );
    if (definitionsActive) {
      definitionsLabel.text.textContent = t("takeoffWorkspace.tab.definitions");
      definitionsCopy.textContent = t("takeoffWorkspace.definitions.railNote");
      definitionsNote.textContent = t("takeoffWorkspace.definitions.schemaNote");
      return;
    }
    primaryLabel.text.textContent = t("takeoffWorkspace.readiness.label");
    primaryNote.textContent = t("takeoffWorkspace.readiness.note");
    const areas = readiness.areasMissingSpace.count;
    applyPill(
      missingSpace,
      areas > 0 ? "is-warn" : "is-success",
      areas > 0 ? "warning" : "check",
      areas > 0
        ? t("takeoffWorkspace.readiness.missingSpaceCount", { count: areas })
        : t("takeoffWorkspace.readiness.missingSpaceNone"),
    );
    const rooms = readiness.roomsMissingArea.count;
    applyPill(
      missingArea,
      rooms > 0 ? "is-warn" : "is-success",
      rooms > 0 ? "warning" : "check",
      rooms > 0
        ? t("takeoffWorkspace.readiness.missingAreaCount", { count: rooms })
        : t("takeoffWorkspace.readiness.missingAreaNone"),
    );
    const pages = readiness.pageScale.count;
    applyPill(
      pageScale,
      pages > 0 ? "is-warn" : "is-success",
      pages > 0 ? "warning" : "check",
      pages > 0
        ? t("takeoffWorkspace.readiness.pageScaleCount", { count: pages })
        : t("takeoffWorkspace.readiness.pageScaleNone"),
    );
    const names = readiness.roomNamesMissingSpace.count;
    applyPill(
      roomNames,
      names > 0 ? "is-neutral" : "is-success",
      names > 0 ? "info" : "check",
      names > 0
        ? t("takeoffWorkspace.readiness.roomNamesCount", { count: names })
        : t("takeoffWorkspace.readiness.roomNamesNone"),
    );
  };
  return {
    element,
    render,
    dispose: () => {
      clear(element);
      mode = null;
    },
  };
}
