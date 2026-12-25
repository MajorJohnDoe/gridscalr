import {
  attachTakeoffWorkspace,
  type TakeoffWorkspaceController,
} from "../features/takeoffWorkspace";
import type { ShellRefs } from "../ui/shell";

/**
 * Keeps App.ts to lifecycle only: attaches the workspace controller to the
 * shell's top-level host and toggles the drawing-workspace class while open.
 */

let active: TakeoffWorkspaceController | null = null;

export function attach(refs: Pick<ShellRefs, "root" | "takeoffWorkspaceHost">): void {
  active?.dispose();
  active = attachTakeoffWorkspace({
    host: refs.takeoffWorkspaceHost,
    onOpenChange: (open) => {
      refs.root.classList.toggle("is-takeoff-workspace", open);
    },
  });
}

export function dispose(): void {
  active?.dispose();
  active = null;
}
