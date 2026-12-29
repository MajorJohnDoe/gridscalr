// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupFlowTest,
  clickFlowCandidate,
  flowFixture,
  flowPanel,
  flowRowAction,
  mountFlowSpaces,
} from "./helpers/spaceLinkFlow";

const originalRect = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "getBoundingClientRect",
);
const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
const originalObserver = globalThis.ResizeObserver;

let geometryCleanup: (() => void) | null = null;

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
}

function setPanelSize(size: { width: number; height: number }): void {
  const original = originalRect?.value as ((this: HTMLElement) => DOMRect) | undefined;
  Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", {
    configurable: true,
    writable: true,
    value(this: HTMLElement) {
      if (!this.classList?.contains("space-link-flow-panel")) {
        return original ? original.call(this) : ({ width: 0, height: 0 } as DOMRect);
      }
      const left = Number.parseFloat(this.style.left) || 0;
      const top = Number.parseFloat(this.style.top) || 0;
      return {
        x: left,
        y: top,
        left,
        top,
        width: size.width,
        height: size.height,
        right: left + size.width,
        bottom: top + size.height,
        toJSON: () => ({}),
      } as DOMRect;
    },
  });
  geometryCleanup = () => {
    if (originalRect)
      Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", originalRect);
    else delete (HTMLElement.prototype as Partial<HTMLElement>).getBoundingClientRect;
  };
}

function dragHeader(clientX: number, clientY: number): void {
  const header = flowPanel().querySelector<HTMLElement>(".space-link-flow-header")!;
  const startX = (Number.parseFloat(flowPanel().style.left) || 0) + 40;
  const startY = (Number.parseFloat(flowPanel().style.top) || 0) + 18;
  header.dispatchEvent(
    new PointerEvent("pointerdown", { bubbles: true, clientX: startX, clientY: startY }),
  );
  header.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX, clientY }));
  header.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
}

function expectPanelBox(top: number, left: number, height: number, width = 360): void {
  const panel = flowPanel();
  expect(panel.style.left).toBe(`${left}px`);
  expect(panel.style.top).toBe(`${top}px`);
  expect(left + width).toBeLessThanOrEqual(window.innerWidth - 8);
  expect(top + height).toBeLessThanOrEqual(window.innerHeight - 8);
  expect(panel.querySelector(".space-link-flow-actions")).toBeTruthy();
  expect(panel.querySelector<HTMLButtonElement>(".space-link-flow-confirm")?.disabled).toBe(false);
}

afterEach(() => {
  cleanupFlowTest();
  geometryCleanup?.();
  geometryCleanup = null;
  if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
  if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
  if (originalObserver) globalThis.ResizeObserver = originalObserver;
  else delete (globalThis as Partial<typeof globalThis>).ResizeObserver;
});

describe("space link/unlink flow panel placement and toast lane", () => {
  it("re-clamps after content growth, keeps valid positions and still clamps on resize", () => {
    setViewport(1280, 800);
    const size = { width: 360, height: 200 };
    setPanelSize(size);
    const { project, kitchen, slab, second } = flowFixture("project_flow_placement");
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    expect(flowPanel().style.left).toBe("904px");
    expect(flowPanel().style.top).toBe("72px");

    dragHeader(340, 118);
    expect(flowPanel().style.left).toBe("300px");
    expect(flowPanel().style.top).toBe("100px");

    size.height = 300;
    clickFlowCandidate(slab.id);
    expectPanelBox(100, 300, 300);

    dragHeader(1260, 760);
    expectPanelBox(492, 912, 300);

    size.height = 500;
    clickFlowCandidate(second.id);
    expectPanelBox(292, 912, 500);
    expect(document.body.dataset.spaceLinkFlowToastX).toBe("left");
    expect(document.body.dataset.spaceLinkFlowToastY).toBe("top");
    expect(document.body.style.getPropertyValue("--space-link-flow-toast-width")).not.toBe("");

    setViewport(800, 600);
    window.dispatchEvent(new Event("resize"));
    expectPanelBox(92, 432, 500);
    expect(document.body.dataset.spaceLinkFlowToastX).toBe("left");
    expect(document.body.dataset.spaceLinkFlowToastY).toBe("top");

    cleanupFlowTest();
    expect(document.body.dataset.spaceLinkFlowToastX).toBeUndefined();
    expect(document.body.dataset.spaceLinkFlowToastY).toBeUndefined();
    expect(document.body.style.getPropertyValue("--space-link-flow-toast-width")).toBe("");
  });

  it("observes panel resizes, re-clamps on observer growth and disconnects on destroy", () => {
    class FakeResizeObserver {
      static instances: FakeResizeObserver[] = [];
      observed: Element[] = [];
      disconnected = false;
      constructor(private readonly callback: ResizeObserverCallback) {
        FakeResizeObserver.instances.push(this);
      }
      observe(element: Element): void {
        this.observed.push(element);
      }
      unobserve(): void {}
      disconnect(): void {
        this.disconnected = true;
      }
      fire(): void {
        this.callback([], this as unknown as ResizeObserver);
      }
    }
    globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
    setViewport(1280, 800);
    const size = { width: 360, height: 200 };
    setPanelSize(size);
    const { project, kitchen } = flowFixture("project_flow_observer");
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    expect(FakeResizeObserver.instances).toHaveLength(1);
    const observer = FakeResizeObserver.instances[0];
    expect(observer.observed).toEqual([flowPanel()]);

    dragHeader(1260, 760);
    expect(flowPanel().style.top).toBe("592px");
    size.height = 420;
    observer.fire();
    expect(flowPanel().style.top).toBe("372px");
    expect(flowPanel().style.left).toBe("912px");

    const panel = flowPanel();
    flowPanel().querySelector<HTMLButtonElement>(".space-link-flow-cancel")!.click();
    expect(document.contains(panel)).toBe(false);
    expect(observer.disconnected).toBe(true);
  });
});
