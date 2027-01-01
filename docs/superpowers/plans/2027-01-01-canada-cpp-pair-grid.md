# Canada V206: Partner A's CPP by Partner B's CPP

PR 3 of [the series](2027-01-01-canada-split-speed-cpp-estimate-grid.md), in full, against main `1c1fa77`. Where the two differ, this one holds.

## What the person sees

In "When to start CPP and OAS", a couple whose two CPP start ages are both open gets one more grid, first: Partner A's CPP age down, Partner B's across. Every cell is the change in what is left after
tax from today's ages, as in the grids there now (or "out at 84"), with the same shading, star and outline. The line above it: "**Both CPP ages**, with OAS at 70 for Partner A and 69 for Partner B". A partner
without an OAS age to compare is left out of that line; with neither, it ends after "ages".
The two CPP by OAS grids fold under "Each partner's CPP and OAS". The fold keeps its open or closed state when the card is drawn again. A single person's card, and a couple's with one CPP age open, stay as they are.

## Measured first (a prototype in a copy, eight couples)

| Household | Runs the grid adds | Time it adds | Whole card | Better ages found |
|---|---|---|---|---|
| The page's example with Partner B's CPP at 700 and spending of 70,000 | 197 | 0.8 s | 2.5 s | yes, $874 (66/70/62/69 to 65/70/64/69) |
| 55 and 52, Ontario | 64 | 0.3 s | 3.0 s | no |
| Quebec (169 cells) | 132 | 0.4 s | 1.8 s | no |
| Five others | 72 to 100 | 0.1 to 0.6 s | 0.6 to 1.8 s | no |

So the earlier plan's first and second stage (a result shown while the grid is worked out, and `done` in the kept result) is **dropped**: it guarded against a wait that is a small part of the whole. The card's job code does not change.

**After the Opus review (2027-01-01).** On a slower device the whole card takes 2 to 16 s (4x slower CPU), the grid's part 0.5 to 3 s; the rest is today's search. Changed: the legend says what a couple's outlined
cell holds; a second sentence says when ages that leave more were passed over because they draw on the home sooner; no fold when no OAS age is compared; at the cap the last better cell is the best as it is;
"never worse" means by the card's ranking; the tests use two couples where the search does go again, one with an OAS age that moves. In 301 random couples no cell beat the best.

## The search (`src/canada/core/optimizer/claim-search.js`)

After the two climbs and before the partners' grids, when there are two axes, both CPPs are open (`fixed === null`) and both have more than one age:
1. Run every pair of CPP ages at the best OAS ages (`run` keeps what it has seen, so a part is free).
2. If a cell beats the best (`planBeats`, today's spending as the floor), climb from the best such cell and fill the grid again around the result. At most five times: each round is a strict gain, but `planBeats` has a $1 tie, so a cap is the safe end.
3. Then the partners' grids, around the final best. Their cells were all tried by the last climb, unless it stopped at its fourth round, as today.

Returns `pair: { oasA, oasB, cells: [{ a, b, m }] }` or null; `oasA/B` is null where that OAS is not compared. The best can only get better than today's search. It is still not a promise of the best of all 4,356 combinations, and the card does not say so.

## The card (`src/canada/ui/results/cpp-claiming.js`)

`gridHtml` splits into a table builder (rows, columns, a cell at each, corner text, `is` current, `is` best, title) and its two callers. `guardrailText` reads the pair's cells too. The fold is a `<details>` whose
`open` is read into a module variable before each redraw (a `toggle` listener would lose a press just before one), and the redraw keeps the keyboard focus on it. Styles: the existing `.claim-grid`; the table scrolls inside its own wrap on a phone.
Outline and star: the cell of today's two CPP ages and of the best two, as the other grids do (the OAS ages are the best ones, so the outlined cell need not be $0; the line above says which OAS ages are used).

## Tests

- `claiming-what-ifs.test.js`: on a couple, (1) 121 cells, and two corner cells equal plain runs with those four ages; (2) no cell beats the best, on the example couple, where today's search stops short, so the test fails without step 2;
  (3) the same for Quebec with 169 cells; (4) a collecting partner, one with the amount as paid at the start age, and a single person give null; (5) ages already past 60 shorten the sides.
- `test_canada_claiming.js`: the grid is first, with 121 cells, one star and one outline; the fold holds the other two and stays open over an edit; Apply and Undo as now; 390 px: the page does not scroll sideways, the table does.
- Snapshots: Canada's UI baseline changes only where the card's text does.

## Docs

`README.md`, `docs/help/pages/using/canada.md` (the card's paragraph: "one partner at a time" goes) and `ca-cpp-oas.md` ("Try it"), `docs/architecture/canada-tax.md`, `test-inventory.md` if its line changes, badge V206.
