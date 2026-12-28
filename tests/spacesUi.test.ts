// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  applySpaceDraft,
  createSpace,
  emptySpaceDraft,
  saveSpaceDraft,
  spaceDraftFor,
} from "../src/features/spaces";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { withTestPageIds } from "./helpers/pages";

function makeProject(pages = 1): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", pages)));
}

function addSpace(
  project: Project,
  name: string,
  kind: "building" | "floor" | "room" | "zone",
  parentId = "",
  number = "",
) {
  const result = createSpace(project, {
    ...emptySpaceDraft(project.spaces),
    name,
    kind,
    parentId,
    number,
  });
  expect(result.problems).toEqual([]);
  return result.space!;
}

afterEach(() => {
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
  store.closeProject();
});

describe("space draft actions", () => {
  it("applies a space draft in one mutation and refuses stale ids without writing", () => {
    const project = makeProject();
    const kitchen = addSpace(project, "Kitchen", "room");
    store.setProject(project, null);

    const revision = store.revision;
    const created = applySpaceDraft({
      ...emptySpaceDraft(project.spaces),
      name: "Hall",
      kind: "room",
    });
    expect(created.applied).toBe(true);
    expect(created.problems).toEqual([]);
    expect(created.space).toMatchObject({ name: "Hall", kind: "room" });
    expect(store.revision).toBe(revision + 1);

    const updated = applySpaceDraft({ ...spaceDraftFor(kitchen), name: "Store" });
    expect(updated.applied).toBe(true);
    expect(updated.problems).toEqual([]);
    expect(updated.space?.id).toBe(kitchen.id);
    expect(
      store.project?.spaces.some((space) => space.id === kitchen.id && space.name === "Store"),
    ).toBe(true);
    expect(store.revision).toBe(revision + 2);

    const staleRevision = store.revision;
    const stale = applySpaceDraft({
      ...spaceDraftFor(kitchen),
      id: "space_missing",
      name: "Gone",
    });
    expect(stale).toEqual({ applied: false, problems: [{ code: "spaceNotFound" }] });
    expect(store.revision).toBe(staleRevision);

    const invalid = applySpaceDraft({
      ...emptySpaceDraft(store.project!.spaces),
      name: " ",
    });
    expect(invalid).toEqual({
      applied: false,
      problems: [{ code: "missingSpaceName", property: "name" }],
    });
    expect(store.revision).toBe(staleRevision);
  });

  it("refuses applySpaceDraft in view-only with an explicit non-success result", () => {
    const project = makeProject();
    addSpace(project, "Kitchen", "room");
    store.setProject(project, null);
    store.setReadOnly(true);
    try {
      const before = {
        revision: store.revision,
        canUndo: store.canUndo,
        dirty: store.dirty,
        project: JSON.stringify(store.project),
      };
      const draft = { ...emptySpaceDraft(project.spaces, { kind: "room" }), name: "Attic" };
      const result = applySpaceDraft(draft);
      expect(result).toEqual({ applied: false, failure: "viewOnly", problems: [] });
      expect(result.space).toBeUndefined();
      expect(saveSpaceDraft(draft)).toEqual([]);
      expect(store.revision).toBe(before.revision);
      expect(store.canUndo).toBe(before.canUndo);
      expect(store.dirty).toBe(before.dirty);
      expect(store.project?.spaces).toHaveLength(1);
      expect(JSON.stringify(store.project)).toBe(before.project);
    } finally {
      store.setReadOnly(false);
    }
  });
});
