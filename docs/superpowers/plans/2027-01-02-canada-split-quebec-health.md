# Canada V209: the pension split counts Quebec's health contributions and the dividend tax credit

Written at main `0aa32f7` (Canada V208). Nothing in the US planner changes, and with splitting off nothing changes.

## The error

`searchPensionSplit` (`src/canada/core/tax/tax.js`) prices two returns for each transfer. Three things `incomeTaxCA` charges are not in that price:
1. **Quebec's Health Services Fund contribution** (`quebecHsf`): 1% of each partner's own income other than pay and OAS, from $18,500 to a $150 step at $33,500, then again from $64,355 to $1,000. It moves with the split.
2. **Quebec's drug premium** (`quebecRamq`): set by the couple's income, which a split does not change. But it is a medical expense, so it moves the credit and the best claimant.
3. **The dividend tax credit, every province** (`dtcA` / `dtcB`, passed as 0). A split that leaves a partner without tax wastes their credit.

The tax shown is right; only the transfer chosen is not the best. V208's comparison by `taxFor` does not repair it: it only refuses a worse second split, and a year whose income covers its spending keeps its first split unchecked.

## Measured with a prototype

Distance of each final year's tax from the best of 201 transfers, at that year's own draws (today's dollars):

| | Years | Mean | Years over $20 | Worst |
|---|---|---|---|---|
| Quebec today (seeds 5000, 8000) | 477 | $10.68 | 58 | $462 |
| With 1 and 2 | 477 | $2.28 | 7 | $445 |
| With 1, 2 and 3 | 477 | $0.01 | 0 | $4 |
| Ontario today / with 3 (seed 6000) | 44 | $4.40 / $2.29 | 1 / 0 | $92 / $16 |
| British Columbia today / with 3 (seed 7000) | 110 | $0 / $0 | 0 | $0 |

After-tax estate at the end, today's dollars, every couple with splitting on:

| | Couples | Mean | Over +$500 | Under -$100 |
|---|---|---|---|---|
| Quebec | 143 | about +$195 | 23 | 4 |
| Ontario | 66 | +$114 | 3 | 2 |
| British Columbia | 70 | +$27 | 2 | 1 |

**Why dividends belong in this change.** With 1 and 2 alone seed 8036 ends $401 lower: from 85 the income covers the spending, and the split that is best for the health fund wastes dividend credit, up to about $100 a year. With 3 it does not.

**The lower couples.** A better split in one year changes later ones: more room under an RRSP income line (seed 6094 ends $5,331 lower with its line, $563 higher without), guardrails (5085: -$4,384, +$1,076 without them or the line), or a larger meltdown, which is sized from the first split (7042, with 1 and 2). Same cause as V208. 5079 (-$704) and 8017 (-$1,125) are lower only with 3 and are **to be explained before merging**.

**Time:** no measurable change in any province.

## The change

- `buildTaxProfile`'s `splitPay` gets, beside `med` and `rk`: `dtcA`, `dtcB`; `offA`, `offB`, what the health fund does not count (pay less the self-employed part, OAS, the dividend gross-up); and `drug`, how many partners pay the drug premium (0 to 2). The last three are 0 outside Quebec. One object shape in every province.
- The health fund's base is one function, `hsfBase(net, off)`, used by `incomeTaxCA` and the solver, so the gross-up factor and the OAS rule stand once.
- `searchPensionSplit`: the drug premium is worked out once per solve from the couple's income and added to the medical expenses; the health fund is priced per transfer with `kept` (Quebec before 65) as `incomeTaxCA` does with `provShift`; `dtcA` / `dtcB` go to `personTaxCA`.
- The draws' second solve (`splitWithDraws`) needs nothing new: `split.pay` is the same object, and the couple's income already holds the draws.
- The memo: the five new values join the key, the entry and `NO_PAY`; `split-memo.test.js` changes each alone.
- Still left out of the solver, as today: the minimum tax, benefits (GIS and the provincial programs) and Ontario's care-at-home credit. The comment and `canada-tax.md` say so.

## Tests

`tests/unit/canada/split-quebec-health.test.js`:
- Solver against `incomeTaxCA` on a grid of 400 transfers, 200 made-up returns each for Quebec, Ontario and Manitoba, with dividends, medical expenses, OAS, pay, children and ages 60 to 90: within $10 for the full search and the search from a start. It fails today.
- A hand-worked couple where the health fund alone decides the transfer, figures from the 2026 rule written out.
- A couple where a partner with dividends would owe nothing: the split leaves enough tax to use the credit.
- Quebec before 65: a split pension stays in the base of the partner who got it.
- A year with a surplus and no draws (seed 8036's shape): the year's tax is the lowest on the grid.
- Identical rows with splitting off, single, and after a death.

Mutations, each to be caught: no health fund, no drug premium, `drug` counted once, OAS left in the base, `kept` left out, dividends 0, each new value missing from the memo's key.

Gates: the table above measured again with the built code; `tests/snapshots/canada.json` moves only in scenarios with splitting on; US files unmoved; search time within 5%.

## Docs

`docs/architecture/canada-tax.md` (what the solver counts and leaves out), `test-inventory.md`, `README.md`, `ca-pension-splitting.md` (one clause: it counts Quebec's health contributions), badge V209. Check `main` for a badge taken in the meantime.

## Order

Opus review of this plan, fixes, build, full run on GitHub, Opus review of the diff. The PR and the merge wait for the owner.
