# Bond reserve Step 6, PR 2: the US history search and its card — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The US history search searches the bond reserve's shape again, never below the bonds a Build plan owns now, and its card
names the reserve shapes that held up about as well in market history on the chosen goal, whether yours is one of them, and how close
the next shape came; the bonds tile stops showing an uncapped build above a "Capped at 20%" line.

**Architecture:** `history-search.js` gains three things: the owned-bonds floor (`bondFloorOf`, a standard run at each listed size; the
pair list drops sizes below it), a "near" phase after the coordinate passes that ranks every (size, glide) pair at the winner's other
settings (memo hits are free) and splits them into `near` (not materially beaten by the reference) and `next` (the best of the
rest), and `HISTORY_BOND_SEARCH = true`. The card (`plan-optimizer.js`) reads `near` / `next` and writes the shape lines. The tile
(`render.js`) changes per the owner's choice (O1).

**Tech Stack:** plain ES modules under `src/`, esbuild, Vitest, Playwright root scripts, the plain-Node scan `tests/history_draw_scan.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md`, "PR 2: the US search and card" (The search,
The card, PR 2 acceptance criteria), D1-D6, C6; Step 4's N6 (`docs/superpowers/specs/2026-12-12-bond-reserve-step-4-held-now-design.md`,
"N1-N6"); the owner's inputs in `docs/roadmap.md`, "Inputs for Step 6". Read the spec's PR 2 section and `CLAUDE.md` first.

## Global Constraints

- US only. No Canada file changes; Canada badge stays V111; `ui_canada.json` does not move. US badge V242 → **V243** (`src/us/index.html` `<h1>`).
- S1: the trigger, the sizing and the cap are not searched; every candidate runs with the user's values.
- `SEARCH_VALUES` unchanged: `bondYears: [0, 2, 3, 5, 7, 8]`, `bondGlideYears: [0, 5]` (the new default glide 5 is already listed; the
  user's own value is appended as today).
- Copy: never "optimal", "best for you", "recommended", "your optimal reserve". "held up ... in market history" wording; plain counts
  ("ran out in 2 more of the 64 histories"); a range of shapes named as pairs, never a range sentence; the goal named.
- Synthetic households only (public repo); never the owner's figures.
- Never `npm run snapshot:update` (or `--update` of any baseline) without the owner's OK.
- A bug found in `src/` is reported, not fixed in passing. Exact comparisons; never re-record a literal from an engine run; never edit a
  `makeCounter` total to make a suite pass (a moved count means a case to look at).
- Engine rules (CLAUDE.md): `history-search.js` reads only `ctx` / its arguments, builds every context with `newRunContext`, imports no
  store module; a new module-level mutable goes in `tests/engine-purity.json` (none is planned).
- After changing a module's exports or line-1 purpose comment: `npm run analyze`.

## Open decisions for the owner (asked before the build; the plan's recommendation first)

**Owner, 2026-12-15: every recommendation taken** (O1 (a) the capped reserve on the tile; O2 the user's own size when no listed size
holds the owned bonds; O3 the winner as the reference, revised to the automatic plan at the winner's settings; O6 adopt a better shape; O4 and O5 as written). Plan reviewed by Opus
(2 blocking, 10 should-fix, 5 minor), folded in.

- **O1, the bonds tile.** Today (`render.js:101-107`, `:216-224`) the tile's figure is the reserve at the end of the build (the row
  before retirement, uncapped: about $565k on the example household) and its line under it says "Capped at 20% of savings: 2.6 years of
  projected costs funded" (the first retired year holds about $277k). (a, recommended) **Show what the reserve holds once retired:**
  when the cap binds in the first retired year, the figure is that year's capped reserve (`reserveCappedAt`, in the display's dollars)
  and the line says "Capped at 20% of savings: 2.6 of 4 years funded; $565K is built before retirement and the rest moves to stocks at
  retirement". (b) Keep the figure, reword the line: "Built to $565K before retirement. Once retired it is capped at 20% of savings: 2.6
  years of projected costs." (c) Cap the build itself (an engine change; moves figures; not in this PR: reported as a follow-up either
  way, since today a later retiree sells brokerage stock to build bonds that the first retired year moves back). Default household
  measured 2026-12-15 (V242 build): the tile reads $430.9K (today's dollars; $565K nominal at 59), the line "Capped at 20% of savings:
  2.6 years of projected costs funded"; the bonds column falls to about $373K nominal at 60. In (a) `reserveCappedAt` is nominal at
  `capFirstYear`, so it goes through `displayValue` with that year's row (`year`, `cumFactor`), not the retirement row's.
- **O2, the N6 floor's measure.** (recommended) The smallest size in the size list (`SEARCH_VALUES.bondYears` plus the user's own,
  ascending, above 0) at which the engine holds every owned bond as reserve or bridge: one standard run of the user's inputs at each
  listed size (planMode `'off'`; the placement reads no plan), the first whose `ownedAbove` (each kind `Math.round`ed by the run) sums
  to at most $2. That is the slider readout's own rule (owned brokerage bonds fill the bridge first, N5), with no new engine field.
  Floor 0 unless Build, a reserve above 0 and a `bondNow*Pct` above 0. **If no listed size holds them all** (they exceed 8 years, or net
  sizing makes the target near 0 at every size because Social Security covers the reserve years), **the floor is the user's own size**:
  the search never goes below what the user has, and is not forced to 8 years. Stated as known limits (reported, not built): the floor
  is measured at the user's bridge (the bridge is searched without a floor, so a candidate with a smaller bridge pushes owned brokerage
  bonds above the reserve, counted as stocks); the floor ignores the cap (the placement is uncapped; at cap 20 the first retired year
  trims back, as the N1 readout already does). Candidate 0's own shape is exempt (it can be below the floor). The floor applies to the
  pair list and to the single-field `valuesFor('bondYears')` path alike.
- **O3, the near set's reference.** **Revised by the owner, 2026-12-15, after the build's measurement: the automatic plan at the
  winner's settings.** Every shape is ranked with the automatic plan at the winner's other settings, so every shape's stats, the
  winner's own shape included, are its point; the reference is the point at the winner's shape (`ref`). A shape is near when it is
  eligible and `historyBetter(ranking, ref.stats, x.stats, true)` is false; the winner's own shape is always near. When the winner is
  the automatic plan (`'auto'`, or a pass winner) the reference is the winner itself, as first built. When it is an applied plan
  (`'current'`) or a re-ranked trial plan (`'trial'`), the result's `nearRef` is `'auto'` and the card's next line adds "(each shape
  checked with the automatic plan at these settings)": its counts can differ from the table, which shows the winner. O6's adoption still compares with the winner.
  Measured on 48 draw households, both rankings (96 searches; 67 trial winners): a second shape is named in 41 searches instead of 21.
  The first build used the winner itself (narrower when a better-planned winner beats every automatic-plan shape).
- **O4, the near phase's cost and the budget.** The near phase is free (every pair a memo hit) whenever the passes converge, because the
  last no-change pass tried every pair at the final settings; it ranks new shapes only when `MAX_PASSES` ends on a change. It runs
  outside `HISTORY_BUDGET` (at most the pair list, 13 at the defaults). **On a budget hit it is skipped** (`near: []`, `next: null`; the
  card already says the search stopped at its limit): a near list around a winner the search never finished checking could name a shape
  that beats it. So every existing small-budget test and UI script is untouched. The near rankings count in `allSurvived` (they are
  shapes the card names). The progress estimate adds, in the settings phase, the pairs not yet ranked at the incumbent's settings when
  this pass is the last one possible, and keeps "the last step's estimate equals `ranked`".
- **O6, a better shape found in the near phase.** (recommended: **adopt it**) When the passes end on a change and the near phase ranks a
  shape that is eligible and materially beats the winner, that shape becomes the winner (as a fourth, pair-only pass would make it),
  and the shapes are classified again against it (its other shapes are already ranked: no new rankings). The re-rank of Optimize's
  trials runs after, at the new settings. The alternative (leave the winner, list the better shape as near or name it) would let the
  card say a shape "held up about as well" while it did better.
- **O5, copy details the spec does not fix.** A glide of 0 is "N years kept for life"; a held plan's shapes (the glide alone) "your N
  years moved to stocks over G" / "kept for life". A winner of 0 years from a reserve above 0 adds the spec's line "The starting reserve
  is a general shape; on this goal your plan did as well without one." and the near list, if it names reserves, still shows ("These
  reserve shapes held up about as well ...", 0 years named as "no reserve"). The "next" line follows the key that decides between the
  reference and `next` (`historyDecidingKey(ranking, r.nearRef.stats, next.stats, true)`; the reference per O3): survived "ran out in N more of the n histories"; failed years
  "fell short in N more years across the histories" (N at least 1 by the material tolerance); worst 10% "had a worst 10% about P% lower";
  median "had a median end value about P% lower" (P rounded to a whole percent, at least 1; when the winner's figure is 0 or below, no
  percentage: "had a lower worst 10%" / "a lower median end value"). No `next` (every shape near): no line.

## Review Focus

1. A Build plan with bond sliders set whose own size is below the floor (it owns more than its reserve): candidate 0 stays at its own
   size, the search tries no size below the floor and may move up; the near list names no size below the floor except candidate 0's own
   shape. A net-sized plan whose benefits cover the reserve years keeps its own size as the floor, never 8. (Task 1 tests.)
2. Ties the cap creates: at cap 20 sizes 5, 7 and 8 can rank the same in the maintained years; the near list may name several large
   sizes. Expected and truthful (they differ before retirement); the card lists them as pairs. (Task 4 measurement table shows it.)
3. A held plan (glide only) and a plan with no reserve and Build (pairs from 0): the card's shape lines read right in both. (Task 3 UI cases.)
4. The search finding nothing to change (candidate 0 wins) while other shapes are near: "Your plan already ranks best on this goal." is
   followed by the shapes line and "Your current reserve is one of them." (Task 3.)
5. An early status (`scenario`, `off`, `noHistory`), a search with no bond field searched (conversions only, held with 0 years) or a
   budget hit: `near` is `[]`, `next` null (`floor` 0 except on a budget hit), and the card shows no shape line. (Tasks 1 and 3.)

---

### Task 1: the floor, the near phase and `next` in the search (Opus)

**Files:**
- Modify: `src/us/core/optimizer/history-search.js`
- Test: `tests/unit/us/history-search.test.js` (new cases; `NEW_COUNT` rises by exactly the checks added)

**Interfaces:**
- Produces: `export function* bondFloorSteps(ctx, inputs)` (yields `{ kind: 'step' }`-shaped progress through the search's `step()`
  between runs when called inside the search; returns a listed size, the user's own size, or 0) and a plain wrapper `export function
  bondFloorOf(ctx, inputs): number` (drains it; tests and the scan); `bondPairsFor(inputs, at, floor = 0)` (pairs with `bondYears <
  floor` dropped, the 0-year pair included only when `floor === 0`); the result gains `floor` (number), `shapes` (every shape the near
  phase classified: `[{ bondYears, bondGlideYears, stats, eligible, near, isYours }]`, by size then glide), `near` (the `shapes` with
  `near` true, same order; the winner's shape always among them) and `next` (`{ bondYears, bondGlideYears, stats } | null`). Early
  statuses and a budget hit: `near: []`, `shapes: []`, `next: null` (`floor` 0 on an early status). A search where neither
  `bondYears` nor `bondGlideYears` is in `searched`: the same empty values, `floor` 0.
- For a held plan (`searched` has `bondGlideYears` without `bondYears`), the shapes are the glides at the held size (the glide list
  plus the incumbent's).

- [ ] **Step 1: failing tests.** In `history-search.test.js`, with `bonds: true` and small budgets as the file does. The existing cases
  and their counts must not move (O4: a budget hit skips the near phase).
  - `bondFloorOf`: a Build household, no bridge, retiring later, gross, with a reserve and `bondNowTradPct` set so the owned bonds equal
    about 3.4 reserve years reads 5 (the slider set in the test from the household's own `reserveYearToday`, read from a standard run, so
    no engine figure is pasted); at about 1.5 years reads 2; with every slider 0, with `bondStart: 'held'`, with `bondYears: 0`: 0; owning
    more than 8 years (slider 100 on a large traditional balance) reads the user's own size.
  - `bondPairsFor(inputs, at, 5)` contains no size below 5 and no 0-year pair; `bondPairsFor(inputs, at)` is unchanged from today.
  - The floored search (the 3.4-year household at its own 2 years, `fields: ['bondYears', 'bondGlideYears']`, `reRank: false`, a
    budget that does not hit): `r.floor === 5`; every `near`, `shapes` and `next` size is `>= 5` except candidate 0's own shape (2);
    `r.settings.bondYears >= 5` or `=== 2`.
  - Near and next: a household where two pairs tie within the margin (found by a scratch scan of the draw households at `4g5`, `reRank:
    false`, both rankings; the scan's choice and the household's name in the case's comment). With `w = r.stats.winner`: the winner's
    shape is in `near`; `near.length >= 2`; every `near` entry `x` has `historyBetter(ranking, w, x.stats, true) === false` and
    `eligible`; `next` is not in `near`, `historyBetter(ranking, w, r.next.stats, true) === true`; no eligible non-near shape `o` in
    `r.shapes` has `historyBetter(ranking, o.stats, r.next.stats, false) === true`; exactly the user's shape has `isYours`.
  - Early statuses (the file's first case) and a conversions-only search (`bonds: false`): `near []`, `shapes []`, `next null`,
    `floor 0`. A budget hit (an existing small-budget case): `near []`, `next null`.
  - O6 (adopt): if the scratch scan finds a household where the passes end on a change and the near phase adopts a better shape, a case
    asserting the winner is then not materially beaten by any eligible shape; if none is found in the draw and income sets, say so in the
    commit message and test it through `MAX_PASSES` only if a test-only option already exists (none is to be added for it).
- [ ] **Step 2:** `npx vitest run tests/unit/us/history-search.test.js` — the new cases fail.
- [ ] **Step 3: implement.**
  - `bondFloorSteps` per O2: each run as `endValueOf` builds its run (`runSourceFor(ctxOver({ ...inputs, bondYears: s }, 'off',
    null))`, then `runProjection`), reading `ownedAbove` (null: no placement ran, floor 0).
  - The floor is computed once, after the early statuses, only when `bondYears` is in `searched`; `perPass`, every `bondPairsFor` call
    and the `valuesFor('bondYears')` path pass it (candidate 0's own value exempt).
  - The near phase, after the coordinate passes and before the re-rank, skipped on `budgetHit`: the shapes (the full pair list at
    `floor`, plus candidate 0's own shape; for a held plan the glides) each through `point({ ...inc.settings, ...shape })` (memo hits
    free). `phase = 'near'`. Classification and `next` per O3; O6's adoption (then reclassify).
    `next` = the best eligible non-near shape by the fine order (`historyBetter(..., false)`; ties keep list order).
  - The estimate per O4. `allSurvived` counts the near rankings.
  - Line 1's purpose comment and the `HISTORY_BOND_SEARCH` comment name the floor and the near shapes; the flag stays `false` in this task.
- [ ] **Step 4:** the file's suite passes, then `npx vitest run tests/unit/us/history-search.test.js --sequence.shuffle`.
- [ ] **Step 5:** `npm run analyze` (new exports), commit "Bond reserve Step 6 PR 2: the owned-bonds floor and the near shapes in the history search".

### Task 2: the search switched on (Sonnet)

**Files:**
- Modify: `src/us/core/optimizer/history-search.js` (`HISTORY_BOND_SEARCH = true`; its comment), `tests/unit/us/history-search.test.js`
  (the Step 0 checks at `:109` and the "default search searches conversions only" case at `:216` become the switched-on checks:
  `HISTORY_BOND_SEARCH` true, `searchedFields(inputs)` with no second argument lists the bond fields), `test_plan_optimizer_history.js`
  (case 2b, which checks the default searches conversions only: it now checks the default searches the bond settings; any case whose
  budget or household was picked for "conversions only" passes `bonds: false` explicitly, with a comment), `tests/history_draw_scan.mjs`
  (the search line gains `floor`, `near` as `<size>g<glide>` keys and `next` with its stats; and a `--search-bond <size>g<glide>` option that sets the searches' starting `bondYears` / `bondGlideYears` in `searchPatch`, because `draw-households.mjs` pins `PRE_STEP6_BOND` and `bondYears` 5, so without it candidate 0 is `5g0` and size 4 is not in the pair list).
- Any other test that calls the search without `bonds` (`grep -rn "historySearchSteps\|__test_planSearch\|histSurvive\|histWorst" tests test_*.js`):
  either already passes `bonds`, or is listed in the commit message with the line it now passes.

- [ ] **Step 1:** flip the flag; run `npx vitest run tests/unit/us` and `npm run build` then `node test_plan_optimizer_history.js`; list
  every failure.
- [ ] **Step 2:** for each failure: a check of the default being off becomes the check of it being on; a case that exists for another
  reason passes `bonds: false`. No expected figure is re-recorded.
- [ ] **Step 3:** both green; `npm test` green (the snapshots must not move: no snapshot runs a history search; if one moves, stop and report).
- [ ] **Step 4:** commit "Bond reserve Step 6 PR 2: the bond settings back in the history search".

### Task 3: the card (Sonnet)

**Files:**
- Modify: `src/us/ui/results/plan-optimizer.js` (`historySummary`, and the Apply note), `src/us/index.html` (badge V243; the card's tip
  text if it says the bond settings are not searched: `grep -n "not searched\|bond" src/us/index.html` near `planOptimizer`)
- Create: `test_history_bond_range.js` (root Playwright, held pages as `test_plan_optimizer_history.js` holds them)

**Interfaces:**
- Consumes: the result's `near`, `next`, `shapes`, `stats.winner`, `floor`, `searched`, `from`, `ranking`, `settings` (Task 1); `HISTORY_LABEL`.

- [ ] **Step 1: the copy (exact strings; `GOAL` = `HISTORY_LABEL[r.ranking]`; a shape `s` written by `shapeText(s)`: "N years moved
  to stocks over G" / "N years kept for life" (O5) / "no reserve" at 0; a held plan writes the same with the held size).** After the
  existing lines of `historySummary`, when `r.near.length > 0`:
  - two or more: `These reserve shapes held up about as well in market history on the goal '${GOAL}': ${shapes.join('; ')}.` (shapes
    by size then glide; the second and later drop the repeated "moved to stocks": "3 years over 5", as the spec's example).
  - one: `This reserve shape held up best in market history on the goal '${GOAL}': ${shapeText(s)}.`
  - yours (`near.some(x => x.isYours)`): two or more `Your current reserve is one of them.`; one `It is your current reserve.`
  - next (O5; compared with `r.nearRef.stats`, the reference per O3): `The next shape, ${shapeText(next)}, ran out in ${d} more of the ${n} histories.` / `..., fell short in ${d} more years
    across the histories.` / `..., had a worst 10% about ${p}% lower.` / `..., had a median end value about ${p}% lower.` When
    `r.nearRef.kind === 'auto'` (the winner is an applied or re-ranked plan) the sentence ends `... (each shape checked with the
    automatic plan at these settings).` instead of the bare period.
  - no reserve wins (`r.settings.bondYears === 0 && r.from.bondYears > 0`): `The starting reserve is a general shape; on this goal your
    plan did as well without one.`
  - Apply note, when two or more and Apply is offered: `Apply sets the first shape the search ranked; the others held up about as well on
    this goal, so you can set one yourself under Retirement bonds.` (In `#planOptimizerApplyNote` or the summary's end: whichever the
    card already uses for a standing note; `applyNote` is cleared on render today, so append to the summary.)
- [ ] **Step 2: the root script `test_history_bond_range.js`.** Synthetic households, small budgets, `bonds` on (the default now).
  Cases: (1) a multi-shape result: the summary contains the shapes sentence with the goal label, every `near` shape's text, "Your current
  reserve is one of them." exactly when the hook's result marks it, the next line's count equal to `stats.winner` against `next` from the
  hook's result; (2) a single-shape result; (3) a no-reserve winner from a reserve (find the household in Task 1's scratch scan; if none
  exists at a small budget, build the result through the hook on a household where 0 years wins and say so in the comment); (4) a held
  plan's glide shapes; (5) Apply sets the winner's size and glide, Undo restores them; (6b) one click of `#planOptimizerSearchBtn` with no `__test_setHistorySearchOpts` (the default, bonds on, budget 100), run to its end
  with `__test_flushHistorySearch`, on a fast household: the result is drawn with its shapes (Task 2 review: no UI case finished a
  default search); (6) no word "optimal", "best for you" or
  "recommended" in the card's text; (7) 390 px: no horizontal scroll. Each check reads the hook's result and the DOM, never a pasted engine figure.
- [ ] **Step 3:** `npm run build`, `node test_history_bond_range.js`, `node test_plan_optimizer_history.js`: pass.
- [ ] **Step 4:** commit "Bond reserve Step 6 PR 2: the card names the reserve shapes that held up (V243)".

### Task 4: the bonds tile (Sonnet; after the owner's O1)

**Files:** `src/us/ui/results/render.js` (`:101-107`, `:216-224`); `test_bond_reserve.js` (extend); `test_bond_net.js:66` (asserts `/^Capped at 10% of savings/` on `#bondLadderSub`: updated to the chosen wording, the same check otherwise).

- [ ] **Step 1:** a failing case in `test_bond_reserve.js` on the default household (the new defaults, a later retiree where the cap
  binds): the tile per O1 (a: the figure equals the first retired year's capped reserve in the display's dollars, read from
  `window.fireProjectionRows` / the hook, and the line names the build; b: the line names the build figure and the cap). A household
  where the cap does not bind keeps today's figure and line.
- [ ] **Step 2:** implement; `npm run build`; the case passes; `test_bond_reserve.js` whole passes.
- [ ] **Step 3:** `ui_us.json` will move (the tile's text). Note it for the owner's snapshot OK (Task 6); commit "Bond reserve Step 6
  PR 2: the bonds tile names the build and the capped reserve".

### Task 5: the measurement (Opus)

- [ ] **Step 1:** the 48-household search at the new defaults: `node tests/history_draw_scan.mjs` on the draw and the income sets, both
  rankings, searches on, `--search-bond 4g5 --search-trigger 10 --search-cap 20 --search-sizing gross`, `--sizes` unset, run in the background (log to the
  shared notes folder's `step6-pr2/`). Every status `ok`, no `budgetHit`; median and maximum seconds per search. Today's median for the
  comparison: run the same command on `origin/main` (bond search forced on through `bonds: true`, which the scan already passes, at the
  same defaults) — the spec's 3.2 s is Step 4's, at the old defaults, and is quoted beside it.
- [ ] **Step 2:** if the median rises more than 1.5 s over main's, stop and tell the owner before the PR (spec AC).
- [ ] **Step 3:** no scan household sets the bond sliders, so the measurement does not exercise the floor (said in the reference
  section; the floor is covered by Task 1's cases). The table for `docs/reference.md`: per set and ranking, the winners' shapes tallied (as Step 3's search table), the
  near-list lengths (median, max), how often the user's default `4g5` is near, how often 0 years wins, the next shape's distance.

### Task 6: docs, verification, snapshots

- [ ] `README.md`: the history search's feature line names the reserve shapes and the "held up in market history" framing.
- [ ] `docs/architecture/cliff-plan.md` ("The history goals"): the bond settings are searched again (Step 6 PR 2), the floor, the near
  phase, `near` / `next`; `engine.md:249`: the sentence that the search does not search the bond settings becomes that it does (PR 2);
  `test-inventory.md`: `test_history_bond_range.js`, and its line on `history-search.test.js` ("the bond settings off by default") updated.
- [ ] `docs/reference.md`: "Bond reserve Step 6 (PR 2): the US search and card" with the decisions (O1-O5 as the owner chose), Task 5's
  table and times, the tile change, what moved. `docs/roadmap.md`: the bond entry says PR 2 built; next the Canada series.
- [ ] `npm test` and `npm run test:ui`. Only `ui_us.json` may move (the tile, the card's tip if changed): ask the owner's OK, then
  `npm run snapshot:update`, confirm `us.json`, `legacy_state.json`, `canada.json`, `ui_canada.json` unchanged; `npm test` again.
- [ ] Mobile 390 px on the card and the tile (`scrollWidth > clientWidth` false).
- [ ] Final whole-branch review (Opus), then the owner's go before pushing.
