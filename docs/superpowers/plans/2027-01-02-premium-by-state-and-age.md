# Health insurance before 65, estimated from state and age (US)

**Status: approved by the owner on 2027-01-02 ("Build the option"; "a separate option from just entering your premium").** One PR, US only.

## What is wrong now

`inputs.healthcare` is one figure for the household, grown with prices and `medicalInflation`. Marketplace premiums also rise with age: on the
federal curve 2.230 at 55 and 3.000 at 64 (+35%). So one typed figure is too high early in a long gap before Medicare, or too low late in it.

## Data (read 2027-01-02)

- KFF, Marketplace Average Benchmark Premiums: the average second-lowest-cost silver premium a month **for a 40-year-old**, each state and DC, 2026 and 2027.
  https://www.kff.org/affordable-care-act/state-indicator/marketplace-average-benchmark-premiums/ (2027 updated by KFF 2026-11-06 for Oregon and California).
- CMS, State Specific Age Curve Variations (5/31/2017): the default curve at 21 to 64, and DC's, Massachusetts' and Utah's. Alabama, Minnesota, Mississippi
  and Oregon differ from the default only under 21. New Jersey's is for small groups only.
  https://www.cms.gov/cciio/programs-and-initiatives/health-insurance-market-reforms/downloads/statespecagecrv053117.pdf
- CMS, Market Rating Reforms: New York and Vermont do not rate by age; two adults pay twice one adult.
- Check: 625 x 12 x 2.714 / 1.278 = $15,927 at age 60 in 2026; KFF publishes $15,914 (0.1%).

## The input

`healthcareMode`: `'typed'` (default, every existing plan) or `'state'`. A `choice` field, `mcp: true`, a select at the top of "Healthcare before Medicare":
"Enter my premium" / "Estimate from my state and age". Under `'state'` the amount box is hidden and a note and a table show instead. `healthcare` keeps its value
for a switch back; no reader may use it under `'state'`.

## Engine

- `premium40` in each set of `year-tables.js`: dollars a month by state code.
- New `src/us/core/healthcare/premium-by-age.js`: the curves (index = age - 21), `statePremium(ctx, age, yearIndex)` (a year's premium for one person in the plan's
  first-year dollars: `premium40[state] x 12 x curve[age] / curve[40]`, age held to 21..64, the state from `stateCodeAt`), and `premiumBase(ctx, age, yearIndex, single)`
  (typed: `healthcare` or `healthcare / 2`; state: `statePremium`). No allocation, no mutable.
- `healthcareCost`: each partner's gross premium comes from `premiumBase` at their own age: `sharedCost` takes two amounts. Typed mode must give the very same
  doubles (single: whole; couple: half + half, each inflated, then added; a survivor: half).
- `medicaidYear`: its `healthcare > 0` test passes under `'state'`.
- `makeProjectedExpense` (shared; FI number, bond and bridge sizing) reads it through a new seam, `#country/core/seam-retireePremium`. Typed (and Canada): as now,
  including its stand-in past 65. State: to 64 the premium at that age, from 65 that person's part of `medicareYearly` (the age-64 price would overstate it).
- `row.premiumFull`, only on rows under `'state'` with somebody covered: the year's nominal premium before the credit, for the table. Display only.

## Every place that reads `healthcare` or lists keys

- Fingerprints: `healthcareMode` counts only when `'state'`, appended last (no saved plan goes stale). Monte Carlo seed: left out by name.
- Setup record: the item does not apply under `'state'`. Wizard: the select mirrored above the amount.
- Estimate badges, goals, example groups: `healthcare` not counted under `'state'` (a gated group).
- Group summary: "Premium by state and age". Print report and CSV: check for a typed premium.

## The page

Table under the select: age (both ages for a couple), "Before subsidy" in the dashboard's dollars, each year with somebody covered. Cleared while the plan is unfinished.
Note: average silver benchmark price in the state, adults only, counties differ.

## Limits, stated in the tip and the help

State averages, not the county's price. Benchmark silver only. Children are not priced. Tobacco is not. The curve and the state's relative price stay as they are.

## Changes after the plan review (Opus, 2027-01-02)

Taken: the bridge to 59 and a half counts the dearer later years (`premiumDrift`); writing `healthcare` returns to `'typed'`, also in a call that sends both keys; the
wizard's select has a field of its own; a typical amount no longer in use is not marked as an estimate; `healthcare` moves (not copies) to the gated groups; the
state-move tip; `healthcareMode` is a stated assumption while on; the table is emptied with the results.
Not taken: `stateTax` as a critical field of the "Health cover" goal (it would change plans that do not use the option).
Limit kept: the maintained bond reserve multiplies this year's spending.

## Changes after the second review (Fable, 2027-01-02)

- The nest egg no longer takes one year's premium as a cost for life: the cost above Medicare until 65 is summed and added once (`earlyPremium`).
- `premiumDrift` applies the paid share only to the premium, never to the Medicare cost; the share itself leaves out the other partner's Medicare.
- The table: a "You pay" column with the subsidy on, whole-year prices, the dollars named, no age of a partner who has died, the growth rate and how
  the state's average moved from 2026 to 2027. The help says ages change once a year.
- Tests added: undo, two returns, children, a hand-computed credit, the nest egg.
- All 102 KFF prices were compared again with the page's own data: no difference.

## Changes after the code review (Opus, 2027-01-02)

- A partner who dies before their retirement age: `nestEggs` and `earlyPremium` now read the year the engine prices (`stopsWorkingAge`). This also corrects the
  loans part and the year of the nest egg of such a plan with a typed premium. Nobody's insurance is summed past their death.
- The Medicare part is taken from the pass that was kept (`medicarePaid`); the "nobody needs insurance" line is emptied with the results; the note is worded by
  dollar view and for the flat states; a saved state the planner does not know takes the country's average.

## Changes after the review of the finished code (Fable, 2027-01-02)

- **Canada V212:** the `stopsWorkingAge` fix is shared, so a Canada plan where a partner dies before their retirement age also gets its FIRE number from the
  right year (50 / 48, retiring at 55 / 60, B dies at 52: $1,606,828 to $1,965,535). Nothing else changes in Canada.
- The insurance sum stops when the plan ends; the table's note follows a market scenario's prices and the state of the first year shown; a Medicare cost above
  the premium reads "lower health costs before 65".
- Kept: the nest egg leaves out healthcare growth after its year, as its yearly cost does (said in the help).

## Tests

- Vitest `premium-by-age.test.js`: hand-computed prices (default curve, DC, MA, UT, NY/VT flat), ends of the range, 51 codes matching the state list; a couple with
  two ages; a death; a move; a partner turning 65; credit taken against the age's price; typed mode equal double for double; the FI number; fingerprint and seed.
- Playwright `test_premium_by_age.js`: the select changes the rows, hides the box, the table shows and clears, undo, 390 px width.
- Bench: `tests/bench_runs_interleaved.js` on the typed path.

## Docs

README, help (`health.md`, `f-health-insurance.md`, `sources.json`, `figure-sources.js`), `us-health.md`, CLAUDE.md's invariants (one line), version badge.
