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
- Own payroll contributions and the employer's are outside income tax and payroll tax. A self-employed person deducts them from income, not from self-employment tax.
- No contributions once on Medicare.
- Qualified: care for the owner, spouse and dependents; long-term care; Medicare premiums once the **owner** is 65. Not Medigap, not ordinary premiums before 65.
- A cost paid by the HSA can't also be an itemized medical deduction.
- Other use: income tax plus 20%; no 20% from 65.
- A spouse inherits it as their own HSA. For anyone else it is taxable income in the year of death.
- California and New Jersey give no HSA break: contributions (both kinds) and the account's yearly income are taxed there. To confirm on the states' own pages when building.
- Standard Part B premium for 2026: to confirm on cms.gov when building.

## Decisions

1. **The HSA's medical payment is fixed at the top of the year**, from the opening balance, the year's return, contributions and costs. None of these depend on the year's income, so no new estimate
   enters the MAGI iteration, and the payment is the same on every pass.
2. **Two fields in `bal`, `hsaA` and `hsaB`**, always present (one shape), so passes rewind them. They are in neither the traditional nor the Roth pool nor the ledger. Year end:
   `opening x (1 + r) + (contribution - payment) x (1 + r x f)`, with `r` the stock return and `f` the withdrawal-timing fraction. The payment is at most what makes that 0. Set inside the pass.
3. **The IRMAA surcharge is not paid from the HSA**, though it could be: under an appeal it depends on the year's income. Part B is priced at the standard premium, at most that partner's half of the
   entered Medicare cost, since the entered figure also holds a supplement. In a year with a 162(l) deduction open the HSA pays no Medicare premium (the same dollar can't be deducted twice).
4. **Who pays for whom.** Married (a joint return), single or survivor: the accounts pay the household's care pro rata to what they can pay; Part B only from an owner who is 65. Two unmarried people: each
   account pays half of the medical care, its owner's long-term care and its owner's Part B.
5. **Contributions** go on while the owner has pay from the main job (not in an Unemployed change) and is under 65, or later while Social Security is not being collected (collecting it from 65 enrols one in
   Part A). Amounts are today's dollars, grown with the limits' index, held to the limits: catch-up first, then the base; over a shared family limit both are cut in proportion; the employer's money is counted
   first. At most the pay left after the premium. A stub year takes its share of the amount and of the limit.
6. **Tax on contributions.** W-2 pay: as the payroll premium (out of wages for income tax and payroll tax). Self-employment: out of `seNet`, not out of the SE tax or the plan compensation. Both lower the MAGI. The
   employer's contribution is no one's income.
7. **California and New Jersey**: a flag in the state row (`base.hsaTaxed`). Both contributions and the dividend yield on the opening balance join the state's wages through `stateAddA/B`; the state basis at
   the year end must not count them.
8. **Medical deduction.** `profile.medicalExpense` adds the medical care and takes off all that the HSA paid.
9. **Cash flow.** `expenses` holds the full medical care. The HSA's payment is added to the flow (before `flowOwn`), so the guardrails' need and the first withdrawal don't count it. The bond reserve is sized on
   costs less the HSA's payment. The planned FI number counts medical care in full, since the HSA is in the investments it is compared with.
10. **From 65 the HSA is also the last account before home equity.** When everything else is spent, an owner of 65 or more draws from it, taxed as a traditional withdrawal: it joins `wd.traditionalGross`, so tax, MAGI,
    IRMAA and convergence follow with the existing estimate. It is not in `traditionalWithdrawn` (another pool). Before penalized money? No: an owner with penalized money is under 59 and a half; in a couple of mixed ages the
    HSA comes first, having no penalty. Under 65 it pays only qualified costs.
11. **It invests like the stock accounts**: no separate return, no part in the bond reserve, not in the reserve cap or the guardrails' portfolio (its costs aren't in their need).
12. **Totals.** In `investable` and `total`. At the end it is in the estate's traditional money, taxed to the heirs. The cliff plan's score counts it as traditional money.
13. **A death** moves the balance to the survivor at the top of the death year. A couple's medical care halves from then, as the premiums do; a change row can say otherwise.
14. **Rows** carry `medicalCare` only in a run with such costs, and `hsaBalance`, `hsaPaid`, `hsaContrib`, `hsaEmployer`, `hsaTaxed` only with an HSA.
15. **Seeds and plan fingerprints** leave the new keys out while they are at their defaults, so no saved plan or Monte Carlo path moves.
16. **The screen**: one group, "Medical costs and HSA", in Benefits. The cost box and its change list are always shown; "I have an HSA" opens the rest.

Left out, and said so in the help: contributions after leaving work, reimbursing old receipts later, the 20% early use, IRMAA and COBRA premiums from the HSA, a cash part inside the HSA, HDHP eligibility checks,
non-dividend gains in California and New Jersey, a non-spouse heir's one-year taxation (it uses the plan's estate tax).

## What can be wrong, and how it is caught

| Risk | Check |
|---|---|
| An existing plan moves | Snapshot baselines and golden unchanged except for the new UI |
| Money counted twice | Zero-return plans followed by hand; sum of balances plus outflows equals inflows in every row |
| Limits | By hand: self, family shared, catch-up 55, employer over the limit, unmarried, Medicare stop |
| Tax | A W-2 contribution equals the same dollars of premium, to the cent; SE; CA and NJ against TX |
| MAGI iteration | ACA and IRMAA years converge; the last resort's drift under tolerance |
| Death, stub year, historical, bucket mode, couples of two returns | One test each; swapping identical partners gives the same result |
