/**
 * Locks the drawing tools and Tool Chest while the flow is open: controls stay
 * visible and marked aria-disabled, pointer/keyboard/drag activation is
 * intercepted with a panel notice, and the previous attributes are restored on
 * cleanup.
 */

const TOOL_CONTROL = ".tool-rail [data-tool], .tool-rail [data-tool-group]";
const TOOL_CHEST_CONTROL = ".tool-rail [data-toolchest-btn], .toolchest-panel";
const ALL_CONTROLS = `${TOOL_CONTROL}, .tool-rail [data-toolchest-btn], .toolchest-panel`;

export interface SpaceLinkFlowToolLockCallbacks {
  onToolBlocked: () => void;
  onToolChestBlocked: () => void;
}

function controlFor(event: Event): { element: Element; toolChest: boolean } | null {
  const target = event.target;
  if (!(target instanceof Element)) return null;
  const chest = target.closest(TOOL_CHEST_CONTROL);
  if (chest) return { element: chest, toolChest: true };
  const tool = target.closest(TOOL_CONTROL);
  return tool ? { element: tool, toolChest: false } : null;
}

export function installSpaceLinkFlowToolRailLock(
  callbacks: SpaceLinkFlowToolLockCallbacks,
): () => void {
  const previous = new Map<Element, string | null>();
  for (const node of document.querySelectorAll(ALL_CONTROLS)) {
    previous.set(node, node.getAttribute("aria-disabled"));
    node.setAttribute("aria-disabled", "true");
  }

  const notify = (control: { toolChest: boolean }): void => {
    if (control.toolChest) callbacks.onToolChestBlocked();
    else callbacks.onToolBlocked();
  };
  const blockEvent = (event: Event): void => {
    const control = controlFor(event);
    if (!control) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== "contextmenu" && event.type !== "dragover") notify(control);
  };
  const blockKey = (event: Event): void => {
    if (!(event instanceof KeyboardEvent)) return;
    const control = controlFor(event);
    if (!control) return;
    if (control.toolChest) {
      if (event.key === "Escape" || event.key === "Tab") return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      callbacks.onToolChestBlocked();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    callbacks.onToolBlocked();
  };
  const blockFocus = (event: FocusEvent): void => {
    const control = controlFor(event);
    if (!control?.toolChest) return;
    event.preventDefault();
    event.stopPropagation();
    document.querySelector<HTMLElement>(".space-link-flow-panel")?.focus();
    callbacks.onToolChestBlocked();
  };

  const eventTypes = [
    "pointerdown",
    "click",
    "contextmenu",
    "dragstart",
    "dragover",
    "drop",
    "input",
    "change",
  ];
  for (const type of eventTypes) window.addEventListener(type, blockEvent, true);
  window.addEventListener("keydown", blockKey, true);
  window.addEventListener("focusin", blockFocus, true);
  return () => {
    for (const type of eventTypes) window.removeEventListener(type, blockEvent, true);
    window.removeEventListener("keydown", blockKey, true);
    window.removeEventListener("focusin", blockFocus, true);
    for (const [node, value] of previous) {
      if (value === null) node.removeAttribute("aria-disabled");
      else node.setAttribute("aria-disabled", value);
    }
  };
}
