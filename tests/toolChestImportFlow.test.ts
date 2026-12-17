// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolChestTool, ToolSet } from "../src/model/types";
import type * as PlatformModule from "../src/io/platform";

const platformMock = vi.hoisted(() => ({
  picked: null as { name: string; path: string | null; text: string } | null,
}));

vi.mock("../src/io/platform", async (importOriginal) => {
  const actual = await importOriginal<typeof PlatformModule>();
  return {
    ...actual,
    pickToolsFile: vi.fn(async () => platformMock.picked),
    saveTextFile: vi.fn(async () => null),
  };
});

import {
  contentResourceFromBytes,
  importSetFlow,
  serializeToolsFile,
} from "../src/features/toolChest";

const NOW = "2026-01-01T00:00:00.000Z";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);

function imageTool(id: string, hash: string): ToolChestTool {
  return {
    id,
    name: id,
    type: "image",
    mode: "copy",
    payload: {
      assetHash: hash,
      assetKind: "png",
      widthPt: 20,
      heightPt: 20,
      imageMode: "background",
    },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function setWithTool(hash: string): ToolSet {
  return {
    id: "set_import",
    name: "Import",
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools: [imageTool("tool_image", hash)],
  };
}

beforeEach(() => {
  platformMock.picked = null;
  document.body.replaceChildren();
});

describe("Tool Chest import flow", () => {
  it("rejects malformed base64 exchange files cleanly instead of throwing", async () => {
    const png = await contentResourceFromBytes({
      bytes: PNG_BYTES,
      kind: "png",
      name: "Logo.png",
      width: 1,
      height: 1,
    });
    const valid = await serializeToolsFile([setWithTool(png.sha256)], {
      exportedWith: "1.1.0",
      exportedAt: NOW,
      sourceHome: "local",
      resources: [png],
    });
    const raw = JSON.parse(valid) as { assets: Array<Record<string, unknown>> };
    raw.assets[0].data = "data:image/png;base64,!!!!";
    platformMock.picked = {
      name: "broken.gridscalr-tools",
      path: null,
      text: JSON.stringify(raw),
    };
    await expect(importSetFlow()).resolves.toBe(false);
  });
});
