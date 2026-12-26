import { describe, expect, it } from "vitest";
import {
  defaultExpandedSpaceIds,
  defaultSelectedSpaceId,
  expandSpaceAncestors,
  newSpaceDraftContext,
  resolveSpaceSelection,
  spaceMatchesQuery,
  spaceParentIds,
  spaceTreeAncestorIds,
  visibleSpaceTree,
} from "../src/features/takeoffWorkspace";
import type { Space } from "../src/model/types";
import { standardProject } from "./helpers/takeoffWorkspaceSpaces";

function bare(name: string, kind: Space["kind"], parentId = ""): Space {
  return {
    id: `space_${name.toLowerCase()}`,
    kind,
    name,
    areaMode: "measured",
    createdAt: "",
    updatedAt: "",
    ...(parentId ? { parentId } : {}),
  };
}

describe("takeoff workspace Utrymmen tree model", () => {
  it("derives parent ids, ancestors, default expansion and deterministic selection", () => {
    const { project, house, ground, kitchen, hall } = standardProject();
    expect([...spaceParentIds(project.spaces)].sort()).toEqual([house.id, ground.id].sort());
    expect(spaceTreeAncestorIds(project.spaces, kitchen.id)).toEqual([ground.id, house.id]);
    expect([...defaultExpandedSpaceIds(project.spaces)].sort()).toEqual(
      [house.id, ground.id].sort(),
    );
    expect([...expandSpaceAncestors(new Set(), project.spaces, hall.id)].sort()).toEqual(
      [house.id, ground.id].sort(),
    );
    expect(defaultSelectedSpaceId(project.spaces)).toBe(kitchen.id);
    expect(resolveSpaceSelection(project.spaces, hall.id)).toBe(hall.id);
    expect(resolveSpaceSelection(project.spaces, "missing")).toBe(kitchen.id);
    expect(resolveSpaceSelection([], "missing")).toBeNull();
    expect(defaultSelectedSpaceId([bare("Only building", "building")])).toBe("space_only building");
    expect(defaultSelectedSpaceId([])).toBeNull();
  });

  it("stops ancestor walks on missing parents and cycles and handles invalid selected ids", () => {
    const a = bare("A", "room", "space_b");
    const b = bare("B", "floor", "space_a");
    const orphan = bare("Orphan", "room", "gone");
    expect(spaceTreeAncestorIds([a, b], a.id)).toEqual([]);
    expect(spaceTreeAncestorIds([orphan], orphan.id)).toEqual([]);
    expect(spaceTreeAncestorIds([a, b], "missing")).toEqual([]);
    expect(resolveSpaceSelection([a, b], 42)).toBe(a.id);
  });

  it("picks a deterministic new-space context from the selected node", () => {
    const { project, house, ground, kitchen } = standardProject();
    expect(newSpaceDraftContext([], null)).toEqual({ kind: "building", parentId: "" });
    expect(newSpaceDraftContext(project.spaces, house.id)).toEqual({
      kind: "room",
      parentId: house.id,
    });
    expect(newSpaceDraftContext(project.spaces, ground.id)).toEqual({
      kind: "room",
      parentId: ground.id,
    });
    expect(newSpaceDraftContext(project.spaces, kitchen.id)).toEqual({
      kind: "room",
      parentId: ground.id,
    });
    const orphan = bare("Orphan room", "room", "gone");
    expect(newSpaceDraftContext([...project.spaces, orphan], orphan.id)).toEqual({
      kind: "room",
      parentId: "",
    });
  });

  it("matches names, numbers and localized kind labels", () => {
    const { kitchen, ground } = standardProject();
    expect(spaceMatchesQuery(kitchen, "  KITCH ")).toBe(true);
    expect(spaceMatchesQuery(kitchen, "101")).toBe(true);
    expect(spaceMatchesQuery(kitchen, "room")).toBe(true);
    expect(spaceMatchesQuery(kitchen, "rum", () => "Rum")).toBe(true);
    expect(spaceMatchesQuery(ground, "kitchen")).toBe(false);
  });

  it("returns visible rows for expansion and keeps match ancestors expanded for search", () => {
    const { project, house, kitchen } = standardProject();
    const all = visibleSpaceTree(project.spaces, {
      expanded: defaultExpandedSpaceIds(project.spaces),
    });
    expect(all.map((row) => [row.space.name, row.depth, row.hasChildren, row.expanded])).toEqual([
      ["House", 0, true, true],
      ["Ground", 1, true, true],
      ["Kitchen", 2, false, false],
      ["Hall", 2, false, false],
    ]);
    expect(
      visibleSpaceTree(project.spaces, { expanded: new Set([house.id]) }).map(
        (row) => row.space.name,
      ),
    ).toEqual(["House", "Ground"]);

    const found = visibleSpaceTree(project.spaces, { query: "hall" });
    expect(found.map((row) => row.space.name)).toEqual(["House", "Ground", "Hall"]);
    expect(found.map((row) => [row.space.name, row.depth, row.expanded])).toEqual([
      ["House", 0, true],
      ["Ground", 1, true],
      ["Hall", 2, false],
    ]);
    expect(visibleSpaceTree(project.spaces, { query: "kitchen" }).map((r) => r.space.name)).toEqual(
      ["House", "Ground", "Kitchen"],
    );
    expect(visibleSpaceTree(project.spaces, { query: "101" }).map((r) => r.space.name)).toEqual([
      "House",
      "Ground",
      "Kitchen",
    ]);
    expect(visibleSpaceTree(project.spaces, { query: "zzz" })).toEqual([]);
    expect(visibleSpaceTree([], {})).toEqual([]);
    expect(spaceTreeAncestorIds(project.spaces, kitchen.id)).toContain(house.id);
    expect(visibleSpaceTree(project.spaces, { query: "ground" }).map((r) => r.space.name)).toEqual([
      "House",
      "Ground",
    ]);
  });
});
