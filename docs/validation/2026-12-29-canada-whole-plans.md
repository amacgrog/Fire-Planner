# Canada validation, step 7: whole plans against another program (2026-12-29, Canada V190)

Step 7 of `2026-12-29-canada-validation-plan.md`, by an AI session. Twelve made-up households, 31 to 38 years each, run year by year here and in **Open Retire CA**, a free planner written by other people
(level B). Quebec's own tax is level C there: that program has no Quebec, so it was written for this check from Finances Québec's document. The planner's code was not changed.

**Result: as they stand, seven of the twelve plans end within 3.5% of the other program, two are 8% and 12% apart, and three run out of money 3 to 5 years later here; each gap has a cause. With the known differences of rules lined up, all twelve stay within 0.42% of it in
every year, but for one plan at 1.0% ($900) in its last years, and the three that run out do so at the same age. No arithmetic error was found. Three of our own rules were wrong or costly; they were corrected in V191 (below).**
Percentages are of the plan's largest savings in the other program.

## Which program

- **RetireePlan** (github.com/JoeRegnier/retiree-plan, commit f94b6cd, MIT licence) was read and run on one household. Its calculations run without the app, but they are **not good enough to compare
  with**. Tax brackets are 2024's and never rise while incomes do: at 92 it charged $36,307 where we charge $19,986. It has no GIS, no age, pension or spouse amounts, no Ontario surtax, no Quebec
  abatement, no pension splitting and no death. Withdrawals leave out the tax they cause: from 65 to 70 the household's income fell about $8,700 to $10,200 a year short of its spending and tax.
- **Open Retire CA** (github.com/open-retire-ca/open-retire-ca.github.io, commit 9115ff7, MIT licence) was used. It covers all provinces but Quebec, couples, GIS, pension splitting, RRIF and LIF limits
  and a death, and gives an official source for each figure. By its own account its results were matched to another planner's (GoRetire.ca).
- Looked at and passed over: RE:tired (jsas/retired: GIS is a flat half, each spouse is on their own) and four smaller ones without whole plans or benefits.

None of their code is in this repository.

## The plans

Lined up before the first run: 2026 amounts, a 5% return, 2% inflation for everything, 2% dividends (all eligible), withdrawals on 1 January, no home, no bonds, no health costs, retired from the first year.
The meltdown's yearly amounts were fixed to be the same in both.

| Plan | Ends at, ours | Theirs | Ours less theirs | Lined up | Main causes of the gap as it stands |
|---|---|---|---|---|---|
| ON, single 55, retired early | $1,633,205 | $1,614,106 | +1.2% | +0.13% | other benefits, RRIF year |
| AB, couple 57 and 54, retired early | $1,429,546 | $1,392,078 | +2.3% | +0.33% | other benefits |
| ON, couple 65 and 63, workplace pension | $1,407,955 | $1,406,948 | +0.1% | -0.26% | causes that cancel out |
| NS, single 65, low income | runs out at 86 | at 83 | 3 years | same age | other benefits, GIS |
| NB, couple 68 and 65, low income | runs out at 87 | at 82 | 5 years | same age | other benefits, GIS |
| BC, single 63, RRSP of $2.2 million | $2,570,988 | $2,455,774 | +3.5% | +0.14% | OAS paid back, RRIF year, BC's freeze |
| ON, couple 60 and 60, meltdown to 70 | $6,615,058 | $6,793,727 | -2.6% | -0.20% | how the meltdown is used |
| SK, couple of 66, one dies at 77 | $1,851,130 | $1,655,242 | +11.8% | -0.02% | the survivor's CPP |
| MB, single 60, locked-in money | $399,588 | $417,014 | -2.0% | -0.04% | Manitoba's freeze, other benefits |
| QC, single 57, retired early | $1,021,537 | $992,088 | +2.7% | +0.16% | other benefits, drug premium |
| QC, couple 66 and 64, workplace pension | $1,628,079 | $1,772,310 | -8.1% | +0.24% | drug premium, spare money |
| QC, single 66, low income | runs out at 81 | at 77 | 4 years | same age | other benefits |

CPP, QPP, OAS (with the raise at 75) and pensions are equal to the dollar in every year of every plan, but for the survivor's CPP. In the middle year of each plan, lined up, the tax of the year differs by $0 to $135.

## What each gap is made of

Each cause was changed alone in a temporary copy of our engine (`ALIGN=` in the script; findings 1 and 2 with the script of commit 254854c), so its size is measured. Sizes are what our rule adds to or takes from the money left at the end.

| Cause | Size | Who is right |
|---|---|---|
| Survivor's CPP: theirs has none | +$181,000 in the plan with a death | we are |
| OAS paid back is deducted from taxed income: theirs forgets it | +$274,000 for the BC plan | we are (CRA, line 23500, read today) |
| Benefits theirs leaves out: groceries benefit, credits of the provinces for low incomes and seniors | up to +$46,000, Quebec +$144,000; 4 to 6 years longer for low incomes | we are |
| GIS: theirs goes in a straight line from the maximum to the cut-off; ours follows the government's tables | our low-income plans run out 1 to 2 years sooner | we are |
| Quebec drug insurance premium: not in theirs, nor in the tax written for this check | -$74,000 single, -$136,000 couple | we are to charge it; its amount was not checked here |
| BC's freeze to 2030 and Manitoba's freeze: theirs raises the amounts with prices | -$56,000 and -$59,000 | we are; its own notes say BC is frozen |
| Saskatchewan's extra amount at 65: not in theirs | +$34,000 | we are |
| Low-income tax reductions (NB, NS) and Manitoba's family benefit: not in theirs | under $100 | we are |
| **Spare money never goes to the TFSA here**; theirs fills the yearly room first | -$1,000 to -$40,000 (up to 1.4%), seven plans | theirs: finding 1 |
| **Our meltdown keeps the cash invested and sells other investments to live on**; theirs spends it first | -$146,000 (2.2%) | theirs: finding 2 |
| Ontario health premium: ours rises with prices, theirs doesn't | -$11,000 to -$18,000 | theirs by law; ours is a decision of 2026-10-06 (N2 in `../next-batches-plan.md`) |
| First RRIF minimum: ours in the year the plan says 71, theirs a year later | -$1,000 to -$24,000, BC -$91,000 (2.7%), Alberta +$600 | depends on the birthday, see below |
| The unspent part of a RRIF minimum leaves in December here, in January there | +$1,000 to +$34,000 | either; a choice |
| Theirs sizes a couple's withdrawals before splitting pensions, so draws too much; and its Saskatchewan spouse amount stays whole up to $22,419 of income instead of $2,038 | up to $10,000 | we are |
| Left over: mostly the year an account runs dry | up to 0.4% | not traced further |

**The RRIF year.** The CRA's rule: the first minimum is due the year after the RRIF is set up, at the factor of the age on 1 January. We take 5.28% in the year the plan's age is 71. That is right for someone whose birthday
is still to come in the year the plan starts, and a year early for someone whose birthday has passed.

**Already known, not repeated here:** how the QPP survivor's pension combines with one's own follows the CPP's rule (`2026-12-29-canada-pensions-check.md`). No Quebec plan here has a death.

## Corrected in V191 (2026-12-30)

The owner chose to correct all three. The tables above describe V190, where they were found.

1. **Spare money goes to the TFSA first.** In a year when nobody works, what is left after spending goes to the TFSAs while there is room, then to the non-registered account. While someone works, the TFSA still gets only what
   the person set. The seven plans end $1,000 to $40,000 higher, as measured before. One-time cash still goes to the non-registered account.
2. **A meltdown fills the TFSA, then pays for the year's spending and tax, and only the rest is reinvested.** Before, all of it was reinvested while other investments were sold to live on. Paying for the year *before* the TFSA, as the other
   program does, was tried: in 16 cases (eight test households, two brackets) filling the TFSA first left more in 13, the same in one, and at most $3,000 less in two, so the TFSA stays first. The Ontario couple now ends at $6,798,351, against $6,798,563 in the other program (it was $178,669 lower).
3. **Ontario's brackets at $150,000 and $220,000 no longer rise with prices.** They are the same in the CRA's tables for 2026 and 2027, while the lower ones rose (CRA payroll formulas, 124th edition). Open Retire CA raises them, so the
   comparison could not show it. A single person in Ontario with an RRSP of $2.2 million ends $69,000 lower (2.8%), with $3.5 million $144,000 lower (5.9%). When a lower bracket rises past $150,000, after about 17 years at 2%, it stops there:
   that is our reading. **No page saying in words that the two are fixed was opened** (ontario.ca refused).

How it was checked: with the three rules switched off, all 399 saved Canadian scenarios are the same as before, to the last digit; no US result changed; lined up, the twelve plans agree with the other program exactly as well as before.
Three of the plans' gaps as they stand grew, because the other program has the other rule: ON single +1.8%, BC single +4.7%, SK couple +13.3%; the Quebec couple's fell to -6.7%.

**Seen on the way, not changed:** when several ways of splitting a pension cost the same tax, the planner takes one of them before it knows the year's gains, and the tax of a year can then differ by up to about $1,500 at the end of a long plan.

## Limits

- The causes were found by looking at the gaps, then tested one at a time and together. They add up, but the lining up was not decided beforehand.
- Agreement proves nothing about a rule both programs share, as finding 3 shows. Both use the same year's income for GIS and for paying back OAS, where the government uses an earlier year.
- Quebec's tax in the comparison is by the same kind of AI as the planner (level C). It leaves out the drug premium, credits paid in cash and the transfer of unused credits between spouses.
- Not covered: working years and contributions, a home, bonds, markets that go up and down, guardrails, children, the locked-in rules of most provinces, PEI and Newfoundland, a change in inflation, the 2027 amounts, tax at death.
- One dollar in 2060 is worth about half of today's: sizes are in the dollars of the last year.

## Running it

`outside-check/canada/whole-plans.json` (the households), `whole-plans-ours.mjs`, `whole-plans-open-retire.mjs`, `quebec-tax.mjs`, `whole-plans-compare.mjs`; how is in `outside-check/README.md`.

## Sources read on 2026-12-29

- CRA: [line 23500](https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/about-your-tax-return/tax-return/completing-a-tax-return/deductions-credits-expenses/line-23500-social-benefits-repayment.html); [RRIF minimum](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/completing-slips-summaries/t4rsp-t4rif-information-returns/payments/minimum-amount-a-rrif.html) and [its factors](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/completing-slips-summaries/t4rsp-t4rif-information-returns/payments/chart-prescribed-factors.html); [TFSA room](https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/tax-free-savings-account/contributing/calculate-room.html); [payroll formulas, 2027](https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html).
- Finances Québec: [Parameters of the Personal Income Tax System for 2026](https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2026.pdf).
- Not opened: ontario.ca (health premium, tax rates), revenuquebec.ca, ramq.gouv.qc.ca; see `blocked-pages.md`.
