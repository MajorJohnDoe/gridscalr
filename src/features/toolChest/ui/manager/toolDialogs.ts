import { t } from "../../../../i18n";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { confirmDialog } from "../../../../ui/dialogs";
import { el } from "../../../../ui/dom";
import { toast } from "../../../../ui/toast";
import { openDlg, v5Notice } from "../../../dialogHost";
import { addToolTagForHome, deleteToolsForHome, renameToolForHome } from "../../managerActions";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import { dateLabel, homeLabel, modeLabel, toolTypeLabel } from "./dom";

/**
 * Tool prompts: rename, add tag, explicit delete confirmation and the
 * selection export preview. Confirmations name the tool, set, home and count
 * and state that items already placed on the drawing are untouched.
 */

function freshSet(home: ToolChestSource, setId: string): ToolSet | null {
  return setsForHome(home).find((set) => set.id === setId) ?? null;
}

function canvasLabel(home: ToolChestSource): string {
  return t(home === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

export async function openRenameToolDialog(
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
  onDone: () => void,
): Promise<boolean> {
  const set = freshSet(home, setId);
  if (!set) return false;
  const body = el("div", "d-stack");
  const field = el("label", "d-field");
  field.append(el("span", "d-label", t("toolChest.mgr.dialog.nameLabel")));
  const input = el("input", "d-input") as HTMLInputElement;
  input.type = "text";
  input.maxLength = 120;
  input.value = tool.name;
  input.dataset.dialogAutofocus = "";
  input.setAttribute("aria-label", t("toolChest.mgr.dialog.nameLabel"));
  field.append(input);
  body.append(field);
  const result = await openDlg({
    title: t("toolChest.mgr.dialog.renameToolTitle"),
    subtitle: t("toolChest.mgr.dialog.toolSubtitle", {
      set: set.name,
      home: homeLabel(home),
    }),
    icon: "pen",
    archetype: "form",
    className: "toolchest-rename-tool-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.mgr.dialog.saveName"), value: "save", primary: true },
    ],
    onValidate: (value) =>
      value === "save" && !input.value.trim() ? t("toolChest.mgr.dialog.nameRequired") : null,
  });
  if (result !== "save") return false;
  const saved = renameToolForHome(home, setId, tool.id, input.value);
  if (saved) {
    toast(t("toolChest.mgr.toast.toolRenamed", { name: input.value.trim() }), "success");
    onDone();
  }
  return saved;
}

export async function openAddTagDialog(
  home: ToolChestSource,
  setId: string,
  tool: ToolChestTool,
  onDone: () => void,
): Promise<boolean> {
  const set = freshSet(home, setId);
  if (!set) return false;
  const body = el("div", "d-stack");
  const field = el("label", "d-field");
  field.append(el("span", "d-label", t("toolChest.mgr.dialog.tagLabel")));
  const input = el("input", "d-input") as HTMLInputElement;
  input.type = "text";
  input.maxLength = 32;
  input.placeholder = t("toolChest.mgr.dialog.tagPlaceholder");
  input.dataset.dialogAutofocus = "";
  input.setAttribute("aria-label", t("toolChest.mgr.dialog.tagLabel"));
  field.append(input);
  body.append(field);
  if (tool.tags.length) {
    body.append(
      v5Notice("info", t("toolChest.mgr.dialog.existingTags", { tags: tool.tags.join(", ") })),
    );
  }
  const result = await openDlg({
    title: t("toolChest.mgr.dialog.addTagTitle"),
    subtitle: t("toolChest.mgr.dialog.addTagSubtitle", { name: tool.name }),
    icon: "tag",
    archetype: "form",
    className: "toolchest-add-tag-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.mgr.dialog.addTag"), value: "add", primary: true },
    ],
    onValidate: (value) => {
      if (value !== "add") return null;
      const tag = input.value.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 32);
      if (!tag) return t("toolChest.mgr.dialog.tagRequired");
      if (tool.tags.some((entry) => entry.toLowerCase() === tag)) {
        return t("toolChest.mgr.dialog.tagExists");
      }
      if (tool.tags.length >= 12) return t("toolChest.mgr.dialog.tagLimit");
      return null;
    },
  });
  if (result !== "add") return false;
  const outcome = addToolTagForHome(home, setId, tool.id, input.value);
  if (outcome === "ok") {
    toast(
      t("toolChest.mgr.toast.tagAdded", {
        tag: input.value.trim().toLowerCase().replace(/\s+/g, "-"),
        name: tool.name,
      }),
      "success",
    );
    onDone();
    return true;
  }
  if (outcome === "exists") toast(t("toolChest.mgr.dialog.tagExists"), "warning");
  else if (outcome === "limit") toast(t("toolChest.mgr.dialog.tagLimit"), "warning");
  return false;
}

export async function confirmDeleteTools(
  home: ToolChestSource,
  setId: string,
  tools: readonly ToolChestTool[],
  onDone: () => void,
): Promise<boolean> {
  const set = freshSet(home, setId);
  if (!set || !tools.length) return false;
  const single = tools.length === 1;
  const title = single
    ? t("toolChest.mgr.dialog.deleteToolTitle")
    : t("toolChest.mgr.dialog.deleteToolsTitle", { count: tools.length });
  const message = single
    ? `${t("toolChest.mgr.dialog.deleteToolMessage", { name: tools[0].name, set: set.name })} ${t(
        "toolChest.mgr.dialog.deleteToolConsequence",
        { home: canvasLabel(home) },
      )}`
    : `${t("toolChest.mgr.dialog.deleteToolsMessage", { count: tools.length, set: set.name })} ${t(
        "toolChest.mgr.dialog.deleteToolsConsequence",
        { home: canvasLabel(home) },
      )}`;
  const confirmed = await confirmDialog(
    title,
    message,
    single
      ? t("toolChest.mgr.dialog.deleteToolConfirm")
      : t("toolChest.mgr.dialog.deleteToolsConfirm", { count: tools.length }),
    {
      danger: true,
      subtitle: t("dialogs.confirmSubtitle", {
        name: single ? tools[0].name : t("toolChest.toolCount", { count: tools.length }),
        context: homeLabel(home),
      }),
    },
  );
  if (!confirmed) return false;
  const removed = deleteToolsForHome(
    home,
    setId,
    tools.map((tool) => tool.id),
  );
  if (removed > 0) {
    toast(
      single
        ? t("toolChest.mgr.toast.toolDeleted", { name: tools[0].name })
        : t("toolChest.mgr.toast.toolsDeleted", { count: removed }),
      "success",
    );
    onDone();
  }
  return removed > 0;
}

export async function openExportPreviewDialog(
  set: ToolSet,
  home: ToolChestSource,
  tools: readonly ToolChestTool[],
): Promise<void> {
  const body = el("div", "d-stack mgr-export-preview");
  body.append(
    el("p", "d-lead", t("toolChest.mgr.exportPreview.intro")),
    el("p", "d-hint", t("toolChest.mgr.exportPreview.count", { count: tools.length })),
  );
  const table = el("table", "d-table mgr-table mgr-table-simple") as HTMLTableElement;
  const head = el("thead");
  const headRow = el("tr");
  for (const key of [
    "toolChest.mgr.col.name",
    "toolChest.mgr.col.type",
    "toolChest.mgr.col.mode",
    "toolChest.mgr.col.changed",
  ] as const) {
    const th = el("th", "", t(key));
    th.scope = "col";
    headRow.append(th);
  }
  head.append(headRow);
  const tbody = el("tbody");
  for (const tool of tools) {
    const row = el("tr");
    row.append(
      el("td", "", tool.name),
      el("td", "", toolTypeLabel(tool)),
      el("td", "", modeLabel(tool.mode)),
      el("td", "", dateLabel(tool.updatedAt)),
    );
    tbody.append(row);
  }
  table.append(head, tbody);
  const wrap = el("div", "d-table-wrap");
  wrap.append(table);
  body.append(wrap, el("p", "d-hint", t("toolChest.mgr.exportPreview.note")));
  await openDlg({
    title: t("toolChest.mgr.exportPreview.title"),
    subtitle: `${set.name} · ${homeLabel(home)}`,
    icon: "pages",
    archetype: "standard",
    className: "toolchest-export-preview-window",
    body,
    actions: [{ label: t("common.close"), value: "close" }],
  });
}
