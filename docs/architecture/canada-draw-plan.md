# Canada's draw order, income lines and plan optimizer

Read before touching `src/canada/core/withdrawals/draw-lines.js`, `draw-plan.js`, `strategies.js`, `src/canada/core/optimizer/` or the Canada plan optimizer card.

Related: [canada-accounts.md](canada-accounts.md), [canada-tax.md](canada-tax.md), [canada-benefits.md](canada-benefits.md), [engine.md](engine.md), [cliff-plan.md](cliff-plan.md) (the US counterpart, a different design).

## Order and line (V154, parity roadmap PR 4)

- **The settings.** `drawOrder` (`'taxable'`, the default, or `'rrsp'`) says which of the non-registered account and the RRSP is drawn first. `drawLine` (`'none'`,
  the default, or an id of `DRAW_LINES`) is one person's net income where RRSP draws stop. At the defaults both withdrawal strategies run the code they ran before (`plainOrder`).
- **The lines** are 2026 figures already in `tax/rules.js`, indexed by `taxIndexFactor`: `zero` (nothing beyond the RRIF minimum, which is what keeps GIS), `basic`,
  `age` (the age amount starts to shrink), `b14`, `oas` (the recovery tax starts), `b20`, `b26`. GIS has no line of its own: it falls from the first dollar.
- **`drawStockAccounts`** (`strategies.js`), used by the standard cascade and `BUCKET_STEP.stocks`: the first account, the second, the TFSA, then the RRSP above the line.
  So a line never leaves spending unpaid, and money above it goes before cash and the bond reserve. Smooth withdrawals replaces the first two steps
  (the order then does nothing); what the line keeps in the RRSP comes from the non-registered account before the TFSA.
- **The room** (`rrspRoomUnder`) counts the return's income, the meltdown, the draws and half the gains so far. A couple's draw takes both partners' money by `tradShareA`,
  so the partner who reaches the line first sets it. A line caps discretionary RRSP stock draws only: a RRIF minimum, a meltdown, a later sale's gain and the reserve's
  RRSP bonds can pass it.
- **An overshoot is cash.** A taxable or RRSP draw can raise more than the need where a benefit starts or stops in a step (`paid` keeps the rest as a negative need). `bankOvershoot` puts more than a cent of it into cash. Before V154 the standard
  cascade recorded a sale's as a negative TFSA draw, the bucket strategy lost it, and an RRSP draw's was lost in both.
- **A stub year whose withdrawals raise the benefits** (`benBack` below 0) takes the part not received from cash, then the savings, never below zero.

## The yearly plan

- **`inputs.drawPlan`** is null or `{ v: 1, years, goal, madeFor }`; `years` maps Partner A's age to any of `order`, `line` and `melt` (`'none'` or the line the meltdown
  fills). A key or a year not named follows the settings. `melt` runs whatever `meltdownEnabled` says. `isValidDrawPlan` guards it in `normalizeState`.
- **It is an input, not `ctx.plan`:** every view, what-if, history run and Monte Carlo path follows it, the result cache keys on it through the inputs, and the engine needs
  no plan mode. It is left out of the Monte Carlo seed, as the two settings are. There is no automatic plan and no guard that drops a stale one: the card says when the inputs changed and
  whether the settings alone now do better.
- `drawPlanFingerprint` hashes every input but the plan, the scenario and the display-only keys (the FI withdrawal rate too, since V158). Compare with `drawPlanIsFor(plan, inputs)`, never the hash itself: it also accepts the hash as made before V158. It takes the plan's goal: for `histSurvive` and `histWorst` it adds `bondsFromRetirement` where the working-year bond rule changed the runs (`workingYearBondsChanged`, V167), so a history plan made before it reads as made for other inputs. Where `planSetsMeltdown(s)` is true, the meltdown card and answer say that the plan sets the meltdown instead of comparing brackets that do nothing; `rrspDrawnFirst(s)` / `drawOrderText(s)` say what the order setting really does (smooth withdrawals and the `zero` line override it). `drawPlanPhases` puts a plan into words.

## The search (`src/canada/core/optimizer/plan-search.js`)

- **`searchPlanSteps`** ranks by `planBeats`: lasts longer, first home draw later, then the US guardrails rule (V190: a plan that spends less over life than today's ranks below every plan that does not; `floor` is today's `spend`), then `afterTaxEstate`, a dollar being a tie, then more spending. Before V190 more spending came ahead of the estate, so with guardrails the search bought spending with it. The start-age search uses the same ranking, and both cards say every change through `changeText` (`change-text.js`). One choice for all years, then runs of 10, 5 and 3
  years (and 2 and 1 when deeper), then `simplerSteps`, which joins neighbouring stretches when that gives up at most 1% of the gain (0.2% deeper). A run takes about a millisecond or two; the caps are `PLAN_RUNS`.
  It is a greedy search: it does not promise the best plan there is.
- **Deeper** then runs both plans over every historical start year; a plan that lasts in fewer, or whose median or worst 10% is more than 0.1% lower, is not offered.
- **`historySearchSteps`** (goals `histSurvive`, `histWorst`) tries every order and line for the whole retirement, the quick search's plan and eight reserve shapes, under the US rules of
  `src/shared/core/analysis/history-rank.js` (moved from `src/us/` in V154, its end value behind the `afterTaxEndValue` seam, with `spend-floor.js`).
- **The card** (`src/canada/ui/results/plan-optimizer.js`) runs the generator in 30 ms slices, parks while closed and drops the job when the state changes. A market scenario locks it. Under
  the test hold it waits for `__test_flushPlanSearch()`.
- Tests: `tests/unit/canada/draw-plan.test.js`, `test_canada_plan_optimizer.js`.
