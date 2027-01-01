# Canada: a faster pension split, a CPP estimate, and a CPP by CPP grid

Owner, 2027-01-01: all three, in this order. Each is its own pull request with its own badge bump. Written at US V349 / Canada V203 (`b99dad5`).
An independent Opus review ran before building; its findings are worked in. Nothing in the US planner changes (`tests/snapshots/us.json` and `ui_us.json` stay as they are).

## PR 1. A faster pension split

**Why.** With pension splitting on, the plan search takes about 30 s for the example couple on the cloud machine; off, 5 s.

| Example household | Runs | Time | A run |
|---|---|---|---|
| Single | 939 | 0.8 s | 0.9 ms |
| Couple, splitting off | 1,409 | 4.9 to 5.9 s | 3.5 to 4.2 ms |
| Couple, splitting on | 1,951 | 29 to 33 s | 15 to 17 ms |

`solvePensionSplit` (`src/canada/core/tax/tax.js`) is solved about 35 times in a run, never twice for the same inputs (so a memo inside a run gains nothing), and each solve
prices both returns about 133 times: a grid of 97, 34 for the ternary search, 2 for the equal-incomes candidate.

**Measured on a prototype** (not kept): 2,430 random couples in ten provinces, ages 57/58 and 67/70, 40% with medical costs, against the best of a 1,501-point grid and every method tried.

| Method | Pricings | Mean loss a year | Over $1 | Worst | A run |
|---|---|---|---|---|---|
| Today: 96 cells, ternary | 133 | $0.006 | 5 | $3.72 | 15.2 ms |
| 48 cells, golden section in the best cell | 62 | $0.014 | 7 | $3.73 | not timed |
| 24 cells, the two best dips | 49 | $0.013 | 3 | $15.64 | 7.4 ms |
| 12 cells, the two best dips | 39 | $0.038 | 12 | $15.64 | 6.6 ms |
| 8 cells, the two best dips | 33 | $0.342 | 37 | $89.63 | not timed |

The existing test is stricter than this table: `tax-brackets.test.js`'s 360 households allow under $3. In the review's prototype 24 cells (two or three dips), 48 and 64/2 failed it (worst $5.35 to $18.77); 60/3, 72/2 and 96/1 passed, 60/3
perhaps by the luck of where its cells fall. So fewer cells alone do not halve the time: a cheaper pricing is the main work.

**Design.**
1. Profile one pricing first (`node --cpu-prof`). Work that does not depend on the transfer (`family`, the fixed credits, figures looked up again) moves out of `combinedTax`. This step changes no double.
2. Golden section in place of the ternary search (one pricing a step, not two), keeping the best point priced, not the middle of the last interval.
3. Then candidates at the known kinks (bracket tops, credit thresholds, where a return's tax reaches zero, equal incomes) with a coarser grid, or 72 to 96 cells when that is not safer.
4. **A tie rule.** The split is solved before the year's own draws (`src/canada/core/income/year-stages.js`), so two transfers a fraction of a cent apart can end in very different tax: in one random plan $17,959 and $14,622 tied
   within $0.001 and the year's final tax was $17,814 or $16,713. Among transfers within $1 of the best, take the one today's solver would take where that can be had cheaply, else the one that leaves the incomes most equal.
5. No new context field and no approximate mode: a found plan shows the figures it was ranked on. No allocation in the hot path: any module scratch array is registered in `tests/engine-purity.json`.

**Gate.**
- `tax-brackets.test.js` (under $3) and `official-pages.test.js` ($1) pass with their tolerances as they are; a wider fixed-seed set (children, pay, OAS recovery, Quebec before 65, incomes to $300,000) has no case over $3 worse than today's.
- **Whole plans:** the 59 random couples of the review and the example: the change of the final estate and of each year's tax is reported. Without a tie rule 48/2 moved one estate by $10,214 and 24/3 one by $16,799, 96/1 none by over $367. Target: none by over $500.
- Time: a run with splitting on at most half of today's, both timed in one process. Timings on the cloud machine vary (today's 7.7 to 17 ms a run). If half cannot be had within the two gates above, the PR ships what it reaches and says so.

**Results move** with splitting on, in some plans by hundreds of dollars of final estate. The Canada snapshots are updated on purpose and the PR lists the largest changes. Splitting off: unchanged to the double.

## PR 2. A rough CPP estimate from pay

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
1. `src/canada/core/inputs/cpp-estimate.js`: `cppEstimate(s, p, best = null)` and `cppEstimateAnswer`, the shape of `src/us/core/inputs/ss-estimate.js`. The years of the plan are tied to ages by `ctx.taxYear` and the age now.
2. **The career is the one invention**, as in the US: paid work from 22 to the retirement age at about today's pay as a share of the ceiling, or the best years' pay to the age they ended, then the plan's own pay.
   "Age you started working in Canada" (22 when empty) is for somebody who came later. It is a box beside the main button, not inside the best-years block, and feeds both estimates, the line and the setup's answer: somebody who came at 40
   and still works must not be offered an estimate from 22. Like the best-years boxes it serves the button only and is not saved.
3. **The amount is the pension at 65**, with months counted to 65, to the nearest $25. With the basis `at65` the planner moves it to the start age.
   Known limit, said in the help: somebody who stops at 45 and starts CPP at 60 has five fewer empty years in the average, so the true amount at 60 is higher than the estimate moved to 60 (about 12% of the base part for work from 22 to 45).
   The start-age card then favours waiting too much for an early retiree. The same is true of a Service Canada amount at 65 typed in today. Fixing it in the engine is a later decision, listed below.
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
Canada at 40; best years then lower pay; self-employed pay counts whole (unlike the US 92.35%); not offered when collecting, offered at 67 with the start age unanswered. A UI script beside `test_fresh_savings.js`'s US part; phone width.

**Docs.** Help: the CPP formula page and the input's line; `figure-sources.js` only if a figure is added; README; `inputs-and-ui.md`; `docs/validation/README.md` gets the maximums as a check.

## PR 3. Partner A's CPP by Partner B's CPP

**What.** For a couple with both CPP ages open, the card gets a third grid: Partner A's CPP age down, Partner B's across. Each cell shows the result with the best OAS ages found for that pair. The two CPP by OAS grids stay, folded under "Each partner's CPP and OAS".

**What it is for.** Seeing how the two choices work together. It is not expected to find much better ages: on seven couples the review ran all 4,356 plans and the present search had the best each time (three of the seven run out of money, so the evidence is thin).

**Cost.** All four ages are 66 x 66 = 4,356 plans (Quebec 78 x 78 = 6,084). The card runs about 324 now (3.9 s with splitting on).
1. Fill the 11 x 11 grid (121; Quebec 13 x 13, 169) at the best OAS ages the present search finds.
2. For the ten best cells, search both OAS ages (at most 36 pairs each, runs already made are skipped): at most 350.
3. If a cell beats the best found, run `climb` again from it, and draw all grids around the result, so no cell shown is better than the headline: about 130 more.
So up to about 600 more runs (Quebec about 650), in 30 ms slices, with the present grids drawn first; the time depends on what PR 1 reaches. A cell outside step 2 keeps the best plan's OAS ages and can be understated (up to $40,905 on a grid spanning $2.0M in the example),
so it is marked and the line under the grid says the OAS ages were searched for the ten best pairs only.

**Design.** `claimSearchSteps` (`src/canada/core/optimizer/claim-search.js`) yields `{ kind: 'partial', result }` when the present result is ready, then goes on, and returns `pairGrid: { cells: [{ a, b, oasA, oasB, m, searched }] }`. Ranking stays `planBeats`
with today's spending as the floor. In `cpp-claiming.js` the kept result becomes `last = { raw, r, done }`: `scheduleCppClaiming`, `paint` and `applyCppClaiming` test `done`, not only `raw`, or a card closed and opened again in the middle never resumes and Apply is live too early; `step`'s loop
handles a yielded partial instead of dropping it. One partner's CPP age fixed: no third grid.

**Gate.** Extend `docs/validation/outside-check/canada/best-choice.mjs claim`, which already runs every combination: twelve couples (Ontario, British Columbia, Quebec; equal and unequal pensions; a death; GIS incomes; guardrails; at most three that run out). No combination may beat the
best found by `planBeats` with more than 0.1% of the estate. Otherwise step 2 takes more cells.

**Tests.** `claiming-what-ifs.test.js`: the grid's corner cells equal plain runs; the best is never worse than before; a fixed partner gives no grid. The card's UI script: the grid, Apply and undo; closing and reopening in the middle of the search; an edit undone in the middle; 390 px wide without sideways scrolling of the page.

## Order and checks

PR 1, then 2, then 3 (3 needs 1's speed). Each: a full run on GitHub, an Opus review of the diff, the README line, the topic file, the badge. Merging waits for the owner.

## For later, not in these three
- **The split does not see the year's own draws:** it is solved before them, and in the plan above that cost about $1,100 of tax in one year, far more than the solver's own error. It deserves its own design: results move, and each pass may have to solve it again.
- Counting CPP's empty years to the start age instead of to 65 inside the engine, for somebody who stops work early.
- An RRSP meltdown by amount and not only to fixed income lines, and an automatic yearly plan: measure again once a run is cheap.
