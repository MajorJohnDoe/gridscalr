import type { ToolChestTool, ToolType } from "../../../model/types";

/**
 * Localization-free example rows for the empty-set structure preview. The UI
 * maps each stable key to catalog strings, so the pure model owns no prose.
 */

export interface ManagerExampleRow {
  key: "exit" | "extinguisher" | "sign" | "template";
  group: "safe" | "fire" | "crescent" | null;
  type: ToolType;
  mode: ToolChestTool["mode"];
  home: "project" | "local";
  size: string;
}

export function exampleRows(): ManagerExampleRow[] {
  return [
    { key: "exit", type: "svg", mode: "copy", group: "safe", home: "project", size: "48 kB" },
    {
      key: "extinguisher",
      type: "svg",
      mode: "copy",
      group: "fire",
      home: "project",
      size: "62 kB",
    },
    { key: "sign", type: "image", mode: "copy", group: "crescent", home: "local", size: "120 kB" },
    { key: "template", type: "templateRef", mode: "apply", group: null, home: "project", size: "" },
  ];
}
