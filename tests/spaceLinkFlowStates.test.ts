// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { isSpaceLinkFlowActive } from "../src/features/spaceLinkFlow";
import { t } from "../src/i18n";
import { store } from "../src/state/store";
import {
  cancelFlow,
  cleanupFlowTest,
  flowCandidate,
  flowFixture,
  flowPanel,
  flowRowAction,
  mountFlowSpaces,
} from "./helpers/spaceLinkFlow";
import { toasts } from "./helpers/takeoffWorkspace";

afterEach(() => {
  cleanupFlowTest();
});

describe("space link/unlink flow canonical empty and blocker states", () => {
  it("explains when every measurement is already linked and allows cancel back", () => {
    const { project, kitchen, slab, second } = flowFixture("project_flow_no_eligible");
    slab.spaceId = kitchen.id;
    second.spaceId = kitchen.id;
    const { host } = mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const root = flowPanel();
    const bodyReason = root.querySelector<HTMLElement>("#space-link-flow-body-reason");
    expect(bodyReason?.textContent).toBe(t("spaceLinkFlow.noEligibleLink"));
    expect(root.querySelector(".space-link-flow-no-eligible")).toBe(bodyReason);
    expect(root.querySelectorAll("#space-link-flow-body-reason")).toHaveLength(1);
    const footerReason = root.querySelector<HTMLElement>("#space-link-flow-confirm-reason");
    expect(footerReason?.hidden).toBe(true);
    expect(footerReason?.textContent).toBe("");
    const confirm = root.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!;
    expect(confirm.disabled).toBe(true);
    expect(confirm.getAttribute("aria-describedby")).toBe("space-link-flow-body-reason");
    expect(flowCandidate(slab.id)!.disabled).toBe(true);
    expect(flowCandidate(second.id)!.disabled).toBe(true);
    cancelFlow();
    expect(host.hidden).toBe(false);
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(document.activeElement).toBe(flowRowAction(kitchen.id, "link"));
    expect(
      document.querySelector(`[data-space-id="${kitchen.id}"]`)?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(toasts()).toHaveLength(0);
  });

  it("explains an empty page once in the body and points the disabled confirm at it", () => {
    const { project, kitchen } = flowFixture("project_flow_empty_page");
    project.layers.forEach((layer) => {
      layer.items = layer.items.filter((item) => item.kind !== "area");
    });
    mountFlowSpaces(project);
    const revision = store.revision;
    flowRowAction(kitchen.id, "link").click();
    const root = flowPanel();
    const bodyReason = root.querySelector<HTMLElement>("#space-link-flow-body-reason");
    expect(bodyReason?.textContent).toBe(t("spaceLinkFlow.noCandidates"));
    expect(root.querySelectorAll("#space-link-flow-body-reason")).toHaveLength(1);
    expect(
      root
        .querySelector(".space-link-flow-candidates")
        ?.textContent?.match(/No area measurements on this page/g),
    ).toHaveLength(1);
    expect(
      root.querySelector(".space-link-flow-candidates .space-link-flow-empty")?.textContent,
    ).toBe(t("spaceLinkFlow.noCandidates"));
    const footerReason = root.querySelector<HTMLElement>("#space-link-flow-confirm-reason");
    expect(footerReason?.hidden).toBe(true);
    expect(footerReason?.textContent).toBe("");
    const confirm = root.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!;
    expect(confirm.disabled).toBe(true);
    expect(confirm.getAttribute("aria-describedby")).toBe("space-link-flow-body-reason");
    expect(root.textContent).not.toContain(t("spaceLinkFlow.reason.noArea"));
    cancelFlow();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(store.revision).toBe(revision);
  });
});
