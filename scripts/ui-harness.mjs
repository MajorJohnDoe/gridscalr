import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { captureLabels } from "./docs-capture-labels.mjs";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function findAvailablePort(preferred) {
  for (let port = preferred; port < preferred + 100; port += 1) {
    const available = await new Promise((resolve) => {
      const probe = createServer();
      probe.once("error", () => resolve(false));
      probe.once("listening", () => probe.close(() => resolve(true)));
      probe.listen({ port, host: "127.0.0.1", exclusive: true });
    });
    if (available) return port;
  }
  throw new Error(`No free local port between ${preferred} and ${preferred + 99}.`);
}

export async function startVite({ port: preferredPort = 1420 } = {}) {
  const port = await findAvailablePort(preferredPort);
  let output = "";
  const viteCommand = resolve(
    repoRoot,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "vite.cmd" : "vite",
  );
  const server = spawn(
    viteCommand,
    ["--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, BROWSER: "none" },
      shell: process.platform === "win32",
    },
  );
  server.stdout.on("data", (chunk) => {
    output += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    output += chunk.toString();
  });

  const base = `http://127.0.0.1:${port}`;
  try {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      if (server.exitCode !== null) {
        throw new Error(`Vite exited before the UI test started.\n${output}`);
      }
      try {
        const response = await fetch(base);
        if (response.ok) break;
      } catch {
        // Keep waiting for Vite to listen.
      }
      await new Promise((resolveWait) => setTimeout(resolveWait, 250));
    }
    if (Date.now() >= deadline) {
      throw new Error(`Vite did not start within 30 seconds.\n${output}`);
    }
  } catch (error) {
    if (server.exitCode === null) server.kill();
    throw error;
  }

  return {
    base,
    port,
    server,
    output: () => output,
    async stop() {
      if (server.exitCode !== null) return;
      server.kill();
      await new Promise((resolveWait) => setTimeout(resolveWait, 200));
    },
  };
}

export async function launchBrowser(options = {}) {
  try {
    return await chromium.launch(options);
  } catch (error) {
    throw new Error(
      `Could not launch Chromium. Run "npx playwright install chromium" once and try again.\n${error}`,
      { cause: error },
    );
  }
}

export async function waitForApp(page) {
  await page.locator(".app-shell").waitFor();
  await page.waitForFunction(
    () => !document.querySelector(".canvas-loading")?.classList.contains("is-visible"),
  );
  await page.waitForTimeout(350);
}

/** Lets fonts, animations and transitions reach their final state before a screenshot. */
export async function settlePage(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const animations = document.getAnimations?.() ?? [];
    await Promise.all(
      animations
        .filter((animation) => {
          const timing = animation.effect?.getComputedTiming?.();
          return timing?.endTime !== undefined && Number.isFinite(timing.endTime);
        })
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
}

export async function waitForToastsGone(page) {
  await page.waitForFunction(() => !document.querySelector(".toast"), null, { timeout: 7000 });
}

/**
 * Seeds the browser-fallback recent list so the welcome screen and Preferences
 * have real rows. Reload after calling it: the welcome screen is rendered from
 * the stored list at startup.
 */
export async function seedRecentEntries(page) {
  await page.evaluate(() => {
    const at = new Date().toISOString();
    localStorage.setItem(
      "gridscalr.recent.v1",
      JSON.stringify([
        { kind: "project", path: "C:\\plans\\demo.gridscalr", name: "Demo project", at },
        { kind: "pdf", path: "C:\\plans\\plan.pdf", name: "plan.pdf", at },
      ]),
    );
  });
}

/**
 * Opens the deterministic demo project through the browser fallback. The
 * project starts as a recovery snapshot so no native file paths are required.
 */
/**
 * Stable schedule ids the browser gates and the capture flow select. The
 * bundled demo already ships the measurement schedule, so the seed helper only
 * adds the space schedule and the placed table that the demo does not carry.
 */
export const DEMO_MEASURE_SCHEDULE_ID = "sched_demo_quantities";
export const HARNESS_SPACE_SCHEDULE_ID = "sched_harness_spaces";

export async function openDemoProject(page, { base, labels = captureLabels("en") } = {}) {
  if (!base) throw new Error("openDemoProject requires a base URL.");
  const projectPath = resolve(repoRoot, "fixtures", "demo-project.gridscalr");
  const pdfPath = resolve(repoRoot, "fixtures", "industrial-plan.pdf");
  const project = JSON.parse(await readFile(projectPath, "utf8"));

  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.locator(".app-shell").waitFor();
  await page.evaluate(
    (payload) => {
      localStorage.setItem("gridscalr.autosave.v1", JSON.stringify(payload));
    },
    { project, projectPath: null, savedAt: new Date().toISOString() },
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: labels.recoveryCenterButton }).waitFor();
  await page.getByRole("button", { name: labels.recoveryCenterButton }).click();
  const recoveryDialog = page.getByRole("dialog", { name: labels.recoveryCenterDialog });
  await recoveryDialog.waitFor();
  // Restore acts on the selected record only, so pick the autosave first.
  await recoveryDialog.locator('.recovery-row input[type="radio"]').first().check();
  const chooserPromise = page.waitForEvent("filechooser");
  await recoveryDialog.getByRole("button", { name: labels.restoreSelected }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(pdfPath);

  await page.getByText(project.name).first().waitFor();
  await waitForApp(page);
  await waitForToastsGone(page);
  return project;
}

/**
 * Pins one page card as a tab with the quick second-click gesture. Both clicks
 * are dispatched in one in-page task, so the pair is always inside the pin
 * window and the helper never depends on runner timing.
 */
export async function pinPageCard(page, pageNumber) {
  await page.evaluate((pageNumber) => {
    const click = () => {
      const card = document.querySelector(`.page-card[data-page="${pageNumber}"]`);
      if (!card) throw new Error(`missing page card ${pageNumber}`);
      card.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    };
    click();
    click();
  }, pageNumber);
  await page.waitForFunction(
    () => document.querySelectorAll(".open-page-tab-cell.is-preview").length === 0,
  );
}

/**
 * Gives the open-pages row two tabs: page 1 is pinned with a quick click pair
 * and page 2 becomes the preview. Used by the accessibility and touch-target
 * gates so the close controls are part of the measured shell.
 */
export async function createTwoOpenPages(page) {
  if ((await page.locator(".page-card").count()) === 0) {
    await page.locator('.dock-tab[data-tab="pages"]').click();
  }
  await page.locator(".page-card").first().waitFor();
  await pinPageCard(page, 1);
  await page.evaluate(() => {
    const card = document.querySelector('.page-card[data-page="2"]');
    if (!card) throw new Error("missing page card 2");
    card.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelectorAll(".open-page-tab-cell").length === 2);
}

export async function openMarkupsItem(page, itemId, kind = "all", labels = captureLabels("en")) {
  const panel = page.locator(".markups-panel");
  if (!(await panel.isVisible())) {
    await page.locator(".tool-markups").click();
  }
  await panel.waitFor({ state: "visible" });
  // The table is virtualised; a row outside the rendered window cannot be
  // clicked. Reset the saved scroll so a helper always starts from the top.
  const wrap = panel.locator(".markups-table-wrap");
  if (await wrap.count()) await wrap.evaluate((node) => (node.scrollTop = 0));
  if (kind !== "all") {
    await panel.getByLabel(labels.filterMarkupsByType).selectOption(kind);
  }

  await panel.locator(`[data-item-id="${itemId}"]`).click();
  await page.waitForTimeout(120);
  if (await panel.isVisible()) {
    await panel.getByRole("button", { name: labels.closeMarkupsList }).click();
    await panel.waitFor({ state: "hidden" });
  }
  await waitForApp(page);
}

/**
 * Seeds one measurement-scope text field with a default value, so the field
 * editor, the inspector section and the accessibility gates have content to
 * inspect. It goes through the store, exactly like the editor does.
 */
export async function seedCustomField(page) {
  await page.evaluate(() => {
    const store = window.__gridscalr?.store;
    if (!store?.project) return;
    store.mutate((project) => {
      const fireClass = project.fieldDefinitions.find((field) => field.key === "fireClass");
      const fireId = fireClass?.id ?? "field_harness";
      if (!fireClass) {
        project.fieldDefinitions.push({
          id: fireId,
          key: "fireClass",
          label: "Fire class",
          type: "text",
          scope: "measurement",
          order: 0,
          defaultValue: "EI30",
        });
      }
      if (!project.fieldDefinitions.some((field) => field.key === "condition")) {
        project.fieldDefinitions.push({
          id: "field_harness_condition",
          key: "condition",
          label: "Condition",
          type: "enum",
          scope: "measurement",
          order: 1,
          options: [
            { id: "good", label: "Good" },
            { id: "repair", label: "Needs repair" },
          ],
          defaultValue: "good",
        });
      }
      const set = project.fieldSets.find((entry) => entry.name === "Fire data");
      if (set) {
        if (!set.fieldIds.includes(fireId)) set.fieldIds.unshift(fireId);
        if (!set.fieldIds.includes("field_harness_condition")) {
          set.fieldIds.push("field_harness_condition");
        }
        return;
      }
      project.fieldSets.push({
        id: "fset_harness",
        name: "Fire data",
        scope: "measurement",
        fieldIds: [fireId, "field_harness_condition"],
      });
    }, "change");
  });
  await settlePage(page);
}

/**
 * Opens Utrymmen through the legacy View → Spaces alias and returns the
 * unified workspace `.tws` root. The helper name is kept for existing callers
 * even though the old `.spaces-window` dialog is no longer a production entry;
 * callers close the workspace with `closeTakeoffWorkspace`.
 */
export async function openSpacesRegister(page, labels = captureLabels("en")) {
  await page.getByRole("menuitem", { name: labels.viewMenu }).click();
  await page.getByRole("menuitem", { name: labels.spacesMenuItem }).click();
  const workspace = page.locator(".tws");
  await workspace.waitFor({ state: "visible" });
  await workspace.locator("#tws-view-spaces").waitFor({ state: "visible" });
  return workspace;
}

/**
 * Opens Beställning through the legacy Ctrl+Alt+Q alias and returns the
 * unified workspace `.tws` root with its order view visible. Callers close the
 * workspace with `closeTakeoffWorkspace` (Escape does not close it).
 */
export async function openOrderWorkspace(page) {
  await page.keyboard.press("Control+Alt+q");
  const workspace = page.locator(".tws");
  await workspace.waitFor({ state: "visible" });
  await workspace.locator("#tws-view-order").waitFor({ state: "visible" });
  return workspace;
}

/**
 * Seeds a small space register (building → floor → two rooms) and links the
 * demo's first area measurement to the first room, so the register, the area
 * badge and the accessibility gates have content to inspect.
 */
export async function seedSpaces(page) {
  await page.evaluate(() => {
    const store = window.__gridscalr?.store;
    if (!store?.project) return;
    store.mutate((project) => {
      if (project.spaces.length) return;
      const now = new Date().toISOString();
      const space = (id, kind, name, extra) => ({
        id,
        kind,
        name,
        areaMode: "measured",
        createdAt: now,
        updatedAt: now,
        ...extra,
      });
      const building = space("space_harness_building", "building", "Main building", {});
      const floor = space("space_harness_floor", "floor", "Ground floor", {
        parentId: building.id,
      });
      const kitchen = space("space_harness_kitchen", "room", "Kitchen", {
        parentId: floor.id,
        number: "101",
      });
      const storage = space("space_harness_storage", "room", "Storage", {
        parentId: floor.id,
        number: "102",
        areaMode: "manual",
        areaM2: 12.5,
      });
      project.spaces.push(building, floor, kitchen, storage);
      const item = project.layers
        .flatMap((layer) => layer.items)
        .find((entry) => entry.kind === "area");
      if (item) item.spaceId = kitchen.id;
    }, "change");
  });
  await settlePage(page);
}

/**
 * Adds explicit card sources plus the space takeoff table and placed table the
 * bundled demo does not ship, so the cards, the live table, the builder and the
 * card-sources dialog all have content to inspect in the browser gates. The
 * demo's own measurement schedule is reused when present.
 */
export async function seedSchedules(page) {
  await page.evaluate(() => {
    const store = window.__gridscalr?.store;
    if (!store?.project) return;
    store.mutate((project) => {
      const now = new Date().toISOString();
      const wall = project.categories.find((category) => category.name === "Wall");
      if (wall) wall.summaryRole = "wall";
      const door = project.countTypes?.find((type) => type.id === "door");
      if (door) door.summaryRole = "door";
      let measurement = project.schedules.find((schedule) => schedule.source === "measurements");
      if (!measurement) {
        measurement = {
          id: "sched_demo_quantities",
          name: "Wall schedule",
          source: "measurements",
          rowMode: "items",
          columns: [
            { id: "col_1", field: "label", visible: true, width: 22 },
            { id: "col_2", field: "category", visible: true, width: 14 },
            { id: "col_3", field: "value", visible: true, width: 14, format: "unit" },
            { id: "col_4", field: "unit", visible: true, width: 8 },
          ],
          filters: { itemKinds: ["length", "area"] },
          groupBy: "category",
          totals: [{ field: "value", op: "sum" }],
          createdAt: now,
          updatedAt: now,
        };
        project.schedules.push(measurement);
      }
      if (!project.schedules.some((schedule) => schedule.source === "spaces")) {
        project.schedules.push({
          id: "sched_harness_spaces",
          name: "Room schedule",
          source: "spaces",
          rowMode: "items",
          columns: [
            { id: "col_1", field: "name", visible: true },
            { id: "col_2", field: "number", visible: true },
            { id: "col_3", field: "area", visible: true, format: "unit" },
          ],
          filters: {},
          totals: [{ field: "area", op: "sum" }],
          createdAt: now,
          updatedAt: now,
        });
      }
      const draw = project.layers.find((layer) => layer.kind === "draw");
      const page = project.pages[0];
      if (draw && page && !draw.items.some((item) => item.kind === "schedule")) {
        draw.items.push({
          id: "item_sched_harness",
          pageId: page.id,
          kind: "schedule",
          points: [
            { x: 520, y: 380 },
            { x: 880, y: 550 },
          ],
          color: draw.color,
          strokeWidth: 1,
          scheduleId: measurement.id,
          rowStart: 0,
          rowLimit: 8,
          showHeader: true,
          showTotals: true,
          createdAt: now,
          updatedAt: now,
        });
      }
    }, "change");
  });
  await settlePage(page);
}

/**
 * Seeds one project Tool Chest set with a content-addressed PNG image tool and
 * a sanitized SVG tool, so the accessibility, touch-target, UI-scale, canvas
 * and visual gates inspect the real tiles, thumbnails and override UI.
 */
export async function seedToolChest(page) {
  await page.evaluate(async () => {
    const store = window.__gridscalr?.store;
    if (!store?.project) return;
    const data =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const bytes = Uint8Array.from(atob(data.split(",")[1]), (char) => char.charCodeAt(0));
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = [...new Uint8Array(digest)]
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("");
    const canonical = (value) => {
      if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
      if (value && typeof value === "object") {
        return `{${Object.keys(value)
          .filter((key) => value[key] !== undefined)
          .sort()
          .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
          .join(",")}}`;
      }
      return JSON.stringify(value) ?? "null";
    };
    const svgArtwork = {
      version: 1,
      viewBox: { x: 0, y: 0, width: 24, height: 24 },
      elements: [
        {
          type: "rect",
          x: 2,
          y: 2,
          width: 20,
          height: 20,
          rx: 3,
          style: { fill: "#e30613" },
        },
      ],
      elementCount: 1,
      pathPointCount: 0,
      maxDepth: 1,
    };
    const svgBytes = new TextEncoder().encode(canonical(svgArtwork));
    const svgDigest = await crypto.subtle.digest("SHA-256", svgBytes);
    const svgHash = [...new Uint8Array(svgDigest)]
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("");
    store.mutate((project) => {
      const now = new Date().toISOString();
      project.assets.asset_harness_decal = {
        id: "asset_harness_decal",
        name: "Decal.png",
        kind: "png",
        mime: "image/png",
        sha256,
        width: 1,
        height: 1,
        byteSize: bytes.length,
        data,
      };
      project.assets.asset_harness_svg = {
        id: "asset_harness_svg",
        name: "Sign.svg",
        kind: "svg",
        mime: "image/svg+xml",
        sha256: svgHash,
        width: 24,
        height: 24,
        byteSize: svgBytes.length,
        data: "",
        svg: svgArtwork,
      };
      project.toolChest = {
        version: 1,
        sets: [
          {
            id: "set_harness_media",
            name: "Site media",
            icon: "toolbox",
            tags: ["media"],
            favorite: false,
            order: 0,
            revision: 1,
            updatedAt: now,
            tools: [
              {
                id: "tool_harness_decal",
                name: "Decal",
                type: "image",
                mode: "copy",
                payload: {
                  assetHash: sha256,
                  assetKind: "png",
                  widthPt: 30,
                  heightPt: 30,
                  imageMode: "background",
                  opacity: 0.8,
                },
                tags: ["media"],
                favorite: false,
                createdAt: now,
                updatedAt: now,
              },
              {
                id: "tool_harness_svg",
                name: "Sign",
                type: "svg",
                mode: "copy",
                payload: {
                  assetHash: svgHash,
                  assetKind: "svg",
                  widthPt: 18,
                  heightPt: 18,
                },
                tags: ["media"],
                favorite: false,
                createdAt: now,
                updatedAt: now,
              },
              {
                id: "tool_harness_selection",
                name: "Combined note",
                type: "selection",
                mode: "copy",
                payload: {
                  selection: {
                    version: 1,
                    anchor: { x: 0, y: 0 },
                    items: [
                      {
                        kind: "rect",
                        points: [
                          { x: 0, y: 0 },
                          { x: 30, y: 20 },
                        ],
                        color: "#e30613",
                        strokeWidth: 2,
                      },
                      {
                        kind: "text",
                        points: [{ x: 4, y: 6 }],
                        color: "#1a2024",
                        strokeWidth: 1,
                        text: "Note",
                        fontSize: 10,
                      },
                    ],
                  },
                },
                tags: ["composition"],
                favorite: false,
                createdAt: now,
                updatedAt: now,
              },
            ],
          },
        ],
      };
    }, "change");
  });
  await settlePage(page);
}

/**
 * Adds an empty project set with one empty subgroup after `seedToolChest`, so
 * the accessibility gate inspects the manager's empty-set teaching state (drop
 * zone, real file/action buttons and subgroup chips) in every palette without
 * changing the non-empty seeded set other gates rely on.
 */
export async function seedEmptyToolChestSet(page) {
  await page.evaluate(() => {
    const store = window.__gridscalr?.store;
    if (!store?.project) return;
    store.mutate((project) => {
      project.toolChest ??= { version: 1, sets: [] };
      if (project.toolChest.sets.some((set) => set.id === "set_harness_empty")) return;
      const now = new Date().toISOString();
      project.toolChest.sets.push({
        id: "set_harness_empty",
        name: "Empty set",
        icon: "toolbox",
        tags: [],
        favorite: false,
        order: project.toolChest.sets.length,
        revision: 1,
        updatedAt: now,
        groups: [{ id: "toolgroup_harness_empty", name: "Empty group", order: 0 }],
        tools: [],
      });
    }, "change");
  });
  await settlePage(page);
}

/**
 * Selects two visible drawing items on the same page and opens the
 * “Save as selection tool…” dialog through the real context menu, so the
 * accessibility, touch-target, UI-scale and visual gates inspect the dialog.
 */
export async function openSelectionToolSaveDialog(page, labels = captureLabels("en")) {
  await page.evaluate(() => {
    const store = window.__gridscalr?.store;
    const project = store?.project;
    if (!store || !project) return;
    const drawLayers = project.layers.filter(
      (layer) => layer.kind === "draw" && layer.visible !== false,
    );
    for (const layer of drawLayers) {
      for (const item of layer.items) {
        if (item.kind === "schedule" || item.visible === false) continue;
        const pageIndex = project.pages.findIndex((record) => record.id === item.pageId);
        if (pageIndex < 0) continue;
        const others = drawLayers.flatMap((candidate) =>
          candidate.items
            .filter(
              (entry) =>
                entry.pageId === item.pageId &&
                entry.id !== item.id &&
                entry.kind !== "schedule" &&
                entry.visible !== false,
            )
            .map((entry) => ({ layerId: candidate.id, itemId: entry.id })),
        );
        if (!others.length) continue;
        store.setPage(pageIndex + 1);
        store.setTool("select");
        store.clearSelection();
        store.setSelectionMany([{ layerId: layer.id, itemId: item.id }, others[0]]);
        return;
      }
    }
  });
  await settlePage(page);
  const canvas = page.locator("#canvas-interaction");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("the interaction canvas should have a bounding box");
  await page.mouse.click(box.x + 8, box.y + 8, { button: "right" });
  const menu = page.locator(".popover:not(.popover-submenu)").last();
  await menu.waitFor();
  await menu.locator(".popover-item").filter({ hasText: labels.saveSelectionAsTool }).click();
  const dialog = page.getByRole("dialog", { name: labels.selectionSaveDialog });
  await dialog.waitFor();
  return dialog;
}

/**
 * Opens the Tool Chest SVG result dialog with one sanitizer-rejected file
 * through the real picker, so the browser fallback gates inspect the disabled
 * raw SVG fallback action and its visible desktop-only explanation.
 */
export async function openRawSvgFallbackResultDialog(page) {
  const panel = page.locator(".toolchest-panel");
  if ((await panel.count()) === 0) {
    await page.locator("[data-toolchest-btn]").click();
    await panel.waitFor();
  }
  const addSvg = page.locator(".toolchest-set-svg-btn").first();
  await addSvg.waitFor();
  const chooserPromise = page.waitForEvent("filechooser");
  await addSvg.click();
  const chooser = await chooserPromise;
  await chooser.setFiles({
    name: "Complex.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><text x="1" y="10">Complex fallback</text></svg>',
      "utf8",
    ),
  });
  const dialog = page.getByRole("dialog", { name: "SVG tool results" });
  await dialog.waitFor();
  return dialog;
}

/**
 * Removes every saved takeoff table and its placements so the Takeoff tab
 * renders the no-table preview. Only the documentation capture uses it: the demo
 * project ships one table, and the preview state must be documented from the
 * real panel rather than a mock screen.
 */
export async function clearSchedules(page) {
  await page.evaluate(() => {
    const store = window.__gridscalr?.store;
    const project = store?.project;
    if (!store || !project) return;
    // Replace the project rather than mutate it: the documented preview must be
    // a clean project that has no table, not an edited project that lost one.
    const next = JSON.parse(JSON.stringify(project));
    next.schedules = [];
    for (const layer of next.layers) {
      layer.items = layer.items.filter((item) => item.kind !== "schedule");
    }
    store.setProject(next, store.projectPath ?? null, false);
  });
  await settlePage(page);
}

/**
 * Opens the unified takeoff workspace on its Mängdscheman view and returns the
 * `.tws` root. From the dock it clicks the stable `.schedules-takeoff-workspace`
 * class (its localized label changes to "Open workspace" in L3c2b, so do not
 * match the label). An already-open workspace is reused and switched to the
 * schedules view so nested-dialog helpers stay deterministic.
 */
export async function openWorkspaceSchedules(page) {
  const workspace = page.locator(".tws");
  if (await workspace.isVisible().catch(() => false)) {
    const schedulesView = workspace.locator("#tws-view-schedules");
    if (!(await schedulesView.isVisible().catch(() => false))) {
      await workspace.locator('[data-tws-tab="schedules"]').click();
    }
    await schedulesView.waitFor({ state: "visible" });
    return workspace;
  }
  const summary = await openSummaryTab(page);
  await summary.locator(".schedules-takeoff-workspace").click();
  await workspace.waitFor({ state: "visible" });
  await workspace.locator("#tws-view-schedules").waitFor({ state: "visible" });
  return workspace;
}

/**
 * Clicks a control inside the schedules rail, opening the narrow-layout rail
 * drawer first when the viewport is below 1200 px. The caller decides whether
 * to dismiss a drawer that stays open behind a dialog.
 */
async function clickSchedulesRailControl(page, workspace, locator) {
  if (await locator.isVisible().catch(() => false)) {
    await locator.click();
    return;
  }
  const toggle = workspace.locator('[data-tws-layout-toggle="rail"]');
  if ((await toggle.count()) === 0 || !(await toggle.isVisible().catch(() => false))) {
    await locator.click();
    return;
  }
  await toggle.click();
  await locator.waitFor({ state: "visible" });
  await locator.click();
}

/**
 * Opens the workspace Mängdscheman view with one saved schedule selected in
 * the rail. Callers dismiss any nested dialog and then close the workspace
 * with `closeTakeoffWorkspace`; helpers never background-close it.
 */
export async function openWorkspaceSchedule(page, scheduleId) {
  const workspace = await openWorkspaceSchedules(page);
  const selector = `.tws-sched-item[data-schedule-id=${JSON.stringify(scheduleId)}]`;
  const scheduleItem = workspace.locator(selector);
  if ((await scheduleItem.getAttribute("aria-pressed").catch(() => null)) !== "true") {
    const toggle = workspace.locator('[data-tws-layout-toggle="rail"]');
    const openedRail =
      !(await scheduleItem.isVisible().catch(() => false)) &&
      (await toggle.isVisible().catch(() => false));
    await clickSchedulesRailControl(page, workspace, scheduleItem);
    if (openedRail) {
      const scrim = workspace.locator(".tws-drawer-scrim");
      if (await scrim.isVisible().catch(() => false)) await page.keyboard.press("Escape");
    }
  }
  const selected = workspace.locator(`${selector}[aria-pressed="true"]`);
  const narrow = await workspace
    .locator('[data-tws-layout-toggle="rail"]')
    .isVisible()
    .catch(() => false);
  await selected.waitFor({ state: narrow ? "attached" : "visible" });
  return workspace;
}

/**
 * Opens the Place takeoff table dialog over the workspace Mängdscheman view
 * with the demo measurement schedule selected. Callers dismiss the dialog and
 * then close the workspace with `closeTakeoffWorkspace`.
 */
export async function openSchedulePlacementDialog(page) {
  const workspace = await openWorkspaceSchedule(page, DEMO_MEASURE_SCHEDULE_ID);
  await workspace.locator("#tws-sched-place").click();
  const dialog = page.getByRole("dialog", { name: "Place takeoff table on drawing" });
  await dialog.waitFor();
  return dialog;
}

/**
 * Opens the schedule CSV import dialog over the workspace Mängdscheman view
 * through its overflow action and the real file picker with one changed label.
 * Callers dismiss the dialog and then close the workspace.
 */
export async function openScheduleCsvImport(page, labels = captureLabels("en")) {
  const workspace = await openWorkspaceSchedule(page, DEMO_MEASURE_SCHEDULE_ID);
  const itemId = await page.evaluate(() => {
    const project = window.__gridscalr?.store.project;
    if (!project) return "";
    for (const layer of project.layers) {
      const item = layer.items.find((entry) => entry.kind === "length" || entry.kind === "area");
      if (item) return item.id;
    }
    return "";
  });
  if (!itemId) throw new Error("the demo project has no measurement for the CSV import");
  const csv = `ID;Typ;Label [label]\r\n${itemId};item;Imported label\r\n`;
  const chooserPromise = page.waitForEvent("filechooser");
  await workspace.locator("#tws-sched-more").click();
  await page.locator(".tws-sched-action-import").click();
  const chooser = await chooserPromise;
  await chooser.setFiles({
    name: "schedule.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv, "utf8"),
  });
  const dialog = page.getByRole("dialog", { name: labels.importCsvDialog });
  await dialog.waitFor();
  return dialog;
}

/**
 * Selects the seeded placed table and shows Properties, so the placed-table
 * inspector section is inspectable after the Takeoff tab is closed.
 */
export async function openPlacedTableInspector(page) {
  await page.evaluate(() => {
    const store = window.__gridscalr?.store;
    const project = store?.project;
    if (!store || !project) return;
    const layer = project.layers.find((entry) =>
      entry.items.some((item) => item.id === "item_sched_harness"),
    );
    if (layer) store.setSelection({ layerId: layer.id, itemId: "item_sched_harness" });
  });
  const summary = page.locator(".schedules-panel");
  if (await summary.isVisible()) {
    await page.keyboard.press("Control+Alt+s");
    await summary.waitFor({ state: "detached" });
  }
  const section = page.locator(".selection-section");
  await section.waitFor({ state: "visible" });
  return section;
}

/**
 * Opens the new-takeoff-table builder over the workspace Mängdscheman view.
 * The returned locator is the builder dialog (role dialog + stable class), so
 * it works in any active locale. Callers dismiss the dialog and then close the
 * workspace.
 */
export async function openScheduleBuilder(page) {
  const workspace = await openWorkspaceSchedules(page);
  await clickSchedulesRailControl(page, workspace, workspace.locator("#tws-sched-new"));
  const dialog = page.locator('[role="dialog"].schedules-builder-window');
  await dialog.waitFor({ state: "visible" });
  return dialog;
}

/**
 * Opens the "New takeoff job" template wizard from the workspace
 * Mängdscheman view. Callers dismiss the wizard and then close the workspace.
 */
export async function openTakeoffTemplateWizard(page) {
  const workspace = await openWorkspaceSchedules(page);
  await workspace.locator("#tws-sched-wizard").click();
  const dialog = page.locator(".takeoff-template-wizard-modal");
  await dialog.waitFor();
  return dialog;
}

/**
 * Opens the unified takeoff workspace (Mängdscheman) from the dock Takeoff tab
 * entry and returns its `.tws` root. The entry button class is stable across
 * the compact-dock migration (its localized label becomes "Open workspace").
 * An already-open workspace is reused on the schedules view.
 */
export async function openTakeoffDialog(page) {
  return openWorkspaceSchedules(page);
}

/**
 * Opens the Takeoff tab through the documented shortcut and returns the panel.
 * If the full-window workspace currently covers the dock, it is closed first
 * so the dock panel is visible and the helper never waits on a hidden panel.
 */
export async function openSummaryTab(page) {
  const workspace = page.locator(".tws");
  if (await workspace.isVisible().catch(() => false)) {
    await closeTakeoffWorkspace(page);
  }
  const panel = page.locator(".schedules-panel");
  if (!(await panel.isVisible())) {
    await page.keyboard.press("Control+Alt+s");
    await panel.waitFor({ state: "visible" });
  }
  return panel;
}

/**
 * Closes the full-window workspace through its Back button and waits until it
 * is hidden. Escape does not close the workspace. Returns false when no
 * workspace is visible so callers can tolerate an already closed parent.
 */
export async function closeTakeoffWorkspace(page) {
  const workspace = page.locator(".tws");
  if (!(await workspace.isVisible().catch(() => false))) return false;
  await page.locator(".tws-back").click();
  await workspace.waitFor({ state: "hidden" });
  return true;
}

/**
 * Closes the workspace that a nested editor returned to (the old settings hub
 * used to reopen). Nested fields/table editors close themselves and refresh the
 * workspace in place, so after their dialog is gone this closes any open
 * workspace through Back; it tolerates no open workspace.
 */
export async function closeReopenedTakeoffSettings(page) {
  return closeTakeoffWorkspace(page);
}

/** Kept as the previous name for call sites that close a reopened editor. */
export const closeReopenedSettings = closeReopenedTakeoffSettings;

/**
 * Opens one Definitioner section in the responsive workspace. Below 1200 px
 * the section rail is a header-toggled drawer, so open it first and let the
 * section change close it again.
 */
async function selectDefinitionsSection(page, workspace, section) {
  const button = workspace.locator(`[data-defs-section="${section}"]`);
  if (await button.isVisible().catch(() => false)) {
    await button.click();
    return;
  }
  const toggle = workspace.locator('[data-tws-layout-toggle="rail"]');
  if ((await toggle.count()) === 0 || !(await toggle.isVisible().catch(() => false))) {
    await button.click();
    return;
  }
  await toggle.click();
  await button.waitFor({ state: "visible" });
  await button.click();
  const scrim = workspace.locator(".tws-drawer-scrim");
  if (await scrim.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

/**
 * Opens the Takeoff workspace from the dock settings entry and navigates by
 * index, returning the `.tws` workspace locator:
 *   0 Definitioner · Objects (default)
 *   1 Definitioner · Fields
 *   2 Mängdscheman (the legacy Tables alias; there is no Schema tab)
 *   3 Definitioner · Nyckeltal
 * Works both before and after L3c2b: it prefers the compact dock's
 * `.schedules-dock-settings` gear button and falls back to the old dock
 * overflow `.schedules-more` → `.schedules-settings` entry. The index keeps
 * the helper locale-independent for the Swedish gate passes.
 */
export async function openTakeoffSettings(page, tabIndex = 0) {
  const workspace = page.locator(".tws");
  if (!(await workspace.isVisible().catch(() => false))) {
    const summary = await openSummaryTab(page);
    const dockSettings = summary.locator(".schedules-dock-settings");
    if ((await dockSettings.count()) > 0) {
      await dockSettings.click();
    } else {
      await summary.locator(".schedules-more").click();
      await page.locator(".schedules-settings").click();
    }
    await workspace.waitFor({ state: "visible" });
  }
  if (tabIndex === 2) {
    await workspace.locator('[data-tws-tab="schedules"]').click();
    await workspace.locator("#tws-view-schedules").waitFor({ state: "visible" });
    return workspace;
  }
  const definitionsView = workspace.locator("#tws-view-definitions");
  if (!(await definitionsView.isVisible().catch(() => false))) {
    await workspace.locator('[data-tws-tab="definitions"]').click();
    await definitionsView.waitFor({ state: "visible" });
  }
  if (tabIndex === 1) {
    await selectDefinitionsSection(page, workspace, "fields");
  } else if (tabIndex === 3) {
    await selectDefinitionsSection(page, workspace, "cards");
  } else {
    const objects = workspace.locator('[data-defs-section="objects"]');
    if ((await objects.getAttribute("aria-pressed")) !== "true") {
      await selectDefinitionsSection(page, workspace, "objects");
    }
  }
  return workspace;
}

/** Switches the interface language through the app's own preference setter. */
export async function setLanguage(page, language) {
  await page.evaluate((value) => window.__gridscalr.setLanguage(value), language);
  await settlePage(page);
}

/**
 * Opens the legacy View → Takeoff settings alias (Definitioner · Objects),
 * switches to the Fält section, clicks Manage fields and returns the nested
 * custom fields editor dialog. The workspace stays open behind the dialog.
 */
export async function openCustomFieldsDialog(page, labels = captureLabels("en")) {
  await page.getByRole("menuitem", { name: labels.viewMenu }).click();
  await page.getByRole("menuitem", { name: labels.takeoffSettingsMenuItem }).click();
  const workspace = page.locator(".tws");
  await workspace.waitFor({ state: "visible" });
  await selectDefinitionsSection(page, workspace, "fields");
  await workspace.getByRole("button", { name: labels.manageFieldsPattern }).click();
  const dialog = page.getByRole("dialog", { name: labels.customFieldsDialog });
  await dialog.waitFor();
  return dialog;
}

/**
 * Builds a session reference project from the demo takeoff. The reference PDF
 * is embedded as a TIF-style document so the browser fallback can compare it
 * without native file paths.
 */
export async function makeReferenceProject() {
  const project = JSON.parse(
    await readFile(resolve(repoRoot, "fixtures", "demo-project.gridscalr"), "utf8"),
  );
  const pdf = await readFile(resolve(repoRoot, "fixtures", "industrial-plan.pdf"));
  const document = project.documents[0];
  project.name = `${project.name} — revision B`;
  project.documents = [
    {
      ...document,
      kind: "tiff",
      path: null,
      relativePath: null,
      embeddedPdf: pdf.toString("base64"),
      source: { format: "tiff", dpi: [300, 300], originalName: "industrial-plan.pdf" },
    },
  ];
  const measure = project.layers.find((layer) => layer.kind === "measure");
  const draw = project.layers.find((layer) => layer.kind === "draw");
  const changed = measure.items.find((item) => item.kind === "length") ?? measure.items[0];
  changed.label = `${changed.label ?? "Item"} — revised`;
  changed.color = "#ff3366";
  if (draw.items.length) draw.items.pop();
  const added = structuredClone(changed);
  added.id = "item_reference_added";
  added.points = added.points.map((point) => ({ x: point.x + 40, y: point.y + 20 }));
  added.label = "Reference-only measurement";
  measure.items.push(added);
  const directory = await mkdtemp(join(tmpdir(), "gridscalr-compare-"));
  const path = join(directory, "reference.gridscalr");
  await writeFile(path, JSON.stringify(project));
  return path;
}

/** Opens the File menu and one of its grouped submenus by its visible label. */
export async function openFileSubmenu(page, label, labels = captureLabels("en")) {
  await page.getByRole("menuitem", { name: labels.fileMenu }).click();
  await page.getByRole("menuitem", { name: label }).click();
}

/** Opens the revision comparison through File → Compare → Compare with revision…. */
export async function openCompareProject(page, path, labels = captureLabels("en")) {
  const chooserPromise = page.waitForEvent("filechooser");
  await openFileSubmenu(page, labels.compareGroup, labels);
  await page.getByRole("menuitem", { name: labels.compareRevisionMenuItem }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(path);
  await page.locator(".compare-panel").waitFor();
  await waitForApp(page);
}

/** Opens Project doctor from File → Maintenance → Project doctor…. */
export async function openProjectDoctorDialog(page, labels = captureLabels("en")) {
  await page.getByRole("menuitem", { name: labels.fileMenu }).click();
  await page.getByRole("menuitem", { name: labels.fileMaintenanceGroup }).click();
  await page.getByRole("menuitem", { name: labels.projectDoctorMenuItem }).click();
  const dialog = page.getByRole("dialog", { name: labels.projectDoctorDialog });
  await dialog.waitFor();
  await settlePage(page);
  return dialog;
}

/** Opens Report a problem from Help → Diagnostics → Report a problem…. */
export async function openReportProblemDialog(page, labels = captureLabels("en")) {
  await page.getByRole("menuitem", { name: labels.helpMenu }).click();
  await page.getByRole("menuitem", { name: labels.diagnosticsGroup }).click();
  await page.getByRole("menuitem", { name: labels.reportProblemMenuItem }).click();
  const dialog = page.getByRole("dialog", { name: labels.reportProblemDialog });
  await dialog.waitFor();
  await settlePage(page);
  return dialog;
}

/**
 * Opens a named production dialog export directly from the Vite module graph
 * with the supplied serializable arguments. Used by verify-dialog-l4.mjs for
 * L4 prompt/confirmation variants that are reached from desktop-only paths.
 */
export async function openDialogFromModule(page, selector, modulePath, exportName, args) {
  await page.evaluate(
    async ({ modulePath, exportName, args }) => {
      const mod = await import(modulePath);
      window.__verifyL4Pending = mod[exportName](...args);
    },
    { modulePath, exportName, args },
  );
  await page.waitForFunction(
    (rootSelector) => Boolean(document.querySelector(`.dialog-layer.is-top ${rootSelector}`)),
    selector,
  );
  await settlePage(page);
}

/**
 * Opens Preferences → Data and then the Recovery center. The caller owns both
 * dialogs; closing the Recovery center reveals Preferences underneath.
 */
export async function openRecoveryCenterFromPreferences(page, labels = captureLabels("en")) {
  await page.locator('.menu-trigger[data-menu="settings"]').click();
  await page.getByRole("menuitem", { name: labels.preferencesMenuItem, exact: true }).click();
  const preferences = page.getByRole("dialog", { name: labels.preferencesDialog });
  await preferences.waitFor();
  await preferences.getByRole("tab", { name: labels.preferencesData, exact: true }).click();
  await preferences.getByRole("button", { name: labels.openRecoveryCenter }).click();
  const center = page.getByRole("dialog", { name: labels.recoveryCenterDialog });
  await center.waitFor();
  await settlePage(page);
  return center;
}
