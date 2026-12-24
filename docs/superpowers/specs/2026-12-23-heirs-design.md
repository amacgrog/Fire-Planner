# Plan for heirs (US): design

Date: 2026-12-23. Status: **approved by the owner, 2026-12-24, all decisions as recommended.** Plan:
[2026-12-24-heirs.md](../plans/2026-12-24-heirs.md). No code yet. Deep search
([2026-12-23-deep-search-design.md](2026-12-23-deep-search-design.md)) builds on this one, so this goes first.

## What the owner asked for

"Can factoring in heirs be an option that is checked or unchecked? Some people may not care, others may care to maximize the amount
going to heirs."

## Recommendation

A checkbox **"Plan for heirs"**, off by default, with one field under it: **the tax rate your heirs would pay** on traditional money.

- **Off:** exactly today's planner. No number or saved plan changes.
- **On:** every plan choice counts the traditional money left at the end at that rate, and so aims at what heirs keep.

**What off does not mean.** Off still values what is left, after tax: the planner has to rank plans by something, and "most left after tax" is
that rank today. It prices the leftover traditional money as if the household cashed it in itself. A goal such as spending more or paying the
least lifetime tax is a separate choice, not this checkbox (decision 6).

## How it works today

`endTaxUS` (`src/us/core/cliff-plan/solver.js`) taxes the traditional money left (less any IRA basis) as ten equal slices, each on top of the last
year's own return: federal and state, single after a death. Roth, brokerage (stepped-up basis), cash and the home count in full.
`afterTaxEndValueUS` subtracts that tax. Every ranking on the end value goes through those two functions.

In 116 of the random households below (money left, over $10,000 of it traditional), that works out at a rate of **31% at the median** (24% to 34% for the middle half). An adult
child in the 12% or 22% bracket pays much less, so today's planner converts more, and pays more tax in life, than suits that family.

## What the rate does to the plans

160 random households (99 converting, guardrails off, main at `4d4b3fc7`, a throwaway patch of the one line described below). Each plan is
valued at the heirs' rate in its row, today's dollars. "Better" is by more than 0.1%.

| Heirs' rate | Automatic plan made at that rate against today's: better / worse | Better by over 1% | Typical (median) gain where it moved | Best | Converted, the 99 households (future dollars) |
|---|---:|---:|---:|---:|---:|
| today's pricing | - | - | - | - | $50.9M |
| 0% | 65 / 0 | 52 | $120,000 (2.2%) | 35% | $19.3M |
| 12% | 58 / 0 | 35 | $66,000 (1.6%) | 20% | $27.5M |
| 22% | 47 / 0 | 17 | $20,000 (0.6%) | 10% | $38.7M |
| 24% | 37 / 0 | 9 | $22,000 (0.7%) | 9% | $41.5M |
| 32% | 26 / 4 | 5 | $14,000 (0.3%) | 3% | $49.8M |

- **It matters most for heirs with low rates.** They are better off when less is converted. At 32% the plan is close to today's.
- It is mostly a question for households that convert: 34 of the 37 plans that moved at 24%. The denominator is 116, not 160: 35 run out and the
  rest leave little traditional money. The planner's own default household does not move, and on 192 households around the defaults 8 moved
  at 24%, by 1.0% at most. With conversions off, the box mostly changes the after-tax figures shown.
- No plan ran out or drew on the home earlier at any rate. The 4 worse at 32% are by 0.9% at most: the search is not exhaustive, so another target can
  lead it to a slightly lower end.
- **With guardrails on it can backfire.** The same 160 with guardrails and the shipped bond settings: better / worse 44 / 6 at 0%, 39 / 5 at 12%, 23 / 5 at 22%,
  19 / 3 at 24%, 18 / 7 at 32%. The worst ended 20% lower at its own rate (household 300023 at 22%: $2.38M against $2.99M). The search
  took a path where guardrails raise spending and never tried today's plan. The check below closes this.
- **Optimize moves more:** made at the heirs' rate it is better for 97 households at 0%, 84 at 12% and 46 at 24% (3 worse, by up to 1.5%). Used as it is today, at a 12% heirs'
  rate it is as often worse than the automatic plan (41) as better (41).
- **Being a little off is cheap, being far off is not.** A plan made for 24% when the truth is 22% loses over 0.1% in 8 households, 0.6% at most. Made for
  24% when the truth is 12% it loses over 1% in 11, up to 9%; when the truth is 32%, over 1% in 8, up to 5%.

## Design

### The inputs

In the "Withdrawal & tax strategy" group, after "Cliff plan":

- **Plan for heirs** (`heirsEnabled`, default `false`). Under it: "Values what you leave at your heirs' tax rate, not yours".
- **Heirs' tax rate, %** (`heirsTaxPct`, default 24, 0 to 50), shown only while the box is checked. Under it: "Federal plus state, on inherited
  401(k)s and IRAs".
- A whole number, as the brackets are. It joins the "Should I do Roth conversions?" and "What I leave behind" goal fields while the box is on.
- The rate's info bubble: "Most heirs other than a spouse must empty an inherited 401(k) or IRA within 10 years, and pay income tax on it on top of their own
  income. A large account pushes an heir into higher brackets: 22-25% federal tax is typical, about 30% for a high earner, and 12% only when it is split
  among several modest earners. Add their state's rate. Use 0% if it goes to charity. Roth money is not taxed, and brokerage money and the home are counted without tax. Estate and
  inheritance taxes are not included."

One all-in rate, not a federal field and a state field: heirs often live in another state, and several heirs need one average anyway.

### The engine

`endTaxUS` returns `T * heirsTaxPct / 100` when `ctx.inputs.heirsEnabled`, with `T` the traditional money above the basis, as now; otherwise the
code below it is untouched. That one change reaches every user of the end value:

| Choice | Through |
|---|---|
| Automatic plan (bracket, stay-unders, sizing, start age, order) | `computeCliffPlan`'s `measure` |
| Optimize, and later Search deeper | `optimizePlan`, the same registry objective |
| The two market-history goals | `historyOutcomeSteps` |
| When to claim Social Security | `claim-search.js` |
| Roth conversion bracket search | `computeRothOptimizer` |

**Never worse than today's plan (new, decision 7).** While the box is on, the full planning also makes the plan at today's pricing, values it at the
heirs' rate with one run, and keeps the better by `planCandidateBetter`. So checking the box never leaves heirs less, on the plan's own assumptions,
than leaving it off. It roughly doubles the planning time while on: about 0.25 s more typical and 1.3 s at the 90th percentile (60 households, plain Node), in
the deferred pass, not on each slider step. Optimize gets it through its starting plan. Tried on a patched copy (2026-12-24; the 160 households, guardrails
on): without the check 7 end lower at their own rate by over 0.1%, at 0% and again at 22%; with it none does, by even $1, and the better ones stay better (42 and 17).

**The year-by-year estimate stays as it is.** `lambdaEstimate` guesses the future tax on a traditional dollar when the plan proposes each year's
choices; the whole-plan ranking then decides. Feeding it the heirs' rate too (as its last sample) was measured and is left out: at 24%
it moved 22 of the 160, 14 up and 8 down, typically by 0.2%. At 0% it found one household 27% more, which Optimize finds anyway.

### What changes on screen (box checked)

| Figure | Changes? |
|---|---|
| "After-tax end value" in the bracket, claiming and Plan optimizer cards, and gains against it | yes, heirs' rate |
| Worst 10%, median and projection in the Plan optimizer's history table | yes |
| Dashboard answer "Should I do Roth conversions?" | yes |
| Dashboard answer "What I leave behind" | keeps the total before tax, and adds "about $X after your heirs' income tax at 24%" (left out if money runs out) |
| Net worth, tiles, charts, yearly table, success rates | not repriced; they move only because the plan moves |

The three cards add one line while the box is checked: "After tax at your heirs' rate, 24%." The group's status line gains "Heirs at 24%".

### Saved plans

- Box off: nothing goes stale when this ships. Both fingerprints (`plan-fingerprint.js`) leave the two keys out while off, and add them, last, while on.
- Checking the box or changing the rate re-plans at once. A plan applied for the end value reads "computed for different inputs" and stays in use only
  if it still beats the automatic plan at the new rate, as after any edit. A plan applied for a market-history goal steps aside, as after any edit.
- Unchecking makes them fresh again. Old saves load with the box off.

### Other wiring

`FIELDS` entries (both in the MCP tool), `defaults`, `normalizeState` (a clamp to 0-50, the default when junk), `monteCarloSeed` leaves both keys out by name (the
rate never changes a market path). The printed report's Key assumptions gain a row while on; README,
the methodology card and the version badge are updated. While on, the state, the filing status and the federal rate what-if no longer move the tax on
what is left. US only: Canada taxes the final return itself, so there is no heirs' rate to set.

## Tests and gates

- Vitest: a hand-computed end tax at a flat rate, with IRA basis, at 0%, and with the box off (the same double as today); the rate reaches each
  of the five choices above; the fingerprints and the Monte Carlo seed unchanged while off; a stored end-value plan and a history plan across on, a rate change, and off.
- Playwright: the box shows the field, changes the plan and `window.fireProjectionRows` on a household known to move, and undoes in one step; the
  three card lines; phone width.
- **Gate:** every US and Canada snapshot of numbers is unchanged. Only the UI and saved-state baselines gain the two keys.
- **Gate:** a committed scan script repeats the table on the shipped code, with guardrails off and on, and reports lifetime spending beside the
  end value. At each rate no automatic plan runs out or draws on the home earlier than today's, or ends lower at its own rate: 0 of 160, by the check above.
- Planning time with the box off does not change; with it on, at most about double.

## Limits

One flat rate: no brackets for a large inheritance, no split between heirs, no spouse or trust rules, no state or federal estate tax. The
heirs' money is not grown after the plan ends. The first table is random households without guardrails, on the bond settings from before Step 6 (2 reserve
years, no glide or cap); the guardrails run uses the shipped ones.

## Overlap with other work

The 2027 tax-year branches (`claude/tax-year-2027`, `-states`, `-canada`) touch `solver.js` (imports and IRMAA lines, not `endTaxUS`), `index.html`,
`plan-optimizer.js` and the UI baseline. Build this after they merge.

## Decisions (all approved as recommended, 2026-12-24)

1. **Checkbox off by default, today's numbers when off** (recommended).
2. **One all-in rate, federal plus state** (recommended), or federal only.
3. **Default 24%** (recommended). It is close to right for heirs in the 22% and 24% brackets, and the user can change it.
4. **Which figures change:** the table above (recommended).
5. **Saved plans:** unchanged while off; re-judged when the box or the rate changes (recommended).
6. **Spending more, or least lifetime tax, as a goal:** a separate later choice, not part of this (recommended). The least-tax goal was on the card
   before and was removed (V234); plans applied under it still load.
7. **The never-worse check:** add it, for a slower re-plan while the box is on (recommended), or accept that a few plans end lower.
