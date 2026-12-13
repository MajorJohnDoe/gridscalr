// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  clearAllRecovery,
  collectRecoverableEntries,
  defaultCenterSelection,
  defaultCenterTab,
  deleteRecoveryRecord,
  entriesForKind,
  groupRecoveryEntries,
  listRecoveryRecords,
  needsRestoreConfirmation,
  RECOVERY_BUDGET,
  recoveryBudgetBar,
  serializedBytes,
  showRecoveryCenter,
  writeAutosaveRecord,
} from "../src/features/sessionRecovery";
import type { RecoverableEntry, RecoveryRecord } from "../src/features/sessionRecovery";
import { t } from "../src/i18n";

function record(overrides: Partial<RecoveryRecord>): RecoveryRecord {
  return {
    id: "autosave:p:instance",
    kind: "autosave",
    projectId: "p",
    projectName: "Plan",
    projectPath: "/drawings/Plan.gridscalr",
    instanceId: "instance",
    baseFileSha256: "hash",
    savedAt: "2026-10-01T10:00:00.000Z",
    serialized: "{}",
    appVersion: "0.23.0",
    ...overrides,
  };
}

function entry(overrides: Partial<RecoveryRecord>): RecoverableEntry {
  return { record: record(overrides), state: "current" };
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function footerButton(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>(".modal-footer button")].find(
    (button) => button.textContent === label,
  );
}

afterEach(async () => {
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
  await clearAllRecovery().catch(() => undefined);
});

describe("recovery center model", () => {
  it("groups records per project and per app instance, newest first", () => {
    const groups = groupRecoveryEntries([
      entry({
        id: "a",
        projectId: "p1",
        projectName: "Plan",
        instanceId: "instance-1",
        savedAt: "2026-10-03T10:00:00.000Z",
      }),
      entry({
        id: "b",
        projectId: "p1",
        projectName: "Plan",
        instanceId: "instance-2",
        savedAt: "2026-10-02T10:00:00.000Z",
      }),
      entry({
        id: "c",
        projectId: "p2",
        projectName: "Site",
        projectPath: null,
        savedAt: "2026-10-01T10:00:00.000Z",
      }),
    ]);
    expect(groups.map((group) => [group.projectId, group.count, group.instances.length])).toEqual([
      ["p1", 2, 2],
      ["p2", 1, 1],
    ]);
    expect(groups[0].instances.map((instance) => instance.instanceId)).toEqual([
      "instance-1",
      "instance-2",
    ]);
    expect(groups[1].projectPath).toBeNull();
  });

  it("keeps the newest project name and the first known path", () => {
    const groups = groupRecoveryEntries([
      entry({
        id: "new",
        projectId: "p1",
        projectName: "Renamed plan",
        projectPath: null,
        savedAt: "2026-10-03T10:00:00.000Z",
      }),
      entry({
        id: "old",
        projectId: "p1",
        projectName: "Old name",
        projectPath: "/drawings/Plan.gridscalr",
        savedAt: "2026-10-01T10:00:00.000Z",
      }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].projectName).toBe("Renamed plan");
    expect(groups[0].projectPath).toBe("/drawings/Plan.gridscalr");
  });

  it("measures the UTF-8 bytes that the store holds", () => {
    expect(serializedBytes(record({ serialized: "abc" }))).toBe(3);
    expect(serializedBytes(record({ serialized: "åäö" }))).toBe(6);
  });

  it("selects the preferred record when it still exists and the first otherwise", () => {
    const groups = groupRecoveryEntries([entry({ id: "a" }), entry({ id: "b" })]);
    expect(defaultCenterSelection(groups, "b")).toBe("b");
    expect(defaultCenterSelection(groups, "missing")).toBe("a");
    expect(defaultCenterSelection([], "a")).toBeNull();
  });

  it("opens on the preferred record's tab, else Autosaves, else Checkpoints", () => {
    const entries = [
      entry({ id: "a", kind: "autosave" }),
      entry({ id: "c", kind: "checkpoint", savedAt: "2026-10-02T10:00:00.000Z" }),
    ];
    expect(defaultCenterTab(entries, "c")).toBe("checkpoint");
    expect(defaultCenterTab(entries, "missing")).toBe("autosave");
    expect(defaultCenterTab([entries[1]], "a")).toBe("checkpoint");
    expect(entriesForKind(entries, "checkpoint").map((item) => item.record.id)).toEqual(["c"]);
    expect(entriesForKind(entries, "autosave").map((item) => item.record.id)).toEqual(["a"]);
  });

  it("measures the budget bar as autosave and checkpoint shares of the budget", () => {
    const bar = recoveryBudgetBar(
      [
        record({ id: "a", kind: "autosave", serialized: "a".repeat(1024) }),
        record({ id: "c", kind: "checkpoint", serialized: "c".repeat(2048) }),
      ],
      { totalBytes: 10240, projectBytes: 1024 },
    );
    expect(bar.autosaveBytes).toBe(1024);
    expect(bar.checkpointBytes).toBe(2048);
    expect(bar.totalBytes).toBe(3072);
    expect(bar.autosavePercent).toBeCloseTo(10);
    expect(bar.checkpointPercent).toBeCloseTo(20);
    expect(bar.usedPercent).toBeCloseTo(30);
    expect(RECOVERY_BUDGET.totalBytes).toBe(256 * 1024 * 1024);
  });

  it("scales budget-bar segments to shares of the total when over budget (#501)", () => {
    const bar = recoveryBudgetBar(
      [
        record({ id: "a", kind: "autosave", serialized: "a".repeat(8192) }),
        record({ id: "c", kind: "checkpoint", serialized: "c".repeat(4096) }),
      ],
      { totalBytes: 10240, projectBytes: 1024 },
    );
    // Aria-facing values are the true bytes and the clamped used share.
    expect(bar.autosaveBytes).toBe(8192);
    expect(bar.checkpointBytes).toBe(4096);
    expect(bar.totalBytes).toBe(12288);
    expect(bar.budgetBytes).toBe(10240);
    expect(bar.usedPercent).toBe(100);
    // Segment widths keep their 2:1 proportions of the total and sum to 100,
    // instead of each clamping independently (80 + 40 before the fix).
    expect(bar.autosavePercent).toBeCloseTo((8192 / 12288) * 100);
    expect(bar.checkpointPercent).toBeCloseTo((4096 / 12288) * 100);
    expect(bar.autosavePercent + bar.checkpointPercent).toBeLessThanOrEqual(100);
    expect(bar.autosavePercent / bar.checkpointPercent).toBeCloseTo(2);

    const singleKind = recoveryBudgetBar(
      [record({ id: "big", kind: "autosave", serialized: "a".repeat(20480) })],
      { totalBytes: 10240, projectBytes: 1024 },
    );
    expect(singleKind.autosavePercent).toBe(100);
    expect(singleKind.checkpointPercent).toBe(0);
    expect(singleKind.autosavePercent + singleKind.checkpointPercent).toBeLessThanOrEqual(100);
    expect(singleKind.usedPercent).toBe(100);
  });

  it("requires a warning for a record that is not based on the current file", () => {
    expect(needsRestoreConfirmation("older")).toBe(true);
    expect(needsRestoreConfirmation("unknown")).toBe(true);
    expect(needsRestoreConfirmation("missing")).toBe(true);
    expect(needsRestoreConfirmation("current")).toBe(false);
    expect(needsRestoreConfirmation("unsaved")).toBe(false);
  });
});

describe("recovery center base-version labels", () => {
  it("labels a changed disk file as older and a matching hash as current", async () => {
    const entries = await collectRecoverableEntries(
      [
        record({ id: "same", baseFileSha256: "hash", savedAt: "2026-10-02T10:00:00.000Z" }),
        record({
          id: "changed",
          baseFileSha256: "old-hash",
          savedAt: "2026-10-01T10:00:00.000Z",
        }),
      ],
      {
        desktop: true,
        pathExists: async () => true,
        readStamp: async () => ({ sha256: "hash", sizeBytes: 12, modifiedAt: 1 }),
      },
    );
    expect(entries.map((item) => [item.record.id, item.state])).toEqual([
      ["same", "current"],
      ["changed", "older"],
    ]);
  });
});

describe("recovery center deletion isolation", () => {
  beforeEach(async () => {
    await clearAllRecovery().catch(() => undefined);
  });

  it("removes only the selected record", async () => {
    const input = (instanceId: string, savedAt: string) => ({
      projectId: "p1",
      projectName: "Plan",
      projectPath: "/drawings/Plan.gridscalr",
      instanceId,
      baseFileSha256: "hash",
      savedAt,
      serialized: JSON.stringify({ instanceId }),
      appVersion: "0.23.0",
    });
    await writeAutosaveRecord(input("instance-1", "2026-10-02T10:00:00.000Z"));
    await writeAutosaveRecord(input("instance-2", "2026-10-01T10:00:00.000Z"));
    const before = await listRecoveryRecords();
    expect(before).toHaveLength(2);

    await deleteRecoveryRecord(before[0].id);
    const after = await listRecoveryRecords();
    expect(after.map((item) => item.id)).toEqual([before[1].id]);
  });
});

describe("recovery center dialog", () => {
  it("shows an empty state and changes nothing when closed", async () => {
    const result = showRecoveryCenter([]);
    await nextFrame();
    const empty = document.querySelector(".recovery-empty");
    expect(empty?.textContent).toContain(t("recoveryCenter.emptyTitle"));
    expect(empty?.textContent).toContain(t("recoveryCenter.emptyNote"));
    expect(document.querySelectorAll(".recovery-row")).toHaveLength(0);

    footerButton(t("common.close"))?.click();
    await expect(result).resolves.toEqual({ action: "cancel", record: null });
  });

  it("shows the recovery budget and each project's stored size", async () => {
    const entries = [
      entry({ id: "first", projectId: "p1", serialized: "abc" }),
      entry({ id: "second", projectId: "p2", serialized: "ab" }),
    ];
    const result = showRecoveryCenter(entries);
    await nextFrame();
    const storage = document.querySelector(".recovery-storage");
    expect(storage?.textContent).toContain(
      t("recoveryCenter.storageUsage", {
        used: "5 B",
        budget: "256 MB",
      }),
    );
    const sizes = [...document.querySelectorAll(".recovery-project-size")].map(
      (node) => node.textContent,
    );
    expect(sizes).toEqual([
      t("recoveryCenter.projectStored", { size: "3 B" }),
      t("recoveryCenter.projectStored", { size: "2 B" }),
    ]);
    footerButton(t("common.close"))?.click();
    await expect(result).resolves.toMatchObject({ action: "cancel" });
  });

  it("returns only the selected record", async () => {
    const entries = [
      entry({ id: "first", savedAt: "2026-10-02T10:00:00.000Z" }),
      entry({ id: "second", savedAt: "2026-10-01T10:00:00.000Z" }),
    ];
    const result = showRecoveryCenter(entries);
    await nextFrame();
    const radios = [
      ...document.querySelectorAll<HTMLInputElement>('input[name="recovery-center-choice"]'),
    ];
    expect(radios).toHaveLength(2);
    // Nothing is selected on a fresh open, so the actions stay inert.
    expect(radios[0].checked).toBe(false);
    // Production locates these by the stable data-action hook, not by text.
    expect(document.querySelector('.modal-footer button[data-action="restore"]')?.textContent).toBe(
      t("recoveryCenter.restoreSelected"),
    );
    expect(document.querySelector('.modal-footer button[data-action="delete"]')?.textContent).toBe(
      t("recoveryCenter.deleteSelected"),
    );
    expect(footerButton(t("recoveryCenter.restoreSelected"))?.disabled).toBe(true);
    expect(footerButton(t("recoveryCenter.restoreSelected"))?.title).toBe(
      t("recoveryCenter.selectRecordFirst"),
    );
    expect(footerButton(t("recoveryCenter.deleteSelected"))?.disabled).toBe(true);

    radios[1].checked = true;
    radios[1].dispatchEvent(new Event("change", { bubbles: true }));
    expect(footerButton(t("recoveryCenter.restoreSelected"))?.disabled).toBe(false);
    footerButton(t("recoveryCenter.restoreSelected"))?.click();
    await expect(result).resolves.toMatchObject({ action: "restore", record: { id: "second" } });
  });

  it("shows a budget bar, kind tabs and a collapsed explanation", async () => {
    const entries = [
      entry({ id: "a", kind: "autosave", serialized: "abc" }),
      entry({ id: "c", kind: "checkpoint", label: "Before page deletion", serialized: "abcd" }),
    ];
    const result = showRecoveryCenter(entries);
    await nextFrame();

    const bar = document.querySelector(".recovery-budget-bar");
    expect(bar?.getAttribute("role")).toBe("progressbar");
    expect(bar?.querySelector(".recovery-budget-autosave")).not.toBeNull();
    expect(bar?.querySelector(".recovery-budget-checkpoint")).not.toBeNull();
    const how = document.querySelector<HTMLDetailsElement>("details.recovery-how");
    expect(how?.open).toBe(false);
    expect(how?.querySelector("summary")?.textContent).toBe(t("recoveryCenter.howItWorks"));

    // The Autosaves tab is open first and lists only autosaves.
    let rows = [...document.querySelectorAll<HTMLElement>(".recovery-row")];
    expect(rows.map((row) => row.dataset.recordId)).toEqual(["a"]);
    const checkpointsTab = document.querySelector<HTMLButtonElement>(
      '.recovery-tab[data-kind="checkpoint"]',
    );
    checkpointsTab?.click();
    rows = [...document.querySelectorAll<HTMLElement>(".recovery-row")];
    expect(rows.map((row) => row.dataset.recordId)).toEqual(["c"]);
    // Switching tabs clears the selection again.
    expect(footerButton(t("recoveryCenter.restoreSelected"))?.disabled).toBe(true);

    footerButton(t("common.close"))?.click();
    await expect(result).resolves.toMatchObject({ action: "cancel" });
  });

  it("shows no second footer Close button when opened from Preferences", async () => {
    const entries = [entry({ id: "first" })];
    const result = showRecoveryCenter(entries, { fromPreferences: true });
    await nextFrame();
    expect(footerButton(t("common.close"))).toBeUndefined();
    expect(footerButton(t("recoveryCenter.restoreSelected"))).not.toBeUndefined();

    document.querySelector<HTMLInputElement>('input[name="recovery-center-choice"]')?.click();
    footerButton(t("recoveryCenter.restoreSelected"))?.click();
    await expect(result).resolves.toMatchObject({ action: "restore", record: { id: "first" } });
  });

  it("returns the selected record for delete without touching the other one", async () => {
    const entries = [entry({ id: "first" }), entry({ id: "second" })];
    const result = showRecoveryCenter(entries);
    await nextFrame();
    const radio = document.querySelector<HTMLInputElement>(
      'input[name="recovery-center-choice"][value="first"]',
    );
    radio?.click();
    footerButton(t("recoveryCenter.deleteSelected"))?.click();
    await expect(result).resolves.toMatchObject({ action: "delete", record: { id: "first" } });
    expect(entries.map((item) => item.record.id)).toEqual(["first", "second"]);
  });
});
