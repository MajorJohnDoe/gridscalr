import { onLocalLibraryChange } from "../io/localLibrary";

/**
 * Keeps a mounted docked Tool Chest panel in sync with the local library.
 * One subscription exists per host; re-renders reuse it, and removal of the
 * panel or host releases it. The subscription is only armed while the panel is
 * mounted so hidden or detached hosts never re-render.
 */

interface ActivePanel {
  stop(): void;
}

const activePanels = new Map<HTMLElement, ActivePanel>();

function hasMountedPanel(host: HTMLElement): boolean {
  for (const child of host.children) {
    if (child.classList.contains("toolchest-panel")) return true;
  }
  return false;
}

function release(host: HTMLElement): void {
  const entry = activePanels.get(host);
  if (!entry) return;
  activePanels.delete(host);
  entry.stop();
}

export function ensureToolChestPanelRefresh(
  host: HTMLElement,
  render: (host: HTMLElement) => void,
): void {
  if (activePanels.has(host)) return;
  if (!host.isConnected) return;
  let unsubscribe: (() => void) | null = null;
  let observer: MutationObserver | null = null;
  const alive = (): boolean => {
    if (host.isConnected && hasMountedPanel(host)) return true;
    release(host);
    return false;
  };
  activePanels.set(host, {
    stop: () => {
      unsubscribe?.();
      unsubscribe = null;
      observer?.disconnect();
      observer = null;
    },
  });
  unsubscribe = onLocalLibraryChange(() => {
    if (alive()) render(host);
  });
  if (typeof MutationObserver !== "undefined") {
    observer = new MutationObserver(() => {
      alive();
    });
    observer.observe(host, { childList: true });
    if (host.parentNode) observer.observe(host.parentNode, { childList: true });
  }
  for (const other of [...activePanels.keys()]) {
    if (other !== host && (!other.isConnected || !hasMountedPanel(other))) release(other);
  }
}
