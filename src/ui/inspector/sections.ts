import { el } from "../dom";
import { icon } from "../icons";

/**
 * Collapsible inspector groups (issue #503). The open/closed state is session
 * state kept in this module so rebuilding the panel (every store change)
 * does not spring every group open again.
 */
const openByDefault = new Map<string, boolean>();

export interface InspectorGroupOptions {
  id: string;
  title: string;
  summary?: string;
  defaultOpen: boolean;
}

/** Append a group to `parent` and return its body element. */
export function inspectorGroup(parent: HTMLElement, options: InspectorGroupOptions): HTMLElement {
  const open = openByDefault.get(options.id) ?? options.defaultOpen;
  const group = el("section", "inspector-group");
  group.dataset.group = options.id;
  const bodyId = `inspector-group-${options.id}`;
  const head = el("button", "inspector-group-head");
  head.type = "button";
  head.setAttribute("aria-expanded", String(open));
  head.setAttribute("aria-controls", bodyId);
  head.dataset.groupToggle = options.id;
  // Disclosure controls stay operable in a view-only session (issue #503
  // review): inspector.ts exempts marked buttons from its blanket disable.
  head.setAttribute("data-inspector-disclosure", "");
  const chevron = el("span", "inspector-group-chevron");
  chevron.innerHTML = icon(open ? "chevronDown" : "chevronRight", 13);
  head.append(el("span", "inspector-group-title", options.title));
  if (options.summary) {
    head.append(el("span", "inspector-group-summary", options.summary));
  }
  head.append(chevron);
  const body = el("div", "inspector-group-body");
  body.id = bodyId;
  if (!open) body.setAttribute("hidden", "");
  head.addEventListener("click", () => {
    const opening = body.hasAttribute("hidden");
    body.toggleAttribute("hidden", !opening);
    head.setAttribute("aria-expanded", String(opening));
    chevron.innerHTML = icon(opening ? "chevronDown" : "chevronRight", 13);
    openByDefault.set(options.id, opening);
  });
  group.append(head, body);
  parent.append(group);
  return body;
}

/** One muted hint line replacing a former explanatory paragraph. */
export function inspectorHint(text: string): HTMLElement {
  return el("div", "inspector-hint", text);
}
