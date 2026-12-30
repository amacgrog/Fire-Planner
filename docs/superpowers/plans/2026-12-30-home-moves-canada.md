# Moving house, Canada (PR 3 of the moving spec)

Spec: `docs/superpowers/specs/2026-12-30-moving-state-and-home-design.md` section 3. The US planner has it since V342 (`home-moves-us.md`); the
shared code is `src/shared/core/income/home-moves.js` and `src/shared/core/inputs/home-move-{fields,rows}.js`.

**Goal:** the same "+ Add a home move" list in Canada's Housing. A plan without a move keeps every double, and its saved yearly draw plan stays fresh.

## Decisions

1. **No tax on the gain.** The principal residence exemption covers it, so the sale is not income: nothing reaches the return, GIS or the other benefits. No `homePaid`: `normalizeHomeMoves` writes that key for the US only.
2. **The flipping rule.** A home held under 365 days is taxed as business income (CRA, Principal residence). Not modeled: a home bought in the plan and sold the year after gets an amber note.
3. **Start values** are the US ones, 7% to sell and 3% to buy, as Canada's Other assets has: 4-5% commission plus sales tax and legal fees (trade sites, 2026-12-30), and 1.5-4% to buy (same). The loan starts at 25 years (the US at 30), Canada's `buyTerm`.
4. **Money left over** goes to the non-registered account, all of it cost; nothing is moved to a TFSA with room. The help says so.
5. **A shortfall** is a one-time expense: out of the reserve's yearly spending and of the guardrail and first-withdrawal records, as every `lumpExpense` is. The new home never pays for its own purchase (`wd.homeHold`).
6. **Benefits and credits** that read rent, property tax or the home's value read the lived-in home's: `housingForYear` returns the move's `rentPaid` / `propertyTaxPaid` (whole-year values), and `homeAssessed` (Manitoba) is the untouched value (`homeRun.value`), without a move `bal.home` as today.
7. **The home buyers' amount and the FHSA** stay with Rent -> Buy: a moved year returns `homeValue: null` and `fhsaToRoth: null`.
8. **Running costs** grow as Canada's `housingForYear` grows today's: at the plan's rates, not re-priced on a historical path (the US re-prices them). The sale, the purchase and the loan are re-priced (shared code).
9. **Saved draw plan** (`drawPlanFingerprint`): `homeMoves` is left out by name and added back, as the active moves, only when one happens.

## Tasks

1. **Engine.** `defaults.js` `homeMoves: []`; `normalizeHomeMoves(s, raw, { paid, term })` (US `paid: true, term: 30`; Canada `false, 25`); `housingForYear(..., homes = null)` as the ninth argument (as `makeProjectedExpense` passes it) with a `movedHousing`; in `run-projection.js`
   `planHomes` / `newHomeRun`, `homes` to `makeProjectedExpense`, `homeYearTop` before `assetYearTop`, `homeRun.expense` in `lumpExpense`, both `housingForYear` calls, `homeAssessed`, `wd.homeHold`, `row.homeMove`; the draw-plan fingerprint.
2. **Page.** `homeMovesSpec({ tip, term })`; the note for a sale within a year of buying (Canada: no `homePaid` in the state); `dyn.js`, `index.html` (`#homeMoveGroup` after `#buyLaterFields`, "Not modeled"), `sync-controls.js`, `render.js` (`renderHomeMoves`, the payoff hints and `mortgagePayoffAge`), the group summary, the report, CSV, Sankey.
3. **Text.** `using/housing.md`, `home-equity.md`, `other-assets.md`, `not-modeled.md`, `f-loans-home.md`, README, `lists.md`, `engine.md`, `test-inventory.md`; badge V198.
4. **Tests.** `tests/unit/canada/home-moves.test.js`: a sale and a purchase by hand; a like-for-like cash move equal to none (plan prices, a historical path, a July start); no tax, GIS and benefits unchanged by the gain; Manitoba's and Ontario's credits on the new home; rent after a move; a shortfall not paid by the new home; Rent -> Buy then a move,
   the home buyers' amount once; a death; the fingerprint and the seed; the flipping note; the Sankey balances. `test_home_moves.js` gets a Canada part. Legacy corpus: the one new key. Snapshots: the new controls and texts.

## Corrections (independent review, before building; these win)

1. `homeAssessed` is `homeRun.value` only from the first move on, else `bal.home`: before it a plan with a move equals the one without.
2. The flipping note shows only when the home was held under a year (`r.year - move.bought < 1`): moves are at the start of a year, so only a Rent -> Buy purchase after January or a part first year gives one.
3. `homeMovesSpec` also takes the two cost hints (in Canada the buyer pays the land transfer tax), and `term` replaces both 30s.
4. `normalizeHomeMoves` is called in Canada's `normalize-state.js`; `renderHomeMoves(null)` for an unfinished plan; `wd.homeHold` right after `newWithdrawal`.
5. Tests to update: `bond-working-years.test.js`, `review-fixes.test.js` (they rebuild the old fingerprint), `whole-ages.test.js`, `test_dynamic_lists.js`.
