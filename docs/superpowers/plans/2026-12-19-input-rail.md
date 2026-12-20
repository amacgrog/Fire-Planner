# Plan: the input rail series, and PR 1 in full (sections regrouped and renamed)

Date: 2026-12-19 (revised the same day after the owner's decisions and two reviews). Design:
`docs/superpowers/specs/2026-12-19-input-rail-design.md` (the decisions and their marks, the section mapping tables, the
risks). Four PRs against `main`, each shippable alone. Badges today: US V255, Canada V120 (`src/us/index.html:17`,
`src/canada/index.html:17`). Both planners in every PR: the code and the partials are shared, the shells change only where
noted. Each PR takes the next free badge number at build time; the numbers below assume nothing else merges in between.
File and line references are to the sources at V255 / V120.

The marks are the design's: **[owner]** fixed by the owner, **[call, owner-approved]** a call the owner accepted,
**[proposal]** not yet confirmed, **[call]** not yet seen by the owner.

## The series

**PR 1: sections regrouped and renamed on today's pill row (US V256, Canada V121).** The `data-cat` keys of the groups, the
labels and order of the pills in `#categoryRail`, two groups moved in the markup (Children first in Profile; the
pre-retirement healthcare group after the pensions group) **[call, owner-approved]**, and the wizard's sentence that still
says "Other items". The "All" pill stays and every jump still resets to it. Files: `src/shared/partials/fieldSearch.html`,
`ltcEnabled.html`, `spendingTiersGroup.html`, two new partials (`childrenGroup.html`, `survivorGroup.html`), both shells,
comments in `src/shared/ui/inputs/category-rail.js` and `src/shared/styles/styles.css`. Tests:
`test_mobile_category_rail.js` and `test_spending_and_fi_widgets.js` updated, the UI snapshot baselines updated. Docs: README,
`docs/architecture/inputs-and-ui.md`, `lists.md`, `us-health.md`, `test-inventory.md`, `docs/reference.md`. Full plan below.

**PR 2: the rail and the docked panel, desktop and phone together (US V257, Canada V122) [owner].** One PR, so that no
release has the rail on desktop and the old tabs and pills on the phone. **Its full plan is
`docs/superpowers/plans/2026-12-19-input-rail-pr2.md`**; the outline below is the summary it was written from.

*Desktop, above 820 px.* `#categoryRail` moves out of `.panel-body` into a new wrapper inside `.app`, after the top bar,
whose children are the rail and `<main>` (both shells; the nav and the SVG symbols in a shared partial). The rail is flush
left, starts at the top bar's bottom edge and is sticky at `top:var(--topbar-h)`; `<main>` keeps its padding
(`styles.css:12`) to its right, with the status bar and the first-run card inside it as today
(`src/us/index.html:22-34`); `.panel` stays the first column of `.workspace` with today's sticky offset (`styles.css:14`)
and becomes the docked panel (header: section name, ×, the search box; `#sidebarCollapseBtn` and `#searchCollapseBtn`
removed). The wrapper and the rail are inside `.app`, which the print rule hides (`styles.css:275`). Rail items are 38 px
(10 px names) so the twelve items of PR 3 fit a 600 px viewport (476 px of the 493 px under the 27 px disclaimer and the
80 px top bar); under 600 px of viewport height the names are dropped **[owner]**. The panel is about
`clamp(340px, 25vw, 400px)`, checked against the tiles' 860 px switch (`src/shared/ui/results/headline-tiles.js:17`) at
window widths less the 15 px scrollbar: at a 1366 px window the tiles are 2x2 today and stay 2x2; the panel must not move
the window width at which they become one row (about 1,376 px today). The workspace grid gets the panel's open and closed
widths and keeps the `transitionend` redraw. `setActiveCategory()` gains the closed state (`null`) and loses "All" as a
button (it stays as the internal state a search query uses). A custom tooltip (one shared `role="tooltip"` element, shown
on hover and on keyboard focus, never the native `title`) carries the section name and its groups' state lines;
`aria-expanded` / `aria-controls`, focus moves, Ctrl+B.

*The reveal helper and every site that shows or changes a field out of sight* (the design's table in 5.4). A new reveal
module holds the one `revealField(idOrElement)`, which opens the field's section and **every** ancestor group
(`estimate-review.js:30-31` opens only the nearest, `field-search.js:77-81` all of them). It replaces
`jumpToSearchField()` (`field-search.js:72`), `jumpToUnusualField()` (`src/shared/ui/results/unusual-warnings.js:31`) and
the `revealField()` of `estimate-review.js:21`; its other callers (`src/shared/ui/results/guidance-answers.js`,
`src/us/ui/results/claiming-card.js`, `src/us/ui/results/roth-optimizer-controls.js`) import it from there. Also handled:
the search's first-match scroll (`field-search.js:250`: kept, checked that it scrolls the panel and not the page);
`#changeAssumptionsBtn` (`src/shared/ui/results/plan-status-bar.js:105-108`: opens the grid on the phone, the panel on
desktop); the resize listener (`src/shared/ui/layout/layout-listeners.js:34`: reapplies the open section across 820 px,
and its stale comment at `:28-33` is rewritten); undo and redo (`afterRestore()`, `src/shared/ui/plans/undo.js:35-47`) and
the `toast: true` edits such as plan Apply and claiming Apply, which can change a field in a closed section: the panel is
not switched, the toast names the section, and a topbar undo shows nothing extra **[proposal]**.

*Search and example mode.* The search box moves into the panel header. `wireFirstRunBanner()`
(`src/shared/ui/plans/saved-plan.js:92-101`) has `input` and `change` listeners on `.panel`, each
`{ once: true, capture: true }`: they get a target check that ignores the search box, and `once` is replaced by removing
both listeners on the first event from a plan field (a `once` listener would be spent on a search keystroke). The
scroll-compensation listener (`src/shared/ui/inputs/input-gestures.js:21-27`) is checked against the docked panel and the
phone's section screen, since it adjusts `panel.scrollTop` or the page's scroll.

*Phone, 820 px and under.* `.mobile-tabs`, `#mobileHeaderToggle` and the pill row are removed; a fixed "Edit inputs" button
on the dashboard opens the section grid (the rail's buttons laid out as a four-column grid, the same `#categoryRail`
element or a second view of the same list, settled in this PR's plan); a tap fills the screen with the section (header:
back arrow to the grid, section name, "Results"); `history.pushState` for the back gesture; the status bar stays stuck
above the section. `setMobileView()` and `data-mobile-view` stay as the internal switch
(`src/shared/ui/layout/mobile-view.js`); a first visit lands on the dashboard. The fixed button shows on the dashboard
only, is hidden while `.review-nav` shows (`styles.css:107`, `:255`) and while `--keyboard-inset` is above zero
(`src/shared/ui/layout/layout-metrics.js:15-20`), and raises `.undo-toast` and `#unusualToast` (`styles.css:251-252`) by
its height **[proposal]**. `syncPlanStatusOffsets()` (`layout-metrics.js:69-104`) measures `.mobile-tabs`, `.panel-title`
and `.field-search-wrap`: the tabs' term goes, and the other two are re-measured for the section screen's header and the
search under it. This takes the place of the "phone top bar" PR that was next in the earlier UI series
(`docs/superpowers/specs/2026-12-18-ui-brainstorm.md`, M1 and M2); what is left of M1 (the wrapping top bar) is decided in
this PR's plan.

*Storage.* A layout-preferences module in `src/shared/ui/layout/` stores the open section under
`storageKey + '.layout'`; `src/shared/ui/layout/sidebar.js` is reduced or removed. The old `sidebarCollapsed.v1` key has no
country in its name (`sidebar.js:23`, `:52`), so each planner reads it once on its first load without a `.layout` key
(`'1'` starts the panel closed) and neither deletes it. `fieldLandingTop()` reads the panel header instead of the pills;
`syncPanelMaxHeight()` also sizes the rail.

*Hooks* in `src/shared/ui/install-test-hooks.js`: `__test_revealField(id)`, `__test_openSection(key | null)`,
`__test_inputSection()`.

*Tests.* A new root `test_input_rail.js` (both planners): first visit opens Profile; a click opens one section and narrows
`.content` without covering it; the open item's colour in both themes; click again and × close, a click in the results does
not, Esc does not, Ctrl+B toggles; the tooltip shows on hover and on keyboard focus; the choice survives a reload, nothing
reaches the planner's autosave key or the undo history; every row of the design's 5.4 table lands its field with another
section open (review walk, goal-answer link, unusual-assumption link, search result, US claiming and Roth links,
`#changeAssumptionsBtn`), one of them a nested field under Spending changes; an Apply that changes a field in a closed
section names the section in its toast; the rail and the panel stay stuck under `page.mouse.wheel`; every rail item on
screen at scroll 0 at 1351x640 with names and at 1351x560 without; the tiles' row at 1351 and 1425 px of layout width has
the same one-row or 2x2 state with the panel open as the old sidebar gave; typing in the search box leaves the example
card up and writes no autosave. A phone script (`test_mobile_category_rail.js` rewritten for the grid, or replaced by a
`test_phone_inputs.js`): the grid, a section screen, the back path, the resize across 820 px (today's check at
`test_mobile_category_rail.js:127-134`, rewritten); at 390x844, "Edit inputs" overlaps neither the review pill, the undo
toast nor the unusual toast, and hides while a dashboard field has the keyboard; sticky checks with a wheel gesture;
overflow at 390x844 on the dashboard, the grid and a section. The eight root scripts that click `#mobileTabInputs` /
`#mobileTabDashboard` (`test_cash_flow_chart.js`, `test_collapsible_banners.js`, `test_conversion_schedule.js`,
`test_first_screen.js`, `test_guidance.js`, `test_guidance_answers.js`, `test_sankey.js`, `test_wizard_accounts.js`) move
to the new controls or to a hook. A preload beside `tests/helpers/hold-guidance.js` sets a test-only global that shows
every section, for every root script except an opt-out list (`test_input_rail.js`, the phone script, ...); the Playwright
scripts under `tests/` that fill sidebar fields set it themselves. **`tests/snapshot_ui.js` sets it too**: its text is
`main.innerText` (`:269`), which leaves out anything under `display:none`, so without the global the baselines would cover
the open section's text only (its hidden list, `:78`, reads the `hidden` property and does not see sections either way).
`test_collapsible_banners.js` and `test_first_screen.js` lose their collapse-button checks or move them to the panel's
close. `npm run analyze`; `npm run snapshot:update` (intended, said in the commit).

*Docs.* README (the search and pills fold-away sentence at about line 142 goes here, with the rail and the phone),
`inputs-and-ui.md` (the sidebar, category rail, collapse and mobile sections rewritten; the test-hook and
layout-preference notes), `module-system.md` if a module is added to `layout/`, `test-inventory.md`, `docs/reference.md`,
CLAUDE.md (the "Inputs" invariants gain one line: a test that fills a field outside the open section reveals it first or
runs with every section shown).

Its own plan is written and reviewed before it is built; most of its time goes to the jump sites, the phone and the test
scripts. It is the largest PR of the series: its plan may build it as stacked branches, as long as one PR merges. Open
questions for that plan: none left. Decided 2026-12-19: the search row stays; the phone's tabs go and a first visit
lands on the dashboard; icons: a knight for Strategy, two people with one faded for Survivor (drawn in the design's
section 11).

**PR 3: result cards (split into 3a, US V258 / Canada V123, and 3b, US V259 / Canada V124; both built 2026-12-20) [proposal].** A card registry (stable ids, the
timeline table's card in `src/shared/partials/sankeyCard.html` gets one; per-country lists), the card layout in the
layout-preferences store of PR 2; the tool shelf (closed analysis `<details>` cards as compact tiles in a wrapping row, CSS
on the closed state plus a state line per card); hide (its own class, never the `hidden` attribute; a link to a hidden card
shows it; methodology cannot be hidden); pin to top (a real DOM move under the tiles); stepped sizes (`data-size`: Full /
Half width when the results column is at least about 1,100 px, three chart heights); a Layout item at the bottom of the
rail, beside Scenarios, that lists every card with show / hide, pin, up / down and size, and "Reset layout" (one more tile
in the phone's grid). The Layout list's controls are inside `.panel`, so they join the search box on the example-mode
listener's exclusion list (`saved-plan.js:92-101`) and are checked against the scroll-compensation listener
(`input-gestures.js:21-27`), which acts on any checkbox in `.panel`. Files: the card partials and both shells (ids, the pin
and size controls), `styles.css`, a new module or two under `src/shared/ui/results/` or `layout/`, the two `render.js`
(`renderOpenCards()` skips hidden cards), `guidance-answers.js` (`followLink()` un-hides its target). Tests: a new root
`test_card_layout.js` (hide, pin, reorder and size change the DOM and survive a reload; nothing reaches `state`, the autosave
or the undo history; ticking a Layout checkbox leaves the example card up; a hidden card is not drawn and comes back when
linked; the shelf at 1280 and 390 px; the twelve rail items on screen at 1351x640; Reset layout),
`npm run snapshot:update`. Docs: README, `inputs-and-ui.md`, `test-inventory.md`, `docs/reference.md`, `module-system.md` if
a folder gains a topic.

PR 3's full plan (the owner chose the two-PR split, 2026-12-19: 3a without preferences, 3b with them; both built, and the plan was corrected during the build, so it wins where it differs from the paragraph above): `docs/superpowers/plans/2026-12-19-input-rail-pr3.md`.

**PR 4, later: drag and resize on the page.** A grip on a card's header to drag it, and edge resizing, on top of PR 3's
registry and store; also brainstorm-v2 C5 (expand a card into the results column). Not planned further here.

---

# PR 1 in full: sections regrouped and renamed

One PR against `main`, US V256 / Canada V121. Markup, copy and comments only: no JS behaviour changes, no engine change, no
number on the page changes.

## Goal

The pill row above the sidebar names the eleven sections the rail will have, in the rail's order, and each group belongs to
the section the owner approved. A person using today's sidebar sees clearer names ("Strategy" for "Advanced", "Survivor" for
"Other items"), Market assumptions on its own pill, all healthcare under Benefits, and Children with the other Profile
groups.

## Part 1: the pills (`src/shared/partials/fieldSearch.html`)

**Now** (lines 8-18): `All, Scenarios, Profile & taxes, Timeline, Income, Spending, Assets, Housing, Retirement &
healthcare, Other items, Advanced`, with keys `all, scenarios, profile, timeline, income, spending, assets, housing,
healthcare, extra, advanced`.

**Change.** Replace the eleven buttons with these twelve, in this order (the `class="active"` stays on "All"; the `<nav>`'s
id, class and `aria-label` are unchanged):

| # | `data-cat` | Label |
|---|---|---|
| 1 | `all` | All |
| 2 | `profile` | Profile |
| 3 | `timeline` | Timeline |
| 4 | `income` | Income |
| 5 | `spending` | Spending |
| 6 | `housing` | Housing |
| 7 | `assets` | Assets |
| 8 | `markets` | Markets |
| 9 | `benefits` | Benefits |
| 10 | `strategy` | Strategy |
| 11 | `survivor` | Survivor |
| 12 | `scenarios` | Scenarios |

Housing now comes before Assets (the owner's order), and Scenarios moves from second to last. It keeps its label and its key
**[call, owner-approved]**: the rail item will be "Scenarios", not "Plans". The pills' order is independent of the groups'
DOM order: under "All" the Scenarios group is still first in the list.

## Part 2: the groups' `data-cat`

Nine attribute edits; every other group keeps its value. No id or `open` attribute changes.

| File and line | Group | From | To |
|---|---|---|---|
| `src/shared/partials/ltcEnabled.html:9` | Survivor planning (`#survivorGroup`; the line moves to `survivorGroup.html` in Part 3) | `extra` | `survivor` |
| `src/us/index.html:100` | Healthcare before Medicare (`#preRetireHealthGroup`) | `spending` | `benefits` |
| `src/us/index.html:164` | Market assumptions | `assets` | `markets` |
| `src/us/index.html:203` | Retirement income & healthcare (Social Security, pensions) | `healthcare` | `benefits` |
| `src/us/index.html:251` | Withdrawal & tax strategy | `advanced` | `strategy` |
| `src/canada/index.html:76` | Pre-retirement healthcare | `spending` | `benefits` |
| `src/canada/index.html:93` | Market assumptions | `assets` | `markets` |
| `src/canada/index.html:131` | Retirement income & healthcare (CPP, OAS, pensions) | `healthcare` | `benefits` |
| `src/canada/index.html:159` | Withdrawal & tax strategy | `advanced` | `strategy` |

Unchanged: `scenarios` (`fieldSearch.html:21`; so the stylesheet's `.group[data-cat="scenarios"] .btn-card:disabled`,
`styles.css:253`, needs no edit), `profile` (US Tax filing status and State income tax, Canada Province of residence,
Children), `timeline` and `income` (`timelineGroupState.html` and the shells), `spending` (Household spending, Additional
expenses, One-time expenses, Other loans), `assets` (Assets; US Retirement accounts and Other assets), `housing`
(`medicalInflation.html`).

After the edits, grep `src/` for `data-cat="(healthcare|extra|advanced)"`: no match may remain. The resulting sections, each
with its groups in the DOM order Part 3 gives (the design's section 6 has the full tables):

| Section | US groups | Canada groups |
|---|---|---|
| Profile | Children, Tax filing status, State income tax | Children, Province of residence |
| Timeline | Timeline | Timeline |
| Income | Income, Retirement contributions, Additional income | the same three |
| Spending | Household spending, Additional expenses, One-time expenses, Other loans | the same four |
| Housing | Housing | Housing |
| Assets | Assets, Retirement accounts, Other assets | Assets |
| Markets | Market assumptions | Market assumptions |
| Benefits | Retirement income & healthcare, Healthcare before Medicare | Retirement income & healthcare, Pre-retirement healthcare |
| Strategy | Withdrawal & tax strategy | Withdrawal & tax strategy |
| Survivor | Survivor planning | Survivor planning |
| Scenarios | Scenarios | Scenarios |

## Part 3: two groups move in the markup [call, owner-approved]

Each group moves whole, with its id, its `open` attribute (or the lack of one) and every field inside it. The build reads
every `.html` file in `src/shared/partials/` (`scripts/build.js:46-50`), so a new partial needs no registration, and an
include line names it (`scripts/lib/assemble-html.js:10`).

**3a. Children becomes the first Profile group (both planners).**
- Today `#childrenGroup` is the last four lines of `src/shared/partials/spendingTiersGroup.html` (18-21), so it follows
  Other loans.
- Cut those four lines into a new partial, `src/shared/partials/childrenGroup.html`, unchanged.
- In each shell add `<!-- @@include childrenGroup -->` on the line after `<!-- @@include fieldSearch -->`
  (`src/us/index.html:38`, `src/canada/index.html:38`). `fieldSearch.html` ends by closing the Scenarios group (line 35), so
  Children then sits between Scenarios and the first Profile group (US Tax filing status, `src/us/index.html:39`; Canada
  Province of residence, `src/canada/index.html:39`).
- The group has no `open` attribute and stays closed on load.

**3b. The pre-retirement healthcare group goes after the pensions group (both planners).** The Retirement income &
healthcare group is closed by line 8 of `src/shared/partials/ltcEnabled.html`, and line 9 of the same partial opens
`#survivorGroup`, so there is no place in a shell between the two today.
- Move lines 9-10 of `ltcEnabled.html` (the `#survivorGroup` opening tag, with its new `data-cat="survivor"`, and its
  `<summary>`) into a new partial, `src/shared/partials/survivorGroup.html`. `ltcEnabled.html` then ends with the
  `</details>` that closes the Retirement income group.
- US: cut `#preRetireHealthGroup` (`src/us/index.html:100-113`, with `data-cat="benefits"` from Part 2, still `open`) and
  paste it after the `<!-- @@include ltcEnabled -->` line (`:242`); add `<!-- @@include survivorGroup -->` after it. The
  survivor fields and the group's closing tag (`:243-250`) follow as today.
- Canada: the same with the Pre-retirement healthcare group (`src/canada/index.html:76-81`, no id, closed on load), after
  the include at `:151`.
- Resulting order at that point, both planners: Retirement income & healthcare, the pre-retirement healthcare group,
  Survivor planning, Withdrawal & tax strategy.

**3c. Copy that names a position.** One info bubble in a moved group points at a field by direction: Canada's Partner A
premium tip says "the post-retirement line below doesn't start for either partner until ..." (`src/canada/index.html:78`).
That line (`#healthcare`, in Retirement income & healthcare) is above after the move: reword to name it ("the
post-retirement insurance line under Retirement income & healthcare, above, doesn't start ..."). The other "above" and
"below" in the two moved groups point at fields of the same group and stay (US `src/us/index.html:102-112`). The US Medicare
tip that names "Healthcare before Medicare" (`src/us/index.html:236`) names it by title and stays.

**What depends on DOM order (checked for this plan).**
- **Selectors.** No rule in `styles.css` and no code under `src/` picks a sidebar group by position, except
  `.group:last-child{border:0}` (`styles.css:106`); the last group of `#categoryFields` is Withdrawal & tax strategy before
  and after. No `nth-child`, `nth-of-type` or sibling lookup on a group in `src/` (grep of `styles.css` and `src/**/*.js`).
- **Layout metrics.** `src/shared/ui/layout/layout-metrics.js` measures the header parts (the title, the search, the rail),
  never a group's position.
- **Tests that select by index.** None picks a group by number. `test_mobile_category_rail.js:51` and `:146` and
  `test_collapsible_banners.js:85` loop over all groups. One assertion is positional:
  `test_spending_and_fi_widgets.js:273` ("the first Spending group"), updated below.
- **The review walk and "Fill these in next".** `computeCountedEstimateIds()` sorts the estimate fields by document position
  (`src/shared/ui/inputs/estimate-badges.js:58-63`), and the guidance list breaks ties in that order
  (`src/shared/ui/results/guidance.js:130-131`). The fields of the moved healthcare groups therefore come later in the
  walk: after the pension fields, not before spending. Intended. `test_guidance.js`, `test_guidance_answers.js` and any
  other script that steps `#reviewNavNext` or reads the list's order are run and, where they encode the old order, updated.
- **Tab order and search results** follow the DOM (`field-search.js:51` collects `.panel .field` in document order), and
  change the same way. Intended; the root scripts that press Tab (`test_dynamic_lists.js`,
  `test_market_scenario.js`, `test_spending_and_fi_widgets.js`, `test_undo_history.js`) are run.
- **Field ids, `syncControls`, the list containers** (`#childFields`), `test_children.js` and
  `tests/child_dependents.js` (which open `#childrenGroup` by id) do not depend on position.
- **Snapshots.** `main.innerText` (`tests/snapshot_ui.js:269`) changes with the order: covered by the baseline update below.
- By eye after the build: the print report and the CSV export of a plan with a child and a pre-65 premium, before and
  after (they are built from the state, so no change is expected).

## Part 4: three summaries gain `.group-title`

A review asked that the new membership check read `.group-title` only, on the ground that every group has that span. Three
top-level groups do not: their `<summary>` is plain text. Scenarios (`src/shared/partials/fieldSearch.html:22`), US State
income tax (`src/us/index.html:53`), Canada Province of residence (`src/canada/index.html:40`). PR 1 wraps each of those
titles: `<summary><span class="group-title">Scenarios</span></summary>`, and the same for the other two. No stylesheet rule
names `.group-title` (grep of `styles.css`: none), the summary's text is unchanged, and `groupBreadcrumb()`
(`src/shared/ui/inputs/field-edit.js:32-33`) already prefers the span. The nested Spending changes group
(`spendingTiersGroup.html:2`) is not a top-level group and is left alone. Check by eye that the three headers look as
before, in both themes **[call]**.

## Part 5: the wizard's "Other items" sentence

The last line of the wizard's third step, in both shells (`src/us/index.html:472`, `src/canada/index.html:297`), says "Other
loans, additional income, additional expenses and one-time expenses can be added any time under “Other items” in the
assumptions panel." That is already wrong (those groups left "Other items" earlier), and after this PR no pill has that
name. New text, both shells: "Other loans, additional expenses and one-time expenses can be added any time under Spending,
and additional income under Income, in the assumptions panel."

## Part 6: `openLoneGroup()` (`src/shared/ui/inputs/category-rail.js`)

No code change. The rule stays: a pill click on a section of exactly one group opens that group; a section of several groups
keeps each as it was; "All" and the jumps open nothing; a group's open state is never saved. What changes is which sections
are lone:

- Both planners: Timeline, Housing, Scenarios (already open on load), **Markets**, **Strategy**, **Survivor** (closed on
  load, so the click opens them).
- Canada also: Assets (one group, already open).
- Benefits is two groups in both planners, so its click opens nothing: in Canada, Pre-retirement healthcare stays closed
  under the open Retirement income group. That is the existing rule for a section of several groups.
- Profile is three groups in the US and two in Canada, so Children stays closed at its top.

Edit the comments only: the `openLoneGroup` comment's examples "(Advanced, Other items, Housing, ...)" become "(Strategy,
Survivor, Markets, ...)", and the stylesheet's category-rail comment (`src/shared/styles/styles.css:67`, "to reach e.g.
"Advanced"") becomes "Strategy". The module keeps its two-space indentation; nothing else in it is touched.

## Part 7: the benefits group is titled "Benefits" [owner, 2026-12-19]

The owner decided the US group "Retirement income & healthcare (Social Security, pensions)" is titled just "Benefits",
with no "Medicare"; Canada's "Retirement income & healthcare (CPP, OAS, pensions)" follows **[call]**, so the planners match.

- `src/us/index.html:204` and `src/canada/index.html:132`: the `.group-title` text becomes `Benefits`. Ids
  (`retireIncomeHealthGroupState` and the rest) stay.
- User-facing text that names the old title: the US pre-65 premium tip (`src/us/index.html:103`, "see the Medicare cost
  under Retirement income &amp; healthcare") becomes "under Benefits". Grep both shells and the partials for
  "Retirement income" once more after Part 3's moves (the Part 3 tip rewording at plan lines ~256-257 names the group
  by title too: use "Benefits" there).
- Comments that quote the title: `src/us/ui/inputs/render-group-summaries.js:101`, `src/canada/ui/inputs/render-group-summaries.js:85`,
  `src/shared/ui/inputs/field-edit.js:53` (its example of a title with a parenthetical: pick another group's title, or
  drop the example) and `src/shared/ui/inputs/field-search.js:178` (the exact-title pass: after the rename a query of
  exactly "benefits" pulls the whole group in, which is wanted; reword the comment's example).
- Behaviour to note in the commit: the undo labels and search results that show the group title now say "Benefits"; a
  search for "healthcare" no longer matches this group's title (its fields still match by their own labels).
- Tests: `test_spending_and_fi_widgets.js:289` (message text only) and the membership literals in Tests below use
  "Benefits"; the snapshot baselines already move in this PR.
- Docs: `docs/architecture/us-health.md` and `docs/architecture/canada-benefits.md` / `canada-tax.md` wherever they name
  the group by title (grep "Retirement income &"); `docs/reference.md` gets the rename in its PR 1 entry. Older specs and
  plans under `docs/superpowers/` are history and stay.

## What does not change

- `setActiveCategory()`, its four other callers (`estimate-review.js`, `field-search.js`, `layout/sidebar.js`,
  `layout/layout-listeners.js`) and the reset to "All" on every jump.
- The search (`field-search.js` matches a query against field names and group titles, never pill names).
- Every other group title's text (only the benefits group is renamed, Part 7).
- Mobile: the same pills in the same wrapping row; the shorter names take fewer rows at 390 px.
- No module is added, renamed or removed and no export changes (partials are not modules), so `npm run analyze` is not
  needed; `npm test`'s module-map check confirms it.

## Tests

- **`test_mobile_category_rail.js`** (root, both planners; update and extend):
  - Check 6 (desktop filtering): `advanced` becomes `strategy`.
  - Check 8 (lone groups): `advanced` and `extra` become `strategy` and `survivor`, and `markets` joins them (one closed
    group in both planners, opened by the click); the messages follow. The "several groups" case stays `income`.
  - New check, the pill row: the buttons' `data-cat` in order are exactly `all, profile, timeline, income, spending,
    housing, assets, markets, benefits, strategy, survivor, scenarios`, with the labels of Part 1.
  - New check, membership and order: every `#categoryFields > details.group` has a `data-cat` that is one of the eleven
    section keys, and every section key has at least one group (so no group is reachable only through "All", and no pill is
    empty). Then, per planner, the titles of each section's groups in DOM order, read from each group's
    `:scope > summary .group-title` (every top-level group has one after Part 4), equal the table of Part 2, as literals in
    the script: one list for `Planner_US.html`, one for `Planner_Canada.html`. The order is part of the assertion, so it
    covers Part 3 (Children first in Profile; the pensions group before the pre-retirement healthcare group).
  - New check, at 1400x900: clicking "Benefits" shows both healthcare groups and nothing else; clicking "Markets" shows
    only Market assumptions; clicking "Assets" does not show Market assumptions.
  - Check 4 (no overflow at 390x844) runs unchanged and now covers the twelve pills. The header comment's pill names are
    brought up to date.
- **`test_spending_and_fi_widgets.js`** (root, both planners):
  - Line 116: the pre-retirement healthcare group's category is `benefits` (both planners; the message follows).
  - Lines 117-121: the Spending pill no longer shows `#preRetireHealthGroupState`: assert it is not visible there, then
    click `button[data-cat="benefits"]` and assert it is visible and `#lumpExpensesGroup` is not.
  - `healthGroupUS` (line 273 and its message at line 283): "Healthcare before Medicare is the first Spending group"
    becomes: it is a `data-cat="benefits"` group, its previous sibling is the Retirement income & healthcare group (the
    group that holds `#retireIncomeHealthGroupState`), and its next sibling is `#survivorGroup`. The function's comment
    follows. Its other checks (open on load, the title, the fields it holds) stay.
- **`test_collapsible_banners.js`**: uses the `housing` pill only; no change expected, run it.
- **`test_children.js`**, **`test_guidance.js`**, **`test_guidance_answers.js`**, **`test_market_scenario.js`**,
  **`test_dynamic_lists.js`**, **`test_undo_history.js`**: run for Part 3 (ids, the walk order, Tab order); update only
  where a script encodes the old order.
- **Snapshots.** `tests/snapshot_ui.js` hashes `main`'s visible text, which includes the pill labels and the groups in DOM
  order, so `tests/snapshots/ui_us.json` and `tests/snapshots/ui_canada.json` change. Run `npm run snapshot:update` once,
  after everything else passes, and check with `git diff --stat` that only those two files moved (`tests/snapshots/us.json`
  and `canada.json`, the engine snapshots, must be byte-identical). This is an intended change: say so in the commit.
- No Vitest change: nothing under `core/` is touched.

## Docs (same commit)

- `README.md`, the "Ease of use" list (line 142): only the section names change. Where the list speaks of the category
  pills, name them ("Profile, Timeline, Income, Spending, Housing, Assets, Markets, Benefits, Strategy, Survivor and
  Scenarios"). The sentence "A category pill that holds a single section opens it" stays, and so does the sentence about
  the search bar and the pills folding away under a button: that one is PR 2's to change.
- `docs/architecture/inputs-and-ui.md`, "The category rail" paragraph (line 656): the eleven keys and what each holds in
  each country (the table of Part 2, in its order), the lone sections (Part 6), the two new partials, and one line pointing
  at the design document for the rail that follows.
- `docs/architecture/lists.md`, lines 118-119: the pre-retirement healthcare group is `benefits`, and "`extra` keeps
  survivor planning" becomes `survivor`. Line 295: Children is in its own `childrenGroup` partial, first in Profile, no
  longer "inside the shared `spendingTiersGroup` partial".
- `docs/architecture/us-health.md`, lines 44-46: "Healthcare before Medicare" is a Benefits group after Retirement income &
  healthcare (not the first Spending group), and Canada's "Pre-retirement healthcare" likewise (not "last in Spending").
- `docs/architecture/test-inventory.md`: the `healthGroupUS` entry (line 490) says where the group now sits; add an entry
  for `test_mobile_category_rail.js` (root Playwright, both planners, in `npm run test:ui`: the pill row and its order,
  each group's section and order, filtering at 390 px and 1400 px, the lone-group rule, the filing choice on one line),
  which has none of its own today.
- `docs/reference.md` **[call, owner-approved]**: a new dated section at the end (this series is outside the batch plan, so
  CLAUDE.md asks for it in the same batch of work): the eleven sections and their keys, the old-to-new key table, the two
  group moves and the two new partials, why `scenarios` kept its key, the three `.group-title` spans, what was checked for
  DOM-order dependence, the walk-order change, and the screenshots' before and after row counts. The older sections that
  describe the pills (lines 5061 and 6237) are history and are not rewritten.
- CLAUDE.md: no change (no new rule or invariant).

## Version badges

`src/us/index.html:17` V255 to V256; `src/canada/index.html:17` V120 to V121. Check both lines first: if `main` has moved,
take the next free number.

## Verification

1. `npm run build`, then `node test_mobile_category_rail.js`, `node test_spending_and_fi_widgets.js`,
   `node test_collapsible_banners.js`, `node test_children.js` (single scripts read `dist/`, so build first).
2. `npm run snapshot:update`, then the `git diff --stat` check above.
3. `npm test` (builds; the structural guards, Vitest, golden, `snapshot_ui`). Expected: green with the two updated UI
   baselines and nothing else changed. `tests/assemble_html` and `tests/doc_paths.js` cover the new include lines and the
   doc references.
4. `npm run test:ui` (all 60 root scripts): a script that clicked a renamed pill, or that encodes the old walk or Tab
   order, fails here. The grep of this plan found three users of `data-cat` or `#categoryRail` (the three scripts above)
   and none under `tests/`.
5. Mobile width, both planners at 390x844 on the Inputs tab, after tapping each of the twelve pills in turn:
   `document.documentElement.scrollWidth > document.documentElement.clientWidth` is `false` (check 4 covers the row itself;
   do the per-pill sweep once by hand or add it to the new membership check).
6. By eye, both planners at 1280x900 and 390x844, light and dark: the pill row (count its rows before and after), each
   pill's section and the order inside Profile and Benefits, the three re-wrapped group headers, the wizard's third step.
   Screenshots of the row before and after go to the owner and in the PR.
7. No sticky behaviour changes in this PR (the pills' sticky rule is untouched), so no wheel-gesture check is needed beyond
   what `npm run test:ui` already runs.

## Out of scope

The rail, the docked panel, icons, removing "All", the reveal helper, search changes, saved layout, any phone change (all
PR 2); changing a group title's text; the result cards (PR 3).
