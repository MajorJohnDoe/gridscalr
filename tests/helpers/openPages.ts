import { OpenPagesController, type OpenPagesHost } from "../../src/features/openPages";
import { createProject, defaultDocument } from "../../src/model/layers";
import { store } from "../../src/state/store";
import { withTestPageIds } from "./pages";

/** A project with deterministic `page_1`… IDs and the given page count. */
export function projectWithPages(count: number): ReturnType<typeof createProject> {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", count)));
}

/** The rendered tab buttons, in tab order. */
export function tabElements(mount: HTMLElement): HTMLButtonElement[] {
  return [...mount.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
}

/** The selected tab button, if any. */
export function activeTabElement(mount: HTMLElement): HTMLButtonElement | undefined {
  return tabElements(mount).find((tab) => tab.getAttribute("aria-selected") === "true");
}

/** Page IDs in rendered tab order. */
export function tabIds(mount: HTMLElement): Array<string | undefined> {
  return tabElements(mount).map((tab) => tab.dataset.pageId);
}

/** The page ID of the selected tab, if any. */
export function activeId(mount: HTMLElement): string | undefined {
  return activeTabElement(mount)?.dataset.pageId;
}

export interface MountedOpenPages {
  mount: HTMLElement;
  controller: OpenPagesController;
  visited: number[];
}

let current: OpenPagesController | null = null;

/** Mounts and starts one controller whose page navigation records visits. */
export function mountController(extra: Partial<OpenPagesHost> = {}): MountedOpenPages {
  const mount = document.createElement("div");
  document.body.append(mount);
  const visited: number[] = [];
  const controller = new OpenPagesController({
    mount,
    goToPage: (page) => {
      visited.push(page);
      store.setPage(page);
    },
    ...extra,
  });
  current = controller;
  controller.start();
  return { mount, controller, visited };
}

/** Disposes the mounted controller and removes its DOM, menus and project. */
export function resetOpenPages(): void {
  current?.dispose();
  current = null;
  document.querySelectorAll(".popover").forEach((node) => node.remove());
  store.closeProject();
  document.body.replaceChildren();
}
