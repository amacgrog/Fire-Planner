# Ranking plans on market history (US plan optimizer), and a conversion fix

Status: Part 3 built (V235, 2026-12-10); design 2026-12-08; Part 2 dropped 2026-12-09 (owner; see Part 2); order revised 2026-12-10 (owner; see Order). US only (the plan optimizer card has no Canada counterpart). Owner decisions are marked
**(owner)**; calls the author made and the owner can overturn are marked **(author's call)**.

## Why

The automatic plan, the per-year conversion sizing and Optimize all choose on one deterministic projection (fixed returns).
A review on main `1189d8ae` (US V229, 2026-12-08) found:

- Within its own model the automatic plan is close to the best a brute-force search finds: the yardstick (`tests/yardstick.mjs
  --objectives endValue`, free and `--hold-bonds` identical) puts it 0.1-4.9% below reference A (CA couple at 75 the worst;
  moved to the backlog in `docs/roadmap.md`).
- Beyond that projection it is mixed. A scratch check on 69 grid households (every 4th conversions-on household of
  `scanHouseholds`, plus the three gap households at 95; the automatic plan against no steering and against conversions off,
  over every historical start year and with death at 75 / 85): the automatic plan wins the historical median in 53 of 69, but
  its worst-10% historical outcome is lower than conversions-off in 25 (up to -$386k real) and its success rate lower in 5.
  Converting pays tax now for a gain later, which hurts in bad sequences and early deaths; nothing in the planner weighs that.
- Re-measure (2026-12-10): 99 households (every 4th conversions-on `scanHouseholds` household plus the 3 gap cases at 95), the
  automatic plan against the conversions-off plan over every historical start year, 0.1% tolerance; old main `1189d8ae`, PR 1
  (#158), PR 1 + #159 (current main):

  | | old main | PR 1 | PR 1 + #159 |
  |---|---|---|---|
  | Worst 10% lower than conversions off (households) | 24 | 23 | 19 |
  | Total worst-10% shortfall, real | $3.67M | $3.64M | $2.99M |
  | Success rate lower than conversions off (households; in each, by one start year) | 11 | 11 | 9 |

  Largest shortfall: $386k -> $364k real (single person, 58, 401(k) $1,500k, taxable $2,000k). Median better / worse: 50 / 14 -> 49 / 11.
  PR 1 + #159 narrowed the gap but did not close it, which is the case for Part 3. This sample (99) differs from the scratch
  check's (69), so its counts are not comparable with that bullet's 25.
- Optimize's two objectives, measured on 192 grid households (every 8th, half conversions off, half on), winners re-run over
  history:

  | Objective | Beats the automatic plan | Worst 10%: higher / lower | Success: lower / higher |
  |---|---|---|---|
  | After-tax end value, conversions off | 40 of 96 | 29 / 8 | 1 / 0 |
  | After-tax end value, conversions on | 21 of 96 | 14 / 2 | 0 / 0 |
  | Lifetime tax + healthcare, conversions off | 77 of 96 | 28 / 16 | 6 / 4 |
  | Lifetime tax + healthcare, conversions on | 80 of 96 | 10 / 34 | 7 / 3 |

  Lifetime tax + healthcare ignores the tax left in traditional accounts at the end, so it mostly "wins" by converting less, and
  with conversions on it more often lowers the worst-case outcome and the success rate.
- The automatic plan's no-conversion candidate (S3 item 3, PR #72) is weaker than turning conversions off: it is the `none`
  family (no stay-unders) with `'none'` at every sizable age, while conversions off gets its own full plan. Grid MFJ 58 (250k +
  250k, 300k taxable, 60k spending, conversions on): automatic plan 840,116 real; conversions-off planning 851,890 (stay under
  `aca400` at 62-64); conversions off with no plan 772,334.
- The conversion sizes stop at the top of the 10% bracket. A conversion that only uses the standard deduction (taxable income
  0, no federal tax) is not offered, though it is free in a low-income year unless it costs ACA credit, Medicaid, state tax,
  0% long-term-gains room or Social Security taxation, all of which the engine already prices. (Part 2; dropped 2026-12-09: after #159 the existing sizing targets cover these years.)

People retire with different goals: the most money left, the best odds of not running out, or the best worst case. The owner
wants each to be a choice, and the plan found for it to be appliable.

## Goals

1. Two new rankings in the plan optimizer card, judged over every historical start year **(owner)**:
   - **"Survive the most market histories"**: the most start years that never run out, then the best worst-10% outcome, then
     the median.
   - **"Best worst case"**: the best worst-10% outcome first, then the most start years survived, then the median.
2. With either history ranking, Search also tries the bond reserve settings and conversions on / off **(owner)**, and Apply
   sets the winning settings and the plan in one undoable step.
3. Remove "Lifetime tax + healthcare" from the card; keep "After-tax end value" **(owner)**.
4. The automatic plan's no-conversion candidate becomes the full conversions-off plan **(owner)**.
5. (Dropped, 2026-12-09: Part 2.)
6. A "buy the bonds now" choice beside "build closer to retirement", for bonds not already held, in both countries; the history
   search tries both **(owner)**. It comes last (Part 2b), and only if Part 3 shows that bond timing matters.

## Order (owner, 2026-12-10)

1. Remove "Lifetime tax + healthcare" (Goal 3; done in the PR that revised this order; plan
   `docs/superpowers/plans/2026-12-10-remove-lifetime-cost-goal.md`).
2. Part 3, the history search, on the existing bond settings (`bondYears`, `bondTradPct`, `bridgeBondYears`) and conversions
   on / off, without `bondStart: 'now'`.
3. Part 2b ("buy the bonds now") last, and only if the history search shows bond timing matters; it would then be one more
   value for the search.

Part 1 is merged (#158); Part 2 was dropped (#160).

## Non-goals

- Retirement bonds in the brokerage account **(owner: rejected)**. The bridge reserve stays the only brokerage bond holding.
- Gain harvesting (removed in V51 as negligible; `docs/reference.md`, "Gain harvesting removed"). Not rebuilt.
- Monte Carlo ranking. The card keeps reporting the Monte Carlo rate; it never chooses.
- History in the automatic plan's own keep rule (seconds per keystroke; it would also take away the choice of goal).
- Closing the CA-at-75 sizing gap (backlog).
- Canada.

## Anti-goals

- A history ranking that quietly lowers the share of start years survived below today's plan: "Survive the most" must never
  return a plan with fewer surviving start years than the automatic plan at the current settings, and "Best worst case" never one
  with a lower worst-10% outcome.
- A Search that freezes the page. It runs in timer slices with a progress line.
- An applied history plan that silently goes on being used after the inputs moved far from where it was checked (below).
- Setting or clearing "bonds already held", which describes the user's accounts rather than a choice (below).

## Constraints

- Engine rules (CLAUDE.md): the search is an engine module (`src/us/core/optimizer/`), context first, no store import, variants
  through a `contextFor` factory, one context shape (`newRunContext`), no module-level mutable unless registered.
- History runs are the historical view's: the bucket strategy, one run per start year with a full run of data (55-65 start
  years for the grid's ages), as `runHistoricalCyclesWith(ctx)` (`src/shared/core/projection/simulate.js`) does. That function
  is store layer (it imports `store.js`; `tests/engine-purity.json` lists `simulate.js` among the adapters), so the engine search
  cannot call it: **(author's call, builder check)** the search takes a `historyFor(ctx)` runner from its caller (as variants take
  a `contextFor` factory); the UI passes one built on `simulateHistoricalWith` over every start year that returns, per start
  year, the sim and its own path context (`pathContext`), which `runHistoricalCyclesWith` does not return today. The search
  does not go through the 8-entry history cache (`RESULT_CACHE_LIMITS.hist`): 100 candidates would only evict the view's entries.
- Cost, measured in Node (warm JIT except the first planning): a planning 200-700 ms on the gap households (the browser gate
  figures are about 120 ms), one history run (all start years) 180-290 ms. A candidate is a planning plus a history run, about
  0.4-1 s; an exhaustive grid of the bond settings (about 96 combinations) would take a minute or more, so the search is a
  coordinate search (below).
- Snapshots: Part 1 moved projection numbers (merged as #158); Part 3 changes no number until a plan is applied.
- Version badge bump (US) in every PR with a user-facing change; README and `docs/architecture/cliff-plan.md` updated in the same
  PR.

## Approaches considered (for Part 3)

- **A. Two more rankings in the plan optimizer card (chosen by the owner).** One place to choose a goal, one Apply, reuses the
  stored plan. Search gets slower (tens of seconds) and Apply now also changes inputs.
- **B. A separate "stress-tested plan" card** whose Apply only changes settings and lets the automatic plan rebuild (as the
  claiming card does). Simpler, but a second optimizer card, and it cannot hold Optimize's own plan changes.
- **C. History inside the automatic plan's keep rule.** Rejected: seconds per keystroke, and no choice of goal.

## Part 1: the full conversions-off candidate (its own PR, first)

Today `computeCliffPlan`'s sizing block measures `noneAll` (the `none` family, `'none'` at every `sizedConvAges` age) at the
user's bracket and keeps it by `bracketCandidateBetter` (`src/us/core/projection/run-projection.js`, "The no-conversion
candidate").

Change: the candidate is the conversions-off household's own automatic plan, carried into the conversions-on run. Plan the
working copy `{ ...inputs, rothConvEnabled: false }` (its own `computeCliffPlan`, no search over brackets since nothing
converts), take its kept plan's `intents`, `family`, `orders`, `orderPhases`, `splits` and `levers`, and measure
`makePlan({ ...those, bracket: from, bracketFrom: from, mult: useMult, conv: noneAll })` through `apply` on the conversions-on
inputs. Keep rules unchanged (`bracketCandidateBetter`, then the existing no-conversion floor). Report fields
`noConvTried` / `noConvKept` unchanged in meaning. **(author's call, builder check)** The new measure replaces `noConv`
everywhere it is read: the no-conversion step, the no-conversion floor, and the conversion start search's chain (where
`offEnd` becomes `noConv`, around run-projection.js 4147-4163). It is one candidate ("what conversions off would do"), so every
reader should see the stronger one; the start-search movers are part of this PR's snapshot list.

Builder's notes:
- The conversions-off planning reads no `ctx.inputs.storedPlan` (planning copies already null it in Optimize; check the
  automatic path too).
- `apply` of the carried intents on the conversions-on inputs should reproduce the conversions-off run whenever `'none'` covers
  every conversion age; if a residue remains (an IRA-basis year converting its free basis, a year outside `sizedConvAges`), the
  candidate is still valid, just not identical: measure it, do not assume it.
- Acceptance: grid MFJ 58 above ends at least at 851,890 real; the conversions-off-beats-automatic count on the review sample
  (3 of 69) goes to 0 or is explained per household. Cost: one more planning per conversions-on planning (it replaces the one
  `apply` run); measure against the 250 / 350 ms gates (`docs/architecture/cliff-plan.md`) and, if over, run the
  conversions-off planning with `search: false`. Every conversions-on planning that runs the sizing block now nests this
  planning, Optimize's sized re-plannings and the history search's variants included: memoize it per `computeCliffPlan` call
  family the way `offMemo` is (a caller-owned map keyed by the conversions-off inputs' JSON, passed by `optimizePlan` and the
  history search to their plannings), and record Optimize's time against the +40% gate.

## Part 2: the deduction-only conversion size (its own PR, second)

**Dropped (owner, 2026-12-09).** Built on the local (never pushed) branch `claude/optimizer-plan-quality-pr2-c466db` (`deductionRoom`, commit 2eee3a24,
reverted) and measured on 105 synthetic households (every 4th conversions-on scan-grid household, the gap households at 75 and 100,
RI held, start-search H with and without a crash, MFJ 58), full automatic planning with and without `'b0'`: ranked as one more
candidate it took the per-year shortlist slot from better whole-run targets (RI held depleted at 92 instead of 93); walked after
the existing walks it changed 4 plans: 101 unchanged, MFJ 66 +0.335% and MFJ 58 +0.187%, start-search H -0.092% (its start chain
kept 61, under the 0.1% keep margin), no depletion or home-draw age moved, median 0. After #159 (the fill counts dividends and
gains) the per-year sizing's existing targets already cover the deduction-only years. Details: `docs/reference.md`, "Optimizer
plan quality, PR 2 dropped". Part 3 is next (owner's order of 2026-12-10).

A new per-year sizing target `'b0'`: **the largest conversion that adds no federal income tax** that year, capped at
`convertible`. **(author's call, builder check)** It is found by bisection on the federal part of `taxFor` (the year's profile, the
conversion as `traditionalExtra`), not by `bracketTop`: `solveRothConversionTop` returns 0 for `bracketPct === 0`
(src/us/core/withdrawals/roth-conversion.js:47), `bracketCeilingReal(0, …)` matches no bracket, and its deduction is
deliberately conservative (no senior deduction) and household-summed. `taxFor` already knows every deduction (standard or
itemized, the senior deduction) and both returns in a two-return year, so "no added federal tax" is the household's true
room in every filing case. State tax, ACA credit and the other costs are left to the target's score, as for every target. A new
resolver branch `'b0'` calls a new `deductionRoom` callback the conversion block passes beside `bracketTop`. It is one more
candidate in `choose`'s per-year sizing and the whole-run pass, ranked as every target is. (0 keeps its meaning "no conversion"
in `rothBracketByAge`; `'b0'` is a `conv` target only.)

**(author's call)** It is a sizing target only: not in `BRACKET_CANDIDATES` (the flat-bracket search, the flat-bracket card and
the sidebar select keep 10-35%). Reason: the deduction-only size matters in individual low-income years, which is what
per-year sizing chooses; a whole-window 0% flat bracket is the same as per-year `'b0'` everywhere, and adding it to the flat
list costs a planning per bracket. `convTargetOk` (stored-plan validator) accepts `'b0'`; `scheduleWhy` gets its line ("Used
the standard deduction only"); `convZeroBy` unchanged.

Acceptance: a Vitest household whose early years have unused
deduction converts exactly that room in those years when nothing else (ACA credit, state tax) outweighs it, and a Texas ACA
household where the premium credit loss outweighs it does not.

## Part 2b: buy the bonds now, or closer to retirement (last, only if Part 3 shows bond timing matters; both countries)

This part is built only if the Part 3 search, on the existing bond settings, shows that when the bonds are bought matters; until
then Part 3 does not use `'now'` or `bondNowMaxPct`.

Today `bondStart` is `'build' | 'held'` in both countries (one shared control, `src/shared/ui/inputs/bond-start-buttons.js`).
`'held'` is a fact (the entered balances already include the bonds). `'build'` moves stocks into bonds linearly over the last
`ceil(max(bondYears, bridgeBondYears))` years before retirement (`planBondLadder`, `src/shared/core/withdrawals/bond-ladder.js`;
a plan that retires this year builds over its first retired years). There is no way to say "buy them now" **(owner, 2026-12-08:
the search should try buying now against building closer to retirement when the bonds are not already held)**.

- **The input.** `bondStart` gains a third value, `'now'` (`FIELDS` `values: ['build', 'held', 'now']`, fallback `'build'`, in
  both countries). The control becomes a checkbox "Bonds already held" (`'held'`) and, when it is unchecked, a switch "Buy the
  bonds: now / closer to retirement" (`'now'` / `'build'`). The default stays `'build'`, so no existing plan moves.
- **What `'now'` does (owner, 2026-12-08: two caps, so "now" is affordable early on and adds no surprise tax bill).** Each
  year before retirement the retirement reserve is topped up to the smaller of:
  1. **the bond share cap**: `bondNowMaxPct` (a new input, "Most in bonds before retirement", percent of the invested money:
     brokerage, traditional, Roth and the bonds themselves; cash left out), and
  2. **the reserve target**: the full `bondYears` of retirement spending (`ladderTarget`, as the build aims for).
  So a household early in its planning holds a modest share in bonds that grows with the portfolio and stops at the target; a
  household near retirement reaches the target. In the build window the larger of this and the build schedule applies, so
  `'now'` is never behind `'build'` at retirement.
- **No tax from `'now'`.** Its purchases are swaps inside the traditional and Roth accounts only (`fillSplit`, by the
  `bondTradPct` split), never a brokerage sale: the build's last resort (selling brokerage stocks when the retirement accounts
  cannot hold the reserve, `rotateIntoBondLadder`) and the bridge reserve's brokerage purchase keep the build's timing. So
  `'now'` changes no year's tax; where the retirement accounts are too small for a cap, it holds what they can and the existing
  note under the slider says so. Bonds bought are never sold back to stocks when the cap falls (a market drop): the cap limits
  buying only.
- **The new input.** `bondNowMaxPct`, 0-100, **(author's call)** default 20, shown only with `'now'`; a `FIELDS` entry with
  `min` / `max` in both countries. For a plan that retires this year, `'now'` buys the whole target in year 0 (capped by what
  the retirement accounts hold) rather than over the first retired years.
- **The fingerprint and seeds (corrected after the Fable review).** The Monte Carlo seed leaves `bondStart` out by name
  (`src/shared/core/projection/simulate.js:68`); the plan fingerprint counts it only away from `'build'`
  (`src/us/ui/results/plan-optimizer.js:71`), so `'now'` enters the fingerprint, as `'held'` does. `bondNowMaxPct` is left out
  of the seed by name (both countries) and counted in the fingerprint only when `bondStart === 'now'`, appended last, so no
  existing seed or saved plan changes.
- **Search (Part 3, if Part 2b is built).** When the user's setting is not `'held'`, `bondStart` is a searched setting with the values `'build'` and
  `'now'`; `'held'` is never searched or applied.

Acceptance: `'build'` and `'held'` runs are byte-identical to today (snapshots unchanged); a Vitest household 10 years from
retirement with `'now'` holds `min(cap x invested, target)` in bonds from year 0 and the full target at retirement on the
standard projection, with every year's tax equal to the `'build'` run's in the years before the build window; a household
whose retirement accounts are smaller than the cap holds only what they can; a household retiring this year holds the whole
target from year 0.

## Part 3: history rankings in the plan optimizer card

### The rankings (engine, `src/us/core/optimizer/history-rank.js`, new)

For a candidate (inputs variant + plan), one `historyFor(ctx)` run over the variant's context with `planMode: 'apply'` and
the candidate's plan. Per start year, the outcome is the real after-tax end value: `afterTaxEndValueUS` priced on **that start
year's own path context** (its `taxFactors`, as `pricingContextFor` in `src/shared/core/projection/run-source.js` says a
historical run is priced), divided by the last row's `cumFactor`; a start year that runs out counts 0. **(author's call, builder
check)** The review's figures used the standard context instead; they are directional, and the PR re-measures its baseline
with this pricing. From the outcomes:

- `survived`: start years with no `depletedAge` (an integer, compared exactly);
- `worst10`: the 10th-percentile outcome (sorted ascending, index `floor(0.1 x (n - 1) + 0.5)`, the review's definition);
- `median`: the 50th percentile, same rule.

Comparisons: money by more than `max($1, 0.1% of |the better value|)` (the planner's tolerance), counts exactly.
- **"Survive the most" (`histSurvive`)**: more `survived`; then higher `worst10`; then higher `median`.
- **"Best worst case" (`histWorst`)**: higher `worst10`; then more `survived`; then higher `median`.

Ties keep the earlier candidate in search order (the current settings first), so an even result changes nothing.

**The deterministic rule still applies (author's call, builder check).** A candidate is ranked only if, on the fixed-return run
of its own inputs, it neither runs out nor first draws on the house earlier than the automatic plan of those inputs (the rule
every plan meets today, and the first two verdicts of the stored-plan guard). Without it a winner could be applied and then
dropped by the guard at the next planning.

**(author's call)** When fewer than 90% of start years survive, `worst10` is 0 for every candidate and "Best worst case"
falls through to `survived`; the card says so ("Fewer than 9 in 10 market histories last; ranked by how many do").

### The search (engine, `src/us/core/optimizer/history-search.js`, new)

`historySearch(ctx, contextFor, { ranking, budget })`, sliced (a generator or a step function the UI drives, as the claiming
search is: `src/us/core/optimizer/claim-search.js`, `claimSearchSteps`).

Settings searched (each only when it can change the run; **(author's call)** for the values):
- `bondYears` (retirement bonds): 0, 2, 3, 5, 7, 8, and the current value;
- `bondTradPct`: 0, 50, 100, and the current value (only when the household has both traditional and Roth money);
- `bridgeBondYears`: 0, 2, 4, 6, and the current value (only when a partner is under 59 1/2 at retirement);
- `bondStart`: `'build'` / `'now'`, **only if Part 2b is built** (order item 3; until then `bondStart` is not searched). Then only when
  the setting is not `'held'`, and only when the reserve is not yet built: before retirement or retiring this year; and with
  `'now'` its cap `bondNowMaxPct`: 10, 20, 30, 40 and the current value;
- `rothConvEnabled`: on / off (only when on today).

Each settings variant gets its own automatic plan (`computeCliffPlan` on the variant, the bracket search and sizing on; Part 1
included). Coordinate search: start from the current settings; in a pass, for each setting in the order above, try
each other value, keep a strict win by the ranking; at most 3 passes; stop on a pass with no change. Then, at the winning
settings, Optimize's multiplier trials (the existing `optimizePlan` search, its unsized trials and sized re-plannings) are
re-ranked by the history ranking instead of the end value: each trial plan gets a history run; the best by the ranking
replaces the automatic plan when it strictly wins.

Budget: the search reports progress (`done / estimated`) and stops at `budget` candidates (default 100, I8 below; author's call),
returning the best so far and `budgetHit`. The budget is a safety stop, not a search length: one pass tries about 14 settings
values (6 bond-year values, 2-3 splits, 3-4 bridge values, conversions off), so three passes are about 42 and Optimize's
re-ranked trials about 17 more; most searches end well before the budget because a pass changes nothing. The PR measures how often the
budget is hit on the grid sample; a "Quick / Thorough" choice (as the conversion start search has) is added only if it is hit
often. Estimated wall time in the browser: 10-40 s for the gap households (to be measured;
the PR records the figures).

Result: `{ ranking, settings (the winning values of the searched fields), changed (the fields that differ from the inputs),
plan (the winning plan, or null when it is the automatic plan at those settings), stats: { survived, n, worst10, median } for
the winner and for the current (automatic plan, current settings) }`. A winner equal to the current one returns
`changed: []` and `plan: null` ("Your plan already ranks best").

The floor (anti-goal): candidate 0 is what runs today at the current settings: the applied plan when the guard keeps it in
use, else the automatic plan (as `optimizePlan`'s `current` / `base`) **(author's call, builder check)**. A candidate replaces
it only by a strict win, so "Survive the most" never returns fewer surviving start years and "Best worst case" never a lower
`worst10` than what the dashboard runs now, and "Now" in the card is candidate 0. When an applied plan is in use, the
automatic plan at the current settings is also tried (candidate 1), so Apply can return to it.

**A market scenario** (`inputs.marketScenario`): the history runs ignore it (as the historical view does), so the search plans
and ranks every variant with the scenario removed **(author's call, builder check)**, and the card says "Ranked on market
history; your market scenario is not used here." Apply leaves the scenario setting as it is.

**"Held" is not searched (owner, 2026-12-08).** `bondStart: 'held'` means the accounts you entered already include the bonds
(nothing sold, no tax). That is a fact about your accounts, not a choice: the search never sets or clears it. When it is not
held and Part 2b is built, the search tries buying now against building closer to retirement.

### Apply and the stored plan

Apply is one `applyEdit('Applied plan', fn, { toast: true })`: it sets the changed fields (`bondYears`, `bondTradPct`,
`bondStart` (`'build'` / `'now'` only) and `bondNowMaxPct` (both only if Part 2b is built), `bridgeBondYears`, `rothConvEnabled`) and `storedPlan` together, so Undo reverts all of it. When the winner's plan
is the automatic plan at the new settings, `storedPlan` is set to null (cleared) rather than storing a copy, so the plan keeps
adapting to later edits **(author's call)**.

`madeFor` is the fingerprint of the state **after** the edit (today `applyStoredPlan` takes it before; the changed bond fields
and `rothConvEnabled` are in the fingerprint, so a before-edit fingerprint would read stale at once).

A stored plan made by a history ranking has `objective` `'histSurvive'` or `'histWorst'`. They are not registry objectives
(`US_OBJECTIVES` scores fixed-return runs only): **(author's call, builder check)** a new frozen `HISTORY_OBJECTIVE_IDS` beside
`STORED_OBJECTIVE_IDS` in `plan-shape.js`; `isValidStoredPlan` accepts either list; the stored-plan sites that call
`objectiveById(sp.objective)` (run-projection.js's stored-plan block, about line 4246; plan-search.js, about line 100) branch
on `HISTORY_OBJECTIVE_IDS` first; `guard-normalize.test.js`'s equality check stays on `STORED_OBJECTIVE_IDS`. The guarded comparison (`storedPlanVerdict`, every planning) cannot run history (seconds per
planning). For a history objective the guard is **(author's call)**: the stored plan is used while it neither runs out nor first
draws on the house earlier than the automatic plan on the deterministic run (the existing first two verdicts), with no score
test; the card's status line says "Applied for: survive the most market histories. Checked on your inputs of <date>; if you
change your plan a lot, search again." and, when the fingerprint differs from `madeFor`, "Your inputs changed since this plan
was checked against history; search again." The owner may prefer dropping the stored plan whenever the fingerprint changes.

### Removing "Lifetime tax + healthcare"

Done in US V234 (plan `docs/superpowers/plans/2026-12-10-remove-lifetime-cost-goal.md`). The radio goes. `US_OBJECTIVES.lifetimeCost` stays in the registry (the planner's reports, `objectiveBreakdown` and the
candidates' `cost` read it). A saved plan stored under `lifetimeCost` keeps working as today (its guard still compares on
`lifetimeCost`) **(author's call)**; its status line says "Applied for lowest lifetime tax + healthcare (no longer offered); Clear
to use the automatic plan." `STORED_OBJECTIVE_IDS` keeps `'lifetimeCost'`.

### The card

```
Plan optimizer
Find the plan that best fits your goal. ...
( ) After-tax end value        ( ) Survive the most market histories        ( ) Best worst case
[Search →]   Checking 14 of about 40 plans...   [Stop]

Retirement bonds 5 → 7 years; bridge bonds 0 → 4 years; conversions kept on.
                         This plan     Now
Histories that last      62 of 64      60 of 64
Worst 10% at the end     $1.21M        $0.94M     (today's dollars, after tax)
Median at the end        $3.80M        $4.05M
Projection at the end    $3.95M        $4.10M
Monte Carlo success      93%           91%
[Apply these settings and this plan →]
```

The end-value choice keeps today's result layout. The intro paragraph is rewritten to cover the three goals and that the history
search takes up to a minute. The search's hooks: `__test_optimizePlan(objective)` accepts the new ids and runs the sliced job to
its end; a `__test_flushHistorySearch()` under the same hold pattern as the claiming card's (`globalThis.__testHoldGuidance`).

## Review resolutions (Fable, 2026-12-08)

An independent Fable review checked this spec against the code at `1189d8ae`. Where this section and the text above differ,
**this section wins**.

**Part 1.**
- **Two measures, not one (C1).** The nested conversions-off planning runs twice where needed: a **lever-free** one (levers off)
  is the measure that seeds toggle off's chain in the start search (run-projection.js about 4149-4157) and the no-conversion floor
  (about 4048); with the withdrawal toggle on, a **lever** one (the caller's levers) is the toggle-on candidate, held by
  `leverPlanStands` against the lever-free one, as every lever plan is. With the toggle off only the lever-free one runs.
- **`isNoConv` becomes "`conv` is `'none'` at every sizable age"** (the plan may carry intents, orders and splits).
  `cliffPlanSummary`'s `noConvKept` sentence (`planning.js` about 134-136) still reads true ("Conversions: none ..."); when the
  kept candidate carries stay-unders, those are named by the usual clauses.
- **The nested planning's options (C2):** `mult` null, `objective` the caller's, `rankEvenly` false, `search: false` (nothing
  converts, so the bracket search has nothing to choose), its own `offMemo` (never the caller's: that one is valid for the
  caller's working copy only), and inputs with `storedPlan: null` and `rothConvEnabled: false`. Its memo is keyed by those inputs'
  JSON **and** the levers' and objective's ids; `mult` is not in the key because the nested planning never takes it.

**Part 2 (`'b0'`, I7; dropped with Part 2, 2026-12-09, #160).** Not a bisection on `taxFor` (24 `taxFor` calls per sized year on the hot path, and nonrefundable credits
would make the room look larger than the deduction). A closed form instead: per return, the deduction (`federalDeduction`, the
senior deduction included) less the return's other ordinary taxable income before the conversion, floored at 0; in a two-return
year the room is converted on each partner's own return through the share, as a per-return line target is. The new resolver
branch for `'b0'` comes before `Number(target.slice(1))` in `resolveConvTarget` (`conversion-targets.js:13`), and `convTargetOk`
accepts `'b0'` explicitly (it is not in `BRACKET_CANDIDATES`). The schedule's why text is "Used the deduction only".

**Part 2b.**
- Canada has no `bondTradPct`: its "now" purchases use the retirement accounts in Canada's default order (RRSP, then TFSA), as its
  held reserve does (`src/canada/core/projection/run-projection.js` about 125 and 397).
- The control's copy makes the difference with "already held" plain: "already held" counts the whole reserve as bonds from the
  start with no cap; "buy now" buys up to the cap inside your retirement accounts.

**Part 3.**
- **`noConvMemo` scope (PR 1 final review).** PR 1's `noConvMemo` is keyed by objective and levers only and is valid for one working copy of the inputs; the history search's settings variants (different inputs) must each get their own memo (or add the conversions-off inputs' JSON to the key).
- **History runs (minor).** No injected `historyFor`: `simulateHistoricalWith` (`src/shared/core/projection/runs.js`) is pure
  and engine-safe (`claim-search.js` already imports `runs.js`), so `history-rank.js` loops the historical start years itself,
  each with a fresh `newRunContext({ ..., taxFactors: [] })`, and prices each start year on that context. Vitest can test it
  directly.
- **Deterministic floor across settings (I3).** Besides its own inputs' automatic plan, a candidate must not run out or first
  draw on the house earlier than candidate 0 (what runs today) on the standard projection.
- **Materiality for a settings change (I4, overturning the 0.1% tie rule).** `worst10` rests on about six start years, so a
  settings change (any searched field) is kept only when it survives at least one more start year, or (same survivals) raises
  `worst10` by at least 3% and $1,000 real, or (both equal) raises the median by at least 3%. Plan-versus-plan at fixed settings
  (Optimize's re-ranked trials) keeps the planner's `max($1, 0.1%)`.
- **The applied history plan's guard (I5, overturning).** A stored history plan is dropped (the automatic plan runs) whenever
  the inputs' fingerprint differs from `madeFor` or the tax year from `taxYear`; the card's status line then says "Your inputs
  changed since this plan was checked against market history; search again." The drop is decided in the planning adapter
  (`src/us/core/cliff-plan/planning.js`, which may read the fingerprint) before `computeCliffPlan` sees `storedPlan`: the
  fingerprint moves from `src/us/ui/results/plan-optimizer.js` to a `core/` module (it needs `normalizeState`'s output; the builder
  checks whether `normalizeState` can be imported from `core/` or the fingerprint takes already-normalized inputs). The engine guard
  for history objectives keeps only the depletion and home-draw verdicts.
- **Market scenario (I6, overturning).** While a scenario is active (`scenarioSnapshot` set), the two history rankings are
  disabled, with "Turn off the market scenario to rank plans on market history."; the end-value ranking works as today.
- **Monte Carlo row (I2).** Both columns run on the current inputs' seed (a seed argument added to `monteCarloSummaryWith`), so
  the row compares the same market paths.
- **Budget (I8).** A pass is about 14 values (bond years 6, split 2-3, bridge 3-4, conversions 1; Part 2b, if built, would add buy now / closer 1
  and caps 4), so the budget default is 100 candidates as a safety stop (the PR for Part 3 measures it), counting the settings search and the history runs of Optimize's trials together; when it
  is hit during the settings search, Optimize's re-ranking still runs at the best settings so far (its runs count beyond the
  budget). The PR measures wall time and hit rate on the grid sample before the default is final; Quick / Thorough only if it is
  hit often.
- **`optimizePlan` returns its trial plans** (a refactor: `trials` carry the plan as well as the measure) so they can be re-ranked.
- **Stored summary.** A history plan stores `summary: { gain, success }` as every plan does: `gain` is the winner's deterministic
  end-value gain in today's dollars (may be negative), `success.hist` the pair `[winner, now]` of survived shares, `success.mc` the
  Monte Carlo pair. `survived` / `worst10` / `median` are not stored (the card recomputes them on Search).
- **Both rankings coincide when every start year survives** for every candidate (`worst10` then decides both): the card says
  "Every market history lasts with these plans, so both history goals rank the same way."

## Later options (not in this work)

- The automatic plan could run Optimize's end-value search itself in the background: it beats the automatic plan in 21-40% of
  grid households, mostly holding up on history.
- A history guard that re-checks an applied history plan in the deferred pass (a few hundred ms per planning).

## What is left to the builder

The module split, the slicing mechanism, the exact progress estimate, wording beyond the lines quoted here, the PR count for
Part 3 (engine and card may be one or two PRs), and the tests: Vitest for the ranking functions (hand-computed outcome lists),
the floor (candidate 0 never beaten by a tie), Apply's single edit and Undo, the stored objective ids and the legacy
`lifetimeCost` plan; a Playwright root script for the card (radios, progress, Stop, Apply, Undo, the status lines, 390 px width).
