// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderInspector } from "../src/ui/inspector";
import { selectionSection } from "../src/ui/selectionInspector";
import type { PanelActions } from "../src/ui/panels";
import type { ShellRefs } from "../src/ui/shell";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import { layerVisibleOnPage } from "../src/model/layers";
import { t } from "../src/i18n";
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
  // Section-tab session state is shared across mounts in this file (like the
  // #503 accordion state), so start each mount on its data tab; tests that
  // need the Appearance tab click it explicitly. The untouched default is
  // covered by a dedicated manual mount below.
  host.querySelector<HTMLButtonElement>('[data-section-tab="data"]')?.click();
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

function groupBody(host: HTMLElement, id: string): HTMLElement {
  return host.querySelector<HTMLElement>(`[data-group="${id}"] .inspector-group-body`)!;
}

function sectionTab(host: HTMLElement, tab: "data" | "appearance"): HTMLButtonElement {
  return host.querySelector<HTMLButtonElement>(`[data-section-tab="${tab}"]`)!;
}

function tabPanel(host: HTMLElement, tab: "data" | "appearance"): HTMLElement {
  return host.querySelector<HTMLElement>(`[data-section-panel="${tab}"]`)!;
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
    // The section tab bar sits in the sticky region under the layer strip.
    const tabBar = sticky!.querySelector("[data-section-tabs]");
    expect(tabBar).not.toBeNull();
    expect(strip!.compareDocumentPosition(tabBar!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sectionTab(host, "data").textContent).toContain("Measurement & quantities");
    expect(sectionTab(host, "appearance").textContent).toContain("Appearance");
    expect(tabPanel(host, "data").hasAttribute("hidden")).toBe(false);
    expect(tabPanel(host, "appearance").hasAttribute("hidden")).toBe(true);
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
    const category = host.querySelector<HTMLSelectElement>('[data-section-panel="data"] select');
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

describe("inspector section tabs (#512)", () => {
  it("defaults a fresh item kind to the data tab with only its panel shown", () => {
    // Manual mount (no helper click): the schedule groupId has never been
    // activated in this file, so this observes the untouched default.
    const project = makeProject();
    const item = add(project, "draw", {
      id: "sched_1",
      kind: "schedule",
      scheduleId: "missing_schedule",
      points: [{ x: 0, y: 0 }],
      scale: undefined,
    });
    store.setProject(project, null);
    store.ui.page = 1;
    const layer = project.layers.find((entry) => entry.items.includes(item))!;
    store.setSelection([{ layerId: layer.id, itemId: item.id }]);
    const host = document.createElement("div");
    host.append(selectionSection(project, actionsStub()));
    document.body.append(host);

    expect(sectionTab(host, "data").getAttribute("aria-selected")).toBe("true");
    expect(sectionTab(host, "appearance").getAttribute("aria-selected")).toBe("false");
    expect(tabPanel(host, "data").hasAttribute("hidden")).toBe(false);
    expect(tabPanel(host, "appearance").hasAttribute("hidden")).toBe(true);
    sectionTab(host, "appearance").click();
    expect(tabPanel(host, "appearance").hasAttribute("hidden")).toBe(false);
    expect(tabPanel(host, "data").hasAttribute("hidden")).toBe(true);
  });

  it("regroups measurement controls: data tab, Area then Fält below it, label block in Appearance", () => {
    const project = makeProject();
    const item = add(project, "measure", {
      id: "area_1",
      kind: "area",
      label: "Floor",
      labelSize: 8,
    });
    const { host } = mount(project, [item]);
    const data = tabPanel(host, "data");
    const appearance = tabPanel(host, "appearance");

    // The standalone "Label on drawing" accordion group is gone (#512).
    expect(host.querySelector(".inspector-group[data-group='label']")).toBeNull();
    expect(data.textContent).toContain("Category");
    // Area sub-block sits in the data tab, Fält right below it.
    const areaIndex = data.textContent!.indexOf("Area mode");
    const fieldsIndex = data.textContent!.indexOf("Fields");
    expect(areaIndex).toBeGreaterThan(-1);
    expect(fieldsIndex).toBeGreaterThan(areaIndex);
    // Exactly today's Fields empty state, with the manage entry, in data only.
    expect(data.textContent).toContain("No custom fields apply to this measurement.");
    expect(data.textContent).toContain("Manage fields");
    expect(appearance.textContent).not.toContain("No custom fields apply");
    expect(appearance.textContent).not.toContain("Manage fields");

    // Appearance holds the style controls and the accentuated label block.
    sectionTab(host, "appearance").click();
    expect(appearance.textContent).toContain("Colour — this item");
    const block = appearance.querySelector<HTMLElement>("[data-inspector-label-block]")!;
    expect(block).not.toBeNull();
    expect(block.textContent).toContain("Label");
    expect(block.textContent).toContain("Label size");
    expect(block.textContent).toContain("Reset label size");
    expect(block.querySelector('[aria-label="Measurement label size in points"]')).not.toBeNull();
    expect(data.querySelector("[data-inspector-label-block]")).toBeNull();
  });

  it("keeps count controls in the data tab and the volume depth in Appearance", () => {
    const countProject = makeProject();
    const count = add(countProject, "measure", { id: "cnt_1", kind: "count", countType: "other" });
    const { host } = mount(countProject, [count]);
    expect(tabPanel(host, "data").textContent).toContain("Object type");
    expect(tabPanel(host, "data").textContent).toContain("Pieces per object");

    document.body.replaceChildren();
    const volumeProject = makeProject();
    const volume = add(volumeProject, "measure", { id: "vol_1", kind: "volume", depth: 2 });
    const second = mount(volumeProject, [volume]);
    const depth = tabPanel(second.host, "appearance").querySelector<HTMLInputElement>(
      '[aria-label="Volume depth"]',
    );
    expect(depth).not.toBeNull();
    expect(depth!.value).toBe("2");
    expect(tabPanel(second.host, "data").querySelector('[aria-label="Volume depth"]')).toBeNull();
  });

  it("preserves field values and DOM nodes when switching tabs", () => {
    const project = makeProject();
    const item = add(project, "measure", { id: "len_1", label: "Wall" });
    const { host } = mount(project, [item]);
    const labelInput = host.querySelector<HTMLInputElement>("#selection-label-input")!;
    labelInput.value = "Edited but unsaved";
    const roomInput = tabPanel(host, "data").querySelector<HTMLInputElement>("input[type='text']");

    sectionTab(host, "appearance").click();
    expect(tabPanel(host, "appearance").hasAttribute("hidden")).toBe(false);
    sectionTab(host, "data").click();

    expect(host.querySelector<HTMLInputElement>("#selection-label-input")).toBe(labelInput);
    expect(labelInput.value).toBe("Edited but unsaved");
    expect(roomInput).not.toBeNull();
  });

  it("shows the Edit button beside the category and count-type dropdowns with the full name in title/aria-label", () => {
    const project = makeProject();
    const wallId = project.categories.find((entry) => entry.name === "Wall")!.id;
    const item = add(project, "measure", { id: "len_1", categoryId: wallId });
    const { host } = mount(project, [item]);
    const edit = host.querySelector<HTMLButtonElement>(".takeoff-edit-object")!;
    expect(edit.textContent?.trim()).toBe("Edit");
    expect(edit.title).toBe("Edit object “Wall”…");
    expect(edit.getAttribute("aria-label")).toBe("Edit object “Wall”…");
    expect(edit.parentElement?.classList.contains("inspector-select-edit-row")).toBe(true);
    expect(edit.parentElement?.querySelector("select")).not.toBeNull();

    document.body.replaceChildren();
    const countProject = makeProject();
    const count = add(countProject, "measure", { id: "cnt_1", kind: "count", countType: "other" });
    const second = mount(countProject, [count]);
    const edits = [...second.host.querySelectorAll<HTMLButtonElement>(".takeoff-edit-object")];
    // Object-type row first, then the category row; both use the short label.
    expect(edits.map((entry) => entry.textContent?.trim())).toEqual(["Edit", "Edit"]);
    expect(edits[0].getAttribute("aria-label")).toContain("Edit object");
    expect(edits[0].parentElement?.querySelector("select")).not.toBeNull();
  });

  it("jumps from the label-state chip to the label block and resets the position in two clicks", () => {
    const project = makeProject();
    const item = add(project, "measure", {
      id: "len_lock",
      kind: "length",
      labelFit: "center",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
    });
    const { host } = mount(project, [item]);

    const chip = host.querySelector<HTMLButtonElement>("[data-inspector-label-chip]")!;
    expect(chip).not.toBeNull();
    expect(chip.textContent).toBe("Label: locked in Center");
    expect(chip.title).toBe("Show the label controls in Appearance");
    // Dot on the Appearance tab reflects the same locked state.
    const appearanceTab = sectionTab(host, "appearance");
    expect(appearanceTab.querySelector(".inspector-section-tab-dot")).not.toBeNull();
    expect(appearanceTab.dataset.labelState).toBe("Label: locked in Center");
    expect(appearanceTab.getAttribute("aria-label")).toContain("Label: locked in Center");
    // No explanatory prose paragraph remains anywhere in the inspector.
    expect(host.textContent).not.toContain("adapts to the available space");
    expect(host.textContent).not.toContain("Drag the label to release it");

    expect(tabPanel(host, "data").hasAttribute("hidden")).toBe(false);
    chip.click();
    expect(tabPanel(host, "appearance").hasAttribute("hidden")).toBe(false);
    expect(tabPanel(host, "data").hasAttribute("hidden")).toBe(true);
    const block = host.querySelector<HTMLElement>("[data-inspector-label-block]")!;
    expect(block.classList.contains("is-flashing")).toBe(true);
    expect(block.textContent).toContain("Label: locked in Center");

    const reset = [...block.querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.textContent === "Reset label position",
    )!;
    const release = [...block.querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.textContent === "Release inside area",
    )!;
    expect(release).toBeTruthy();
    reset.click();
    expect(item.labelFit).toBeUndefined();
  });

  it("puts the label reset/release actions in one row under the size slider (#522)", () => {
    const project = makeProject();
    const item = add(project, "measure", {
      id: "len_row",
      labelOffset: { x: 12, y: 4 },
      labelSize: 8,
    });
    const { host } = mount(project, [item]);
    sectionTab(host, "appearance").click();
    const block = host.querySelector<HTMLElement>("[data-inspector-label-block]")!;
    const row = block.querySelector<HTMLElement>("[data-inspector-label-actions]")!;
    expect(row).not.toBeNull();
    const buttons = [...row.querySelectorAll<HTMLButtonElement>("button")];
    expect(buttons.map((entry) => entry.textContent)).toEqual([
      "Reset label position",
      "Reset label size",
    ]);
    // The row sits under the size slider, not above it.
    const slider = block.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect(slider.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Handlers are unchanged: each reset clears only its own state.
    buttons[1].click();
    expect(item.labelSize).toBeUndefined();
    expect(item.labelOffset).toEqual({ x: 12, y: 4 });
    buttons[0].click();
    expect(item.labelOffset).toBeUndefined();

    // A default label has no actions row at all, and a locked-in label with
    // an explicit size shows all three actions in the same row, in order.
    document.body.replaceChildren();
    const lockedProject = makeProject();
    const locked = add(lockedProject, "measure", {
      id: "len_locked_row",
      labelFit: "center",
      labelSize: 9,
    });
    const second = mount(lockedProject, [locked]);
    const secondRow = second.host.querySelector<HTMLElement>("[data-inspector-label-actions]")!;
    expect([...secondRow.querySelectorAll("button")].map((entry) => entry.textContent)).toEqual([
      "Reset label position",
      "Release inside area",
      "Reset label size",
    ]);

    document.body.replaceChildren();
    const plainProject = makeProject();
    const plain = add(plainProject, "measure", { id: "len_plain" });
    const third = mount(plainProject, [plain]);
    expect(third.host.querySelector("[data-inspector-label-actions]")).toBeNull();
  });

  it("shows no chip or dot for a default label, and a moved chip for a manual offset", () => {
    const project = makeProject();
    const item = add(project, "measure", { id: "len_1" });
    const { host } = mount(project, [item]);
    expect(host.querySelector("[data-inspector-label-chip]")).toBeNull();
    expect(sectionTab(host, "appearance").querySelector(".inspector-section-tab-dot")).toBeNull();

    document.body.replaceChildren();
    const movedProject = makeProject();
    const moved = add(movedProject, "measure", {
      id: "len_moved",
      labelOffset: { x: 12, y: 4 },
    });
    const second = mount(movedProject, [moved]);
    expect(second.host.querySelector("[data-inspector-label-chip]")?.textContent).toBe(
      "Label: moved",
    );
    expect(
      sectionTab(second.host, "appearance").querySelector(".inspector-section-tab-dot"),
    ).not.toBeNull();
  });

  it("labels cloud fill colour and cloud text colour distinctly across the tabs", () => {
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

    expect(tabPanel(host, "data").textContent).toContain("Cloud fill colour");
    expect(tabPanel(host, "data").textContent).toContain("Fill opacity");
    expect(tabPanel(host, "data").textContent).toContain("Edit text");
    const appearance = tabPanel(host, "appearance");
    expect(appearance.textContent).toContain("Cloud text colour");
    expect(appearance.textContent).not.toContain("Cloud fill colour");
  });

  it("shows symbol status in its data tab and rotation in Appearance, and image mode controls in data", () => {
    const project = makeProject();
    const symbol = add(project, "draw", {
      id: "sym_1",
      kind: "symbol",
      symbolId: "fire.extinguisher",
      points: [{ x: 10, y: 10 }],
      scale: undefined,
    });
    const { host } = mount(project, [symbol]);
    expect(sectionTab(host, "data").textContent).toContain("Symbol");
    expect(tabPanel(host, "data").textContent).toContain("Status");
    expect(tabPanel(host, "data").querySelector('[aria-label="Rotation in degrees"]')).toBeNull();
    expect(
      tabPanel(host, "appearance").querySelector('[aria-label="Rotation in degrees"]'),
    ).not.toBeNull();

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
    expect(sectionTab(second.host, "data").textContent).toContain("Image");
    const data = tabPanel(second.host, "data");
    expect(data.textContent).toContain("Image mode");
    const modeValues = [...data.querySelectorAll<HTMLOptionElement>("select option")].map(
      (entry) => entry.value,
    );
    expect(modeValues).toContain("background");
    expect(modeValues).toContain("annotation");
    expect(data.textContent).toContain("List label (optional)");
    expect(data.querySelector("#selection-label-input")).not.toBeNull();
    expect(data.querySelector('input[type="range"]')).not.toBeNull();
    expect(data.querySelector('[aria-label="Rotation in degrees"]')).toBeNull();
    expect(
      tabPanel(second.host, "appearance").querySelector('[aria-label="Rotation in degrees"]'),
    ).not.toBeNull();

    document.body.replaceChildren();
    const svgProject = makeProject();
    svgProject.assets.asset_svg = {
      id: "asset_svg",
      name: "Sign.svg",
      kind: "svg",
      mime: "image/svg+xml",
      width: 24,
      height: 24,
      byteSize: 0,
      data: "",
    };
    const svgImage = add(svgProject, "draw", {
      id: "img_svg",
      kind: "image",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      scale: undefined,
      image: { assetId: "asset_svg", mode: "background" },
    });
    const svgMount = mount(svgProject, [svgImage]);
    const svgData = tabPanel(svgMount.host, "data");
    expect(svgData.textContent).not.toContain("Image mode");
    expect(
      [...svgData.querySelectorAll<HTMLOptionElement>("select option")].some(
        (entry) => entry.value === "background" || entry.value === "annotation",
      ),
    ).toBe(false);
    expect(svgData.querySelector('input[type="range"]')).not.toBeNull();
    expect(svgData.textContent).toContain("Sign.svg");
  });

  it("keeps text and drawing-shape controls split across the same two tabs", () => {
    const project = makeProject();
    const text = add(project, "draw", {
      id: "txt_1",
      kind: "text",
      text: "Note",
      points: [{ x: 10, y: 10 }],
      scale: undefined,
    });
    const { host } = mount(project, [text]);
    expect(sectionTab(host, "data").textContent).toContain("Text");
    expect(tabPanel(host, "data").textContent).toContain("Edit text");
    expect(tabPanel(host, "appearance").textContent).toContain("Text colour");
    expect(
      tabPanel(host, "appearance").querySelector('[aria-label="Rotation in degrees"]'),
    ).not.toBeNull();
    expect(tabPanel(host, "data").querySelector('[aria-label="Rotation in degrees"]')).toBeNull();

    document.body.replaceChildren();
    const rectProject = makeProject();
    const rect = add(rectProject, "draw", {
      id: "rect_1",
      kind: "rect",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 80 },
        { x: 0, y: 80 },
      ],
      scale: undefined,
    });
    const second = mount(rectProject, [rect]);
    expect(sectionTab(second.host, "data").textContent).toContain("Rectangle");
    expect(tabPanel(second.host, "data").textContent).toContain("List label (optional)");
    expect(tabPanel(second.host, "appearance").textContent).toContain("Fill");
    expect(tabPanel(second.host, "appearance").textContent).toContain("Line style");
    expect(
      tabPanel(second.host, "appearance").querySelector('[aria-label="Rotation in degrees"]'),
    ).not.toBeNull();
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
    expect(host.querySelector("[data-section-tabs]")).toBeNull();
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
    expect(host.querySelector("[data-section-tabs]")).toBeNull();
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
  it("collapses imported-page provenance below the tab content by default", () => {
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
    // The provenance group sits below the section tabs (#512), reachable
    // without switching the active tab.
    const tabBar = inspector.querySelector("[data-section-tabs]")!;
    expect(tabBar).not.toBeNull();
    expect(
      tabBar.compareDocumentPosition(toggleEl!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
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
      '[data-section-panel="data"] select',
    );
    expect(category?.disabled).toBe(true);
    const editObject = inspector.querySelector<HTMLButtonElement>(".takeoff-edit-object")!;
    expect(editObject.disabled).toBe(true);
    expect(editObject.title).toBe(t("viewOnly.disabled"));
    expect(inspector.textContent).toContain("View-only");

    // Disclosure controls stay operable in view-only (review P2, #503;
    // section tabs and the label chip since #512): tab switches and the
    // layer overflow reveal already-rendered, read-only content, while the
    // editing controls revealed inside them remain disabled.
    const appearanceTab = sectionTab(inspector, "appearance");
    expect(appearanceTab.disabled).toBe(false);
    const appearanceWasHidden = tabPanel(inspector, "appearance").hasAttribute("hidden");
    appearanceTab.click();
    expect(tabPanel(inspector, "appearance").hasAttribute("hidden")).toBe(!appearanceWasHidden);
    expect(
      inspector.querySelector<HTMLInputElement>('[aria-label="Measurement label size in points"]')
        ?.disabled,
    ).toBe(true);

    const dataTab = sectionTab(inspector, "data");
    expect(dataTab.disabled).toBe(false);
    const dataWasHidden = tabPanel(inspector, "data").hasAttribute("hidden");
    dataTab.click();
    expect(tabPanel(inspector, "data").hasAttribute("hidden")).toBe(!dataWasHidden);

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
