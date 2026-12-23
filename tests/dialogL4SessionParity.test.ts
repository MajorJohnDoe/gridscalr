// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { ProjectSession, type ProjectSessionHost } from "../src/app/projectSession";
import { createProject, defaultDocument } from "../src/model/layers";
import { store } from "../src/state/store";
import { t } from "../src/i18n";
import { cleanupL3, expectL3Shell, nextFrame, pressEscape } from "./helpers/dialogL3";

afterEach(() => {
  cleanupL3();
});

describe("L4 session prompt parity (#649)", () => {
  it("passes the open project name into the unsaved-changes subtitle", async () => {
    const project = createProject(defaultDocument("Plan.pdf", 1));
    project.name = "Brandskydd";
    store.setProject(project, null, true);
    try {
      const session = new ProjectSession({} as ProjectSessionHost);
      const pending = session.confirmUnsavedChanges("Project has unsaved changes.");
      await nextFrame();
      const root = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
        className: "a-prompt",
        archetype: "a-prompt",
        footer: 3,
      });
      expect(root.querySelector(".dlg-sub")?.textContent).toBe(
        t("dialogs.unsavedSubtitle", { name: "Brandskydd" }),
      );
      pressEscape();
      await expect(pending).resolves.toBe(false);
    } finally {
      store.closeProject();
    }
  });
});
