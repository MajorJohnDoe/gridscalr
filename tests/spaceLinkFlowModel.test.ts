// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canvasAccent, resetCanvasAccent } from "../src/canvas/themeAccent";
import {
  applySpaceLinkFlow,
  drawSpaceLinkFlowInteraction,
  drawSpaceLinkFlowOverlay,
  setSpaceLinkFlowCanvasSource,
  spaceLinkFlowState,
  spaceLinkFlowVisual,
  type SpaceLinkFlowPalette,
} from "../src/features/spaceLinkFlow";
import { addLayer, findItem, setLayerVisibleOnPage } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import { area, makeWorkspaceProject, room } from "./helpers/takeoffWorkspace";

const PALETTE: SpaceLinkFlowPalette = {
  accent: "#92c6ee",
  danger: "#f49696",
  warning: "#fad48f",
};

function fixture(id = "project_flow_model") {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  project.layers.forEach((layer) => {
    layer.items = [];
  });
  const kitchen = room(project, "space_kitchen", "Kitchen");
  const hall = room(project, "space_hall", "Hall");
  const slab = area(project, "item_slab", { label: "Slab" });
  const other = area(project, "item_other", {
    label: "Other",
    spaceId: hall.id,
    points: [
      { x: 150, y: 0 },
      { x: 250, y: 0 },
      { x: 250, y: 100 },
      { x: 150, y: 100 },
    ],
  });
  return { project, kitchen, hall, slab, other };
}

function itemRef(project: Project, item: MarkupItem) {
  const found = findItem(project, item.id)!;
  return { layerId: found.layer.id, itemId: item.id };
}

function fakeCtx() {
  let fillStyle = "";
  let strokeStyle = "";
  const calls = { fills: [] as string[], strokes: [] as string[], dashes: [] as number[][] };
  const ctx = {
    get fillStyle() {
      return fillStyle;
    },
    set fillStyle(value: string) {
      fillStyle = value;
    },
    get strokeStyle() {
      return strokeStyle;
    },
    set strokeStyle(value: string) {
      strokeStyle = value;
    },
    lineWidth: 1,
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {
      calls.fills.push(fillStyle);
    },
    stroke() {
      calls.strokes.push(strokeStyle);
    },
    setLineDash(value: number[]) {
      calls.dashes.push([...value]);
    },
  } as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

function overlayContext(cursor: { x: number; y: number } | null = null) {
  return { page: 1, zoom: 1, toScreen: (point: { x: number; y: number }) => point, cursor };
}

afterEach(() => {
  setSpaceLinkFlowCanvasSource(null);
  resetCanvasAccent();
  document.documentElement.removeAttribute("data-theme");
  store.closeProject();
});

describe("space link flow model", () => {
  it("resolves candidates, eligibility, warnings and link/unlink state", () => {
    const { project, kitchen, slab, other } = fixture();
    const hiddenLayer = addLayer(project, "measure", "Hidden");
    setLayerVisibleOnPage(hiddenLayer, pageIdFor(1), false);
    const hidden = area(project, "item_hidden", { label: "Hidden" }, hiddenLayer.id);
    const locked = area(project, "item_locked", { label: "Locked", locked: true });
    const lockedLinked = area(project, "item_locked_linked", {
      label: "Locked linked",
      locked: true,
      spaceId: kitchen.id,
    });
    const excluded = area(project, "item_excluded", {
      label: "Excluded",
      excludedFromTakeoff: true,
    });
    const noScale = area(project, "item_noscale", { label: "No scale" });
    delete noScale.scale;
    const linked = area(project, "item_linked", { label: "Linked", spaceId: kitchen.id });

    const linkState = spaceLinkFlowState(project, kitchen.id, "link", 1, []);
    expect(linkState.spaceName).toBe("Kitchen");
    expect(linkState.spaceExists).toBe(true);
    expect(linkState.emptyReason).toBeNull();
    expect(linkState.confirmEnabled).toBe(false);
    expect(linkState.confirmReason).toBe("select");
    const link = (id: string) => linkState.candidates.find((entry) => entry.ref.itemId === id)!;
    expect(link(slab.id)).toMatchObject({ eligible: true, reason: null, flags: [] });
    expect(link(other.id)).toMatchObject({
      eligible: true,
      linkedSpaceName: "Hall",
      flags: [],
    });
    expect(link(linked.id)).toMatchObject({ eligible: false, reason: "alreadyLinked" });
    expect(link(hidden.id)).toMatchObject({ eligible: false, reason: "hidden" });
    expect(link(hidden.id).flags).toContain("hidden");
    expect(link(locked.id)).toMatchObject({ eligible: false, reason: "locked" });
    expect(link(locked.id).flags).toContain("locked");
    expect(link(excluded.id)).toMatchObject({ eligible: true, reason: null, areaM2: 1 });
    expect(link(excluded.id).flags).toContain("excluded");
    expect(link(noScale.id)).toMatchObject({ eligible: true, reason: null, areaM2: null });
    expect(link(noScale.id).flags).toContain("noScale");
    const order = linkState.candidates.map((entry) => entry.ref.itemId);
    const ineligible = [linked.id, hidden.id, locked.id, lockedLinked.id].map((id) =>
      order.indexOf(id),
    );
    const eligible = [slab.id, other.id, excluded.id, noScale.id].map((id) => order.indexOf(id));
    expect(Math.min(...ineligible)).toBeGreaterThan(Math.max(...eligible));

    const unlinkState = spaceLinkFlowState(project, kitchen.id, "unlink", 1, []);
    const unlink = (id: string) => unlinkState.candidates.find((entry) => entry.ref.itemId === id)!;
    expect(unlink(linked.id)).toMatchObject({ eligible: true, reason: null });
    expect(unlink(slab.id)).toMatchObject({ eligible: false, reason: "notLinked" });
    expect(unlink(other.id)).toMatchObject({ eligible: false, reason: "notLinked" });
    expect(unlink(lockedLinked.id)).toMatchObject({ eligible: false, reason: "locked" });

    const selected = spaceLinkFlowState(project, kitchen.id, "link", 1, [
      itemRef(project, slab),
      itemRef(project, hidden),
      itemRef(project, excluded),
    ]);
    expect(selected.selected).toHaveLength(3);
    expect(selected.eligibleSelectedCount).toBe(2);
    expect(selected.ineligibleSelectedCount).toBe(1);
    expect(selected.confirmEnabled).toBe(true);
    expect(selected.selected.find((entry) => entry.ref.itemId === hidden.id)?.reason).toBe(
      "hidden",
    );
    expect(selected.candidates.find((entry) => entry.ref.itemId === slab.id)?.selected).toBe(true);

    const readOnly = spaceLinkFlowState(
      project,
      kitchen.id,
      "link",
      1,
      [itemRef(project, slab)],
      true,
    );
    expect(readOnly.confirmEnabled).toBe(false);
    expect(readOnly.confirmReason).toBe("viewOnly");
    const missingSpace = spaceLinkFlowState(project, "space_missing", "link", 1, []);
    expect(missingSpace.spaceExists).toBe(false);
    expect(missingSpace.confirmReason).toBe("spaceMissing");
  });

  it("explains an empty page and all-ineligible selections", () => {
    const project = makeWorkspaceProject("project_flow_empty");
    project.spaces = [];
    project.layers.forEach((layer) => {
      layer.items = [];
    });
    const kitchen = room(project, "space_kitchen", "Kitchen");
    const noAreas = spaceLinkFlowState(project, kitchen.id, "link", 1, []);
    expect(noAreas.emptyReason).toBe("noArea");
    expect(noAreas.confirmReason).toBe("noArea");
    const linked = area(project, "item_only", { label: "Only", spaceId: kitchen.id });
    const allLinked = spaceLinkFlowState(project, kitchen.id, "link", 1, []);
    expect(allLinked.emptyReason).toBe("noneEligible");
    expect(allLinked.confirmReason).toBe("noEligible");
    const stale = spaceLinkFlowState(project, kitchen.id, "link", 1, [
      { layerId: findItem(project, linked.id)!.layer.id, itemId: "gone" },
    ]);
    expect(stale.confirmEnabled).toBe(false);
    expect(stale.confirmReason).toBe("ineligibleSelection");
    expect(stale.selected[0].reason).toBe("missing");
    const hall = room(project, "space_hall", "Hall");
    const unlinkAll = spaceLinkFlowState(project, hall.id, "unlink", 1, []);
    expect(unlinkAll.emptyReason).toBe("noneEligible");
    expect(unlinkAll.confirmReason).toBe("noEligible");
  });

  it("applies link and unlink passes with stable-ID revalidation and skip reporting", () => {
    const { project, kitchen, slab, other } = fixture();
    const hiddenLayer = addLayer(project, "measure", "Hidden");
    setLayerVisibleOnPage(hiddenLayer, pageIdFor(1), false);
    const hidden = area(project, "item_hidden", { label: "Hidden" }, hiddenLayer.id);
    const excluded = area(project, "item_excluded", {
      label: "Excluded",
      excludedFromTakeoff: true,
    });
    const noScale = area(project, "item_noscale", { label: "No scale" });
    delete noScale.scale;
    const refs = [
      itemRef(project, slab),
      itemRef(project, excluded),
      itemRef(project, noScale),
      itemRef(project, hidden),
      { layerId: hiddenLayer.id, itemId: "item_missing" },
    ];
    const linked = applySpaceLinkFlow(
      project,
      kitchen.id,
      "link",
      refs,
      "2026-01-01T00:00:00.000Z",
    );
    expect(linked.changed).toBe(3);
    expect(linked.excluded).toBe(1);
    expect(linked.noScale).toBe(1);
    expect(linked.skipped.map((entry) => entry.reason)).toEqual(["hidden", "missing"]);
    expect(itemRef(project, slab).layerId).toBeTruthy();
    expect(slab.spaceId).toBe(kitchen.id);
    expect(excluded.spaceId).toBe(kitchen.id);
    expect(noScale.spaceId).toBe(kitchen.id);
    expect(hidden.spaceId).toBeUndefined();

    const repeat = applySpaceLinkFlow(project, kitchen.id, "link", refs);
    expect(repeat.changed).toBe(0);
    expect(repeat.skipped.map((entry) => entry.reason)).toEqual([
      "alreadyLinked",
      "alreadyLinked",
      "alreadyLinked",
      "hidden",
      "missing",
    ]);

    slab.locked = true;
    const blocked = applySpaceLinkFlow(project, kitchen.id, "unlink", [
      itemRef(project, slab),
      itemRef(project, other),
    ]);
    expect(blocked.changed).toBe(0);
    expect(blocked.skipped.map((entry) => entry.reason)).toEqual(["locked", "notLinked"]);
    slab.locked = false;
    const unlinked = applySpaceLinkFlow(project, kitchen.id, "unlink", [itemRef(project, slab)]);
    expect(unlinked.changed).toBe(1);
    expect(slab.spaceId).toBeUndefined();
    const missingSpace = applySpaceLinkFlow(project, "space_missing", "link", [
      itemRef(project, slab),
    ]);
    expect(missingSpace.changed).toBe(0);
    expect(missingSpace.skipped[0].reason).toBe("spaceMissing");
  });

  it("keeps distinct reduced-opacity link/unlink highlight and hover visuals", () => {
    const link = spaceLinkFlowVisual("link");
    const unlink = spaceLinkFlowVisual("unlink");
    expect(link.colorToken).toBe("--jade");
    expect(unlink.colorToken).toBe("--danger");
    expect(link.dash).toBeNull();
    expect(unlink.dash).not.toBeNull();
    expect(link.fillAlpha).toBeGreaterThan(0);
    expect(link.fillAlpha).toBeLessThan(1);
    expect(unlink.strokeAlpha).toBeLessThan(1);
    expect(link.icon).not.toBe(unlink.icon);

    const { project, kitchen, slab } = fixture("project_flow_visual");
    const ref = itemRef(project, slab);
    const linkCtx = fakeCtx();
    drawSpaceLinkFlowOverlay(
      linkCtx.ctx,
      overlayContext(),
      { project, mode: "link", spaceId: kitchen.id, selectedRefs: [ref] },
      PALETTE,
    );
    slab.spaceId = kitchen.id;
    const unlinkCtx = fakeCtx();
    drawSpaceLinkFlowOverlay(
      unlinkCtx.ctx,
      overlayContext(),
      { project, mode: "unlink", spaceId: kitchen.id, selectedRefs: [ref] },
      PALETTE,
    );
    expect(linkCtx.calls.fills).toHaveLength(1);
    expect(unlinkCtx.calls.fills).toHaveLength(1);
    expect(linkCtx.calls.strokes[0]).not.toBe(unlinkCtx.calls.strokes[0]);
    expect(linkCtx.calls.fills[0]).toMatch(/0\.2\)$/);
    expect(linkCtx.calls.strokes[0]).toContain("146,198,238");
    expect(unlinkCtx.calls.strokes[0]).toContain("244,150,150");
    expect(linkCtx.calls.dashes).toEqual([[]]);
    expect(unlinkCtx.calls.dashes).toEqual([[7, 4]]);

    delete slab.spaceId;
    const hoverCtx = fakeCtx();
    drawSpaceLinkFlowOverlay(
      hoverCtx.ctx,
      overlayContext({ x: 50, y: 50 }),
      { project, mode: "link", spaceId: kitchen.id, selectedRefs: [] },
      PALETTE,
    );
    expect(hoverCtx.calls.fills).toHaveLength(1);
    expect(hoverCtx.calls.fills[0]).toMatch(/0\.1\)$/);
    expect(hoverCtx.calls.strokes[0]).toContain("0.8)");

    slab.locked = true;
    const blockedCtx = fakeCtx();
    drawSpaceLinkFlowOverlay(
      blockedCtx.ctx,
      overlayContext({ x: 50, y: 50 }),
      { project, mode: "link", spaceId: kitchen.id, selectedRefs: [] },
      PALETTE,
    );
    expect(blockedCtx.calls.strokes[0]).toContain("250,212,143");
    expect(blockedCtx.calls.dashes).toEqual([[3, 4]]);
  });

  it("draws the flow overlay through the canvas interaction hook while active", () => {
    const { project, kitchen, slab } = fixture("project_flow_interaction");
    store.setProject(project, null);
    const { ctx, calls } = fakeCtx();
    expect(drawSpaceLinkFlowInteraction(ctx, { page: 1, zoom: 1, toScreen: (p) => p })).toBe(false);
    setSpaceLinkFlowCanvasSource({
      mode: "link",
      spaceId: kitchen.id,
      selectedRefs: [itemRef(project, slab)],
    });
    expect(drawSpaceLinkFlowInteraction(ctx, { page: 1, zoom: 1, toScreen: (p) => p })).toBe(true);
    expect(calls.fills).toHaveLength(1);
    expect(calls.strokes).toHaveLength(1);
    setSpaceLinkFlowCanvasSource(null);
    expect(drawSpaceLinkFlowInteraction(ctx, { page: 1, zoom: 1, toScreen: (p) => p })).toBe(false);
  });

  it("reads distinct accent, danger and warning colours for steel and light-green themes", () => {
    const palettes = [
      { theme: "steel", jade: "#92c6ee", danger: "#f49696", warning: "#fad48f" },
      { theme: "light-green", jade: "#087c61", danger: "#c33b3b", warning: "#8f5405" },
    ];
    for (const expected of palettes) {
      document.documentElement.dataset.theme = expected.theme;
      const values = new Map([
        ["--jade", expected.jade],
        ["--on-accent", "#0c1a26"],
        ["--danger", expected.danger],
        ["--warning", expected.warning],
      ]);
      const spy = vi.spyOn(window, "getComputedStyle").mockReturnValue({
        getPropertyValue: (token: string) => values.get(token) ?? "",
      } as unknown as CSSStyleDeclaration);
      resetCanvasAccent();
      expect(canvasAccent()).toMatchObject({
        accent: expected.jade,
        danger: expected.danger,
        warning: expected.warning,
      });
      expect(expected.jade).not.toBe(expected.danger);
      spy.mockRestore();
      resetCanvasAccent();
    }
  });

  it("keeps the panel CSS token-only, mode-distinct, responsive and touch-sized", () => {
    const css = ["spaceLinkFlow.css", "spaceLinkFlowRows.css"]
      .map((file) => readFileSync(resolve(__dirname, "..", "src", "styles", file), "utf8"))
      .join("\n");
    expect(css).toMatch(/\.space-link-flow-panel\s*\{[\s\S]*?position:\s*fixed/);
    expect(css).toMatch(/\.space-link-flow-panel\s*\{[\s\S]*?width:\s*360px/);
    expect(css).toMatch(
      /\.space-link-flow-swatch\.is-link\s*\{[\s\S]*?border-color:\s*var\(--dialog-accent\)/,
    );
    expect(css).toMatch(/\.space-link-flow-swatch\.is-link\s*\{[\s\S]*?border-style:\s*solid/);
    expect(css).toMatch(
      /\.space-link-flow-swatch\.is-unlink\s*\{[\s\S]*?border-color:\s*var\(--dialog-danger\)/,
    );
    expect(css).toMatch(/\.space-link-flow-swatch\.is-unlink\s*\{[\s\S]*?border-style:\s*dashed/);
    expect(css).toMatch(/@media \(max-width: 640px\)\s*\{[\s\S]*?width:\s*calc\(100vw - 16px\)/);
    expect(css).toMatch(/@media \(pointer: coarse\)\s*\{[\s\S]*?min-height:\s*40px/);
    expect(css).toMatch(/\.space-link-flow-scroll\s*\{[\s\S]*?overflow:\s*auto/);
    expect(css).toMatch(/\.space-link-flow-actions\s*\{[\s\S]*?flex:\s*none/);
    expect(css).toMatch(/\.space-link-flow-top\s*\{/);
    expect(css).toMatch(/\.space-link-flow-hint\s*\{/);
    expect(css).toMatch(/\.space-link-flow-panel \.d-btn\.is-solid-danger:hover/);
    expect(css).not.toMatch(/space-link-flow-grip/);
    expect(css).not.toMatch(/space-link-flow-confirm\.is-(?:link|unlink)/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
