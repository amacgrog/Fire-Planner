# Canada: a rough CPP estimate from pay (PR 2 of the split, estimate and grid plan)

Written 2027-01-01 against main `71120ee` (US V349, Canada V204); the code is Canada V205. It replaces the "PR 2" section of `2027-01-01-canada-split-speed-cpp-estimate-grid.md` where they differ; the rule, its sections of the two Acts and what is left out stand there.
Owner's decisions (2027-01-01): build it, in the sidebar and the setup; count an early start, not only warn.

## What the person sees

Under CPP / month, for each partner not yet getting it: "Use a rough estimate: $1,150", and the folded "Did you earn more in the past?". New beside them: "Age you started working in Canada" (empty: 22). Pressing a button writes the amount at 65, sets "At 65" and marks it Estimated.
Somebody who stops early then sees starts before 65 pay what the Act gives, in the projection and on the start-age card, with one line under the amount (section 6).

**Built with these changes:** the working age is `cppWorkAgeA/B`, an ordinary number that starts at 22 (not null), and its box shows whenever either estimate can be made.

## 1. The estimate (`src/canada/core/inputs/cpp-estimate.js`, pure)

`cppEstimate(s, p, best = null)` gives null or `{ monthly, early, from, to, after }`; `cppEstimateAnswer(s, p, best)` the setup's shape (`amount`, `set`, `needs`), as `ss-estimate.js`.

- **Career:** one row a year of age, pay as a share of the year's ceiling (today's pay over today's `ympe`, the same share in every year, so raises follow the ceiling): from `cppWorkFrom<p>` (22 when null) to the retirement age, the last year in months when the retirement age is a part year;
  then the plan's own later pay (`incomeSources` of kind wages or self), with or without `best`; with `best`, that pay to the age it ended, then the plan's main job and streams (`payAt` in the US file). Nothing after 65 counts, and the line's "to" stops at 65. Self-employed pay counts whole. A share at or under 3,500 / `ympe` counts as 0.
- **Base at a start age S:** N = months from 18 to S; K = max(120, N less 17% of N rounded up (Quebec 15%)); 25% x average ceiling / 12 x the sum of the best K months' shares (each held to 1, work before S only) / K. Average ceiling: `cpp.baseMax * 48` of the table year.
- **Additional parts, at 65:** 8.33% of the shares held to 1 times 0.15, 0.3, 0.5, 0.75 (2019 to 2022) and 1 after; 33.33% of the shares between 1 and that year's upper ceiling over its ceiling (73,200 / 68,500 in 2024, 81,200 / 71,300 in 2025, then the table year's `yampe` / `ympe`); each the best 480 months / 480.
- `cppCareer(...)` and `cppParts(...)` are exported unrounded, for the tests.
- **Amount:** the three parts at 65, to the nearest $25; null when it rounds to 0.
- **`early`:** for S = 60 to 64, (the larger of the base at S and the base at 65, plus the additional parts at 65) over (the parts at 65), to four decimals; null when all five are 1. Never below 1: whoever works on after the start also earns post-retirement benefits (CPP Act, Part II, division on post-retirement benefits), which
  the planner does not count, so a lower figure would be too low.
- **None offered:** no pay (and no `best`), retirement age reached without `best`, and CPP started: the start age is answered (`!isOpenKey`) and below the age now, as the engine and `axisOf` have it.

Prototype against published figures: 1,507.76 and 1,578.57 for the maximum at 65 of 2026 and 2027 (published 1,507.65 and 1,578.42, before the change to the real upper ceilings); Retraite Québec's yearly maximums for somebody who turns 65 in 2027, 2028, 2029, 2030, 2045, 2050, 2065: base 17,885 and first part 849, 998, 1,147, 1,296, 3,531, 4,276, 5,959, all equal to the dollar;
the second part (207 to 3,326) 0.4% high with 1.14, which the real ceilings remove.

## 2. The early start in the projection

- New state, one per partner: `cppEarlyA` / `cppEarlyB`, null or five numbers. Default null. No input of its own. `normalizeState` keeps an array of five finite numbers from 1 to 1.25 and turns anything else into null. Written only by the estimate (its `set`), cleared by `cppMonthly<p>`'s `onInput` hook (typing, the setup's box and the MCP tool run it; "None" writes 0, where it does nothing; undo and a load bring the whole state; a what-if's variant of the amount keeps it as a multiplier).
  A second estimate overwrites it, null included.
- `cppYearly`: with the basis `at65` and `early` set, the amount at 65 is first raised by `early` at the start age (a part-year age between its two neighbours, 1 from 65), then moved by the start factor as now. In Quebec the raised amount also gives the reduction's `share` (s. 120.1 reads the pension at that start). With `early` null the code path and the double are today's.
- `cppAt65` (the survivor's pension reads it) returns the raised amount too: a pension already started is what the Act works the survivor's pension from. For somebody who dies before starting, the Act ends the average at the death; the planner keeps the same figure.
- `at65Of` style readers: `cppMonthly*` is read in no other engine file (checked: `claim-search.js` reads it only for "is there an amount", and varies the start age through `cppYearly`).
- `monteCarloSeed` leaves `cppEarlyA/B` and `cppWorkFromA/B` out by name: a new key would change every saved plan's paths. So does `fingerprintOf` (`src/canada/core/withdrawals/draw-plan.js`), or every applied draw plan would read as stale: `cppEarly<p>` goes in only when set (B's for a couple), `cppWorkFrom` never. The copied key lists in `bond-working-years.test.js` and `review-fixes.test.js` follow.

## 3. The "started working" age

`cppWorkFromA` / `cppWorkFromB`: a saved number field (`int`, `blankNull`, 18 to 65, default null), not page text as the earlier plan said: the setup's own button (`item.estimate(s)`) sees only the state, and a saved answer survives a reload. No run reads it. Shown by the estimate's own render (`reveals` works for boxes and selects only) while an estimate is or could be offered. Its limit allows an empty box (a new flag in `typedProblem`), and `normalizeState` repairs a bad value to null itself (`repairNumbers` skips a null default). `INT_KEYS` and the count in `whole-ages.test.js` follow.
Each needs: markup in the sidebar and the setup, a `FIELDS` entry, limits, the help's input line; kept out of the guidance, the unusual-value checks and "Estimated" badges; in the MCP schema with the other number fields.

## 4. Shared buttons

`ss-estimate-button.js` and `ss-best-years.js` move to `src/shared/ui/inputs/` as `benefit-estimate-button.js` and `benefit-best-years.js`, reading one descriptor per country, `BENEFIT_ESTIMATE`, through `#country/ui/seam-BENEFIT_ESTIMATE`:
`{ item, amount, label, ids: { btn, note, setupNote }, estimate, answer, started(s, p), countedPay(s, p), texts: { statement, noPay, otherPay, tooLittle }, extraLine(s, p) }`. "The amount in the box is the estimate" means every key of the answer's `set` is equal, `cppEarly` too: $25 steps give two careers one amount. The US ids, texts and styles stay. Commit 1 is the move with the descriptor (shared code may not import a country); commit 2 is Canada.
`#cppEstimateBtnA`, `#cppEstimateNoteA`, `#wizardCppEstimateNoteA` and the `[data-best-years]` hosts get the same classes; the two style rules keyed on `[id^="ssEstimate"]` become classes.

## 5. A typed amount and an early stop

Under a typed amount (answered, not marked Estimated, basis At 65, pay in the plan, retirement age above the age now and under 60): "Service Canada's figure at 65 usually assumes you work until then. You stop at 50, so yours may be lower." "May", since only second-hand sources say it (TaxTips, Boomer & Echo).

## 6. Words

- The button's line: "Assumes work from 22 to 50 at about today's pay." then, when the stored `early` has a gain at the first start age still open (60, or the age now): "You stop early, so CPP at 60 is about 11% higher than the usual 36% cut from 65 gives." (the age, the gain and the cut are that start's; Quebec's cut by its own rule). When pay or ages have changed since: the US wording ("made from other answers").
- Statement: "the amount in your My Service Canada Account" (Quebec: "on your Retraite Québec statement").
- Left out, in the help: raising children under 7, disability, credits split after a divorce, work abroad, post-retirement benefits and work after 65 (up to 3.4% for a career from 22 to 70, more for a late one), the 2042 index of Quebec's additional plan.

## Tests

1. `tests/unit/canada/cpp-estimate.test.js`, by hand: the two published maximums within $0.05 before rounding; the seven rows of Retraite Québec's table, each part within $1; half pay for life; work from 22 to 45; pay at 3,500; pay at 1.1 times the ceiling; `cppWorkFrom` 40; best years then lower pay; self-employed; Quebec; `early` for stops at 50, 55, 57 and 59, for uneven pay (276 months at 1, 168 at 0.5: base +7.9% at 60),
   and null for work to 65; not offered when started, offered at 67 with the start age open.
2. `cppYearly` with `early`: each whole age, 62.5, 65 and 70, both plans; null gives the double of before; a survivor's pension; a survivor of identical partners (`survivor_symmetry`).
3. Saved plans: a plan without the keys gives identical rows and the same Monte Carlo seed; a bad array becomes null; round trip through the plan file.
4. `test_fresh_savings.js`'s checks run for Canada too: offered and never filled in, both places, clearing by typing, undo brings amount and `early` back together, the best-years boxes, phone width.
5. An applied draw plan saved before V205 still matches.
6. `test_canada_claiming.js`: with `early`, the change at 60 against a hand figure, and a household whose best start age moves because of it.

## Docs and checks

Help: the benefits page, the CPP formula page with a worked example, the two new fields. README. `inputs-and-ui.md`, `canada-benefits.md` (or the topic file that covers CPP), `test-inventory.md`, module map. Snapshots of Canada move (new text only; no result of an existing plan). Canada V205; the US badge stays unless its built page changes for a person.
Full run on GitHub, an Opus review of the diff. Merging waits for the owner.
