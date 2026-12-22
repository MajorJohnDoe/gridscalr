import { t } from "../i18n";
import { openDlg } from "../features/dialogHost";
import { el } from "./dom";

export interface PageImportDialogOptions {
  fileName: string;
  pageCount: number;
  /** "new" creates the first project; "add" appends pages to the open project. */
  mode: "new" | "add";
  /** Global page after which appended pages land. */
  afterPage?: number;
  /** Pages already in the destination project. */
  destinationPages?: number;
  /** 0-based insertion index chosen by a drop. Missing appends. */
  insertAt?: number;
  requestThumbnail: (page: number) => Promise<string | null>;
}

interface Tile {
  element: HTMLElement;
  image: HTMLImageElement;
  placeholder: HTMLElement;
}

/**
 * Lets the user choose which pages of a picked PDF or TIF become project pages.
 * Previews are rendered lazily for visible tiles, one at a time, by the caller.
 */
export async function pageImportDialog(options: PageImportDialogOptions): Promise<number[] | null> {
  const allPages = Array.from({ length: options.pageCount }, (_, index) => index + 1);
  const selected = new Set(allPages);
  const tiles = new Map<number, Tile>();
  let primary: HTMLButtonElement | null = null;

  const body = el("div", "d-stack page-import");
  const head = el("div", "d-head-row page-import-head");
  const summary = el("p", "d-hint page-import-summary");
  summary.setAttribute("role", "status");
  const quick = el("div", "d-inline page-import-actions");
  const selectAll = el("button", "d-btn is-small is-ghost", t("importDialog.selectAll"));
  selectAll.type = "button";
  const selectNone = el("button", "d-btn is-small is-ghost", t("importDialog.clearAll"));
  selectNone.type = "button";
  quick.append(selectAll, selectNone);
  head.append(summary, quick);

  const grid = el("div", "d-thumb-grid compact page-import-grid");
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", t("importDialog.pagesAria"));

  for (const page of allPages) {
    const tile = el("label", "d-thumb-card page-import-tile is-selected");
    tile.dataset.page = String(page);
    const check = el("input", "page-import-check") as HTMLInputElement;
    check.type = "checkbox";
    check.checked = true;
    check.setAttribute("aria-label", t("importDialog.pageAria", { page }));
    const thumb = el("div", "d-thumb-preview page-import-thumb");
    const placeholder = el("span", "d-thumb-missing page-import-placeholder", String(page));
    const image = el("img", "d-thumb-img page-import-image");
    image.alt = "";
    image.draggable = false;
    image.decoding = "async";
    image.hidden = true;
    thumb.append(placeholder, image);
    const caption = el(
      "span",
      "d-thumb-meta page-import-caption",
      t("importDialog.pageLabel", { page }),
    );
    tile.append(check, thumb, caption);
    check.addEventListener("change", () => {
      if (check.checked) selected.add(page);
      else selected.delete(page);
      tile.classList.toggle("is-selected", check.checked);
      sync();
    });
    grid.append(tile);
    tiles.set(page, { element: tile, image, placeholder });
  }

  const note = el("p", "d-hint export-note", insertionNote(options));
  body.append(head, grid, note);

  const sync = () => {
    summary.textContent =
      options.pageCount === 1
        ? t("importDialog.summaryOne")
        : t("importDialog.summarySelected", {
            selected: selected.size,
            total: options.pageCount,
          });
    selectNone.disabled = selected.size === 0;
    selectAll.disabled = selected.size === options.pageCount;
    if (primary) {
      primary.disabled = selected.size === 0;
      primary.textContent =
        options.mode === "new"
          ? t("importDialog.createProject")
          : selected.size === 0
            ? t("importDialog.addPages")
            : selected.size === 1
              ? t("importDialog.addOnePage")
              : t("importDialog.addPagesCount", { count: selected.size });
    }
  };
  selectAll.addEventListener("click", () => {
    for (const page of allPages) selected.add(page);
    for (const tile of tiles.values()) {
      const check = tile.element.querySelector<HTMLInputElement>("input");
      if (check) check.checked = true;
      tile.element.classList.add("is-selected");
    }
    sync();
  });
  selectNone.addEventListener("click", () => {
    selected.clear();
    for (const tile of tiles.values()) {
      const check = tile.element.querySelector<HTMLInputElement>("input");
      if (check) check.checked = false;
      tile.element.classList.remove("is-selected");
    }
    sync();
  });

  const observers: { active: IntersectionObserver | null } = { active: null };
  try {
    const result = await openDlg({
      title: options.mode === "new" ? t("importDialog.choosePages") : t("importDialog.addPages"),
      subtitle:
        options.pageCount === 1
          ? options.fileName
          : t("importDialog.subtitlePages", {
              name: options.fileName,
              count: options.pageCount,
            }),
      icon: "pages",
      archetype: "standard",
      className: "page-import-window",
      body,
      actions: [
        { label: t("common.cancel"), value: "__cancel__", ghost: true },
        { label: t("importDialog.addPages"), value: "import", primary: true },
      ],
      onValidate: () => (selected.size === 0 ? t("importDialog.validation") : null),
      onMount: (modal) => {
        primary = modal.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="import"]');
        sync();
        observers.active = observeTiles(grid, tiles, options.requestThumbnail);
      },
    });
    if (result !== "import") return null;
    return [...selected].sort((a, b) => a - b);
  } finally {
    observers.active?.disconnect();
  }
}

/**
 * Describes where the selected pages land. A drop chooses an insertion index;
 * an ordinary add keeps the append wording.
 */
function insertionNote(options: PageImportDialogOptions): string {
  if (options.mode === "new") return t("importDialog.noteNew");
  const destinationPages = options.destinationPages ?? options.afterPage ?? 1;
  if (destinationPages === 0) return t("importDialog.noteFirst");
  const insertAt = options.insertAt;
  if (insertAt === undefined || insertAt >= destinationPages) {
    return t("importDialog.noteAdd", { page: destinationPages });
  }
  if (insertAt <= 0) return t("importDialog.noteInsertStart");
  return t("importDialog.noteInsert", { page: insertAt + 1 });
}

function observeTiles(
  grid: HTMLElement,
  tiles: Map<number, Tile>,
  requestThumbnail: (page: number) => Promise<string | null>,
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
        void requestThumbnail(page).then((url) => {
          if (!url) return;
          tile.image.src = url;
          tile.image.hidden = false;
          tile.placeholder.hidden = true;
        });
      }
    },
    { root: grid, rootMargin: "160px 0px" },
  );
  for (const tile of tiles.values()) observer.observe(tile.element);
  return observer;
}
