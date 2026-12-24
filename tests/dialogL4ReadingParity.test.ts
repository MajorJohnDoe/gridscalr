// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguagePreference, t } from "../src/i18n";
import { openHelp } from "../src/ui/helpDialog";
import { ISSUE_URL, reportProblemDialog } from "../src/ui/diagnosticsDialog";
import { SCHEMA_VERSION } from "../src/model/types";
import { button, cleanupL3, expectL3Shell, nextFrame, pressEscape } from "./helpers/dialogL3";

const clipboardMock = vi.hoisted(() => ({
  copyText: vi.fn(async (_text: string) => true),
}));

vi.mock("../src/io/clipboardText", () => ({
  copyPlainText: clipboardMock.copyText,
}));

function footerButton(root: ParentNode, label: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>(".dlg-foot button")].find(
    (entry) => entry.textContent === label,
  );
}

async function flushPromises(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  clipboardMock.copyText.mockReset();
  clipboardMock.copyText.mockResolvedValue(true);
});

afterEach(async () => {
  cleanupL3();
  await setLanguagePreference("en");
});

describe("L4 Help parity (#649)", () => {
  it("renders the Help rail, dynamic TOC, wired search cap, roving tabs and About pane", async () => {
    openHelp("guide");
    const root = expectL3Shell(document.querySelector(".help-dialog"), {
      className: "help-dialog",
      archetype: "a-std-wide",
      footer: 1,
    });
    expect(root.classList.contains("h-help")).toBe(true);
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(t("help.subtitle"));
    expect(root.querySelector(".dlg-icon")?.tagName).toBe("DIV");
    const topics = root.querySelector<HTMLElement>(".d-help-topics")!;
    expect(topics.getAttribute("role")).toBe("tablist");
    expect(topics.getAttribute("aria-orientation")).toBe("vertical");
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('.help-tab[role="tab"]')];
    expect(tabs).toHaveLength(5);
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      t("help.quickStart"),
      t("help.workflows"),
      t("help.guide"),
      t("help.shortcuts"),
      t("help.about"),
    ]);
    expect(tabs[2].getAttribute("aria-selected")).toBe("true");
    expect(tabs[2].tabIndex).toBe(0);
    expect(tabs[1].tabIndex).toBe(-1);
    const content = root.querySelector<HTMLElement>(".help-content")!;
    expect(content.getAttribute("role")).toBe("tabpanel");
    expect(content.getAttribute("aria-labelledby")).toBe(tabs[2].id);
    expect(content.querySelector("h1")?.textContent).toContain("GridScalr User Guide");
    const tocLinks = [...root.querySelectorAll<HTMLElement>(".help-toc [data-section]")];
    expect(tocLinks.length).toBeGreaterThan(0);
    expect(tocLinks[0].classList.contains("is-active")).toBe(true);
    expect(root.querySelector<HTMLElement>(".help-toc-group")?.hidden).toBe(false);

    // Vertical roving focus moves from Guide to Shortcuts and activates it.
    tabs[2].focus();
    tabs[2].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(tabs[3].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tabs[3]);
    expect(content.getAttribute("aria-labelledby")).toBe(tabs[3].id);
    expect(content.textContent).toContain(t("help.shortcuts"));

    // Search is wired and capped; clearing restores the TOC.
    const search = root.querySelector<HTMLInputElement>(".help-search")!;
    search.value = "a";
    search.dispatchEvent(new Event("input"));
    const results = [...root.querySelectorAll<HTMLElement>(".help-search-result")];
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(12);
    expect(root.querySelector<HTMLElement>(".help-toc-group")?.hidden).toBe(true);
    search.value = "zzzz-no-match";
    search.dispatchEvent(new Event("input"));
    expect(root.querySelectorAll(".help-search-result")).toHaveLength(0);
    expect(root.querySelector(".help-search-results .d-empty-inline")?.textContent).toBe(
      t("help.noMatches"),
    );
    search.value = "";
    search.dispatchEvent(new Event("input"));
    expect(root.querySelector<HTMLElement>(".help-toc-group")?.hidden).toBe(false);

    // About reuses the rail but hides search and TOC.
    tabs[4].click();
    expect(tabs[4].getAttribute("aria-selected")).toBe("true");
    const about = root.querySelector<HTMLElement>(".help-about")!;
    expect(about.textContent).toContain(`v${__APP_VERSION__}`);
    expect(about.textContent).toContain(t("help.schema", { version: SCHEMA_VERSION }));
    expect(root.querySelector<HTMLElement>(".help-toolbar")?.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>(".help-toc-group")?.hidden).toBe(true);

    // Creator credit and LinkedIn profile stay spaced plain selectable text.
    const credits = about.querySelector<HTMLElement>(".help-about-credits")!;
    expect(credits.tagName).toBe("P");
    expect(credits.classList.contains("d-hint")).toBe(false);
    const credit = credits.querySelector<HTMLElement>(".help-about-credit")!;
    expect(credit.textContent).toContain(t("help.creator"));
    expect(credit.querySelector("strong")?.textContent).toBe(t("help.creatorName"));
    const profile = credits.querySelector<HTMLElement>(".help-about-profile")!;
    expect(profile.textContent).toBe("linkedin.com/in/johnpalsson");
    expect(about.querySelector("a")).toBeNull();
    expect(about.querySelector("[href]")).toBeNull();
    expect(about.innerHTML).not.toMatch(/https?:\/\//);

    pressEscape();
    expect(document.querySelector(".help-dialog")).toBeNull();
  });

  it("relabels on language change, opens the image lightbox and cleans up the listener", async () => {
    await setLanguagePreference("sv");
    openHelp("workflows");
    const root = expectL3Shell(document.querySelector(".help-dialog"), {
      className: "help-dialog",
      archetype: "a-std-wide",
      footer: 1,
    });
    expect(root.textContent).toContain(t("help.workflows"));
    const image = root.querySelector<HTMLImageElement>(".help-figure img");
    expect(image).not.toBeNull();
    image!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    const lightbox = document.querySelector(".help-lightbox");
    expect(lightbox?.getAttribute("role")).toBe("dialog");
    expect(lightbox?.getAttribute("aria-modal")).toBe("true");
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    expect(document.querySelector(".help-lightbox")).toBeNull();
    expect(document.querySelector(".help-dialog")).toBe(root);

    await setLanguagePreference("en");
    expect(root.querySelector(".dlg-titles h2")?.textContent).toBe(t("help.title"));
    expect(root.querySelector(".help-tab")?.textContent).toBe(t("help.quickStart"));
    expect(root.textContent).toContain("Workflows");
    pressEscape();
    expect(document.querySelector(".help-dialog")).toBeNull();
    // Relabel listener was removed on close: a later language change does not throw.
    await setLanguagePreference("sv");
    await setLanguagePreference("en");
  });
});

describe("L4 report-problem parity (#649)", () => {
  it("refreshes, copies and toggles diagnostics on the issue link without network actions", async () => {
    let diagnostics = "GridScalr diagnostics A";
    reportProblemDialog(() => diagnostics);
    const root = expectL3Shell(document.querySelector(".report-problem-dialog"), {
      className: "report-problem-dialog",
      archetype: "a-std",
      footer: 1,
    });
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(t("diagnostics.subtitle"));
    expect(root.querySelector(".dlg-icon")).not.toBeNull();
    const issueField = root.querySelector<HTMLElement>(".diagnostics-issue-field")!;
    expect(issueField.querySelector(".d-label")?.tagName).toBe("SPAN");
    expect(issueField.querySelector("label[for]")).toBeNull();
    const block = root.querySelector<HTMLElement>(".d-codeblock")!;
    expect(block.textContent).toBe("GridScalr diagnostics A");
    expect(block.tabIndex).toBe(0);
    const refresh = button(root, t("diagnostics.update"))!;
    diagnostics = "GridScalr diagnostics B";
    refresh.click();
    expect(block.textContent).toBe("GridScalr diagnostics B");
    const copy = button(root, t("diagnostics.copy"))!;
    copy.click();
    await flushPromises();
    expect(clipboardMock.copyText).toHaveBeenLastCalledWith("GridScalr diagnostics B");

    const link = root.querySelector<HTMLInputElement>(".diagnostics-link")!;
    expect(link.value).toBe(ISSUE_URL);
    expect(link.readOnly).toBe(true);
    expect(link.getAttribute("aria-label")).toBe(t("diagnostics.issueLabel"));
    expect(issueField.contains(link)).toBe(true);
    expect(link.labels).toHaveLength(0);
    const attach = root.querySelector<HTMLInputElement>(".diagnostics-attach input")!;
    expect(attach.checked).toBe(true);
    const copyLink = button(root, t("diagnostics.copyLink"))!;
    copyLink.click();
    await flushPromises();
    expect(clipboardMock.copyText).toHaveBeenLastCalledWith(
      `${ISSUE_URL}\n\nGridScalr diagnostics B`,
    );
    attach.click();
    copyLink.click();
    await flushPromises();
    expect(clipboardMock.copyText).toHaveBeenLastCalledWith(ISSUE_URL);
    clipboardMock.copyText.mockResolvedValueOnce(false);
    copyLink.click();
    await flushPromises();
    expect(clipboardMock.copyText).toHaveBeenCalledTimes(4);
    expect(root.querySelectorAll("a[href]")).toHaveLength(0);
    expect(root.querySelector(".dlg-foot button")?.textContent).toBe(t("common.close"));
    footerButton(root, t("common.close"))!.click();
    await nextFrame();
    expect(document.querySelector(".report-problem-dialog")).toBeNull();
  });
});
