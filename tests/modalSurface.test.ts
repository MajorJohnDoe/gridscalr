// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { isModalSurfaceOpen } from "../src/ui/dom";

afterEach(() => {
  document.body.replaceChildren();
});

describe("modal surface guard", () => {
  it("reports a dialog layer and an aria-modal surface", () => {
    expect(isModalSurfaceOpen()).toBe(false);

    const layer = document.createElement("div");
    layer.className = "dialog-layer";
    document.body.append(layer);
    expect(isModalSurfaceOpen()).toBe(true);

    layer.remove();
    expect(isModalSurfaceOpen()).toBe(false);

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
