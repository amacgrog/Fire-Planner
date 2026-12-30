# Moving house, US (PR 2): the build plan

Spec: `docs/superpowers/specs/2026-12-30-moving-state-and-home-design.md`, section 3. Builds on the state moves (US V341). Not reviewed yet.

Three things the engine code allows more simply than the spec says:

- **One running price index.** `homeIndex` starts at 1 and is multiplied by the year's `1 + homeGrowthYear` once a year, after the last pass. A typed sale price, or a purchase that follows
  home prices, is `price × homeIndex`; one that stays in the budget is `price × factor`. The path's prices and a part first year are in the index already, so nothing is re-priced.
- **The home's state is a year.** `stateIncomeTax` takes `codeYear`. The home keeps the year it was bought (0 for today's), and its gain is taxed with that `codeYear`: no second state argument.
- **The home cannot pay for its own purchase** through one number on `wd`, `homeHold` (`-net` below 0, else 0). `takeHomeEquity` holds back `min(homeHold, amount)`, lowers `homeHold` by it, and
  draws only the rest. The part held back stays in `wd.need`, so the year is short by today's rule.

## 1. The input

- `homeMoves: []` in `defaults.js`; `normalizeHomeMoves` in `src/shared/core/inputs/` (whole ages, the two choices guarded, money at least 0, percents within limits, blanks kept as null).
- `homePaid` (null): `FIELDS`, markup, `clear` rules as for another blankable amount. Fingerprint: both keys join only with an active row and a tenure other than Rent. Monte Carlo seed: left out by name, always.
- `activeHomeMoves(inputs)` (shared, pure): the finished rows after today, in age order, up to the plan's end, after a Rent → Buy purchase, the first of a year. A sale needs a home owned then.
- `test_dynamic_lists.js` counts, `whole-ages.test.js`, the module map and the legacy corpus follow.

## 2. The homes: `src/shared/core/income/home-moves.js`

- `newHomeRun(ctx)`: null without an active move. Else one entry per home: `from`, `to`, own or rent, yearly costs, price, loan terms, `stateYear`.
- `planHomes(ctx)`: the same list priced at the plan's own inflation, with loan schedules. Read by `makeProjectedExpense`, `debtAt` and the notes; the run never writes it.
- `homeYearTop(run, year, bal, factor, ...)`: in a move year computes sale, costs, owed, drawn, purchase, loan (`buildDeferredMortgage`), gain and net; writes `bal.home`, `bal.mortgage` and a
  positive `net - gain` into `bal.taxable` and `bal.taxableBasis`. Called once before the passes, next to `assetYearTop`, so no snapshot entry.
- `housingForYear` gets a last argument `homes = null`; from the first move year it reads the home of the year (cost × the plan's growth for that cost, as today). Null leaves every existing statement as it is.
- `bal.home` is read under a tenure test in `balances.js`, the row's `homeEquity` and `takeHomeEquity`: after a move to renting `bal.home` and `bal.mortgage` are 0, so those need no change.

## 3. The year

- `net - gain` below 0 joins `lumpExpense` (already left out of `reserveSpend`, the guardrail record and `refillCap`). The gain joins `LUMP_OUT.gainA/B` and `flowTotal`, half each, all of it to a survivor or a single person.
- Exclusion: `figures(ctx).homeExclusion`; the two-year test; the survivor's death year and the next; two single filers separately. Half a couple's cost steps up at the death.
- Check how `lambdaEstimate` and the IRMAA lookback treat a lump gain, and that the home gain is treated the same (it must not be repeated in future samples).

## 4. State tax

- Profile: `homeGainA/B`, `homeStateYear`, `homeTestMet`, zeros and false without a sale, always present (one shape).
- In each of `taxFor`'s three branches: when the home's state is the year's own, the gain stays in `sources.gains`, with `sources.homeGain` for the exemption. When it isn't, it comes out of
  `sources.gains` and a separate scratch return holding only the gain goes through `stateIncomeTax(..., homeStateYear)`. Its tax counts in the federal state-tax deduction.
- Rule rows: `homeSale: 'exempt'` (Washington), `'exemptIfTest'` (Pennsylvania). Every other income-tax state's conformity to section 121 is checked at its own source, and dated in the batch notes.

## 5. The page

- The list in Housing, its note from the run (`row.homeMove`), `homePaid`'s amber line, `rentGrowth` shown when a move ends in renting, the summary, the report, CSV columns, the Sankey items.
- The readers listed at the end of spec section 3. The guidance's "sell now and rent" sets `homeMoves: []`.
- Help and page text: spec section 4. Badge V342.

## 6. Tests

- Hand-computed: the $74,000 example; the $358,000 drawn home; the $29,000 Massachusetts sale with a move to Florida the same year; Pennsylvania and Washington; exclusion by filing, and for a survivor in years 0, 1 and 2.
- Equal by construction: a like-for-like move with no costs and the same loan-free home gives the unmoved run's balances; partner symmetry; a blank row equals no row, to the last bit.
- An unaffordable purchase is Short, and a plan already living on its home stays as it was. A move in the plan's first, last and part year. A second move sells the first purchase.
- `tests/golden.js`, the estimate-site and purity guards, the benchmark with `--warm-analysis`, a root UI script and a 390 px check.

Order: 1, 2 and 3 with their tests, then 4, then 5; the engine commit leaves every existing baseline untouched except the added keys.
