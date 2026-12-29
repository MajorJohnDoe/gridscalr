/**
 * Locks the tool rail while the flow is open: controls stay focusable and are
 * marked aria-disabled, pointer/keyboard activation is intercepted with a
 * panel notice, and the previous attributes are restored on cleanup.
 */

const TOOL_CONTROL = ".tool-rail [data-tool], .tool-rail [data-tool-group]";

function toolControl(event: Event): Element | null {
  const target = event.target;
  return target instanceof Element ? target.closest(TOOL_CONTROL) : null;
}

export function installSpaceLinkFlowToolRailLock(onBlocked: () => void): () => void {
  const previous = new Map<Element, string | null>();
  for (const node of document.querySelectorAll(TOOL_CONTROL)) {
    previous.set(node, node.getAttribute("aria-disabled"));
    node.setAttribute("aria-disabled", "true");
  }

  const blockPointer = (event: Event): void => {
    if (!toolControl(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    onBlocked();
  };
  const blockClick = (event: Event): void => {
    if (!toolControl(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    onBlocked();
  };
  const blockMenu = (event: Event): void => {
    if (!toolControl(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const blockKey = (event: Event): void => {
    if (!(event instanceof KeyboardEvent)) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    if (!toolControl(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    onBlocked();
  };

  window.addEventListener("pointerdown", blockPointer, true);
  window.addEventListener("click", blockClick, true);
  window.addEventListener("contextmenu", blockMenu, true);
  window.addEventListener("keydown", blockKey, true);
  return () => {
    window.removeEventListener("pointerdown", blockPointer, true);
    window.removeEventListener("click", blockClick, true);
    window.removeEventListener("contextmenu", blockMenu, true);
    window.removeEventListener("keydown", blockKey, true);
    for (const [node, value] of previous) {
      if (value === null) node.removeAttribute("aria-disabled");
      else node.setAttribute("aria-disabled", value);
    }
  };
}
