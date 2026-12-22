import { t } from "../../i18n";
import type { DocumentKind } from "../../model/types";
import { openDlg } from "../dialogHost";
import { el } from "../../ui/dom";

export interface ProjectImportPageOption {
  page: number;
  name?: string;
  building?: string;
  floor?: string;
  itemCount: number;
  available: boolean;
}

export interface ProjectImportGroupOption {
  documentId: string;
  documentName: string;
  documentKind: DocumentKind;
  pageCount: number;
  /**
   * True for referenced PDFs: a missing file can be located in the picker and
   * relinked in the import preflight, so its pages stay selectable.
   */
  canLocate: boolean;
  pages: ProjectImportPageOption[];
}

export interface ProjectImportDialogOptions {
  sourceName: string;
  fileName: string;
  /** First destination page where the selected pages will land. */
  destinationPage: number;
  groups: ProjectImportGroupOption[];
  requestThumbnail: (page: number) => Promise<string | null>;
  locateDocument: (documentId: string) => Promise<boolean>;
}

interface Tile {
  element: HTMLLabelElement;
  check: HTMLInputElement;
  image: HTMLImageElement;
  placeholder: HTMLElement;
  thumb: HTMLElement;
  page: ProjectImportPageOption;
  /** A page from a missing but relinkable file can still be selected. */
  selectable: boolean;
  missingHint: HTMLElement | null;
  loading: boolean;
}

interface GroupView {
  section: HTMLElement;
  locate: HTMLButtonElement | null;
  pages: ProjectImportPageOption[];
}

/**
 * Graphical page picker for another project. Previews arrive lazily and the
 * source project is never modified. Pages are appended in source order.
 */
export async function projectImportDialog(
  options: ProjectImportDialogOptions,
): Promise<number[] | null> {
  const selected = new Set<number>();
  const tiles = new Map<number, Tile>();
  const groups = new Map<string, GroupView>();
  let primary: HTMLButtonElement | null = null;

  const body = el("div", "d-stack page-import project-import");
  const head = el("div", "d-head-row page-import-head");
  const summary = el("p", "d-hint page-import-summary");
  summary.setAttribute("role", "status");
  const quick = el("div", "d-inline page-import-actions");
  const selectAll = el("button", "d-btn is-small is-ghost", t("importDialog.selectAll"));
  selectAll.type = "button";
  const clearAll = el("button", "d-btn is-small is-ghost", t("importDialog.clearAll"));
  clearAll.type = "button";
  quick.append(selectAll, clearAll);
  head.append(summary, quick);
  body.append(head);

  const source = el("p", "d-lead project-import-source");
  source.textContent = t("projectImport.source", {
    name: options.sourceName,
    file: options.fileName,
  });
  body.append(source);

  const container = el("div", "project-import-groups");
  body.append(container);

  const total = options.groups.reduce((sum, group) => sum + group.pages.length, 0);

  const missingNote = el(
    "p",
    "d-notice is-warn project-import-missing-note",
    t("projectImport.missingSelected"),
  );
  missingNote.setAttribute("role", "status");
  missingNote.hidden = true;

  const sync = () => {
    const selectable = [...tiles.values()].filter((tile) => tile.selectable).length;
    summary.textContent = t("projectImport.summary", { selected: selected.size, total });
    selectAll.disabled = selectable === 0 || selected.size >= selectable;
    clearAll.disabled = selected.size === 0;
    missingNote.hidden = ![...selected].some((page) => !tiles.get(page)?.page.available);
    if (primary) {
      primary.disabled = selected.size === 0;
      primary.textContent =
        selected.size === 1
          ? t("projectImport.importOne")
          : t("projectImport.importMany", { count: selected.size });
    }
  };

  const loadThumbnail = async (tile: Tile) => {
    if (!tile.page.available || tile.loading || tile.image.src) return;
    tile.loading = true;
    tile.element.classList.add("is-loading");
    try {
      const url = await options.requestThumbnail(tile.page.page);
      if (url) {
        tile.image.src = url;
        tile.image.hidden = false;
        tile.placeholder.hidden = true;
      } else {
        tile.thumb.classList.add("is-preview-missing");
        tile.placeholder.textContent = t("projectImport.previewMissing");
      }
    } finally {
      tile.loading = false;
      tile.element.classList.remove("is-loading");
    }
  };

  const refreshGroup = (group: ProjectImportGroupOption, view: GroupView) => {
    for (const page of group.pages) {
      page.available = true;
      const tile = tiles.get(page.page);
      if (!tile) continue;
      tile.check.disabled = false;
      tile.selectable = true;
      tile.element.classList.remove("is-unavailable", "is-missing-source");
      tile.check.removeAttribute("aria-describedby");
      tile.image.hidden = true;
      tile.image.removeAttribute("src");
      tile.placeholder.hidden = false;
      tile.placeholder.textContent = t("projectImport.loading");
      tile.thumb.classList.remove("is-preview-missing");
      tile.missingHint?.remove();
      tile.missingHint = null;
      tile.loading = false;
    }
    if (view.locate) view.locate.hidden = true;
    sync();
    for (const page of group.pages) {
      const tile = tiles.get(page.page);
      if (tile) observerRef.active?.unobserve(tile.element);
    }
    for (const page of group.pages) {
      const tile = tiles.get(page.page);
      if (tile) void loadThumbnail(tile);
    }
  };

  const observerRef: { active: IntersectionObserver | null } = { active: null };

  for (const group of options.groups) {
    const section = el("section", "project-import-group");
    const groupHead = el("div", "project-import-group-head");
    const title = el("span", "project-import-group-title", group.documentName);
    const meta = el(
      "span",
      "project-import-group-meta",
      t("projectImport.documentMeta", {
        kind: kindLabel(group.documentKind),
        count: group.pageCount,
      }),
    );
    groupHead.append(title, meta);

    const view: GroupView = { section, locate: null, pages: group.pages };
    if (group.canLocate && group.pages.some((page) => !page.available)) {
      const locate = el(
        "button",
        "d-btn is-small is-ghost project-import-locate",
        t("projectImport.locate"),
      );
      locate.type = "button";
      locate.setAttribute(
        "aria-label",
        t("projectImport.locateNamed", { name: group.documentName }),
      );
      locate.addEventListener("click", () => {
        void (async () => {
          locate.disabled = true;
          locate.textContent = t("projectImport.locating");
          const found = await options.locateDocument(group.documentId);
          locate.disabled = false;
          locate.textContent = t("projectImport.locate");
          if (found) refreshGroup(group, view);
        })();
      });
      view.locate = locate;
      groupHead.append(locate);
    }
    section.append(groupHead);

    const grid = el("div", "d-thumb-grid page-import-grid project-import-grid");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", group.documentName);
    for (const page of group.pages) {
      // A moved PDF stays selectable: the preflight offers Relink… for it. Only
      // a document with no recovery path (a TIF without its embedded PDF) stays
      // disabled, because nothing could ever load it.
      const selectable = page.available || group.canLocate;
      const classes = ["d-thumb-card", "page-import-tile", "project-import-tile"];
      if (!page.available) classes.push("is-unavailable");
      if (!page.available && selectable) classes.push("is-missing-source");
      const tile = el("label", classes.join(" ")) as HTMLLabelElement;
      tile.dataset.page = String(page.page);
      const check = el("input", "page-import-check") as HTMLInputElement;
      check.type = "checkbox";
      check.disabled = !selectable;
      check.setAttribute(
        "aria-label",
        page.name
          ? t("projectImport.pageAriaNamed", { name: page.name })
          : t("projectImport.pageAria", { page: page.page }),
      );
      const thumb = el("div", "d-thumb-preview page-import-thumb");
      const placeholder = el(
        "span",
        "d-thumb-missing page-import-placeholder",
        t("projectImport.loading"),
      );
      if (!page.available) {
        placeholder.textContent = selectable
          ? t("projectImport.missingSource")
          : t("projectImport.previewMissing");
        thumb.classList.add("is-preview-missing");
      }
      const image = el("img", "d-thumb-img page-import-image");
      image.alt = "";
      image.draggable = false;
      image.decoding = "async";
      image.hidden = true;
      thumb.append(placeholder, image);

      const caption = el("span", "d-thumb-meta project-import-caption");
      const name = el(
        "span",
        "project-import-page-name",
        page.name || t("importDialog.pageLabel", { page: page.page }),
      );
      const location = [page.building, page.floor].filter(Boolean).join(" · ");
      const details = el(
        "span",
        "project-import-page-meta",
        [location, t("projectImport.itemCount", { count: page.itemCount })]
          .filter(Boolean)
          .join(" · "),
      );
      caption.append(name, details);
      let missingHint: HTMLElement | null = null;
      if (!page.available && selectable) {
        missingHint = el(
          "span",
          "project-import-page-missing",
          t("projectImport.missingSourceHint"),
        );
        missingHint.id = `project-import-missing-${page.page}`;
        check.setAttribute("aria-describedby", missingHint.id);
        caption.append(missingHint);
      }
      tile.append(check, thumb, caption);

      check.addEventListener("change", () => {
        if (check.checked) selected.add(page.page);
        else selected.delete(page.page);
        tile.classList.toggle("is-selected", check.checked);
        sync();
      });

      grid.append(tile);
      tiles.set(page.page, {
        element: tile,
        check,
        image,
        placeholder,
        thumb,
        page,
        selectable,
        missingHint,
        loading: false,
      });
    }
    section.append(grid);
    container.append(section);
    groups.set(group.documentId, view);
  }

  const note = el(
    "p",
    "d-hint export-note",
    t("projectImport.note", { page: options.destinationPage }),
  );
  body.append(note, missingNote);

  selectAll.addEventListener("click", () => {
    for (const tile of tiles.values()) {
      if (!tile.selectable) continue;
      selected.add(tile.page.page);
      tile.check.checked = true;
      tile.element.classList.add("is-selected");
    }
    sync();
  });
  clearAll.addEventListener("click", () => {
    selected.clear();
    for (const tile of tiles.values()) {
      tile.check.checked = false;
      tile.element.classList.remove("is-selected");
    }
    sync();
  });

  try {
    const result = await openDlg({
      title: t("projectImport.title"),
      subtitle: t("projectImport.subtitle", { name: options.sourceName }),
      icon: "pages",
      archetype: "standard",
      className: "project-import-window",
      body,
      actions: [
        { label: t("common.cancel"), value: "__cancel__", ghost: true },
        { label: t("projectImport.importMany", { count: 0 }), value: "import", primary: true },
      ],
      onValidate: () => (selected.size === 0 ? t("projectImport.validation") : null),
      onMount: (modal) => {
        primary = modal.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="import"]');
        sync();
        observerRef.active = observeTiles(container, tiles, loadThumbnail);
      },
    });
    if (result !== "import") return null;
    return [...selected].sort((a, b) => a - b);
  } finally {
    observerRef.active?.disconnect();
    for (const view of groups.values()) view.locate?.remove();
  }
}

function kindLabel(kind: DocumentKind): string {
  if (kind === "template") return t("projectImport.kind.template");
  if (kind === "tiff") return t("projectImport.kind.tiff");
  return t("projectImport.kind.pdf");
}

function observeTiles(
  root: HTMLElement,
  tiles: Map<number, Tile>,
  load: (tile: Tile) => Promise<void>,
): IntersectionObserver | null {
  if (!tiles.size || typeof IntersectionObserver === "undefined") return null;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const page = Number((entry.target as HTMLElement).dataset.page);
        const tile = tiles.get(page);
        if (!tile) continue;
        observer.unobserve(entry.target);
        void load(tile);
      }
    },
    { root, rootMargin: "160px 0px" },
  );
  for (const tile of tiles.values()) observer.observe(tile.element);
  return observer;
}
