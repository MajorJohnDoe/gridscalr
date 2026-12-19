import {
  DEFAULT_TOOL_SET_ICON,
  TOOL_GROUP_ID_MAX_LENGTH,
  TOOL_GROUP_NAME_MAX_LENGTH,
  TOOL_SET_COLORS,
  TOOL_SET_ICONS,
  TOOL_SET_MAX_GROUPS,
  TOOL_SET_MAX_SETS,
  TOOL_SET_MAX_TAGS,
  TOOL_SET_MAX_TOOLS,
  TOOL_SET_NAME_MAX_LENGTH,
  TOOL_SET_TAG_MAX_LENGTH,
  TOOL_NAME_MAX_LENGTH,
  isToolMode,
  isToolType,
} from "../../model/toolChest";
import type {
  ToolChest,
  ToolChestTool,
  ToolGroup,
  ToolSet,
  ToolTemplateRef,
} from "../../model/types";
import { normalizePayload } from "./toolChestPayload";

export { normalizeDynamicText } from "./toolChestPayload";

/**
 * Schema 30 tool-chest normalization, shared by project files, the app-local
 * library and `.gridscalr-tools` files so every home reads tools with the
 * same strictness. Unknown fields are ignored; malformed entries are
 * reported and dropped; duplicate ids are made unique deterministically.
 * References inside payloads (category, count type, template) are kept even
 * when they dangle — the integrity validator reports them, this normalizer
 * never silently remaps or drops a reference. Phase 1 stores no image
 * tools: an image item template is dropped and reported.
 */

type Report = (code: string) => void;

const FALLBACK_TIME = "2026-01-01T00:00:00.000Z";
function trimmed(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function validTime(value: unknown): string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : FALLBACK_TIME;
}

function normalizeTags(value: unknown, report?: Report): string[] {
  if (!Array.isArray(value)) return [];
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const tag = trimmed(entry, TOOL_SET_TAG_MAX_LENGTH);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
    if (tags.length >= TOOL_SET_MAX_TAGS) break;
  }
  if (tags.length !== value.length) report?.("repairedToolTags");
  return tags;
}

function uniqueInSet(base: string, used: Set<string>): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let suffix = 2;
  while (used.has(`${base}_${suffix}`)) suffix += 1;
  const id = `${base}_${suffix}`;
  used.add(id);
  return id;
}

function normalizeTemplateRef(value: unknown): ToolTemplateRef | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Partial<ToolTemplateRef>;
  if (raw.owner !== "project" && raw.owner !== "local" && raw.owner !== "factory") return undefined;
  const templateId = trimmed(raw.templateId, 120);
  return templateId ? { owner: raw.owner, templateId } : undefined;
}

/**
 * Schema 34 subgroups. Structurally malformed entries are reported and
 * skipped; duplicate ids are preserved (and reported by the validator and the
 * project doctor) so nothing is silently remapped. `order` is lower first and
 * the array order breaks ties.
 */
function normalizeGroups(value: unknown, report?: Report): ToolGroup[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    report?.("droppedToolGroup");
    return [];
  }
  const groups: ToolGroup[] = [];
  for (const [index, entry] of value.entries()) {
    if (groups.length >= TOOL_SET_MAX_GROUPS) {
      report?.("droppedToolGroup");
      continue;
    }
    if (typeof entry !== "object" || entry === null) {
      report?.("droppedToolGroup");
      continue;
    }
    const raw = entry as Partial<ToolGroup>;
    const id = trimmed(raw.id, TOOL_GROUP_ID_MAX_LENGTH);
    const name = trimmed(raw.name, TOOL_GROUP_NAME_MAX_LENGTH);
    if (!id || !name) {
      report?.("droppedToolGroup");
      continue;
    }
    groups.push({
      id,
      name,
      order:
        typeof raw.order === "number" && Number.isFinite(raw.order)
          ? Math.max(0, Math.round(raw.order))
          : index,
    });
  }
  return groups;
}

function normalizeTools(value: unknown, report?: Report): ToolChestTool[] {
  if (!Array.isArray(value)) return [];
  const tools: ToolChestTool[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (tools.length >= TOOL_SET_MAX_TOOLS) {
      report?.("droppedTool");
      continue;
    }
    if (typeof entry !== "object" || entry === null) {
      report?.("droppedTool");
      continue;
    }
    const raw = entry as Partial<ToolChestTool>;
    const rawId = trimmed(raw.id, 120);
    const name = trimmed(raw.name, TOOL_NAME_MAX_LENGTH);
    if (!rawId || !name || !isToolType(raw.type) || !isToolMode(raw.mode)) {
      report?.("droppedTool");
      continue;
    }
    const id = uniqueInSet(rawId, ids);
    if (id !== rawId) report?.("repairedToolId");
    const tool: ToolChestTool = {
      id,
      name,
      type: raw.type,
      mode: raw.type === "templateRef" ? "apply" : raw.mode,
      tags: normalizeTags(raw.tags, report),
      favorite: raw.favorite === true,
      createdAt: validTime(raw.createdAt),
      updatedAt: validTime(raw.updatedAt),
    };
    if (raw.groupId !== undefined) {
      if (typeof raw.groupId === "string" && raw.groupId.trim()) {
        // An unknown group id is preserved for the doctor, never remapped.
        tool.groupId = raw.groupId.trim().slice(0, TOOL_GROUP_ID_MAX_LENGTH);
      } else {
        report?.("droppedToolGroupReference");
      }
    }
    if (raw.type === "templateRef") {
      const ref = normalizeTemplateRef(raw.templateRef);
      if (!ref) {
        report?.("droppedTool");
        continue;
      }
      tool.templateRef = ref;
    } else {
      tool.payload = normalizePayload(raw.payload, report);
      const snapshotDefined =
        raw.type === "image" || raw.type === "svg" || raw.type === "selection";
      if (tool.mode === "copy" && !snapshotDefined && !tool.payload?.itemTemplate) {
        // A copy tool without a usable snapshot would place nothing. Image,
        // SVG and selection tools (schema 31) define their content through a
        // resource hash or composition snapshot instead of itemTemplate.
        report?.("droppedTool");
        continue;
      }
    }
    tools.push(tool);
  }
  return tools;
}

/** Normalizes a bare sets array (local library, tools files). */
export function normalizeToolSets(value: unknown, report?: Report): ToolSet[] {
  if (!Array.isArray(value)) return [];
  const sets: ToolSet[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (sets.length >= TOOL_SET_MAX_SETS) {
      report?.("droppedToolSet");
      continue;
    }
    if (typeof entry !== "object" || entry === null) {
      report?.("droppedToolSet");
      continue;
    }
    const raw = entry as Partial<ToolSet>;
    const rawId = trimmed(raw.id, 120);
    const name = trimmed(raw.name, TOOL_SET_NAME_MAX_LENGTH);
    if (!rawId || !name) {
      report?.("droppedToolSet");
      continue;
    }
    const id = uniqueInSet(rawId, ids);
    if (id !== rawId) report?.("repairedToolSetId");
    const icon =
      typeof raw.icon === "string" && TOOL_SET_ICONS.includes(raw.icon)
        ? raw.icon
        : DEFAULT_TOOL_SET_ICON;
    if (icon !== raw.icon) report?.("repairedToolSetIcon");
    const set: ToolSet = {
      id,
      name,
      icon,
      tags: normalizeTags(raw.tags, report),
      favorite: raw.favorite === true,
      order:
        typeof raw.order === "number" && Number.isFinite(raw.order)
          ? Math.max(0, Math.round(raw.order))
          : sets.length,
      revision:
        typeof raw.revision === "number" && Number.isFinite(raw.revision)
          ? Math.max(0, Math.round(raw.revision))
          : 1,
      updatedAt: validTime(raw.updatedAt),
      tools: normalizeTools(raw.tools, report),
    };
    const groups = normalizeGroups(raw.groups, report);
    if (groups.length) set.groups = groups;
    if (raw.color !== undefined) {
      if (typeof raw.color === "string" && TOOL_SET_COLORS.includes(raw.color))
        set.color = raw.color;
      else report?.("repairedToolSetColor");
    }
    if (typeof raw.description === "string" && raw.description.trim()) {
      set.description = raw.description.trim().slice(0, 500);
    }
    if (raw.copiedFrom !== undefined) {
      const from = raw.copiedFrom;
      const valid =
        typeof from === "object" &&
        from !== null &&
        (from.store === "project" || from.store === "local") &&
        typeof from.setId === "string" &&
        from.setId.trim() !== "" &&
        typeof from.revision === "number" &&
        Number.isFinite(from.revision) &&
        from.revision >= 0;
      if (valid) {
        set.copiedFrom = {
          store: from.store,
          setId: from.setId.trim().slice(0, 120),
          revision: Math.round(from.revision),
          ...(typeof from.exportedAt === "string" && from.exportedAt
            ? { exportedAt: from.exportedAt }
            : {}),
        };
      } else {
        report?.("repairedToolSetCopiedFrom");
      }
    }
    sets.push(set);
  }
  return sets;
}

/**
 * Normalizes a whole `toolChest` value. Returns `undefined` when the chest
 * holds no usable set — absence is the canonical "no own sets" form and the
 * migration never forces an empty object into old projects.
 */
export function normalizeToolChest(value: unknown, report?: Report): ToolChest | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as { version?: unknown; sets?: unknown };
  if (raw.version !== 1) {
    report?.("droppedToolChest");
    return undefined;
  }
  const sets = normalizeToolSets(raw.sets, report);
  return sets.length ? { version: 1, sets } : undefined;
}
