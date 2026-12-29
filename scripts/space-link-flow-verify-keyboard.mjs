import assert from "node:assert/strict";
import { selectedIds, workspaceOpen } from "./space-link-flow-verify-helpers.mjs";

export async function verifyKeyboardFlows(page, workspace, rail, baseline) {
  const kitchenLink = rail.locator('[data-space-id="space_verify_kitchen"] .space-link-action');
  await kitchenLink.focus();
  await page.keyboard.press("Enter");
  let panel = page.locator(".space-link-flow-panel");
  await panel.waitFor({ state: "visible" });
  assert.equal(
    await page.evaluate(() => Boolean(document.activeElement?.closest(".space-link-flow-panel"))),
    true,
  );
  let selectedKeyboard = 0;
  let confirmedKeyboard = false;
  for (let step = 0; step < 90 && !confirmedKeyboard; step += 1) {
    const active = await page.evaluate(() => ({
      candidate: document.activeElement?.dataset?.spaceLinkCandidate ?? null,
      confirm:
        document.activeElement?.classList?.contains("space-link-flow-confirm") &&
        !document.activeElement.disabled,
    }));
    if (active.candidate && selectedKeyboard < 2) {
      await page.keyboard.press("Space");
      selectedKeyboard += 1;
      if (selectedKeyboard === 1) await page.keyboard.press("ArrowDown");
    } else if (active.confirm) {
      await page.keyboard.press("Enter");
      confirmedKeyboard = true;
    } else {
      await page.keyboard.press("Tab");
    }
  }
  assert.equal(confirmedKeyboard, true, "keyboard-only flow should reach and activate confirm");
  await workspaceOpen(page, workspace);
  assert.equal(
    await workspace.locator('[data-space-id="space_verify_kitchen"]').getAttribute("aria-selected"),
    "true",
  );
  const keyboardRevision = await page.evaluate(() => window.__gridscalr.store.revision);
  await page.evaluate(() => window.__gridscalr.store.undo());
  await page.waitForTimeout(140);
  assert.deepEqual(await selectedIds(page, ["item_floor_living", "item_verify_already"]), baseline);

  const beforeCancelRevision = await page.evaluate(() => window.__gridscalr.store.revision);
  await rail.locator('[data-space-id="space_verify_kitchen"] .space-link-action').focus();
  await page.keyboard.press("Enter");
  await panel.waitFor({ state: "visible" });
  for (let step = 0; step < 30; step += 1) {
    if (await page.evaluate(() => Boolean(document.activeElement?.dataset?.spaceLinkCandidate))) {
      break;
    }
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  await workspaceOpen(page, workspace);
  assert.equal(await page.evaluate(() => window.__gridscalr.store.revision), beforeCancelRevision);
  assert.equal(
    await page.evaluate(
      () => document.activeElement?.closest('[data-space-id="space_verify_kitchen"]') !== null,
    ),
    true,
    "Escape should restore focus to the originating row",
  );
  assert.equal(
    await workspace.locator('[data-space-id="space_verify_kitchen"]').getAttribute("aria-selected"),
    "true",
    "Escape should return to Utrymmen with the target space selected",
  );
  return {
    keyboardOnly: { selectedKeyboard, confirmed: true, undoRevision: keyboardRevision },
    keyboardCancel: { focusRestored: true, unchanged: true, targetSelected: true },
  };
}
