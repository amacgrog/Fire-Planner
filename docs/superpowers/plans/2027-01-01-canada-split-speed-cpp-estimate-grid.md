# Canada: a faster pension split, a CPP estimate, and a CPP by CPP grid

Owner, 2027-01-01: all three, in this order; PR 4 was added by the second review. Each is its own pull request with its own badge bump. Written at US V349 / Canada V203 (`b99dad5`).
Two independent reviews ran before building, by Opus and by Fable; their findings are worked in. Nothing in the US planner changes (`tests/snapshots/us.json` and `ui_us.json` stay as they are).

## PR 1. A faster pension split, same results

**Why.** With pension splitting on, the plan search takes 15 to 30 s for the example couple on the cloud machine (its speed varies); off, 2.4 to 5 s. `solvePensionSplit` (`src/canada/core/tax/tax.js`) is solved about 35 times in a run, once a year, and each solve prices
both returns about 133 times. Inside one run no solve repeats, but the runs of a search differ in a few years only: in the example's plan search 64,098 solves that matter had 16,893 different inputs (73.6% repeats; four random couples 23% to 99.9%).

**Design.**
1. **A memo across runs:** the last 8 solves of each year index. The key is every value the solve reads: its 11 arguments, the 8 fields of `pay`, `province`, `taxYear`, `fedRateChangeYear` / `Pct`, the index factor of the year and that of the year a paused province resumes (they stand for `inflation` and for a path's prices). Compared field by field, no string built. Registered
   in `tests/engine-purity.json` as a memo, never cleared. Check the key against the code again when building (a new context read in `tax.js` must join it), and that the tests that swap a province row or compiled flags use other codes or a fresh world.
   Prototype, run twice: 15.1 and 16.0 s became 7.7 and 6.6 s, with the same number of runs and the same estate to the dollar (11,491,152).
2. **Cheaper pricing:** the profile showed 11% of the time in reading the compiled province table by a number key; named keys now. The rest is the two returns themselves, with no large piece that does not depend on the transfer, so fewer pricings wait for PR 4.

**Built (V204).** Plan search for the example couple, four timings in one process: 14.7 and 19.2 s before, 6.7 and 6.9 s after. Splitting off and the start-age search: no clear change. 840 projections and 6 whole searches of made-up households gave the same output as before.

**Gate.** Every result is the same double: no snapshot moves. The example's plan search takes at most 55% of today's time, both timed in one process. Runs with splitting off are not slower (`tests/bench_canada.js`). The start-age search's time is reported.

**Tests.** A fixed-seed set of solves, each made with a fresh world and after other solves, `toBe` equal; one test per context field in the key that changing it alone changes or re-solves the answer.

## PR 2. A rough CPP estimate from pay

**The full plan is `2027-01-01-canada-cpp-estimate.md`; it wins where they differ.**

**What.** The US button's twin: "Use a rough estimate: $1,150" beside CPP / month for each partner, in the sidebar and the setup, and the folded "Did you earn more in the past?" boxes.
It writes `cppMonthly<p>` and `cppBenefitBasis<p>: 'at65'`, marked Estimated. Never filled in by itself. OAS gets none: it depends on years in Canada, not pay.

**The rule** (Canada Pension Plan, R.S.C. 1985, c. C-8, Justice Canada's XML on GitHub, read 2027-01-01):
- Three parts (s. 46(1)): 25% of average monthly pensionable earnings, 8.33% of the first additional, 33.33% of the second additional.
- Base: months from 18 to the pension's start (s. 49), less the lowest 17% (a part month counts as whole), never below 120 months (s. 48(4)). Each year's pay is capped at that year's ceiling and counts
  as a share of it, times the average ceiling of the last five years (s. 51).
- First additional: the same pay, from 2019, times 0.15, 0.3, 0.5 and 0.75 for 2019 to 2022 (s. 51(1.1)); the best 480 months over 480 (s. 48.1).
- Second additional: pay between the ceiling and 1.07 (2024) or 1.14 (from 2025) times it (s. 18.1); the best 480 months over 480 (s. 48.2).
- A year's pay at or under the basic exemption ($3,500) counts as nothing (s. 53(1)); over it, the whole pay counts, the exemption included.

**Checked before writing this:** somebody at the ceiling every year who turns 65 in January gets 1,507.64 for 2026 and 1,578.41 for 2027, with the upper ceilings rounded as s. 18.1(2) says. Published maximums: 1,507.65 and 1,578.42 (the second is Retraite Québec's; canada.ca's page for 2027 still to be read).

**Design.**
1. `src/canada/core/inputs/cpp-estimate.js`: `cppEstimate(s, p, best = null)` and `cppEstimateAnswer`, the shape of `src/us/core/inputs/ss-estimate.js`. Calendar years are tied to ages by the age now and `CURRENT_YEAR` (`src/canada/core/projection/store-context.js`), as the US module takes `currentYear`.
2. **The career is the one invention**, as in the US: paid work from 22 to the retirement age at about today's pay as a share of the ceiling, or the best years' pay to the age they ended, then the plan's own pay.
   "Age you started working in Canada" (22 when empty) is for somebody who came later. It is a box beside the main button, not inside the best-years block, and feeds both estimates, the line and the setup's answer: somebody who came at 40
   and still works must not be offered an estimate from 22. Like the best-years boxes it serves the button only and is not saved.
3. **The amount is the pension at 65**, with months counted to 65, to the nearest $25. With the basis `at65` the planner moves it to the start age.
   The Act ends the average at the pension's start (CPP s. 49(b)(iii)), so somebody who stops work early gets more at 60 than the amount at 65 moved to 60: 418 months are averaged, not 468, which is 12% more of the base part for whoever has 418 months of work or fewer (from 22:
   stopped by about 57). On the base part alone, the age where 65 overtakes 60 moves from 73.9 to 77.6, so the start-age card favours waiting too much.

   | Work from 22 to | Start at 60 | 61 | 62 | 63 | 64 |
   |---|---|---|---|---|---|
   | 55 or earlier | +12.0% | +9.3% | +6.8% | +4.5% | +2.2% |
   | 57 | +11.4% | +9.3% | +6.8% | +4.5% | +2.2% |
   | 59 | +5.4% | +5.4% | +5.4% | +4.5% | +2.2% |

   Quebec's are within 0.1 of a point up to 55 and a little higher after it. The enhanced parts divide by 480 months whatever the start, so they gain nothing: the whole pension gains about 10 to 11% at 60 for somebody of 35 to 55 today who stops at 50 to 57.
   **Decided (owner, 2027-01-01): count it, not only warn.** The button also stores, per partner, how much higher the whole pension is for a start at 60, 61, 62, 63 and 64 than the amount
   at 65 would say, each worked out from the career it assumes (and, where entered, the best-years tool's). `cppYearly` and the start-age card look the start age up, a part year between its two neighbours, and use 1 from 65. The base part's share and a count of months are not enough:
   with 276 months at the ceiling and 168 at half, stopping at 59, the base part at 60 gains 7.9%, and a count of months gives 5.4%. Work after the start age is left out of a start's average, which a count could not tell either.
   The five values describe the amount they came with, so they stay with it: a typed amount, or a basis other than `at65`, clears them; a change of pay or retirement age leaves both as they are, and the estimate's note then says it is out of date, for the two together.
   Unset (every saved plan and every typed amount) keeps today's double.
   **A typed Service Canada amount has another error, the other way.** By TaxTips and Boomer & Echo (read in search excerpts 2027-01-01; no government page found that says it) the amount at 65 assumes the same average pay until 65, so it is too high for somebody who stops early: with
   even pay from 22 and a stop at 50 the base part is 336/468, or 72%, of the full one. Where a typed amount and a retirement age under 60 meet, the input's note says so and points to the button or a calculator that reads the Statement of Contributions.
4. New figures in `year-tables.js`, both years: the five-year average ceiling is `cpp.baseMax * 48` (already there), so no new figure is needed; the 0.15 to 0.75 steps, 1.07 and 1.14 are law and stay literals with their section.
5. **Quebec.** Read on Retraite Québec's pages 2027-01-01 ("Calculation of your retirement pension", "Enhancement of the Québec Pension Plan", "The additional plan"): up to 15% of the lowest earnings is left out (the CPP: 17%), work counts from 18 to the
   pension's start or 72, low or no pay after 65 does not lower the average, the additional plan has the CPP's steps and is full after 40 years. The drop-out is a figure of the plan (17 or 15).
   Confirmed in the Act (CQLR c. R-9, the owner's copy from LégisQuébec, read 2027-01-01): 25%, 8.33% and 33.33% (s. 120); 15% of the months, a part month counted whole, never below 120 (s. 116.2, 116.4); the same five-year average (s. 116.1), the same 0.15 to 0.75
   steps (s. 116.1.1) and best 480 months over 480 (s. 116.2.1, 116.2.2); from 65 the better of the average with and without the later months (s. 116.2). For months counted to 65: 564 less 85 is 479 (the CPP: 564 less 96 is 468). So Quebec's button ships with the others.
   Left out: the additional parts' adjustment index from 2042 (s. 218.3.2), which is not known yet.
6. Not offered without pay, when the work adds to nothing, or when CPP has started. Canada has no "collecting" field and a new plan holds 65 while the start age is unanswered, so "started" means the start age is **answered** and below the age now; else everybody of 66 or
   more would lose the button. CPP has no ten-year minimum: one year of work gives a small pension.
7. **Shared code.** `ss-best-years.js` and `ss-estimate-button.js` are tied to the US names. Three commits: move them to `src/shared/ui/inputs/` unchanged; then a small descriptor per country (keys, basis, labels, boxes, the estimate function) behind a seam;
   then Canada's. The US ids and texts stay, so `ui_us.json` does not move; `ui_canada.json` does. Places to change: Canada's wizard fields (`src/canada/index.html`, `wizardCppMonthlyA` / `B`: the hosts and the note), `styles.css`'s `[id^="ssEstimate"]` rules, and the
   US-only parts that go in the descriptor (the "ten years" text, `SELF_COUNTED`).

**Left out, said beside the button:** years at low pay while raising children under 7 and disability months (both leave more out, so the real amount can be higher), CPP credits split after a divorce, work outside Canada.

**Tests** (`tests/unit/canada/cpp-estimate.test.js`, hand-computed): the two published maximums within $0.02 before rounding; Retraite Québec's table of maximums for 2028 to 2065 (base and both additional parts, printed in whole dollars); half the ceiling for life; work from 22 to 45; Quebec's 15%; pay under $3,500; pay between the ceiling and 1.14 times it; a start in
Canada at 40; best years then lower pay; self-employed pay counts whole (unlike the US 92.35%); not offered when collecting, offered at 67 with the start age unanswered. A UI script beside `test_fresh_savings.js`'s US part; the early-start effect by hand at 60 to 64 for both plans, cleared by typing an amount, and no change for a saved plan; phone width.

**Docs.** Help: the CPP formula page and the input's line; `figure-sources.js` only if a figure is added; README; `inputs-and-ui.md`; `docs/validation/README.md` gets the maximums as a check.

## PR 3. Partner A's CPP by Partner B's CPP

**The full plan is `2027-01-01-canada-cpp-pair-grid.md`; it wins where they differ.**

**What.** For a couple with both CPP ages open, the card gets a third grid: Partner A's CPP age down, Partner B's across. Each cell shows the result with both OAS ages held at the best plan's, and the line under the grid says so. The two CPP by OAS grids stay, folded under "Each partner's CPP and OAS".

**What it is for.** Seeing how the two choices work together. It is not expected to find much better ages: on seven couples the review ran all 4,356 plans and the present search had the best each time (three of the seven run out of money, so the evidence is thin).

**Cost.** All four ages are 66 x 66 = 4,356 plans (Quebec 78 x 78 = 6,084). The card runs about 324 now.
1. Fill the 11 x 11 grid (121; Quebec 13 x 13, 169) at the best OAS ages the present search finds.
2. If a cell beats the best found, run `climb` again from it, and draw all grids around the result, so no cell shown is better than the headline: about 130 more.
Searching the OAS ages again for the best few pairs was cut: about 350 more runs, and it would mix searched and unsearched cells right around the best one (they can differ by up to $40,905 on a grid spanning $2.0M).

**Design.** `claimSearchSteps` (`src/canada/core/optimizer/claim-search.js`) yields `{ kind: 'partial', result }` when the present result is ready, then goes on, and returns `pairGrid: { oasA, oasB, cells: [{ a, b, m }] }`. Ranking stays `planBeats`
with today's spending as the floor. In `cpp-claiming.js` the kept result becomes `last = { raw, r, done }`: `scheduleCppClaiming`, `paint` and `applyCppClaiming` test `done`, not only `raw`, or a card closed and opened again in the middle never resumes and Apply is live too early; `step`'s loop
handles a yielded partial instead of dropping it. One partner's CPP age fixed: no third grid.

**Gate.** The best found is never worse by `planBeats` than today's search finds, on the twelve couples of the tests. No exhaustive gate: the card does not claim every combination.

**Tests.** `claiming-what-ifs.test.js`: the grid's corner cells equal plain runs; the best is never worse than before; a fixed partner gives no grid. The card's UI script, on a plan with the amounts at 65 (the example household's are `atClaim`, so its card shows no grid): the grid, Apply and undo; closing and reopening in the middle of the search; an edit undone in the middle; 390 px wide without sideways scrolling of the page.

## PR 4. A pension split that sees the year's own withdrawals (its own design first)

**The full plan is `2027-01-02-canada-split-after-draws.md`; it wins where they differ.**

**The error.** The split is solved before the year's own draws (`src/canada/core/income/year-stages.js`), so a year with a large RRSP or taxable draw is split for the wrong incomes. The Fable review priced the split again after each year's draws, for the example and 59 random couples
outside Quebec, with the same limits and without following the effect into later years: $42,419 of tax too much over all 60 plans in today's dollars, 14 plans over $500 in a lifetime, the example $868, most of the others under $2,000, the worst $19,254. With the year's RRIF draws
counted as eligible for splitting too, $77,125. Plans with splitting on look slightly worse than they are.

**Why apart.** It changes results and how the yearly solve converges, so it needs its own design and review. What else changes the split's result goes with it, so the Canada snapshots move once:
- Fewer pricings: golden section, kinks as candidates, a coarser grid. In the first review's prototype 24, 48 and 64 cells failed `tax-brackets.test.js`'s $3 limit; 72 and 96 passed.
- A tie rule: among priced transfers within 1e-6 of the best, the one nearest to equal incomes. In one random plan two transfers $3,337 apart tied within $0.001 and the year's final tax differed by $1,101; seeing the draws removes the cause.
- Which draws count as eligible, and from what age, read again in the law and on the CRA's pages.

## Order and checks

PR 1, then 2, 3 and 4. PR 2 depends on none of the others; 3 wants 1's speed; 4 needs it, since solving again after the draws means more solves. Each: a full run on GitHub, an Opus review of the diff, the README line, the topic file, the badge. Merging waits for the owner.

## For later, not in these
- Counting CPP's empty years to the start age for a typed amount too, which needs the years worked as an input.
- An RRSP meltdown by amount and not only to fixed income lines, and an automatic yearly plan: measure again once a run is cheap.
