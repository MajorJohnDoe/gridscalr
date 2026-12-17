// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { setLanguagePreference } from "../src/i18n";
import { createProject, defaultDocument } from "../src/model/layers";
import type { MarkupItem, Project, ToolChestTool, ToolSet } from "../src/model/types";
import {
  copySetPlan,
  diffCopy,
  diffIsEmpty,
  duplicateSetPlan,
  findCopyConflict,
  resolveConflictName,
} from "../src/features/toolChest/model/copyPlan";
import {
  buildToolFromItem,
  itemTemplateOf,
  toolTypeForItem,
} from "../src/features/toolChest/model/fromItem";
import {
  armPlanFor,
  buildPlacedCopyItem,
  translatedCopyPoints,
} from "../src/features/toolChest/model/place";
import {
  createToolSet,
  freeSetName,
  moveSetOrder,
  orderedSets,
} from "../src/features/toolChest/model/set";
import {
  DEFAULT_SOURCE_SELECTION,
  favouriteTools,
  normalizeSourceSelection,
  searchTools,
  setsForSource,
  sourceSelectionLabel,
} from "../src/features/toolChest/model/sourceFilter";
import {
  resolveTemplateRef,
  templateRefResolves,
} from "../src/features/toolChest/model/templateRefs";
import {
  canonicalizeTokenTemplate,
  dynamicTextForPlacement,
  localizeTokenTemplate,
  localizedTokenName,
  refreshedDynamicText,
  resolveTokenTemplate,
  templateNeedsUser,
} from "../src/features/toolChest/model/tokens";
import { canvasToolFor, layerKindForTool } from "../src/features/toolChest/model/tool";
import { validateToolSets } from "../src/features/toolChest/model/validate";
import {
  loadDisplayName,
  loadLocalToolSets,
  loadLocalToolSetsWithReport,
  saveDisplayName,
  saveLocalToolSets,
  TOOL_CHEST_LIBRARY_KEY,
  TOOL_CHEST_LIBRARY_LIMIT,
} from "../src/features/toolChest/io/localLibrary";
import { normalizeToolSets } from "../src/io/projectFile/toolChest";
import {
  parseToolsFile,
  serializeToolsFile,
  suggestedToolsFileName,
  toolsFileApproxBytes,
} from "../src/features/toolChest/io/toolsFile";
import type { TakeoffTemplate } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function tool(
  id: string,
  type: ToolChestTool["type"],
  mode: ToolChestTool["mode"],
  name = id,
): ToolChestTool {
  return {
    id,
    name,
    type,
    mode,
    payload:
      mode === "copy"
        ? {
            itemTemplate: {
              kind: "text",
              points: [{ x: 0, y: 0 }],
              color: "#e30613",
              strokeWidth: 2,
              text: "Hi",
            },
          }
        : {},
    tags: ["plan"],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function makeSet(id: string, name = "Set"): ToolSet {
  return {
    id,
    name,
    icon: "toolbox",
    tags: ["tag"],
    favorite: false,
    order: 0,
    revision: 3,
    updatedAt: NOW,
    tools: [
      tool("tool_a", "measure", "properties", "Length"),
      tool("tool_stamp", "stamp", "copy", "Stamp"),
      {
        id: "tool_ref",
        name: "Template ref",
        type: "templateRef",
        mode: "apply",
        templateRef: { owner: "project", templateId: "tmpl_1" },
        tags: [],
        favorite: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
  };
}

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function sequentialIds() {
  let next = 0;
  return (prefix: string) => `${prefix}_${++next}`;
}

describe("tool set helpers", () => {
  it("creates sets with defaults and orders moves deterministically", () => {
    const created = createToolSet(
      { id: "set_1", name: "  Mine  ", icon: "star", color: "#1971c2", tags: ["a"], now: NOW },
      2,
    );
    expect(created).toMatchObject({ id: "set_1", name: "Mine", icon: "star", order: 2 });
    const sets = [
      { ...created, id: "c", order: 2 },
      { ...created, id: "a", order: 0 },
      { ...created, id: "b", order: 1 },
    ];
    expect(orderedSets(sets).map((set) => set.id)).toEqual(["a", "b", "c"]);
    expect(moveSetOrder(sets, "c", -1).map((set) => set.id)).toEqual(["a", "c", "b"]);
    expect(freeSetName("Doors", new Set(["doors", "Doors (2)"]))).toBe("Doors (3)");
  });
});

describe("copy semantics", () => {
  it("deep-copies into a new home with new ids, copiedFrom and skipped template refs", () => {
    const source = makeSet("set_src", "Doors");
    const plan = copySetPlan(source, {
      fromStore: "project",
      newSetId: "set_copy",
      createId: sequentialIds(),
      now: NOW,
      exportedAt: NOW,
    });
    expect(plan.set.id).toBe("set_copy");
    expect(plan.skippedTemplateRefs).toBe(1);
    expect(plan.set.tools.map((entry) => entry.id)).toEqual(["tool_1", "tool_2"]);
    expect(plan.set.copiedFrom).toEqual({
      store: "project",
      setId: "set_src",
      revision: 3,
      exportedAt: NOW,
    });
    expect(source.tools).toHaveLength(3);
    plan.set.tools[0].name = "Changed";
    plan.set.tools[0].tags.push("new");
    expect(source.tools[0].name).toBe("Length");
    expect(source.tools[0].tags).toEqual(["plan"]);
  });

  it("duplicates in the same home keeping template references and numeric suffix", () => {
    const source = makeSet("set_src", "Doors");
    const plan = duplicateSetPlan(source, {
      newSetId: "set_dup",
      createId: sequentialIds(),
      now: NOW,
      takenNames: new Set(["Doors"]),
    });
    expect(plan.set.name).toBe("Doors (2)");
    expect(plan.set.tools).toHaveLength(3);
    expect(plan.skippedTemplateRefs).toBe(0);
    expect(plan.set.copiedFrom).toBeUndefined();
  });

  it("finds conflicts inside the target home and resolves copy names", () => {
    const target = [makeSet("set_1", "Doors")];
    expect(findCopyConflict({ id: "set_1", name: "Other" }, target)?.byId).toBe(true);
    expect(findCopyConflict({ id: "set_2", name: "doors" }, target)?.byId).toBe(false);
    expect(findCopyConflict({ id: "set_3", name: "Other" }, target)).toBeNull();
    expect(resolveConflictName("Doors", target, "copy")).toBe("Doors (2)");
    expect(resolveConflictName("Doors", target, "replace")).toBe("Doors");
  });

  it("diffs added, changed, removed and metadata, ignoring template references", () => {
    const original = makeSet("set_src", "Doors");
    const copy = structuredClone(original);
    copy.name = "Doors";
    copy.tools = copy.tools.filter((entry) => entry.type !== "templateRef");
    copy.tools[0].name = "Length changed";
    copy.tools.push(tool("tool_new", "symbol", "properties", "New"));
    copy.tools = copy.tools.filter((entry) => entry.id !== "tool_stamp");
    const diff = diffCopy(original, copy);
    expect(diff.changedToolIds).toEqual(["tool_a"]);
    expect(diff.addedToolIds).toEqual(["tool_stamp"]);
    expect(diff.removedToolIds).toEqual(["tool_new"]);
    expect(diff.metaChanged).toBe(false);
    copy.icon = "star";
    expect(diffCopy(original, copy).metaChanged).toBe(true);
    expect(diffIsEmpty(diffCopy(original, structuredClone(original)))).toBe(true);
  });

  it("ignores housekeeping timestamps in an actual copySetPlan diff and still detects changes", () => {
    const original = makeSet("set_src", "Doors");
    const plan = copySetPlan(original, {
      fromStore: "project",
      newSetId: "set_copy",
      createId: sequentialIds(),
      now: "2026-02-02T00:00:00.000Z",
    });
    expect(plan.set.tools.every((entry) => entry.updatedAt === "2026-02-02T00:00:00.000Z")).toBe(
      true,
    );
    expect(diffIsEmpty(diffCopy(original, plan.set))).toBe(true);

    plan.set.tools[0].payload = { ...plan.set.tools[0].payload, color: "#ffffff" };
    plan.set.tools.push(tool("tool_added", "symbol", "properties", "Added"));
    plan.set.tools = plan.set.tools.filter((entry) => entry.name !== "Stamp");
    const diff = diffCopy(original, plan.set);
    expect(diff.changedToolIds).toEqual(["tool_a"]);
    expect(diff.addedToolIds).toEqual(["tool_stamp"]);
    expect(diff.removedToolIds).toEqual(["tool_added"]);
  });

  it("compares a normalized local copy canonically so a fresh copy has an empty diff", () => {
    const measureTool = buildToolFromItem(
      {
        id: "item_measure",
        pageId: pageIdFor(1),
        kind: "length",
        points: [
          { x: 0, y: 0 },
          { x: 80, y: 0 },
        ],
        color: "#e30613",
        strokeWidth: 2,
        categoryId: "cat_wall",
        room: "A1",
        lineStyle: "dashed",
        labelSize: 6,
        createdAt: NOW,
        updatedAt: NOW,
      },
      { id: "tool_measure", name: "Wall", mode: "properties", now: NOW },
    )!;
    const stampTool = buildToolFromItem(
      {
        id: "item_stamp",
        pageId: pageIdFor(1),
        kind: "stamp",
        points: [{ x: 0, y: 0 }],
        color: "#2f9e44",
        strokeWidth: 2,
        fontSize: 12,
        text: "Reviewed {user}",
        dynamicText: { template: "Reviewed {user}", resolved: "Reviewed A", resolvedAt: NOW },
        createdAt: NOW,
        updatedAt: NOW,
      },
      { id: "tool_stamp", name: "Stamp", mode: "copy", now: NOW },
    )!;
    const original: ToolSet = { ...makeSet("set_src", "Doors"), tools: [measureTool, stampTool] };
    const plan = copySetPlan(original, {
      fromStore: "project",
      newSetId: "set_copy",
      createId: sequentialIds(),
      now: "2026-02-02T00:00:00.000Z",
    });
    // A local home reads its copy back through the schema 30 normalizer, which
    // writes payload keys in a different insertion order than buildToolFromItem.
    const [normalized] = normalizeToolSets([plan.set]);
    expect(normalized).toBeDefined();
    expect(diffIsEmpty(diffCopy(original, normalized))).toBe(true);

    normalized.tools.find((entry) => entry.name === "Wall")!.payload = {
      ...normalized.tools.find((entry) => entry.name === "Wall")!.payload,
      color: "#ffffff",
    };
    normalized.tools.push(tool("tool_added", "symbol", "properties", "Added"));
    normalized.tools = normalized.tools.filter((entry) => entry.name !== "Stamp");
    const diff = diffCopy(original, normalized);
    expect(diff.changedToolIds).toEqual(["tool_measure"]);
    expect(diff.addedToolIds).toEqual(["tool_stamp"]);
    expect(diff.removedToolIds).toEqual(["tool_added"]);
  });
});

describe("tokens", () => {
  it("localizes UI token names while storing canonical keys", async () => {
    await setLanguagePreference("sv");
    expect(localizedTokenName("user")).toBe("{användare}");
    expect(canonicalizeTokenTemplate("Granskad av {användare} {datum} {tid}")).toBe(
      "Granskad av {user} {date} {time}",
    );
    expect(localizeTokenTemplate("Reviewed {user} {date}")).toBe("Reviewed {användare} {datum}");
    const values = { user: "Anna", date: "16 dec 2026", time: "14:35" };
    expect(resolveTokenTemplate("Hej {user} {okänd}", values)).toBe("Hej Anna {okänd}");
    expect(templateNeedsUser("{user}")).toBe(true);
    expect(templateNeedsUser("{date}")).toBe(false);
    const placed = dynamicTextForPlacement("Granskad av {user} {date}", values, NOW);
    expect(placed.text).toBe("Granskad av Anna 16 dec 2026");
    expect(placed.dynamicText).toEqual({
      template: "Granskad av {user} {date}",
      resolved: "Granskad av Anna 16 dec 2026",
      resolvedAt: NOW,
    });
    expect(refreshedDynamicText(placed.dynamicText, { ...values, user: "Bo" }, NOW).resolved).toBe(
      "Granskad av Bo 16 dec 2026",
    );
    await setLanguagePreference("en");
  });
});

describe("source filter", () => {
  it("filters sources, searches names/tags and lists favourites", () => {
    const project = makeSet("p1", "Doors");
    project.tools[0].favorite = true;
    const local = makeSet("l1", "Clips");
    local.tools[0].name = "Fire door";
    local.tools[0].tags = ["fire"];
    local.tools[0].favorite = true;
    expect(
      setsForSource(DEFAULT_SOURCE_SELECTION, [project], [local]).map((e) => e.source),
    ).toEqual(["project", "local"]);
    expect(
      setsForSource({ project: false, local: true }, [project], [local]).map((e) => e.set.id),
    ).toEqual(["l1"]);
    expect(setsForSource({ project: false, local: false }, [project], [local])).toEqual([]);
    const typeWord = () => "measure";
    const hits = searchTools({ project: true, local: true }, [project], [local], "fire", typeWord);
    expect(hits.project).toHaveLength(0);
    expect(hits.local.map((hit) => hit.tool.name)).toEqual(["Fire door"]);
    expect(
      searchTools({ project: true, local: false }, [project], [local], "Length", typeWord).project,
    ).toHaveLength(1);
    expect(favouriteTools({ project: true, local: true }, [project], [local])).toHaveLength(2);
    expect(sourceSelectionLabel({ project: true, local: true })).toBe("both");
    expect(sourceSelectionLabel({ project: true, local: false })).toBe("project");
    expect(sourceSelectionLabel({ project: false, local: true })).toBe("local");
    expect(
      normalizeSourceSelection({ project: false, local: false }, { project: true, local: false }),
    ).toEqual({ project: true, local: false });
    expect(
      normalizeSourceSelection({ project: false, local: false }, { project: false, local: false }),
    ).toEqual(DEFAULT_SOURCE_SELECTION);
  });
});

describe("template references", () => {
  const factories = [
    {
      id: "factory_doors_floor",
      name: "Factory",
      snapshot: {
        version: 1,
        categories: [],
        countTypes: [],
        fieldDefinitions: [],
        fieldSets: [],
        schedules: [],
      },
    },
  ] as unknown as TakeoffTemplate[];
  const projectTemplates = [{ id: "tmpl_1", name: "Project" } as TakeoffTemplate];
  const localTemplates = [{ id: "tmpl_2", name: "Local" } as TakeoffTemplate];

  it("resolves only in its own home and always resolves factory templates", () => {
    expect(
      templateRefResolves(
        resolveTemplateRef(
          { owner: "project", templateId: "tmpl_1" },
          { home: "project", projectTemplates, localTemplates, factoryTemplates: factories },
        ),
      ),
    ).toBe(true);
    expect(
      resolveTemplateRef(
        { owner: "project", templateId: "tmpl_1" },
        { home: "local", projectTemplates, localTemplates, factoryTemplates: factories },
      ).template,
    ).toBeNull();
    expect(
      resolveTemplateRef(
        { owner: "local", templateId: "tmpl_2" },
        { home: "local", projectTemplates, localTemplates, factoryTemplates: factories },
      ).template?.id,
    ).toBe("tmpl_2");
    expect(
      resolveTemplateRef(
        { owner: "factory", templateId: "factory_doors_floor" },
        { home: "local", projectTemplates, localTemplates, factoryTemplates: factories },
      ).template?.id,
    ).toBe("factory_doors_floor");
  });
});

describe("from item and placement", () => {
  it("builds tools from supported items and rejects image and schedule items", () => {
    const base: MarkupItem = {
      id: "item_1",
      pageId: pageIdFor(1),
      kind: "length",
      points: [
        { x: 10, y: 20 },
        { x: 110, y: 20 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      categoryId: "cat_wall",
      room: "A1",
      createdAt: NOW,
      updatedAt: NOW,
    };
    expect(toolTypeForItem(base)).toBe("measure");
    const measure = buildToolFromItem(base, {
      id: "t1",
      name: "Wall",
      mode: "properties",
      now: NOW,
    })!;
    expect(measure.payload).toMatchObject({
      measurementKind: "length",
      categoryId: "cat_wall",
      room: "A1",
      color: "#e30613",
    });
    expect(measure.payload?.itemTemplate).toBeUndefined();
    expect(toolTypeForItem({ ...base, kind: "image" })).toBe("image");
    expect(toolTypeForItem({ ...base, kind: "schedule" })).toBeNull();
    expect(
      buildToolFromItem({ ...base, kind: "image" }, { id: "t", name: "x", mode: "copy", now: NOW }),
    ).toBeNull();
    const imageBuilt = buildToolFromItem(
      {
        ...base,
        kind: "image",
        points: [
          { x: 0, y: 0 },
          { x: 40, y: 20 },
        ],
        opacity: 0.5,
        rotation: 30,
        image: { assetId: "img_a", mode: "annotation" },
      },
      {
        id: "t_image",
        name: "Decal",
        mode: "copy",
        now: NOW,
        imageResource: { assetHash: "a".repeat(64), assetKind: "png" },
      },
    )!;
    expect(imageBuilt.type).toBe("image");
    expect(imageBuilt.payload).toMatchObject({
      assetHash: "a".repeat(64),
      assetKind: "png",
      widthPt: 40,
      heightPt: 20,
      imageMode: "annotation",
      opacity: 0.5,
      rotation: 30,
    });
    expect(imageBuilt.payload?.itemTemplate).toBeUndefined();
    const copy = buildToolFromItem(
      {
        ...base,
        kind: "stamp",
        text: "Reviewed {user}",
        dynamicText: { template: "Reviewed {user}", resolved: "Reviewed A", resolvedAt: NOW },
      },
      { id: "t2", name: "Stamp", mode: "copy", now: NOW },
    )!;
    expect(copy.payload?.textTemplate).toBe("Reviewed {user}");
    expect(copy.payload?.itemTemplate?.dynamicText?.template).toBe("Reviewed {user}");
    expect(itemTemplateOf({ ...base, id: "x", pageId: "page_1" })).not.toHaveProperty("id");
    expect(itemTemplateOf(base)).not.toHaveProperty("pageId");
  });

  it("arms properties tools and translates copy snapshots to the click point", () => {
    const project = makeProject();
    const base: MarkupItem = {
      id: "item_stamp",
      pageId: pageIdFor(1),
      kind: "stamp",
      points: [{ x: 0, y: 0 }],
      color: "#2f9e44",
      strokeWidth: 2,
      text: "Reviewed {user} {date}",
      fontSize: 12,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const tool = buildToolFromItem(base, {
      id: "tool_stamp",
      name: "Reviewed",
      mode: "copy",
      now: NOW,
      textTemplate: "Reviewed {user} {date}",
    })!;
    expect(translatedCopyPoints(tool, { x: 100, y: 50 })).toEqual([{ x: 100, y: 50 }]);
    const item = buildPlacedCopyItem(
      project,
      tool,
      { x: 100, y: 50 },
      pageIdFor(1),
      { user: "Anna", date: "16 dec 2026", time: "14:35" },
      NOW,
      "item_new",
    )!;
    expect(item.id).toBe("item_new");
    expect(item.points).toEqual([{ x: 100, y: 50 }]);
    expect(item.text).toBe("Reviewed Anna 16 dec 2026");
    expect(item.dynamicText?.template).toBe("Reviewed {user} {date}");
    expect(item.visible).toBe(true);
    expect(item.locked).toBe(false);
    expect(tool.payload?.itemTemplate?.text).toBe("Reviewed {user} {date}");
    item.points[0].x = 999;
    expect(tool.payload?.itemTemplate?.points[0].x).toBe(0);
    const plan = armPlanFor(tool, { user: "Anna", date: "16 dec 2026", time: "14:35" });
    expect(plan.canvasTool).toBe("stamp");
    expect(plan.stampText).toBe("Reviewed Anna 16 dec 2026");
    expect(canvasToolFor(tool)).toBe("stamp");
    expect(layerKindForTool(tool)).toBe("draw");
  });

  it("falls back to the receiving project defaults for dangling category and count type", () => {
    const project = makeProject();
    const base: MarkupItem = {
      id: "item_count",
      pageId: pageIdFor(1),
      kind: "count",
      points: [{ x: 0, y: 0 }],
      color: "#e30613",
      strokeWidth: 2,
      countType: "missing_type",
      categoryId: "missing_cat",
      countQuantity: 2,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const tool = buildToolFromItem(base, { id: "t_count", name: "Count", mode: "copy", now: NOW })!;
    const placed = buildPlacedCopyItem(
      project,
      tool,
      { x: 5, y: 5 },
      pageIdFor(1),
      { user: "", date: "", time: "" },
      NOW,
      "item_count_new",
    )!;
    expect(placed.countType).toBe("other");
    expect(placed.categoryId).toBe(project.settings.quantity.defaultCategoryId);
  });
});

describe("tools file and local library", () => {
  it("serializes and parses with a checksum and keeps sourceHome provenance", async () => {
    const set = makeSet("set_1", "Doors");
    const text = await serializeToolsFile([set], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "project",
    });
    const parsed = await parseToolsFile(text);
    expect(parsed?.checksumOk).toBe(true);
    expect(parsed?.file.sourceHome).toBe("project");
    expect(parsed?.file.sets[0].tools).toHaveLength(3);
    expect(parsed?.file.manifest.toolCount).toBe(3);
    expect(await parseToolsFile(text)).toEqual(parsed);
    const tampered = JSON.parse(text) as { sets: Array<{ name: string }> };
    tampered.sets[0].name = "Changed";
    expect((await parseToolsFile(JSON.stringify(tampered)))?.checksumOk).toBe(false);
    expect(await parseToolsFile("not json")).toBeNull();
    expect(await parseToolsFile(JSON.stringify({ formatVersion: 2 }))).toBeNull();
    expect(suggestedToolsFileName("Mina verktyg 2")).toBe("mina-verktyg-2.gridscalr-tools");
    expect(toolsFileApproxBytes([set])).toBeGreaterThan(0);
  });

  it("degrades to an empty local library and keeps the display name optional and local", () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
    };
    expect(loadLocalToolSets(storage)).toEqual([]);
    expect(saveLocalToolSets([makeSet("local_1")], storage)).toEqual({ ok: true });
    expect(loadLocalToolSets(storage).map((set) => set.id)).toEqual(["local_1"]);
    memory.set(TOOL_CHEST_LIBRARY_KEY, "{broken");
    expect(loadLocalToolSets(storage)).toEqual([]);
    const refusing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => undefined,
    };
    expect(loadLocalToolSets(refusing)).toEqual([]);
    expect(saveLocalToolSets([makeSet("x")], refusing)).toEqual({
      ok: false,
      reason: "storage",
    });
    memory.set(TOOL_CHEST_LIBRARY_KEY, JSON.stringify([makeSet("local_1")]));
    const tooMany = Array.from({ length: TOOL_CHEST_LIBRARY_LIMIT + 1 }, (_, index) =>
      makeSet(`set_${index}`),
    );
    expect(saveLocalToolSets(tooMany, storage)).toEqual({ ok: false, reason: "limit" });
    expect(loadLocalToolSets(storage).map((set) => set.id)).toEqual(["local_1"]);
    memory.set(TOOL_CHEST_LIBRARY_KEY, JSON.stringify(tooMany));
    const loaded = loadLocalToolSetsWithReport(storage);
    expect(loaded.sets).toHaveLength(TOOL_CHEST_LIBRARY_LIMIT);
    expect(loaded.dropped).toBe(1);
    memory.set(TOOL_CHEST_LIBRARY_KEY, JSON.stringify([makeSet("local_1")]));
    expect(loadDisplayName(storage)).toBe("");
    saveDisplayName("  Anna Lind  ", storage);
    expect(loadDisplayName(storage)).toBe("Anna Lind");
    saveDisplayName("   ", storage);
    expect(loadDisplayName(storage)).toBe("");
  });

  it("preserves kind configuration through a copy-tool save/load/placement round trip", () => {
    const project = makeProject();
    const base: MarkupItem = {
      id: "item_1",
      pageId: pageIdFor(1),
      kind: "cloud",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 50 },
      ],
      color: "#e30613",
      strokeWidth: 2,
      text: "Cloud",
      cloudRadius: 12,
      textOffset: { x: 5, y: 6 },
      textBoxWidth: 140,
      textBoxHeight: 80,
      labelOffset: { x: 1, y: 2 },
      labelAnchor: { x: 3, y: 4 },
      labelSize: 9,
      labelFit: "top-left",
      padding: 7,
      rows: [{ id: "row_a", label: "P1", legend: "Pipe" }],
      rowSpacing: 14,
      showBadges: false,
      showLegend: false,
      lineTypeId: "lt_1",
      textBackground: "white",
      excludedFromTakeoff: true,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const cases: Array<{
      item: MarkupItem;
      kind: MarkupItem["kind"];
      check: (item: MarkupItem) => void;
    }> = [
      {
        item: base,
        kind: "cloud",
        check: (placed) => {
          expect(placed.kind).toBe("cloud");
          expect(placed.cloudRadius).toBe(12);
          expect(placed.textOffset).toEqual({ x: 5, y: 6 });
          expect(placed.textBoxWidth).toBe(140);
          expect(placed.textBoxHeight).toBe(80);
        },
      },
      {
        item: {
          ...base,
          kind: "callout",
          points: [
            { x: 0, y: 0 },
            { x: 60, y: -30 },
          ],
        },
        kind: "callout",
        check: (placed) => {
          expect(placed.kind).toBe("callout");
          expect(placed.textBoxWidth).toBe(140);
          expect(placed.textBoxHeight).toBe(80);
        },
      },
      {
        item: {
          ...base,
          kind: "textbox",
          points: [
            { x: 0, y: 0 },
            { x: 120, y: 60 },
          ],
          padding: 9,
          textBackground: "white",
        },
        kind: "textbox",
        check: (placed) => {
          expect(placed.kind).toBe("textbox");
          expect(placed.padding).toBe(9);
          expect(placed.textBackground).toBe("white");
        },
      },
      {
        item: {
          ...base,
          kind: "polyline",
          points: [
            { x: 0, y: 0 },
            { x: 50, y: 50 },
          ],
          lineTypeId: "lt_1",
        },
        kind: "polyline",
        check: (placed) => {
          expect(placed.kind).toBe("polyline");
          expect(placed.lineTypeId).toBe("lt_1");
        },
      },
      {
        item: {
          ...base,
          kind: "rail",
          points: [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
          ],
          rows: [{ id: "row_a", label: "P1", legend: "Pipe" }],
          rowSpacing: 14,
          showBadges: false,
          showLegend: false,
        },
        kind: "rail",
        check: (placed) => {
          expect(placed.kind).toBe("rail");
          expect(placed.rows).toEqual([{ id: "row_a", label: "P1", legend: "Pipe" }]);
          expect(placed.rowSpacing).toBe(14);
          expect(placed.showBadges).toBe(false);
          expect(placed.showLegend).toBe(false);
        },
      },
    ];
    for (const entry of cases) {
      const tool = buildToolFromItem(entry.item, {
        id: `tool_${entry.kind}`,
        name: entry.kind,
        mode: "copy",
        now: NOW,
      })!;
      expect(tool.payload?.itemTemplate).not.toHaveProperty("excludedFromTakeoff");
      const [loaded] = normalizeToolSets([{ ...makeSet("set_rt"), tools: [tool] }]);
      const placed = buildPlacedCopyItem(
        project,
        loaded.tools[0],
        { x: 20, y: 30 },
        pageIdFor(1),
        { user: "Anna", date: "16 dec 2026", time: "14:35" },
        NOW,
        `placed_${entry.kind}`,
      )!;
      entry.check(placed);
      expect(placed.excludedFromTakeoff).toBeUndefined();
    }
    const measure: MarkupItem = {
      ...base,
      id: "item_measure",
      kind: "length",
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
      ],
      labelOffset: { x: 4, y: 5 },
      labelAnchor: { x: 6, y: 7 },
      labelSize: 8,
      color: "not-a-colour",
    };
    const measureTool = buildToolFromItem(measure, {
      id: "tool_measure",
      name: "Length",
      mode: "copy",
      now: NOW,
    })!;
    const [loadedMeasure] = normalizeToolSets([{ ...makeSet("set_rt"), tools: [measureTool] }]);
    expect(loadedMeasure.tools[0].payload?.itemTemplate?.color).toBe("#f70808");
    const placedMeasure = buildPlacedCopyItem(
      project,
      loadedMeasure.tools[0],
      { x: 10, y: 20 },
      pageIdFor(1),
      { user: "", date: "", time: "" },
      NOW,
      "placed_measure",
    )!;
    expect(placedMeasure.labelOffset).toEqual({ x: 4, y: 5 });
    expect(placedMeasure.labelAnchor).toEqual({ x: 6, y: 7 });
    expect(placedMeasure.labelSize).toBe(8);
  });

  it("applies payload configuration fields on placement even without them in the template", () => {
    const project = makeProject();
    const tool: ToolChestTool = {
      id: "tool_payload",
      name: "Payload cloud",
      type: "shape",
      mode: "copy",
      payload: {
        cloudRadius: 16,
        textBoxWidth: 180,
        textBoxHeight: 95,
        lineTypeId: "lt_payload",
        textOffset: { x: 2, y: 3 },
        padding: 6,
        rows: [{ id: "row_p", label: "P1" }],
        rowSpacing: 12,
        showBadges: false,
        showLegend: false,
        itemTemplate: {
          kind: "cloud",
          points: [
            { x: 0, y: 0 },
            { x: 40, y: 0 },
            { x: 40, y: 30 },
          ],
          color: "#e30613",
          strokeWidth: 2,
        },
      },
      tags: [],
      favorite: false,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const placed = buildPlacedCopyItem(
      project,
      tool,
      { x: 15, y: 25 },
      pageIdFor(1),
      { user: "", date: "", time: "" },
      NOW,
      "item_payload",
    )!;
    expect(placed.cloudRadius).toBe(16);
    expect(placed.textBoxWidth).toBe(180);
    expect(placed.textBoxHeight).toBe(95);
    expect(placed.lineTypeId).toBe("lt_payload");
    expect(placed.textOffset).toEqual({ x: 2, y: 3 });
    expect(placed.padding).toBe(6);
    expect(placed.rows).toEqual([{ id: "row_p", label: "P1" }]);
    expect(placed.rowSpacing).toBe(12);
    expect(placed.showBadges).toBe(false);
    expect(placed.showLegend).toBe(false);
  });

  it("preserves the underlying canvas tool kind and reusable settings for properties tools", () => {
    const kinds = [
      "rect",
      "ellipse",
      "arrow",
      "line",
      "polyline",
      "pen",
      "highlight",
      "rail",
      "text",
      "textbox",
      "callout",
      "cloud",
      "delta",
      "stamp",
    ] as const;
    for (const kind of kinds) {
      const item: MarkupItem = {
        id: `item_${kind}`,
        pageId: pageIdFor(1),
        kind,
        points: [
          { x: 0, y: 0 },
          { x: 40, y: 20 },
        ],
        color: "#e30613",
        strokeWidth: 2,
        text: "Note",
        createdAt: NOW,
        updatedAt: NOW,
      };
      const properties = buildToolFromItem(item, {
        id: `tool_${kind}`,
        name: kind,
        mode: "properties",
        now: NOW,
      })!;
      expect(properties.payload?.itemKind).toBe(kind);
      expect(properties.payload?.itemTemplate).toBeUndefined();
      expect(canvasToolFor(properties)).toBe(kind);
      expect(layerKindForTool(properties)).toBe("draw");
      const copy = buildToolFromItem(item, {
        id: `copy_${kind}`,
        name: kind,
        mode: "copy",
        now: NOW,
      })!;
      expect(copy.payload?.itemTemplate?.kind).toBe(kind);
      expect(canvasToolFor(copy)).toBe(kind);
    }

    const rect: MarkupItem = {
      id: "item_rect",
      pageId: pageIdFor(1),
      kind: "rect",
      points: [
        { x: 0, y: 0 },
        { x: 50, y: 30 },
      ],
      color: "#e30613",
      strokeWidth: 3,
      fillColor: "#445566",
      opacity: 0.4,
      lineStyle: "dashed",
      rotation: 25,
      createdAt: NOW,
      updatedAt: NOW,
    };
    const rectTool = buildToolFromItem(rect, {
      id: "tool_rect",
      name: "Rect",
      mode: "properties",
      now: NOW,
    })!;
    expect(armPlanFor(rectTool, { user: "", date: "", time: "" })).toMatchObject({
      canvasTool: "rect",
      color: "#e30613",
      strokeWidth: 3,
      fillColor: "#445566",
      opacity: 0.4,
      lineStyle: "dashed",
      rotation: 25,
    });
    const [normalized] = normalizeToolSets([{ ...makeSet("set_props"), tools: [rectTool] }]);
    expect(normalized.tools[0].payload?.itemKind).toBe("rect");

    const callout: MarkupItem = {
      ...rect,
      id: "item_callout",
      kind: "callout",
      textBoxWidth: 160,
      textBoxHeight: 90,
      textBold: true,
      textAlign: "center",
      rotation: 15,
    };
    const calloutTool = buildToolFromItem(callout, {
      id: "tool_callout",
      name: "Callout",
      mode: "properties",
      now: NOW,
    })!;
    expect(armPlanFor(calloutTool, { user: "", date: "", time: "" })).toMatchObject({
      canvasTool: "callout",
      textBoxWidth: 160,
      textBoxHeight: 90,
      textBold: true,
      textAlign: "center",
      rotation: 15,
    });

    const stampTool = buildToolFromItem(
      {
        ...rect,
        id: "item_stamp_prop",
        kind: "stamp",
        points: [{ x: 0, y: 0 }],
        text: "APPROVED",
      },
      { id: "tool_stamp_prop", name: "Stamp", mode: "properties", now: NOW },
    )!;
    expect(armPlanFor(stampTool, { user: "", date: "", time: "" })).toMatchObject({
      canvasTool: "stamp",
      stampText: "APPROVED",
    });
    const deltaTool = buildToolFromItem(
      {
        ...rect,
        id: "item_delta_prop",
        kind: "delta",
        points: [{ x: 0, y: 0 }],
        text: "B",
      },
      { id: "tool_delta_prop", name: "Delta", mode: "properties", now: NOW },
    )!;
    expect(armPlanFor(deltaTool, { user: "", date: "", time: "" })).toMatchObject({
      canvasTool: "delta",
      deltaText: "B",
    });
  });

  it("validates local sets for duplicate ids and invalid shapes", () => {
    const bad = [makeSet("s1"), { ...makeSet("s1"), icon: "bad", name: "" }];
    const codes = validateToolSets(bad);
    expect(codes).toContain("duplicateToolSetId");
    expect(codes).toContain("missingToolSetName");
    expect(codes).toContain("invalidToolSetIcon");
  });
});
