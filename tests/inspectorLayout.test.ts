// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderInspector } from "../src/ui/inspector";
import { selectionSection } from "../src/ui/selectionInspector";
import type { PanelActions } from "../src/ui/panels";
import type { ShellRefs } from "../src/ui/shell";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { layerVisibleOnPage } from "../src/model/layers";
import type { MarkupItem, PageProvenance, Project } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

function makeProject(pages = 2): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", pages)));
}

function baseItem(patch: Partial<MarkupItem>): MarkupItem {
  return {
    id: "item_1",
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    ...patch,
  } as MarkupItem;
}

function actionsStub(): PanelActions {
  return {
    refresh: vi.fn(),
    deleteSelection: vi.fn(),
    duplicateSelection: vi.fn(),
    setSelectionVisible: vi.fn(),
    setSelectionLocked: vi.fn(),
    setSelectionCategory: vi.fn(),
    setSelectionRoom: vi.fn(),
    moveSelectionToLayer: vi.fn(),
    navigateToItem: vi.fn(),
    editSelectedText: vi.fn(),
    editRail: vi.fn(),
    setSelectionImageMode: vi.fn(),
    setSelectionOpacity: vi.fn(),
    goToPage: vi.fn(),
    getPageSize: vi.fn(),
    openSpaces: vi.fn(),
    exportScheduleCsv: vi.fn(),
    importScheduleCsv: vi.fn(),
  } as unknown as PanelActions;
}

function mount(project: Project, items: MarkupItem[], actions = actionsStub()) {
  store.setProject(project, null);
  store.ui.page = 1;
  store.setSelection(
    items.map((item) => {
      const layer = project.layers.find((entry) => entry.items.includes(item))!;
      return { layerId: layer.id, itemId: item.id };
    }),
  );
  const host = document.createElement("div");
  host.append(selectionSection(project, actions));
  document.body.append(host);
  return { host, actions };
}

function add(project: Project, kind: "measure" | "draw", patch: Partial<MarkupItem>): MarkupItem {
  const item = baseItem(patch);
  addItem(project, layersForKind(project, kind)[0].id, item);
  return item;
}

function toggle(host: HTMLElement, name: string): HTMLButtonElement {
  return host.querySelector<HTMLButtonElement>(`[data-toggle="${name}"]`)!;
}

function groupToggle(host: HTMLElement, id: string): HTMLButtonElement {
  return host.querySelector<HTMLButtonElement>(`[data-group-toggle="${id}"]`)!;
}

function groupBody(host: HTMLElement, id: string): HTMLElement {
  return host.querySelector<HTMLElement>(`[data-group="${id}"] .inspector-group-body`)!;
}

beforeEach(() => {
  document.body.replaceChildren();
  store.setReadOnly(false);
});

afterEach(() => {
  document.body.replaceChildren();
  store.setReadOnly(false);
  vi.restoreAllMocks();
});

describe("inspector sticky header and layer strip (#503)", () => {
  it("keeps the item header and layer strip in a sticky region above the groups", () => {
    const project = makeProject();
    const item = add(project, "measure", { id: "len_1", label: "North wall" });
    const { host } = mount(project, [item]);

    const sticky = host.querySelector(".inspector-sticky-region");
    expect(sticky).not.toBeNull();
    expect(sticky!.querySelector("[data-selection-header]")?.textContent).toContain("North wall");
    expect(sticky!.querySelector(".inspector-selection-value")?.textContent).toContain("1");
    const strip = sticky!.querySelector("[data-layer-strip]");
    expect(strip).not.toBeNull();
    // DOM order: header, then layer strip, then the scrolling groups.
    const headerEl = sticky!.querySelector("[data-selection-header]")!;
    expect(
      headerEl.compareDocumentPosition(strip!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(host.querySelector(".inspector-group[data-group='measurement']")).not.toBeNull();
  });

  it("distinguishes item and layer toggles and keeps them independent", () => {
    const project = makeProject();
    const item = add(project, "measure", { id: "len_1", label: "Wall" });
    const layer = project.layers.find((entry) => entry.items.includes(item))!;
    const pageId = pageIdFor(1);
    const { host, actions } = mount(project, [item]);

    const itemEye = toggle(host, "item-visible");
    const layerEye = toggle(host, "layer-visible");
    expect(itemEye.getAttribute("aria-label")).toBe("Item visibility");
    expect(layerEye.getAttribute("aria-label")).toContain("Layer visibility");
    expect(itemEye.getAttribute("aria-pressed")).toBe("true");
    expect(layerEye.getAttribute("aria-pressed")).toBe("true");
    // Monochrome SVG icons, never emoji glyphs.
    expect(itemEye.querySelector("svg")).not.toBeNull();
    expect(itemEye.textContent).not.toMatch(/[👁🔒🔓]/u);

    itemEye.click();
    expect(actions.setSelectionVisible).toHaveBeenCalledWith(false);
    expect(layerVisibleOnPage(layer, pageId)).toBe(true);

    layerEye.click();
    expect(layerVisibleOnPage(layer, pageId)).toBe(false);
    expect(actions.setSelectionVisible).toHaveBeenCalledTimes(1);
  });

  it("shows locked/hidden banners in the sticky region and disables editing", () => {
    const project = makeProject();
    const item = add(project, "measure", { id: "len_1", locked: true, visible: false });
    const { host } = mount(project, [item]);
    const sticky = host.querySelector(".inspector-sticky-region")!;
    expect(sticky.textContent).toContain("This markup is locked.");
    expect(sticky.textContent).toContain("This markup is hidden.");
    expect(toggle(host, "item-locked").getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector(".inspector-delete-item")).toBeTruthy();
    expect((host.querySelector(".inspector-delete-item") as HTMLButtonElement).disabled).toBe(true);
    const category = host.querySelector<HTMLSelectElement>(
      ".inspector-group[data-group='measurement'] select",
    );
    expect(category?.disabled).toBe(true);
  });

  it("puts Delete item in a bottom danger zone and Delete layer behind the overflow", () => {
    const project = makeProject();
    const item = add(project, "measure", { id: "len_1" });
    const { host } = mount(project, [item]);

    const danger = host.querySelector(".inspector-danger-zone");
    expect(danger?.textContent).toContain("Delete item");
    // Delete layer is not visible in the scroll flow until the overflow opens.
    const panel = host.querySelector(".inspector-layer-panel")!;
    expect(panel.hasAttribute("hidden")).toBe(true);
    toggle(host, "layer-more").click();
    expect(panel.hasAttribute("hidden")).toBe(false);
    expect(panel.querySelector(".inspector-delete-layer")?.textContent).toContain("Delete layer");
    expect(panel.textContent).toContain("Layer colour");
  });

  it("offers Zoom to and Duplicate in the action row", () => {
    const project = makeProject();
    const item = add(project, "measure", { id: "len_1" });
    const { host, actions } = mount(project, [item]);
    const zoom = host.querySelector<HTMLButtonElement>(".inspector-action-zoom")!;
    zoom.click();
    expect(actions.navigateToItem).toHaveBeenCalledWith(item.pageId, expect.any(String), item.id);
    expect(host.querySelector(".inspector-action-duplicate")).not.toBeNull();
  });
});

describe("inspector grouped sections (#503)", () => {
  it("opens Measurement & quantities by default with a state summary and collapses the rest", () => {
    const project = makeProject();
    const item = add(project, "measure", {
      id: "area_1",
      kind: "area",
      label: "Floor",
      labelSize: 8,
    });
    const { host } = mount(project, [item]);

    expect(groupBody(host, "measurement").hasAttribute("hidden")).toBe(false);
    expect(groupToggle(host, "measurement").getAttribute("aria-expanded")).toBe("true");
    expect(groupBody(host, "label").hasAttribute("hidden")).toBe(true);
    expect(groupBody(host, "appearance").hasAttribute("hidden")).toBe(true);
    expect(
      groupToggle(host, "label").querySelector(".inspector-group-summary")?.textContent,
    ).toContain("pt");
    // Collapsing is a toggle that reveals the label-size controls.
    groupToggle(host, "label").click();
    expect(groupBody(host, "label").hasAttribute("hidden")).toBe(false);
    expect(groupBody(host, "label").textContent).toContain("Label size");
    expect(groupBody(host, "label").textContent).toContain("Reset label size");
  });

  it("keeps count controls and the volume depth field reachable", () => {
    const countProject = makeProject();
    const count = add(countProject, "measure", { id: "cnt_1", kind: "count", countType: "other" });
    const { host } = mount(countProject, [count]);
    expect(groupBody(host, "measurement").textContent).toContain("Object type");
    expect(groupBody(host, "measurement").textContent).toContain("Pieces per object");

    document.body.replaceChildren();
    const volumeProject = makeProject();
    const volume = add(volumeProject, "measure", { id: "vol_1", kind: "volume", depth: 2 });
    const second = mount(volumeProject, [volume]);
    const depth = second.host.querySelector<HTMLInputElement>('[aria-label="Volume depth"]');
    expect(depth).not.toBeNull();
    expect(depth!.value).toBe("2");
  });

  it("labels cloud fill colour and cloud text colour distinctly", () => {
    const project = makeProject();
    const cloud = add(project, "draw", {
      id: "cloud_1",
      kind: "cloud",
      scale: undefined,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 80 },
        { x: 0, y: 80 },
      ],
    });
    const { host } = mount(project, [cloud]);

    expect(groupBody(host, "cloud-fill").textContent).toContain("Cloud fill colour");
    expect(groupBody(host, "cloud-fill").textContent).toContain("Fill opacity");
    const fontBody = groupBody(host, "cloud-font");
    expect(fontBody.hasAttribute("hidden")).toBe(true);
    groupToggle(host, "cloud-font").click();
    expect(fontBody.textContent).toContain("Cloud text colour");
    expect(fontBody.textContent).not.toContain("Cloud fill colour");
    expect(groupBody(host, "cloud-text").textContent).toContain("Edit text");
  });

  it("shows symbol status and rotation in its open group, and image mode controls", () => {
    const project = makeProject();
    const symbol = add(project, "draw", {
      id: "sym_1",
      kind: "symbol",
      symbolId: "fire.extinguisher",
      points: [{ x: 10, y: 10 }],
      scale: undefined,
    });
    const { host } = mount(project, [symbol]);
    const body = groupBody(host, "symbol");
    expect(body.hasAttribute("hidden")).toBe(false);
    expect(body.textContent).toContain("Status");
    expect(body.querySelector('[aria-label="Rotation in degrees"]')).not.toBeNull();

    document.body.replaceChildren();
    const imageProject = makeProject();
    const image = add(imageProject, "draw", {
      id: "img_1",
      kind: "image",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      scale: undefined,
      image: {
        assetId: "asset_missing",
        assetName: "photo.png",
        widthPx: 10,
        heightPx: 10,
        mode: "background",
        opacity: 0.5,
      } as MarkupItem["image"],
    });
    const second = mount(imageProject, [image]);
    const imageBody = groupBody(second.host, "image");
    expect(imageBody.textContent).toContain("Image mode");
    // The list-label field every other branch renders (review P2, #503).
    expect(imageBody.textContent).toContain("List label (optional)");
    expect(imageBody.querySelector("#selection-label-input")).not.toBeNull();
    expect(imageBody.querySelector('input[type="range"]')).not.toBeNull();
    expect(imageBody.querySelector('[aria-label="Rotation in degrees"]')).not.toBeNull();
  });

  it("keeps multi-selection bulk controls in the grouped skeleton", () => {
    const project = makeProject();
    const first = add(project, "measure", { id: "len_a" });
    const second = add(project, "measure", { id: "len_b" });
    const { host } = mount(project, [first, second]);

    expect(groupBody(host, "bulk")).not.toBeNull();
    const bulk = groupBody(host, "bulk");
    expect(bulk.textContent).toContain("Category");
    expect(bulk.textContent).toContain("Duplicate");
    expect(bulk.querySelector("select")).not.toBeNull();
    expect(host.querySelector(".selection-card.multi")).not.toBeNull();
  });

  it("renders an empty sticky header and no selection body when nothing is selected", () => {
    const project = makeProject();
    store.setProject(project, null);
    store.setSelection([]);
    const host = document.createElement("div");
    host.append(selectionSection(project, actionsStub()));
    document.body.append(host);
    expect(host.querySelector(".inspector-empty-header")?.textContent).toContain("No selection");
    expect(host.querySelector(".inspector-group")).toBeNull();
  });
});

function provenance(patch: Partial<PageProvenance> = {}): PageProvenance {
  return {
    sourceProjectId: "project_1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
    sourceRevisionSha256: "d".repeat(64),
    sourceRevisionSize: 2048,
    sourceRevisionModifiedAt: "2026-11-10T09:30:00.000Z",
    sourcePageId: "page_9f8e7d6c-5b4a-3928-1706-f5e4d3c2b1a0",
    importedAt: "2026-11-10T09:35:12.000Z",
    appVersion: "0.23.0",
    ...patch,
  };
}

describe("inspector provenance and empty state (#503)", () => {
  it("collapses imported-page provenance by default for a selected symbol", () => {
    const project = makeProject();
    project.pages[0].provenance = provenance();
    const symbol = add(project, "draw", {
      id: "sym_1",
      kind: "symbol",
      symbolId: "fire.extinguisher",
      points: [{ x: 10, y: 10 }],
      scale: undefined,
    });
    store.setProject(project, null);
    store.ui.page = 1;
    const layer = project.layers.find((entry) => entry.items.includes(symbol))!;
    store.setSelection([{ layerId: layer.id, itemId: symbol.id }]);

    const inspector = document.createElement("aside");
    document.body.append(inspector);
    renderInspector({ inspector } as unknown as ShellRefs, actionsStub());

    const toggleEl = inspector.querySelector<HTMLButtonElement>('[data-group-toggle="provenance"]');
    expect(toggleEl).not.toBeNull();
    expect(toggleEl!.getAttribute("aria-expanded")).toBe("false");
    const body = inspector.querySelector<HTMLElement>(
      '[data-group="provenance"] .inspector-group-body',
    )!;
    expect(body.hasAttribute("hidden")).toBe(true);
    toggleEl!.click();
    expect(body.hasAttribute("hidden")).toBe(false);
    expect(body.textContent).toContain("Imported page");
  });

  it("expands the full Active layer section in place when nothing is selected", () => {
    const project = makeProject();
    store.setProject(project, null);
    store.ui.page = 1;
    store.setSelection([]);
    const inspector = document.createElement("aside");
    document.body.append(inspector);
    renderInspector({ inspector } as unknown as ShellRefs, actionsStub());

    expect(inspector.querySelector(".inspector-empty-header")).not.toBeNull();
    const active = inspector.querySelector(".active-layer-section");
    expect(active?.textContent).toContain("Active layer");
    expect(active?.textContent).toContain("Layer colour");
    expect(active?.querySelector(".inspector-delete-layer")?.textContent).toContain("Delete layer");
    // The full section is in the scroll flow, not hidden behind an overflow.
    expect(active?.querySelector("[hidden]")).toBeNull();
  });

  it("disables editing controls in a view-only session", () => {
    const project = makeProject();
    add(project, "measure", { id: "len_1" });
    const item = project.layers.flatMap((layer) => layer.items)[0];
    store.setProject(project, null);
    store.setReadOnly(true);
    store.ui.page = 1;
    const layer = project.layers.find((entry) => entry.items.includes(item))!;
    store.setSelection([{ layerId: layer.id, itemId: item.id }]);

    const inspector = document.createElement("aside");
    document.body.append(inspector);
    renderInspector({ inspector } as unknown as ShellRefs, actionsStub());

    const category = inspector.querySelector<HTMLSelectElement>(
      ".inspector-group[data-group='measurement'] select",
    );
    expect(category?.disabled).toBe(true);
    expect(inspector.textContent).toContain("View-only");

    // Disclosure controls stay operable in view-only (review P2, #503):
    // group heads expand/collapse and the layer overflow opens, while the
    // editing controls revealed inside them remain disabled.
    const labelToggle = inspector.querySelector<HTMLButtonElement>('[data-group-toggle="label"]')!;
    expect(labelToggle.disabled).toBe(false);
    const labelBody = inspector.querySelector<HTMLElement>(
      '[data-group="label"] .inspector-group-body',
    )!;
    // Group open state is session state shared across renders, so assert the
    // click flips it rather than assuming a starting state.
    const labelWasHidden = labelBody.hasAttribute("hidden");
    labelToggle.click();
    expect(labelBody.hasAttribute("hidden")).toBe(!labelWasHidden);
    expect(
      inspector.querySelector<HTMLInputElement>('[aria-label="Measurement label size in points"]')
        ?.disabled,
    ).toBe(true);

    const measurementToggle = inspector.querySelector<HTMLButtonElement>(
      '[data-group-toggle="measurement"]',
    )!;
    expect(measurementToggle.disabled).toBe(false);
    const measurementBody = inspector.querySelector<HTMLElement>(
      '[data-group="measurement"] .inspector-group-body',
    )!;
    const measurementWasHidden = measurementBody.hasAttribute("hidden");
    measurementToggle.click();
    expect(measurementBody.hasAttribute("hidden")).toBe(!measurementWasHidden);

    const more = inspector.querySelector<HTMLButtonElement>('[data-toggle="layer-more"]')!;
    expect(more.disabled).toBe(false);
    const panel = inspector.querySelector<HTMLElement>(".inspector-layer-panel")!;
    expect(panel.hasAttribute("hidden")).toBe(true);
    more.click();
    expect(panel.hasAttribute("hidden")).toBe(false);
    expect(inspector.querySelector<HTMLButtonElement>(".inspector-delete-layer")?.disabled).toBe(
      true,
    );
    expect(
      inspector.querySelector<HTMLButtonElement>(".inspector-action-duplicate")?.disabled,
    ).toBe(true);
  });
});
