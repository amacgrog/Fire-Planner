# US retirement accounts, contributions and penalties

Read before touching the account inputs, the account ledger, contribution limits, RMD / 72(t) sizing or the early-withdrawal penalty.

Related: [engine.md](engine.md), [magi-iteration.md](magi-iteration.md), [self-employment.md](self-employment.md), [lists.md](lists.md), [us-state-tax.md](us-state-tax.md).

## Retirement accounts and the account ledger

- **Retirement accounts (US).** Four accounts per partner: `tradIraA/B`, `trad401kA/B`,
  `rothIraA/B`, `roth401kA/B` (all `.money`), plus `rothIraBasisA/B` (dollars; **0 means "not entered"**
  and the engine assumes `ROTH_BASIS_ASSUMED_PCT` = 50% of the balance, enter 1 for none) and
  `roth401kBasisPctA/B` (slider, default 50). The snapshot grid and `tests/historical_rates.js` use the
  planner's own basis defaults (so they run at 50%); hand-computed tests pin 100% through
  `translateFieldList` / `pinBasis`. `openingAccounts()` reads them (Partner B's are zero in
  single-person mode: B's balances are ignored, not summed); `bal.traditional/roth` start as the sums.
  The old pooled `traditional`, `roth`, `traditionalSharePctA` and `rothBasisPct` are retired and **not
  migrated** (owner decision): `normalizeState` deletes them, so an old save opens with default
  accounts. Under the pooled `bal.traditional + bal.bondTraditional` and `bal.roth + bal.bondRoth` sits
  the **account ledger** (`accts`, `accountsNew/Contribute/Convert/Clone/Restore`): each account's
  SHARE of its pool in `ACCOUNT_SLOTS` order `[IRA A, 401(k) A, IRA B, 401(k) B]` (Roth pool: Roth IRA A,
  Roth 401(k) A, Roth IRA B, Roth 401(k) B). Growth, ladder/refill moves and draws are pro rata and
  leave shares alone; only a contribution (to the owner's account; employer match to the traditional
  401(k), mega-backdoor to the Roth 401(k)) or a Roth conversion (IRAs first, then 401(k)s, into the
  same partner's Roth IRA) changes them. The ledger is cloned/restored with the MAGI-iteration snapshot
  (`accountsClone/Restore`, next to `rothLedgerClone/Restore`): a new mutable ledger must be added
  there in the same commit. `window.__test_accountTrace` returns per-year account balances.
  The engine reads the ledger: RMD and 72(t) sizing use `accountsOwnerShareA(accts.trad)` (A's
  current share of the pool), and a partner's RMD / 72(t) amount is drawn from that partner's own
  accounts (`accountsDraw`; a single person or the survivor owns everything, so the draw is pro rata and
  no share moves). Roth conversions come from the IRAs first.
  There is no blended penalty fraction: the 10% is decided per account (`src/us/core/accounts/penalty-status.js`).
  Each year `accountStatuses` (`account-ledger.js`) gives each of the four slots `penaltyStatus(kind, ownerAge,
  { rule55 })`: `free` (no 10%: the owner is 59½ or older, or the slot is a 401(k) and `rule55Applies`) and
  `qualified` (59½ or older, so Roth earnings are tax-free too); a deceased partner's accounts in the survivor
  period are free and qualified, and the traditional and Roth accounts of a slot share its status. A discretionary
  traditional draw takes one group at a time (`tradGroup(wd, penalized)`: the slots with that `free` flag, minus
  SEPP slots, pro rata inside the group), and the traditional solvers (`solveTraditionalForNet`,
  `solveTraditionalForNetFromNeed`) charge 10% of the whole draw for a penalized group and nothing otherwise. A Roth draw is split per account by `rothSlotSplit` (`roth-ledger.js`):
  a Roth IRA pays basis first, then conversions still inside their five years, then earnings; a Roth 401(k) pays
  earnings pro rata; the 10% falls on the conversions and earnings of a non-free account, income tax on the
  earnings of a non-qualified one. While some money would be penalized (`hasPenalizedMoney`), the strategies draw
  penalty-free money only (`rothFreeCaps`: an early Roth IRA up to its basis, an early Roth 401(k) nothing), in a
  changed order (cash and the bond reserve before Roth basis; the `*_PENALIZED_ORDER` lists in `strategies.js`), and
  leave the rest to `takePenalized` (`draws.js`). It runs after the inherited-account last resort (`takeInherited`) and
  just before home equity, and repeatedly takes the cheapest source per gross dollar (tax plus 10%), one source at a
  time: the penalized traditional group (both partners, pro rata) or a single Roth account. Every draw that takes a group
  of accounts (the penalty-free traditional group in `takeTraditional`, the split draw's one partner, `fillTraditional`, the
  free Roth room of `rothFreeCaps`, the mix weights' `freeTrad`, and each `takePenalized` source) sizes its room in a bucket
  as its accounts' whole dollars, never more than the bucket (`groupRoom`, `penalty-status.js`), not their share of the
  bucket: the shares are shares of the pool (stock + bond bucket) and the ledger renormalizes them after each draw, so once a
  group that is only part of the pool had drawn from one bucket, its share of the other understated what it held. In
  `takePenalized` the cheapest source then never emptied, the passes ran out and the year fell through to home equity with
  penalized money left (fixed in V144); in the penalty-free draws a stock call then a bond call left free money undrawn, which
  went to penalized money or home equity (fixed in V145). An early Roth IRA's free room is its basis, in whichever bucket is
  drawn. The rooms of several Roth accounts can add up to more than the bucket; `rothDraw` caps the draw at the bucket.
  Forced amounts (RMD, 72(t)) never pass through this and are never penalized.

## The bridge reserve and the early-withdrawal penalty (bond reserve split PR 3)

- The bridge reserve (`bridgeBondYears`, `bal.bridgeBonds`; engine detail in [engine.md](engine.md)) is brokerage money, so spending it is
  penalty-free and counts in `penaltyFreeMoney` like any taxable bond: it is the money that lets a retiree under 59 and a half avoid
  both a low-priced stock sale and, with it, the early-withdrawal penalty on traditional money. It is never bought from traditional or
  Roth accounts (a reallocation there is the retirement reserve's).
- It ends the first year every living partner is 59 and a half (`bridgeOverAt`): `endBridge` moves the bonds and their basis share
  to brokerage stocks, no tax, since the retirement accounts open then. A bridge already over at retirement is not bought.
- In the standard order a down-year bridge sale honours a cliff plan's MAGI cap (`takeBridgeBonds`, counted in `cappableGain`); the rest of the bridge is sold first by `releaseMagiCap`, after Roth and the retirement reserve.
- A draw on `bondTaxable` spends the bridge's dollars first (`takeBondTaxable`); the penalty-aware orders reach it through the same
  `bondTaxable` step.

## Workplace-plan coverage and the IRA deduction (IRA deduction PR 2)

- **Coverage is inferred per partner from the 401(k) slot.** `retirementContributions` returns `coveredA/B`: true when any plan
  money lands in that partner's 401(k) slot of the year's contributions (`acct.trad[1] + acct.roth[1] > 0` for A, slot 3 for
  B): a traditional or Roth deferral, the catch-up, the match, profit sharing, the mega backdoor, or a `self` stream's Solo
  401(k) deferral. It also returns the year's traditional IRA dollars (`iraTradA/B`, the IRA slots of the contributions) and
  each partner's 219(b) limit (`iraLimitA/B`, catch-up at 50, times `limitFactor`).
- **The gap: a defined-benefit-only participant is not detected.** 219(g)(5) counts a pension accrual as coverage, but the
  planner's pension inputs are payouts, not accruals, so a partner whose only workplace plan is a defined-benefit pension
  reads as uncovered and keeps the full deduction (or reads the spouse range).
- The deduction itself (the ranges, the reduction, the 219(g) MAGI and the add-back into the year's income) is in
  [us-federal-tax.md](us-federal-tax.md) and [magi-iteration.md](magi-iteration.md). The year's nondeductible dollars
  (`iraNd_p`) become that partner's basis at the year end (below).

## Traditional IRA basis in the year loop (PR 2)

- **The slider and the opening basis.** `tradIraBasisPctA/B` (0-100, default 0, clamped in `normalizeState`) is the share of
  each partner's opening traditional IRA balance that is after-tax basis (old nondeductible contributions, Form 8606 line 14).
  `iraBasisOpening(inputs)` gives `[tradIraA x pct, tradIraB x pct]` (B 0 for a single person). 401(k)s carry no basis here.
- **The ledger.** `iraBasis` (`[A, B]`, `iraBasisOpening`, `src/us/core/accounts/ira-basis.js`) is created per run next to
  `accts`; `iraBasis[0]` / `[1]` are in `scalarSnapshot`. A year that starts with basis (`basisOn`) fixes each partner's ratio
  `iraRatio` on the grown IRA (start-of-year shares times the grown pool; deviation 4) before the passes. Without basis
  nothing below runs: every taxable fraction is exactly 1 and `rmdTaxA/B` are `rmdA/B`.
- **The ratio rule** (deviation 4). `iraBasisRatios` sets `ratio_p = min(1, basis_p / IRA_p)` (0 for an empty IRA), once a year,
  on the partner's grown IRA dollars and the basis at the start of the year. Every outflow from that IRA that year (draws, the
  RMD, the 72(t) payments and the conversions) is tax-free in that ratio. Form 8606 puts the year's nondeductible contribution
  in the numerator and the year-end value in the denominator; the planner adds the year's contribution only at the year end,
  so it first counts in the next year's ratio. The 401(k) dollars in a pooled draw are fully taxable: a group's taxable fraction
  is `1 - sum(ratio_p x IRA_p) / group dollars` (`groupTaxableFraction`).
- **Draws.** A group draw's taxable fraction is `drawTaxableFraction(wd, slots)` (`groupTaxableFraction` on the shares;
  `wd.iraRatio` is null outside a basis year). `traditionalGross` and `cappableTraditional` take the taxable part,
  `traditionalWithdrawn`, the bucket and the ledger the gross; the solvers price `traditionalGross + mid * taxableFrac` and
  charge the 10% as `(fromTrad * taxableFrac) * 0.1 * penalizedFraction`. The MAGI cap and the fill are taxable rooms (the
  gross is the room over the fraction; at 0 the cap does not bind and the fill draws nothing). The split draw updates
  `attrA` / `ownerShareA` with taxable dollars.
- **RMD and 72(t).** The tax-free part per partner is the ratio times the IRA dollars in that partner's draw (each IRA's own
  72(t) payment, then the RMD pro rata over the partner's own accounts, or over the whole pool for a single person or a
  survivor), replaying the ledger steps before `buildTaxProfile`, which takes the taxable `rmdTaxA/B`. The row's `rmd`, the
  cash and the pool keep the gross; `row.rmdTaxable` is the taxable sum.
- **The year end** (`iraBasisYearEnd`, before the contributions in both cash branches, when `basisOn || iraAdd > 0`):
  `iraBasis[p] -= ratio_p * (grown IRA_p - IRA_p now)` (the draws, the RMD, the 72(t) payments and the conversion: every IRA
  dollar out), then `+= iraNd_p`. It never resets basis to the ratio times the balance, so basis above a fallen balance carries
  forward (8606 line 14). Rows: `iraBasis` (A + B at the year end) and `iraBasisRecovered`.
- **Conversions (Task 5b), the one rule.** In a basis year `conversionAmount` is the **taxable** conversion: every reader of it
  (tax, MAGI, the records and replays, `natConv`, the `=== 0` controls, the phased cap, the bond-ladder pricing, `totalIncome`)
  is unchanged. `convGross` (the row's `conversionGross`, only in a basis year) is the dollars moved:
  `conversionGross(iraRatio, convDollars, seppActive, conversionAmount)` after the phased cap, so an all-basis IRA segment
  converts whole even at a taxable 0. `applyRothConversion` and the `stateReadsK401` preview take the gross. `convDollars` (the slot
  dollars after growth, the 72(t) payments and the RMD) are computed once a year before the passes with
  `accountsConvertPreview(..., 0, seppActive)`, the third replay of the ledger steps. Every comparison of a conversion with the
  convertible balance reads `convertibleT = conversionTaxable(iraRatio, convDollars, seppActive, convertible)`: the fill's cap,
  the sized path, `ceilRead`, the held and zero kinds, the secant bound (`convertibleTr`) and the choice's candidates and lines.
  An amount-map year (`rothAmountByAge`, test-only) takes its gross from the map and taxes `conversionTaxable` of it. The choice's
  bridge check moves `conversionGross` of each candidate less the year's gross. The cliff plan's reach (`hi`) is MAGI, so it reads
  the taxable conversion; `canFill` is `freeTraditionalFills` (false for an all-basis penalty-free group, which adds no MAGI).
- **The Roth ledger.** `applyRothConversion(..., iraRatio)` reads `CONV_TAKEN` (accountsConvert's per-slot dollars, a scratch) and
  pushes per partner a taxable entry `{ year, amount, free: false }` and then the tax-free one `{ year, amount: ratio_p x IRA
  dollars taken, free: true }` (`rothAccountsConvert(R, to, year, free)`; `free` null pushes the old single entry, and an entry
  without the flag is taxable). `rothAccountsSeason` seasons both; `rothSlotSplit`'s `penaltyBase` counts only taxable
  conversion dollars (oldest first); `rothFreeCaps` adds the free entries ahead of the first unseasoned taxable one
  (408A(d)(4)(B)). The UI readers of the conversion as money moved (the cash-flow chart's `cashFlowParts`, the schedule card in
  `roth-optimizer.js`) read `conversionGross ?? conversionAmount`.
- **The backdoor Roth (PR 3; V307 for a Roth IRA over its income limit).** `iraBackdoorA/B` (checkboxes, default off, shown for
  either IRA type; B's hides for a single person) converts each year the partner's nondeductible dollars, or the part of a Roth
  IRA contribution over the income limit (`bd_p = iraNd_p + rothOver_p`, per pass; one of the two is always 0, since a partner's IRA
  money is all one type), to that partner's Roth IRA. Below, read `bd_p` for `iraNd_p` in the Roth case, whose dollars were never
  deducted and so are not added back to wages. A year constant gates it:
  `bdOn_p = iraBackdoor_p && !seppActive[2p] && ((iraOn && iraTrad_p > 0) || (rothOn && rothAsk_p > 0))` (a 72(t) IRA never converts: it would break the plan,
  so its nondeductible dollars stay as basis). Its taxable part is Form 8606 lines 6-9 with the year's contribution (the
  exception to deviation 4): `bdTax_p = bd_p * (1 - min(1, (iraBasis_p + iraNd_p) / D_p))`, where `D_p` is the partner's grown
  IRA dollars (`accts.trad[2p]` times the grown pool, as `iraDollars`, computed even without basis) plus the whole contribution,
  deductible part included. The taxable part is income taxed like that partner's RMD (`profile.rmdX = rmdX0 + bdTax_p`,
  `otherX` gets it beside `iraNd_p`; a survivor's on slot A) and is in `iraAdd`. At the year end (`backdoorMove`,
  `ira-basis.js`; in the surplus branch after `routeSurplus` and before `refillBondReserve`, which can empty `bal.traditional`;
  in the deficit branch after the contributions) the gross moves from trad slot `2p` to Roth slot `2p` of the account ledger,
  the balances split stocks first (as `applyRothConversion`), the basis drops by the free part `bd_p - bdTax_p` (after
  `iraBasisYearEnd` added `iraNd_p`, so basis is conserved: start + nondeductible = end + recovered), and the Roth ledger gets
  the taxable entry (its five-year clock) then the free one. The free part is added to `iraBasisRecovered`. Rows of a backdoor
  year carry `backdoor` (the gross, A + B) and `backdoorTaxable`. The cash-flow chart counts `backdoor` in the conversion flow;
  the schedule card in `roth-optimizer.js` does not (it lists the planner's own conversions). A survivor's backdoor covers only
  the survivor's own IRA: the deceased's IRA stays in its own slot, an inherited account outside the owner's pro rata
  (deviation 7, in [us-federal-tax.md](us-federal-tax.md)). Tests: `tests/unit/us/ira-backdoor.test.js`.
- **The estate.** `estate.traditionalBasis` is the basis left, each partner's capped at that partner's IRA dollars of the final pool (basis
  carried above a fallen IRA never shelters 401(k) or inherited dollars); `endTaxUS` taxes only `traditional - traditionalBasis`, and
  `afterTaxEndValueUS` adds the gross (and subtracts `estate.loans`, the loans still owed in the last year). The cliff plan's `lambdaEstimate` and `phaseScore` ignore basis.

## The Roth IRA income limit (V307)

- **The rule** (the range, the MAGI, the rounding) is in [us-federal-tax.md](us-federal-tax.md), "The Roth IRA income limit"; the
  pass mechanics are in [magi-iteration.md](magi-iteration.md).
- **Where the money over the limit goes** (the owner's choice, 2026-12-25). Box off: it is not contributed, so it stays in the
  year's flow (it pays bills, or a surplus routes it to cash, bonds or brokerage): the run equals one that never contributed it.
  Box on: it goes into the partner's traditional IRA slot as a nondeductible contribution and `backdoorMove` converts it. A 72(t)
  IRA never converts, so there it stays in the flow even with the box on.
- **An older save** set to Roth over the limit opens with the limit applied and the box as it was saved (the owner's choice: nothing
  is switched on for anyone). A box ticked under Traditional before the type was switched to Roth was hidden and did nothing; it
  now shows ticked and works.
- **Rows** (only in a year with money over the limit): `rothIraOver` (A + B), `rothIraOverA/B`, `rothIraViaA/B` (through the
  backdoor), `rothIraTaxedA/B` (the taxable part) and `rothIraMagi`. `contribRoth` / `contribTraditional` are what was really put in.
- **The page:** `src/us/ui/inputs/roth-ira-limit-notes.js` writes the line under each partner's IRA type from those rows.
- Tests: `tests/unit/us/roth-ira-limit.test.js`, `test_ira_basis.js`.

## Contribution limits and profit sharing

- **Contribution types are per partner.** `k401TypeA/B` and `iraTypeA/B` (`traditional` or `roth`; each a `FIELDS` choice with
  fallback `traditional`, eight buttons `k401TraditionalBtnA` ... `iraRothBtnB`, the B ones `data-partner-b`) replace the
  household `k401Type` / `iraType`; `normalizeState` copies an old household value to both partners and deletes the old key.

- **Two ways to set a contribution (V326).** `k401ModeA/B` `'limit'` (default): `k401PctA/B` is a share of the limit, with `catchupPctA/B` as its own
  share of the catch-up. `'pay'`: `k401PayPctA/B` percent of the W-2 pay (a self-employed partner: of the main profit, `mainPct[].pay` in
  `soloPlanContributions`), into the base limit first and, from 50, on into the catch-up, as a payroll election runs; `catchupPctX` is not
  read and its slider is hidden. `iraModeA/B` `'dollars'`: `iraYearlyA/B` in today's dollars times `limitFactor`, held to the limit and the pay
  left. Roth catch-up, the income limit and the mega backdoor's room follow from the amounts as before.
  `savingNow` (`src/us/core/income/yearly-saving.js`) gives the line under the box. Tests: `tests/unit/us/percent-of-pay.test.js`.

- **Contribution limits and profit sharing (US, E1a).** `limits` in `year-tables.js` (by the plan's first year; in 2026 the $72,000 annual limit, the
  catch-ups outside it, the $360,000 compensation limit; indexed by `limitFactor`) and `allocatePlanRoom(room, amounts,
  out)` (pure, country-neutral, allocation-free; in `src/us/core/income/contributions.js`, to move to `src/shared/core/` at E1-CA) sit above `retirementContributions`, which
  returns the limited `matchA/B`, `profitA/B` and `employerContrib` (the year loop's `employerMatch`). One room per
  partner is filled in the order deferrals, match, profit sharing, after-tax (mega backdoor); the room is
  `min(pay, annual limit) - deferrals` (catch-ups outside it); the mega backdoor is further capped at pay less deferral and catch-up (the employee's own money never exceeds pay); match and profit sharing count pay only up to the compensation limit. `profitSharingPctA/B` (0-25, clamped in
  `normalizeState` and while typing) is the employer's share of pay into the traditional 401(k). Partner income
  (`incomeA/B`) is a money field, not a slider. Optional `min` / `max` on a `FIELDS` number entry bound MCP input only (`mcpAccepts`, US-only; profit sharing 0-25). Test: `tests/unit/us/contribution-limits.test.js`.
- **An IRA contribution stops at the pay left after pre-tax deferrals** (V283; 26 U.S.C. 219(b)(1)(B), 408A(c)(2)): `retirementContributions`
  caps it at pay less the traditional 401(k) deferral and catch-up. A spousal IRA on the other partner's pay is not modeled.
- **A conversion in a down year** (V283) stops at what the year's fall leaves in the traditional pool (`convertible` in the year loop,
  `fromBondConv` in `roth-conversion.js`): the conversion is moved after the return, so a larger one created money.
- **RMD divisors** (V283) run to age 120 (2.0), the Uniform Lifetime Table of 26 CFR 1.401(a)(9)-9(c). Test for all three:
  `tests/unit/us/retirement-account-limits.test.js`.

## Health savings accounts and medical care

`src/us/core/accounts/hsa.js` (pure, scratch outputs) and the year loop; the numbered decisions are in
`docs/superpowers/specs/2026-12-26-hsa-medical-care-design.md`.

- **Balances.** `bal.hsaA/B` (always present, 0 without an HSA) are in no pool, no ledger, no withdrawal, not in `gpBase`, the reserve
  cap or `afterTaxValue`. They are in `investable`, `total` and `estate.traditional`. The survivor takes the balance over at the year top.
- **Everything is a year constant, set before the MAGI passes:** `hsaContributions` (after `retirementContributions`,
  whose traditional money and half of the self-employment tax set the room; the filing status and Social Security are read before both) and `hsaYear` (after the profile). The pass only writes the year-end balances. Long-term
  care comes from `ltcCostFor` and the Medicare test from `onMedicare` (`aca.js`), the ones `healthcareCost` uses.
- **Own money of a W-2 job rides with the premium:** `pretaxA/B` goes to the self-employment tax's wage base, the cash `wages`, the
  profile and `payrollTax`. A new reader of `healthPremiumA/B` for tax or cash must read `pretaxA/B`. A self-employed owner's (`hsaSeA/B`)
  comes out of `seNet` and the cash.
- **Room for own money** is the pay the return has left, so `buildTaxProfile`'s floors lose no deduction: W-2 pay less the premium and
  its traditional contributions; self-employed, profit less half the self-employment tax, the Solo 401(k) and the Solo IRA. It is not
  circular: a salary's traditional contributions read the pay alone, and a self-employed owner's HSA money is outside the
  self-employment tax. A W-2 owner who also has a business gets one second pass of that tax and the contributions (`hsaRepass`),
  since the HSA money leaves the Social Security wages. A self-employed owner has no employer: `hsaEmployerX` counts as 0.
- **Bond reserve.** The maintained years are sized on costs less the HSA's payment; the build before retirement (`projectedExpense`) counts
  medical care in full, so it is somewhat too large until the first maintained year trims it. Accepted, on the safe side.
- **Limits** (`hsa` of the year tables, `figures(ctx).hsa`: Rev. Proc. 2025-19 for 2026, 2026-24 for 2027): the two base limits are first-year dollars x `limitFactor`; the $1,000 from 55
  is fixed in the law. The yearly refresh adds the two and `partB` to the new set.
- **From 65** contributions need employer coverage and no Social Security (`hsaMayContribute`): a self-employed person is on Medicare then.
- **`medAdj`** (medical care less what the HSA paid) is added wherever `profile.medicalExpense` is set: a new site must add it too.
- **Timing.** The balance's own `f` is inside `hsaYear`; `row.timingGrowth` includes it.
- **Rows:** `medicalCare` in a run with such costs; `hsaBalance`, `hsaPaid`, `hsaContrib` (own), `hsaEmployer` in a run with an HSA.

## Early-withdrawal penalty (no Canada equivalent)

- US models a 10% early-withdrawal penalty (`ruleOf55A`/`ruleOf55B`: Rule of 55
  elected per partner, covering that partner's 401(k)s only through
  `rule55Applies(inputs, working, retireAge, partner)`; an old save's household
  `ruleOf55Enabled: true` ticks both in `normalizeState`,
  `sepp72tEnabledA`/`sepp72tEnabledB`, `singleLifeDivisor(age)`) on
  traditional/bondTraditional withdrawals before 59.5; Canada has no
  equivalent to build, since RRSP/RRIF withdrawals carry no age-based
  penalty at any age (only withholding tax, already captured via
  `taxFor()`) — don't port this feature to Canada.

## Per-partner shares of the pooled traditional balance

- `traditional`/`bondTraditional` are one pooled household balance (not
  separate per-partner accounts), but RMDs, the 72(t)/early-withdrawal
  penalty fraction, and 72(t) SEPP sizing all need to know each partner's
  own share of that pool. Since Batch 3A that share comes from the account
  inputs (see "Retirement accounts and the account ledger" above); `traditionalShareA`/
  `traditionalShareB` (computed fresh each loop year in both
  `simulate()`/`simulateHistorical()` from `traditionalBeforeRmd * pctA`/
  `* (1 - pctA)`) are used everywhere RMD/SEPP/penalty math reads it. During survivor period or
  single-person mode, both shares collapse to the full pooled balance
  (ownership stops being split once there's only one living partner) —
  whichever partner's RMD doesn't apply gets zeroed immediately after via
  the existing `isSurvivorPeriod`/`deceasedIsA` guard. `sepp72tEnabledA`/`sepp72tEnabledB` are independently
  toggleable (an old single `sepp72tEnabled` boolean is migrated
  in `normalizeState()`) since a real 72(t) SEPP
  plan is elected per account, not per household — enabling it for one
  partner doesn't require or affect the other's. Canada has no equivalent
  needing this split (no RMD-style age-based mandatory distribution
  penalty, no 72(t)).
- **The split draw (Batch 5 step 4d).** A discretionary traditional draw is pro rata across the penalty-free accounts of both
  partners (`tradGroup`), so each return carries `ownerShareA` (the start-of-year ledger share) of the year's traditional income.
  In a two-return year the cliff plan's split lever can draw one partner's penalty-free accounts first (`wd.splitFirst`,
  `wd.onlyPartner`), then the other's; the year's `profile.ownerShareA` is then the realized share (A's drawn dollars over the
  year's traditional gross), and `k401DrawFracA/B` are unchanged (a partner's free accounts are drawn in the pro-rata proportions,
  D8). The ledger's own shares follow the dollars actually drawn, so the next year's `ownerShareA` reflects the split. A year is
  splittable only when both partners hold penalty-free traditional money at the withdrawal's start (`freeOf`), so a partner under
  59.5 without Rule of 55 is never split. The estate's end tax uses the start-of-year share of its last year
  ([engine.md](engine.md)). Details: [cliff-plan.md](cliff-plan.md), "The split stage".
