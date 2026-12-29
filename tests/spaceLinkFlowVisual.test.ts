// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canvasAccent, resetCanvasAccent } from "../src/canvas/themeAccent";
import {
  drawSpaceLinkFlowInteraction,
  drawSpaceLinkFlowOverlay,
  setSpaceLinkFlowCanvasSource,
  spaceLinkFlowVisual,
  type SpaceLinkFlowPalette,
} from "../src/features/spaceLinkFlow";
import { findItem } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { store } from "../src/state/store";
import { area, makeWorkspaceProject, room } from "./helpers/takeoffWorkspace";

const PALETTE: SpaceLinkFlowPalette = {
  accent: "#92c6ee",
  danger: "#f49696",
  warning: "#fad48f",
};

function fixture(id = "project_flow_visual") {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  project.layers.forEach((layer) => {
    layer.items = [];
  });
  const kitchen = room(project, "space_kitchen", "Kitchen");
  const slab = area(project, "item_slab", { label: "Slab" });
  return { project, kitchen, slab };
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

describe("space link flow canvas visuals and CSS contract", () => {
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

    const { project, kitchen, slab } = fixture();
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

  it("keeps the panel CSS token-only, mode-distinct, responsive, touch-sized and below dialogs", () => {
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
    expect(css).toMatch(
      /@media \(pointer: coarse\)\s*\{[\s\S]*?\.space-link-flow-panel \.d-btn[\s\S]*?min-height:\s*44px/,
    );
    expect(css).toMatch(
      /@media \(pointer: coarse\)\s*\{[\s\S]*?\.space-link-flow-remove\.d-iconbtn[\s\S]*?min-width:\s*44px/,
    );
    expect(css).toMatch(
      /@media \(pointer: coarse\)\s*\{[\s\S]*?\.space-link-flow-candidate,\s*\.space-link-flow-selected-row\s*\{[\s\S]*?min-height:\s*44px/,
    );
    expect(css).toMatch(/\.space-link-flow-scroll\s*\{[\s\S]*?overflow:\s*auto/);
    expect(css).toMatch(/\.space-link-flow-actions\s*\{[\s\S]*?flex:\s*none/);
    expect(css).toMatch(/\.space-link-flow-top\s*\{/);
    expect(css).toMatch(/\.space-link-flow-hint\s*\{/);
    expect(css).toMatch(/\.space-link-flow-group-title\s*\{/);
    expect(css).toMatch(/\.space-link-flow-panel \.d-btn\.is-solid-danger:hover/);
    expect(css).toMatch(
      /\.space-link-flow-hint\s*\{[\s\S]*?font-size:\s*12px[\s\S]*?line-height:\s*1\.4/,
    );
    expect(css).not.toMatch(/\.toast-stack\s*\{[^}]*z-index:\s*1997/);
    expect(css).toMatch(
      /body\.space-link-flow-active\[data-space-link-flow-toast-x="left"\] \.toast-stack\s*\{[^}]*left:\s*16px/,
    );
    expect(css).toMatch(
      /body\.space-link-flow-active\[data-space-link-flow-toast-y="top"\] \.toast-stack\s*\{[^}]*top:\s*16px/,
    );
    expect(css).toMatch(
      /body\.space-link-flow-active \.toast\s*\{[^}]*max-width:\s*min\(380px, var\(--space-link-flow-toast-width/,
    );
    expect(css).toMatch(/body\.space-link-flow-active \.toolchest-panel\s*\{/);
    expect(css).not.toMatch(/space-link-flow-grip/);
    expect(css).not.toMatch(/space-link-flow-confirm\.is-(?:link|unlink)/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    const dialogsCss = readFileSync(
      resolve(__dirname, "..", "src", "styles", "dialogs.css"),
      "utf8",
    );
    expect(dialogsCss).toMatch(/\.toast-stack\s*\{[\s\S]*?z-index:\s*3000/);
  });
});
