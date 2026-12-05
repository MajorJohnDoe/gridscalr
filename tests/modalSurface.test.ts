// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { isModalSurfaceOpen } from "../src/ui/dom";

afterEach(() => {
  document.body.replaceChildren();
});

describe("modal surface guard", () => {
  it("pauses shortcuts only while focus is inside a non-modal dialog layer", () => {
    expect(isModalSurfaceOpen()).toBe(false);

    const layer = document.createElement("div");
    layer.className = "dialog-layer";
    const inside = document.createElement("button");
    layer.append(inside);
    document.body.append(layer);

    // ADR 0017: an open non-modal dialog does not own the keyboard. Clicking
    // the drawing leaves focus outside and shortcuts must keep working.
    expect(isModalSurfaceOpen()).toBe(false);

    inside.focus();
    expect(isModalSurfaceOpen()).toBe(true);

    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    expect(isModalSurfaceOpen()).toBe(false);
  });

  it("treats a true modal as owning the keyboard regardless of focus", () => {
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();

    const lightbox = document.createElement("div");
    lightbox.className = "help-lightbox";
    lightbox.setAttribute("aria-modal", "true");
    document.body.append(lightbox);
    expect(isModalSurfaceOpen()).toBe(true);
  });

  it("ignores a non-modal overlay such as the dialog host's aria-modal=false", () => {
    const overlay = document.createElement("div");
    overlay.setAttribute("aria-modal", "false");
    document.body.append(overlay);
    expect(isModalSurfaceOpen()).toBe(false);
  });
});
