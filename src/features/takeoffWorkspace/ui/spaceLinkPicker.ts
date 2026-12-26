import { t, type MessageKey } from "../../../i18n";
import type { Project, SpaceKind } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  takeoffRowSpaceLinkControl,
  takeoffRowSpaceLinkOptions,
  type TakeoffSpaceLinkOption,
} from "../model/underlagSpaceLink";
import type {
  TakeoffRowSpaceLinkReason,
  TakeoffRowSpaceLinkResolution,
  TakeoffRowUnderlag,
} from "../model/underlagTypes";

/**
 * Radens underlag space-link picker. Visibility and disabled reasons come from
 * the pure L4a3 control projection; the picker only renders options and
 * forwards the chosen stable space id (or null for unlink) to the host.
 */

export interface SpaceLinkPickerState {
  project: Project | null | undefined;
  source: TakeoffRowUnderlag["source"];
  link: TakeoffRowSpaceLinkResolution;
  rowId: string;
  readOnly?: boolean;
  reasonId?: string;
  onChoose?: (rowId: string, targetSpaceId: string | null) => void;
}

const REASON_KEYS: Record<TakeoffRowSpaceLinkReason, MessageKey> = {
  grouped: "takeoffWorkspace.inspector.spaceLink.reason.grouped",
  nonMeasurement: "takeoffWorkspace.inspector.spaceLink.reason.nonMeasurement",
  nonArea: "spaces.problem.notArea",
  locked: "spaces.problem.locked",
  hidden: "takeoffWorkspace.inspector.spaceLink.reason.hidden",
  missing: "takeoffWorkspace.inspector.spaceLink.reason.missing",
  other: "takeoffWorkspace.inspector.spaceLink.reason.other",
};

const KIND_ICONS: Record<SpaceKind, string> = {
  building: "layout",
  floor: "layers",
  room: "area",
  zone: "shapes",
};

const cleanups = new WeakMap<HTMLElement, () => void>();
let pickerSequence = 0;

export function disposeSpaceLinkPicker(container: HTMLElement): void {
  const cleanup = cleanups.get(container);
  if (!cleanup) return;
  cleanups.delete(container);
  cleanup();
}

function optionLabel(option: TakeoffSpaceLinkOption): string {
  const name = option.name.trim();
  const base = name || option.number || option.spaceId;
  return name && option.number && option.number !== name ? `${name} · ${option.number}` : base;
}

function optionContext(option: TakeoffSpaceLinkOption): string {
  const parts = [t(`fields.spaceKind.${option.kind}` as MessageKey)];
  if (option.path.length) parts.push(option.path.join(" / "));
  if (option.floor) {
    parts.push(t("takeoffWorkspace.inspector.spaceLink.floor", { floor: option.floor }));
  }
  return parts.join(" · ");
}

function optionTexts(options: readonly TakeoffSpaceLinkOption[]) {
  const base = options.map((option) => ({
    label: optionLabel(option),
    context: optionContext(option),
  }));
  const counts = new Map<string, number>();
  for (const entry of base) {
    const key = `${entry.label}\u0000${entry.context}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return options.map((option, index) => {
    const entry = base[index];
    const duplicate = (counts.get(`${entry.label}\u0000${entry.context}`) ?? 0) > 1;
    return {
      label: entry.label,
      context: duplicate
        ? [entry.context, option.spaceId].filter(Boolean).join(" · ")
        : entry.context,
    };
  });
}

function reasonSpan(text: string, id: string): HTMLElement {
  const span = el("span", "tws-space-link-reason", text);
  span.id = id;
  return span;
}

function pickerToggle(linked: boolean): HTMLButtonElement {
  const toggle = el("button", "d-btn is-small tws-space-link-toggle") as HTMLButtonElement;
  toggle.type = "button";
  toggle.dataset.spaceLinkToggle = "true";
  toggle.setAttribute("aria-haspopup", "true");
  toggle.setAttribute("aria-expanded", "false");
  const mark = el("span", "tws-space-link-toggle-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon("layout", 14);
  toggle.append(
    mark,
    el(
      "span",
      "tws-space-link-toggle-label",
      t(
        linked
          ? "takeoffWorkspace.inspector.spaceLink.change"
          : "takeoffWorkspace.inspector.spaceLink.link",
      ),
    ),
  );
  return toggle;
}

function renderOption(
  option: TakeoffSpaceLinkOption,
  label: string,
  context: string,
  onChoose: (targetSpaceId: string | null) => void,
): HTMLButtonElement {
  const button = el("button", "pick-item tws-space-link-option") as HTMLButtonElement;
  button.type = "button";
  button.dataset.spaceLinkSpaceId = option.spaceId;
  button.setAttribute("aria-current", option.current ? "true" : "false");
  const main = el("span", "pick-main tws-space-link-option-main");
  const mark = el("span", "tws-space-link-option-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(KIND_ICONS[option.kind], 14);
  const text = el("span", "tws-space-link-option-text");
  text.append(
    el("span", "tws-space-link-option-label", label),
    el("span", "tws-space-link-option-context", context),
  );
  main.append(mark, text);
  button.append(main);
  if (option.current) {
    button.append(
      el(
        "span",
        "pick-meta tws-space-link-current",
        t("takeoffWorkspace.inspector.spaceLink.current"),
      ),
    );
  }
  button.addEventListener("click", () => onChoose(option.spaceId));
  return button;
}

function renderUnlink(onChoose: (targetSpaceId: string | null) => void): HTMLButtonElement {
  const button = el("button", "pick-item tws-space-link-option is-unlink") as HTMLButtonElement;
  button.type = "button";
  button.dataset.spaceLinkUnlink = "true";
  const main = el("span", "pick-main tws-space-link-option-main");
  const mark = el("span", "tws-space-link-option-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon("warning", 14);
  main.append(
    mark,
    el("span", "tws-space-link-option-label", t("takeoffWorkspace.inspector.spaceLink.unlink")),
  );
  button.append(main);
  button.addEventListener("click", () => onChoose(null));
  return button;
}

export function renderSpaceLinkPicker(container: HTMLElement, state: SpaceLinkPickerState): void {
  disposeSpaceLinkPicker(container);
  const control = takeoffRowSpaceLinkControl(state.source, state.link);
  if (!control.visible) return;
  const seq = ++pickerSequence;
  const wrap = el("div", "insp-picker-wrap tws-space-link-picker");
  const toggle = pickerToggle(Boolean(state.link.spaceId));

  if (state.readOnly) {
    toggle.disabled = true;
    toggle.title = t("viewOnly.disabled");
    if (state.reasonId) {
      toggle.setAttribute("aria-describedby", state.reasonId);
      wrap.append(toggle);
    } else {
      const reasonId = `tws-space-link-reason-${seq}`;
      toggle.setAttribute("aria-describedby", reasonId);
      wrap.append(toggle, reasonSpan(t("viewOnly.disabled"), reasonId));
    }
    container.append(wrap);
    return;
  }
  if (!control.enabled) {
    const reasonId = `tws-space-link-reason-${seq}`;
    const text = t(REASON_KEYS[control.reason]);
    toggle.disabled = true;
    toggle.title = text;
    toggle.setAttribute("aria-describedby", reasonId);
    wrap.append(toggle, reasonSpan(text, reasonId));
    container.append(wrap);
    return;
  }

  const options = takeoffRowSpaceLinkOptions(state.project, state.link.spaceId);
  const texts = optionTexts(options);
  const menu = el("div", "d-picker tws-space-link-menu");
  menu.id = `tws-space-link-menu-${seq}`;
  menu.setAttribute("role", "group");
  menu.setAttribute("aria-label", t("takeoffWorkspace.inspector.spaceLink.title"));
  menu.hidden = true;
  menu.append(el("div", "pick-title", t("takeoffWorkspace.inspector.spaceLink.title")));
  toggle.setAttribute("aria-controls", menu.id);

  let open = false;
  let documentCleanup: (() => void) | null = null;
  const cleanup = (): void => {
    if (documentCleanup) {
      documentCleanup();
      documentCleanup = null;
    }
    open = false;
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (cleanups.get(container) === cleanup) cleanups.delete(container);
  };
  const choices: HTMLButtonElement[] = [];
  const choose = (targetSpaceId: string | null): void => {
    const hadFocusInside = wrap.contains(document.activeElement);
    cleanup();
    state.onChoose?.(state.rowId, targetSpaceId);
    if (!hadFocusInside) return;
    if (toggle.isConnected && !toggle.disabled) {
      toggle.focus({ preventScroll: true });
      return;
    }
    const next = container.querySelector<HTMLButtonElement>("[data-space-link-toggle]");
    if (next && !next.disabled) next.focus({ preventScroll: true });
  };

  if (!options.length) {
    menu.append(el("p", "tws-space-link-empty", t("takeoffWorkspace.inspector.spaceLink.empty")));
  }
  for (let index = 0; index < options.length; index += 1) {
    const button = renderOption(options[index], texts[index].label, texts[index].context, choose);
    choices.push(button);
    menu.append(button);
  }
  if (state.link.spaceId !== null) {
    const unlink = renderUnlink(choose);
    choices.push(unlink);
    menu.append(unlink);
  }

  const onDocPointer = (event: PointerEvent): void => {
    if (!open) return;
    if (!wrap.contains(event.target as Node)) cleanup();
  };
  const onDocKey = (event: KeyboardEvent): void => {
    if (!open || event.key !== "Escape") return;
    event.preventDefault();
    cleanup();
    if (toggle.isConnected) toggle.focus({ preventScroll: true });
  };
  const openMenu = (): void => {
    if (open || toggle.disabled) return;
    if (!menu.isConnected) return;
    open = true;
    menu.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", onDocPointer, true);
    document.addEventListener("keydown", onDocKey);
    documentCleanup = () => {
      document.removeEventListener("pointerdown", onDocPointer, true);
      document.removeEventListener("keydown", onDocKey);
    };
    cleanups.set(container, cleanup);
    const target =
      choices.find((choice) => choice.getAttribute("aria-current") === "true") ?? choices[0];
    target?.focus({ preventScroll: true });
  };
  toggle.addEventListener("click", () => {
    if (open) cleanup();
    else openMenu();
  });
  menu.addEventListener("keydown", (event) => {
    if (!choices.length) return;
    const key = event.key;
    if (key !== "ArrowDown" && key !== "ArrowUp" && key !== "Home" && key !== "End") return;
    event.preventDefault();
    const activeIndex = choices.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      key === "Home"
        ? 0
        : key === "End"
          ? choices.length - 1
          : key === "ArrowDown"
            ? activeIndex < 0
              ? 0
              : (activeIndex + 1) % choices.length
            : activeIndex < 0
              ? choices.length - 1
              : (activeIndex - 1 + choices.length) % choices.length;
    choices[next].focus({ preventScroll: true });
  });

  wrap.append(toggle, menu);
  container.append(wrap);
}
