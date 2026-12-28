// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { clearScheduleCache, SCHEDULE_ROW_HEIGHT, tableWindow } from "../src/features/schedules";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
import {
  MEASUREMENT_COLUMNS,
  measurementProject,
  scheduleRow,
  scheduleView,
} from "./helpers/takeoffWorkspaceInspector";
import {
  addScheduleEntry,
  length,
  mountWorkspace,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

const read = (path: string): string => readFileSync(resolve(__dirname, "..", path), "utf8");

interface CssRule {
  selectors: string[];
  body: string;
}

/** Top-level rules only; comments stripped and selector whitespace folded. */
function topLevelRules(css: string): CssRule[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: CssRule[] = [];
  let index = 0;
  while (index < source.length) {
    const open = source.indexOf("{", index);
    if (open < 0) break;
    const selector = source.slice(index, open).trim().replace(/\s+/g, " ");
    let depth = 1;
    let cursor = open + 1;
    while (cursor < source.length && depth > 0) {
      if (source[cursor] === "{") depth += 1;
      else if (source[cursor] === "}") depth -= 1;
      cursor += 1;
    }
    const body = source.slice(open + 1, cursor - 1).trim();
    index = cursor;
    if (!selector || selector.startsWith("@")) continue;
    rules.push({
      selectors: selector.split(",").map((part) => part.trim()),
      body,
    });
  }
  return rules;
}

function declarations(css: string, selector: string): string {
  return topLevelRules(css)
    .filter((rule) => rule.selectors.includes(selector))
    .map((rule) => rule.body)
    .join("\n");
}

let mounted: MountedWorkspace | null = null;

afterEach(() => {
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  clearScheduleCache();
});

describe("Mängdscheman table metrics aligned with Beställning (#754)", () => {
  it("mirrors the Beställning table type scale, cell padding and row rhythm", () => {
    const views = read("src/styles/takeoff-workspace-views.css");
    const surfaces = read("src/styles/dialogSurfaces.css");
    const schedules = read("src/styles/schedules.css");
    const scope = ".tws-schedules-region > .schedules-table-wrap .schedules-table";

    // Beställning is the reference: 12 px body, 10 px uppercase head, 7×10 px cells.
    expect(declarations(surfaces, ".quantity-table")).toContain("font-size: 12px;");
    expect(declarations(surfaces, ".quantity-table th")).toContain("font-size: 10px;");
    expect(declarations(surfaces, ".quantity-table th")).toContain("letter-spacing: 0.05em;");
    expect(declarations(surfaces, ".quantity-table th")).toContain("text-transform: uppercase;");
    expect(declarations(surfaces, ".quantity-table th")).toContain("padding: 7px 10px;");
    expect(declarations(surfaces, ".quantity-table td")).toContain("padding: 7px 10px;");

    // The live workspace schedule table uses the same scale and row rhythm.
    expect(declarations(views, scope)).toContain("font-size: 12px;");
    const head = declarations(views, `${scope} thead th`);
    expect(head).toContain("font-size: 10px;");
    expect(head).toContain("font-weight: 700;");
    expect(head).toContain("letter-spacing: 0.05em;");
    expect(head).toContain("text-transform: uppercase;");
    expect(head).toContain("height: 39px;");
    expect(head).toContain("border-bottom-color: var(--dialog-border-strong);");
    expect(head).toContain("padding: 7px 10px;");

    const cellSelectors = [
      `${scope} thead th`,
      `${scope} tbody tr:not(.schedules-spacer):not(.schedules-empty-row) td`,
      `${scope} tfoot th`,
      `${scope} tfoot td`,
    ];
    for (const selector of cellSelectors) {
      expect(declarations(views, selector), selector).toContain("padding: 7px 10px;");
    }
    expect(declarations(views, `${scope} tbody tr`)).toContain(`height: ${SCHEDULE_ROW_HEIGHT}px;`);
    expect(declarations(views, `${scope} tbody tr.schedules-row.is-interactive`)).toContain(
      `height: ${SCHEDULE_ROW_HEIGHT}px;`,
    );
    expect(declarations(views, `${scope} tfoot tr`)).toContain("height: 42px;");
    expect(declarations(views, `${scope} .schedules-group-toggle`)).toContain("margin-block: 0;");

    // Dock, builder, dialog and preview tables keep their compact metrics.
    expect(declarations(schedules, ".schedules-table")).toContain("font-size: 11px;");
    expect(
      declarations(schedules, ".schedules-table tbody tr.schedules-row.is-interactive"),
    ).toContain("height: 24px;");
    expect(declarations(schedules, ".schedules-table-wrap")).toContain("overflow: auto;");
    expect(declarations(schedules, ".schedules-table thead th")).toContain("position: sticky;");
    expect(declarations(schedules, ".schedules-table thead th")).toContain("top: 0;");
    for (const selector of [".schedules-table th", ".schedules-table td"]) {
      expect(declarations(schedules, selector)).toContain("text-overflow: ellipsis;");
      expect(declarations(schedules, selector)).toContain("white-space: nowrap;");
    }
  });

  it("virtualises with the 41 px row contract and keeps the scroll window bounded", () => {
    expect(SCHEDULE_ROW_HEIGHT).toBe(41);
    const viewport = SCHEDULE_ROW_HEIGHT * 10;
    const window = tableWindow(100, SCHEDULE_ROW_HEIGHT * 50, viewport);
    expect(window).toEqual({ start: 42, end: 68 });
    expect(tableWindow(0, 0, viewport)).toEqual({ start: 0, end: 0 });
  });

  it("keeps long names, many columns and row selection on the virtual live table", () => {
    const project = measurementProject("project_schedule_metrics_columns");
    const longLabel = `Very long measurement name ${"for scanning ".repeat(8)}end`;
    length(project, "item_long_name", { label: longLabel });
    addScheduleEntry(project, "sched_metrics", "Metrics", "measurements", {
      columns: [
        { id: "c1", field: "label", visible: true },
        { id: "c2", field: "category", visible: true },
        { id: "c3", field: "room", visible: true },
        { id: "c4", field: "value", visible: true },
        { id: "c5", field: "unit", visible: true },
        { id: "c6", field: "status", visible: true },
        { id: "c7", field: "tag", visible: true },
        { id: "c8", field: "page", visible: true },
      ],
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    const view = scheduleView(mounted);
    const wrap = view.querySelector<HTMLElement>(".tws-schedules-region > .schedules-table-wrap")!;
    expect(wrap).toBeTruthy();
    expect(wrap.getAttribute("role")).toBe("region");
    expect(wrap.tabIndex).toBe(0);
    const table = wrap.querySelector<HTMLTableElement>(".schedules-table")!;
    expect(table.style.minWidth).toBe(`${8 * 84}px`);
    expect(wrap.querySelectorAll("thead th")).toHaveLength(8);

    const row = scheduleRow(mounted, "measurement:item_long_name")!;
    expect(row.querySelector("td")?.textContent).toBe(longLabel);
    row.click();
    expect(row.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(row);
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_long_name"]);
  });

  it("keeps grouped rows, collapse toggles and selection under the shared row metric", () => {
    const project = measurementProject("project_schedule_metrics_grouped");
    const [first, second] = project.categories;
    length(project, "item_first", { label: "First", categoryId: first.id });
    length(project, "item_second", { label: "Second", categoryId: second.id });
    addScheduleEntry(project, "sched_grouped_metrics", "Grouped metrics", "measurements", {
      columns: MEASUREMENT_COLUMNS,
      groupBy: "category",
    });
    store.setProject(project, null);
    mounted = mountWorkspace();
    expect(openTakeoffWorkspace()).toBe(true);

    const view = scheduleView(mounted);
    const wrap = (): HTMLElement =>
      view.querySelector<HTMLElement>(".tws-schedules-region > .schedules-table-wrap")!;
    expect(wrap()).toBeTruthy();
    const groups = () => [...wrap().querySelectorAll<HTMLElement>(".schedules-group-row")];
    expect(groups()).toHaveLength(2);
    expect(wrap().querySelectorAll(".schedules-row[data-row-id]")).toHaveLength(2);

    const toggle = groups()[0].querySelector<HTMLButtonElement>(".schedules-group-toggle")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    toggle.click();
    expect(
      groups()[0].querySelector(".schedules-group-toggle")?.getAttribute("aria-expanded"),
    ).toBe("false");
    expect(wrap().querySelectorAll(".schedules-row[data-row-id]")).toHaveLength(1);

    const row = scheduleRow(mounted, "measurement:item_second")!;
    row.click();
    expect(row.getAttribute("aria-selected")).toBe("true");
    expect(mounted.controller.session.selectedRowIds).toEqual(["measurement:item_second"]);
  });
});
