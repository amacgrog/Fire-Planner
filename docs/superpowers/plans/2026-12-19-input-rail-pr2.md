# Plan: input rail PR 2 in full (the icon rail, the docked section panel, the phone's "Edit inputs" grid)

Date: 2026-12-19. Design: `docs/superpowers/specs/2026-12-19-input-rail-design.md` (sections 5.2 to 5.7, the risks in 9, the
decisions in 12). Series plan and PR 1: `docs/superpowers/plans/2026-12-19-input-rail.md`. This file is the full plan of PR 2
only; it is a sibling file because the series file already holds PR 1 in full.

One PR against `main`, built on PR 1 (`09633d9e`, US V256 / Canada V121). Badges after this PR: **US V257, Canada V122**
(`src/us/index.html:17`, `src/canada/index.html:17`; take the next free number if `main` has moved). File and line references
are to the sources at `09633d9e`. No engine change and no number on the page changes.

The marks are the design's: **[owner]** fixed by the owner, **[call, owner-approved]**, **[proposal]** (in the design, not yet
confirmed), and **[call]**: a choice the design leaves open, made here, with the recommendation taken.

> For the session that builds this: work through the parts in the build order at the end, one commit per step. Read the
> design's sections 5.2 to 5.7 first; this plan argues from them and does not repeat the colour table, the width table or the
> sketches.

## Questions only the owner can answer

Answered after the build (2026-12-19): the icon set is approved as built; `#changeAssumptionsBtn` goes, but in a separate
mobile clean-up series, not in this PR (the owner feels this PR does not cover the phone enough).

None blocks the build. Two things the owner sees before the PR merges, both already agreed in the design:

1. **The icon set**, drawn at 20 px on the real rail in both themes (the design's section 10: "the owner sees the final set
   before PR 2 merges"). Screenshots go to the owner with the PR.
2. **Should the phone's "Change assumptions" button go?** The design keeps `#changeAssumptionsBtn` (5.4's table, 5.6) and
   this plan builds it that way: it opens the grid (C3). With the fixed "Edit inputs" button on the same screen it is a
   second door to the same place; removing it is a small follow-up, or a one-line change in this PR if the owner says so.
3. **The calls below that change what a person sees** and that the design leaves open. They are recommendations, built as
   written unless the owner says otherwise: C5 ("Edit inputs" always opens the grid), C6 (a desktop window narrowed to a
   phone lands on the dashboard), C9 (the toast's wording), C12 (the phone's top bar is left as it is).

## The calls made in this plan

| # | Choice | Recommendation |
|---|---|---|
| C1 | One rail element or two | **One.** `#categoryRail` is the desktop rail and, at 820 px and under, the same `<nav>` laid out as the four-column grid. No second list, and `#categoryRail button[data-cat="…"]` works at every width. |
| C2 | Module names | `category-rail.js` keeps its file name (it is still the rail) and gets new exports; a new `inputs/reveal-field.js`, `inputs/rail-tooltip.js` and `layout/layout-prefs.js`; `layout/sidebar.js` is deleted. |
| C3 | `#changeAssumptionsBtn` (phone only, in the dashboard) | **Kept, as the design says; it opens the grid.** Removing it (the fixed button does its job) is the owner's question 2. |
| C4 | The grid screen | The grid replaces `<main>` on screen (no status bar, no example card above it), with its own header: a back arrow and "Edit inputs". |
| C5 | What "Edit inputs" opens | **Always the grid**, never straight to the last section. |
| C6 | A desktop window narrowed to 820 px or under | Lands on the **dashboard**; the open section is kept and is the panel's section again when the window widens. |
| C7 | Leaving a section screen for the grid | Does not clear the open section (so widening the window shows it). On desktop only the × and a second click close the panel. |
| C8 | What is saved | `{ v: 1, section, last }` under `storageKey + '.layout'`: `section` is the open key or `null`, `last` the last key that was open (so Ctrl+B and a reload with the panel closed can reopen it). |
| C9 | The toast for a change out of sight | A second sentence, "Changed in Strategy." (one or two sections named; none when three or more changed, as after a load or a reset). |
| C10 | A rail click while a search query is typed | Clears the query and opens that section. |
| C11 | Charts under `prefers-reduced-motion` | No transition means no `transitionend`, so the panel's open and close ask for the redraw directly (an existing gap of the sidebar collapse, closed here because closing the panel is now an everyday action). |
| C12 | What is left of M1 (the phone's wrapping top bar) | **Not in this PR.** The top bar is untouched; a follow-up if the owner wants it. |
| C13 | Tests that fill fields in closed sections | The design's preload global (`__testShowAllSections`), with the list of scripts that opt out or set it themselves given below. |
| C14 | Under the test global, what the toast says | Nothing extra: every section is displayed, so no change is out of sight. Existing assertions on the toast's exact text keep passing. |
| C15 | Cmd+B on a Mac | Same as Ctrl+B. |
| C16 | Rail tooltip on touch | Not shown for a touch pointer, and not at 820 px and under. |
| C17 | `test_mobile_category_rail.js` | **Deleted**, its checks moved to the two new scripts (the outline offered a rewrite or a replacement). |
| C18 | A jump to a field that a search query is hiding | `revealField` clears the query first. |
| C19 | A tile tap on the phone | Always opens; it never closes a section (only desktop has a closed panel). |
| C20 | A fourth test hook | `__test_phoneScreen(screen)`, beside the three the outline names. |
| C21 | Phone-width tests under the show-all global | The global also keeps today's start (a first visit on the inputs view) and skips C6's switch, so the many scripts that load at 390 px and act on a field keep working. See "Tests". |
| C22 | The open item clicked while a query is typed | Clears the query and leaves the panel open (it does not close). |

## Goal

Above 820 px, the pill row becomes a dark icon rail at the window's left edge; clicking an item opens that one section in a
panel docked beside the results, which narrow and are never covered; the panel closes and reopens, and the choice is
remembered. At 820 px and under, the Inputs / Dashboard tabs give way to a fixed "Edit inputs" button, a grid of the eleven
sections and one section at a time on screen. Every link that jumps to a field lands on it, whichever section is open. "All"
is gone as a control.

## The state model (read this before any part)

Three values, all in `src/shared/ui/inputs/category-rail.js` (module-level `let`, assigned only there):

- **`openSection`**: one of the eleven keys (`SECTION_KEYS`, in rail order: `profile, timeline, income, spending, housing,
  assets, markets, benefits, strategy, survivor, scenarios`) or `null` (panel closed). One value for both widths. Saved.
- **`lastSection`**: the last non-null `openSection`; starts as `'profile'`. Saved.
- **`showAll`**: `true` while the section filter is suspended, which is today's "All" kept as an internal state with no
  button. Two things set it: a non-empty search query (`field-search.js`), and the test-only global
  `globalThis.__testShowAllSections === true`, read once in `wireInputRail()` (production never sets it). Never saved.

What is displayed follows from them in one function, `applySections()`:

- A top-level group (`#categoryFields > details.group`) is displayed when `showAll` is true or its `data-cat` equals
  `openSection`; otherwise `style.display = 'none'` (as today: never the `hidden` attribute, which the renderers own).
- Above 820 px `#workspace` has the class `panel-closed` exactly when `openSection === null` (and `showAll` does not change
  that: with the panel closed there is no search box, so a query cannot be active; under the test global the panel still
  opens and closes, it just shows every group while open).
- Each rail button has `aria-expanded="true"` and the class `active` exactly when its key is `openSection`; the header's
  `#panelSectionTitle` shows the open section's label.

The phone has one more value, in `src/shared/ui/layout/mobile-view.js`: **`phoneScreen`**, `'dashboard' | 'grid' | 'section'`,
not saved (a load always starts on the dashboard **[owner]**). It is written to `data-phone-screen` on the new wrapper, and
`data-mobile-view` on `#workspace` stays as the internal switch **[owner]**: `'dashboard'` for the dashboard, `'inputs'` for the
grid and for a section.

## Files

| File | Change |
|---|---|
| `src/shared/partials/inputRail.html` | **New.** The hidden `<svg>` of eleven `<symbol>`s, the `<nav id="categoryRail">` with its phone-only header and eleven buttons, the one tooltip element. |
| `src/shared/partials/panelHeader.html` | **New.** The `.panel-title` line both shells carry today, rewritten as the panel header. |
| `src/shared/partials/fieldSearch.html` | Lines 7-20 (the pill `<nav>`) removed; the search input's placeholder kept. |
| `src/shared/partials/undoToast.html` | No change (the fixed button is not put here; see Part 6). |
| `src/us/index.html`, `src/canada/index.html` | The wrapper, the two includes, the tabs and header toggle removed, the "Edit inputs" button, the badge. |
| `src/shared/styles/styles.css` | The rail, the panel's open and closed grid, the phone screens; the collapse, pill, tab and header-toggle rules removed. |
| `src/shared/ui/inputs/category-rail.js` | Rewritten: the state model, `applySections()`, the rail's wiring, Ctrl+B. |
| `src/shared/ui/inputs/reveal-field.js` | **New.** The one `revealField()`. |
| `src/shared/ui/inputs/rail-tooltip.js` | **New.** The rail's tooltip. |
| `src/shared/ui/layout/layout-prefs.js` | **New.** The `.layout` key. |
| `src/shared/ui/layout/sidebar.js` | **Deleted.** |
| `src/shared/ui/layout/mobile-view.js` | Rewritten: the three phone screens, "Edit inputs", the back path. |
| `src/shared/ui/layout/layout-metrics.js`, `layout-listeners.js` | The rail's height, the header measurements, the resize rule, the reduced-motion redraw. |
| `src/shared/ui/inputs/field-search.js`, `estimate-review.js` | Use the helper and `showAll`. |
| `src/shared/ui/results/unusual-warnings.js`, `guidance-answers.js`, `plan-status-bar.js` | Use the helper; `#changeAssumptionsBtn` opens the grid. |
| `src/us/ui/results/claiming-card.js`, `roth-optimizer-controls.js` | Import path of `revealField` only. |
| `src/shared/ui/plans/saved-plan.js` | The example-mode listeners' target check. |
| `src/shared/ui/plans/undo.js` | The toast's second sentence. |
| `src/shared/core/edits.js`, `tests/unit/shared/edits.test.js` | One new export, `entryBefore(id)`, and its Vitest case (Part 8). |
| `src/shared/ui/install-test-hooks.js` | Four hooks. |
| `src/us/main.js`, `src/canada/main.js` | Imports and calls. |
| `tests/helpers/show-all-sections.js` | **New.** The preload. |
| `tests/ui_scripts.js`, `tests/snapshot_ui.js`, and the Playwright scripts under `tests/` named in "Tests" | The preload and its opt-out list. |
| Root scripts | `test_input_rail.js` and `test_phone_inputs.js` new; `test_mobile_category_rail.js` deleted; the others in "Tests" updated. |
| Docs | README, `inputs-and-ui.md`, `module-system.md`, `test-inventory.md`, `reference.md`, CLAUDE.md, the series plan. |

---

## Part 1: markup

**1a. The wrapper (both shells).** Today `.app` holds the disclaimer strip (`:15`), the top bar (`:16-21`) and `<main>`
(`:22`). Add one wrapper after `</header>` whose children are the rail partial and `<main>`:

```html
  </header>
  <div class="app-body" id="appBody" data-phone-screen="dashboard">
    <!-- @@include inputRail -->
  <main>
    …
  </main>
  </div>
```

`<main>` keeps its contents and its own indentation (do not re-indent the shell in this commit: the diff should show only
the lines that change). The wrapper is inside `.app`, so the print rule (`styles.css:275`) hides it with everything else.

**1b. `inputRail.html` (new partial).** In this order:

1. One `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">` holding eleven `<symbol>`s,
   each `viewBox="0 0 24 24"`. Ids, one per section key: `i-profile`, `i-timeline`, `i-income`, `i-spending`, `i-housing`,
   `i-assets`, `i-markets`, `i-benefits`, `i-strategy`, `i-survivor`, `i-scenarios`. The drawings start from the mockups'
   symbols (`.superpowers/brainstorm/364918-1797710513/content/icon-rail-v3.html` and `rail-docked-phone.html`: `i-profile`,
   `i-time`, `i-income`, `i-spend`, `i-home`, `i-save`, `i-market` / `i-chart`, `i-health`, `i-plans`, renamed to the keys
   above) and the two in the design's section 11 (`i-strategy` the knight, `i-survivor` two people with one dashed) **[owner]**.
   If the mockup files are not in the build session's checkout (the folder is outside the repository), draw the nine in the
   same style and say so in the PR. Stroke attributes go on the `<svg class="rail-icon">` that uses a symbol
   (`fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"`), not on the
   symbols.
2. `<nav class="input-rail" id="categoryRail" aria-label="Input sections">`:
   - `<div class="rail-grid-head">` (shown only on the phone's grid screen): `<button type="button" id="gridBackBtn"
     class="rail-back" aria-label="Back to results">‹</button><h2 id="gridTitle" tabindex="-1">Edit inputs</h2>`.
   - Ten buttons, then `<span class="rail-gap"></span>` (the flexible space of the design's 5.2 table, at least 8 px), then
     the Scenarios button. Each button:
     `<button type="button" data-cat="profile" aria-label="Profile" aria-expanded="false" aria-controls="inputPanel"><svg class="rail-icon" …><use href="#i-profile"/></svg><span class="rail-name" aria-hidden="true">Profile</span></button>`.
     The `aria-label` is the accessible name at every size (the name span is dropped under 600 px of viewport height); the
     labels are the eleven of PR 1's pills, without "All".
3. `<div class="rail-tooltip" id="railTooltip" role="tooltip" hidden></div>` after the `<nav>`.

The class changes from `category-rail` to `input-rail` so no old pill rule can match by accident; the **id stays
`categoryRail`** and the buttons stay `button[data-cat]` **[proposal, design 5.2]**.

**1c. The tabs and the header toggle go (both shells, `:29-33`).** Delete the `.mobile-tabs` block and
`#mobileHeaderToggle`. `#workspace` then has two children, `.panel` and `.content`, plus the fixed button of 1e.

**1d. `panelHeader.html` (new partial) replaces line 35 of both shells.** The `<aside>` line (`:34`) gains an id:
`<aside class="panel" id="inputPanel" aria-label="Projection assumptions">`. The partial:

```html
        <div class="panel-title"><button type="button" id="panelBackBtn" class="panel-back" aria-label="All sections">‹</button><div><h2 id="panelSectionTitle" tabindex="-1">Profile</h2><span>2026 starting dollars</span></div><button type="button" id="panelResultsBtn" class="panel-results">Results</button><button type="button" id="panelCloseBtn" class="panel-close" aria-label="Close the inputs panel" title="Close the inputs panel (Ctrl+B)">×</button></div>
```

`#panelBackBtn` and `#panelResultsBtn` show at 820 px and under only, `#panelCloseBtn` above it only (CSS).
`#searchCollapseBtn` and `#sidebarCollapseBtn` are gone **[call, design 5.3]**. Lines 36-37 of the shells (the
`.field-search-wrap` opening tags) stay, so the search box is under the header, as it already is.

**1e. The "Edit inputs" button (both shells).** Last child of `#workspace`, after `.content`'s closing tag:
`<button type="button" class="edit-inputs-btn" id="editInputsBtn"><svg class="rail-icon" …><use href="#i-profile"/></svg>Edit inputs</button>`
(the icon is the builder's choice; a pencil symbol may be added to the partial). It is inside `#workspace` on purpose: its
`display` is keyed on `#workspace[data-mobile-view]`, the one attribute a dozen root scripts set by hand (see "What depends on
the old pill row"), and a `position:fixed` grid child takes no cell.

**1f. `fieldSearch.html`.** Delete lines 7-20 (the `<nav>`). `.panel-body` (`:6`) and `#categoryFields` (`:21`) stay.

**1g. `#changeAssumptionsBtn` stays [call C3]** (`src/us/index.html:287`, `src/canada/index.html:182`), with its three CSS
rules; only its listener changes (Part 5).

---

## Part 2: the stylesheet (`src/shared/styles/styles.css`)

The stylesheet is long lines of several rules each; edit inside the lines, do not reflow them.

**Removed**

| Lines | What |
|---|---|
| `12` | `.mobile-tabs{display:none}.mobile-header-toggle{display:none}`; the `.workspace` columns are replaced (below). |
| `15-40` | The collapse comments, `#sidebarCollapseBtn`, `#searchCollapseBtn` and their hover rules, `.workspace.sidebar-collapsed #searchCollapseBtn`, the `search-collapsed` query. |
| `56-62` | The `sidebar-collapsed` rules. The transition on `.workspace` (`:57`) is **kept**. |
| `64-76`, `78-81` | The category-rail comment and the four pill rules. `.panel-body` (`:77`) and `.category-fields` (`:82`) stay. |
| `93` | The pills' sticky rule. Rewrite the comment at `:84-88` (the header is the title and the search bar). |
| `254` | `.workspace{grid-template-columns:360px minmax(0,1fr)}` in the 1100 px query (the clamp below gives 340 px there). `.metrics{…}` in the same query stays. |
| `255` | `.panel-title{display:none}`, the `.mobile-tabs` rules, `.mobile-header-toggle{…}`, `body.mobile-header-collapsed …`, `.category-rail{…scroll-margin-top…}`. `.change-assumptions-btn{display:inline-flex}` stays. |

After the edits, `grep -nE "sidebar-collapsed|search-collapsed|mobile-tabs|mobile-header|category-rail|SidebarCollapse|searchCollapse|field-search-h"`
over `src/` finds nothing.

**The wrapper and the rail (above 820 px).**

- `.app-body{display:flex;align-items:flex-start}`. **No `overflow` of any kind on it**: it is the ancestor of three sticky
  things (the rail, the status bar, the panel), and `overflow-x:hidden` on an ancestor breaks `position:sticky` (CLAUDE.md,
  "UI traps"). `html,body` already use `overflow-x:clip` (`styles.css:4`), which is safe.
- `main{flex:1 1 0;min-width:0}` replaces `main{width:100%}` (`:12`); the padding is kept as it is **[call]** (the design's
  width table assumes it).
- `.input-rail`: `position:sticky; top:var(--topbar-h,82px); height:var(--rail-h, calc(100vh - var(--topbar-h,82px)));
  width:64px; flex:0 0 64px; display:flex; flex-direction:column; padding:6px 0; overflow-y:auto; z-index:13` (under the
  status bar's 14 and the top bar's 20; nothing overlaps it, the z-index only orders it above the page while it is stuck).
  The scrollbar inside it shows only when the items do not fit (the design's last resort under about 510 px).
- A rail button: `width:64px; height:38px; padding:3px 0; display:flex; flex-direction:column; align-items:center; gap:1px;
  border:0; background:transparent`. `.rail-icon{width:20px;height:20px}`. `.rail-name{font-size:10px;line-height:11px}`.
  `.rail-gap{flex:1 0 8px}`.
- Colours: the design's table in 5.2, as custom properties on `.input-rail` (`--rail-bg`, `--rail-idle`, `--rail-hover`,
  `--rail-open`, `--rail-open-bg`) with a `[data-theme="dark"] .input-rail{…}` override (the dark theme's selector is
  `[data-theme="dark"]`). The rail is dark in both themes **[owner]**. The open item is `button[aria-expanded="true"]`: its
  colour and the tint behind it. These rules (and anything on `.active`) sit inside `@media(min-width:821px)`, so the
  phone's grid marks no tile **[owner]**. A `:focus-visible` outline in `--rail-open`, inset so the 64 px cell does not clip it.
- Measure the idle name's contrast on the rail in both themes (the design's table gives `#94a3b8` on `#1e293b` and
  `#6b7a8f` on `#0a1018`); if either is under 4.5:1, lighten the idle grey until it passes and put the measured ratios in the
  PR **[call, design 12.22]**.
- `@media (max-height:599px) and (min-width:821px){.rail-name{display:none}.input-rail button{height:32px;padding:6px 0}}`
  **[owner]**.
- `.rail-grid-head{display:none}` above 820 px.
- `.rail-tooltip`: `position:fixed; z-index:30; max-width:260px`; the card surface, border and shadow of `.info-bubble`
  (`:114`); `.rail-tooltip[hidden]{display:none}`. Its first line (the section's name) bold; each group a line.

**The docked panel (above 820 px).**

- `.workspace{grid-template-columns:clamp(340px,25vw,400px) minmax(0,1fr)}` replaces `minmax(330px,410px) minmax(0,1fr)`
  (`:12`) **[call, design 12.23]**. Confirm by measurement (Verification step 6) that the tiles' one-row switch does not
  move.
- Inside the existing `@media(min-width:821px)` block at `:56-62`: `.content{grid-column:2}`;
  `.workspace.panel-closed{grid-template-columns:0px minmax(0,1fr);column-gap:0}`; `.workspace.panel-closed .panel{display:none}`.
  `.content` is placed explicitly because a `display:none` panel leaves the grid one item, which would otherwise fall into the
  0 px column. Add `column-gap` to the transition at `:57` so the gap closes with the column. Requirement, however the
  builder writes it: closed, the results start at `<main>`'s left padding with no 22 px gap; the workspace still fires
  `transitionend` for `grid-template-columns` (the redraw in `layout-listeners.js:15-21` depends on it).
- `.panel`'s own rules (`:14`, `:92`) are unchanged: still `position:sticky`, still the scroll container (`overflow-y:auto`).
  Its `overflow-x:hidden` is on the sticky element itself, not on an ancestor of one, and its sticky children (the title,
  the search bar) stick inside it as today.
- `.panel-title` (`:14`): `align-items:center`; `.panel-close` takes the look of the old `#sidebarCollapseBtn` rule
  (30 x 30, the surface background); `.panel-back,.panel-results{display:none}` above 820 px.
- `.field-search-wrap{top:var(--panel-title-h,53px)}` (`:83`) is unchanged: the search bar is the header's last sticky part.

**The phone (inside `@media(max-width:820px)`, `:255`).**

- `.app-body{display:block}`.
- `.input-rail`: `position:static; width:auto; height:auto; display:none; background:transparent`.
  `.app-body[data-phone-screen="grid"] .input-rail{display:grid;grid-template-columns:repeat(4,1fr);gap:14px 8px;padding:16px}`
  and `.app-body[data-phone-screen="grid"] main{display:none}` **[call C4]**. `.rail-grid-head{display:flex;grid-column:1/-1;align-items:center;gap:10px}`.
  `.rail-gap{display:none}`. A tile: the icon in a 52 px rounded square (the card surface, the page's border), the name
  under it at about 12 px, always shown; colours from the page's palette (`--ink2`, `--hint`), not the rail's, since the
  grid sits on the page background. No tile is marked as open **[owner: the grid shows no marks]**.
- `.workspace[data-mobile-view="dashboard"] .panel{display:none}` and `.workspace[data-mobile-view="inputs"] .content{display:none}`
  stay exactly as they are.
- `.panel-title`: now shown. `position:sticky; top:var(--mobile-sticky-h,0px); z-index:5`;
  `.panel-back,.panel-results{display:inline-flex}`; `.panel-close{display:none}`.
- `.field-search-wrap{top:calc(var(--mobile-sticky-h,0px) + var(--panel-title-h,0px))}` (today `top:var(--mobile-sticky-h,0px)`).
- `.panel` keeps `position:static;overflow-x:clip` (`clip`, not `hidden`: the title and the search bar inside it are sticky
  to the page).
- `.edit-inputs-btn`: base rule `display:none` (outside the query). Inside it:
  `.workspace[data-mobile-view="dashboard"] .edit-inputs-btn{display:flex}`; `position:fixed; left:16px; right:16px;
  bottom:calc(env(safe-area-inset-bottom,0px) + 14px); z-index:35` (under the review pill's 40); the blue call-to-action look
  of `.first-run-start`. `.edit-inputs-btn[hidden]{display:none}` after it, so the JS can hide it (Part 6).
- The toasts rise above it: `.undo-toast{bottom:calc(26px + var(--edit-inputs-h,0px))}` (`:251`), and in the 520 px query
  (`:252`) `bottom:calc(16px + var(--edit-inputs-h,0px))` and `#unusualToast{bottom:calc(86px + var(--edit-inputs-h,0px))}`.
  `--edit-inputs-h` is 0 px above 820 px and whenever the button is not shown.
- `.content{padding-bottom:var(--edit-inputs-h,0px)}` so the last card scrolls clear of the button.

---

## Part 3: `category-rail.js`, the state model and the rail's wiring

Line 1 becomes `// The input rail: which section is open, the section filter and the rail's buttons`. The long comment at
`:3-13` (why the filter is not saved) is replaced by a short one saying the opposite and why (the rail is always on screen,
so a saved section cannot strand anyone).

**Exports**

```js
export const SECTION_KEYS = ['profile', 'timeline', 'income', 'spending', 'housing', 'assets', 'markets', 'benefits', 'strategy', 'survivor', 'scenarios'];
export let openSection = null;      // a key or null
export let lastSection = 'profile';
export let showAll = false;
export function setOpenSection(key, { save = true, focus = false, openLone = false } = {}) {}
export function setShowAll(next) {}           // field-search.js only
export function sectionOf(el) {}              // the data-cat of el's top-level group, or null
export function sectionLabel(key) {}          // the rail button's aria-label
export function applySections() {}            // the display rule of "The state model"
export function isPanelDocked() {}            // window.innerWidth > 820
export function wireInputRail() {}
```

- **`setOpenSection(key, opts)`**: an unknown key is treated as `null`. Sets `openSection` (and `lastSection` when not
  null), calls `applySections()`, resets `.panel`'s `scrollTop` to 0 when the section changed (above 820 px), calls
  `openLoneGroup(key)` when `openLone` (the rule of today's `:62-67`, unchanged: a section of exactly one group opens it;
  only a rail click or a tile tap passes it), saves `{ section, last }` through `saveLayoutPrefs()` when `save`, dispatches
  `new CustomEvent('input-section-change', { detail: { from, to } })` on `document`, and calls `syncPanelMaxHeight()`.
  `focus: true` moves focus to `#panelSectionTitle` (opening) or to the rail button of the section just closed (closing).
  It never calls `applyEdit`, never touches `state`, and never calls `render()`.
- **`sectionOf(el)`**: `el.closest('#categoryFields > details.group')?.dataset.cat ?? null`. A nested group (Spending
  changes) resolves to its top-level group.
- **`wireInputRail()`** (replaces `wireCategoryRail()`):
  1. `showAll = globalThis.__testShowAllSections === true`.
  2. The start value: `layoutPrefs().section` when a `.layout` value was read; otherwise `'profile'`, except `null` when the
     legacy key says the sidebar was collapsed (`layoutPrefs()` already folds that in, Part 4). `setOpenSection(start, { save: false })`.
  3. The click listener on `#categoryRail`: on `button[data-cat]`, above 820 px, a click on the open item closes
     (`setOpenSection(null, { focus: keyboard })`), any other opens (`setOpenSection(key, { openLone: true, focus: keyboard })`),
     where `keyboard` is `e.detail === 0` (a click fired by Enter or Space). At 820 px and under this listener returns at
     once: the phone's tile tap is `wirePhoneInputs()`'s own listener on the same element (Part 6), so this module does not
     import `mobile-view.js`.
  4. `#panelCloseBtn`: `setOpenSection(null, { focus: true })`.
  5. Ctrl+B / Cmd+B on `document` (`keydown`): only above 820 px, only when no modal is showing (the test `undo.js:104-106`
     uses, `[aria-modal="true"]` with client rects; export `modalOpen` from `undo.js` is wrong direction for imports, so
     repeat the one-line check here), `e.key.toLowerCase() === 'b'`, no Alt or Shift. `preventDefault()` always (Firefox's
     bookmarks sidebar). Open: `setOpenSection(lastSection, { focus: true })`. Close: `setOpenSection(null)`, and focus goes
     to the rail button only if it was inside the panel.

**What happens to "All".** The button is deleted. The state it stood for is `showAll`. Nothing calls
`setActiveCategory('all')` any more; the function and `activeCategory` are deleted (grep `src/` for both names: no match may
remain).

**Imports.** `layout-prefs.js` and `layout-metrics.js` (`syncPanelMaxHeight`) only. It must not import `mobile-view.js`,
`field-search.js`, `reveal-field.js` or the render seam, so it stays outside the render cycle (the design's section 10 asks
for a split free of cycles); `mobile-view.js`, `reveal-field.js`, `field-search.js` and `undo.js` import it, one way.
`SECTION_KEYS` is an array literal of literals, which the load-time guard accepts. Run `node tests/ui_cycles.js` after
wiring.

---

## Part 4: `layout-prefs.js` (new, `src/shared/ui/layout/`)

Line 1: `// Layout preferences: the open input section, saved outside the plan`.

```js
export function loadLayoutPrefs() {}   // called once from main.js; reads storage
export function layoutPrefs() {}       // { section: key | null, last: key } as loaded or last saved
export function saveLayoutPrefs(patch) {}  // merges, writes JSON under storageKey + '.layout'
```

- Imports `storage` and `storageKey` from `../plans/storage.js` (the pattern of `market-scenario-card.js:12,28,278`).
  `storageKey` differs by country (`src/us/storage-key.js`, `src/canada/storage-key.js`), which matters because the two built
  files can share a `file://` origin.
- Stored value: `{"v":1,"section":"income","last":"income"}`. PR 3 adds a `cards` member; `saveLayoutPrefs` therefore merges
  into what was loaded and never drops a member it does not know.
- `loadLayoutPrefs()`: parse inside `try`; a missing key, unparseable JSON or a non-object falls back to the defaults
  (`section: 'profile'`, `last: 'profile'`) with no error. This module does not import `category-rail.js` (which imports
  it), so it does not know the keys: **`wireInputRail()` validates** what it reads (a `section` that is neither `null` nor
  in `SECTION_KEYS` becomes `'profile'`; a bad `last` becomes `'profile'`).
- **The legacy key [call, design 12.24].** Only when no `.layout` value exists: read
  `storage?.getItem('fireCouplePlanner.sidebarCollapsed.v1')` once (the guarded `storage` of `plans/storage.js`, never raw
  `localStorage`); `'1'` makes the default `section: null`. The legacy keys
  (`…sidebarCollapsed.v1`, `…searchCollapsed.v1`) are never written or deleted (the other planner may not have loaded yet).
  The first `saveLayoutPrefs()` creates the `.layout` key, after which the legacy key is not read again.
- It never touches `state`, the autosave blob (`autosave.js:24`), the undo history or a scenario export. Layout preferences
  are written even in example mode (the autosave gate does not apply to them), as `sidebarCollapsed` was.

`src/shared/ui/layout/sidebar.js` is deleted; `main.js` calls `loadLayoutPrefs()` where it called `loadSidebarPreference()`
(`src/us/main.js:70`, `src/canada/main.js:56`) and drops `wireSidebarCollapse()` (`:117` / `:93`). The comment in
`collapsible-banners.js:8` that names `sidebarCollapsed` is reworded to name the layout preferences.

---

## Part 5: the reveal helper and every jump site

**`src/shared/ui/inputs/reveal-field.js`** (new). Line 1: `// Shows one input field: opens its section and groups, lands it in view and focuses it`.

```js
export function revealField(target) {}   // target: an element id, or an element (a control or its .field / .range-field)
```

In order:

1. Resolve `el` (by id when a string); return if none. `fieldEl = el.closest('.field, .range-field') || el`.
2. **[call C18]** If `fieldEl` has the class `field-hidden` (a search query is filtering it out): set `#fieldSearch`'s value to `''` and
   dispatch a bubbling `input` event on it, which ends the search (`field-search.js:250` listens; no import of that module).
3. `const section = sectionOf(el)`. `const wasClosed = openSection === null`. If `section` and it differs from
   `openSection`: `setOpenSection(section)` (saved; no `openLone`, no `focus`). A field outside `#categoryFields` (none
   today) skips this step.
4. Open **every** ancestor `details.group` (the loop of `field-search.js:77-81`), so a field under Spending changes lands.
5. `setMobileView('inputs')` (the phone shows that section's screen; a no-op above 820 px).
6. Flash: add `flash-highlight` to `fieldEl`, remove after 2600 ms (as today).
7. Land it: when the panel was closed above 820 px and the workspace's computed `transition-duration` is not `0s`, wait for
   the workspace's `transitionend` (`propertyName === 'grid-template-columns'`, with a 300 ms timeout as a fallback);
   otherwise one `requestAnimationFrame`. Then, as `estimate-review.js:46-53` does: above 820 px scroll `.panel` by
   `rect.top - fieldLandingTop(panel)`, at 820 px and under scroll the window by `rect.top - fieldLandingTop(null)`, both
   `behavior:'smooth'`.
8. Focus the control (`el` if it is focusable, else the first `input,select,textarea` in `fieldEl`) with
   `{ preventScroll: true }`.

It imports `category-rail.js`, `layout-metrics.js` and `mobile-view.js`, so it is a member of the render cycle: no computed
initializer.

**`fieldLandingTop(panel)`** (`layout-metrics.js:52-58`): the header's bottom is read from `.field-search-wrap` (the last
sticky part of the header) in place of `#categoryRail`; the comment at `:47-51` follows. With `panel` null it stays 30% of
the viewport.

**Every caller of `setActiveCategory()` today, and what replaces it**

| Site | Today | From PR 2 |
|---|---|---|
| `category-rail.js:54` (the pill click) | `setActiveCategory(cat, { scrollToRail: true })`, then `openLoneGroup` | The click listener of Part 3. `scrollToRail` and the phone's scroll-to-rail (`:34-44`) go: the grid is its own screen. |
| `estimate-review.js:29` (`revealField`) | resets to `'all'` | The function moves to `reveal-field.js`; `estimate-review.js` imports it and keeps `jumpToEstimateField()` (`:15-18`), which sets `reviewingFieldId` and calls it. Its imports of `category-rail.js`, `fieldLandingTop` and `setMobileView` go; it imports `syncEditInputsButton` from `mobile-view.js` instead (Part 6). |
| `field-search.js:76` (`jumpToSearchField`) | resets to `'all'` | `selectResult()` (`:106-109`) calls `revealField(fieldEl)`; `jumpToSearchField` is deleted. |
| `layout/sidebar.js:44` (`setSearchCollapsed`) | resets to `'all'` when the pills fold away | Deleted with the module. |
| `layout-listeners.js:34` (resize) | `setActiveCategory(activeCategory)` | `applySections()`, plus the phone rule of Part 6. The comment at `:28-33` is rewritten. |

**Every other site that shows a field (the design's table in 5.4)**

| Site | Change |
|---|---|
| `unusual-warnings.js:31` (`jumpToUnusualField`) | Deleted with its comment (`:26-30`); `:130` and `:158` call `revealField(id)`. This fixes today's fault (it never touched the filter). The imports of `setMobileView` go if unused (`switchToDashboardTab` at `:159` stays). |
| `guidance-answers.js:14`, `:366` | Import `revealField` from `../inputs/reveal-field.js`. `:371` (`setMobileView('dashboard')` for a card link) stays. |
| `src/us/ui/results/claiming-card.js:7`, `:407`; `roth-optimizer-controls.js:4`, `:13` | Import path only. |
| The review walk's auto-advance (`estimate-review.js:59-64`, called from `render()`) | No code change: it calls `jumpToEstimateField`, so the walk now moves the panel from section to section. Intended (design 5.7). The comment at `:74-83` (the tabs) is rewritten for the three phone screens. |
| The search's first-match scroll (`field-search.js:249`) | Kept. Check that it scrolls `.panel` and not the page above 820 px (Tests). |
| `plan-status-bar.js:83-96` (the bar's click) | No change: on the phone it calls `setMobileView('dashboard')` from a section screen. |
| `plan-status-bar.js:105-108` (`#changeAssumptionsBtn`) | `showPhoneScreen('grid')` in place of `setMobileView('inputs')` and the `scrollTo` (the grid screen scrolls to the top itself) **[call C3]**. The comment at `:97-104` is rewritten. Phone only, as today (the button is `display:none` above 820 px). |
| `wizard.js:125` (Done) | No change: `setMobileView('dashboard')`. |
| `disclaimer-link.js:8`, `unusual-warnings.js:159` (`switchToDashboardTab`) | No change in the callers; the function is rewritten in Part 6 and also leaves the grid screen. |
| Undo, redo, Apply | Part 8. |

**`field-search.js`, the rest.**

- `runSearch()`: where a search starts (`:139-144`, `searchActive` becomes true) call `setShowAll(true)`; in `endSearch()`
  (`:110-121`) call `setShowAll(false)` when a search was active, unless the test global holds it on (`setShowAll` itself
  ignores `false` while `globalThis.__testShowAllSections === true`). `setShowAll` calls `applySections()`.
- A rail click during a query clears it **[call C10]**: in `wireFieldSearch()`, a `click` listener on `#categoryRail`,
  registered **in the capture phase**, that, when the box has a query and the target is a `button[data-cat]`, sets the
  value to `''` and calls `endSearch()`. Capture is what fixes the order: `endSearch()` puts back the groups' pre-search
  open state (`:113-115`), and it must do that before the rail's own listener runs `openLoneGroup`, or the lone group it
  just opened would be closed again. When the clicked button is the open item, the listener also calls
  `e.stopPropagation()`, so the click clears the query and the panel stays open **[call C22]**. `field-search.js` listens to
  the rail; the rail module knows nothing of the search.
- Picking a result keeps the query and the filter (`:96-105`, unchanged): `revealField` switches `openSection` to the
  field's section while `showAll` stays true, so clearing the query later lands on that section.
- `panelDetails()` and `panelFields()` (`:47-52`) select under `.panel`; unchanged.
- With the panel closed there is no search box (design 5.5). Nothing to code: the box is inside `.panel`.
- The imports of `activeCategory`, `setActiveCategory`, `fieldLandingTop` and `setMobileView` go; `setShowAll` and
  `revealField` come in. `field-search.js` thereby imports a cycle member but is imported by none, so it stays outside the
  cycle.

---

## Part 6: the phone (`mobile-view.js`, 820 px and under)

Line 1 becomes `// The phone's screens: the dashboard, the section grid and one section, and the "Edit inputs" button`.

**Exports**

```js
export let phoneScreen = 'dashboard';                 // 'dashboard' | 'grid' | 'section'
export function showPhoneScreen(screen, { push = true } = {}) {}
export function setMobileView(view) {}                // 'dashboard' -> dashboard; 'inputs' -> 'section' if openSection, else 'grid'
export function switchToDashboardTab() {}             // name kept; leaves the grid or a section for the dashboard
export function syncEditInputsButton() {}
export function wirePhoneInputs() {}                  // replaces wireMobileTabs()
```

`setMobileView` becomes a plain function (today it is a `let` assigned inside `wireMobileTabs()`, `:11`, `:34`). Its six
importers today are `estimate-review.js`, `field-search.js`, `guidance-answers.js`, `plan-status-bar.js`,
`unusual-warnings.js` and `wizard.js`; after Part 5 the first two and `unusual-warnings.js` no longer call it and
`reveal-field.js` does. It imports `openSection` and `setOpenSection` from `category-rail.js` (one way).

**Every screen change is synchronous.** `setMobileView('dashboard')` has callers that scroll to a card in the same tick
(`plan-status-bar.js:85-90`, `guidance-answers.js:371-373`, `wizard.js:125-131`, `disclaimer-link.js:8-11`,
`unusual-warnings.js:159`); a screen that changed only in a later `popstate` would leave them scrolling to an element inside
a `display:none` `.content`. So the screen is always shown first, and the history is brought into line afterwards.

- **`showPhoneScreen(screen)`**: returns at once when `screen === phoneScreen` (no render, no history step: the review
  walk calls `setMobileView('inputs')` on every "Next", and a section-to-section change on the section screen must not add
  an entry). Otherwise it sets `phoneScreen`; `#appBody.dataset.phoneScreen = screen`;
  `#workspace.dataset.mobileView = screen === 'dashboard' ? 'dashboard' : 'inputs'`; `render()` when the screen is the
  dashboard (the charts measure 0 while `.content` is hidden: today's `:40`); `syncPlanStatusOffsets()` on every switch (the
  status bar's height reads 0 while `<main>` is hidden on the grid); `syncEditInputsButton()`; `window.scrollTo(0, 0)` when
  entering the grid or a section from another screen (the screens swap in place, so the old scroll position means nothing;
  `revealField` scrolls to its field afterwards); and the history step below. Above 820 px it sets the two attributes and
  returns (no CSS reads them there, as today).
- **`setMobileView('inputs')`** with `openSection === null` shows the grid: there is no section to show. The hand-set
  attribute (`#workspace` `data-mobile-view="inputs"` written by a test) still shows the panel, because the CSS reads the
  attribute alone.
- **The start**: the dashboard, for a first visit and a returning one alike **[owner]** (today `:63` starts a first visit
  on Inputs). **Under the test global** (`globalThis.__testShowAllSections === true`) the start is today's rule instead: a
  first visit starts on the section screen (`data-mobile-view="inputs"`, every section displayed), a returning one on the
  dashboard, so `hadSavedState` is still imported **[call C21]**.
- **Buttons.** `#editInputsBtn` and `#changeAssumptionsBtn` show the grid **[call C5]**. A tile tap is this module's own
  `click` listener on `#categoryRail`: at 820 px and under, on a `button[data-cat]`,
  `setOpenSection(key, { openLone: true })` then `showPhoneScreen('section')`; it never closes **[call C19]**.
  `#gridBackBtn` goes to the dashboard, `#panelBackBtn` to the grid (`openSection` is kept **[call C7]**), `#panelResultsBtn`
  to the dashboard.
- **Focus.** Entering the grid focuses `#gridTitle`; entering a section focuses `#panelSectionTitle` (unless `revealField`
  is about to focus a field: it focuses last, so it wins); back to the grid focuses the tile of `openSection`; back to the
  dashboard focuses `#editInputsBtn`. All with `{ preventScroll: true }`.
- **The system back gesture [call, design 12.28].** The rules, which the test of check 4 pins:
  - A history state of this module is `{ fp: screen, depth, load }`: `depth` is the number of this module's entries under
    and including it (dashboard 0, so 1 or 2), `load` a token made once per page load (`history.state` survives a reload,
    `phoneScreen` does not). `wirePhoneInputs()` calls `history.replaceState({ fp: 'dashboard', depth: 0, load }, '')`, so
    the entry the page loaded on is the dashboard whatever it was before.
  - **Forward** (a real change of screen at 820 px and under, `push` true): to the grid from the dashboard,
    `pushState({ fp: 'grid', depth: 1, load }, '')`; to a section from the grid, `pushState({ fp: 'section', depth: 2, load }, '')`;
    to a section straight from the dashboard (a jump), `pushState({ fp: 'section', depth: 1, load }, '')`. No URL argument,
    so it works on `file://`.
  - **Back by a button or by code** (`#panelBackBtn`, `#gridBackBtn`, `#panelResultsBtn`, `setMobileView('dashboard')`,
    `switchToDashboardTab()`): show the target screen at once with `{ push: false }`, then trim the history: when
    `history.state` is this load's entry for the screen just left, call `history.go(-n)` with `n` the number of entries
    between it and the target (`#panelBackBtn`: 1 when `depth === 2`; when `depth === 1` there is no grid entry under it, so
    `history.replaceState({ fp: 'grid', depth: 1, load }, '')` instead; to the dashboard: `depth`). **Never call
    `history.go(0)`** (it reloads the page): when `n` is 0, or the state is not this load's entry for that screen, make no
    history call.
  - **`popstate`**: the target is `e.state.fp` when `e.state?.load` is this load's token, else `'dashboard'`; a `'section'`
    target with `openSection === null` becomes `'grid'`. It calls `showPhoneScreen(target, { push: false })`, which returns
    at once when the screen already matches (so a button's own `history.go` does not render twice). It does nothing above
    820 px, and nothing while a modal is showing (the wizard).
- **`syncEditInputsButton()`** sets `#editInputsBtn.hidden` to true when any of these holds: the review pill shows
  (`#reviewNav` not `hidden`); the keyboard is up (`--keyboard-inset` on the root is above 0, read from
  `document.documentElement.style`); the window is wider than 820 px. (Being on the dashboard is the CSS's condition, 1e.)
  Then it sets `--edit-inputs-h` on the root: the button's `offsetHeight` plus 14 px when it is displayed
  (`offsetParent !== null`), else `0px`. Callers: `showPhoneScreen`; `syncReviewNav()` in `estimate-review.js:84-96` (both
  branches); the two `visualViewport` listeners and the `resize` listener in `layout-listeners.js` (after
  `syncKeyboardInset`); `wirePhoneInputs()`.
- **`#mobileHeaderToggle`**'s block (`:65-91`) is deleted **[owner]**.

**Crossing 820 px** (`layout-listeners.js:22-35`, the `resize` listener). After the existing calls: `applySections()`, then,
if the width crossed 820 px since the last resize (keep the last `isPanelDocked()` in a local), going down calls
`showPhoneScreen('dashboard', { push: false })` **[call C6]** (skipped under the test global, C21: a script that loads at
1280 px and narrows to 390 px to act on a field keeps the inputs view it has today) and going up does nothing more (`applySections()` already shows
the panel on `openSection`, or closed). The rule of the design's 5.6 holds in both directions: above 820 px the rail is
always on screen, and at 820 px and under groups are only hidden on a section screen, whose header leads back to the grid.

---

## Part 7: layout metrics, sticky offsets, the transition

**`syncPanelMaxHeight()`** (`layout-metrics.js:34-46`).

- Before the panel's part, size the rail: above 820 px, `--rail-h` is `window.innerHeight` minus the larger of the rail's
  live top (`getBoundingClientRect().top`) and the top bar's height (`parseFloat` of `--topbar-h`, or the stuck `top` read
  as the function does for the panel at `:42`). At scroll 0 the disclaimer strip is above the top bar, so the rail is
  shorter and its bottom items are on screen before any scroll; once stuck it is the window less the top bar. This already
  runs on scroll, resize, the status bar's repaint and the transition's end (`layout-listeners.js`, `plan-status-bar.js:63`,
  `saved-plan.js:52`).
- The early return at `:36` becomes two guards: nothing at 820 px and under; the panel's part is skipped when the panel is
  not displayed (`panel.offsetParent === null`, the closed state), the rail's part is not.
- `--field-search-h` (`:41`) is no longer read by any rule (the pills' sticky rule and their scroll margin are gone): remove
  the measurement here and at `:97-104`, and the variable from the comments at `:31-33`.

**`syncPlanStatusOffsets()`** (`:68-105`). The tabs' term goes (`:70`, `:76-89`): `--mobile-sticky-h` is the status bar's
height alone. `--panel-title-h` (`:94-96`) is still measured, and at 820 px and under it is now a real height (the title is
shown), which the search bar's sticky `top` uses (Part 2). The comments at `:59-67` and `:77-93` are rewritten. The names
`--mobile-sticky-h` and `--plan-status-h` are kept: `#mainChartCard` and `.metrics` use the first for their scroll margins
(`:255`).

**The sticky stack, as it must measure.**

| Width | Element | Sticks at |
|---|---|---|
| Above 820 px | Top bar | `0` |
| | Rail | `var(--topbar-h)` |
| | Status bar (over the results only) | `var(--topbar-h)` |
| | Panel | `var(--topbar-h) + 22px` (`:92`) |
| | Panel title, inside the panel | `0` of the panel |
| | Search bar, inside the panel | `var(--panel-title-h)` of the panel |
| 820 px and under | Status bar | `0` (the top bar is `position:relative` there and scrolls away) |
| | Panel title (section screen) | `var(--mobile-sticky-h)` |
| | Search bar (section screen) | `var(--mobile-sticky-h) + var(--panel-title-h)` |

`syncStatusBarPlace()` (`plan-status-bar.js:12-21`) measures `.content`'s left against `<main>`'s left plus its padding, so
the wrapper and the rail (both outside `<main>`) do not change its arithmetic; with the panel closed `--status-left` is 0.
Its ResizeObserver on `.content` (`:81`) follows the open and close. Checked by test, not assumed.

**The transition and the redraw.** The `transitionend` listener (`layout-listeners.js:15-21`) is unchanged and now serves
the panel's open and close. **[call C11]** Add a `document` listener for `input-section-change` there: when the panel went
between closed and open (`detail.from === null` or `detail.to === null`), the window is wider than 820 px and the
workspace's computed `transition-duration` is `0s` (reduced motion), do what the `transitionend` branch does (`render()`,
`syncTopbarHeight()`, `syncPanelMaxHeight()`). A switch between two sections changes no width and redraws nothing. The
module's line-1 comment drops "sidebar".

**`input-gestures.js:21-44`** (the scroll compensation) needs no change: its two containers are still right (`.panel`'s own
scroll above 820 px, the page at 820 px and under), and the search box is not one of its control types. Checked by test.

---

## Part 8: a change in a section that is not on screen (`undo.js`)

**[proposal, design 5.4; wording call C9]** `showUndoToast(id, label)` (`undo.js:16-25`) gains a second sentence when the
entry changed fields the person cannot see.

- The entry keeps its `before` state (`edits.js:3`), but `history()` returns only `{ id, label, time }` (`edits.js:314-318`)
  and the record event only `{ kind, id, label, toast }` (`:74`); `tests/unit/shared/edits.test.js` asserts both shapes with
  strict equality, so neither is widened. Add one export to `src/shared/core/edits.js`:
  `export function entryBefore(id)`, which returns the `before` state of the undo entry with that id (the stored object:
  the caller must not write to it), or `null`. The event fires after the entry is pushed, so the listener at
  `undo.js:139-145` can call `entryBefore(ev.id)`. One Vitest case in `edits.test.js` (through `world()`): after an
  `applyEdit` that changes one key, `entryBefore(id)` strictly equals the state before it, and an unknown id gives `null`;
  raise that file's check count if it has one.
- Changed keys: the top-level keys whose JSON differs between `before` and `state`. A key maps to an element by
  `document.getElementById(key)`, or, for a list key, the list's container (`DYN[name].container`, which `undo.js` already
  uses at `:39`). **A key with no element of the same id is skipped**: `storedPlan` (the plan optimizer's plain Apply
  writes only that, `plan-optimizer.js:393-395`, so its toast gains nothing) and any field drawn as a button group. That
  limit is accepted; say it in the function's comment. `sectionOf(element)` (Part 3) gives the section.
- The sentence is added when the set of changed sections is not empty, has at most two members, `showAll` is false, and
  the sections are out of sight: above 820 px, none of them is `openSection`; at 820 px and under, `phoneScreen` is not
  `'section'` or none of them is `openSection`.
- Text: `` `${label}. Changed in ${names}. ` `` with `names` the section labels joined by " and " (`sectionLabel()`).
- A topbar undo or redo shows no toast and nothing else **[proposal, accepted in the design]**. `afterRestore()` (`:35-48`)
  is unchanged; the panel is never switched for the user.
- **[call C14]** Under the test global `showAll` is true, so no existing assertion on `#undoToastText` changes (five scripts
  read it).

---

## Part 9: example mode (`saved-plan.js:92-101`)

Typing in the search box must not end example mode **[call, design 12.27]**. Replace the two `{ once: true, capture: true }`
listeners with one named handler attached for `input` and `change` (capture kept):

- It returns at once when `e.target.closest('.panel-title, .field-search-wrap')` is not null.
- Otherwise it removes itself from both events and calls `dismissFirstRunBanner()`.

PR 3 adds the Layout list to the selector. Opening and closing sections fires neither event, so the example card stays up
while a person browses the rail.

---

## Part 10: the rail's tooltip (`rail-tooltip.js`, new) [proposal, design 5.2]

Line 1: `// The input rail's tooltip: a section's name and the state line of each of its groups`. One export,
`wireRailTooltip()`.

- Content, built when it is shown (never in a render): the section's label, then for each
  `#categoryFields > details.group[data-cat=key]` one line, the group's `.group-title` text and, when the group has one and
  it is not empty, its `.group-state` text ("Housing: own, mortgage to 2041"). Built with `textContent`, never `innerHTML`.
- Shown on `pointerenter` of a rail button when `e.pointerType` is not `'touch'`, and on `focusin` when the button matches
  `:focus-visible`; placed with `position:fixed` to the right of the item (left = the rail's right edge + 8 px, top = the
  item's top, clamped to the window's bottom). The button gets `aria-describedby="railTooltip"` while it shows.
- Hidden on `pointerleave`, `focusout`, a click on the rail, a window scroll, and Esc (a `keydown` listener that hides it
  and does nothing else: Esc never closes the panel **[proposal, design 5.3]**).
- Not shown at 820 px and under **[call C16]**.
- Never the native `title` on a rail button.

---

## Part 11: keyboard and ARIA, in one place

- The rail is `<nav aria-label="Input sections">` of real buttons: a **disclosure**, not a tab list (the panel can be
  closed). Each button: `aria-label` (its name), `aria-expanded`, `aria-controls="inputPanel"`. The open one also has the
  class `active` and the tint, so it does not rest on colour alone.
- Tab order is DOM order: the top bar, the rail's eleven buttons, then `<main>` (the status bar, the example card, the
  panel's header, the search box, the fields, the results). **No arrow-key movement and no Alt+number [call, design 12.26].**
- Enter or Space on a rail button opens its section and moves focus to `#panelSectionTitle`; on the open one it closes and
  focus stays on the button. A mouse click moves no focus.
- × closes and returns focus to the section's rail button.
- Ctrl+B / Cmd+B toggles the panel (Part 3); `title` on × names the shortcut.
- Esc: hides the tooltip only. It does not close the panel; in the search box it clears the query as today
  (`field-search.js:261-264`).
- The tooltip is `role="tooltip"`, tied by `aria-describedby`, shown on keyboard focus as well as hover.
- The phone: the same buttons as tiles (their `aria-expanded` is still set; harmless). `#gridBackBtn`
  `aria-label="Back to results"`, `#panelBackBtn` `aria-label="All sections"`; the focus moves of Part 6.
- Reduced motion: the grid transition is already off under `prefers-reduced-motion` (`styles.css:63`); the tooltip and the
  phone screens have no animation.

---

## Part 12: hooks and start-up

**`src/shared/ui/install-test-hooks.js`** (rule 3: hooks live here only):

```js
window.__test_revealField = (id) => revealField(id);
window.__test_openSection = (key) => { setOpenSection(key); if (!isPanelDocked()) setMobileView(key ? 'inputs' : 'dashboard'); };
window.__test_inputSection = () => ({ open: openSection, last: lastSection, showAll, phone: phoneScreen });
window.__test_phoneScreen = (screen) => showPhoneScreen(screen);   // [call C20]
```

**`main.js`, both countries.** Imports: drop `sidebar.js`; `wireCategoryRail` becomes `wireInputRail`; `wireMobileTabs`
becomes `wirePhoneInputs`; add `loadLayoutPrefs` and `wireRailTooltip`. Calls (US line numbers; Canada's are `:56`, `:93`,
`:95`, `:106`):

- `:70` `loadSidebarPreference()` becomes `loadLayoutPrefs()`.
- `:117` `wireSidebarCollapse()` is removed.
- `:119` `wireCategoryRail()` becomes `wireInputRail()`, followed by `wireRailTooltip()`. It stays before
  `wireLayoutListeners()`. The search's listener on the rail is a capture listener (Part 5), so it runs before the rail's
  own whatever the wiring order; `showAll` is set before any query can be typed.
- `:132` `wireMobileTabs()` becomes `wirePhoneInputs()`. It stays after `wireFirstRunBanner()` and after `wireInputRail()`
  (it reads `openSection`). Nothing calls `setMobileView` before it today (grep `main.js`: the callers are all event
  handlers), and as a plain function it is safe if something did.
- `syncPanelMaxHeight()` at `:139` now also sizes the rail; it runs after `syncTopbarHeight()` (`:138`), which it needs.

`tests/main_entry.js` checks the entry's shape (imports and one IIFE of calls): nothing else may be added to `main.js`.

---

## What depends on the old pill row

- **Layout metrics.** `fieldLandingTop()` reads `#categoryRail`'s bottom (`layout-metrics.js:54-55`): moved to the search
  bar (Part 5). `--field-search-h` existed for the pills alone: removed (Part 7).
- **Sticky offsets.** The pills' sticky rule (`styles.css:93`) and scroll margin (`:255`) go; `.mobile-tabs` leaves
  `--mobile-sticky-h`; `.panel-title` becomes a phone sticky header (Part 7's table).
- **Sticky traps.** The new `.app-body` wrapper is an ancestor of the rail, the status bar and the panel: it gets no
  `overflow`. `.panel` keeps `overflow-x:clip` at 820 px and under. Every sticky claim in this plan is verified with
  `page.mouse.wheel`, never `window.scrollTo()`.
- **Twelve root scripts set `data-mobile-view="inputs"` on `#workspace` by hand** at phone width to reach a field
  (`test_bond_net.js:126`, `test_bond_reserve.js:82,124,241,301`, `test_dynamic_lists.js:300`, `test_fed_rate_change.js:144`,
  `test_info_tips.js:25`, `test_loan_start_age.js:108`, `test_revolving_debt.js:116`, `test_ss_basis.js:134`,
  `test_ss_benefit_cut.js:163`, `test_ss_late_start.js:117`, `test_ss_survivor.js:231`, `test_withdrawal_timing.js:44`). They
  keep working without an edit because the panel's and the content's `display` still key on that attribute alone, the
  "Edit inputs" button's `display` keys on it too (so it cannot sit over a field and intercept a click), and under the
  preload every section is displayed.
- **Many more root scripts open at a phone width and act on a sidebar field without setting the attribute** (39 use a phone
  viewport; for example `test_ira_basis.js:10-21` waits for `#tradIraBasisPctA` to be visible at 390x844,
  `test_state_notes.js:10-16` selects `#stateTax`, `test_contribution_types.js:64-65` narrows to 390 px and unchecks
  `#singlePerson`), and others measure the page's overflow at 390 px for a sidebar feature (`test_income_streams.js:90-98`,
  `test_other_assets.js:346-349`, `test_children.js:113-115`, `test_loan_months.js:163`, `test_row_months.js:91`,
  `test_lump_income.js:71`, `test_self_employment.js:87`, and `tests/snapshot_ui.js:136-140`). They rely on today's rule
  that a first visit shows the inputs view. With the dashboard start and C6 they would time out, or silently measure the
  dashboard only. C21 keeps them as they are: under the show-all global the start and the resize follow today's rule.
- **Snapshots.** `tests/snapshot_ui.js:269` hashes `main.innerText`. The pills leave `<main>` (the rail is outside it, so
  its names are not in the text), the panel title changes from "Your assumptions" to the section's name and the × replaces
  the two collapse buttons' glyphs; at the 1280 px the text snapshot uses (`:115`) the tabs, "Change assumptions",
  "Edit inputs" and "Results" are `display:none` before and after. Its hidden list (`:78`) reads the `hidden`
  property and does not see sections. It sets the show-all global so the text keeps covering every section (design 9.2).
- **The review walk, the goal answers, the claiming and Roth links, the unusual list, search**: Part 5.
- **`tests/field_registry.js:20`** lists `fieldSearch` as UI-only: unchanged.
- **Docs and inventories** that name the removed things: "Docs" below.

---

## Tests

**The preload [call C13, design 9.2].** `tests/helpers/show-all-sections.js`: the shape of `tests/helpers/hold-guidance.js`
(wrap `launch`, `newContext` and `newPage` of the three browser types; `addInitScript('globalThis.__testShowAllSections = true;')`).

What the global does, in one place (production never sets it): every section's groups are displayed while the panel is
open; the toast adds no section sentence (C14); at 820 px and under a first visit starts on the inputs view and a resize
across 820 px does not switch to the dashboard (C21). Everything else is the real behaviour: the rail, the close button,
Ctrl+B, the saved key, "Edit inputs" and the grid all work under it. The real phone start, C6 and the filter are covered by
the two scripts that run without it.

- `tests/ui_scripts.js`: a `SHOW_ALL_OFF` set beside `HOLD_OFF` (`:19`), and the preload added at `:61` for every script not
  in it. `SHOW_ALL_OFF = { 'test_input_rail.js', 'test_phone_inputs.js' }`. The header comment (`:8-11`) gains the
  sentence. A single-script run (`node test_foo.js`) is not preloaded, as with the guidance hold: the two opt-out scripts
  therefore pass either way, and any other script run alone needs `node -r ./tests/helpers/show-all-sections.js test_foo.js`
  (say so in the header comment and in CLAUDE.md).
- `tests/snapshot_ui.js` requires the helper at its top.
- The Playwright scripts under `tests/` are started by `tests/npm_test.js` with plain `node`. Each one that performs a
  Playwright action on, or reads the visibility or `innerText` of, a sidebar element requires the helper at its top
  (`require('./helpers/show-all-sections')`). Candidates from a grep for actions and visibility reads (17 of the 72
  Playwright scripts, a loose grep): `bench_heavy`, `bench_input`, `child_dependents`, `cliff_plan`, `conversion_refine`,
  `deductions`, `dividend_income`, `golden`, `historical_bond_yield`, `historical_tax_indexing`, `irmaa_appeal`,
  `medical_inflation`, `oas_recovery`, `rmd_age`, `roth_early_access`, `snapshot_ui`, `survivor_symmetry`. The review of
  this plan found only five that act on or read the visibility of an element (`conversion_refine`, `deductions`,
  `oas_recovery`, `snapshot_ui`, `survivor_symmetry`); the rest only call `page.evaluate`, which needs nothing. Check each
  of the seventeen; a missed one shows in `npm test` as a 30 s action timeout. If
  `tests/helpers/page-pool.js` opens the pages for several of them, set the init script there once instead.

**New: `test_input_rail.js`** (root, both planners, above 820 px unless said; not preloaded with show-all). Each numbered
check is one `ok()` line or a small group:

1. A first visit (empty storage) at 1400x900: the panel is open on Profile; only Profile's groups are displayed;
   `button[data-cat="profile"]` has `aria-expanded="true"`; the header reads "Profile"; there is no `[data-cat="all"]`
   button, no `#sidebarCollapseBtn`, no `#searchCollapseBtn`, no `.mobile-tabs`.
2. The rail's buttons in order are the eleven keys with the eleven labels (`aria-label`), Scenarios last; each has a
   `<use>` whose `href` resolves to a `<symbol>` in the document.
3. Clicking Income shows exactly the Income groups (the `SECTIONS` table of `test_mobile_category_rail.js:245-264`, moved
   here: every section's group titles in DOM order, per planner) and `.content`'s left edge is at or right of the panel's
   right edge (docked, not covered).
4. The lone-group rule (today's check 8): Strategy, Survivor and Markets each open their one closed group on a rail click; a
   click on Income leaves each of its groups as it was; no group's open state is written to storage.
5. Close and reopen: a second click on the open item closes the panel (`#workspace.panel-closed`, the panel not displayed,
   `.content`'s left equals `<main>`'s content-box left, no item `aria-expanded="true"`); × does the same; a click in the
   results and Esc do not close it; Ctrl+B closes and Ctrl+B reopens the same section; Ctrl+B does nothing while the wizard
   is open.
6. Focus: Enter on a rail button focuses `#panelSectionTitle`; × returns focus to that section's rail button.
7. After a close and after an open, once the transition has ended (`page.waitForFunction` on the workspace's column, no
   fixed wait), the main chart's canvas width matches its wrap's width (the redraw happened). The same with
   `page.emulateMedia({ reducedMotion: 'reduce' })` (C11).
8. The colours: in the light and the dark theme, the computed background of the rail, the colour of an idle and of the open
   item equal the design's table (or the lightened idle grey, with its measured ratio at least 4.5:1 asserted by a small
   contrast function in the script).
9. The tooltip: hovering Housing shows `#railTooltip` with "Housing" and the Housing group's state line, and the button has
   `aria-describedby`; moving away hides it; keyboard focus (Tab) shows it; Esc hides it and the panel stays open; no rail
   button has a `title`.
10. Memory: open Benefits, reload: Benefits is open. Close, reload: closed, and Ctrl+B opens Benefits. The value under
    `storageKey + '.layout'` parses to `{ v: 1, section, last }`. The planner's autosave key holds no section, and
    `__test_undoHistory()` is unchanged by opening and closing sections. With `.layout` set to `not json`, the page loads on
    Profile with no page error.
11. The legacy key: with only `fireCouplePlanner.sidebarCollapsed.v1 = '1'` in storage, the panel starts closed and the
    legacy key is still there after the first rail click.
12. **The jump walk** (the design's risk 1). Open Scenarios first, then for each row assert the field is displayed, inside
    the panel's visible box, focused, and that its section's rail button is `aria-expanded="true"`: a guidance-list row
    (`#guidanceList [data-field]`, after ending example mode with one edit through `__test_editState`, since the guidance
    card is hidden while the example card shows, then `__test_flushRender()` and `__test_flushGuidance()`); `#reviewNavNext` to the next
    field; a goal answer's `field:` link (`#goalAnswers`); an unusual-assumption link (`.unusual-jump`, after setting one
    unusual value through `__test_editState`) and the unusual toast's button; a search result picked from the dropdown; US
    only, the claiming card's basis link (`claiming-card.js:407`) and a Roth link (`[data-reveal-field]`);
    `__test_revealField` on a field under Spending changes (inside `#spendingTierFields`, after adding a tier), which lands
    only if both ancestor groups open. Reopen Scenarios between rows. Then once more with the panel **closed** before the
    jump.
13. Search: with Housing open, typing `income` shows matches from other sections in the panel and the dropdown; the first
    match is scrolled into the panel's box while `window.scrollY` is unchanged; clearing the query shows Housing's groups
    again; with a query typed, a click on the Markets rail item clears the box, shows Markets and leaves its one group
    open (the capture-order rule of Part 5); with a query typed, a click on the open item clears the box and the panel
    stays open; picking a result keeps the query and opens the field's section; with a query that hides it,
    `__test_revealField` on another field clears the box and lands the field.
14. Example mode: on a first visit, typing in the search box, opening and closing sections and Ctrl+B leave
    `#firstRunBanner` visible and write nothing under the autosave key; then editing a plan field hides the banner. Reset
    with the panel open on another section (the design's risk 6): the example card is back, the panel still shows that
    section, and nothing is under the autosave key.
15. The toast: with Profile open, the US claiming card's Apply (`claiming-card.js:322-327`, which writes `ssStartAgeA/B`, in
    Benefits) shows a toast ending "Changed in Benefits."; the same Apply with Benefits open shows the label alone. Canada:
    keep a move (`__test_tryMove`, `__test_keepMove`, `move-preview.js:35`) and assert the sentence names the section of the
    field the move changed (read with `closest` in the page), and is absent with that section open. A Reset's toast (many
    sections) has no second sentence.
16. Sticky, by wheel (`page.mouse.wheel`, never `scrollTo`), with the panel open and again closed: after wheeling down
    1,500 px the rail's top equals the top bar's bottom and stays there over two more wheel steps; the panel's top is
    stable over the same steps; the rail's bottom is at the window's bottom (within 1 px) at scroll 0 and when stuck.
17. Fit: at 1351x640 every rail button's box is inside the window at scroll 0 and each `.rail-name` is displayed; at
    1351x560 every button is inside the window and no `.rail-name` is displayed.
18. The tiles' switch: at layout widths 1351 and 1425 px (a classic 15 px scrollbar is not in a headless viewport, so set
    the viewport to the layout width), `.metrics-primary` has the class `two-col` at 1351 and not at 1425, with the panel
    open. With the panel closed at 1351 it is one row.
19. The status bar follows the results: wheel until it shows, then its left and right equal `.content`'s, with the panel
    open and closed (moved from `test_first_screen.js:106-113`).
20. The scroll compensation (`input-gestures.js:21-44`): in the docked panel, ticking a checkbox that adds fields above or
    around it (`#singlePerson`) leaves the checkbox's top within 1 px, and `window.scrollY` unchanged.
21. US: "Two single filers" is on one line with Profile open (today's check 9 of `test_mobile_category_rail.js`).
22. No horizontal overflow at 1280x900 and 821x900, panel open and closed. No page errors.

**New: `test_phone_inputs.js`** (root, both planners, 390x844, not preloaded with show-all):

1. A first visit lands on the dashboard: `data-mobile-view="dashboard"`, `#firstRunBanner` and the tiles visible,
   `#editInputsBtn` visible at the bottom edge, no rail on screen.
2. "Edit inputs" shows the grid: eleven tiles in four columns (four distinct `left` values; rows of 4, 4 and 3), each name
   visible, `<main>` not displayed, the header "Edit inputs" focused; after opening Spending and going back, the Spending
   tile's computed background and colour equal another tile's (no tile is marked). `#changeAssumptionsBtn` opens the grid
   too.
3. A tile shows its section: only that section's groups, the header with the back arrow, the name and "Results", the
   search box under it, `#editInputsBtn` not displayed, the status bar visible.
4. The back path, by buttons and by `page.goBack()`: section to grid to dashboard each way; "Results" goes from a section
   to the dashboard and one more `goBack()` does not return to the section. With the wizard open, `goBack()` changes no
   screen. A review walk of three "Next" steps across sections, then `goBack()` once: the dashboard (the walk added one
   entry, not three). A reload on a section screen, then "Edit inputs", then the grid's back arrow: the dashboard, and it
   stays there. The wizard's Done on the dashboard does not reload the page (a marker set on `window` before it survives).
   From a section screen, a tap on the status bar lands on the dashboard **with the tiles in view** (their top inside the
   window), and a goal answer's `card:` link lands its card in view: the screen change is synchronous.
5. Sticky, by wheel on a long section (Spending): after wheeling, the status bar's top is 0, the section header's top
   equals the status bar's bottom, the search bar's top equals the header's bottom, over two more wheel steps.
6. `__test_revealField` from the dashboard shows the field's section screen with the field in view and focused; the plan
   status bar's tap returns to the dashboard.
7. The bottom edge (the design's risk 10): with `#editInputsBtn` showing, show each of `#undoToast` (an edit with
   `toast: true`) and `#unusualToast` and assert its rectangle does not intersect the button's; start the review walk and
   assert the button is hidden while `#reviewNav` shows and back when the walk is closed; fake the keyboard (define
   `visualViewport.height` 300 px smaller and dispatch `resize` on `visualViewport`) and assert the button is hidden, then
   shown again when restored.
8. The scroll compensation on a section screen: ticking `#singlePerson` leaves the checkbox's top within 1 px (the page
   scrolls, not the panel). And the last card clears the button: wheel to the page's end; the bottom of the last element of `.content` is at or above
   the button's top.
9. Crossing 820 px (this script runs without the global, so C6 applies): on the Spending section screen, widen to
   1400x900: the panel is docked on Spending and the rail shows it open. Narrow back to 390x844: the dashboard, with
   `#editInputsBtn` visible; "Edit inputs" then Spending shows it
   again. From desktop with the panel closed, narrow: the dashboard; no state leaves groups hidden without a control on
   screen (assert on each screen that either every group of the open section is displayed or the panel is not).
10. No horizontal overflow (`scrollWidth > clientWidth` is false) on the dashboard, the grid and each of the eleven section
    screens. No page errors.

**`test_mobile_category_rail.js`: deleted.** Its checks go where they now belong: 1, 2, 4, 13 to `test_phone_inputs.js`
(2, 3, 10); 3 and 5 are gone with "All" and the scroll-to-rail; 6, 8, 10, 11, 12 to `test_input_rail.js` (1 to 4); 7 to
`test_phone_inputs.js` (9); 9 (the US filing choice on one line at desktop and 390 px) to `test_input_rail.js` as an extra
check, with Profile open.

**Root scripts updated** (run under the show-all preload, so their fills need nothing):

| Script | Change |
|---|---|
| `test_spending_and_fi_widgets.js:111-131` | The `data-cat` attribute checks (`:111-116`) stay. The pill clicks (`:117-131`) cannot filter under show-all and `[data-cat="all"]` is gone: delete them; the same three assertions (Spending does not show the pre-retirement healthcare group, Benefits shows it and not One-time expenses, Income) are already covered by the `SECTIONS` table in `test_input_rail.js` check 3. `healthGroupUS` (`:273` on) is unchanged. |
| `test_collapsible_banners.js:79-102` | The "search bar and category pills" block is deleted (the buttons are gone). Keep the 390 px overflow assertion on the dashboard: `:93-95` (the two tab clicks) become `__test_phoneScreen('dashboard')`. The banners' own checks are unchanged. |
| `test_first_screen.js:70-97` | "sidebar top lines up with the content column" and the stuck checks read `.panel`: still true with the panel open on Profile; run and keep. `:106-113` (the collapse click) moves to `test_input_rail.js` check 19 and is deleted here. `:167-175` (390 px): the example card is visible on either view, so the message drops "on the Inputs tab"; the `#mobileTabDashboard` click (`:171`) becomes `__test_phoneScreen('dashboard')`. |
| `test_cash_flow_chart.js:55,204,377,398`, `test_conversion_schedule.js:347`, `test_guidance.js:357`, `test_guidance_answers.js:362`, `test_sankey.js:209` | Each `#mobileTabDashboard` click becomes `page.evaluate(() => window.__test_phoneScreen('dashboard'))` (not deleted: under the global a first visit still starts on the inputs view, C21; the two guidance scripts are in `HOLD_OFF` but not in `SHOW_ALL_OFF`, so the same holds for them). `test_cash_flow_chart.js:398` tests the tab's visibility first: call the hook when the viewport is 820 px or narrower. |
| `test_guidance_answers.js:368` | "the spend link opens the inputs view" still holds (`data-mobile-view` is `inputs` on a section screen); add that the field's section is the open one. |
| `test_guidance.js:292-302` | Reads `dataset.mobileView` before and after a chip: unchanged. |
| `test_wizard_accounts.js:63,153` | `:63` unchanged (Done lands on the dashboard). `:153` (`#mobileTabInputs` click) becomes `__test_phoneScreen('section')`. |
| `test_dynamic_lists.js:145-149`, `test_info_tips.js:116-134` | Fill `#fieldSearch`: the box is in the open panel, so they work as they are; run them. `test_info_tips.js` counts matches for "income" and "guardrails": unchanged, the search still covers every section. |
| The five scripts that read `#undoToastText` | Unchanged under show-all (C14); run them. |
| The scripts that press Tab (`test_dynamic_lists.js`, `test_market_scenario.js`, `test_spending_and_fi_widgets.js`, `test_undo_history.js`) | Run them: the rail's eleven buttons are before `<main>` in the Tab order, and the tabs and the pills are gone from it. Update a count only where a script encodes one. |

Then the full `npm run test:ui`: any other script that fails with a 30 s timeout is acting on something that is no longer
displayed; fix the script, do not add it to `SHOW_ALL_OFF`.

**Snapshots.** `npm run snapshot:update` once, after everything else passes: an intended change (the pills and tabs out of
`main`'s text, the panel header, "Edit inputs"). `git diff --stat` must show `tests/snapshots/ui_us.json` and
`ui_canada.json` only; `tests/snapshots/us.json` and `canada.json` (the engine) byte-identical. Say so in the commit.

**Vitest**: the one case for `entryBefore` (Part 8); nothing else under `core/` is touched. Run
`npx vitest run tests/unit/shared/edits.test.js` alone and with `--sequence.shuffle`. `npm run analyze` after the module
changes (three added, one deleted, exports changed in four more, `edits.js` among them): `npm test` fails while the module
map is stale.

---

## Docs (same PR)

- `README.md`, line 166 ("a mobile layout with Inputs and Dashboard tabs": the "Edit inputs" button and the section grid),
  and the "Ease of use" list (about line 142): the pills sentence, the sentence about the search bar and the pills
  folding away, and any sentence about collapsing the sidebar or the phone's Inputs / Dashboard tabs are rewritten for the
  rail, the docked panel (close with × or the open item, Ctrl+B, remembered), and the phone's "Edit inputs" grid. The
  sentence "A category pill that holds a single section opens it" becomes the same rule for a rail item.
- `docs/architecture/inputs-and-ui.md`: rewrite "The category rail" (`:656` on) as the input rail (the state model, the
  three values, `applySections()`, the saved key and the legacy read, Ctrl+B, the tooltip, the reveal helper and its
  callers, the show-all test global); the panel sizing paragraph (`:648-653`: the rail's height, `fieldLandingTop`); the
  collapse paragraph (`:688-697`: the search and sidebar collapse are gone, the banners' part stays); the phone lines
  (`:623`, `:625`: the tabs are gone, the three screens, the history path, the bottom-edge rules); `:737` and `:797` (the
  wizard's Done, `revealField`'s new home); the mobile layout paragraph (`:565-568`, the "Dashboard tab"); the undo toast's
  second sentence and `entryBefore` under "Undo history"; the example-mode listener's target check.
- `docs/architecture/cliff-plan.md:187` names `revealField('rothConvEnabled')`: check the module it names beside it.
- `docs/architecture/module-system.md`: the render cycle's member list and counts (`:127-134`: `inputs/reveal-field.js`
  joins; recount from `node tests/ui_cycles.js`), the module-name list at `:94` (`sidebar.js`), the UI-binding example at
  `:150` (`sidebarCollapsed`), the `layout/` line (`:224`: "sidebar" becomes the layout preferences).
- `docs/architecture/test-inventory.md`: entries for `test_input_rail.js`, `test_phone_inputs.js` and
  `tests/helpers/show-all-sections.js`; `test_mobile_category_rail.js`'s entry removed (`:757-760`); `:433` (the collapsible
  banners' "the search and pills hide"), `:802` and `:820` reworded; the `SHOW_ALL_OFF` list beside the `HOLD_OFF` note.
- `docs/architecture/overview-diagrams.md`: check the start-up and "one input change" diagrams for the sidebar, the pills or
  the tabs by name and bring them up to date.
- `docs/reference.md` **[call, owner-approved]**: a new dated section at the end: the wrapper, the state model, the saved
  key and the legacy read, the reveal helper and the fault it fixes in the unusual-assumption link, the phone's screens and
  history path, the bottom-edge rules, the reduced-motion redraw, the example-mode fix, the show-all test global and why
  `snapshot_ui.js` sets it, the measured figures (the rail's fit at 640 and 560 px, the tiles' switch at 1351 and 1425 px,
  the contrast ratios), and every [call] of this plan as built.
- `CLAUDE.md`, "Inputs" invariants, one line: a field outside the open section is not displayed, so a Playwright action on
  it waits 30 s; root scripts run with every section shown (`tests/helpers/show-all-sections.js`, preloaded by
  `tests/ui_scripts.js` except its `SHOW_ALL_OFF` scripts; a single-script run needs `node -r`), a `tests/` Playwright
  script requires the helper, and a jump to a field goes through `revealField()` (`src/shared/ui/inputs/reveal-field.js`),
  never its own copy. Also the "Commands" note on `node test_foo.js`, and testing-checklist item 3: a 390x844 check of a
  sidebar field needs that field's section screen showing (under the preload a first visit shows the inputs view; without
  it, `__test_openSection(key)` first), or it measures the dashboard only.
- `docs/superpowers/plans/2026-12-19-input-rail.md`: one line under PR 2 pointing at this file.
- `docs/superpowers/inventory/module-map.md` and `closure-*.md`: by `npm run analyze`.

## Version badges

`src/us/index.html:17` V256 to **V257**; `src/canada/index.html:17` V121 to **V122**. Check both lines first: if `main` has
moved, take the next free number.

## Build order

One branch, one PR **[owner: no release has the rail without the phone]**; six commits, each leaving `npm test` green. The
first two are complete on today's pill row, so they can be reviewed alone.

1. **The reveal helper on the pill row.** `reveal-field.js` and every jump site of Part 5, in its pill-row form: this step
   adds `sectionOf(el)` to the old `category-rail.js`; the helper's step 3 is `setActiveCategory(sectionOf(el))` when the
   filter is not `'all'` and hides the field (in place of the reset to `'all'`), its step 7 is the plain
   `requestAnimationFrame` (there is no closed panel yet), and `field-search.js` keeps its own `'all'` reset while a query
   is typed. `openSection`, `setOpenSection` and `showAll` arrive in step 3, which rewrites those two lines.
   `__test_revealField`. The jump walk of `test_input_rail.js` (check 12) is written now, against the pills.
2. **Example mode** (Part 9), with check 14.
3. **The desktop rail and panel**: Parts 1 to 4, 7, 10, 11 and the desktop half of 12, with the phone left as the smallest
   thing that works (the grid CSS and `wirePhoneInputs()` may land here too if splitting them costs more than it saves);
   the preload and its consumers; `test_input_rail.js` complete.
4. **The phone**: Part 6 and the phone CSS; `test_phone_inputs.js`; `test_mobile_category_rail.js` deleted.
5. **The toast** (Part 8): `entryBefore` and its Vitest case, then `undo.js`, with check 15.
6. **The sweep**: the root scripts of the table, `npm run test:ui` until green, `npm run analyze`,
   `npm run snapshot:update`, the docs, the badges.

Commits 3 and 4 may not be merged or released apart. If commit 3 cannot be made to pass without the phone, fold 4 into it.

## Verification

1. `npm run build`, then `node test_input_rail.js` and `node test_phone_inputs.js` (single scripts read `dist/`).
2. `npm test` (builds; the guards, among them `ui_cycles`, `closure_names`, `main_entry`, `module_map`, `doc_paths`,
   `state_writes`; Vitest; golden; `snapshot_ui` against the updated UI baselines). The engine snapshots must not move.
3. `npm run test:ui`: all root scripts (59 after one deletion and two additions makes 61; check the count), no script in
   `SHOW_ALL_OFF` beyond the two, and the state-writes report says "none" (opening a section writes no state).
4. **Mobile width**, both planners at 390x844, on the dashboard, the grid and each of the eleven section screens:
   `document.documentElement.scrollWidth > document.documentElement.clientWidth` is `false` (`test_phone_inputs.js` check 10).
5. **Sticky, by a real wheel gesture** (`page.mouse.wheel`), never `window.scrollTo()`: the rail and the panel above 820 px
   (`test_input_rail.js` check 16), the status bar over the results (check 19), and the phone's stack of status bar, section
   header and search bar (`test_phone_inputs.js` check 5). Also once by hand in a real browser window, since a headless
   wheel does not show a visual glitch.
6. **Measurements to record in the PR and in `docs/reference.md`**: at layout widths 1265, 1351 and 1425 px, the width of
   `.metrics-primary` and whether it is one row, with the panel open and closed, beside the same figures from `main`
   (the design's table in 5.3); the rail's item positions at viewport heights 640, 600 and 560 px; the two contrast ratios.
7. **Toggles change the output** (CLAUDE.md checklist item 4): opening a section changes which groups are displayed and the
   width of `.content`, asserted on the DOM, not on `aria-expanded` alone (checks 3 and 5).
8. By eye, both planners, light and dark, at 1280x900, 1366x768 (a real window, with its scrollbar), 1440x900 and 390x844:
   the icons at 20 px, the open item, the tooltip, the panel's header, opening and closing while scrolled (the reader's
   place in the results should not jump), the grid, a section screen, the fixed button with a toast above it. Screenshots of
   the rail in both themes and of the three phone screens go to the owner and in the PR.
9. Print preview and a CSV export of one plan, before and after: unchanged (the wrapper is inside `.app`, which print
   hides; neither reads the layout).
10. A plan saved on `main` (V256) loads in the new build on Profile with the panel open; one whose browser had the sidebar
    collapsed loads with the panel closed.

## Out of scope

- **PR 3**: the result-card registry, the tool shelf, hide, pin, stepped sizes, the Layout item on the rail and its list,
  "Reset layout", the Layout list's exclusion from the example-mode listener, the `cards` member of the `.layout` key.
- **PR 4**: dragging cards, resizing by dragging, expanding a card in place (C5 of the brainstorm).
- A resizable panel edge; an overlay panel for narrow desktop windows (821 to 1100 px docks at 340 px).
- Search changes beyond the move: keywords, a palette, recent fields.
- Marks on the rail icons, an impact readout in the panel, "was" lines, a basic / all split inside a section.
- Arrow-key movement along the rail and Alt+number shortcuts.
- A "Show" link in the toast, and any notice for a topbar undo or redo that changes a closed section.
- The phone's top bar (what is left of M1 in `docs/superpowers/specs/2026-12-18-ui-brainstorm.md`).
- Any group title, field, default or engine change.
