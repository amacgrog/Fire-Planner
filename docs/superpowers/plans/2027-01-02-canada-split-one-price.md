# Canada V209: the pension split is chosen with the tax the year is charged

Written at main `0aa32f7` (Canada V208). Nothing in the US planner changes, and with splitting off nothing changes.

**History.** The first draft added Quebec's health contributions and the dividend credit to the solver's own price. The Opus review found that draft sound but with two more things left out, and suggested pricing with `incomeTaxCA` itself. A prototype of that is as accurate, faster than today and less code, so this plan replaces the draft. Opus then checked this version: sound, its five fixes are worked in.

## The error

`searchPensionSplit` (`src/canada/core/tax/tax.js`) has its own copy of a couple's tax. It misses what `incomeTaxCA` charges: Quebec's health fund contribution and drug premium (a medical expense), the dividend tax credit in every province, the home buyers' amount by the income after the split, New Brunswick's and Prince Edward Island's family reduction, Ontario's care-at-home credit, and the minimum tax. The tax shown is right; the transfer chosen is not the best. A second split (V208) is refused when it is worse, but a year whose income covers its spending keeps its first split unchecked.

## The change: one price

- `solvePensionSplit(ctx, split, profile, { trad, gains, maxA, maxB, start })` prices each transfer by writing it on the profile (`setSplit`, moved to `tax.js`) and calling `incomeTaxCA(ctx, profile, gains, trad)`. The solver's own copy (`combinedTax` and its medical, spouse, children and Quebec parts) goes.
- `buildTaxProfile` builds the profile first, with no split, then solves with `trad` and `gains` 0 and calls `setSplit`. `splitPay` goes; `split` keeps the totals, eligible amounts, ages and year. The order matters: everything `buildTaxProfile` puts on the profile must be there before the solve.
- `splitWithDraws` passes the year's draws and gains, and the two halves from `eligibleA` / `eligibleB`, which are read before the solve writes the profile. The solve ends with the profile as it found it.
- **One search.** Both solves use the short one (32 cells, the equal-income transfer, the start, then golden-section steps): the first from 0, the second from the first. The 96-cell search goes.
- **The memo** stays, 8 a year: its key is every profile field `incomeTaxCA` reads, in one list (`SPLIT_KEY`), with the index factors, the province, the tax year, the federal rate change, the draws, the gains, both halves and the start. The key is written to a module `Float64Array` and copied only on a miss; `dependents` as the two counts `incomeTaxCA` takes from them (children under 18 and under 19): `dependentsInYear` builds a new array each call for a plan with a child, so by reference nothing would ever be found and the search took twice as long. A missing field is NaN in the key, never -1, which is a final return's `amtCarry`. An array or a string a call made the plan search 15% slower.
- Left out on purpose: benefits (`taxFor` adds them). They hardly move with a split: pricing with `taxFor` changed no measured gap.

## Measured with the prototype

Each final year's tax against the best of 201 transfers at that year's own draws, every other couple, years with draws, today's dollars, mean (worst):

| | Years | Today | One price, both searches short |
|---|---|---|---|
| Quebec, seeds 5000 | 293 | $23.53 ($819) | $0.02 ($3) |
| Ontario, seeds 6000 | 206 | $15.71 ($610) | $0.04 ($5) |
| Manitoba, seeds 8000 | 245 | $0.05 ($6) | $0.01 ($2) |

With the 96-cell first search: Quebec seeds 8000 $18.09 ($305) to $0 ($0), British Columbia seeds 7000 $5.35 ($203) to $0 ($0). The review found the same in surplus years (Quebec up to $328, Ontario $133 today).

After-tax estate, mean a couple, both searches short: Quebec (seeds 5000) +$146, Ontario +$121, Manitoba -$491, nearly all of it seed 8044 (below; +$28 with the 96-cell first search).

**The lower couples** are knock-on effects, not worse tax in the year:
- Meltdowns are sized from the first split (review: with today's meltdown amounts forced, seed 5079 goes from -$704 to -$3 and 8017 from -$1,125 to $0).
- Income lines: 5085 (-$4,384) and 5035 (-$1,924) in Quebec. With the health part alone and no line or guardrails they gain $1,076 and $899.
- Guardrails: with the short first search seed 8044 (Manitoba) spends $15,979 more and leaves $37,319 less; without guardrails the two searches differ by $512.

**Time**, the example's plan search in Ontario: 10.8 to 12.5 s today, 9.4 to 10.0 s with this change. With one child: 10.4 to 12.0 s today, 10.7 to 11.3 s.

**What the short first search gives up** (review): in real plans, ten provinces, nothing over $15 in a year (today's worst: $833). On some 14,400 made-up returns three solves were over $20: $36 in Ontario, $61 and $34 in Newfoundland.

## Tests

- `split-memo.test.js`, rewritten for the new call: each key value changed alone gives the double a new solve gives; a proxy over the profile fails when `incomeTaxCA` reads a field the key lacks, in every province, with children, medical expenses, dividends, self-employment, a home buyer, minimum-tax carryovers, draws, and a LIF together with a spousal RRSP (the LIF fields are read only then).
- New `split-one-price.test.js`: in all ten provinces the solve is within $20 of the best of 400 transfers on 60 made-up returns each (pay, dividends, medical, children, OAS, ages 60 to 90; a fixed seed, since rare returns go over, see above); today's code fails it. The same for the second solve, with draws, gains and spousal attribution. Plus hand-worked couples: one where Quebec's health fund alone decides, one where dividend credit would be wasted, one before 65 in Quebec.
- A surplus year with no draws has the lowest tax on the grid.
- The profile after a solve equals the one before, field by field.
- Callers in `tax-brackets.test.js`, `official-pages.test.js`, `split-after-draws.test.js` and `install-test-hooks.js` move to the new call through one test helper; hand-worked expected figures stay as they are.
- Rows identical to V208 with splitting off, single, and after a death.

Mutations to catch: each key field left out, the halves swapped, the profile not put back, the first solve before the profile is complete, draws or gains left out of the second solve, no golden-section steps.

Gates: both tables again with the built code; `tests/snapshots/canada.json` moves only in scenarios with splitting on; US files unmoved; the plan search no slower than today, without children and with one.

## Docs

`canada-tax.md` (the split entries: V187's grid and the "leaves out" list go), `test-inventory.md`, `README.md`, `ca-pension-splitting.md` (one clause), `tests/engine-purity.json` (the key buffer is scratch), badge V209. Check `main` for a badge taken in the meantime.

## Order

Opus check of this version, build, full run on GitHub, Opus review of the diff. The PR and the merge wait for the owner.
