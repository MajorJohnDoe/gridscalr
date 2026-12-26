// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import * as takeoffWorkspaceWiring from "../src/app/takeoffWorkspaceWiring";
import {
  openTakeoffWorkspace,
  isTakeoffWorkspaceOpen,
  legacyOrderTarget,
  legacySpacesTarget,
  legacyTakeoffSettingsTarget,
  legacyWorkspaceTarget,
  takeoffWorkspaceProjectSummary,
} from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { layersForKind } from "../src/model/layers";
import { store } from "../src/state/store";
import { createShell } from "../src/ui/shell";
import { pageIdFor } from "./helpers/pages";
import {
  makeWorkspaceProject,
  mountWorkspace,
  panel,
  sectionButton,
  tab,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;

afterEach(async () => {
  takeoffWorkspaceWiring.dispose();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  if (currentLocale() !== "en") await setLanguagePreference("en");
});

describe("takeoff workspace controller", () => {
  it("keeps session navigation per project, resets on a new identity and closes with the project", () => {
    const project = makeWorkspaceProject("project_a");
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);
    tab(mounted.host, "definitions").click();
    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    expect(mounted.controller.session.view).toBe("definitions");
    expect(mounted.controller.session.definitionsSection).toBe("fields");

    (tws(mounted.host).querySelector(".tws-back") as HTMLButtonElement).click();
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(openTakeoffWorkspace()).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(mounted.controller.session.definitionsSection).toBe("fields");

    const next = makeWorkspaceProject("project_b");
    store.setProject(next, null);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    expect(panel(mounted.host, "schedules").hidden).toBe(false);
    expect(mounted.controller.session.view).toBe("schedules");
    expect(mounted.controller.session.definitionsSection).toBe("objects");

    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    store.closeProject();
    expect(mounted.host.hidden).toBe(true);
    expect(isTakeoffWorkspaceOpen()).toBe(false);
    expect(openTakeoffWorkspace({ view: "order" })).toBe(false);
    expect(mounted.host.hidden).toBe(true);
  });

  it("accepts legacy alias helpers as shared open targets", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    mounted = mountWorkspace();

    expect(openTakeoffWorkspace(legacyWorkspaceTarget())).toBe(true);
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    openTakeoffWorkspace(legacyOrderTarget());
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    openTakeoffWorkspace(legacySpacesTarget("space_room"));
    expect(tab(mounted.host, "spaces").getAttribute("aria-selected")).toBe("true");
    openTakeoffWorkspace(legacyTakeoffSettingsTarget({ tab: "tables", focusId: "sched_hub" }));
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    openTakeoffWorkspace(legacyTakeoffSettingsTarget("fields"));
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(mounted.controller.session.definitionsSection).toBe("fields");
  });

  it("derives the header summary from project data", () => {
    const project = makeWorkspaceProject();
    expect(takeoffWorkspaceProjectSummary(project)).toEqual({
      name: project.name,
      pages: 2,
      objects: 1,
    });
    expect(takeoffWorkspaceProjectSummary(null)).toBeNull();
  });

  it("relabels the open workspace on language change and preserves focus", async () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    expect(tws(mounted.host).querySelector("#tws-title")?.textContent).toBe("Takeoff workspace");
    expect(document.activeElement).toBe(
      tws(mounted.host).querySelector<HTMLElement>(".takeoff-objects h3"),
    );

    await setLanguagePreference("sv");
    const root = tws(mounted.host);
    expect(root.querySelector("#tws-title")?.textContent).toBe("Mängdningsarbetsyta");
    expect(tab(mounted.host, "schedules").querySelector("span")?.textContent).toBe("Mängdscheman");
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(root.querySelector(".tws-tabs")?.getAttribute("aria-label")).toBe("Arbetsytevyer");
    expect(root.querySelector(".tws-gear")?.getAttribute("aria-label")).toBe(
      t("takeoffWorkspace.openDefinitions"),
    );
    expect(root.querySelector(".tws-subtitle")?.textContent).toContain("2 sidor");
    expect(
      sectionButton(mounted.host, "objects").querySelector(".defs-nav-title")?.textContent,
    ).toBe("Objekt");
    expect(document.activeElement).toBe(tab(mounted.host, "definitions"));
    expect(document.activeElement).not.toBe(document.body);
    expect(mounted.controller.session.view).toBe("definitions");
    expect(mounted.controller.session.definitionsSection).toBe("objects");
    expect(root.querySelector(".takeoff-objects")).toBeTruthy();

    // An element without a stable identity falls back to the active tab.
    root.querySelector<HTMLButtonElement>(".tws-gear")!.focus();
    await setLanguagePreference("en");
    expect(document.activeElement).toBe(tab(mounted.host, "definitions"));
    expect(document.activeElement).not.toBe(document.body);
    expect(tws(mounted.host).querySelector("#tws-title")?.textContent).toBe("Takeoff workspace");
  });

  it("relabels without stealing focus from an external control", async () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "order" });
    const external = document.createElement("button");
    document.body.append(external);
    external.focus();
    expect(document.activeElement).toBe(external);

    await setLanguagePreference("sv");
    expect(document.activeElement).toBe(external);
    const root = tws(mounted.host);
    expect(root.querySelector("#tws-title")?.textContent).toBe("Mängdningsarbetsyta");
    expect(tab(mounted.host, "order").getAttribute("aria-selected")).toBe("true");
    expect(mounted.controller.session.view).toBe("order");
  });

  it("mounts through production wiring into the shell's top-level host and toggles the drawing workspace class", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    const root = document.createElement("div");
    document.body.append(root);
    const refs = createShell(root);
    takeoffWorkspaceWiring.attach(refs);
    expect(refs.takeoffWorkspaceHost.hidden).toBe(true);
    expect(refs.takeoffWorkspaceHost.closest(".app-shell")).toBeTruthy();
    expect(openTakeoffWorkspace()).toBe(true);
    expect(refs.takeoffWorkspaceHost.hidden).toBe(false);
    expect(root.classList.contains("is-takeoff-workspace")).toBe(true);
    expect(refs.takeoffWorkspaceHost.querySelector(".tws")).toBeTruthy();
    expect(document.querySelector(".dlg, .modal")).toBeNull();
    (refs.takeoffWorkspaceHost.querySelector(".tws-back") as HTMLButtonElement).click();
    expect(root.classList.contains("is-takeoff-workspace")).toBe(false);
    expect(refs.takeoffWorkspaceHost.hidden).toBe(true);
    takeoffWorkspaceWiring.dispose();
    expect(refs.takeoffWorkspaceHost.hidden).toBe(true);
    expect(root.classList.contains("is-takeoff-workspace")).toBe(false);
  });

  it("closes the workspace before production row navigation reveals the drawing", () => {
    const project = makeWorkspaceProject();
    project.spaces[0].pageId = pageIdFor(1);
    const spaces = structuredClone(project.schedules[0]);
    spaces.id = "sched_spaces";
    spaces.name = "Rooms";
    spaces.source = "spaces";
    spaces.columns = [{ id: "c1", field: "name", visible: true }];
    project.schedules.push(spaces);
    store.setProject(project, null);
    const root = document.createElement("div");
    document.body.append(root);
    const refs = createShell(root);
    const calls: Array<[string, unknown[], boolean, boolean, boolean]> = [];
    const record = (kind: string, args: unknown[]): void => {
      calls.push([
        kind,
        args,
        !root.classList.contains("is-takeoff-workspace"),
        refs.takeoffWorkspaceHost.hidden === true,
        isTakeoffWorkspaceOpen(),
      ]);
    };
    const closed = (): boolean[] => [
      root.classList.contains("is-takeoff-workspace"),
      refs.takeoffWorkspaceHost.hidden === true,
    ];
    takeoffWorkspaceWiring.attach(refs, {
      navigateToItem: (pageId, layerId, itemId) => record("item", [pageId, layerId, itemId]),
      goToPage: (page) => record("page", [page]),
    });
    const view = (): HTMLElement =>
      refs.takeoffWorkspaceHost.querySelector<HTMLElement>('[data-tws-view="schedules"]')!;
    expect(openTakeoffWorkspace()).toBe(true);
    expect(closed()).toEqual([true, false]);
    const row = view().querySelector<HTMLElement>(".schedules-row[data-row-id]")!;
    expect(row.classList.contains("is-selected")).toBe(true);
    row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    expect(calls).toEqual([
      [
        "item",
        [pageIdFor(1), layersForKind(project, "measure")[0].id, "item_wall"],
        true,
        true,
        false,
      ],
    ]);
    expect(closed()).toEqual([false, true]);

    expect(openTakeoffWorkspace()).toBe(true);
    refs.takeoffWorkspaceHost
      .querySelector<HTMLButtonElement>('[data-schedule-id="sched_spaces"]')!
      .click();
    view()
      .querySelector<HTMLElement>(".schedules-row[data-row-id]")!
      .dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    expect(calls[1]).toEqual(["page", [1], true, true, false]);
    expect(closed()).toEqual([false, true]);
  });
});
