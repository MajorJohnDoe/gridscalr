# Dialog design guidelines

**Status:** proposed shared standard · 2026-12-19

This document is the visual and interaction language for every dialog in
GridScalr. It is derived from the approved **Hantera verktygslådan** mockup
(Tool Chest manager, 19 December 2026) and the v8 dark dialog ramp already
recorded in `src/styles/tokens.css`. It turns that prototype into reusable rules
so that the Mängd workspace, Inställningar, Projektinställningar, export,
confirmation and editor dialogs read as one family.

[ADR 0017](adr/0017-movable-non-modal-dialogs.md) remains authoritative for
**behaviour**: every dialog with a close control is a movable, non-modal desktop
window with deterministic stacking, focus return, header drag and Escape
routing. This document adds the visual, structural and content rules on top of
that behaviour. Where an older dialog style disagrees with these guidelines, the
guidelines describe the target and the old style is treated as migration debt.

## 1. Principles

1. **One window family.** Every dialog uses the same shell anatomy: header band
   with icon tile, title and subtitle; optional top tabs or side categories;
   content area; footer with actions only. A user should recognise the family
   before reading the title.
2. **Calm surfaces, one accent.** Surfaces form a clear ladder — shell, header,
   card, side rail, inset. Borders and spacing do the grouping; colour is
   reserved for the single accent, home/source markers and semantic states.
3. **One canonical place per fact.** A statistic, description, tag or storage
   fact appears once in the dialog. The set or record header owns identity and
   summary; the inspector owns the selected object; the footer owns actions.
   Do not repeat the same summary in a header, a side panel and a footer.
4. **Actions are explicit.** Primary action is rightmost. Button labels say what
   happens (verb + object) and destructive confirmations name the affected
   object, owner and consequence. Icons support labels; an icon-only control
   needs a tooltip and accessible name.
5. **Icons have one meaning.** `+` means **add** (new set, new item, add file).
   A chevron or disclosure arrow means **expand/collapse**. Never use a plus to
   expand a tree or open a section.
6. **Empty states teach.** A surface with no content still shows its structure
   and the next action. No blank panels.
7. **Help lives in a help surface or a contextual `?`.** Structural explanations
   belong in a dedicated **Hjälp** tab/lens or in a contextual (?) help tip
   beside the concept they explain. Do not fill inspectors with repeated "Så
   funkar det" boxes.
8. **Tokens only.** Component CSS uses semantic theme tokens, never palette
   literals. Dark themes share the fixed v8 ramp; light themes keep their own
   steps but the same hierarchy and contrast contract.
9. **Keyboard and scale are part of the design.** Every pointer action has a
   keyboard or menu path; focus is visible; controls meet 24 × 24 CSS px and
   44 × 44 CSS px on coarse pointers; layouts survive 100, 150 and 200 % UI
   scale.
10. **No visible "flyttbar dialog" marker.** The whole header is the drag handle
    per ADR 0017. Do not add a grip pill, "flyttbar dialog" label or other
    instruction in the header.

## 2. Surface tokens and colour

The dark palette matches the approved v8 prototype and the shared ramp in
`src/styles/tokens.css`. Use the semantic roles below in component CSS; the hex
values are the dark reference used by the mockup.

| Role | Token | Dark reference | Use |
| --- | --- | --- | --- |
| Dialog shell | `--dialog-shell` | `#2B2F36` | Main dialog ground and body |
| Header band | `--dialog-head` | `#383E48` | Window header; a subtle gradient from head toward panel is allowed |
| Panel / card | `--dialog-panel` | `#313740` | Raised cards, rows, secondary buttons |
| Side rail | `--dialog-side` (proposed) | `#262A30` | Left navigation, tree sidebar and inspector column; one step between shell and inset |
| Inset | `--dialog-inset` | `#1E2126` | Inputs, previews, table bodies, empty drop zones |
| Border | `--dialog-border` | `#444B56` | Default 1 px card and divider border |
| Strong border | `--dialog-border-strong` | `#5A6371` | Dialog shell outline, hovered controls, emphasized boundaries |
| Primary text | `--text-primary` | `#F0F2F5` | Titles, names, primary labels |
| Secondary text | `--text-muted` / `--text-2` | `#DADEE3` | Body copy and values |
| Tertiary text | `--text-subtle` / `--text-3` | `#AFB4BF` | Metadata, hints, placeholders |
| Accent | `--accent` | `#B8D4F1` | Active rules, selection borders, focus, links, primary button fill |
| Accent strong | `--accent-strong` | `#D7E8F8` | Hover on accent-filled controls |
| Accent ink | `--text-on-accent` | `#122536` | Text and icons on an accent fill |
| Accent wash | `--accent-soft` | `rgba(184, 212, 241, .13)` | Selected rows, active tabs, subtle badges |
| Danger | `--status-danger` | `#F8CDCD` | Destructive text, borders and washes |
| Warning | `--status-warning` | `#F0CC8A` | Warnings, requirement badges, pending states |
| Success | `--status-success` | `#B9E3B0` | Confirmed / reused / complete states (use sparingly) |
| Computer-home marker | `--dialog-local` (proposed) | `#E3C892` | Warm badge/marker for "Den här datorn" |
| Computer-home wash | `--dialog-local-soft` | `rgba(227, 200, 146, .13)` | Warm tinted box/badge wash for "Den här datorn" |

**Rules**

- Inset (inputs, tables, previews) is always one visible step darker than the
  card or shell that contains it. Do not put a second border around an inset
  that already has one.
- Home/source markers are paired icons + words (folder for **Projektet**,
  monitor for **Den här datorn**), never colour alone. Project badges use the
  accent wash; computer badges use the warm sand wash.
- Semantic colours describe state, not decoration. Destructive controls use the
  danger wash and danger text; a solid danger button is reserved for the final
  confirm action in a destructive confirmation dialog.
- Light themes define the same roles with their own steps and must pass the
  existing WCAG AA contrast contract in `npm run check:themes`. No component may
  assume the dark hex values.
- The proposed `--dialog-side` and `--dialog-local` roles should be added to the
  theme token contract when this language is implemented, rather than written
  as literals in component CSS.

## 3. Shape, elevation, motion and spacing

| Property | Rule |
| --- | --- |
| Shell radius | `16px` for workspace and manager dialogs; `14px` for compact modals and popovers if a smaller shell is needed |
| Card / panel radius | `10px` (large feature cards may use `12px`) |
| Control radius | Inputs, selects, buttons `7px`–`8px`; small buttons `6px`; icon buttons `7px` |
| Pills and chips | `999px` fully rounded |
| Borders | 1 px at all sizes. Use `--dialog-border` by default and `--dialog-border-strong` for the shell and hover/emphasis, never thicker than 1 px |
| Shell elevation | Ambient wide shadow such as `0 26px 70px rgba(0, 0, 0, .36)` plus a faint top inner highlight; popovers and stacked modals `0 16px 38px rgba(0, 0, 0, .42)` or stronger |
| Card elevation | Static cards have no drop shadow. Only interactive cards (gallery tiles) lift `1px` with a soft shadow on hover |
| Motion | Dialog enter `140ms` translate/scale + fade; popover `100ms` fade/translate; selection changes are instant. Respect `prefers-reduced-motion` |
| Spacing | 4 px base: tight `4–5px`, row `6–9px`, component padding `10–14px`, container `14–18px`, section gap `14–18px` |
| Layout | Header and footer are fixed; only the content pane scrolls. Long panes use a visible custom scrollbar, never an overlay-only scrollbar for essential content |

## 4. Typography

- Keep the existing system stack (`Inter`, `"Segoe UI"`, system UI) and base
  `13px / 1.45`.
- **Dialog title:** 16 px, weight 650, line-height 1.2. **Subtitle:** 11.5 px,
  sentence case, tertiary colour. Do **not** render the subtitle in uppercase or
  letter-spaced caps; the old uppercase `.modal-subtitle` style is migration
  debt.
- **Header icon tile:** 38 × 38 px, radius 10 px, accent wash background with a
  subtle accent border and 20–22 px icon. It gives each surface a family
  identity: toolbox for Tool Chest, chart/workspace for Mängd, gear for
  Inställningar.
- **Tabs:** 12 px, weight 600; 14 px icon optional. Count pills are 10 px,
  weight 700.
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
│ [icon]  Title                                  [actions] [×] │  header band: drag handle
│         Sentence-case subtitle                               │
├──────────────────────────────────────────────────────────────┤
│  Tab A    Tab B    Tab C                                     │  optional top tabs (underline)
├──────────────────────────────────────────────────────────────┤
│  content                                                     │  scrollable body
│                                                              │
├──────────────────────────────────────────────────────────────┤
│                                         [secondary] [primary]│  footer: actions only
└──────────────────────────────────────────────────────────────┘
```

- **Header:** padding `12px 16px`, header-band background, 1 px bottom border.
  Icon tile, title/subtitle block and right cluster (header actions then 28 ×
  28 px close button) share one row. The header is the window drag handle per
  ADR 0017; buttons, inputs and links opt out as already implemented. Do not add
  a visible "flyttbar dialog" marker.
- **Top tabs:** edge-to-edge row with 2 px accent rule under the active tab,
  optional 14 px icon and count pill. Use for top-level modes: Verktygslådan
  tabs (*Bibliotek, Importera & exportera, Projektpaket, Lagring, Hjälp*) and
  Mängd lenses (*Översikt, Objekt, Fält, Schema, Nyckeltal, Beställning*). Do
  not duplicate the same navigation as both top tabs and a left rail.
- **Side categories:** for settings-like surfaces use a 204–240 px scrollable
  category column on `--dialog-side`, with a 1 px right border. Category buttons
  are left-aligned 13 px rows with an optional icon, quiet hover, and an active
  accent wash + 1 px border + 2 px left accent rail. Collapse to a horizontal
  scrollable row below 700 px.
- **Body:** scrollable; padding `14–18px`. Workspace layouts may use internal
  panes with their own scrollbars instead of one page scroll. In three-pane
  layouts the sidebar and inspector scroll independently; the main column owns
  its own list scroll.
- **Footer:** 1 px top border, padding `9–14px`, actions right-aligned. Show only
  actions (and, in a confirmation, consequence copy in the body). Do not repeat
  set counts, storage totals or "ändringar går att ångra" in the footer; those
  facts belong in the relevant header, inspector or help surface.
- **No modal backdrop for work dialogs:** the window is non-modal per ADR 0017.
  A dimmed backdrop is reserved for a true blocking confirmation or media
  viewer, not for ordinary editors.

## 6. Dialog sizes and archetypes

Use a small set of width archetypes rather than ad-hoc pixel values. All sizes
clamp to the viewport with a 16–32 px margin and keep the header reachable.

| Archetype | Width | Examples | Notes |
| --- | --- | --- | --- |
| Prompt / confirm | 400–480 px | Rename, delete confirmation, small warning | Single column, icon or short title, consequence copy, right-aligned actions |
| Compact form | 470–590 px | New/edit set, tag, import target | Stacked fields, choice cards for two-way choices |
| Standard dialog | 640–760 px | Export options, share, table editor | One scrollable pane, cards/lists |
| Settings / category dialog | 900–1080 px | **Inställningar**, Projektinställningar, Takeoff settings hub | Side category column + scrollable content pane |
| Workspace / library dialog | 1080–1440 px | **Hantera verktygslådan**, **Mängd**, tool library managers | Optional three columns: side rail 292 px, fluid main, inspector 320 px; max-height `min(840px, calc(100vh - 196px))`, minimum `620px` where the layout needs it |

- The existing `wide` (720 px) and `extraWide` (1080 px) sizes in ADR 0017 remain
  valid. Introducing a larger workspace size and a narrower category layout is a
  `dialogHost`/CSS change that must keep ADR 0017's clamping, drag and stacking
  rules intact.
- At widths under ~1280 px, tighten paddings before hiding content. Under
  ~1080 px, let the inspector move below the main column or collapse into a
  toggled detail; under ~760 px, stack columns and allow tables to scroll
  horizontally inside their wrapper rather than clipping actions.
- On short viewports, compact the mockup/document header and let dialog panes
  scroll; never hide the footer actions.

## 7. Component rules

### 7.1 Buttons

| Variant | Surface | Text | Use |
| --- | --- | --- | --- |
| Primary | Accent fill `--accent`, hover `--accent-strong` | Accent ink `--text-on-accent` | One main action in a dialog/section; rightmost in footer |
| Secondary | Panel surface + 1 px border | Primary text | Normal actions, cancel/close when not primary |
| Ghost | Transparent | Secondary text, hover subtle wash | Tertiary row actions, breadcrumbs |
| Danger | Danger wash + danger border/text; solid danger only for final destructive confirm | Danger | Delete/detach/replace confirm |
| Icon button | 24–28 px square, transparent or bordered | Muted icon, hover text primary | Close, overflow, star, collapse |

- Heights: normal `30px`, small `25–27px`, icon `24–28px`; min touch target
  24 × 24 CSS px, 44 × 44 CSS px with `pointer: coarse`.
- Focus-visible outline `2px solid var(--focus-ring)` with `1px` offset.
  Disabled controls use opacity `.45` and a non-interactive cursor.
- A button whose result is ambiguous (copy, move, delete, add) includes a label;
  icon-only buttons always receive `aria-label` and `title`.

### 7.2 Inputs, selects and choice controls

- Inputs and selects are `30–32px` tall, inset surface, 1 px border, 7 px radius,
  `6–8px` horizontal padding, 12 px text. Focus uses accent border plus a 2 px
  accent wash ring. Placeholders use tertiary text.
- Labels sit above controls: 11 px weight 600; helper text below is 10.5 px
  tertiary. Field spacing is 11 px; group related fields in form rows with
  10–12 px gaps.
- Search fields include a leading icon and reserve space for a trailing hint
  (for example a `/` key cap). Textareas have a minimum height of 64 px.
- Choice cards (target home, destination set, category radio) use the card
  surface with a 1 px border; the selected state uses accent wash + accent border
  + subtle inner accent line. Hidden native radios still receive a visible
  focus-visible ring on the card via `:has(:focus-visible)`.
- Segmented controls sit in an inset pill container with 2 px padding; active
  option uses accent fill and ink; keep labels short.
- Switches and checkboxes are 19–20 px hit visuals; rows are clickable with
  visible hover background.

### 7.3 Cards, lists and tables

- **Card:** panel surface, 1 px border, 10 px radius, 12–16 px padding. Hover
  brightens the border; only clickable cards get the 1 px lift. Cards never
  nest deeply: use a tinted notice box (radius 8–10) for an inline consequence.
- **Hairline list:** for dense settings/order rows, prefer horizontal rules
  between rows on the dialog ground over a box per row. Row padding 8–10 px;
  last row has no bottom rule.
- **Table:** wrap in a rounded 10 px bordered container; table body uses the
  inset surface. Header is 9.5–10 px uppercase with sticky `--dialog-head`
  background; body text 11.5 px; row padding 6–9 px; hover subtle wash; selected
  row accent wash with a 2 px inner accent indicator. Thumbnails are 40 × 34 px
  inset tiles. Action icons align right. On narrow widths the wrapper scrolls
  horizontally and keeps all columns reachable.
- **Tree / filter list:** a set row has a hidden hover grip for reordering, a
  28 px icon tile, name + meta text and a 24 × 24 px disclosure arrow on the
  **right**. Collapsed shows a right chevron, expanded a down chevron; plus is
  reserved for add actions and is never the expander. No favourite star in the
  row when the right edge is reserved for disclosure. Child rows are 25 px high
  with 8 px inner left padding and align their text with the parent label; a
  1.5 px accent-tinted rail and rounded branch lines connect them to the parent
  icon. Active child: accent wash, 1 px accent border, accent rail/branch.
  Counts are right-aligned pills. Drop targets use an accent border + wash.
- **Gallery card:** thumbnail preview on inset with optional dot grid, 21 px
  checkbox top-left, star top-right, overflow menu on hover, type pill bottom-left,
  two-line name, mode + home/source marker row. Selection uses accent border and
  inner ring.

### 7.4 Pills, badges and metadata

- Type badges are compact pills with a 10 px icon; the uppercase treatment is
  limited to 9 px micro text (for example `SVG`, `BILD`) and never applied to
  names.
- Count pills sit at 10 px weight 650, tertiary text on subtle wash.
- Tag chips are rounded 999 px, 1 px subtle border, 10–10.5 px text. Use
  `#` only where tags are editable content, not on every read-only chip.
- Status badges use the semantic wash/text pairs. Home/source badges pair icon
  and localized word.

### 7.5 Empty states, drop zones and examples

- An empty surface shows a 46 px icon tile, a 15 px title, a 1–2 line hint and
  the primary action(s), with secondary actions beneath. Drop zones use a
  1.5 px dashed strong border, radius 13 px, inset wash; hover/drag-over switches
  to accent border/wash. State file limits and "stannar lokalt" facts in 10.5 px
  tertiary text directly below.
- The Tool Chest empty set keeps a drop zone with the file, selection and
  import actions plus its limits note and existing subgroup chips; it does not
  add an example table, and structural explanation lives in the **Hjälp** tab.
- No-results states are short and actionable: icon, heading, one sentence and a
  "Rensa filter" action.

### 7.6 Popovers, menus, notices and nested modals

- Popovers and menus use the panel surface, 1 px strong border, 9 px radius,
  strong shadow; items are 11.5 px rows with 15 px icons, optional 10 px hint,
  separators and danger rows. Popover section headers are 9.5 px uppercase.
- Notices/callouts are a tinted wash + 1 px border + leading icon, with info
  (accent), warning (sand) and danger (red) variants. Use them for a live
  consequence or warning, not as general help prose.
- Confirm dialogs use a compact prompt shell, an icon, consequence copy naming
  the object and owner, and right-aligned actions with the destructive action
  clearly labelled. Nested editors stack according to ADR 0017.
- Help tips use the transient overlay registry, not a dialog-local box.

### 7.7 Help, guidance and information hierarchy

- **One canonical home per fact.** If the header hero already shows a set's
  description, counts, size and tags, do not repeat them as a second set of
  stat boxes and duplicate description/tag sections in the empty inspector.
  Reserve the inspector for selected-object details, actions and provenance;
  when nothing is selected, show one quiet line such as "Välj ett verktyg i
  listan för att se typ, läge, undergrupp och åtgärder här" rather than a card
  of repeated metadata.
- Structural explanations (what sets, subgroups, homes, copy semantics or
  backgrounds mean) belong in a dedicated **Hjälp** tab/lens with a short
  diagram and concise cards, or in contextual `?` help tips beside a specific
  concept. Do not stack "Så funkar det" cards in the inspector.
- Footer actions only; do not repeat cross-surface counts, storage totals or undo
  hints there. Contextual warnings belong near the control they explain.
- Use a tree/filter or tabs instead of rows of filter chips when categories are
  hierarchical. Chip rows are for flat filters with no nesting.

## 8. Content, terminology and localization

- Use the product glossary: **Mängd**, **Beställning**, **Objekt**, **Fält**,
  **Schema**, **Nyckeltal**, **Inställningar**, **Projektinställningar**,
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
- Every control has a visible focus-visible ring (2 px accent, 1 px offset).
  Keyboard reachability matches pointer behavior; every drag-and-drop action has
  a menu or button alternative (move/copy/regroup/rename/delete).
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

- **Hantera verktygslådan (reference mockup, 19 December 2026):** 1440 px
  three-pane library window. Header with toolbox tile; top tabs *Bibliotek,
  Importera & exportera, Projektpaket, Lagring, Hjälp*; left side rail with two
  home sections and an expandable filter tree; middle gallery/table with search,
  type/favourite filters, view toggle and sort on one row; right inspector for
  selected tools or compact set actions; empty set with drop zone plus example
  table; no footer status line and no duplicate stats in the inspector.
- **Mängd:** workspace dialog with top lens tabs (Översikt, Objekt, Fält, Schema,
  Nyckeltal, Beställning); Overview uses unboxed section headings, four raised
  KPI cards and hairline order rows with accent configuration links; contextual
  `?` help tips explain concepts; no duplicated intro paragraphs; footer has
  only the close action.
- **Inställningar (app preferences):** category dialog with a left side column
  (*Allmänt, Arbetsyta, Lager, Stämplar, Data, Diagnostik*) on `--dialog-side`;
  right pane uses section headings, raised cards for grouped settings, hairline
  rows for toggles, choice cards / segmented controls for mutually exclusive
  values, and a search field in Data; footer has only Close.

## 11. Pull-request checklist

- [ ] Uses `dialogHost`/ADR 0017 behavior; header is drag handle; no visible
      "flyttbar dialog" marker; close/actions accessible.
- [ ] Token-only colours; light and dark themes verified; AA contrast gate green;
      no new palette literals.
- [ ] Shell follows the shared radius, 1 px borders, header band, icon tile,
      sentence-case title/subtitle, 28 px close and right-aligned footer actions.
- [ ] Size follows an archetype from §6; clamped to viewport; pane scrolling and
      narrow-width behavior verified; footer always reachable.
- [ ] Navigation is top underline tabs or a side category column, not both;
      trees use right-side disclosure arrows and `+` is reserved for add.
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
