import { registerTransientOverlay } from "../features/transientOverlay";
import { el } from "./dom";
import { icon } from "./icons";

/** The one open popover; a new menu closes the previous one through its host. */
let activeClose: (() => void) | null = null;

export interface PopoverItem {
  label?: string;
  icon?: string;
  action?: () => void;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  /** Renders a check mark and the pressed state for a toggle item. */
  checked?: boolean;
  /** Nested menu opened to the side of the parent item. */
  children?: PopoverItem[];
  /** Extra class on the item button, for feature-scoped styling and tests. */
  className?: string;
  /** Native tooltip on the item button. */
  title?: string;
}

function buildPopover(items: PopoverItem[]): HTMLElement {
  const popover = el("div", "popover");
  for (const item of items) {
    if (item.separator) {
      popover.append(el("div", "popover-separator"));
      continue;
    }
    const btn = el(
      "button",
      `popover-item${item.danger ? " is-danger" : ""}${item.className ? ` ${item.className}` : ""}`,
    );
    btn.type = "button";
    btn.disabled = item.disabled ?? false;
    if (item.title) btn.title = item.title;
    if (item.checked !== undefined) btn.setAttribute("aria-pressed", String(item.checked));
    if (item.icon) btn.innerHTML = icon(item.icon, 14);
    btn.append(el("span", "", item.label ?? ""));
    if (item.checked) {
      const mark = el("span", "popover-check");
      mark.innerHTML = icon("check", 13);
      btn.append(mark);
    }

    if (item.children?.length) {
      const submenu = buildPopover(item.children);
      submenu.classList.add("popover-submenu");
      submenu.hidden = true;
      btn.classList.add("has-children");
      btn.setAttribute("aria-haspopup", "menu");
      btn.setAttribute("aria-expanded", "false");
      const caret = el("span", "popover-caret");
      caret.innerHTML = icon("chevronRight", 12);
      btn.append(caret);
      btn.addEventListener("click", (event) => {
        // Keep the parent menu open; only the nested menu toggles.
        event.stopPropagation();
        if (!btn.disabled) toggleSubmenu(btn, submenu);
      });
      const row = el("div", "popover-row");
      row.append(btn, submenu);
      popover.append(row);
      continue;
    }

    btn.addEventListener("click", () => {
      popover.remove();
      item.action?.();
    });
    popover.append(btn);
  }
  return popover;
}

function toggleSubmenu(parent: HTMLElement, submenu: HTMLElement): void {
  const open = !submenu.hidden;
  submenu.hidden = open;
  parent.setAttribute("aria-expanded", String(!open));
  if (open) return;
  const rect = parent.getBoundingClientRect();
  const width = submenu.offsetWidth;
  const height = submenu.offsetHeight;
  let left = rect.right - 4;
  if (left + width > window.innerWidth - 8) left = rect.left - width + 4;
  let top = rect.top - 4;
  if (top + height > window.innerHeight - 8) top = window.innerHeight - height - 8;
  submenu.style.left = `${Math.max(8, left)}px`;
  submenu.style.top = `${Math.max(8, top)}px`;
}

function visibleMenuItems(root: HTMLElement): HTMLButtonElement[] {
  return [...root.querySelectorAll<HTMLButtonElement>(".popover-item:not(:disabled)")].filter(
    (button) => {
      // A nested menu keeps its items in the DOM while it is closed.
      let node: HTMLElement | null = button.parentElement;
      while (node && node !== root) {
        if (node.hidden) return false;
        node = node.parentElement;
      }
      return true;
    },
  );
}

function focusItem(items: readonly HTMLButtonElement[], index: number): void {
  if (!items.length) return;
  const clamped = (index + items.length) % items.length;
  items[clamped].focus({ preventScroll: true });
}

/** Arrow, Home/End and submenu keys for an open menu. */
function handleMenuKeys(popover: HTMLElement, event: KeyboardEvent): void {
  if (event.key === "Tab") return;
  const items = visibleMenuItems(popover);
  if (!items.length) return;
  const current =
    document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
  const index = current ? items.indexOf(current) : -1;
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault();
      focusItem(items, index + 1);
      return;
    case "ArrowUp":
      event.preventDefault();
      focusItem(items, index < 0 ? items.length - 1 : index - 1);
      return;
    case "Home":
      event.preventDefault();
      focusItem(items, 0);
      return;
    case "End":
      event.preventDefault();
      focusItem(items, items.length - 1);
      return;
    case "ArrowRight": {
      const submenu = current?.parentElement?.querySelector<HTMLElement>(".popover-submenu");
      if (!current || !submenu) return;
      event.preventDefault();
      if (submenu.hidden) toggleSubmenu(current, submenu);
      focusItem(visibleMenuItems(submenu), 0);
      return;
    }
    case "ArrowLeft": {
      const submenu = current?.closest<HTMLElement>(".popover-submenu");
      const parent = submenu?.parentElement?.querySelector<HTMLButtonElement>(".popover-item");
      if (!submenu || !parent) return;
      event.preventDefault();
      submenu.hidden = true;
      parent.setAttribute("aria-expanded", "false");
      parent.focus({ preventScroll: true });
      return;
    }
    default:
      return;
  }
}

function mountPopover(popover: HTMLElement, left: number, top: number): void {
  activeClose?.();
  const previousFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  document.body.append(popover);
  const width = popover.offsetWidth;
  const height = popover.offsetHeight;
  if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8;
  if (top + height > window.innerHeight - 8) top = window.innerHeight - height - 8;
  popover.style.left = `${Math.max(8, left)}px`;
  popover.style.top = `${Math.max(8, top)}px`;

  let closed = false;
  let armTimer = 0;
  const onMouseDown = (event: MouseEvent) => {
    if (popover.contains(event.target as Node)) return;
    close();
  };
  const restoreFocus = () => {
    if (!previousFocus?.isConnected) return;
    // An action may have opened a dialog that has already taken focus.
    if (document.activeElement && document.activeElement !== document.body) return;
    previousFocus.focus({ preventScroll: true });
  };
  let registration: ReturnType<typeof registerTransientOverlay> | null = null;
  const close = () => {
    if (closed) return;
    closed = true;
    if (armTimer) window.clearTimeout(armTimer);
    document.removeEventListener("mousedown", onMouseDown);
    registration?.unregister();
    registration = null;
    if (activeClose === close) activeClose = null;
    popover.remove();
    // Let a chosen action mount its dialog before deciding where focus belongs.
    window.setTimeout(restoreFocus, 0);
  };
  // A mouse click is armed on the next turn so the click that opened the
  // popover does not close it again; Escape goes through the registry.
  registration = registerTransientOverlay(popover, close);
  activeClose = close;
  popover.addEventListener("click", close);
  popover.addEventListener("keydown", (event) => handleMenuKeys(popover, event));
  // The menu is keyboard operable as soon as it opens; the first item owns focus
  // so arrow keys and Enter work without an extra Tab.
  focusItem(visibleMenuItems(popover), 0);
  armTimer = window.setTimeout(() => {
    if (!closed) document.addEventListener("mousedown", onMouseDown);
  }, 0);
}

function anchoredPosition(
  anchor: HTMLElement,
  popover: HTMLElement,
): { left: number; top: number } {
  const rect = anchor.getBoundingClientRect();
  const width = popover.offsetWidth;
  const height = popover.offsetHeight;
  let left = rect.left;
  let top = rect.bottom + 5;
  if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8;
  if (top + height > window.innerHeight - 8) top = rect.top - height - 5;
  return { left, top };
}

export function showPopover(anchor: HTMLElement, items: PopoverItem[]): void {
  const popover = buildPopover(items);
  document.body.append(popover);
  const { left, top } = anchoredPosition(anchor, popover);
  popover.remove();
  mountPopover(popover, left, top);
}

/**
 * Shows arbitrary content in the shared popover shell. Positioning, outside
 * click and Escape handling stay in one place; the caller owns the content.
 */
export function showContentPopover(
  anchor: HTMLElement,
  content: HTMLElement,
  className = "",
): void {
  const popover = el("div", className ? `popover ${className}` : "popover");
  popover.append(content);
  document.body.append(popover);
  const { left, top } = anchoredPosition(anchor, popover);
  popover.remove();
  mountPopover(popover, left, top);
}

export function showPopoverAt(x: number, y: number, items: PopoverItem[]): void {
  mountPopover(buildPopover(items), x + 2, y + 2);
}
