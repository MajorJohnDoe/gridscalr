// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { installToolChestDrop, removeToolChestDrop } from "../src/canvas/pointer/dropToolChest";
import type { PointerHost } from "../src/canvas/pointer/PointerHost";

function dropEvent(raw: string) {
  const event = new Event("drop", { bubbles: true, cancelable: true }) as DragEvent;
  Object.defineProperty(event, "clientX", { value: 40 });
  Object.defineProperty(event, "clientY", { value: 60 });
  Object.defineProperty(event, "dataTransfer", {
    value: {
      types: ["application/x-gridscalr-tool"],
      getData: () => raw,
      dropEffect: "",
    },
  });
  return event;
}

function fakeHost() {
  const host = {
    isViewOnly: () => false,
    snapPoint: vi.fn((point) => point),
    toPage: vi.fn((point) => ({ x: point.x + 5, y: point.y + 6 })),
    drawInteraction: vi.fn(),
    dropToolChest: vi.fn(() => true),
  };
  return host as unknown as PointerHost & {
    snapPoint: ReturnType<typeof vi.fn>;
    toPage: ReturnType<typeof vi.fn>;
    drawInteraction: ReturnType<typeof vi.fn>;
    dropToolChest: ReturnType<typeof vi.fn>;
  };
}

describe("tool chest tile drop on the canvas", () => {
  it("accepts the tile drag type and forwards its ref and snapped page point", async () => {
    const element = document.createElement("canvas");
    const host = fakeHost();
    installToolChestDrop(element, host);
    const over = new Event("dragover", { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(over, "dataTransfer", {
      value: { types: ["application/x-gridscalr-tool"], dropEffect: "" },
    });
    element.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    expect((over.dataTransfer as DataTransfer).dropEffect).toBe("copy");

    element.dispatchEvent(
      dropEvent(JSON.stringify({ source: "local", setId: "set_1", toolId: "tool_1" })),
    );
    expect(host.dropToolChest).toHaveBeenCalledWith(
      { source: "local", setId: "set_1", toolId: "tool_1" },
      { x: 45, y: 66 },
    );
    await Promise.resolve();
    expect(host.drawInteraction).toHaveBeenCalled();
    removeToolChestDrop(element);
  });

  it("ignores non-tool drags and stops listening after removal", () => {
    const element = document.createElement("canvas");
    const host = fakeHost();
    installToolChestDrop(element, host);
    const over = new Event("dragover", { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(over, "dataTransfer", { value: { types: ["Files"] } });
    element.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(false);
    removeToolChestDrop(element);
    element.dispatchEvent(
      dropEvent(JSON.stringify({ source: "project", setId: "set_1", toolId: "tool_1" })),
    );
    expect(host.dropToolChest).not.toHaveBeenCalled();
  });
});
