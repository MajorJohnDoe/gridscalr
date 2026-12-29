import assert from "node:assert/strict";
import { settlePage } from "./ui-harness.mjs";
import {
  openPreferencesAndToast,
  triggerToastViaPreferences,
  workspaceOpen,
} from "./space-link-flow-verify-helpers.mjs";

export async function verifyDesktopHint(page, panel) {
  const text = await panel.locator(".space-link-flow-hint").innerText();
  assert.match(text, /Esc/);
  assert.match(text, /Space\+drag/);
  assert.match(text, /middle-drag/);
  assert.match(text, /wheel/);
  assert.match(text, /Ctrl\/Cmd/);
  assert.doesNotMatch(text, /Tap measurements to select/);
  return { desktop: true, text };
}

export async function verifyCanonicalPanelState(page, panel, pattern) {
  assert.match(await panel.locator("#space-link-flow-body-reason").innerText(), pattern);
  assert.equal(await panel.locator("#space-link-flow-body-reason").count(), 1);
  assert.equal(
    await panel.locator(".space-link-flow-confirm-reason").evaluate((node) => node.hidden),
    true,
  );
  assert.equal(await panel.locator(".space-link-flow-confirm-reason").innerText(), "");
  assert.equal(
    await panel.locator(".space-link-flow-confirm").getAttribute("aria-describedby"),
    "space-link-flow-body-reason",
  );
  return true;
}

export async function verifySpacePan(page, panel) {
  const snapshot = () =>
    page.evaluate(() => ({
      panX: window.__gridscalr.store.ui.panX,
      panY: window.__gridscalr.store.ui.panY,
      selection: JSON.stringify(window.__gridscalr.store.ui.selection),
      selectedRows: document.querySelectorAll(".space-link-flow-selected-row").length,
    }));
  const before = await snapshot();
  await panel.focus();
  await page.keyboard.down("Space");
  const canvas = page.locator("#canvas-interaction");
  const box = await canvas.boundingBox();
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 48, startY + 32, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  await page.waitForFunction(
    (start) => {
      const ui = window.__gridscalr.store.ui;
      return ui.panX !== start.panX || ui.panY !== start.panY;
    },
    { panX: before.panX, panY: before.panY },
    { timeout: 2500 },
  );
  const afterRoot = await snapshot();
  assert.notEqual(
    afterRoot.panX,
    before.panX,
    "Space+drag from the focused panel root should pan X",
  );
  assert.notEqual(
    afterRoot.panY,
    before.panY,
    "Space+drag from the focused panel root should pan Y",
  );
  assert.equal(afterRoot.selection, before.selection);
  assert.equal(afterRoot.selectedRows, 0);

  const firstCandidate = panel.locator(".space-link-flow-candidate:not(:disabled)").first();
  const candidateId = await firstCandidate.getAttribute("data-space-link-candidate");
  assert.ok(candidateId, "panel should expose an enabled candidate");
  await firstCandidate.focus();
  const panBeforeButton = await snapshot();
  await page.keyboard.press("Space");
  await page.waitForFunction(
    (id) =>
      document
        .querySelector(`[data-space-link-candidate="${id}"]`)
        ?.getAttribute("aria-pressed") === "true",
    candidateId,
    { timeout: 2500 },
  );
  assert.equal(
    await panel
      .locator(`[data-space-link-candidate="${candidateId}"]`)
      .getAttribute("aria-pressed"),
    "true",
    "Space on the focused candidate should activate the button",
  );
  const afterButtonOn = await snapshot();
  assert.equal(afterButtonOn.panX, panBeforeButton.panX, "Space on a panel button must not pan");
  assert.equal(afterButtonOn.panY, panBeforeButton.panY, "Space on a panel button must not pan");
  await panel.locator(`[data-space-link-candidate="${candidateId}"]`).focus();
  await page.keyboard.press("Space");
  await page.waitForFunction(
    (id) =>
      document
        .querySelector(`[data-space-link-candidate="${id}"]`)
        ?.getAttribute("aria-pressed") === "false",
    candidateId,
    { timeout: 2500 },
  );
  assert.equal(
    await panel
      .locator(`[data-space-link-candidate="${candidateId}"]`)
      .getAttribute("aria-pressed"),
    "false",
    "second Space should toggle the candidate off",
  );
  const afterButtonOff = await snapshot();
  assert.equal(afterButtonOff.panX, panBeforeButton.panX);
  assert.equal(afterButtonOff.panY, panBeforeButton.panY);
  return {
    rootPanDelta: { x: afterRoot.panX - before.panX, y: afterRoot.panY - before.panY },
    rootKeptSelection: true,
    buttonActivated: true,
    buttonDidNotPan: true,
  };
}

export async function verifyToolChestLocked(page, panel) {
  const result = await page.evaluate(() => {
    const store = window.__gridscalr.store;
    const button = document.querySelector("[data-toolchest-btn]");
    const initialTab = store.ui.leftTab;
    const beforeRevision = store.revision;
    const items = () => store.project.layers.flatMap((layer) => layer.items).length;
    const beforeItems = items();
    const buttonDisabled = button?.getAttribute("aria-disabled") ?? null;
    let clickPrevented = false;
    if (button) {
      const click = new MouseEvent("click", { bubbles: true, cancelable: true });
      button.dispatchEvent(click);
      clickPrevented = click.defaultPrevented;
    }
    const panelAfterClick = Boolean(document.querySelector(".toolchest-panel"));
    const tabAfter = store.ui.leftTab;
    const canvas = document.getElementById("canvas-interaction");
    const transfer = new DataTransfer();
    transfer.setData(
      "application/x-gridscalr-tool",
      JSON.stringify({ source: "project", setId: "set_verify", toolId: "tool_verify" }),
    );
    canvas.dispatchEvent(
      new DragEvent("dragover", {
        bubbles: true,
        cancelable: true,
        dataTransfer: transfer,
      }),
    );
    const drop = new DragEvent("drop", {
      bubbles: true,
      cancelable: true,
      dataTransfer: transfer,
    });
    canvas.dispatchEvent(drop);
    return {
      buttonDisabled,
      clickPrevented,
      panelAfterClick,
      tabAfter,
      initialTab,
      dropEffect: transfer.dropEffect,
      dropPrevented: drop.defaultPrevented,
      beforeRevision,
      afterRevision: store.revision,
      beforeItems,
      afterItems: items(),
      live: document.querySelector(".space-link-flow-live")?.textContent ?? "",
    };
  });
  assert.equal(result.buttonDisabled, "true");
  assert.equal(result.clickPrevented, true);
  assert.equal(result.panelAfterClick, false);
  assert.equal(result.tabAfter, result.initialTab);
  assert.equal(result.dropEffect, "none");
  assert.equal(result.dropPrevented, true);
  assert.equal(result.afterRevision, result.beforeRevision);
  assert.equal(result.afterItems, result.beforeItems);
  assert.match(result.live, /Tool Chest tools are unavailable/);
  assert.equal(await panel.isVisible(), true);
  return {
    buttonDisabled: true,
    clickBlocked: true,
    dropRejected: true,
    revisionUnchanged: true,
    notice: true,
  };
}

export async function verifyToolChestUnlocked(page) {
  const button = page.locator("[data-toolchest-btn]");
  const disabled = await button.getAttribute("aria-disabled");
  assert.equal(disabled, null);
  await button.click();
  const panel = page.locator(".toolchest-panel");
  await panel.waitFor({ state: "visible" });
  await button.click();
  await panel.waitFor({ state: "hidden" });
  return { disabled, opened: true, closed: true };
}

export async function verifyToastStacking(page, workspace, rail) {
  await triggerToastViaPreferences(page);
  assert.ok((await page.locator(".toast").count()) > 0, "pre-toast should be visible");
  const revision = await page.evaluate(() => window.__gridscalr.store.revision);
  await rail.locator('[data-space-id="space_verify_kitchen"] .space-link-action').click();
  const panel = page.locator(".space-link-flow-panel");
  await panel.waitFor({ state: "visible" });
  assert.equal(await page.locator(".toast").count(), 0, "flow start must clear prior toasts");
  await panel.locator(".space-link-flow-candidate:not(:disabled)").first().click();
  const header = panel.locator(".space-link-flow-header");
  const headerBox = await header.boundingBox();
  await page.mouse.move(headerBox.x + 80, headerBox.y + 18);
  await page.mouse.down();
  const viewport = page.viewportSize();
  await page.mouse.move(viewport.width - 80, viewport.height - 28, { steps: 6 });
  await page.mouse.up();

  // A toast raised while a non-modal dialog is open stays visible above it.
  const prefs = await openPreferencesAndToast(page);
  const overDialog = await page.evaluate(() => {
    const stack = document.querySelector(".toast-stack");
    const toast = document.querySelector(".toast");
    const dialogLayer = document.querySelector(".dialog-layer");
    const toastRect = toast.getBoundingClientRect();
    const hit = document.elementFromPoint(
      toastRect.x + toastRect.width / 2,
      toastRect.y + toastRect.height / 2,
    );
    return {
      dialogPresent:
        Boolean(dialogLayer) && Boolean(dialogLayer.querySelector(".modal, .dlg, [role='dialog']")),
      toastHit: Boolean(hit && (hit === toast || toast.contains(hit))),
      stackZ: Number(getComputedStyle(stack).zIndex),
      dialogZ: dialogLayer ? Number(getComputedStyle(dialogLayer).zIndex) : null,
    };
  });
  assert.equal(overDialog.dialogPresent, true, "Preferences dialog should be open");
  assert.ok(
    overDialog.stackZ > overDialog.dialogZ,
    `toast ${overDialog.stackZ} must stay above dialog ${overDialog.dialogZ}`,
  );
  assert.equal(overDialog.toastHit, true, "toast should stay visible above the open dialog");
  await page.keyboard.press("Escape");
  await prefs.waitFor({ state: "detached" });
  await settlePage(page);

  const layers = await page.evaluate(() => {
    const panelNode = document.querySelector(".space-link-flow-panel");
    const footer = panelNode.querySelector(".space-link-flow-actions");
    const stack = document.querySelector(".toast-stack");
    const toast = document.querySelector(".toast");
    const panelRect = panelNode.getBoundingClientRect();
    const footerRect = footer.getBoundingClientRect();
    const toastRect = toast.getBoundingClientRect();
    const overlaps = (a, b) =>
      a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const pointIn = (node) => {
      const rect = node.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return Boolean(hit && node.contains(hit));
    };
    return {
      panelZ: Number(getComputedStyle(panelNode).zIndex),
      stackZ: Number(getComputedStyle(stack).zIndex),
      overlapsPanel: overlaps(panelRect, toastRect),
      overlapsFooter: overlaps(footerRect, toastRect),
      toastVisible: pointIn(toast),
      confirmTop: pointIn(document.querySelector(".space-link-flow-confirm")),
      cancelTop: pointIn(document.querySelector(".space-link-flow-cancel")),
    };
  });
  assert.ok(
    layers.stackZ > layers.panelZ,
    `toast ${layers.stackZ} must stay above panel ${layers.panelZ}`,
  );
  assert.equal(layers.toastVisible, true, "flow toast should remain visible");
  assert.equal(layers.overlapsPanel, false, "toast lane should avoid the dragged panel");
  assert.equal(layers.overlapsFooter, false, "toast lane should avoid the panel footer");
  assert.equal(layers.confirmTop, true);
  assert.equal(layers.cancelTop, true);
  await panel.locator(".space-link-flow-confirm").click({ trial: true });
  await panel.locator(".space-link-flow-cancel").click();
  await workspaceOpen(page, workspace);
  assert.equal(await page.evaluate(() => window.__gridscalr.store.revision), revision);
  return {
    clearedOnStart: true,
    toastPresent: true,
    panelZ: layers.panelZ,
    stackZ: layers.stackZ,
    dialogZ: overDialog.dialogZ,
    toastAboveDialog: true,
    toastVisible: true,
    footerClear: true,
    confirmClickable: true,
    cancelClickable: true,
  };
}
