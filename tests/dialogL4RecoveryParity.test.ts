// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import { openBackupManager } from "../src/features/saveIntegrity";
import {
  showRecoveryCenter,
  type RecoverableEntry,
  type RecoveryRecord,
} from "../src/features/sessionRecovery";
import { showConflictedCopies, type ConflictedCopyEntry } from "../src/features/conflictedCopies";
import { button, cleanupL3, expectL3Shell, pressEscape } from "./helpers/dialogL3";

function recoveryEntry(
  overrides: Partial<RecoveryRecord> = {},
  state: RecoverableEntry["state"] = "current",
): RecoverableEntry {
  return {
    record: {
      id: "autosave:p1:i1",
      kind: "autosave",
      projectId: "p1",
      projectName: "Plan",
      projectPath: "/work/Plan.gridscalr",
      instanceId: "instance-1",
      baseFileSha256: "hash",
      savedAt: "2026-10-01T10:00:00.000Z",
      serialized: "{}",
      appVersion: "1.1.0",
      ...overrides,
    },
    state,
  };
}

const COPY: ConflictedCopyEntry = {
  path: "/work/Plan (conflicted copy 2026-11-11 1010).gridscalr",
  fileName: "Plan (conflicted copy 2026-11-11 1010).gridscalr",
  sizeBytes: 2048,
  modifiedAt: 1_700_000_000_000,
};

function footerButton(root: ParentNode, label: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>(".dlg-foot button")].find(
    (entry) => entry.textContent === label,
  );
}

afterEach(() => {
  cleanupL3();
});

describe("L4 recovery center, backup and conflicted-copy parity (#649)", () => {
  it("tabs recovery records by keyboard, gates actions on selection and warns for older records", async () => {
    const entries = [
      recoveryEntry(),
      recoveryEntry(
        { id: "checkpoint:1", kind: "checkpoint", label: "Before page delete" },
        "older",
      ),
    ];
    const result = showRecoveryCenter(entries);
    const root = expectL3Shell(document.querySelector(".recovery-center-dialog"), {
      className: "recovery-center-dialog",
      archetype: "a-std",
      footer: 3,
    });
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('.recovery-tab[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      t("recoveryCenter.tabAutosaves"),
      t("recoveryCenter.tabCheckpoints"),
    ]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(tabs[1].tabIndex).toBe(-1);
    expect(root.querySelector(".recovery-budget-bar")?.getAttribute("role")).toBe("progressbar");
    expect(root.querySelector("details.recovery-how summary")?.textContent).toBe(
      t("recoveryCenter.howItWorks"),
    );
    expect([...root.querySelectorAll(".d-table th")].map((cell) => cell.textContent)).toEqual([
      t("recoveryCenter.recordColumn"),
      t("recoveryCenter.typeColumn"),
      t("recoveryCenter.savedColumn"),
      t("recoveryCenter.sizeColumn"),
      t("recoveryCenter.stateColumn"),
    ]);
    expect(root.querySelector(".recovery-project-title")?.textContent).toBe("Plan");
    expect(root.querySelector(".recovery-project-path")?.textContent).toBe("/work/Plan.gridscalr");
    expect(button(root, t("recoveryCenter.restoreSelected"))?.disabled).toBe(true);
    expect(button(root, t("recoveryCenter.deleteSelected"))?.disabled).toBe(true);

    // Clicking or arrowing to Checkpoints resets the selection and shows that kind only.
    tabs[0].focus();
    tabs[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tabs[1]);
    const rows = [...root.querySelectorAll<HTMLElement>(".recovery-row")];
    expect(rows.map((row) => row.dataset.recordId)).toEqual(["checkpoint:1"]);
    expect(root.querySelector(".recovery-instance-title")?.textContent).toContain("instance");
    const radio = rows[0].querySelector<HTMLInputElement>('input[type="radio"]')!;
    radio.click();
    const warning = root.querySelector<HTMLElement>(".recovery-warning")!;
    expect(warning.hidden).toBe(false);
    expect(warning.textContent).toContain(
      t("recoveryCenter.olderWarning", { state: t("sessionRecovery.state.older") }),
    );
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(t("recoveryCenter.subtitle"));
    expect(button(root, t("recoveryCenter.restoreSelected"))?.disabled).toBe(false);
    button(root, t("recoveryCenter.restoreSelected"))!.click();
    await expect(result).resolves.toMatchObject({
      action: "restore",
      record: { id: "checkpoint:1" },
    });
  });

  it("shows recovery empty/fromPreferences states and never writes during selection", async () => {
    const empty = showRecoveryCenter([]);
    const emptyRoot = expectL3Shell(document.querySelector(".recovery-center-dialog"), {
      className: "recovery-center-dialog",
      archetype: "a-std",
      footer: 1,
    });
    expect(emptyRoot.querySelector(".recovery-empty")?.textContent).toContain(
      t("recoveryCenter.emptyTitle"),
    );
    footerButton(emptyRoot, t("common.close"))!.click();
    await expect(empty).resolves.toEqual({ action: "cancel", record: null });

    const fromPrefs = showRecoveryCenter([recoveryEntry()], { fromPreferences: true });
    const prefsRoot = expectL3Shell(document.querySelector(".recovery-center-dialog"), {
      className: "recovery-center-dialog",
      archetype: "a-std",
      footer: 2,
    });
    expect(footerButton(prefsRoot, t("common.close"))).toBeUndefined();
    const radio = prefsRoot.querySelector<HTMLInputElement>('input[type="radio"]')!;
    radio.click();
    footerButton(prefsRoot, t("recoveryCenter.deleteSelected"))!.click();
    await expect(fromPrefs).resolves.toMatchObject({
      action: "delete",
      record: { id: "autosave:p1:i1" },
    });
  });

  it("tables backups with origin warning and danger/primary footer hierarchy", async () => {
    const first = {
      path: "/app-data/backups/prj/backup-1.gridscalr",
      fileName: "backup-1.gridscalr",
      sizeBytes: 120,
      modifiedAt: 1_700_000_000_000,
      projectPath: "/work/Plan.gridscalr",
    };
    const other = {
      path: "/app-data/backups/prj/backup-2.gridscalr",
      fileName: "backup-2.gridscalr",
      sizeBytes: 240,
      modifiedAt: 1_700_000_100_000,
      projectPath: "/work/Old plan.gridscalr",
    };
    const result = openBackupManager([first, other], {
      currentProjectPath: "/work/Plan.gridscalr",
      retention: 3,
    });
    const root = expectL3Shell(document.querySelector(".backup-manager-dialog"), {
      className: "backup-manager-dialog",
      archetype: "a-std",
      footer: 5,
    });
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(
      t("saveIntegrity.managerSubtitleNamed", { name: "Plan.gridscalr" }),
    );
    expect([...root.querySelectorAll(".d-table th")].map((cell) => cell.textContent)).toEqual([
      t("saveIntegrity.managerCreatedColumn"),
      t("saveIntegrity.managerSizeColumn"),
      t("saveIntegrity.managerOriginColumn"),
    ]);
    const rows = [...root.querySelectorAll<HTMLElement>(".recovery-row")];
    expect(rows).toHaveLength(2);
    const radios = [
      ...root.querySelectorAll<HTMLInputElement>('input[name="backup-manager-choice"]'),
    ];
    expect(radios[0].checked).toBe(true);
    expect(root.querySelector<HTMLElement>(".recovery-warning")?.hidden).toBe(true);
    radios[1].checked = true;
    radios[1].dispatchEvent(new Event("change", { bubbles: true }));
    expect(root.querySelector<HTMLElement>(".recovery-warning")?.hidden).toBe(false);
    expect(root.querySelector(".recovery-warning")?.textContent).toContain(
      "/work/Old plan.gridscalr",
    );
    expect(button(root, t("saveIntegrity.managerDelete"))?.classList.contains("is-danger")).toBe(
      true,
    );
    expect(button(root, t("saveIntegrity.managerDeleteAll"))?.classList.contains("is-danger")).toBe(
      true,
    );
    expect(
      button(root, t("saveIntegrity.managerDelete"))?.classList.contains("is-solid-danger"),
    ).toBe(false);
    expect(
      button(root, t("saveIntegrity.managerRestoreCopy"))?.classList.contains("is-primary"),
    ).toBe(true);
    button(root, t("saveIntegrity.managerRestoreCopy"))!.click();
    await expect(result).resolves.toMatchObject({
      action: "restore-copy",
      entry: { path: other.path },
    });

    const unsaved = openBackupManager([first], { currentProjectPath: null, retention: 4 });
    const unsavedRoot = expectL3Shell(document.querySelector(".backup-manager-dialog"), {
      className: "backup-manager-dialog",
      archetype: "a-std",
      footer: 4,
    });
    expect(unsavedRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("saveIntegrity.managerSubtitleNamed", { name: "Plan.gridscalr" }),
    );
    expect(button(unsavedRoot, t("saveIntegrity.managerReplace"))).toBeUndefined();
    expect(unsavedRoot.textContent).toContain(t("saveIntegrity.managerReplaceUnavailable"));
    pressEscape();
    await expect(unsaved).resolves.toEqual({ action: "cancel", entry: null });

    const noEntries = openBackupManager([], {
      currentProjectPath: "/work/Plan.gridscalr",
      retention: 6,
    });
    const emptyRoot = expectL3Shell(document.querySelector(".backup-manager-dialog"), {
      className: "backup-manager-dialog",
      archetype: "a-std",
      footer: 1,
    });
    expect(emptyRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("saveIntegrity.managerSubtitleNamed", { name: "Plan.gridscalr" }),
    );
    expect(emptyRoot.querySelector(".recovery-empty")?.textContent).toContain(
      t("saveIntegrity.managerRetention", { keep: 6 }),
    );
    footerButton(emptyRoot, t("common.close"))!.click();
    await expect(noEntries).resolves.toEqual({ action: "cancel", entry: null });

    const unknown = openBackupManager([], { currentProjectPath: null, retention: 2 });
    const unknownRoot = expectL3Shell(document.querySelector(".backup-manager-dialog"), {
      className: "backup-manager-dialog",
      archetype: "a-std",
      footer: 1,
    });
    expect(unknownRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("saveIntegrity.managerSubtitle"),
    );
    footerButton(unknownRoot, t("common.close"))!.click();
    await expect(unknown).resolves.toEqual({ action: "cancel", entry: null });
  });

  it("tables conflicted copies with the sole primary Open action and keeps empty state", async () => {
    const second: ConflictedCopyEntry = {
      ...COPY,
      path: "/work/Plan (conflicted copy 2026-11-11 1011).gridscalr",
      fileName: "Plan (conflicted copy 2026-11-11 1011).gridscalr",
      modifiedAt: 1_700_000_100_000,
    };
    const result = showConflictedCopies([COPY, second], { projectFileName: "Plan.gridscalr" });
    const root = expectL3Shell(document.querySelector(".conflicted-copies-dialog"), {
      className: "conflicted-copies-dialog",
      archetype: "a-std",
      footer: 4,
    });
    expect(root.querySelector(".dlg-sub")?.textContent).toContain("Plan.gridscalr");
    expect([...root.querySelectorAll(".d-table th")].map((cell) => cell.textContent)).toEqual([
      t("conflictedCopies.fileColumn"),
      t("conflictedCopies.modifiedColumn"),
      t("conflictedCopies.sizeColumn"),
    ]);
    const radios = [
      ...root.querySelectorAll<HTMLInputElement>('input[name="conflicted-copy-choice"]'),
    ];
    expect(radios[0].checked).toBe(true);
    radios[1].checked = true;
    radios[1].dispatchEvent(new Event("change", { bubbles: true }));
    expect(button(root, t("conflictedCopies.delete"))?.classList.contains("is-danger")).toBe(true);
    expect(button(root, t("conflictedCopies.open"))?.classList.contains("is-primary")).toBe(true);
    button(root, t("conflictedCopies.open"))!.click();
    await expect(result).resolves.toMatchObject({ action: "open", entry: { path: second.path } });

    const empty = showConflictedCopies([], { projectFileName: "Plan.gridscalr" });
    const emptyRoot = expectL3Shell(document.querySelector(".conflicted-copies-dialog"), {
      className: "conflicted-copies-dialog",
      archetype: "a-std",
      footer: 1,
    });
    expect(emptyRoot.querySelector(".recovery-empty")?.textContent).toContain(
      t("conflictedCopies.emptyTitle"),
    );
    footerButton(emptyRoot, t("common.close"))!.click();
    await expect(empty).resolves.toEqual({ action: "cancel", entry: null });
  });
});
