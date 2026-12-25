/** Ctrl/Cmd+Alt shortcuts that open a project window. */
export interface AltShortcutActions {
  openWorkspace?: () => void;
  openQuantities: () => void;
  openSpaces: () => void;
  toggleToolChest?: () => void;
}

export function altShortcut(event: KeyboardEvent, actions: AltShortcutActions): boolean {
  if (!event.altKey) return false;
  if (event.code === "KeyW") {
    event.preventDefault();
    actions.openWorkspace?.();
    return true;
  }
  if (event.code === "KeyQ") {
    event.preventDefault();
    actions.openQuantities();
    return true;
  }
  if (event.code === "KeyR") {
    event.preventDefault();
    actions.openSpaces();
    return true;
  }
  if (event.code === "KeyT") {
    event.preventDefault();
    actions.toggleToolChest?.();
    return true;
  }
  return false;
}
