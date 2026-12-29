import assert from "node:assert/strict";
import { resolve } from "node:path";
import { openFlow, workspaceOpen } from "./space-link-flow-verify-helpers.mjs";
import { verifyCanonicalPanelState } from "./space-link-flow-verify-interactions.mjs";

export async function verifyEmptyStates(page, workspace, rail, outDir) {
  let panel = await openFlow(page, rail, "space_verify_empty", "unlink");
  assert.match(await panel.innerText(), /available to unlink/);
  const emptyUnlinkCanonical = await verifyCanonicalPanelState(page, panel, /available to unlink/);
  await page.screenshot({ path: resolve(outDir, "verify-empty-unlink.png") });
  assert.equal(await panel.locator(".space-link-flow-confirm").isDisabled(), true);
  await page.keyboard.press("Escape");
  await workspaceOpen(page, workspace);

  panel = await openFlow(page, rail, "space_verify_full", "link");
  await page.evaluate(() => window.__gridscalr.store.setPage(3));
  await page.waitForFunction(() =>
    document.querySelector("#space-link-flow-body-reason")?.textContent?.includes("can be linked"),
  );
  assert.match(await panel.innerText(), /can be linked/);
  const emptyLinkCanonical = await verifyCanonicalPanelState(page, panel, /can be linked/);
  await page.screenshot({ path: resolve(outDir, "verify-empty-link.png") });
  await page.evaluate(() => window.__gridscalr.store.setPage(4));
  await page.waitForFunction(() =>
    document
      .querySelector("#space-link-flow-body-reason")
      ?.textContent?.includes("No area measurements on this page"),
  );
  assert.match(await panel.innerText(), /No area measurements on this page/);
  assert.equal(await panel.locator(".space-link-flow-confirm").isDisabled(), true);
  const emptyPageCanonical = await verifyCanonicalPanelState(
    page,
    panel,
    /No area measurements on this page/,
  );
  await page.keyboard.press("Escape");
  await workspaceOpen(page, workspace);
  await page.evaluate(() => window.__gridscalr.store.setPage(1));
  return {
    emptyUnlinkCanonical,
    emptyLinkCanonical,
    emptyPageCanonical,
    emptyStates: { unlink: true, allLinked: true, noArea: true },
  };
}
