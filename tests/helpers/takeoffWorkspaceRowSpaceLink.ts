import { vi } from "vitest";
import type { MarkupItem, Project } from "../../src/model/types";
import { store } from "../../src/state/store";
import {
  MEASUREMENT_COLUMNS,
  SPACE_COLUMNS,
  cleanupInspectorTest,
  inspectorQuery,
  measurementProject,
  scheduleView,
} from "./takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  area,
  mountWorkspace,
  room,
  type MountedWorkspace,
} from "./takeoffWorkspace";

type GeometryProperty = "clientHeight" | "scrollTop" | "scrollLeft";

export function openSpaceProject(id: string) {
  const project = measurementProject(id);
  const ground = room(project, "space_ground", "Ground", { kind: "building" });
  const kitchen = room(project, "space_kitchen", "Kitchen", { parentId: ground.id });
  const hall = room(project, "space_hall", "Hall", {
    parentId: ground.id,
    floor: "1",
    number: "102",
  });
  const item = area(project, "item_slab", { label: "Slab" });
  addScheduleEntry(project, "sched_measure", "Measurements", "measurements", {
    columns: MEASUREMENT_COLUMNS,
  });
  addScheduleEntry(project, "sched_rooms", "Rooms", "spaces", { columns: SPACE_COLUMNS });
  return { project, ground, kitchen, hall, item };
}

export interface SpaceLinkHarness {
  mounted: MountedWorkspace | null;
  mount(): MountedWorkspace;
  dispose(): void;
  reset(): void;
  installAttachedGeometry(height?: number): void;
  restoreGeometry(): void;
  view(): HTMLElement;
  q<T extends HTMLElement>(selector: string): T | null;
  toggle(): HTMLButtonElement;
  option(spaceId: string): HTMLButtonElement | null;
  unlink(): HTMLButtonElement | null;
  storedItem(id?: string, project?: Project | null): MarkupItem | null;
}

export function createSpaceLinkHarness(): SpaceLinkHarness {
  let mounted: MountedWorkspace | null = null;
  let savedDescriptors: Array<[GeometryProperty, object, PropertyDescriptor | undefined]> = [];

  const installAttachedGeometry = (height = 420): void => {
    const positions = new WeakMap<Element, { top: number; left: number }>();
    const position = (node: Element) => {
      let value = positions.get(node);
      if (!value) {
        value = { top: 0, left: 0 };
        positions.set(node, value);
      }
      return value;
    };
    const define = (name: GeometryProperty, descriptor: PropertyDescriptor): void => {
      let owner: object | null = HTMLElement.prototype;
      while (owner) {
        if (Object.getOwnPropertyDescriptor(owner, name)) break;
        owner = Object.getPrototypeOf(owner);
      }
      owner ??= HTMLElement.prototype;
      savedDescriptors.push([name, owner, Object.getOwnPropertyDescriptor(owner, name)]);
      Object.defineProperty(owner, name, { configurable: true, ...descriptor });
    };
    define("clientHeight", {
      get(this: Element) {
        return this.isConnected && this.classList.contains("schedules-table-wrap") ? height : 0;
      },
    });
    define("scrollTop", {
      get(this: Element) {
        return position(this).top;
      },
      set(this: Element, value: number) {
        if (!this.isConnected) return;
        position(this).top = Math.max(0, Number(value) || 0);
      },
    });
    define("scrollLeft", {
      get(this: Element) {
        return position(this).left;
      },
      set(this: Element, value: number) {
        if (!this.isConnected) return;
        position(this).left = Math.max(0, Number(value) || 0);
      },
    });
  };

  const restoreGeometry = (): void => {
    for (const [name, owner, descriptor] of savedDescriptors.reverse()) {
      if (descriptor) Object.defineProperty(owner, name, descriptor);
      else delete (owner as Record<string, unknown>)[name];
    }
    savedDescriptors = [];
  };

  const harness: SpaceLinkHarness = {
    get mounted() {
      return mounted;
    },
    set mounted(value) {
      mounted = value;
    },
    mount() {
      mounted = mountWorkspace();
      return mounted;
    },
    dispose() {
      mounted?.controller.dispose();
      mounted = null;
      cleanupInspectorTest(null);
    },
    reset() {
      restoreGeometry();
      vi.restoreAllMocks();
      cleanupInspectorTest(mounted);
      mounted = null;
    },
    installAttachedGeometry,
    restoreGeometry,
    view: () => scheduleView(mounted!),
    q: <T extends HTMLElement>(selector: string) => inspectorQuery<T>(mounted!, selector),
    toggle() {
      return harness.q<HTMLButtonElement>("[data-space-link-toggle]")!;
    },
    option(spaceId: string) {
      return harness.q<HTMLButtonElement>(`[data-space-link-space-id="${spaceId}"]`);
    },
    unlink() {
      return harness.q<HTMLButtonElement>("[data-space-link-unlink]");
    },
    storedItem(id = "item_slab", project: Project | null = store.project) {
      return project?.layers.flatMap((layer) => layer.items).find((item) => item.id === id) ?? null;
    },
  };
  return harness;
}
