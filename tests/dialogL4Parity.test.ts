// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import {
  confirmDialog,
  depthDialog,
  messageDialog,
  passwordDialog,
  textDialog,
  unsavedChangesDialog,
} from "../src/features/dialogHost";
import { calibrationDialog, manualScaleDialog, recoveryDialog } from "../src/ui/dialogs";
import { leaseConflictDialog } from "../src/features/sessionRecovery";
import { largeAttachmentDialog, showOutcomeDialog } from "../src/features/shareByEmail";
import { showRestoreLinkReport } from "../src/features/saveIntegrity";
import { button, cleanupL3, expectL3Shell, nextFrame, pressEscape } from "./helpers/dialogL3";

afterEach(() => {
  cleanupL3();
});

describe("L4 shared prompt and small-form parity (#649)", () => {
  it("migrates confirm, message and unsaved prompts with V5 tones and action classes", async () => {
    const confirmSubtitle = t("dialogs.confirmSubtitle", {
      name: "Walls",
      context: t("dialogs.projectContext"),
    });
    const confirmed = confirmDialog("Delete layer", "Delete Walls?", "Delete", {
      danger: true,
      subtitle: confirmSubtitle,
    });
    const confirm = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 2,
    });
    expect(confirm.querySelector(".dlg-sub")?.textContent).toBe(confirmSubtitle);
    expect(confirm.querySelector(".dlg-icon.is-danger")).not.toBeNull();
    expect(button(confirm, t("common.cancel"))?.classList.contains("is-ghost")).toBe(true);
    expect(button(confirm, "Delete")?.classList.contains("is-solid-danger")).toBe(true);
    button(confirm, "Delete")!.click();
    await expect(confirmed).resolves.toBe(true);

    const message = messageDialog(
      "Heads up",
      "First paragraph.\n\nCould not read /home/ana/Secret.pdf",
      "warning",
    );
    const messageRoot = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 1,
    });
    expect(messageRoot.querySelector(".dlg-icon.is-warn")).not.toBeNull();
    expect(messageRoot.querySelector(".d-notice.is-warn")?.textContent).toContain(
      "First paragraph.",
    );
    expect(messageRoot.textContent).toContain("/home/ana/Secret.pdf");
    expect(button(messageRoot, t("dialogs.copySanitizedDetails"))).not.toBeUndefined();
    button(messageRoot, t("common.ok"))!.click();
    await expect(message).resolves.toBeUndefined();

    const unsavedSubtitle = t("dialogs.unsavedSubtitle", { name: "Plan" });
    const unsaved = unsavedChangesDialog("Plan has unsaved changes.", unsavedSubtitle);
    const unsavedRoot = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 3,
    });
    expect(unsavedRoot.querySelector(".dlg-sub")?.textContent).toBe(unsavedSubtitle);
    expect(unsavedRoot.querySelector(".d-notice.is-warn")?.textContent).toBe(
      t("dialogs.unsavedRecoveryNote"),
    );
    expect(button(unsavedRoot, t("dialogs.discardChanges"))?.classList.contains("is-danger")).toBe(
      true,
    );
    expect(button(unsavedRoot, t("common.save"))?.classList.contains("is-primary")).toBe(true);
    button(unsavedRoot, t("dialogs.discardChanges"))!.click();
    await expect(unsaved).resolves.toBe("discard");

    const cancelled = unsavedChangesDialog("Plan has unsaved changes.");
    await nextFrame();
    pressEscape();
    await expect(cancelled).resolves.toBe("cancel");
  });

  it("keeps text, depth and password validation in V5 form shells", async () => {
    const renamed = textDialog("Rename view", "Saved view", "Old", "Name");
    const textRoot = expectL3Shell(document.querySelector(".dlg.a-form"), {
      className: "a-form",
      archetype: "a-form",
      footer: 2,
    });
    const textInput = textRoot.querySelector<HTMLInputElement>(
      `[aria-label="${t("dialogs.textLabel")}"]`,
    )!;
    textInput.value = "  ";
    button(textRoot, t("common.apply"))!.click();
    await nextFrame();
    expect(textRoot.querySelector(".d-error[role=alert]")?.textContent).toBe(
      t("dialogs.textRequired"),
    );
    textInput.value = "  Revision A  ";
    button(textRoot, t("common.apply"))!.click();
    await expect(renamed).resolves.toBe("Revision A");

    const depth = depthDialog("mm", 2);
    const depthRoot = expectL3Shell(document.querySelector(".dlg.a-form"), {
      className: "a-form",
      archetype: "a-form",
      footer: 2,
    });
    expect(depthRoot.querySelector(".dlg-sub")?.textContent).toBe(t("dialogs.depth.subtitle"));
    const depthInput = depthRoot.querySelector<HTMLInputElement>(
      `[aria-label="${t("dialogs.depth.aria")}"]`,
    )!;
    expect(depthRoot.querySelector(".d-input-unit")?.textContent).toBe("mm");
    depthInput.value = "0";
    button(depthRoot, t("common.apply"))!.click();
    await nextFrame();
    expect(depthRoot.querySelector(".d-error")?.textContent).toBe(t("dialogs.depth.invalid"));
    depthInput.value = "4.5";
    button(depthRoot, t("common.apply"))!.click();
    await expect(depth).resolves.toBe(4.5);

    const unlocked = passwordDialog("Plan.pdf");
    const passwordRoot = expectL3Shell(document.querySelector(".dlg.a-form"), {
      className: "a-form",
      archetype: "a-form",
      footer: 2,
    });
    expect(passwordRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("dialogs.password.subtitle", { filename: "Plan.pdf" }),
    );
    const password = passwordRoot.querySelector<HTMLInputElement>('input[type="password"]')!;
    expect(passwordRoot.textContent).toContain("Plan.pdf");
    button(passwordRoot, t("common.unlock"))!.click();
    await nextFrame();
    expect(passwordRoot.querySelector(".d-error")?.textContent).toBe(t("dialogs.password.invalid"));
    password.value = "secret";
    button(passwordRoot, t("common.unlock"))!.click();
    await expect(unlocked).resolves.toBe("secret");
  });

  it("keeps calibration and manual-scale fields, presets, validation and return values", async () => {
    const calibrated = calibrationDialog({
      defaultUnit: "mm",
      hasMeasurements: true,
      pageCount: 2,
      currentPage: 1,
      initialKnownLength: 5,
    });
    const calibration = expectL3Shell(document.querySelector(".dlg.a-form"), {
      className: "a-form",
      archetype: "a-form",
      footer: 2,
    });
    const lengthInput = calibration.querySelector<HTMLInputElement>('input[type="number"]')!;
    const unitSelect = calibration.querySelector<HTMLSelectElement>("select.d-select")!;
    const labels = [...calibration.querySelectorAll<HTMLLabelElement>(".d-field .d-label")];
    expect(labels[0].htmlFor).toBe(lengthInput.id);
    expect(labels[1].htmlFor).toBe(unitSelect.id);
    expect(lengthInput.id).not.toBe("");
    expect(calibration.querySelectorAll(".d-check")[0]?.textContent).toContain(
      t("dialogs.calibration.applyAll", { count: 2 }),
    );
    const update = [...calibration.querySelectorAll<HTMLLabelElement>(".d-check")].find((row) =>
      row.textContent?.includes(t("dialogs.calibration.updateMeasurements")),
    )!;
    expect(update.querySelector<HTMLInputElement>("input")?.checked).toBe(true);
    lengthInput.value = "0";
    button(calibration, t("dialogs.calibration.setScale"))!.click();
    await nextFrame();
    expect(calibration.querySelector(".d-error")?.textContent).toBe(
      t("dialogs.calibration.invalid"),
    );
    lengthInput.value = "12";
    unitSelect.value = "m";
    calibration.querySelectorAll<HTMLInputElement>(".d-check input")[0]!.click();
    button(calibration, t("dialogs.calibration.setScale"))!.click();
    await expect(calibrated).resolves.toEqual({
      knownLength: 12,
      unit: "m",
      applyToAll: true,
      updateMeasurements: true,
    });

    const edited = calibrationDialog({
      defaultUnit: "mm",
      hasMeasurements: false,
      pageCount: 3,
      currentPage: 2,
      mode: "edit",
    });
    const editRoot = expectL3Shell(document.querySelector(".dlg.a-form"), {
      className: "a-form",
      archetype: "a-form",
      footer: 2,
    });
    expect(editRoot.querySelector(".d-check")).toBeNull();
    pressEscape();
    await expect(edited).resolves.toBeNull();

    const scaled = manualScaleDialog({
      currentPage: 1,
      pageCount: 2,
      hasMeasurements: true,
    });
    const manual = expectL3Shell(document.querySelector(".dlg.a-form"), {
      className: "a-form",
      archetype: "a-form",
      footer: 2,
    });
    const ratio = manual.querySelector<HTMLInputElement>('input[type="number"]')!;
    expect(manual.querySelectorAll(".d-copy")[1]?.textContent).toBe(
      t("dialogs.manual.invalidRatio"),
    );
    button(manual, "1:100")!.click();
    expect(ratio.value).toBe("100");
    expect(manual.querySelectorAll(".d-copy")[1]?.textContent).toContain("100");
    button(manual, t("dialogs.calibration.setScale"))!.click();
    await expect(scaled).resolves.toEqual({
      ratio: 100,
      applyToAll: false,
      updateMeasurements: true,
    });
  });

  it("shows the unsaved-recovery prompt and small warning prompts with their real choices", async () => {
    const recovery = recoveryDialog("Plan", "2026-10-01T10:00:00.000Z");
    const recoveryRoot = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 2,
    });
    expect(recoveryRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("dialogs.recovery.subtitle"),
    );
    expect(recoveryRoot.textContent).toContain("Plan");
    expect(recoveryRoot.querySelector(".d-card")?.textContent).toContain(
      t("dialogs.recovery.autosavedLabel"),
    );
    expect(button(recoveryRoot, t("common.discard"))?.classList.contains("is-ghost")).toBe(true);
    expect(button(recoveryRoot, t("common.restore"))?.classList.contains("is-primary")).toBe(true);
    button(recoveryRoot, t("common.restore"))!.click();
    await expect(recovery).resolves.toBe("restore");

    const lease = leaseConflictDialog(
      {
        instanceId: "other",
        projectId: "p1",
        openedAt: Date.parse("2026-10-01T10:00:00.000Z"),
        heartbeatAt: Date.now(),
        projectSha256: "abc",
        hostLabel: "Studio PC",
        appVersion: "1.1.0",
      },
      "Plan",
    );
    const leaseRoot = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 3,
    });
    expect(leaseRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("sessionRecovery.lease.subtitle", { name: "Plan" }),
    );
    expect(leaseRoot.querySelector(".d-notice.is-warn")?.textContent).toContain("Plan");
    expect(
      button(leaseRoot, t("sessionRecovery.lease.takeOver"))?.classList.contains("is-danger"),
    ).toBe(true);
    button(leaseRoot, t("sessionRecovery.lease.readOnly"))!.click();
    await expect(lease).resolves.toBe("readOnly");

    const large = largeAttachmentDialog(25 * 1024 * 1024);
    const largeRoot = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 3,
    });
    expect(largeRoot.querySelector(".dlg-sub")?.textContent).toBe(t("shareByEmail.largeSubtitle"));
    expect(largeRoot.querySelector(".d-notice.is-warn")?.textContent).toContain("25.0");
    button(largeRoot, t("shareByEmail.continue"))!.click();
    await expect(large).resolves.toBe("continue");

    const reveal = vi.fn(async () => undefined);
    const outcome = showOutcomeDialog(
      { status: "no_client", path: "/tmp/Plan.pdf", detail: "detail" },
      reveal,
    );
    const outcomeRoot = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 2,
    });
    expect(outcomeRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("shareByEmail.noClientSubtitle"),
    );
    expect(outcomeRoot.textContent).toContain("/tmp/Plan.pdf");
    button(outcomeRoot, t("shareByEmail.reveal"))!.click();
    await outcome;
    expect(reveal).toHaveBeenCalledWith("/tmp/Plan.pdf");

    const failedOutcome = showOutcomeDialog(
      { status: "failed", path: "/tmp/Plan.pdf", detail: "failed" },
      reveal,
    );
    const failedRoot = expectL3Shell(document.querySelector(".dlg.a-prompt"), {
      className: "a-prompt",
      archetype: "a-prompt",
      footer: 2,
    });
    expect(failedRoot.querySelector(".dlg-sub")?.textContent).toBe(
      t("shareByEmail.failedSubtitle"),
    );
    button(failedRoot, t("common.close"))!.click();
    await failedOutcome;
  });

  it("lists restore-link reasons and keeps the single relink/cancel decision", async () => {
    const decision = showRestoreLinkReport(
      [
        {
          documentId: "doc1",
          name: "Old.pdf",
          candidates: ["/old/Level.pdf"],
          resolvedPath: null,
          matched: null,
          reason: "staleAbsolute",
        },
        {
          documentId: "doc2",
          name: "No link.pdf",
          candidates: [],
          resolvedPath: null,
          matched: null,
          reason: "noLink",
        },
        {
          documentId: "doc3",
          name: "Missing.pdf",
          candidates: ["/work/Missing.pdf"],
          resolvedPath: null,
          matched: null,
          reason: "missing",
        },
      ],
      "/work/Plan.gridscalr",
      4,
    );
    const root = expectL3Shell(document.querySelector(".restore-links-dialog"), {
      className: "restore-links-dialog",
      archetype: "a-form",
      footer: 2,
    });
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(
      t("saveIntegrity.restoreLinksSubtitle", { missing: 3, total: 4 }),
    );
    const rows = [...root.querySelectorAll(".restore-links-row")].map(
      (row) => row.textContent ?? "",
    );
    expect(rows[0]).toContain("Old.pdf");
    expect(rows[1]).toContain(t("saveIntegrity.restoreNoLink", { name: "No link.pdf" }));
    expect(rows[2]).toContain("/work/Missing.pdf");
    expect(root.querySelector(".dlg-icon.is-warn")).not.toBeNull();
    expect(
      button(root, t("saveIntegrity.restoreLinksLocate"))?.classList.contains("is-primary"),
    ).toBe(true);
    button(root, t("saveIntegrity.restoreLinksLocate"))!.click();
    await expect(decision).resolves.toBe("relink");

    const cancelled = showRestoreLinkReport([], null);
    await nextFrame();
    pressEscape();
    await expect(cancelled).resolves.toBe("cancel");
  });
});
