# Dialog design guidelines

**Status:** V5 shared standard · 2026-12-24 · shared layer landed in L1 (#649);
L2 migrated Mängd, Takeoff settings, Preferences and Project settings (the Mängd
dialog and Takeoff settings hub were later retired in favour of the unified
full-window Takeoff workspace, whose nested builders and editors keep this V5
dialog standard); L3 migrated the Group 3–4 forms, editors and file flows; L4
migrated the Group 5–6 messages, recovery, Help, report and diagnostics surfaces;
phase 7 (#670) migrated and cleaned up **Hantera verktygslådan** across L1–L4d.
All 40 Före/Efter pairs now use `.dlg`.

This document is the visual and interaction language for every dialog in
GridScalr. It follows the approved V5 Före/Efter mockup and the shared
implementation in `src/styles/dialogPrimitives.css`, `dialogActions.css`,
`dialogControls.css`, `dialogChoices.css`, `dialogCards.css`,
`dialogStatus.css`, `dialogNavigation.css`, `dialogPatterns.css`,
`dialogDetails.css`, `dialogWorkspacePatterns.css` and
`dialogWorkspaceGallery.css`, with feature-layer layouts in `dialogL3.css`/`dialogL3Pieces.css`,
`dialogL3Schematics.css`, `dialogL3Files.css` (drawing export, import
preflight and package destination path), `dialogL3Compat.css`,
`dialogL4.css` and `dialogL4Pieces.css` (Help markdown/About, project doctor
cards, source table and load rows). Legacy `.modal` styles remain
compatibility fallback for non-inventory surfaces until they move onto `.dlg`
and the `.d-*` primitives.

[ADR 0017](adr/0017-movable-non-modal-dialogs.md) remains authoritative for
**behaviour**: every dialog with a close control is a movable, non-modal desktop
window with deterministic stacking, focus return, header drag and Escape
routing. This document adds the visual, structural and content rules on top of
that behaviour.

## 1. Principles

1. **One window family.** Every dialog uses the same shell anatomy: compact
   header band with icon tile, title and sentence-case subtitle; optional top
   tabs or side categories; content area; footer with actions only. A user
   should recognise the family before reading the title.
2. **Calm surfaces, one accent.** Surfaces form a clear ladder — shell, header,
   card/panel, side rail, inset. Borders and spacing do the grouping; colour is
   reserved for the single accent, home/source markers and semantic states.
3. **One canonical place per fact.** A statistic, description, tag or storage
   fact appears once in the dialog. The set or record header owns identity and
   summary; the inspector owns the selected object; the footer owns actions.
4. **Actions are explicit.** Primary action is rightmost. Button labels say what
   happens (verb + object) and destructive confirmations name the affected
   object, owner and consequence. Icons support labels; an icon-only control
   needs a tooltip and accessible name.
5. **Icons have one meaning.** `+` means **add**. A chevron or disclosure arrow
   means **expand/collapse**. Never use a plus to expand a tree or open a
   section.
6. **Empty states teach.** A surface with no content still shows its structure
   and the next action. No blank panels.
7. **Help lives in a help surface or a contextual `?`.** Structural explanations
   belong in a dedicated **Hjälp** tab/lens or in a contextual (?) help tip
   beside the concept they explain. Do not fill inspectors with repeated "Så
   funkar det" boxes.
8. **Tokens only.** Component CSS uses semantic theme tokens, never palette
   literals. All dark themes share one fixed dialog ramp; Light Green and Light
   Grey define their own tuned light steps with the same hierarchy and contrast
   contract.
9. **Keyboard and scale are part of the design.** Every pointer action has a
   keyboard or menu path; focus is visible; controls meet 24 × 24 CSS px and
   44 × 44 CSS px on coarse pointers; layouts survive 100, 150 and 200 % UI
   scale.
10. **No visible "flyttbar dialog" marker.** The whole header is the drag handle
    per ADR 0017. Do not add a grip pill, "flyttbar dialog" label or other
    instruction in the header.

## 2. Surface tokens and colour

The dark ramp is fixed in `src/styles/tokens.css` and shared by every dark
palette (Steel, Medium Grey, Dark Grey, Navy, Slate, plus dormant Graphite and
Jade). No dark palette defines its own dialog colours. Light Green represents
the approved light mode; Light Grey carries tuned light values through the same
theme-token contract. Use the semantic roles below in component CSS; the
values shown are the fixed dark reference.

| Role | Token | Dark reference | Use |
| --- | --- | --- | --- |
| Dialog shell | `--dialog-shell` | `#2B2F36` | Main dialog ground and body |
| Header band | `--dialog-head` / `--dialog-head-grad` | `#383E48` / gradient `#3A404A`→`#343A42` | Window header band |
| Panel / card | `--dialog-panel` | `#313740` | Raised cards, rows, secondary buttons, popovers |
| Side rail | `--dialog-side` | `#262A30` | Category rail, tree sidebar, inspector column |
| Inset | `--dialog-inset` | `#1E2126` | Inputs, previews, table bodies, empty drop zones |
| Border | `--dialog-border` | `#444B56` | Default 1 px card and divider border |
| Strong border | `--dialog-border-strong` | `#5A6371` | Dialog shell outline, hovered controls |
| Primary text | `--dialog-text` | `#F0F2F5` | Titles, names, primary labels |
| Secondary text | `--dialog-text-2` | `#DADEE3` | Body copy and values |
| Tertiary text | `--dialog-text-3` | `#C2C6CE` | Metadata, hints, placeholders |
| Accent | `--dialog-accent` | `#CFE2F6` | Active rules, selection borders, links, focus |
| Accent hover | `--dialog-accent-hover` | `#D7E8F8` | Hover on accent controls |
| Accent ink | `--dialog-accent-ink` | `#122536` | Text/icons on a solid accent fill |
| Accent wash / line | `--dialog-accent-soft` / `--dialog-accent-line` | `rgba(184, 212, 241, .13)` / `.34` | Selected rows, active tabs, notice/pill washes and borders |
| Danger / soft / line / ink | `--dialog-danger`, `--dialog-danger-soft`, `--dialog-danger-line`, `--dialog-danger-ink` | `#F9D7D7`, `.12`, `.34`, `#2A1111` | Destructive text, washes, final confirm fill |
| Warning / soft / line | `--dialog-warn`, `--dialog-warn-soft`, `--dialog-warn-line` | `#F4DAAA`, `.12`, `.3` | Warnings, pending states |
| Success / soft / line | `--dialog-success`, `--dialog-success-soft`, `--dialog-success-line` | `#C6E8BF`, `.12`, `.3` | Confirmed/complete states, used sparingly |
| Computer-home marker | `--dialog-local` / `--dialog-local-soft` / `--dialog-local-line` | `#EDDCBE` / `.13` / `.3` | Warm badge/marker for "Den här datorn" |
| Hover washes | `--dialog-hover` / `--dialog-hover-strong` | `rgba(255,255,255,.06)` / `.1` | Row/control hover states |
| Shell shadow | `--dialog-shadow` | `0 26px 70px rgba(0,0,0,.36), inset 0 1px 0 rgba(255,255,255,.04)` | Dialog window elevation |
| Scrollbar | `--dialog-scroll` / `--dialog-scroll-hover` | `#4B525D` / `#5A6371` | In-dialog scroll thumbs |

**Rules**

- Inset (inputs, tables, previews) is always one visible step darker than the
  card or shell that contains it. Do not put a second border around an inset
  that already has one.
- Home/source markers are paired icons + words (folder for **Projektet**,
  monitor for **Den här datorn**), never colour alone. Project badges use the
  accent wash; computer badges use the warm sand wash.
- Semantic colours describe state, not decoration. Destructive controls use the
  danger wash, danger line and danger text; a solid danger button
  (`--dialog-danger` fill with `--dialog-danger-ink`) is reserved for the final
  confirm action in a destructive confirmation dialog.
- Light themes define all dialog roles with their own steps and pass the WCAG AA
  contrast contract in `npm run check:themes`. The contract checks every text
  and status role on every dialog step, header-gradient stop, accent wash,
  semantic wash, nested selected-row wash, hover state, destructive hover and
  tinted primary mix — not just flat surface pairs. No component may assume the
  dark hex values.
- The shared `.dlg` surface maps its local semantic aliases to the V5 dialog
  roles so migrated children never fall back to a palette's non-dialog accents.

## 3. Shape, elevation, motion and spacing

| Property | Rule |
| --- | --- |
| Shell radius | `6px` via `--radius-shell` |
| Large / card radius | `5px` via `--radius-lg` / `--radius-card` |
| Control radius | `4px` via `--radius-control` (inputs, buttons, tiles) |
| Small radius | `3px` via `--radius-small` (small buttons, thumbnails, tags) |
| Pills and chips | `999px` via `--radius-pill` |
| Borders | 1 px at all sizes. `--dialog-border` by default, `--dialog-border-strong` for the shell and hover/emphasis, never thicker than 1 px |
| Shell elevation | `--dialog-shadow` (ambient wide shadow plus a faint top inner highlight); popovers use `--dialog-pop` on the same ramp |
| Card elevation | Static cards have no drop shadow. Only interactive cards lift 1 px with a soft shadow on hover |
| Motion | Dialog enter `140ms` translate/scale + fade; popover `100ms` fade/translate; selection changes are instant. Respect `prefers-reduced-motion` |
| Spacing | 4 px base: tight `4–5px`, row `6–9px`, component padding `10–14px`, container `14–18px`, section gap `14–18px` |
| Layout | Header and footer are fixed; only the content pane scrolls. Long panes use a visible custom scrollbar, never an overlay-only scrollbar for essential content |

## 4. Typography

- Keep the existing system stack (`Inter`, `"Segoe UI"`, system UI) and base
  `13px / 1.45`. Code and key caps use `--font-mono`.
- **Dialog title:** 15 px, weight 650, line-height 1.2. **Subtitle:** 10.5 px,
  weight 400, sentence case, tertiary colour. Do **not** render the subtitle in
  uppercase or letter-spaced caps; the old uppercase `.modal-subtitle` style is
  migration debt.
- **Header icon tile:** 30 × 30 px, radius `--radius-card` (5 px), accent wash
  background with a subtle accent border and an 18 px icon. It gives each
  surface a family identity: toolbox for Tool Chest, chart/schedule for the
  Takeoff workspace and its nested editors, gear for Inställningar.
- **Tabs:** 12 px, weight 600; optional 14 px icon. Count pills are 10 px,
  weight 700, pill radius.
- **Section headings in content:** 13 px, weight 600–650, sentence case.
  Uppercase micro-labels are allowed only for table column headers, small group
  labels and overline labels (9.5–10 px, weight 700, tracking `.07em`) — never
  for prose headings, subtitles or buttons.
- **Body and controls:** body 12–12.5 px; labels 11 px weight 600; hints and
  metadata 10.5 px; table body 11.5 px; numeric values use tabular figures.
- **Buttons:** 12 px weight 600; small buttons 11.5 px; icon buttons use
  24–28 px hit areas (44 px on coarse pointers).
- Every user-facing string is localized through `t()` with keys in every catalog;
  Swedish and English are peer languages, not translated afterthoughts.

## 5. Dialog shell anatomy

```
┌──────────────────────────────────────────────────────────────┐
│ [icon]  Title                                  [actions] [×] │  compact header band: drag handle
│         Sentence-case subtitle                               │
├──────────────────────────────────────────────────────────────┤
│  Tab A    Tab B    Tab C                                     │  top tabs for 2–4 sections
├──────────────────────────────────────────────────────────────┤
│  content                                                     │  scrollable body
│                                                              │
├──────────────────────────────────────────────────────────────┤
│                                         [secondary] [primary]│  footer: actions only
└──────────────────────────────────────────────────────────────┘
```

- **Header:** padding `7px 14px`, `--dialog-head-grad` band, 1 px bottom border.
  Icon tile, title/subtitle block and right cluster (header actions then 28 ×
  28 px close button) share one row. The header is the window drag handle per
  ADR 0017; buttons, inputs and links opt out as implemented by the controller.
  Do not add a visible "flyttbar dialog" marker.
- **Top tabs:** edge-to-edge row (`.dlg-tabs`) with a 2 px accent rule under the
  active tab, optional 14 px icon and count pill. Use top tabs for **2–4**
  sections; side categories are for 5+ categories (the Tool Chest reference and
  the full-window Takeoff workspace keep their approved top-tab modes; the
  workspace is a top-level application mode, not a `.dlg` dialog).
- **Side categories:** for settings-like surfaces with **5+ categories**, use a
  216 px scrollable category rail (`.d-cat-layout` / `.d-side-rail` /
  `.d-side-nav`) on `--dialog-side` with a 1 px right border and an optional
  uppercase `.d-side-label` group label. Category buttons are left-aligned
  12.5 px rows with an optional icon, quiet hover, and an active accent wash +
  1 px accent-line border + 2 px left accent rail. Help uses its 196 px chapter
  rail (`.d-help-layout` / `.d-help-toc`).
- **Body:** scrollable; padding `16px 18px 18px` (`12px` tight top, flush for
  full-bleed workspace layouts). Workspace layouts may use internal panes with
  their own scrollbars instead of one page scroll. In three-pane layouts the
  sidebar and inspector scroll independently; the main column owns its own list
  scroll.
- **Footer:** 1 px top border, padding `9px 14px`, `--dialog-side` ground,
  actions right-aligned. Show only actions (and, in a confirmation, consequence
  copy in the body). Do not repeat set counts, storage totals or "ändringar går
  att ångra" in the footer; those facts belong in the relevant header, inspector
  or help surface. A quiet `.dlg-foot-note` (tertiary 10.5 px, `margin-right:
  auto`) is reserved for a live selection count V5 specifies, never stored
  totals or help prose.
- **No modal backdrop for work dialogs:** the window is non-modal per ADR 0017.
  A dimmed backdrop is reserved for a true blocking confirmation or media
  viewer, not for ordinary editors.

## 6. Dialog sizes and archetypes

Use the tokenised V5 archetypes rather than ad-hoc pixel values. All sizes clamp
to the viewport with a 16–32 px margin and keep the header reachable.

| Archetype | Class | Size | Examples |
| --- | --- | --- | --- |
| Prompt / confirm | `a-prompt` | 440 px wide | Rename, delete confirmation, small warning |
| Compact form | `a-form` | 540 px wide | New/edit set, tag, import target |
| Standard dialog | `a-std` | 720 px wide | Export options, share, table editor |
| Wide reading dialog | `a-std-wide` | 780 px wide | Reading/review surfaces |
| Help reading dialog | `a-std-wide h-help` | 1000 × 700 px | **Hjälp** |
| Settings / categories | `a-settings h-settings` | 1000 × 640 px | **Inställningar**, Projektinställningar, Projektdiagnostik |
| Workspace / library | `a-workspace h-workspace` | 1320 × 700 px | **Hantera verktygslådan** reference |

The former **Mängd** dialog (1080 × 700 px) and **Mängdning – inställningar**
hub are retired and replaced by the unified full-window **Takeoff workspace**.
The workspace is an application mode rather than a `.dlg` dialog; its nested
editors (schedule builder, placement/row range, CSV import, template wizard and
save-as-template, fields editor, field-set tool save and object inline editor)
use the V5 dialog standard above.

- Tokens: `--dialog-width-prompt`, `--dialog-width-form`,
  `--dialog-width-standard`, `--dialog-width-wide`, `--dialog-width-settings`,
  `--dialog-width-workspace`, `--dialog-width-takeoff`, `--dialog-width-help`,
  `--dialog-height-workspace`, `--dialog-height-settings`,
  `--dialog-height-help` (Help 1000 × 700 via `a-std-wide h-help`; the `h-help`
  width/height override keeps standard `a-std-wide` dialogs at 780 px).
- The default `.dlg` max-height is `min(780px, calc(100vh - 32px))`; workspace
  height keeps a 620 px floor where the viewport allows. Existing ADR 0017
  clamping, drag and stacking rules are unchanged.
- At widths under ~1280 px, tighten paddings before hiding content. Under
  ~1080 px, let inspectors move below the main column or collapse into a toggled
  detail; under ~760 px, stack columns and allow tables to scroll horizontally
  inside their wrapper rather than clipping actions.
- On short viewports, compact the header and let dialog panes scroll; never hide
  the footer actions.

## 7. Component rules

### 7.1 Buttons

| Variant | Surface | Text | Use |
| --- | --- | --- | --- |
| Primary (`.d-btn.is-primary`) | Accent-tinted panel mix + accent border; hover stronger tint; never a solid accent fill | Primary text | One main action in a dialog/section; rightmost in footer |
| Secondary (`.d-btn`) | Panel surface + 1 px border | Primary text | Normal actions, cancel/close when not primary |
| Ghost (`.d-btn.is-ghost`) | Transparent | Secondary text, hover subtle wash | Tertiary row actions, dismissive footer action |
| Outline (`.d-btn.is-outline`) | Transparent + border | Primary text | Neutral outlined choice |
| Danger (`.d-btn.is-danger`) | Danger wash + danger line/text | Danger text | Delete/detach/replace start |
| Solid danger (`.d-btn.is-solid-danger`) | Danger fill + danger ink | Danger ink | Final destructive confirm only |
| Icon button (`.d-iconbtn`, `.d-btn.is-icon`) | 24–28 px square, transparent or bordered | Muted icon, hover text primary | Close, overflow, star, collapse |

- Heights: normal `30px`, small `25px`, icon `24–28px`; min touch target
  24 × 24 CSS px, 44 × 44 CSS px with `pointer: coarse`.
- Focus-visible outline `2px solid var(--dialog-accent)` with `1px` offset.
  Disabled controls use opacity `.45` and a non-interactive cursor.
- A button whose result is ambiguous (copy, move, delete, add) includes a label;
  icon-only buttons always receive `aria-label` and `title`.

### 7.2 Inputs, selects and choice controls

- Inputs and selects are `30–32px` tall, inset surface, 1 px border, `4px`
  radius, `6–8px` horizontal padding, 12 px text. Focus uses an accent border
  plus a 2 px accent wash ring. Placeholders use tertiary text.
- Labels sit above controls: 11 px weight 600; helper text below is 10.5 px
  tertiary. Field spacing is 5 px inside a field; group related fields in form
  rows with 10–12 px gaps.
- Search fields use `.d-search` with a leading icon and reserve space for a
  trailing key hint. Textareas have a minimum height of 68 px.
- Choice cards (`.d-choice`) and radio rows (`.d-radio-row`) use the panel
  surface with a 1 px border and 5 px radius; the selected state uses accent
  wash + accent border + 2 px inner accent rail. Hidden native radios still
  receive a visible focus-visible ring via `:has(:focus-visible)`.
- Segmented controls (`.d-seg`) sit in an inset container with 2 px padding and
  a 4 px radius; the active option uses accent fill and accent ink; keep labels
  short.
- Switches and checkboxes are 15–20 px visuals; rows are clickable with a
  visible hover background.
- Colour choices use the shared radio-semantic swatch group (`.d-color-choice`
  inside `.d-color-swatches`): each swatch is a labelled radio with a visible
  check mark plus accent border on the selected choice, never colour alone, and
  a 24 × 24 px target (44 × 44 px on coarse pointers). Arbitrary colours use a
  native colour picker with the shared eyedropper and a readable normalized hex
  readout; the swatch fill comes from data (`--swatch`), CSS stays token-only.

### 7.3 Cards, lists and tables

- **Card (`.d-card`):** panel surface, 1 px border, 5 px radius, 12–16 px
  padding. Hover brightens the border; only clickable cards get the 1 px lift.
  Cards never nest deeply: use a tinted notice box (5 px radius) for an inline
  consequence.
- **Hairline list (`.d-hair`):** for dense settings/order rows, prefer
  horizontal rules between rows on the dialog ground over a box per row. Row
  padding 8–10 px; last row has no bottom rule.
- **Table (`.d-table-wrap` / `.d-table`):** wrap in a rounded 5 px bordered
  container; table body uses the inset surface. Header is 9.5 px uppercase with
  `--dialog-head` background; body text 11.5 px; row padding 6–9 px; hover
  subtle wash; selected row accent wash with a 2 px inner accent indicator.
  Thumbnails are 40 × 34 px inset tiles. Action icons align right. On narrow
  widths the wrapper scrolls horizontally and keeps all columns reachable.
- **Tree / filter list:** a set row has a hidden hover grip for reordering, a
  28 px icon tile, name + meta text and a 24 × 24 px disclosure arrow on the
  **right**. Collapsed shows a right chevron, expanded a down chevron; plus is
  reserved for add actions and is never the expander. No favourite star in the
  row when the right edge is reserved for disclosure. Child rows are 25 px high
  with 8 px inner left padding and align their text with the parent label; a
  1.5 px accent-tinted rail and rounded branch lines connect them to the parent
  icon. Active child: accent wash, 1 px accent border, accent rail/branch.
  Counts are right-aligned pills. Drop targets use an accent border + wash.
- **Gallery card (`.d-thumb-card`, `.ws-card`):** thumbnail preview on inset
  with optional dot grid, 19–21 px checkbox top-left, star top-right, overflow
  menu on hover, type pill bottom-left, two-line name, mode + home/source marker
  row. Selection uses accent border and inner ring.

### 7.4 Pills, badges and metadata

- Type badges are compact pills with a 10 px icon; the uppercase treatment is
  limited to 9 px micro text (for example `SVG`, `BILD`) and never applied to
  names.
- Count pills sit at 10 px weight 650–700, tertiary text on subtle wash or panel
  ground (`.dlg-count`).
- Tag chips (`.d-tag`) are pill-shaped, 1 px subtle border, 10–10.5 px text. Use
  `#` only where tags are editable content, not on every read-only chip.
- Status badges use the semantic wash/line/text pairs (`.d-pill.is-*`).
  Home/source badges pair icon and localized word.

### 7.5 Empty states, drop zones and examples

- An empty surface (`.d-empty`) shows a 42 px icon tile, a 13 px title, a 1–2
  line hint and the primary action(s), with secondary actions beneath. Drop
  zones use a 1.5 px dashed strong border, 5 px radius, inset wash; hover/drag-
  over switches to accent border/wash. State file limits and "stannar lokalt"
  facts in 10.5 px tertiary text directly below.
- The Tool Chest empty set keeps a drop zone with the file, selection and
  import actions plus its limits note and existing subgroup chips; structural
  explanation lives in the **Hjälp** tab.
- No-results states are short and actionable: icon, heading, one sentence and a
  "Rensa filter" action.

### 7.6 Popovers, menus, notices and nested modals

- Popovers and menus use `--dialog-pop`, 1 px strong border, 5 px radius, strong
  shadow; items are 11.5 px rows with 15 px icons, optional 10 px hint,
  separators and danger rows. Popover section headers are 9.5 px uppercase.
- Notices/callouts (`.d-notice`) are a tinted wash + 1 px semantic line +
  leading icon, with info (accent), warning (sand) and danger (red) variants,
  plus success where needed. Use them for a live consequence or warning, not as
  general help prose.
- Confirm dialogs use a compact `.dlg.a-prompt` shell, an icon or short title,
  consequence copy naming the object and owner, and right-aligned actions with
  the destructive action clearly labelled.
- Help tips use the transient overlay registry, not a dialog-local box.

### 7.7 Help, guidance and information hierarchy

- **One canonical home per fact.** If the header hero already shows a set's
  description, counts, size and tags, do not repeat them as a second set of stat
  boxes and duplicate description/tag sections in the empty inspector. Reserve
  the inspector for selected-object details, actions and provenance; when
  nothing is selected, show one quiet line rather than a card of repeated
  metadata.
- Structural explanations (what sets, subgroups, homes, copy semantics or
  backgrounds mean) belong in a dedicated **Hjälp** tab/lens with a short
  diagram and concise cards, or in contextual `?` help tips beside a specific
  concept. Do not stack "Så funkar det" cards in the inspector.
- Footer actions only; do not repeat cross-surface counts, storage totals or
  undo hints there. Contextual warnings belong near the control they explain.
- Use a tree/filter or tabs instead of rows of filter chips when categories are
  hierarchical. Chip rows are for flat filters with no nesting.

## 8. Content, terminology and localization

- Use the product glossary: **Mängdningsarbetsyta**, **Mängdscheman**,
  **Beställning**, **Utrymmen**, **Definitioner**, **Objekt**, **Fält**,
  **Nyckeltal**, **Inställningar**, **Projektinställningar**,
  **Verktygslådan / Tool Chest**, **Projektet**, **Den här datorn**.
- Titles and button labels are sentence case (Swedish and English). Prefer
  concrete labels: "Flytta till…", "Kopiera till…", "Ny undergrupp…", "Skapa
  schema". Avoid vague "OK" except in trivial confirmations.
- Copy explains consequences where the user chooses between paths: copies across
  homes are independent, original stays put, naming conflicts use a numeric
  suffix, deletes name what is affected. Never describe a planned conflict or
  sync behaviour as shipped.
- Every visible string comes from the i18n catalogs in both languages; no
  hard-coded prose, including aria-labels, placeholders and empty states.
- Technical details that are deliberately diagnostic may stay unlocalized only
  when the existing i18n exclude list documents the file and reason.

## 9. Accessibility, keyboard, scaling and themes

- Follow ADR 0017 for non-modal behavior: no focus trap, deterministic stacking,
  Escape closes the owning transient surface or dialog, header drag excludes
  inputs/buttons, dialogs return focus to their opener.
- Every control has a visible focus-visible ring (2 px accent, 1 px offset);
  hidden native radios/checkboxes on `.d-choice`, `.d-radio-row` and
  `.d-thumb-card` ring the card via `:has(:focus-visible)`.
  Keyboard reachability matches pointer behavior; every drag-and-drop action has
  a menu or button alternative (move/copy/regroup/rename/delete).
- Shared tab/rail navigation follows the WAI-ARIA tablist pattern: one active
  tab (`aria-selected="true"`), roving `tabindex`, arrow keys, Home/End and
  hidden inactive panels (`hidden`); every tab/panel is reachable and labelled.
- Icon-only controls carry `aria-label` and `title`; checkboxes/radios use real
  or `role="checkbox"`/`radio` semantics with `aria-checked`/`aria-pressed`;
  grouped controls use fieldsets/`role="group"` with localized names.
- Minimum target 24 × 24 CSS px; 44 × 44 CSS px under `pointer: coarse`.
- Tables keep semantic table markup and header associations; do not replace
  tables with div grids in production.
- Verify at 100 %, 150 % and 200 % UI scale. Pane side columns collapse before
  controls clip; long tables scroll horizontally in their bordered wrapper;
  text wraps rather than truncating actionable names.
- Colour never carries meaning alone (home, type, selection, status, disabled
  all have icon/text/position cues).
- Required gates: `npm run test:a11y`, `npm run test:touch-targets`,
  `npm run test:ui-scale`, `npm run check:themes`, `npm run check:i18n`,
  `npm run check:docs`. Update `docs/screenshots` with `npm run docs:capture`
  when a captured screen or theme changes and add/extend visual baselines when
  rendered layout changes.

## 10. Reference layouts

- **Hantera verktygslådan (reference):** 1320 × 700 px three-pane workspace
  window. Header with toolbox tile; top tabs *Bibliotek, Importera & exportera,
  Projektpaket, Lagring, Hjälp*; left side rail with two home sections and an
  expandable filter tree; middle gallery/table with search, type/favourite
  filters, view toggle and sort on one row; right inspector for selected tools
  or compact set actions; empty set with drop zone plus example table; no footer
  status line and no duplicate stats in the inspector.
- **Takeoff workspace (Mängdningsarbetsyta):** full-window mode over the drawing,
  not a `.dlg` dialog. Top primary tabs **Mängdscheman**, **Beställning** and
  **Utrymmen**, plus **Definitioner** with **Objekt**, **Fält** and **Nyckeltal**
  (no Schema tab). Three panes at 1440 px and wider, compact rails at 1200–1439 px
  and header-toggled overlay drawers below 1200 px down to the 1040 × 680 minimum
  window; header has Back to drawing, title, Help and the Definitions gear.
  Contextual `?` help tips explain concepts; nested builders and editors remain
  movable non-modal V5 dialogs. The former Mängd dialog is retired.
- **Inställningar (app preferences):** 1000 × 640 px category dialog with a left
  side column (*Allmänt, Arbetsyta, Lager, Stämplar, Data, Diagnostik*) on
  `--dialog-side`; right pane uses section headings, raised cards for grouped
  settings, hairline rows for toggles, choice cards / segmented controls for
  mutually exclusive values, and a search field in Data; footer has only Close.
- **Projektinställningar / Projektdiagnostik:** 1000 × 640 px;
  Projektinställningar keeps the 5-category side rail; Projektdiagnostik uses top
  tabs for 4 sections (`Project`/`Sources`/`Loading`/`Repairs`). The retired
  Mängdning – inställningar hub no longer exists; its Objects, Fields and Key
  figures editors live in the workspace **Definitions** area and its schedules in
  **Mängdscheman**.
- **Hjälp:** 1000 × 700 px with the 196 px chapter/content rail (five topic tabs
  and the current topic's table of contents) and reading pane with its search
  toolbar and image lightbox. Reading prose keeps a bounded measure (~86ch) so
  the wider window stays comfortable; About shows spaced creator/profile credit
  lines as plain selectable text.
- **Återställningscenter / Säkerhetskopior / Konfliktkopior:** 720 px standard
  dialogs using inset tables, radio selection rows, state pill/notice and
  footer actions only; the recovery center switches autosaves and checkpoints
  with its tablist.
- **Projektet har ändrats på disken / Jämför med versionen på disk:** 720 px
  standard dialogs with side-by-side version cards, a single read-only diff
  card and footer actions (compare/close only on the comparison).

## 11. Pull-request checklist

- [ ] Uses `dialogHost`/ADR 0017 behavior; header is drag handle; no visible
      "flyttbar dialog" marker; close/actions accessible. The full-window Takeoff
      workspace is not wrapped in a dialog shell; its nested editors are.
- [ ] Token-only colours; all dark themes use the fixed ramp; Light Green and
      Light Grey verified; AA contrast gate green; no new palette literals.
- [ ] Shell follows the shared 6 px radius, 1 px borders, compact 7 × 14 header
      band, 30 px icon tile, sentence-case 15/10.5 px title/subtitle, 28 px close
      and right-aligned footer actions.
- [ ] Size follows a V5 archetype from §6; clamped to viewport; pane scrolling
      and narrow-width behavior verified; footer always reachable.
- [ ] Navigation is top tabs for 2–4 sections or a side rail for 5+ (Help
      chapter rail), never both; trees use right-side disclosure arrows and `+`
      is reserved for add.
- [ ] Primary button uses the accent-tinted surface + accent border + light text
      (never solid accent); solid danger only on final destructive confirm.
- [ ] One canonical place per fact; no repeated summary/description/stats in
      inspector or footer; help in Hjälp or contextual `?`.
- [ ] Empty, loading, error, no-results, disabled/view-only and destructive
      confirmation states designed and localized.
- [ ] Every drag action has a keyboard/menu path; focus return, Escape routing,
      24 px target and 44 px coarse pointer checks pass.
- [ ] i18n keys added in all catalogs; user guide/help updated or `Docs impact:
      deferred` stated; dialogs' screenshots regenerated when visible UI changes.
- [ ] Tests: focused UI tests, axe, touch-target and UI-scale gates;
      `check:local` plus `check:affected`, and `check:full` for broad/release/offline
      verification.
