# US healthcare: ACA, Medicaid and Medicare

Read before touching `acaNetCost`, `MEDICAID_RULES`, ACA eligibility, Medicare gating or IRMAA charging.

Related: [magi-iteration.md](magi-iteration.md), [cliff-plan.md](cliff-plan.md), [self-employment.md](self-employment.md), [lists.md](lists.md).

## Medicaid and the premium-credit floor

- **Medicaid and the premium-credit floor (US, `MEDICAID_RULES`, 7O O1).** A pure-literal table in `src/us/core/healthcare/medicaid-rules.js`
  (`MEDICAID_RULES:begin/end`; not a `STATE_RULES` column): `expansionLimit` (1.38 of FPL: 133% plus the 5-point disregard),
  `nonExpansion` (ten states), `adultCoverage` (Wisconsin 1.0), `ptcFloor` (1.0) and `workRequirement` (`fromYear` 2027,
  `exemptChildMaxAge` 13, `yearlyIncome` 6960). `acaNetCost` applies it before the credit schedule, so `healthcareCost` and the 400% guard still share one function:
  at or under the state's Medicaid line the cost is $0 (checkbox `medicaidWhenEligible`, default on) or the full premium (checkbox off, or from
  2027 a household with no child 13 or younger and a MAGI under $6,960 fails the work requirement, which also bars the credit); under 100% of FPL there is no credit.
  A MAGI of 0 is no longer a free pass. `medicaidLimit(code)` is cached per code and `hasChildAtMost` loops the children list in place (a child counts from its join year, E2), so the
  path allocates nothing. `conversionMagiCeiling` was not changed by 7O: the new cliffs (the floor, the 138% line, the 2027 start) are priced by the cost
  and listed in the plan's cliffs register; 3C decides the policy. At the step-down cliffs the MAGI iteration has no fixed point: after the cap the pass that overpaid the least is re-run once (`forcedPass`), the cost at the realized MAGI is charged and the refund goes to cash (`magiStats`, 7O follow-up F5; filling to the line is 3C); the guardrail record and `firstWithdrawal` are re-recorded net of the refund so the guardrails do not cut spending for a premium that was never paid. Tests: `tests/aca_medicaid.js`.
- **The work requirement's income test (US V335).** `medicaidWorkIncome(inputs, taxYear)` gives the MAGI a household needs: 0 before 2027 or with a child
  of 13 or younger, else $6,960 (80 hours x $7.25 x 12). 42 CFR 435.552(f)(2) (interim final rule, 91 FR June 3, 2026, read 2026-12-29) counts the
  household's MAGI-based income, earned or not. `acaNetCost` and `acaCoverageKind` both read it. It is **never indexed**: it moves only when Congress moves the minimum
  wage. The rule tests months (one to three before applying, one or more between renewals, the state's choice); the year's MAGI stands in. Up to V334 the
  planner took every retired adult without a young child to fail. The cost steps down there, so it is a line of the cliff plan, `medicaidWork`, crossed from below
  ([cliff-plan.md](cliff-plan.md)); a test household that must pay the full premium under the Medicaid line now declines Medicaid
  (`medicaidWhenEligible: false`). A year Medicaid covers carries `row.medicaid` (`medicaidYear`, display only: 'income' where the work rule is met by the year's
  income, else 'yes'); the cliff plan's summary and the ACA answer name every such year from it, steered or not. Known limit: the conversion sizing does not spread a small
  traditional balance over the years to keep that income going (a balance converted early leaves later years at the full premium).
  Tests: `tests/unit/us/medicaid-work-rule.test.js`.
- **Poverty lines by state** (V281). `fplForHousehold` reads the guidelines of Alaska and Hawaii for those two states (HHS, January 2025,
  the ones a 2026 credit uses) and the 48-state ones elsewhere. Hawaii's one-person figure ($17,990) is secondary.

## The applicable percentage

- **`acaExpectedPct(ctx, ratio, enhanced)`** (`src/us/core/healthcare/aca.js`) interpolates linearly between the points of a table. Regular
  (`acaPct` in `src/us/core/tax/year-tables.js`; 2026, Rev. Proc. 2025-25): 2.10% under 133% of FPL, 3.14% to 9.96% by 300%, 9.96% to 400%; above 400% `acaNetCost` charges
  the full premium (the cliff). Enhanced (`ENHANCED_PTS`, the "Assume enhanced ACA subsidies return" option, the 2021-2025 table of IRC
  36B(b)(3)(A)(iii)): 0% to 150%, then 0-2% (150-200%), 2-4% (200-250%), 4-6% (250-300%), 6-8.5% (300-400%), 8.5% above 400% with no
  cliff. Until 2026-10 the enhanced branch was one straight line from 0% at 150% to 8.5% at 400%, which understated the premium inside
  the bands (at 305% 5.27% against the statute's 6.125%; spot-check F2). The 400% conversion guard and the cliff-plan's 400% line are off
  in enhanced mode and do not read the curve. Tests: `tests/unit/us/aca-enhanced.test.js`.
- **The return's price (reconciliation mode, 162(l) settlement).** `acaCoverageKind(ctx, magi, size, gross, yearIndex)` classifies a
  premium by `acaNetCost`'s own branches and tolerances: 0 no premium, 1 marketplace with an advance credit (in the band and the expected
  contribution below the premium, so a credit was paid: 1.36B-2(b)(6)(C)), 2 marketplace without one (full premium: under the 100%
  floor, under the Medicaid line not enrolled, over 400% without `acaEnhanced`, or a band point whose expected contribution reaches
  the premium), 3 Medicaid.
  `acaNetCost(..., recon)` takes a kind (0 = in-year, unchanged and allocation-free): 3 costs 0; 1 skips the Medicaid branch and the
  floor and takes the credit at the final MAGI (Treas. Reg. 1.36B-2(b)(6): eligibility is decided on the return), keeping the 400%
  rule; 2 pays the full premium under the Medicaid line, since a person eligible for Medicaid but not enrolled gets no credit
  ((c)(2)(v) protects only someone the Exchange assessed as not eligible). `healthcareCost` takes `recon` (-1 prices in-year and
  fills the scratch `ACA_KIND`: slot 0 the household or A's return, slot 1 B's; 1 prices with `reconKindA` / `reconKindB`).
  Tests: `tests/unit/us/aca-reconcile.test.js`.

## The premium before 65: typed, or estimated by state and age (V353)

- `healthcareMode` is `'typed'` (default) or `'state'`. **Every reader goes through `premiumBase` / `retireePremium`** (`src/us/core/healthcare/premium-by-age.js`),
  never `inputs.healthcare`: under `'state'` the typed amount is only kept for switching back (writing `healthcare` by hand or through MCP returns to `'typed'`).
- The estimate is KFF's state average for a 40-year-old (`premium40` in the year tables, dollars a month; refresh it yearly) times the age curve over the curve at 40. Own
  curves: DC, MA, UT. Flat by age: NY, VT. The state is read per year (`stateCodeAt`). Check: 2026 at 60 gives $15,927 a year on the US average; KFF prints $15,914.
- Each partner is priced at their own age; adults only. The credit is taken against that price, so under 400% of the poverty line age changes little of what is paid.
- `makeProjectedExpense` has no Medicare line: a typed premium goes on past 65 as its stand-in, the estimate gives way to `medicareYearly`. The nest egg (`nestEggAt`) takes what the
  estimate costs above Medicare out of the ongoing cost and adds it once, summed to 65 (`earlyPremium`, a seam; null in Canada and for a typed premium).
- `bridgeNeed` adds `premiumDrift` (the later years' dearer premiums) in the share of the full premium the year pays. Known limit: the maintained bond reserve still takes this year's
  spending times its years; it is re-sized every year.
- `row.premiumFull` (its parts `premiumFullA` / `premiumFullB`, the CSV's columns, V354) / `row.premiumPaid` (display only, only under `'state'`): a whole year's premium before the credit and what the plan pays of it, without Medicare (`healthcareCost`'s `medicare`). Tests: `tests/unit/us/premium-by-age.test.js`, `test_premium_by_age.js`.

## Medical care and what the HSA pays

- `medicalCare` / `medicalChanges` (`medicalCareAt`, `src/shared/core/income/medical-care.js`) are a third health line beside the premiums and
  long-term care. They grow with prices and `medicalGrowth`, halve after a couple's death and are in no MAGI-dependent cost.
- The HSA pays medical care and long-term care, then the standard Part B premium (`figures(ctx).partB`, 2026: $202.90, 2027: $209.40, CMS;
  update it at the yearly refresh), at most the partner's part of `medicareYearly`. Never IRMAA: under an appeal it depends on the year's income,
  and everything the HSA pays is fixed before the MAGI passes. No Part B in a year a 162(l) deduction is open.
- `ltcCostFor` and `onMedicare` (`aca.js`) are shared by `healthcareCost` and the HSA: change a rule there, never in a copy. The account
  itself: [us-accounts.md](us-accounts.md), "Health savings accounts and medical care".

## ACA and Medicare cost lines (no Canada equivalent)

Sidebar: `healthcare`, `acaEnabled`, `acaEnhanced`, `medicaidWhenEligible` and the payroll premiums (`healthPremiumA/B`,
`employerCoversSpouseA/B`, `payFrequency`) sit in the US group "Healthcare before Medicare" (`#preRetireHealthGroup`, a
Benefits group, `data-cat="benefits"`, right after the "Benefits" group and before Survivor planning, open by default; feedback
2026-11-29 piece 3, V214; moved from first in Spending by input rail PR 1, V256); Medicare, IRMAA and LTC stay in "Benefits"
(titled "Retirement income & healthcare (Social Security, pensions)" before V256). Canada's "Pre-retirement healthcare" group
sits in the same place (after its "Benefits" group, `data-cat="benefits"`, closed on load; its lines are in `canada/index.html`).

- US splits post-retirement healthcare into two separate cost lines —
  `state.healthcare` (pre-65 ACA/retiree premium, gated on `acaEligibleA`/
  `acaEligibleB` from `acaEligibility()`: that partner retired AND under 65,
  AND either the other partner has also stopped working or that other
  partner's `employerCoversSpouseA/B` flag is off — the flags default to
  true, which is the old "both retired" rule; the same helper feeds the
  400%-FPL conversion guard, so cost and guard can't drift apart) and
  `state.medicareYearly` (Part B/D + supplement, gated per-partner on
  `age >= 65 && !working` (Medicare starts at `max(65, that partner's
  retirement age)`: a partner still working at 65 stays on the employer plan and
  enrolls the year they stop, no late-enrollment penalty modeled; independent of
  the other partner), and IRMAA follows the same gate) — unlike ACA marketplace
  eligibility, which also depends on the spouse. Canada has no equivalent split to
  build: `state.healthcare` there is a flat "supplemental private
  insurance once retired" figure with no age-65 transition at all, because
  provincial coverage (OHIP/MSP) is universal at every age — if anything,
  some provinces' senior drug programs (e.g. Ontario Drug Benefit at 65)
  argue for *lower* supplemental cost at 65, not a new mandatory expense —
  don't port `medicareYearly` to Canada.

- **An Unemployed income change** (PR 5, [lists.md](lists.md), "Income changes") ends the partner's employer coverage for its
  years: `jobA` / `jobB` (a W-2 main job and no Unemployed change) replace the old "working and not self-employed" test for the payroll
  premium and for `employerA` / `employerB`, so that partner has no premium and `acaEligibility()` sees them uncovered. A `$0` change
  without the box keeps the plan (unpaid leave). Side effects: it ends the spouse's coverage through `employerCoversSpouseA/B` (the flag
  only keeps the other partner off the marketplace while the covered partner has a job); it unblocks the other partner's 162(l) deduction
  (self-employed health insurance is blocked only while an employer plan covers them); Medicare (and so IRMAA) starts that year at 65 or
  older rather than at retirement, and the IRMAA lookback's `medA` / `medB` test reads the change at `age + 2`; and a wage stream's plan
  (`streams.coverA/B`) still covers. The unemployment benefit is ordinary income on that partner's slot (`streamOtherA/B`, in `row.wages`),
  so it counts in the ACA and IRMAA MAGI as well as the federal and state return; it carries no payroll tax. **Non-goal:** an Unemployed row's
  start is not an IRMAA appeal event. The appeal's retirement event reads the pay in the last working year
  (`basePayWhole(inputs, p, age + E - 1) > 0`, the yearly pick: a month on an income change never moves the appeal, `src/us/core/healthcare/irmaa.js`), not `incomeA` / `incomeB`.
  Its E is the person's first retired year, `firstRetiredYear(age, retireAge)` (`src/shared/core/projection/retirement-row.js`;
  fractional-age PR 2, V249): 6 at 65.5 from 60 (year 5 still works), whose last working year is age 65; `retireAge - age` (5.5)
  indexed no entry of the `Int8Array`, so a fractional retirement age had no appeal. At a whole age it is `retireAge - age`.
- **The IRMAA conversion ceiling** (`conversionMagiCeiling`, `src/us/core/withdrawals/roth-conversion.js`): once a retired partner
  is 63 or older (IRMAA is charged two years on), a conversion that fills under the MAGI ceiling keeps the year inside the IRMAA tier
  its no-conversion MAGI sits in, held within a year (Batch 5 follow-ups S1 Task 2f): the cap is the tier line above the pass's
  `preConvMagi` (household, or each return's in a two-return year), never above the lowest such line an earlier pass of the year
  read (the holds), unless a pass that converted nothing showed the year's no-conversion MAGI above that line (the probe release).
  The line is translated into the engine's MAGI (`magiForIrmaaLine`). Since V232 the cap is that line (or hold) less
  `MAGI_ITER_TOL` ($1), as the ACA cap: a converged year lands at or under its tier line, never cents over it (the engine-to-Medicare
  translation is monotone). The rule, the gate and the replay argument:
  [magi-iteration.md](magi-iteration.md), "The IRMAA tier holds within a year".
- **The surcharge's price** (V280). `irmaaSurcharge` returns 2026 dollars (`IRMAA_TIERS`' monthly Part B and D add-ons). Every caller prices
  it for the year: `healthcareCost` (its `inflate`: the price level times `medicalGrowth`, as the base premium), the year loop's
  `irmaaAt` (`irmaaPrice`) and the solver's tier steps. That growth is an assumption (the add-ons are set as shares of the program's
  cost per person, 42 U.S.C. 1395r(i)(3)), the same one the base premium makes. The tier lines index with the price level, except the top
  one ($500,000 single / $750,000 joint), fixed through 2027 and indexed from 2028 (42 U.S.C. 1395r(i)(5)(C)): `irmaaTopLineFactor`.
  A year's plan prices the charge two years on with `irmaaSurchargeAhead` / `irmaaTopLineGrowth`, which grow the top line only by the years
  the law lets it rise.
- **The ACA conversion ceiling** (`conversionMagiCeiling`, the same function; Batch 5 follow-ups S3, PR 3, US V153). In a
  marketplace year (`acaEnabled`, not enhanced, a partner eligible) the 400% line caps the conversion at the line less
  `MAGI_ITER_TOL` ($1: the knife-edge margin, Task 8b; a converged year's realized MAGI exceeds its estimate by at most the
  convergence tolerance, so capped there it lands at or under the line and keeps the credit), household and per return on two
  returns, **while the year's pre-conversion MAGI is at or under the line, or while no pass converting nothing has shown the year
  over it** (the probe, Task 8d: `acaShown`, [magi-iteration.md](magi-iteration.md), "The ACA probe"). Once a year is shown over
  the line the credit is already lost and the line holds nothing: that return's ACA room is Infinity, and the IRMAA ceiling (and
  the other return's ACA room, if it is under its own line) still caps. The over-the-line test reads the line itself, so a year
  within $1 under it converts $0. Before S3 the line capped every marketplace year, so a year already over it converted $0 (an
  accidental brake, finding 1). **With the cliff guard off the old brake stays** (Task 8f): every pass gets `acaShown: 0`, so the
  line caps every marketplace year as before S3; the rule above and the probe apply to guard-on runs, where the cliff plan decides
  whether an over-the-line conversion pays (a stay-under, a `'none'` target, the sizing pass and its all-none candidate). The probe
  measures the no-conversion MAGI at the full premium, so a year whose no-conversion year is itself over at the full premium and
  under at the credit price shows over and converts (ruling 11's residual, accepted: guard on 9 scan-grid years, $9,884-$9,983 of
  credit each). Tests: `conversion-aca-ceiling.test.js`, `conversion-fill-draw.test.js`.
