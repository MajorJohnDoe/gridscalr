// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import {
  compareDialog,
  conflictDialog,
  type ConflictComparisonInfo,
  type VersionSummary,
} from "../src/features/saveIntegrity";
import type { RevisionDiff } from "../src/compare/revisionDiff";
import { button, cleanupL3, expectL3Shell, pressEscape } from "./helpers/dialogL3";

const LOCAL: VersionSummary = {
  name: "Plan",
  pages: 2,
  items: 3,
  sizeBytes: 2048,
  updatedAt: "2026-10-01T10:00:00.000Z",
  sha256: "a".repeat(64),
  modifiedAt: 1_700_000_000_000,
};
const DISK: VersionSummary = {
  name: "Plan on disk",
  pages: 2,
  items: 2,
  sizeBytes: 1900,
  updatedAt: null,
  sha256: "b".repeat(64),
  modifiedAt: 1_700_000_100_000,
};
const STAMP = { sha256: "b".repeat(64), sizeBytes: 1900, modifiedAt: 1_700_000_100_000 };

function diffFixture(): RevisionDiff {
  return {
    items: Array.from({ length: 31 }, (_, index) => ({
      status: "changed" as const,
      pageId: "page_1",
      pageKey: "doc/1",
      page: 1,
      kind: "area" as const,
      kindLabel: "Area",
      label: `Room ${index + 1}`,
      layerName: "Measurements",
      changes: Array.from({ length: 6 }, (_, field) => ({
        field: "label",
        label: `Field ${field}`,
        before: "old",
        after: "new",
      })),
      bounds: { min: { x: 0, y: 0 }, max: { x: 1, y: 1 } },
    })),
    pages: [
      {
        page: 1,
        pageName: "Page 1",
        building: "",
        floor: "",
        added: 0,
        removed: 0,
        changed: 31,
        unchanged: 0,
      },
    ],
    summary: { added: 0, removed: 0, changed: 31, unchanged: 0, pages: 1 },
    warnings: ["Warning A"],
  };
}

afterEach(() => {
  cleanupL3();
});

describe("L4 conflict and compare parity (#649)", () => {
  it("shows both versions and keeps all five conflict paths in the V5 footer", async () => {
    for (const [label, expected] of [
      [t("common.cancel"), "cancel"],
      [t("saveIntegrity.compare"), "compare"],
      [t("saveIntegrity.reload"), "reload"],
      [t("saveIntegrity.overwrite"), "overwrite"],
      [t("saveIntegrity.conflictedCopy"), "conflicted-copy"],
    ] as const) {
      const result = conflictDialog({
        targetPath: "/work/Plan.gridscalr",
        current: STAMP,
        local: LOCAL,
        disk: DISK,
      });
      const root = expectL3Shell(document.querySelector(".conflict-dialog"), {
        className: "conflict-dialog",
        archetype: "a-std",
        footer: 5,
      });
      expect(root.querySelector(".dlg-sub")?.textContent).toBe(
        t("saveIntegrity.conflictSubtitle", { name: "Plan.gridscalr" }),
      );
      expect(root.querySelector(".dlg-icon.is-warn")).not.toBeNull();
      const cards = [...root.querySelectorAll(".version-card")];
      expect(cards.map((card) => card.querySelector(".d-row-title")?.textContent)).toEqual([
        "Plan",
        "Plan on disk",
      ]);
      const actions = [...root.querySelectorAll<HTMLButtonElement>(".dlg-foot button")];
      expect(actions.map((action) => action.textContent)).toEqual([
        t("common.cancel"),
        t("saveIntegrity.compare"),
        t("saveIntegrity.reload"),
        t("saveIntegrity.overwrite"),
        t("saveIntegrity.conflictedCopy"),
      ]);
      expect(actions[0].classList.contains("is-ghost")).toBe(true);
      expect(actions[3].classList.contains("is-danger")).toBe(true);
      expect(actions[3].classList.contains("is-solid-danger")).toBe(false);
      expect(actions[4].classList.contains("is-primary")).toBe(true);
      button(root, label)!.click();
      await expect(result).resolves.toBe(expected);
    }

    const missing = conflictDialog({
      targetPath: "/work/Plan.gridscalr",
      current: null,
      local: LOCAL,
      disk: null,
    });
    const missingRoot = expectL3Shell(document.querySelector(".conflict-dialog"), {
      className: "conflict-dialog",
      archetype: "a-std",
      footer: 5,
    });
    expect(missingRoot.querySelector(".d-copy")?.textContent).toBe(
      t("saveIntegrity.conflictMissing"),
    );
    expect(missingRoot.textContent).toContain(t("saveIntegrity.versionUnknown"));
    pressEscape();
    await expect(missing).resolves.toBe("cancel");
  });

  it("opens compare read-only with caps, disk-error alert and a single Close action", async () => {
    const info: ConflictComparisonInfo = {
      local: LOCAL,
      disk: DISK,
      diff: diffFixture(),
      diskError: false,
      targetPath: "/work/Plan.gridscalr",
    };
    const compared = compareDialog(info);
    const root = expectL3Shell(document.querySelector(".compare-dialog"), {
      className: "compare-dialog",
      archetype: "a-std",
      footer: 1,
    });
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(
      t("saveIntegrity.compareSubtitle", { name: "Plan.gridscalr" }),
    );
    expect(root.querySelector(".compare-diff .d-copy")?.textContent).toContain("31");
    expect(root.querySelectorAll(".diff-item-row")).toHaveLength(30);
    expect(root.querySelectorAll(".diff-item-row")[0]?.querySelectorAll("small")).toHaveLength(5);
    expect(root.textContent).toContain(t("saveIntegrity.compareMore", { count: 1 }));
    expect(root.querySelector(".d-notice.is-warn")?.textContent).toBe("Warning A");
    expect(root.querySelector(".dlg-foot .d-btn.is-primary")).toBeNull();
    button(root, t("common.close"))!.click();
    await expect(compared).resolves.toBeUndefined();

    const failed = compareDialog({ local: LOCAL, disk: null, diff: null, diskError: true });
    const failedRoot = expectL3Shell(document.querySelector(".compare-dialog"), {
      className: "compare-dialog",
      archetype: "a-std",
      footer: 1,
    });
    expect(failedRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("saveIntegrity.compareSubtitle", { name: "Plan" }),
    );
    const alert = failedRoot.querySelector(".d-error[role=alert]");
    expect(alert?.textContent).toBe(t("saveIntegrity.compareDiskInvalid"));
    expect(failedRoot.querySelector(".compare-diff")).toBeNull();
    button(failedRoot, t("common.close"))!.click();
    await expect(failed).resolves.toBeUndefined();

    const noDiff = compareDialog({
      local: LOCAL,
      disk: DISK,
      diff: {
        items: [],
        pages: [],
        summary: { added: 0, removed: 0, changed: 0, unchanged: 1, pages: 1 },
        warnings: [],
      },
      diskError: false,
    });
    const noDiffRoot = expectL3Shell(document.querySelector(".compare-dialog"), {
      className: "compare-dialog",
      archetype: "a-std",
      footer: 1,
    });
    expect(noDiffRoot.textContent).toContain(t("compare.noDiff"));
    expect(noDiffRoot.querySelectorAll(".diff-item-row")).toHaveLength(0);
    button(noDiffRoot, t("common.close"))!.click();
    await expect(noDiff).resolves.toBeUndefined();
  });
});
