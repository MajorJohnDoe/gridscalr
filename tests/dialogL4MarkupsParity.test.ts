// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import { createProject, defaultDocument } from "../src/model/layers";
import type { MarkupsView } from "../src/model/types";
import { store } from "../src/state/store";
import { renderMarkupsPanel } from "../src/ui/markups/panel";
import { markupsState } from "../src/ui/markups/state";
import type { PanelActions } from "../src/ui/panels";
import type { ShellRefs } from "../src/ui/shell";
import { cleanupL3, expectL3Shell, nextFrame, pressEscape } from "./helpers/dialogL3";

const VIEW: MarkupsView = {
  id: "view_1",
  name: "Ventilation",
  columns: ["name"],
  pageFilter: "all",
  typeFilter: "all",
  categoryId: null,
  symbolCategory: null,
  countType: null,
  search: "",
  groupBy: [],
  sort: null,
};

afterEach(() => {
  cleanupL3();
  store.closeProject();
  markupsState.open = false;
  markupsState.currentProjectId = null;
  markupsState.activeViewId = null;
  markupsState.activeBuiltinViewId = null;
  markupsState.viewDirty = false;
  markupsState.pinnedViewIds = [];
  document.body.replaceChildren();
});

describe("L4 Markups discard-view confirmation parity (#649)", () => {
  it("names the active view and project in the subtitle and keeps the view on cancel", async () => {
    const project = createProject(defaultDocument("Plan.pdf", 1));
    project.markupsViews = [{ ...VIEW }];
    store.setProject(project, null, true);
    markupsState.open = true;
    markupsState.currentProjectId = project.id;
    markupsState.activeViewId = VIEW.id;
    markupsState.viewDirty = true;
    markupsState.pinnedViewIds = [];
    const panel = document.createElement("section");
    const refs = {
      markupsPanel: panel,
      markupsResizer: document.createElement("div"),
    } as unknown as ShellRefs;
    const actions = { refresh: vi.fn() } as unknown as PanelActions;
    renderMarkupsPanel(refs, actions);

    const select = panel.querySelector<HTMLSelectElement>(".markups-view-select")!;
    select.value = "";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await nextFrame();
    const root = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 2,
    });
    expect(root.querySelector(".dlg-titles h2")?.textContent).toBe(t("markups.discardViewTitle"));
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(
      t("dialogs.confirmSubtitle", {
        name: "Ventilation",
        context: t("dialogs.projectContext"),
      }),
    );
    pressEscape();
    await nextFrame();
    expect(select.value).toBe(VIEW.id);
    expect(markupsState.activeViewId).toBe(VIEW.id);
    expect(markupsState.viewDirty).toBe(true);
    expect(actions.refresh).not.toHaveBeenCalled();
  });
});
