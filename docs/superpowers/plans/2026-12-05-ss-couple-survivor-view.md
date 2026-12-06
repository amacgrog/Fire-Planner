# Claiming card: a couple with a death mid-plan (plan, 2026-12-05, revision 2)

> **Confirmed by the owner on 2026-12-05 (after revision 2).** Three of PR B's design points changed after the independent
> review of 2026-12-05; each is written into the Decisions below and marked "(owner confirmed 2026-12-05)". The owner also
> accepted revision 2's own choices: under the late-start switch a never-paid start at or after a death at 71-75 stays
> outside the grid with a "(never paid ...)" note; a "same as" label may name a cell the pair grid does not show; the
> earnings-test item reads the late partner's retirement age as ending at the death.
> 1. **Grid layout when an own axis is fixed (Decision 7a).** The per-pair reduction applies only when both own axes vary.
>    With one own axis varied the grid is survivor start (rows) by that partner's start (columns), as the widowed grid; with
>    neither varied, one column of survivor starts, as the widowed grid's survivor-only layout. (Before: always A by B, which made a late partner's `'deceased'` axis plus a
>    collecting survivor a 1x1 grid and hid the own-first / survivor-later trade-off the card exists to show.)
> 2. **Which cell a pair shows (Decision 7b).** `r.best.cell` when it is in the pair, else the `claimPick` winner over the
>    pair (current cell first, then ascending survivor start); a pair holding the current cell is outlined, labelled "current"
>    only when the shown cell is the current one; in the pair-reduced grid only, the re-measure's top three are three distinct
>    (a, b) pairs, each represented by its `claimPairCell` grid pick. (Before: picked by
>    `claimShownMeasure`, which mixes own-plan and grid measures, so the star could vanish and Apply write an unshown cell.)
> 3. **The stream key (Decision 6).** `ssStreamKey` appends the survivor-period stream (the survivor's yearly benefit from the
>    death year to the last life expectancy), not `'S' + start`, so survivor starts that pay alike (own above survivor at every
>    start) share one run and read "same as". (Before: every survivor start was its own run, 8x the runs.)
>
> Revision 1 also applies the review's other findings (the key gated on `survivorEnabled`, the late-start switch's `rep`, the
> existing dedupe test, the legacy and UI state baselines, `npm run analyze`, wording and test gaps) and renumbers the badges.
>
> Revision 2 (a second independent Opus review, same day) sharpens points 1 and 2 above: 7a's text for its two non-pair
> layouts (the survivor-only layout is a column, as the widowed grid's), and 7b's top-three rule applies only to the
> pair-reduced grid and picks each pair's cell by the same rule as `claimPairCell`. It also says how PR B restates PR A's
> tests, makes B1's gate test able to fail, adds a `'past'` reason to the sidebar note, and fixes smaller gaps.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When survivor modeling is on for a couple, the "When to claim Social Security" card shows the death: PR A folds the
late partner's start ages that are never paid into one "not claiming" choice; PR B adds the age the survivor benefit starts as
an input and searches it.

**Architecture:** Two PRs, A then B. PR A changes only the search's axes and the card's text (no input, no engine figure).
PR B adds one input key, read in one line of `survivorBenefitYearly`, a survivor axis for a couple in `ssClaimAxes`, and a
per-pair reduction when both own starts vary, so that card keeps its A-by-B grid (Decision 7a).

**Tech Stack:** plain ES modules under `src/`, esbuild, Vitest 5 (Node 22.12+), Playwright.

**Spec:** `docs/superpowers/specs/2026-11-21-ss-claiming-optimizer-design.md` (sections 2, 5.3, 7, 8, 9). **PR B reverses that
spec's owner decision "option a" (2026-11-21: a couple's survivor start is a fixed rule, no input, not searched).** The owner
asked for this plan on 2026-12-05; PR B's Task B1 amends the spec's sections 2 and 5.3 in its first commit. Topic file:
`docs/architecture/us-social-security.md`. US only.

**Base:** `main` at `c03de731` (US V219), after the pension coverage change (PR #146, US V220 / Canada V104) if it has merged.
Badges: PR A is V221, PR B is V222, or the next free numbers at merge. Canada untouched.

## What was found (2026-12-05)

With the card open, turning on survivor modeling, changing the death age or the partner reruns the search and the best choice
changes (checked in the built planner with real timers). Nothing is broken in the wiring. Two gaps:

1. A start age at or after the late partner's death age is never paid (the whole death year is survivor period), yet the grid
   lists each such age as its own row or column. They are not even "same as" twins: `ssStreamKey` writes the living-years
   stream to the last life expectancy, and the cliff plan's lambda walk (`benefitIncomeAt`, `solver.js`) reads the household's
   benefits past a death, so two such starts can keep cliff plans that differ by cents.
2. The survivor benefit always starts in the death year, or at the survivor's 60 if later (`survivorBenefitYearly`), cut for
   that age for good. A real survivor can take their own benefit first and the survivor benefit at its full amount later, or
   the reverse. The planner cannot express that, so the card cannot search it.

## Decisions

1. **The death on the axes (PR A).** `ssClaimAxes` returns `death`: `null`, or for a couple with `survivorEnabled`
   `{ partner: 'A' | 'B', age: D, unclaimed: number | null }`, D being `survivorDeathAge`. With `lo = max(62, ceil(age))` of
   the late partner:
   - D > 70: nothing changes, `unclaimed` is `null`. Under the late-start switch with D in 71..75, a current start at or
     after D is still the extra run outside the grid; `claimCurrentLine` then adds "(never paid: Partner A dies at 72)" after
     "outside the ages searched" (folding past 70 is not worth a second rule).
   - `lo < D <= 70` and the axis is otherwise varied: the axis's ages become `[lo .. D - 1]` plus one representative age
     `rep`; `unclaimed` is `rep`. `rep` is the partner's current factor age when it is D or later (up to 70, or up to 75
     under the "if the law changes" switch, `ssLateStartEnabled`), else D. So the current choice stays in the grid (a start
     of 71-75 that is never paid is the "not claiming" cell, not an extra run "outside the ages searched"), and the run of
     the "not claiming" choice is the run of a real start age.
   - `D <= lo`: the axis is fixed with the new reason `'deceased'` (after `'none'`, `'collecting'`, `'past'`, `'atClaim'`),
     `ages` is `[]`, `unclaimed` is `null`.
   The ages from D to 70 other than `rep` are not searched. They are not called twins (finding 1).
2. **PR A's wording.** A "not claiming" choice reads "Partner A not claiming (dies at 66)" in full, "A not claiming" in a
   tooltip head and the Apply label, "none" in the short form, and its row or column header is "66+". It is never "both at
   66" and never on the same-age diagonal. One new line under the fixed line: "Partner A dies at 66 in this plan: a start at
   66 or later is never paid, so those ages are one choice." The fixed reason reads "Partner A dies before a benefit could
   start". The 'nothing' status line gains a death clause when an own axis is `'deceased'`, the other partner's part
   following that partner's own reason: "Nothing to choose: Partner A dies before a benefit could start and Partner B
   already collects." (`'collecting'`), "... and Partner B has no benefit entered." (`'none'`), "... and Partner B's benefit
   has started (past 70)." (`'past'`); the same texts as `COUPLE_FIXED`. Apply writes `rep` as the start age, as for any
   cell; so the "Worth a second look" earnings-test item does not fire for a benefit that is never paid,
   `ssBeforeRetirementCase` reads the late partner's retirement age as `min(retireAge, survivorDeathAge)` (a couple with
   `survivorEnabled`), as the engine does (`run-projection.js`, the E1b clamp). A start at or after the death then fails
   `start < retire`, and a start before it stops counting withheld years at the death.
3. **The new key (PR B).** `ssSurvivorCoupleStartAge`: `null` (the default: today's rule) or a whole age from 60 to 67. The
   name keeps the `ssSurvivor` prefix, so the one-formula scan in `tests/unit/us/ss-survivor.test.js` covers it. The engine's
   survivor start becomes `max(60, the survivor's age in the death year, the key or 0)`, the key read only with
   `survivorEnabled === true`. It is read only when the survivor rule runs (a couple, a modeled death, the late partner's
   amount in `'pia'`, married at the death). The `survivorEnabled` gate matters: the cliff plan's `lambdaEstimate`
   (`solver.js`) calls `survivorBenefitYearly` with the death its unequal life expectancies imply even when survivor modeling
   is off, so an ungated key left over from an open group (the select is hidden once modeling is off) would move rows while
   the fingerprint and the card's key miss it. Not offered over MCP, as `ssSurvivorStartAge`.
4. **No figure moves at the default.** `null` is today's rule to the bit, so `npm test` stays exact outside the new tests.
   The key is left out of `monteCarloSeed` by name, and `fingerprintJson` appends it only for a couple with `survivorEnabled`
   and a value other than `null` (spec 9's rule: no saved plan goes stale).
5. **The couple's survivor axis (PR B).** `axes.survivor` for kind `'couple'` is non-null only when `death` is non-null, the
   late partner's basis is `'pia'` with an amount above 0, the couple is married in the death year (`marriedAtYear`), and
   `lo < hi`, with `lo = Math.ceil(max(60, the survivor's age in the death year, the survivor's current age))` (as the
   widowed axis rounds and starts at the current age: a death now or in the past offers no start already gone) and
   `hi = ceil(survivor FRA of the survivor / 12)`. Then `{ ages: [lo .. hi], fixed: null, current: max(lo, key or 0) }`.
   Otherwise `null`: there is no choice to show. With whole ages (the normal case) the engine's `null` resolves to `lo`; with
   a non-integer age it resolves to the unrounded age, so `null` and `lo` are not the same choice there (noted in the topic
   file; the first-age-as-`null` Apply rule of Decision 8 then writes `lo`).
6. **The variant and the key (PR B; owner confirmed 2026-12-05).** `ssClaimVariant` writes `ssSurvivorCoupleStartAge` for a couple's
   survivor axis and `ssSurvivorStartAge` for a widowed person's. `ssStreamKey` appends, for a couple with a modeled death,
   the survivor-period stream: for each year from `max(0, deathYear)` (a death age below the current age gives a negative
   death year; the engine reads only years from 0) to the last life expectancy,
   `survivorBenefitYearly(ctx, deceasedIsA, deathYear, ageA + y, ageB + y, 1, 1)`. That is exactly what the key changes, so
   two survivor starts that pay alike (the survivor's own benefit above the survivor benefit at every start) share one run
   and read "same as", and `null` keys equal to the axis's first age. (Revision 0 appended `'S' + the resolved start`, which
   ran every survivor start separately: up to 8x the runs and no "same as".) Checked by the second review: the key's only
   readers are `survivorBenefitYearly` calls with the run's own death (the engine's survivor period, and `lambdaEstimate` with
   survivor modeling on); `benefitIncomeAt` does not read it. B3 checks the equality with the cliff plan on too.
7. **The grid (PR B; owner confirmed 2026-12-05).**
   - **7a, layout.** Reduce per (a, b) pair only when both own axes vary: the grid stays A by B and each pair's cell shows
     one survivor start. With one own axis varied (the other fixed, `'deceased'` included) the grid is survivor start (rows)
     by that partner's start (columns), as the widowed grid; with neither varied, one column of survivor starts (rows), as
     the widowed grid's survivor-only layout. `gridHtml`'s existing "one axis fixed" swap (`r.cells[0].b === null`) is
     replaced by this rule for a couple with a survivor axis; its corner head reads "Survivor ↓<br>B →" (or "A →") and, for
     the one column, "Survivor at".
   - **7a, text.** Without a pair reduction every cell names its own survivor start: `{ survivor: 67, a: null, b: null }`
     reads "Partner B's survivor benefit at 67" (short `'s67'`, Apply "survivor at 67"); `{ survivor: 66, a: null, b: 62 }`
     reads "Partner B at 62; Partner B's survivor benefit at 66" (short `'62 / s66'`, Apply "B at 62, survivor at 66").
     `claimFixedLine` with A `'deceased'` and B `'collecting'`: "Only Partner B's survivor benefit start is searched: Partner A
     dies before a benefit could start and Partner B already collects." `claimLegend` gains the rows sentence "Rows: the age
     Partner B's survivor benefit starts at." for both layouts.
   - **7b, the cell a pair shows.** `claimPairCell(r, a, b)` returns `r.best.cell` when it is in the pair; else the
     `claimPick` winner over the pair's grid measures (the current cell first when it is in the pair, then ascending survivor
     start). Grid measures only: own-plan (re-measured) and grid measures are never mixed in one pick. A pair holding the
     current cell is outlined as current; its label reads "current" only when the shown cell is the current one, else the
     shown cell's own difference. Shades (`shades`) scale over the shown cells only. A "same as" label may name a cell of
     another pair that the grid does not show (spousal twins); it names it in full short form ("same as 67 / 62 / s64"),
     which is accepted.
   - **7b, the re-measure.** Only in the pair-reduced grid (both own axes vary): each pair's representative is its
     `claimPairCell` grid pick (`claimPick` over the pair's distinct cells, the current cell first, then ascending survivor
     start); the top three are the three best representatives by `topOrder`, leaving out the current cell and its twin as
     today. The current pair's other cells may be a representative (the code allows it; that is intended). In every other
     layout the existing rule stands (the three best distinct cells).
   - The tooltip, the headline, the same-age sentence and the Apply label name the survivor start: "Partner B's survivor
     benefit at 66", and "(as soon as it can start)" for the axis's first age.
8. **Apply (PR B).** Writes `ssSurvivorCoupleStartAge` as `null` when the best cell's survivor start is the axis's first age
   (it pays the same and stays out of the fingerprint), else the age.
9. **Cost (PR B).** At most 9 x 9 x 8 = 648 cells at about 2 ms a run, sliced as today. Task B3 measures the largest grid
   (for example `ageA: 54, ageB: 43`, A `'pia'` dying at 71: B is 60 at the death, both own axes full, survivor 60..67: 648
   cells, cliff plan on) and the default couple with a death at 63 (144 cells), and records both in the topic file. If the
   largest is over 2 s, stop and report before going on.

## Global Constraints

- `npm test` stays exact to the cent. PR A moves no engine figure. PR B moves none while the key is `null`.
- The engine reads only its run context; `social-security.js` stays the only `core/` module outside `core/inputs/` that names
  an `ssSurvivor` or `ssMonthly` key.
- A new enum-like field needs its `FIELDS` `values` / `fallback` guard. A typed field's listeners follow the render
  scheduler's rules; the new select is wired by hand as `ssSurvivorStartAge` is (the shared choice listener would write
  `Number('') = 0` for the null option).
- Vitest: `world()` only, exact comparisons, counted suites (`makeCounter`, the total asserted in `afterAll`), no literal
  copied from an engine run. Expected values below are hand-computed.
- Each PR bumps the US badge in `src/us/index.html`, updates `README.md`, `docs/architecture/us-social-security.md` and
  `docs/architecture/test-inventory.md` (new check counts) in the same PR. PR B also updates `CLAUDE.md`'s sanctioned-writes
  list (the claiming card's Apply writes the new key, and the survivor inputs' listener writes the new select) and
  `docs/architecture/inputs-and-ui.md`.
- A task that adds or changes a module's exports (A3, B2, B4) runs `npm run analyze` before `npm test` (the module-map check
  fails otherwise) and commits `docs/superpowers/inventory/` with it.
- PR B's new default key moves two state baselines with no projection or rows hash: `tests/snapshots/legacy_state.json`
  (`node tests/legacy_state.js --update`; `npm run snapshot:update` does not rewrite it; precedent e5da1ce0) and
  `ui_us.json`'s `executeStateHash` (precedent 15fd7ff7). B1 updates both and says so in its commit. B2 adds markup, so it
  runs `npm run snapshot:update` once, for the new field only, and says so in the commit.
- Commits end with the implementing model's own trailer (for example `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).
  Never commit real figures from the owner's plan.

## Review Focus

1. The late partner dies before 62, or before their current age plus one: the axis must read `'deceased'`, the card must
   still search the other partner, and a couple with both axes fixed must read `'nothing'` or `'atClaim'`, not crash (A1, A2;
   in PR B, `'ok'` when the survivor axis varies).
2. The current start age is at or after the death age: the current choice must be the "not claiming" cell, not an extra
   run outside the grid (A1, A3).
3. Partner B is the one who dies: every rule mirrored, including the header and the row/column swap when one axis is fixed
   (A1, A2, A3).
4. A saved plan from before PR B, and a save with `ssSurvivorCoupleStartAge: 59`, `'abc'` or 70: loads as `null` or a legal
   age, and a default plan's stored-plan fingerprint and Monte Carlo seed do not change (B1).
5. The survivor is older than their survivor full retirement age at the death, the late partner is in `'atClaim'`, or the
   couple is not married at the death: the key changes no figure, the card shows no survivor choice, and the sidebar note
   says why (B1, B2, B4).

---

## PR A: the late partner's unpaid ages are one choice (US V221)

### Task A1: `death` on the axes and the folded axis

**Files:**
- Modify: `src/us/core/income/social-security.js` (`ownClaimAxis`, `ssClaimAxes`)
- Test: `tests/unit/us/claim-search.test.js`

**Interfaces:**
- Produces: `ssClaimAxes(ctx)` returns `{ kind, a, b, survivor, death }`, `death` as in Decision 1. A per-benefit axis keeps
  its three keys `{ ages, fixed, current }`; `fixed` gains the value `'deceased'`.

- [ ] **Step 1: Write the failing tests.** Add to the file's couple section, using its `COUPLE` (both 62, `'pia'`, A dies at
  75) with patches. Raise `NEW_COUNT` by the number of checks added.
  - death at 75: `death` is `{ partner: 'A', age: 75, unclaimed: null }`; A's ages are `[62..70]`.
  - `survivorDeathAge: 66`: `death` is `{ partner: 'A', age: 66, unclaimed: 66 }`; A is `{ ages: [62, 63, 64, 65, 66], fixed: null, current: 62 }`; B's ages are `[62..70]`.
  - `survivorDeathAge: 66, ssStartAgeA: 68`: `unclaimed` is 68; A is `{ ages: [62, 63, 64, 65, 68], fixed: null, current: 68 }`.
  - `survivorDeathAge: 62`: A is `{ ages: [], fixed: 'deceased', current: 62 }`; `death.unclaimed` is `null`; `claimStatus` is `'ok'`.
  - `survivorDeathAge: 62, ssCollectingB: true`: `claimStatus` is `'nothing'`.
  - `survivorPartner: 'B', survivorDeathAge: 66`: `death.partner` is `'B'`; B's ages are `[62, 63, 64, 65, 66]`; A's are `[62..70]`.
  - `survivorEnabled: false`: `death` is `null`.
  - `ssBenefitBasisA: 'atClaim', survivorDeathAge: 66`: A's `fixed` is `'atClaim'` (the earlier reason wins); `death.unclaimed` is `null`.
  - A single person and a widowed person: `death` is `null`.
  - `ssLateStartEnabled: true, ssStartAgeA: 72, survivorDeathAge: 66`: `unclaimed` is 72; A is `{ ages: [62, 63, 64, 65, 72], fixed: null, current: 72 }`.
  Update any existing assertion that compares the whole `axes` object, adding `death`.
  **An existing case breaks:** "couples run, and their dedupe" (the `COUPLE` case with life expectancies 67 and
  `survivorDeathAge: 65`, near line 406) asserts the cells `{ a: 69, b: 62 }` and `{ a: 70, b: 70 }`, which no longer exist
  (A's axis becomes `[62, 63, 64, 65]`), so `cellOf` returns -1 and `res.cells[-1].sameAs` throws. Rewrite it with
  `survivorEnabled: false` (both die at 67, so starts 68-70 are never paid and still share a key) and move the death-at-65
  case to the new folded checks.
- [ ] **Step 2: Run** `npx vitest run tests/unit/us/claim-search.test.js`. Expected: the new checks fail (`death` undefined).
- [ ] **Step 3: Implement** in `ssClaimAxes`: compute `death` for a couple with `survivorEnabled`; pass the death age to
  `ownClaimAxis` for the late partner only, which applies Decision 1 after its four existing reasons.
- [ ] **Step 4: Run** the file again, then `npx vitest run tests/unit/us/claim-search.test.js --sequence.shuffle`. Expected: pass.
- [ ] **Step 5: Commit** `Claiming search: the late partner's unpaid start ages are one choice (axes)`.

### Task A2: the search runs the folded axis

**Files:**
- Modify: `src/us/core/optimizer/claim-search.js` (only if a test fails; the grid is built from `axes.x.ages`)
- Test: `tests/unit/us/claim-search.test.js`

**Interfaces:**
- Consumes: `axes.death` from A1.
- Produces: the result's `axes.death`, read by A3. No other change to "The result".

- [ ] **Step 1: Write the failing tests** on `COUPLE` with `survivorDeathAge: 66`:
  - the result has 5 x 9 = 45 cells; `current.cell` is the cell `{ a: 62, b: 62 }`; `status` is `'ok'`.
  - with `ssStartAgeA: 68`: `current.cell` is the cell `{ a: 68, b: 62 }` (not -1), and `runs` is 45 (no extra run for the current choice; the cliff plan is off, so nothing is re-measured).
  - with `ssLateStartEnabled: true, ssStartAgeA: 72`: A's ages are `[62, 63, 64, 65, 72]`, `current.cell` is the cell `{ a: 72, b: 62 }`, `runs` is 45.
  - the cell `{ a: 66, b: 62 }` measures as a direct run of the state with `ssStartAgeA: 66`: `checkDirect(s, res, cellOf(res, null, 66, 62))` (the file's helper: `value` and `depletedAge` by `toBe`; `measured` returns another shape, so no `toStrictEqual` on the whole measure).
  - `survivorDeathAge: 62`: every cell's `a` is `null`, there are 9 cells, and the result's `axes.a.fixed` is `'deceased'`.
- [ ] **Step 2: Run** the file. Expected: these pass or fail on the search alone; fix `claim-search.js` only for a failure.
- [ ] **Step 3: Run** `npm run test:unit:us`. Expected: pass.
- [ ] **Step 4: Commit** `Claiming search: tests for a death inside the claiming ages`.

### Task A3: the card's text and grid

**Files:**
- Modify: `src/us/core/format/claim-text.js` (the text functions, `claimStatusLine`), `src/us/ui/results/claiming-card.js`
  (`gridHtml`, `paint`), `src/us/core/income/social-security.js` (`ssBeforeRetirementCase`), `src/us/index.html`
  (one `<p id="claimingDeathLine" class="claiming-line claiming-muted" hidden>` after `#claimingFixedLine`; the badge to V221)
- Test: `tests/unit/us/claim-text.test.js`, `tests/unit/us/income-changes.test.js` (where `ssBeforeRetirementCase` is
  tested; raise its count), `test_claiming_card.js`

**Interfaces:**
- Consumes: `r.axes.death`.
- Produces: `claimDeathLine(r) -> string` (`''` without a folded axis); `claimAxisHeader(r, key, age) -> string` (`'66+'`
  for the folded age of the late partner's axis, else the age), used by `gridHtml` for row and column headers;
  `claimingCardState()` gains `deathLine`.

- [ ] **Step 1: Write the failing text tests** on hand-built results (the file's style), with `axes.death = { partner: 'A', age: 66, unclaimed: 66 }`:
  - `claimChoiceText` of `{ a: 66, b: 62 }`: `'Partner A not claiming (dies at 66), Partner B at 62'`; short: `'none / 62'`.
  - `claimChoiceText` of `{ a: 66, b: 66 }`: `'Partner A not claiming (dies at 66), Partner B at 66'` (never "both at 66").
  - `claimApplyLabel` with that best cell: `'Apply: A not claiming, B at 62'`.
  - `claimSameAge` ignores the cell `{ a: 66, b: 66 }`; with no other diagonal cell it returns `null`. With `unclaimed: 68` it also ignores `{ a: 68, b: 68 }`.
  - A missing `axes.death` (the existing fixtures have none) is treated as `null`: every existing expected string is unchanged.
  - `claimStatusLine('nothing', axes)` with `axes.a.fixed = 'deceased'`: B `'collecting'` gives `"Nothing to choose: Partner A dies before a benefit could start and Partner B already collects."`; B `'none'` gives `"Nothing to choose: Partner A dies before a benefit could start and Partner B has no benefit entered."`; without a `'deceased'` axis the existing line is unchanged.
  - `claimCurrentLine` under the late-start switch with D 72 and a current start of 73 (outside the grid): the existing text plus `" (never paid: Partner A dies at 72)"`.
  - `ssBeforeRetirementCase` (in `income-changes.test.js`): a `'pia'` couple with `survivorEnabled`, A dying at 66, `ssStartAgeA: 66`, `retireAgeA: 68` and pay: `null`; A dying at 64 with `ssStartAgeA: 63`, `retireAgeA: 68`: the case, with `retire` read as 64; the same with `survivorDeathAge: 75`: the case as today.
  - `claimDeathLine`: `'Partner A dies at 66 in this plan: a start at 66 or later is never paid, so those ages are one choice.'`; `''` with `death.unclaimed` null or `death` null.
  - `claimAxisHeader(r, 'a', 66)` is `'66+'`; `claimAxisHeader(r, 'a', 65)` and `claimAxisHeader(r, 'b', 66)` are the ages.
  - `claimFixedLine` with `axes.a.fixed = 'deceased'`: `"Only Partner B's start is searched: Partner A dies before a benefit could start."`.
  - with `death.partner` `'B'` and `unclaimed: 68`, age 66: `'Partner A at 62, Partner B not claiming (dies at 66)'`, header `'66+'` on B's axis at 68.
  Raise the file's check count.
- [ ] **Step 2: Run** `npx vitest run tests/unit/us/claim-text.test.js`. Expected: fail (functions missing, old wording).
- [ ] **Step 3: Implement** the text functions; `claimLines` is unchanged.
- [ ] **Step 4: Wire the card:** headers through `claimAxisHeader`; `paint` fills and shows `#claimingDeathLine`.
- [ ] **Step 5: Extend `test_claiming_card.js`:** load a `'pia'` couple with `survivorEnabled`, Partner A, death at 66; open
  the card, flush; assert 5 grid rows, the last row header `66+`, `deathLine` as above, `currentCell` `[0, 0]`. Then set
  `survivorDeathAge` to 75 through the field, flush render and search: 9 rows, `deathLine` `''`. Then the 390x844 check the
  script already has, on the folded card.
- [ ] **Step 6: Run** `npm run analyze` (new exports `claimDeathLine`, `claimAxisHeader`), `npm run build`,
  `node test_claiming_card.js`, then `npm test`. Expected: pass; if `snapshot_ui` reports the new hidden element, run
  `npm run snapshot:update` and name the one added id in the commit.
- [ ] **Step 7: Docs and commit.** `README.md` (the claiming card's bullet), `us-social-security.md` ("The claiming search":
  `death`, `'deceased'`, why the ages are folded and not twins, `rep` under the late-start switch; "The card": the header,
  the line, the 'nothing' clause; the earnings-test item skips a start at or after a modeled death), `test-inventory.md`
  counts. Commit `Claiming card: a death inside the claiming ages folds the unpaid starts (US V221)`.

---

## PR B: the survivor benefit's start for a couple (US V222)

### Task B1: the key and the engine rule

**Files:**
- Modify: `docs/superpowers/specs/2026-11-21-ss-claiming-optimizer-design.md` (section 2's non-goal line and 5.3's "No input":
  replaced by Decision 3, dated 2026-12-05), `src/us/core/inputs/defaults.js`, `src/us/ui/inputs/fields.js`,
  `src/us/core/income/social-security.js` (`survivorBenefitYearly`), `src/shared/core/projection/simulate.js`
  (`monteCarloSeed`), `src/us/ui/results/plan-optimizer.js` (`fingerprintJson`)
- Test: `tests/unit/us/ss-survivor.test.js`, `tests/legacy_state.js`, `tests/field_registry.js` (if it lists keys),
  `tests/survivor_symmetry.js`

**Interfaces:**
- Produces: the input `ssSurvivorCoupleStartAge` (`null` or 60..67); `FIELDS` entry `{ key: 'ssSurvivorCoupleStartAge',
  type: 'choice', manual: true, valueAs: 'number', values: [null, 60, 61, 62, 63, 64, 65, 66, 67], fallback: null }`;
  `survivorBenefitYearly` unchanged in signature.

- [ ] **Step 1: Write the failing engine tests** in `ss-survivor.test.js` (follow the file's own comparison convention for
  products of factors). A couple, both 62 (born 1964, both full retirement ages 67), `'pia'`, `mfj`; Partner A 1,750 a month
  with start 67; Partner B 2,000 a month with start 62; A dies at 63 (death year 1). Survivor benefit base: A had not
  claimed and is under full retirement age, so 21,000 a year. B's own benefit: 24,000 x 0.7 = 16,800. Calling
  `survivorBenefitYearly(ctx, true, 1, ageA, ageB, 1, 1)`:
  - key `null`: B at 63 gets 17,580 (21,000 x 70320 / 84000), the higher of it and 16,800.
  - key 65: B at 63 and 64 gets 16,800; B at 65 and at 80 gets 19,290 (21,000 x 77160 / 84000).
  - key 67: B at 66 gets 16,800; B at 67 gets 21,000.
  - key 60 (before the death): as `null`, 17,580 at 63.
  - `ssBenefitBasisA: 'atClaim'`, key 67: equal to the same call with key `null` (`toBe` on the two results).
  - `filingStatus: 'single'` (not married), key 67: B at 67 gets 16,800.
  - the mirror (B dies, the figures swapped): the same five values.
  - "start single, then marry" (`marryLater: true`, the wedding age after the death; `marriedAtYear` false in the death year), key 67: B at 67 gets 16,800.
  - the `survivorEnabled` gate (Decision 3), two checks that fail without it: (1) direct: with `survivorEnabled: false`, `survivorBenefitYearly(ctx, true, 1, 63, 63, 1, 1)` is 17,580 for the key `null` and for 67 (`toBe`); with `survivorEnabled: true` and 67 it is 16,800. (2) rows: a couple with `survivorEnabled: false`, life expectancies 63 / 90 (the implied death is A at 63, B then 63), A `'pia'` with a traditional pool so `lambdaEstimate` samples a year past that death, the cliff plan on: the engine's rows (through the file's run helper) are equal with the key `null` and 67. Before committing, remove the gate once by hand and see both checks fail; say so in the commit.
  Add a `'pia'` case with key 66 to `tests/survivor_symmetry.js` (A dies equals B dies), with a death age at which the
  survivor is under 66 (for example both 62 and the death at 63), so the key changes the survivor's start.
- [ ] **Step 2: Write the failing state tests.** `tests/legacy_state.js`: a save without the key loads `null`; `'59'`,
  `'abc'` and `70` load `null`; `'64'` loads 64. A Vitest check (in `ss-survivor.test.js`): for the default state,
  `monteCarloSeed` and `storedPlanFingerprint` are equal with the key deleted and with it `null`; for a couple with
  `survivorEnabled`, the fingerprint differs between `null` and 66 and the seed does not; for a single person with the key
  66, the fingerprint equals the one with `null`.
- [ ] **Step 3: Run** `npx vitest run tests/unit/us/ss-survivor.test.js` and `node tests/legacy_state.js` (after
  `npm run build`). Expected: fail.
- [ ] **Step 4: Implement.** In `survivorBenefitYearly`, the start is
  `Math.max(60, (deceasedIsA ? inputs.ageB : inputs.ageA) + deathYear, inputs.survivorEnabled === true ? (inputs.ssSurvivorCoupleStartAge ?? 0) : 0)`.
  The default, the `FIELDS` entry, the seed's left-out name and the fingerprint's conditional append follow Decisions 3 and 4.
- [ ] **Step 5: Run** `npm run test:unit`, then `node tests/legacy_state.js --update` (the new default key moves every
  legacy hash; no projection or rows hash moves) and `npm test`; `snapshot_ui` reports `ui_us.json`'s `executeStateHash`
  (the MCP state's new default key): run `npm run snapshot:update` and check that only that hash moved. Expected otherwise:
  no baseline change. Say both baseline moves in the commit.
- [ ] **Step 6: Commit** `Survivor benefit for a couple: a start age input (engine; the default is the old rule)`, the spec
  amendment in the same commit.

### Task B2: the sidebar select and its note

**Files:**
- Modify: `src/us/index.html` (in `#survivorFields`, after the death age), `src/us/ui/inputs/ss-survivor-inputs.js`,
  `src/us/core/income/social-security.js` (one reader for the note), `src/us/ui/inputs/render-group-summaries.js`
- Test: `test_ss_survivor.js`

**Interfaces:**
- Produces: `ssCoupleSurvivorStart(ctx)` in `social-security.js`: `null` without a couple's modeled death, else
  `{ reason: null | 'atClaim' | 'unmarried' | 'none' | 'past', x, monthly, pct, capped }` (`reason` set when the rule does
  not run or the start is no choice: the late partner in `'atClaim'`, not married at the death, no amount, or the survivor
  at or past `ceil(survivor FRA / 12)` in the death year (`'past'`, Decision 5's `lo >= hi`); `x` the resolved start,
  `monthly` today's dollars from `deceasedSurvivorYearly`, `pct` the survivor age factor f(x) (what the info tip describes),
  `capped` true when the widow's limit set `monthly` below the late partner's amount x f(x)). It allocates: not for the year
  loop.

- [ ] **Step 1: Markup.** A field with `<select id="ssSurvivorCoupleStartAge">`: first option value `""`, "As soon as it can
  start (at the death, or at 60)", then 60 to 67. Label: "Survivor benefit starts at" with an info tip: "After the death, the
  survivor is paid the higher of their own benefit and the survivor benefit on the late partner's record. The survivor
  benefit is 71.5% of its full amount at 60 and rises evenly to 100% at the survivor's full retirement age; each benefit is
  reduced only for the age it starts at. A later start here lets the survivor take their own benefit first. Used only when
  the late partner's amount is entered at full retirement age." A `<small class="range-note" id="ssSurvivorCoupleNote">`.
- [ ] **Step 2: Extend `test_ss_survivor.js`** (it fails first): for a `'pia'` married couple with A dying at 63 and the
  figures of B1, the select is hidden with survivor modeling off and shown with it on; choosing 67 changes
  `window.fireProjectionRows` (the survivor's Social Security at 66 and 67) and the note reads "Starts at 67: $1,750 a
  month, 100% of the full survivor amount."; the first option gives "Starts at 63: $1,465 a month, 83.7% of the full
  survivor amount."; with the survivor benefit at the chosen start below the survivor's own (B's own raised above it) the
  note adds " (Partner B's own benefit is higher, so it is paid instead.)"; with `ssBenefitBasisA` `'atClaim'` the note
  reads "Not used: Partner A's amount is entered as paid at its start age."; unmarried: "Not used: no survivor benefit
  without a marriage at the death."; no amount (`ssMonthlyA: 0`, reason `'none'`): "Not used: Partner A has no Social
  Security amount entered."; past (`survivorDeathAge` 75, B then 75): "Not used: Partner B is past full retirement age at
  the death, so the survivor benefit is not reduced."; the widow's limit (A claimed at 62, `ssStartAgeA: 62`, factor 0.7,
  dying at 63; the key 67): monthly min(1,750 x 1, max(1,443.75, 1,225)) = 1,443.75, so the note reads "Starts at 67:
  $1,444 a month, 100% of the full survivor amount, capped at 82.5% of Partner A's amount because Partner A claimed early."
  (the money formatter's rounding of 1,443.75; check it against `money` before writing the literal); reload keeps the
  choice; 390x844 has no sideways scroll with the group open. The note's percentage is `pct`, f(x), in every case.
- [ ] **Step 3: Implement.** `syncSsSurvivorStart` sets the new select too; `wireSsSurvivorInputs` adds its `change`
  listener (write, `render()`, `saveInputs()`); `renderSsSurvivorNotes` fills the note from `ssCoupleSurvivorStart`. The
  group summary appends ` · survivor benefit at 66` when the key is not `null`.
- [ ] **Step 4: Run** `npm run build`, `node test_ss_survivor.js`. Expected: pass.
- [ ] **Step 5: Run** `npm run analyze` (new export `ssCoupleSurvivorStart`), `npm run snapshot:update` (the new field),
  then `npm test`. Commit `Survivor benefit start for a couple: the sidebar select (snapshot: one new field)`.

### Task B3: the couple's survivor axis in the search

**Files:**
- Modify: `src/us/core/income/social-security.js` (`ssClaimAxes`, `ssClaimVariant`, `ssStreamKey`),
  `src/us/core/optimizer/claim-search.js` (only what a test shows)
- Test: `tests/unit/us/claim-search.test.js`

**Interfaces:**
- Consumes: `axes.death` (A1), the key (B1).
- Produces: `axes.survivor` for kind `'couple'` as in Decision 5; cells `{ survivor, a, b }` with all three set when all
  three axes vary. `ssClaimVariant` as in Decision 6.

- [ ] **Step 1: Write the failing tests** on B1's couple (cliff plan off, the file's `ZERO_TAX`-style couple so the end
  value orders as the benefit sum; check that first, as the file's other hand cases do):
  - axes: `survivor` is `{ ages: [63, 64, 65, 66, 67], fixed: null, current: 63 }`; with the key 65, `current` is 65.
  - `survivor` is `null` for: `survivorDeathAge` 75 (the survivor is 75, past 67), `ssBenefitBasisA: 'atClaim'`,
    `filingStatus: 'single'`, "start single, then marry" with the wedding age after the death (`marriedAtYear` false),
    `ssMonthlyA: 0`, `survivorEnabled: false`.
  - `ssClaimVariant(base, axes, { survivor: 66, a: 67, b: 62 })` writes `ssSurvivorCoupleStartAge: 66` and leaves
    `ssSurvivorStartAge` as in the base; for the file's `WIDOWED` it still writes `ssSurvivorStartAge`.
  - `ssStreamKey` (Decision 6) differs between the key 63 and 67, and is equal between `null` and 63.
  - the search: two cells that differ only in `survivor` and pay differently are never `sameAs` each other; the cell
    `{ survivor: 67, a: 67, b: 62 }` measures as a direct run of that variant (`checkDirect`).
  - own above survivor at every start (B's own raised so it beats 21,000 x f(x) for every x in the axis): every survivor
    cell of a pair is `sameAs` the pair's first-age cell; `checkSameAs(s, res)` on it, once with the cliff plan off and once
    with `cliffGuardEnabled: true` (the reader revision 0 missed).
  - **PR A's checks move.** PR A's A1/A2 cases on `COUPLE` (both 62) with A dying at 66 or 62 gain a survivor axis in PR B
    (B is 66 at a death at 66: `[66, 67]`; at 62: `[62 .. 67]`): A2's 45 cells become 90 and its 9 cells (death at 62)
    become 54, its `runs` checks move, its `cellOf(res, null, ...)` lookups need the survivor start, and A1's
    `survivorDeathAge: 62, ssCollectingB: true` case reads `'ok'`, not `'nothing'`. Restate them here with `survivor` set and
    hand-derived counts, keep one `'nothing'` check with a survivor past 67 at the death (no survivor axis), and adjust
    `NEW_COUNT`. PR A's Playwright case (5 rows, `currentCell [0, 0]`) still holds under the pair layout.
  - a hand case, fixture `{ ...ZERO_COUPLE, survivorPartner: 'A', survivorDeathAge: 62, ssMonthlyA: 1750, ssMonthlyB: 2000,
    ssStartAgeA: 67, ssStartAgeB: 62, ssCollectingB: true, lifeExpectancyB: 90 }` (`ZERO_COUPLE` has survivorPartner 'B' and
    no `lifeExpectancyB`): A's axis is `'deceased'` (cells' `a` is `null`), B's is `'collecting'`, the survivor axis is
    `[62 .. 67]`. B's sums over 62..90 (29 years), from 16,800 a year own and 21,000 x f(x) from x: x = 62 487,200 (f(62)
    gives 16,725, below own 16,800); 63 509,040; 64 531,345; 65 551,940; 66 570,825; 67 588,000. `best.cell` is the
    survivor start 67.
- [ ] **Step 2: Run** the file. Expected: fail.
- [ ] **Step 3: Implement** Decisions 5 and 6, and Decision 7b's re-measure rule in `claim-search.js` (only when both own
  axes vary: each pair represented by its `claimPairCell` grid pick, the three best representatives by `topOrder`), with two
  checks: on B1's couple with the cliff plan on (both own axes varied), the three re-measured cells have three different
  (a, b) pairs, each the pair's grid pick; on the hand case (A `'deceased'`, B `'collecting'`) with the cliff plan on, three
  distinct survivor cells are re-measured (the existing rule).
- [ ] **Step 4: Measure** through `claimSearch` (runs, own plans, seconds, Node version) the largest grid of Decision 9
  (`ageA: 54, ageB: 43`, A `'pia'` dying at 71, cliff plan on: 648 cells) and the default couple in `'pia'` with a death at
  63 (144 cells). The largest over 2 s: stop and report (Decision 9). Record both in the topic file.
- [ ] **Step 5: Run** `npm run test:unit:us` and the file shuffled. Commit `Claiming search: a couple's survivor start axis`.

### Task B4: the card shows and applies the survivor start

**Files:**
- Modify: `src/us/core/format/claim-text.js`, `src/us/ui/results/claiming-card.js` (`gridHtml`, `shades`, `applyClaim`,
  `claimingCardState`), `src/us/index.html` (badge V222), `CLAUDE.md` (sanctioned writes), docs
- Test: `tests/unit/us/claim-text.test.js`, `test_claiming_card.js`

**Interfaces:**
- Consumes: B3's result.
- Produces: `claimPairCell(r, a, b) -> number` (Decision 7; for a result without a couple's survivor axis, the one cell of
  the pair); `claimSurvivorFirst(r) -> number | null` (the couple's survivor axis's first age, the cell Apply writes as
  `null`). `claimSurvivorFull` keeps its meaning and returns `null` for a couple.

- [ ] **Step 1: Write the failing text tests** on a hand-built couple result with survivor ages `[63..67]`, B the survivor:
  - `claimChoiceText` of `{ survivor: 66, a: 67, b: 62 }`: `"Partner A at 67, Partner B at 62; Partner B's survivor benefit at 66"`; with `survivor: 63`: `"...; Partner B's survivor benefit at 63 (as soon as it can start)"`; short `'67 / 62 / s66'`.
  - `claimApplyLabel`: `'Apply: A at 67, B at 62, survivor at 66'`.
  - `claimPairCell` (Decision 7b) returns `r.best.cell` for the pair holding it, even when another cell of the pair has a higher grid measure (a re-measured best); for any other pair the `claimPick` winner over grid measures, the current choice's cell on a tie, the lowest survivor start on a tie without it.
  - a pair holding the current cell whose shown cell is another survivor start: its label is that cell's difference, not "current".
  - `claimSameAge` reads each diagonal pair through `claimPairCell`.
  - Decision 7a layouts: with A `'deceased'` and B varied, the grid's rows are survivor starts and its columns B's starts, corner head `'Survivor ↓<br>B →'`; with A `'deceased'` and B `'collecting'`, one column of survivor starts, corner head `'Survivor at'` (the B3 hand case's shape).
  - Decision 7a text, survivor only (`{ survivor: 67, a: null, b: null }`): `claimChoiceText` `"Partner B's survivor benefit at 67"`, short `'s67'`; `claimApplyLabel` `'Apply: survivor at 67'`; `claimFixedLine` `"Only Partner B's survivor benefit start is searched: Partner A dies before a benefit could start and Partner B already collects."`; the legend's `"Rows: the age Partner B's survivor benefit starts at."`. Never "null" in any string.
  - Decision 7a text, survivor by B (`{ survivor: 66, a: null, b: 62 }`): `"Partner B at 62; Partner B's survivor benefit at 66"`, short `'62 / s66'`; `'Apply: B at 62, survivor at 66'`; the legend's rows and columns sentences.
  - in the pair-reduced grid, `shades` scales over the shown cells only (a hidden cell with the highest value does not set the scale's top).
  - `claimLegend` ends its axes part with "Each cell shows the pair with the best start for Partner B's survivor benefit. "
  - `claimSurvivorFirst` is 63; `claimSurvivorFull` is `null`.
  - a result without a survivor axis: every existing expected string is unchanged (the existing checks stay green).
- [ ] **Step 2: Run** the file. Expected: fail.
- [ ] **Step 3: Implement** the text, then the card: with both own axes varied `gridHtml` and `shades` take one cell per
  pair from `claimPairCell` (`shades` scaled over those shown cells); otherwise the Decision 7a layout, `gridHtml` taking
  its row and column keys and corner head from it (survivor rows by the varied partner's columns, or one column); a
  pair is outlined as current when it holds `r.current.cell`; the tooltip gains the survivor start through `claimCellTip`.
  `applyClaim` writes the key per Decision 8 beside the two start ages; the widowed branch is unchanged.
- [ ] **Step 4: Extend `test_claiming_card.js`:** B1's couple with wages and accounts as the script's couple; open, flush:
  the grid is A's ages by B's ages (not multiplied by the survivor ages); the headline names a survivor start; Apply writes
  `ssStartAgeA`, `ssStartAgeB` and the key (or `null` for the first age), the sidebar select shows it after `syncControls`,
  one Undo restores all three, and the rows change. With `ssBenefitBasisA` `'atClaim'` on the late partner the headline
  names no survivor start. With A dying at 62 (A `'deceased'`) the grid is survivor starts by B's starts. The 390x844 check.
- [ ] **Step 5: Run** `npm run analyze` (new exports `claimPairCell`, `claimSurvivorFirst`), `npm run build`,
  `node test_claiming_card.js`, `node test_ss_survivor.js`, `npm test`, `npm run test:ui`. Expected: pass.
- [ ] **Step 6: Docs and commit.** `README.md` (survivor modeling and the claiming card), `us-social-security.md` (the
  inputs, `survivorBenefitYearly`'s start, the axis, the pair reduction, Apply, the seed and fingerprint, and the "Not
  modeled" line about the fixed rule removed), `inputs-and-ui.md`, `test-inventory.md`, `CLAUDE.md` (the claiming card's
  Apply writes the new key; the survivor inputs' listener, `ss-survivor-inputs.js`, now writes two selects:
  `ssSurvivorStartAge` and `ssSurvivorCoupleStartAge`, in both places that entry appears). Commit `Claiming card: a couple's
  survivor start is searched and applied (US V222)`.

## Left out on purpose

- The pension coverage fix for a single person (PR #146, US V220 / Canada V104) and the light render's unsearched plan while
  a slider moves (the other two reports of 2026-12-05): separate changes.
- Canada.
- A longevity row for couples (owner decision 4 of the spec stands).
- Making `benefitIncomeAt` stop the late partner's benefit at the death: it would move cliff plans by cents for every plan
  with survivor modeling, and needs its own baseline change.
