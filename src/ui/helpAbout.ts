import { t } from "../i18n";
import { SCHEMA_VERSION } from "../model/types";
import { v5Notice } from "../features/dialogHost";
import { el } from "./dom";
import { brandMark, icon } from "./icons";

/**
 * The creator's LinkedIn profile. The app ships no opener plugin, so this is
 * rendered as plain selectable text and never as an external link. Keep the
 * URL here so a future in-app link conversion is a one-line change.
 */
const CREATOR_PROFILE_URL = "https://www.linkedin.com/in/johnpalsson/";
const CREATOR_PROFILE_TEXT = CREATOR_PROFILE_URL.replace(/^https?:\/\/(?:www\.)?/, "").replace(
  /\/$/,
  "",
);

export function aboutPane(): HTMLElement {
  const wrap = el("div", "help-about d-prose");
  const brand = el("div", "help-about-brand");
  brand.innerHTML = brandMark();
  const names = el("div");
  names.append(
    el("h1", "", "GridScalr"),
    el("span", "help-version d-pill is-accent", `v${__APP_VERSION__}`),
  );
  brand.append(names);

  const intro = el("p", "d-lead", t("help.aboutIntro"));

  const card = el("div", "d-card d-mt10");
  const pad = el("div", "d-card-pad");
  const facts = el("div", "d-hair help-facts");
  for (const [label, value] of [
    [t("help.version"), `v${__APP_VERSION__}`],
    [t("help.projectFormat"), t("help.schema", { version: SCHEMA_VERSION })],
    [t("help.desktopShell"), t("help.tauriShell")],
    [t("help.frontend"), t("help.frontendValue")],
    [t("help.storage"), t("help.storageValue")],
  ]) {
    const row = el("div", "d-hair-row");
    row.append(el("span", "d-hair-label", label), el("span", "d-strong", value));
    facts.append(row);
  }
  pad.append(facts);
  card.append(pad);

  const note = v5Notice("info", t("help.aboutNote"), "d-mt10");
  const credits = el("p", "d-hint help-about-credits");
  const credit = el("span", "help-about-credit");
  credit.append(
    el("span", "help-about-credit-label", t("help.creator")),
    document.createTextNode(" — "),
    el("strong", "", t("help.creatorName")),
  );
  credits.append(credit, el("span", "help-about-profile", CREATOR_PROFILE_TEXT));

  wrap.append(brand, intro, card, note, credits);
  return wrap;
}

export function openImageLightbox(src: string, alt: string): void {
  const backdrop = el("div", "help-lightbox");
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-label", alt || t("help.helpImage"));
  const image = el("img");
  image.src = src;
  image.alt = alt;
  const close = el("button", "icon-btn help-lightbox-close");
  close.type = "button";
  close.title = t("help.closeImage");
  close.setAttribute("aria-label", t("help.closeImage"));
  close.innerHTML = icon("close", 18);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closeLightbox();
  };
  const closeLightbox = () => {
    document.removeEventListener("keydown", onKeyDown, true);
    backdrop.remove();
  };
  close.addEventListener("click", closeLightbox);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) closeLightbox();
  });
  document.addEventListener("keydown", onKeyDown, true);
  backdrop.append(image, close);
  document.body.append(backdrop);
  close.focus();
}
