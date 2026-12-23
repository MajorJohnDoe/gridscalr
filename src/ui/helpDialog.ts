import { helpContentFor, shouldShowEnglishFallbackNote } from "../i18n/help";
import type { HelpTopic } from "../help/content";
import { resolveHelpImage } from "../help/images";
import { renderMarkdown } from "../help/markdown";
import { setDialogTitle } from "./dialogs";
import { el } from "./dom";
import { icon } from "./icons";
import { LANGUAGE_CHANGED_EVENT, t, type MessageKey } from "../i18n";
import { nextDlgNavIndex, openDlg, v5Notice, v5Search } from "../features/dialogHost";
import { aboutPane, openImageLightbox } from "./helpAbout";

const TOPICS: Array<{ id: HelpTopic; labelKey: MessageKey; icon: string }> = [
  { id: "quickstart", labelKey: "help.quickStart", icon: "info" },
  { id: "workflows", labelKey: "help.workflows", icon: "markups" },
  { id: "guide", labelKey: "help.guide", icon: "book" },
  { id: "shortcuts", labelKey: "help.shortcuts", icon: "keyboard" },
  { id: "about", labelKey: "help.about", icon: "info" },
];

const DOC_TOPICS: Record<string, Exclude<HelpTopic, "about">> = {
  "quick-start.md": "quickstart",
  "quick-start.sv.md": "quickstart",
  "workflows.md": "workflows",
  "workflows.sv.md": "workflows",
  "user-guide.md": "guide",
  "user-guide.sv.md": "guide",
  "shortcuts.md": "shortcuts",
  "shortcuts.sv.md": "shortcuts",
};

interface HelpSection {
  id: string;
  label: string;
  level: number;
  element: HTMLElement;
}

export function openHelp(topic: HelpTopic = "guide"): void {
  const layout = el("div", "d-help-layout help-dialog-layout");
  const rail = el("aside", "d-help-toc help-rail");
  const contentsLabel = el("div", "d-side-label", t("help.contentsLabel"));
  const topics = el("div", "d-help-topics");
  topics.id = "help-topic-tabs";
  topics.setAttribute("role", "tablist");
  topics.setAttribute("aria-label", t("help.topicsAria"));
  topics.setAttribute("aria-orientation", "vertical");
  const tocGroup = el("div", "help-toc-group");
  const tocLabel = el("div", "d-side-label", t("help.tocAria"));
  const toc = el("nav", "help-toc");
  toc.setAttribute("aria-label", t("help.tocAria"));
  tocGroup.append(tocLabel, toc);
  rail.append(contentsLabel, topics, tocGroup);

  const pane = el("div", "d-pane help-pane");
  const toolbar = el("div", "d-head-row help-toolbar");
  const search = v5Search(t("help.searchAria"), t("help.searchPlaceholder"), runSearch);
  search.input.classList.add("help-search");
  toolbar.append(search.element);
  const searchResults = el("div", "help-search-results");
  searchResults.hidden = true;
  const content = el("div", "help-content");
  content.id = "help-topic-panel";
  content.setAttribute("role", "tabpanel");
  content.tabIndex = 0;
  pane.append(toolbar, searchResults, content);
  layout.append(rail, pane);

  const topicButtons = new Map<HelpTopic, HTMLButtonElement>();
  let active: HelpTopic = topic;
  let sections: HelpSection[] = [];

  const scrollTo = (element: HTMLElement) => {
    element.scrollIntoView({ block: "start" });
    content.focus({ preventScroll: true });
  };

  const setActiveSection = (id: string) => {
    for (const link of toc.querySelectorAll<HTMLElement>("[data-section]")) {
      link.classList.toggle("is-active", link.dataset.section === id);
    }
  };

  const collectBlocks = (markdown: HTMLElement) => {
    const headings = [...markdown.querySelectorAll<HTMLElement>("h1, h2, h3")];
    const blocks = [...markdown.querySelectorAll<HTMLElement>("p, li, blockquote, pre, tr")];
    return { headings, blocks };
  };

  const headingFor = (element: HTMLElement, headings: HTMLElement[]): HTMLElement | null => {
    let current: HTMLElement | null = headings[0] ?? null;
    for (const heading of headings) {
      if (heading === element) return heading;
      if (heading.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) {
        current = heading;
      } else {
        break;
      }
    }
    return current;
  };

  const buildToc = (markdown: HTMLElement) => {
    sections = [...markdown.querySelectorAll<HTMLElement>("h2, h3")]
      .filter((heading) => heading.id)
      .map((heading) => ({
        id: heading.id,
        label: heading.textContent?.trim() ?? "",
        level: Number(heading.tagName.slice(1)),
        element: heading,
      }));
    toc.replaceChildren();
    for (const section of sections) {
      const button = el(
        "button",
        `help-toc-link${section.level === 3 ? " is-sub" : ""}`,
        section.label,
      );
      button.type = "button";
      button.dataset.section = section.id;
      button.addEventListener("click", () => {
        setActiveSection(section.id);
        scrollTo(section.element);
      });
      toc.append(button);
    }
    toc.hidden = sections.length === 0;
    tocGroup.hidden = sections.length === 0;
    setActiveSection(sections[0]?.id ?? "");
  };

  function runSearch(): void {
    const query = search.input.value.trim().toLowerCase();
    if (!query) {
      searchResults.hidden = true;
      searchResults.replaceChildren();
      toc.hidden = sections.length === 0;
      tocGroup.hidden = sections.length === 0 || active === "about";
      return;
    }
    toc.hidden = true;
    tocGroup.hidden = true;
    searchResults.hidden = false;
    const markdown = content.querySelector<HTMLElement>(".markdown");
    if (!markdown) return;
    const { headings, blocks } = collectBlocks(markdown);
    const results = new Map<
      string,
      { heading: HTMLElement; snippet: string; element: HTMLElement }
    >();

    for (const heading of headings) {
      const text = heading.textContent?.trim() ?? "";
      if (!text.toLowerCase().includes(query)) continue;
      const key = heading.id || text;
      results.set(key, { heading, snippet: "", element: heading });
    }
    for (const block of blocks) {
      const text = block.textContent?.replace(/\s+/g, " ").trim() ?? "";
      if (!text || !text.toLowerCase().includes(query)) continue;
      const heading = headingFor(block, headings);
      if (!heading) continue;
      const key = heading.id || heading.textContent?.trim() || text;
      if (!results.has(key)) {
        const index = text.toLowerCase().indexOf(query);
        const start = Math.max(0, index - 45);
        const snippet = `${start > 0 ? "…" : ""}${text.slice(start, start + 150)}${
          start + 150 < text.length ? "…" : ""
        }`;
        results.set(key, { heading, snippet, element: block });
      }
    }

    searchResults.replaceChildren();
    const entries = [...results.values()].slice(0, 12);
    if (!entries.length) {
      searchResults.append(el("p", "d-empty-inline", t("help.noMatches")));
      return;
    }
    for (const result of entries) {
      const button = el("button", "help-search-result");
      button.type = "button";
      button.append(el("strong", "", result.heading.textContent?.trim() ?? ""));
      if (result.snippet) button.append(el("span", "", result.snippet));
      button.addEventListener("click", () => {
        setActiveSection(result.heading.id);
        scrollTo(result.element);
      });
      searchResults.append(button);
    }
  }

  const render = (next: HelpTopic) => {
    active = next;
    for (const [id, button] of topicButtons) {
      const selected = id === next;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
      if (selected) content.setAttribute("aria-labelledby", button.id);
    }
    search.input.value = "";
    searchResults.hidden = true;
    searchResults.replaceChildren();
    toolbar.hidden = next === "about";
    layout.classList.toggle("is-about", next === "about");
    if (next === "about") {
      content.replaceChildren(aboutPane());
      sections = [];
      toc.replaceChildren();
      toc.hidden = true;
      tocGroup.hidden = true;
    } else {
      content.innerHTML = renderMarkdown(helpContentFor(next), {
        resolveImage: (src) => resolveHelpImage(src),
      });
      if (shouldShowEnglishFallbackNote(next)) {
        content.prepend(v5Notice("info", t("help.englishOnly"), "help-fallback-note"));
      }
      const markdown = content.querySelector<HTMLElement>(".markdown");
      if (markdown) buildToc(markdown);
      else {
        sections = [];
        toc.replaceChildren();
        toc.hidden = true;
        tocGroup.hidden = true;
      }
    }
    content.scrollTop = 0;
  };

  for (const entry of TOPICS) {
    const button = el("button", "help-tab");
    button.type = "button";
    button.id = `help-topic-${entry.id}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", content.id);
    button.setAttribute("aria-selected", "false");
    button.tabIndex = -1;
    button.innerHTML = `${icon(entry.icon, 14)}<span>${t(entry.labelKey)}</span>`;
    button.addEventListener("click", () => render(entry.id));
    button.addEventListener("keydown", (event) => {
      const ids = TOPICS.map((topicEntry) => topicEntry.id);
      const nextIndex = nextDlgNavIndex(ids.indexOf(active), ids.length, event.key, "vertical");
      if (nextIndex === null) return;
      event.preventDefault();
      const nextTopic = ids[nextIndex];
      render(nextTopic);
      topicButtons.get(nextTopic)?.focus();
    });
    topics.append(button);
    topicButtons.set(entry.id, button);
  }

  const scrollToAnchor = (hash: string) => {
    const target = content.querySelector<HTMLElement>(hash);
    if (target) scrollTo(target);
  };

  content.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const image = target.closest<HTMLImageElement>(".help-figure img");
    if (image) {
      event.preventDefault();
      openImageLightbox(image.src, image.alt);
      return;
    }
    const link = target.closest<HTMLAnchorElement>("a[href]");
    if (!link) return;
    event.preventDefault();
    const href = link.getAttribute("href") ?? "";
    if (href.startsWith("#")) {
      scrollToAnchor(href);
      return;
    }
    const [file, hash] = href.split("#");
    const topicId = DOC_TOPICS[file.split(/[\\/]/).pop() ?? ""];
    if (topicId) {
      render(topicId);
      if (hash) window.requestAnimationFrame(() => scrollToAnchor(`#${hash}`));
    }
  });

  render(active);

  let modalElement: HTMLElement | null = null;
  const onLanguageChanged = (): void => {
    for (const entry of TOPICS) {
      const label = topicButtons.get(entry.id)?.querySelector<HTMLElement>("span");
      if (label) label.textContent = t(entry.labelKey);
    }
    contentsLabel.textContent = t("help.contentsLabel");
    topics.setAttribute("aria-label", t("help.topicsAria"));
    tocLabel.textContent = t("help.tocAria");
    toc.setAttribute("aria-label", t("help.tocAria"));
    search.input.placeholder = t("help.searchPlaceholder");
    search.input.setAttribute("aria-label", t("help.searchAria"));
    if (modalElement) {
      setDialogTitle(modalElement, t("help.title"));
      const subtitle = modalElement.querySelector<HTMLElement>(".dlg-sub");
      if (subtitle) subtitle.textContent = t("help.subtitle");
    }
    render(active);
  };
  window.addEventListener(LANGUAGE_CHANGED_EVENT, onLanguageChanged);

  void openDlg({
    title: t("help.title"),
    subtitle: t("help.subtitle"),
    icon: "book",
    archetype: "wide",
    height: "help",
    className: "help-dialog",
    body: layout,
    actions: [{ label: t("common.close"), value: "close" }],
    onMount: (modal) => {
      modalElement = modal;
      modal.querySelector(".dlg-body")?.classList.add("flush");
    },
    onClose: () => {
      window.removeEventListener(LANGUAGE_CHANGED_EVENT, onLanguageChanged);
      modalElement = null;
    },
  });
}
