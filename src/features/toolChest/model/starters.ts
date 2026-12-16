import { STARTER_TOOL_SET_ID } from "../../../model/toolChest";
import type { ToolChestTool, ToolSet } from "../../../model/types";
import { t } from "../../../i18n";

/**
 * The built-in read-only Start demo set (ADR 0018). It is generated in code
 * with fixed ids and message-key names — never stored in a project or the
 * local library — and translated when rendered. "Gör till mitt eget set…"
 * deep-copies it into a real home with a new id and `copiedFrom` pointing
 * at the starter. Geometry in copy templates is relative to the origin;
 * placement translates it to the click point.
 */

const STARTER_TIME = "2026-01-01T00:00:00.000Z";

function tool(
  id: string,
  nameKey: Parameters<typeof t>[0],
  type: ToolChestTool["type"],
  mode: ToolChestTool["mode"],
  payload: ToolChestTool["payload"],
  extra: Partial<ToolChestTool> = {},
): ToolChestTool {
  return {
    id,
    name: t(nameKey),
    type,
    mode,
    ...(payload ? { payload } : {}),
    tags: [],
    favorite: false,
    createdAt: STARTER_TIME,
    updatedAt: STARTER_TIME,
    ...extra,
  };
}

/** The Start set in the current interface language. */
export function starterToolSet(): ToolSet {
  return {
    id: STARTER_TOOL_SET_ID,
    name: t("toolChest.starter.name"),
    icon: "toolbox",
    tags: [],
    description: t("toolChest.starter.description"),
    favorite: false,
    order: -1,
    revision: 1,
    updatedAt: STARTER_TIME,
    tools: [
      tool("starter_tool_measure", "toolChest.starter.measure.name", "measure", "properties", {
        measurementKind: "length",
        room: "",
        color: "#e30613",
        strokeWidth: 2,
      }),
      tool("starter_tool_count", "toolChest.starter.count.name", "count", "properties", {
        countType: "door",
        countQuantity: 1,
      }),
      tool("starter_tool_symbol", "toolChest.starter.symbol.name", "symbol", "properties", {
        symbolId: "fire.extinguisher",
        symbolSize: 24,
        status: "approved",
      }),
      tool("starter_tool_stamp", "toolChest.starter.stamp.name", "stamp", "copy", {
        color: "#2f9e44",
        fontSize: 12,
        textTemplate: t("toolChest.starter.stampTemplate", { user: "{user}", date: "{date}" }),
        itemTemplate: {
          kind: "stamp",
          points: [{ x: 0, y: 0 }],
          color: "#2f9e44",
          strokeWidth: 2,
          text: t("toolChest.starter.stampTemplate", { user: "{user}", date: "{date}" }),
          fontSize: 12,
        },
      }),
      tool("starter_tool_text", "toolChest.starter.text.name", "text", "copy", {
        color: "#1a2024",
        fontSize: 12,
        textTemplate: t("toolChest.starter.noteTemplate", { date: "{date}" }),
        itemTemplate: {
          kind: "text",
          points: [{ x: 0, y: 0 }],
          color: "#1a2024",
          strokeWidth: 2,
          text: t("toolChest.starter.noteTemplate", { date: "{date}" }),
          fontSize: 12,
        },
      }),
      tool("starter_tool_cloud", "toolChest.starter.shape.name", "shape", "copy", {
        color: "#e30613",
        strokeWidth: 2,
        itemTemplate: {
          kind: "cloud",
          points: [
            { x: -40, y: -25 },
            { x: 40, y: -25 },
            { x: 40, y: 25 },
          ],
          color: "#e30613",
          strokeWidth: 2,
          text: t("toolChest.starter.cloudText"),
          fontSize: 12,
          cloudRadius: 8,
        },
      }),
      tool("starter_tool_callout", "toolChest.starter.callout.name", "text", "copy", {
        color: "#1971c2",
        fontSize: 12,
        itemTemplate: {
          kind: "callout",
          points: [
            { x: 0, y: 0 },
            { x: 60, y: -30 },
          ],
          color: "#1971c2",
          strokeWidth: 2,
          text: t("toolChest.starter.calloutText"),
          fontSize: 12,
        },
      }),
      tool(
        "starter_tool_template",
        "toolChest.starter.template.name",
        "templateRef",
        "apply",
        undefined,
        { templateRef: { owner: "factory", templateId: "factory_doors_floor" } },
      ),
    ],
  };
}
