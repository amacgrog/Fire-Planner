# HSA and medical care costs (US): design

Date: 2026-12-26. The HSA item of Batch 6 ([next-batches-plan.md](../../next-batches-plan.md)), plus the owner's request: a separate bucket of medical care costs that the HSA pays first,
with optional changes to those costs over time. Plan: [2026-12-26-hsa-medical-care.md](../plans/2026-12-26-hsa-medical-care.md). Canada: no behaviour change.

## What the user gets

1. **Medical care costs**: what the household pays itself for care (deductibles, copays, dental, vision, drugs), a yearly figure in today's dollars. Not premiums, not long-term care, not
   already in Household spending. Grows with inflation plus the extra healthcare growth.
2. **Medical cost changes**: an optional list, like the spending changes: from an age to an age, another yearly figure replaces the first.
3. **An HSA per partner**: balance, own yearly contribution, the employer's; the coverage (self-only or family); when it starts to pay (as costs come up, or once retired).
4. The HSA pays medical care, long-term care and the standard Part B premium before any other account does, tax-free. The rest comes from the household's cash flow as today.

Defaults: 0, empty list, HSA off. **No existing plan moves by a cent.**

## The rules

IRS Publication 969 (2025 edition with 2026 tips), read 2026-12-26 on irs.gov, unless noted.

- 2026 limits: $4,400 self-only, $8,750 family, together with the employer's money. $1,000 more from 55, each in their own account; it is not indexed (IRC 223(b)(3)).
- Spouses with family coverage share one family limit, divided as they agree.
- Own payroll contributions and the employer's are outside income tax and payroll tax (own ones when made through payroll, which the planner assumes). A self-employed person deducts them from income, not from self-employment tax.
- No contributions once on Medicare.
- Qualified: care for the owner, spouse and dependents; long-term care; Medicare premiums once the **owner** is 65. Not Medigap, not ordinary premiums before 65.
- A cost paid by the HSA can't also be an itemized medical deduction.
- Other use: income tax plus 20%; no 20% from 65.
- A spouse inherits it as their own HSA. For anyone else it is taxable income in the year of death.
- California taxes both kinds of contributions and the account's interest and dividends each year (FTB Publication 1001 and the Schedule CA (540) instructions, 2025, read 2026-12-26). New Jersey does the same according to
  secondary sources; its own site was not reachable.
- Standard Part B premium for 2026: $202.90 a month (CMS MLN Matters MM14279, read 2026-12-26).

## Decisions

1. **The HSA's medical payment is fixed at the top of the year**, from the opening balance, the year's return, contributions and costs. None of these depend on the year's income, so no new estimate
   enters the MAGI iteration, and the payment is the same on every pass (long-term care, computed inside the pass, is itself the same on every pass).
2. **Two fields in `bal`, `hsaA` and `hsaB`**, always present (one shape), so passes rewind them. They are in neither the traditional nor the Roth pool nor the ledger. Year end:
   `opening x (1 + r) + (contribution - payment) x (1 + r x f)`, with `r` the stock return and `f` the withdrawal-timing fraction (`f` itself also in a year with month-dated pay). The payment is at most what makes that 0. Set inside the pass.
3. **The IRMAA surcharge is not paid from the HSA**, though it could be: under an appeal it depends on the year's income. Part B is priced at the standard premium, at most that partner's half of the
   entered Medicare cost, since the entered figure also holds a supplement. In a year with a 162(l) deduction open (`seAllowA || seAllowB`, never the realized deduction) the HSA pays no Medicare premium (the same dollar can't be deducted twice).
4. **Who pays for whom.** Married (a joint return), single or survivor: the accounts pay the household's care pro rata to what they can pay; Part B only from an owner who is 65. Two unmarried people: each
   account pays half of the medical care, its owner's long-term care and its owner's Part B.
5. **Contributions** go on while the owner has pay from the main job (not in an Unemployed change) and is under 65, or later with employer coverage while Social Security is not being collected (collecting it from 65
   enrols one in Part A; a self-employed person is on Medicare from 65 in the planner). Amounts are today's dollars, grown with the limits' index, held to the limits: catch-up first (each owner's only for their own account), then the base, the employer's money first. Over a shared family limit
   the employers' money counts first across both accounts: own money is cut, in proportion to what needs the base limit, and the employers' only when it alone is over (in proportion too). Own money is at most the pay the
   return has left for it, so no deduction is lost: W-2 pay less the premium and that pay's traditional contributions; a self-employed owner's profit less half the self-employment tax, the Solo 401(k) and the Solo IRA (what `seNet` has left).
   A self-employed owner has no employer: `hsaEmployerA/B` counts as 0 in the engine and the UI hides the box. A stub year takes its share of the amount and of the limit.
6. **Tax and cash of contributions.** W-2 pay: one local per partner, `pretax = health premium + own HSA contribution`, goes to every site that reads the premium today (the wage base for the
   self-employment tax, the cash `wages`, the tax profile, `payrollTax`), so it equals the same dollars of premium by construction. The row's `payrollPremiums` keeps the premium alone. Self-employment: out of `seNet` beside the
   Solo IRA cut (not `sePlanNet`, not the SE tax), and out of the cash `wages`. Both lower the MAGI. The employer's contribution is no one's income and no one's cash.
7. **California and New Jersey**: a flag in the state row (`base.hsaTaxed`). Both contributions and the dividend yield on the opening balance go in profile scalars of their own (`stateHsaA/B`, summed into slot A for one person),
   added to the state's `sources.wages` in `taxFor`'s three branches only when above 0. `stateAddA/B` and the state basis are not touched.
8. **Medical deduction.** One per-year constant, `medAdj = medical care - all that the HSA paid`, is appended at every site that sets `profile.medicalExpense`.
9. **Cash flow.** `expenses` holds the full medical care. After both strategies' sums, as the inherited draw is, the flow takes off the medical care (where `expenses` is not already in the sum) and adds the HSA's payment, before `flowOwn`: the
   guardrails' need and the first withdrawal don't count what the HSA paid. Nothing is appended when it is 0. The bond reserve is sized on costs less the HSA's payment, whole-year values in a stub year. Its build before retirement (`planBondLadder` through `projectedExpense`)
   counts medical care in full, so it builds somewhat too large when an HSA will pay; the first maintained year trims it to costs less the HSA. Accepted: it errs on the safe side. The
   planned FI number counts medical care in full, since the HSA is in the investments it is compared with.
10. **The HSA pays only health costs.** Drawing on it for living costs from 65 was designed as a taxed traditional draw and dropped at the Fable review: it would take the states' retirement exclusions, use up the state basis and land on the
    wrong partner. So a plan can run out of money with a balance left in the HSA; the help says so.
11. **It invests like the stock accounts**: no separate return, no part in the bond reserve, not in the reserve cap or the guardrails' portfolio (its costs aren't in their need).
12. **Totals.** In `investable` and `total`. At the end it is in the estate's traditional money, taxed to the heirs. The cliff plan's yearly score leaves it out: it is the same in every candidate.
13. **A death** moves the balance to the survivor at the top of the death year, before the year's snapshot. A couple's medical care halves from then, as the premiums do; a change row can say otherwise.
14. **Rows** carry `medicalCare` only in a run with such costs, and `hsaBalance`, `hsaPaid`, `hsaContrib`, `hsaEmployer` only with an HSA.
15. **Seeds and plan fingerprints** leave the new keys out while they are at their defaults, so no saved plan or Monte Carlo path moves.
16. **The screen**: one group, "Medical costs and HSA", in Benefits. The cost box and its change list are always shown; "I have an HSA" opens the rest.

Left out, and said so in the help: living costs from the HSA from 65 (taxed, no penalty), the month-by-month limit in the year of 65, contributions after leaving work, reimbursing old receipts later, the 20% early use, IRMAA and COBRA premiums from the HSA, a cash part inside the HSA, HDHP eligibility checks,
non-dividend gains in California and New Jersey, a non-spouse heir's one-year taxation (it uses the plan's estate tax).

## What can be wrong, and how it is caught

| Risk | Check |
|---|---|
| An existing plan moves | Snapshot baselines and golden unchanged except for the new UI |
| Money counted twice | Zero-return plans followed by hand; sum of balances plus outflows equals inflows in every row |
| Limits | By hand: self, family shared, catch-up 55, employer over the limit, unmarried, Medicare stop |
| Tax | A W-2 contribution equals the same dollars of premium, to the cent; SE; CA and NJ against TX |
| MAGI iteration | ACA and IRMAA years converge |
| Death, stub year, historical, bucket mode, couples of two returns | One test each; swapping identical partners gives the same result |
