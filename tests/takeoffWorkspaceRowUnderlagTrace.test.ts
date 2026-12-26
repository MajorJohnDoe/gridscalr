import { expect, it } from "vitest";
import { takeoffWorkspaceRowUnderlag } from "../src/features/takeoffWorkspace";

it("returns null without an active schedule row selection", () => {
  expect(takeoffWorkspaceRowUnderlag({ project: null, schedule: null, rowId: null })).toBeNull();
});
