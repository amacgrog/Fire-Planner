# Canada V211: the pension split is chosen with the tax the year is charged

Written at main `0aa32f7` (Canada V208) as V209, built as V211. Nothing in the US planner changes, and with splitting off nothing changes.

**History.** The first draft added Quebec's health contributions and the dividend credit to the solver's own price. The Opus review found that draft sound but with two more things left out, and suggested pricing with `incomeTaxCA` itself. A prototype of that is as accurate, faster than today and less code, so this plan replaces the draft. Opus then checked this version: sound, its five fixes are worked in. Fable reviewed it next (asked for by the owner): build it after fixing two defects, the tie rule and the first search's cells; both were checked with the prototype and are in below.

## The error

`searchPensionSplit` (`src/canada/core/tax/tax.js`) has its own copy of a couple's tax. It misses what `incomeTaxCA` charges: Quebec's health fund contribution and drug premium (a medical expense), the dividend tax credit in every province, the home buyers' amount by the income after the split, New Brunswick's and Prince Edward Island's family reduction, Ontario's care-at-home credit, and the minimum tax. The tax shown is right; the transfer chosen is not the best. A second split (V208) is refused when it is worse, but a year whose income covers its spending keeps its first split unchecked.

## The change: one price

- `solvePensionSplit(ctx, split, profile, { trad, gains, maxA, maxB, start })` prices each transfer by writing it on the profile (`setSplit`, moved to `tax.js`) and calling `incomeTaxCA(ctx, profile, gains, trad)`. The solver's own copy (`combinedTax` and its medical, spouse, children and Quebec parts) goes.
- `buildTaxProfile` builds the profile first, with no split, then solves with `trad` and `gains` 0 and calls `setSplit`. `splitPay` goes; `split` keeps the totals, eligible amounts, ages and year. The order matters: everything `buildTaxProfile` puts on the profile must be there before the solve.
- `splitWithDraws` passes the year's draws and gains, and the two halves from `eligibleA` / `eligibleB`, which are read before the solve writes the profile. The solve ends with the profile and `split.x` as it found them: on a miss, on a kept answer and on the early return.
- **One search.** Both solves use `searchNear` (the start, cells, the equal-income transfer, then golden-section steps): the first with 64 cells from 0, the second with 32 from the first. The 96-cell search goes. Made-up returns, ten provinces, worst miss of a first solve: 32 cells $68, 48 $28, 64 $9.
- **The tie rule.** Among transfers within half a cent of the lowest tax found, the one nearest the start is kept, and the start is priced first. Where the tax is flat the search kept whichever transfer won on rounding: 6% of first splits moved money ($8,000 to $13,000 on average) for no saving, and the meltdown, sized from the first split, then drained a different partner's RRSP. It also made the result depend on which partner is called A. `minTax` is the lowest tax seen; a kept transfer that falls more than half a cent behind it is replaced.
- **The memo** stays, 8 a year: its key is every profile field `incomeTaxCA` reads, in one list (`SPLIT_KEY`), read after the split is taken off the profile (`setSplit` to 0, so `otherA` is `split.totalA`), with the index factors, the province, the tax year, the federal rate change, the draws, the gains, both halves, the start and the cells. The key is written to a module `Float64Array` and copied only on a miss; `dependents` as the two counts `incomeTaxCA` takes from them (children under 18 and under 19): `dependentsInYear` builds a new array each call for a plan with a child, so by reference nothing would ever be found and the search took twice as long. A missing field is -Infinity in the key, never -1, which is a final return's `amtCarry`. An array or a string a call made the plan search 15% slower.
- Left out on purpose: benefits (`taxFor` adds them). They hardly move with a split: pricing with `taxFor` changed no measured gap.

`buildTaxProfile`'s returned `splitA` / `splitB` have no reader outside it and go.

## Measured with the prototype (tie rule, 64 and 32 cells)

First splits against the best of 151 transfers, surplus years included, today's dollars, mean (worst) a year. Priced with the benefits in as well: the same.

| | Years | Today | New |
|---|---|---|---|
| Quebec, seeds 5000 | 371 | $9.95 ($552) | $0.00 ($1) |
| Manitoba, seeds 8000 | 327 | $3.77 ($180) | $0.00 ($1) |
| Ontario, low incomes, seeds 6000 | 298 | $79.68 ($1,023) | $0.00 ($0) |
| Newfoundland, low incomes, seeds 7000 | 377 | $1.16 ($60) | $0.00 ($0) |
| Historical mode, Ontario, Quebec, New Brunswick: final splits, nominal | 94 | $51.79 ($1,954) | $0.00 ($0) |

After-tax estate, mean a couple, against today (and the lowest couple): Quebec +$134 (-$4,532, seed 5085), Manitoba +$36 (-$202), low-income Ontario +$1,000 (-$4), low-income Newfoundland +$88 (-$27).

**The couples that still end lower** are knock-on effects: the meltdown is sized from the first split (with today's amounts forced, 5079 goes from -$704 to -$3 and 8017 from -$1,125 to $0), and income lines (5085 and 5035, which gain without their line and guardrails). Without the tie rule and the 64 cells seed 8044 ended $37,319 lower; with them it is not among the lowest.

**Time**, plan search run alone: the Ontario example 10.7 to 11.0 s today, 11.3 s new; a Quebec couple with a workplace pension 4.7 to 5.1 s today, 4.6 to 4.7 s new.

**Follow-up, not here:** size the meltdown after the split has settled.

## Tests

- `split-memo.test.js`, rewritten for the new call: each key value changed alone gives the double a new solve gives; proxies over the profile and, as today, over `ctx`, `inputs` and `taxFactors` fail when `incomeTaxCA` reads a field the key lacks, in every province, with children, medical expenses, dividends, self-employment, a home buyer, minimum-tax carryovers, draws, and a LIF together with a spousal RRSP (the LIF fields are read only then).
- New `split-one-price.test.js`: in all ten provinces the first solve is within $10 of the best of 400 transfers on 60 made-up returns each (pay, dividends, medical, children, OAS, ages 60 to 90; a fixed seed); each candidate profile is built by hand in the test, never with `setSplit`, or a wrong `setSplit` would pass; today's code fails it. The same for the second solve, with draws, gains and spousal attribution, within $20 (32 cells; some 7,400 made-up returns had two over, $61 and $34).
- Ties: a flat curve gives the start back; the partners swapped give the mirrored transfer, on the Manitoba couple of the review (both 66, incomes $37,700 and $31,200) and on 100 made-up returns whose two best transfers differ by more than a cent. Plus hand-worked couples: one where Quebec's health fund alone decides, one where dividend credit would be wasted, one before 65 in Quebec.
- A surplus year with no draws has the lowest tax on the grid.
- The profile and `split.x` after a solve equal the ones before, field by field: on a miss, a kept answer and the early return.
- Callers in `tax-brackets.test.js`, `official-pages.test.js`, `split-after-draws.test.js` and `install-test-hooks.js` move to the new call through one test helper; hand-worked expected figures stay as they are. `tax-brackets.test.js` allows $3 of miss on 360 Ontario households: kept, measured with the built code; if one is over, the household and its figure are named in the test, the limit is not raised for all.
- Rows identical to V208 with splitting off, single, and widowed from the start (earlier years of a couple who later lose a partner do change).

Mutations to catch: each key field left out, the halves swapped, the profile not put back, the first solve before the profile is complete, draws or gains left out of the second solve, no golden-section steps, no tie rule, `split.x` left changed.

Gates: both tables again with the built code; `tests/snapshots/canada.json` moves only in scenarios with splitting on; US files unmoved; the plan search no slower than today, (at most 5% over in any): the example, with one child, and a couple with a workplace pension.

## Docs

`canada-tax.md` (the split entries: V187's grid and the "leaves out" list go), `test-inventory.md`, `README.md`, `ca-pension-splitting.md` (one clause), `tests/engine-purity.json` (the key buffer is scratch), badge V211 (`main` took V209 and V210 in the meantime).

## Order

Opus check of this version, build, full run on GitHub, Opus review of the diff. The PR and the merge wait for the owner.
