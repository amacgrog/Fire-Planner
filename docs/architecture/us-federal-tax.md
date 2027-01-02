# US federal tax

Read before touching the federal deductions, QBI, the filing-status table, the IRA deduction phase-out, the child credits, or the federal rate what-if.

Related: [us-state-tax.md](us-state-tax.md), [self-employment.md](self-employment.md), [magi-iteration.md](magi-iteration.md), [lists.md](lists.md), [us-health.md](us-health.md).

## The year tables (`year-tables.js`)

`src/us/core/tax/year-tables.js` holds one object per tax year (`US_2026`, `US_2027`) with every yearly federal, benefit and health
figure: standard deduction, brackets, gain bands, QBI, child credit, wage base, earnings test, contribution limits, IRA deduction ranges,
poverty line, premium-credit percentages and IRMAA tiers. The rules:

- **A plan reads the set of its first year**, `figures(ctx)` (`ctx.taxYear`), for its whole life; later years index it. So the change
  of year needs no release: on 1 January the clock moves `ctx.taxYear` and the next set is read. A 2026 plan's second year is 2027 with
  the 2026 amounts indexed, not the 2027 set (as before the tables).
- A clock year outside the sets reads the nearest one, and the page says so (`tableYearNote`, `src/shared/core/format/year-text.js`, in the
  chart caption and the report). It is not indexed: the size of the missing year's change is not known.
- **The yearly refresh:** add a set (same keys, same order: `tests/unit/us/year-tables.test.js` compares the shapes), one line in `figuresFor`,
  its hand-computed cases, and the constant in `tests/engine-purity.json`. Keep the old sets: the tests are pinned to 2026
  (`tests/unit/helpers/world.js`) and their literals stay valid. Then look at law that names its own years (`SENIOR_DEDUCTION_LAST_YEAR`,
  `SALT_CAP_BY_YEAR`, `MEDICAID_RULES`) and at the state rows (`schedule` in `state-rules.js`), which are not in these sets.
- **Page text** never types a yearly figure: the markup and the list-field tips write `[[taxYear]]`, `[[annualAdditions]]` and so on, filled at
  start-up by `wireYearText()` (`src/us/ui/inputs/year-text.js`; Canada has its own). `[[dollarYear]]` is the clock's year.
- An applied plan stores its tax year. After 1 January it is still compared with the automatic plan and used if it is better; the card
  says "computed for a plan starting in 2026" when only the year moved, and "for different inputs" otherwise.

## Federal deductions, QBI and 162(l)

- **US federal deductions** (just above `ordinaryTax`): `standardDeduction(ctx, filing,
  yearIndex, ages)` (base + the 65+ additional amount per filer), `seniorDeduction`
  (the temporary $6,000, zero after `SENIOR_DEDUCTION_LAST_YEAR = 2028`; revisit if
  Congress extends it), `saltCap` (explicit year table to 2029, `SALT_CAP_LAST_YEAR`),
  `itemizedDeduction` (min(SALT cap, state tax + property tax) + mortgage interest,
  nothing else) and `federalDeduction` (max of standard and itemized, plus senior).
  `itemizedDeduction` and `federalDeduction` also take the year's medical expenses (7O O2): the part over 7.5% of AGI
  (`MEDICAL_FLOOR_PCT`) is added to the itemized total. The engine sets `profile.medicalExpense = healthcare + ltc` each MAGI pass,
  right after `healthcareCost` (premium after the credit, Medicare, IRMAA and the long-term-care cost); `taxFor` and the lagged
  federal pass read it (`|| 0`), the two-filer branch splits it 50/50, and the itemizing branch is entered only when `medical` exceeds
  the floor, so ordinary Medicare years add nothing to the hot path. `solveRothConversion` and the optimizer's profile literals carry no
  medical term (conservative).
  **QBI and 162(l) (US, E1c).** Both are deductions the engine supplies through the profile, not new filing-status families. The
  self-employed health insurance deduction reaches each return as `profile.seHealthA/B` (it lowers `sources.wages` and the other
  income that `returnMagis` and the Roth fill read, but is not part of the itemized/standard choice). `qbiDeduction(qbi, taxable,
  netGain, joint, yearIndex)` (just above `taxFor`; `qbi` in the year tables, `QBI_WIDTH`) is subtracted below AGI beside the
  standard/itemized deduction in `ordinaryTax`/`longTermGainTax` calls and in `federalLiabilityForState`, on `sePlanNet - seHealth`
  per return (a joint return adds both; the two-filer branch gives each partner their own). Every business is a specified service
  business with no employees and no property, capped at 20% of taxable income less net gain, with the $400 minimum applied after the cap.
  The Roth-conversion bracket fill subtracts 162(l) but not QBI. See [self-employment.md](self-employment.md). Since V232 it counts
  `invOrd` as ordinary income and the year's gains (with `invQual` and lump gains) in Social Security's provisional income, as
  `taxFor` does ([cliff-plan.md](cliff-plan.md)).
  The tax year is `ctx.taxYear + yearIndex` in both engines (`taxYearOf(ctx, yearIndex)`) (historical runs replay
  returns, not tax law). `taxFor()` computes each return's deduction itself from its
  own income (AGI stands in for MAGI), the state tax it just computed, and the
  `profile.propertyTax` / `profile.mortgageInterest` that `housingForYear()` supplies
  (interest already limited to $750,000 of original debt); `ordinaryTax` and
  `longTermGainTax` take it as an optional last argument. The two-single-filers
  branch splits housing deductions 50/50. `solveRothConversion` uses a conservative
  lower bound (age-adjusted standard, or property tax + interest if larger; no
  senior deduction, no state tax). `mortgageSchedule()` and `buildDeferredMortgage()`
  (now `src/shared/core/income/spending-and-loans.js`; see `docs/superpowers/inventory/stage2-region-map.md`) now also return a per-year `interest` array.
  Canada has no equivalent in this batch. The Annual property tax field line sits
  between two shared partials (`medicalInflation` ends before it,
  `propertyTaxGrowth` starts after it) so each planner can word its label
  differently; keep it outside the shared partials.

**High incomes (V284).** `limitedItemized` cuts the itemized total by 2/37 of the smaller of it and the income over the start of the 37%
bracket (IRC 68 as replaced by P.L. 119-21, from 2026), before the comparison with the standard deduction. `amtTax` adds the alternative
minimum tax per return in each of `taxFor`'s three branches (amounts: Rev. Proc. 2025-32 section 4.10, indexed): 26% / 28% of the income
over the exemption (halving away over $500,000 / $1,000,000), gains at their own rates, less the regular tax. It adds back the standard
or senior deduction, state and property tax; mortgage interest, medical costs and the QBI deduction stay. A return at or under the
exemption never enters it. Left out: the AMT foreign tax credit, incentive stock options, private-activity bonds and the minimum-tax
credit carryforward. The Roth conversion's bracket fill does not look at it, nor does
`federalLiabilityForState` (the federal tax a state deducts or caps on). Test: `tests/unit/us/federal-high-income.test.js`.

## Filing-status table

- **Filing-status table (US, `FILING`, in `src/us/core/tax/federal-rules.js`).** Each status row names, per
  parameter family (brackets, deduction, extraAge, gains, ss, niit, medicare, irmaa, senior, ctc, ira), which
  data row it reads (the year tables' `brackets`, `stdDeduction`, `stdExtra65`, `gainBands` and `irmaa`; `SS_BASE`,
  `NIIT_THRESHOLD`, `SENIOR_PHASE_START`), plus a `joint` flag for the structural branch in
  `taxFor`/`solveRothConversion`. Read through `filingKey(filing, family)` / `filingRow(filing)`; an unknown
  status reads as single. Never write `filing === 'mfj'` in new code; add a row or a family instead.
  Statuses: `mfj`, `single`, `hoh` and `qss`. `filingStatusFor` (US) picks the year's status: unmarried with a
  qualifying child that year is `hoh`, else `single`; a survivor of a married couple is `mfj` in the death year,
  `qss` for the next two tax years while a qualifying child exists, then as unmarried. `qss` mixes families (joint
  brackets, deduction and gain bands and the NIIT, single Social Security bases, Additional Medicare Tax, IRMAA and
  senior phase-out). An unmarried couple (marry-later before the wedding, or `filingStatus: single`) keeps household
  status `single`; the two-filer branch of `taxFor` gives Partner A (who claims the children) `hoh`. `taxFor`
  branches on `filingRow(f).joint`, then `profile.singlePerson` (single, hoh or qss), then two filers.

## The traditional IRA deduction phase-out (IRC 219(g), IRA deduction PR 2)

- **The rule.** A partner who is an active participant in a workplace plan (`coveredA/B`, inferred from 401(k)-slot dollars:
  [us-accounts.md](us-accounts.md)) deducts a traditional IRA contribution only up to `iraDeductionLimit(limit, magi, lower,
  upper)` (`src/us/core/income/ira-deduction.js`): the full 219(b) limit (`iraLimitA/B`, catch-up at 50, times `limitFactor`)
  at or under `lower`, 0 at or over `upper`, and in between `limit - floor10(limit x (magi - lower) / (upper - lower))`: the
  reduction is rounded **down** to a multiple of $10 (219(g)(2)(C), the statute's form; for a limit that is a multiple of $10
  this is the reduced limit rounded up, as Pub 590-A's worksheet puts it), never below $200 while MAGI is under the top
  (219(g)(2)(B)), and never above the limit. The $10 rounding and the $200 floor are not indexed.
- **The ranges** (`iraCovered`, `iraSpouseCovered` in the year tables; Pub 590-A Tables 1-2 and 1-3), read through the filing table's `ira`
  family (`filingKey(filing, 'ira')`) and `iraRange(ctx, filing, covered, spouseCovered, twoReturns, f)`:

  | Return | Range | Row |
  |---|---|---|
  | MFJ or qualifying surviving spouse (`qss`), the contributor covered (Table 1-2) | $129,000 - $149,000 | `covered.mfj` |
  | Single or head of household, covered (Table 1-2) | $81,000 - $91,000 | `covered.single` |
  | MFJ, the contributor not covered, the spouse covered (Table 1-3) | $242,000 - $252,000 | `spouseCovered.mfj` |
  | Nobody covered on that return | no limit (`null`) | |

  `qss` reads the joint covered range (its `ira` family is `mfj`) and, with `joint: false`, never the spouse range. A
  two-return year (marry-later before the wedding) reads the single range with each partner's own MAGI, and never the spouse
  range. Both bounds are multiplied by `limitFactor` (deviation 3). MFS is not modeled (the planner has no MFS).
- **In the year loop** the deduction is applied per pass as an add-back of the nondeductible dollars to the partner's wages and
  to `magiBase` (see "The IRA deduction add-back" in [magi-iteration.md](magi-iteration.md)); the switch is the year constant
  `iraOn` (traditional IRA dollars and someone covered, and not `ctx.test.iraPhaseoutOff`). Rows of such a year carry
  `iraDeducted`, `iraNondeductible` and `iraMagi`; the nondeductible dollars become IRA basis
  ([us-accounts.md](us-accounts.md), "Traditional IRA basis in the year loop").
- **The deviations from the statute** (1-6 approved with the plan, 2026-11-04; 7 added with PR 3):
  1. The 219(g) MAGI leaves out the year's Roth conversions (the planner's own and, in PR 3, the backdoor's). Including them
     would need a new converged estimate carried through every record and replay of the MAGI iteration. Discretionary draws and
     RMDs are included. The error is limited to a covered person contributing to a traditional IRA inside the range in a year
     that also converts.
  2. State classification: the add-back is added to the partner's wages; PA's and RI's conversion-specific rules (`profile.conv`)
     do not see the backdoor's taxable part (PR 3), which is taxed like that partner's RMD. PA and RI may also read part of the
     backdoor's taxable part as 401(k) money (`k401Part` reads `rmdA`).
  3. The ranges are indexed by `limitFactor` without the statute's rounding down to $1,000, as every other contribution limit.
     `convK401FracA/B` stays the 401(k) share of the gross conversion, so PA and RI may misclassify a conversion's 401(k) part in
     a basis year.
  4. The pro-rata basis ratio is fixed per partner per year at the start-of-year basis over the grown IRA; the year's
     nondeductible contribution first counts in the next year's ratio (Form 8606 counts it in the same year). The backdoor (PR 3)
     is the exception: it uses the 8606 form with the year's contribution in both the basis and the year-end value.
  5. Taxable traditional income is split between the partners by pool share (`ownerShareA`), as before. When the partners'
     basis ratios differ, a two-return year and the per-person state rules can put taxable dollars on the wrong partner; the
     household total and the joint federal return are right.
  6. The 219(g) MAGI counts all Social Security (the planner's `magiBase`, the ACA definition), not only the taxable part
     219(g)(3)(A) counts. It overstates MAGI only for someone covered, contributing and collecting Social Security in one year.
  7. (PR 3, the controller's ruling, for the owner to confirm) A survivor's backdoor pro rata covers only the survivor's own IRA.
     The deceased's IRA stays in its own ledger slot, treated as an inherited account (as `accountStatuses` already treats it),
     and an inherited IRA is outside the owner's Form 8606 pro rata; real survivors who keep backdooring do this on purpose. A
     spousal rollover keeping basis stays true for that slot's own draws.
- Tests: `tests/unit/us/ira-deduction.test.js` (the formula and the ranges), `tests/unit/us/ira-deduction-engine.test.js` (the
  year loop).

## The Roth IRA income limit (IRC 408A(c)(3), V307)

- **The rule.** Every filer's Roth IRA contribution is held to `iraDeductionLimit(limit, magi, lower, upper)`: 408A(c)(3)(A) takes
  219(g)(2)(B)-(C)'s rounding and $200 floor, so it is the same formula. `rothIraRange(filing, twoReturns, f)` gives the range from
  `ROTH_IRA_PHASEOUT` (2026, Notice 2025-67, read 2026-12-25): $153,000 - $168,000 single and head of household, $242,000 -
  $252,000 joint and `qss` (Pub 590-A Table 2-1). A two-return year reads the single range with each partner's own MAGI.
- **Indexing.** Only the start is indexed (408A(c)(3)(D)); the $15,000 / $10,000 width is in the statute and never moves. The
  statute's rounding of the start to $1,000 is left out, as deviation 3 above.
- **The MAGI** is the 219(g) one: before the traditional IRA deduction, and without conversions, which here is the statute's own
  rule (408A(c)(3)(B)(i)), not a deviation; the backdoor's taxable part is a conversion too. Social Security counts at 85%: at these
  incomes exactly 85% is taxable, so 15% comes off the planner's all-benefits MAGI (deviation 6 does not apply here).
- **Worksheet check.** Pub 590-A (2025) Worksheet 2-2's example, $151,000 against $150,000 - $165,000, leaves $6,540 of $7,000 (the
  publication's running text says $6,530; the worksheet and the statute agree on $6,540).
- **Deviation.** The reduction is taken on the dollar limit also when a single person's pay is below it (the statute starts from
  the lower of the two), so someone with little pay and a high other income can put in slightly more than allowed. The 6% excise
  tax and recharacterizing are not modeled: the contribution is held to the year's own MAGI, to within the limit's rounding steps
  (magi-iteration.md). A plan that starts part-way through a year reads that year's MAGI as the 219(g) deduction does: pay earned before the start
  counts only as far as it is entered, so the first year can allow more than the whole year's income would.
- Test: `tests/unit/us/roth-ira-limit.test.js`.

## Child credits

- **Child credits (US, `childCredits`, just above `taxFor`).** `childCredits(ctx, dependents, filing, yearIndex, magi,
  federalTax, earnedIncome)` returns `{ nonrefundable, refundable }`: the Credit for Other Dependents ($500, a qualifying
  child with `age >= 17`, nonrefundable, not indexed, shares the phase-out; the reduction comes off the CTC part first and
  the tax absorbs the ODC first) and the CTC ($2,200 per child with `age <= 16`,
  indexed by `taxIndexFactor`; phase-out $50 per $1,000 over the `ctc` family threshold, not indexed), limited to the
  federal income tax (ordinary + gains tax, not state/NIIT/payroll), plus the ACTC (min of the unused credit, $1,700
  per child indexed, 15% of earned income over $2,500). `taxFor` subtracts both from the federal tax, so a tax can
  be negative (only through the ACTC). Earned income is `profile.wageA (+ wageB)`, already net of pre-tax
  contributions; extra income streams are not earned income. The no-children path returns a shared constant and
  leaves the float order of the sum untouched (snapshot-exact). The two-filer branch puts the credits on Partner A.

## The federal rate what-if (feedback C2)

- **What it scales.** `fedRateScale(ctx, yearIndex)` (`federal-rules.js`) is `(100 + fedRateChangePct) / 100` from January of
  `fedRateChangeYear` on (`taxYearOf(ctx, yearIndex) >=`), else exactly 1; `fedGainRateScale` is the same unless
  `fedRateChangeGains === false`. `ordinaryTax` multiplies its bracket sum by its trailing `scale` argument (every bracket rate
  times the same factor), and `longTermGainTax` its 15% / 20% sum (the 0% band stays 0%). The thresholds never move, so
  `bracketCeilingReal`, the conversion ladder's fill and the cliff plan's lines keep their meaning, and the bracket select and the
  bracket-search card name brackets by today's rate.
- **The gains' rates left alone (V355).** With a cut, gains could cost more than ordinary income. `regularTax` holds one return to the ordinary tax on all of its
  income (IRC 1(h)(1)), only when `gs > rs`; the two-filer branch takes the same difference off last (`capOff`), so its sum keeps its order. `amtTax` then works at
  the changed rates (`gainScale !== scale`) instead of scaling today's minimum tax. Every other case keeps its exact figures.
- **One read per call.** `taxFor` reads `ctx.inputs.fedRateChangePct` once; at 0 the scales are 1 and nothing else is read. With a
  change on it computes both scales once (at `profile.rateYear` when the profile carries one, else `profile.year`) and passes them
  to every `ordinaryTax` / `longTermGainTax` call of its branch and to `federalLiabilityForState`. A direct call without the argument
  computes the scale for its own year (the default parameter). At 0, `x * 1 === x`, so no figure moves. No memo, no module state.
- **Every reader sees the run's rates**, since all of them reach these two functions: the three `taxFor` branches, the lagged
  federal liability (so a state that deducts federal tax shows a lower state tax under a rise: correct, not a bug), the two-filer
  child-credit pass, the withdrawal and conversion solvers, `endTaxUS` (the tax owed on the traditional money left, priced under the last year's law; at the flat
  heirs' rate with Plan for heirs on, which the what-if does not move),
  the optimizers and the cards (whole runs from `ctx.inputs`), and the historical and Monte Carlo runs. `lambdaEstimate` prices
  each sample at its own year's rates (`LAMBDA_PROFILE.rateYear = ys`) under this year's brackets and indexing, so a rise that
  starts later is priced in ([cliff-plan.md](cliff-plan.md)).
- **Not scaled:** payroll tax and self-employment tax, the 0.9% Additional Medicare Tax, the 3.8% NIIT, state tax, and every
  amount (deductions, the SALT cap, QBI, the child credits). The ACA credit, IRMAA, the Medicaid line, the IRA deduction phase-out
  and Pub. 915 read MAGI or provisional income, not the tax.
- **The range is -50 to +50** (`FED_RATE_PCT_MIN/MAX`, `src/shared/core/inputs/fed-rate-change.js`). At +50 the top ordinary rate is
  55.5% and the top gain rate 30%. Higher rates would break the engine's own rate assumptions: the withdrawal bisection's upper
  bound `6 * need + 1` (`draws.js`, a tax plus penalty under about 83% of the draw), `REACH_GROSS_UP = 2` (50%), `LAMBDA_MAX = 0.6`
  and `TAU_GAIN_MAX = 0.5` (`solver.js`), with Social Security's phase-in multiplying a bracket rate by up to 1.85. Raise the cap
  only with those.
- **Rule for new code:** a new federal income-tax computation goes through `ordinaryTax` / `longTermGainTax` (passing the
  caller's scales when it has them) or reads `fedRateScale` itself; a new synthetic profile that prices a later year's rates at
  this year's indexing sets `rateYear`, as `LAMBDA_PROFILE` does.
- Tests: `tests/unit/us/fed-rate-change.test.js`, `test_fed_rate_change.js`.
