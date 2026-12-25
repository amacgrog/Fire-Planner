# What was fixed after the first-user audit (2026-12-25)

Branch `claude/audit-fixes`, from main at 163f4c4. The findings are in `2026-12-25-audit-findings.md`, the order and the $500 rule in
`2026-12-25-first-user-trust-review.md`. Versions: US V287 to V296, Canada V141 and V142 for the last batches; the git log has one commit per topic.

## Pages for the owner to open

These could not be read from here. A rule below either rests on two secondary sources (its note in `src/us/core/tax/state-rules.js` says
so) or was left as it was. Only a page that disagrees with the note needs a change.

| State | Page | What to look for |
|---|---|---|
| ID | https://tax.idaho.gov/taxes/income-tax/individual-income/individual-income-tax-rate-schedule/ | the 2026 zero-rate amount |
| AL | https://www.revenue.alabama.gov/wp-content/uploads/2026/01/25f40bk.pdf | lines 11, 12, 15 and the $6,000 on Schedule RS |
| AR | https://www.dfa.arkansas.gov/wp-content/uploads/whformula_2026.pdf | 3.7%, and the adjustments just above the top threshold |
| AZ | https://azdor.gov/sites/default/files/document/FORMS_INDIVIDUAL_2025_140i.pdf | lines 20 to 24: do qualified dividends get the 25% subtraction |
| AZ | https://www.azleg.gov/legtext/57leg/2R/laws/0140.htm | first year of the senior deduction, and the $125 child credit |
| GA | https://www.legis.ga.gov/api/legislation/document/20252026/249080 | $5,000 per dependent; the last year of the under-six credit |
| CT | https://www.cga.ct.gov/2026/act/pa/pdf/2026PA-00068-R00SB-00001-PA.pdf | "four hundred dollars" and any new rate table |
| DC | https://code.dccouncil.gov/us/dc/council/code/sections/47-1806.17 | whether any child credit applies in 2026 |
| ME | https://legislature.maine.gov/statutes/36/title36sec5122.html | 2(M-2): 401(k) from 55, IRA from 59 and a half |
| MI | https://legislature.mi.gov/documents/2025-2026/publicact/htm/2025-PA-0024.htm | whether the $20,000 / $40,000 deduction keeps the personal exemption in 2026 to 2028 |
| MD | https://interactive.marylandtaxes.gov/forms/worksheets/Exemptions_Worksheet.pdf | the head of household column; the 2026 standard deduction and pension maximum |
| WV | https://tax.wv.gov/Documents/PIT/2025/it140.Schedule-M.2025.pdf | line 47: is Social Security taken off the $8,000 |
| UT | https://le.utah.gov/xcode/Title59/Chapter10/C59-10-S1042_2026010120250507.pdf | whether $54,000 / $90,000 are indexed |
| WA | https://dor.wa.gov/taxes-rates/other-taxes/capital-gains-tax | the 2026 standard deduction ($278,000 used; $290,000 reported) |
| WA | https://lawfilesext.leg.wa.gov/biennium/2025-26/Pdf/Bill%20Reports/Senate/6346-S.E%20SBR%20FBR%2026.pdf | the 2028 income tax: start, $1 million, credit for the gains tax |
| MT | https://revenue.mt.gov/taxes/tax-tables-and-deductions/ | the 2026 amount at 65 ($5,660 used; $5,810 reported) and the top rate |
| MA | https://www.mass.gov/info-details/tax-treatment-of-non-government-pensions | whether SEP contributions are taxed |
| NJ | https://pub.njleg.gov/Bills/2026/PL26/26_.HTM | the child credit's income limits; self-employed plans |
| SC | https://dor.sc.gov/sites/dor/files/policies/IL26-20.pdf | the deduction table's joint and head of household rows |
| VT | https://legislature.vermont.gov/statutes/section/32/151/05830e | $55,000 / $65,000 and $70,000 / $80,000 |
| VA | https://www.tax.virginia.gov/sites/default/files/vatax-pdf/2025-760-instructions.pdf | the Age Deduction Worksheet for a couple |
| OR | https://www.oregonlegislature.gov/bills_laws/ors/ors316.html | 316.037: the $125,000 / $250,000 "may not be adjusted" |
| WI | https://docs.legis.wisconsin.gov/statutes/statutes/71/i/05/6/b/54m | $48,000 for a couple, whoever received it |
| NM | https://law.justia.com/codes/new-mexico/chapter-7/article-2/section-7-2-34 | $2,500 per return or per person |
| DC | https://otr.cfo.dc.gov/sites/default/files/dc/sites/otr/publication/attachments/2025_D40_Book_082026_v1.pdf | Schedule S, Calculation J: may the couple divide the deduction as they wish |
| DE | https://revenuefiles.delaware.gov/2025/PITForms_Instructions/Instructions/PIT-RES_Instructions_2025-01.pdf | filing status 4: $3,250, the $2,500 at 65 and the $110 credits in each column |
| AR | https://www.dfa.arkansas.gov/wp-content/uploads/2025_AR1000F_and_AR1000NR_Instructions.pdf | filing status 4: $2,470 for each spouse; can one spouse's unused credit reduce the other's tax (yes assumed) |
| MS | https://www.dor.ms.gov/general-information | combined return: each spouse's tax separately, deductions divided as they choose |
| KY | https://revenue.ky.gov/Forms/740%20Packet%20Instructions.pdf | filing status 2: the standard deduction in columns A and B; the $40 credits at 65 in each column |

## Left out on purpose

Recorded owner decisions (7D, O6) and everything the review lists under "Leave out". Not modeled, and said in the row notes where it
matters: New Jersey's other-retirement-income exclusion, Minnesota's marriage credit, Colorado's add-back over $300,000, health-premium subtractions (WI, ID).

Decided by the owner on 2026-12-25 and done: separate filing by spouses on one state return (DC, DE, AR, MS, MO, KY) and Nebraska's cap at the
federal tax (V296); end-of-year prices for balances in today's dollars (V295 / Canada V142; the Canadian planner shares that code).

Open for the owner: the word of the verdict when only the home makes a plan last.

One earlier decision was replaced, as the brief asked: rent, property tax, insurance and wages now follow the path's inflation in
historical, Monte Carlo and inflation-scenario runs of the US planner (`docs/architecture/market-scenarios.md`, the choice of 2026-11-20).
The Canadian planner still uses its own rates.

## Merging with `claude/tax-year-2027-states`

State rows both branches change: **Maine, Missouri and Rhode Island** (the other branch in `schedule` and `notes`; Rhode Island has 2027
steps here too, so its variants need joining by hand). V296 adds one key to `base` in Arkansas, DC, Delaware, Kentucky, Mississippi, Missouri and Nebraska. A trial merge on 2026-12-25 conflicted in these source files:
`src/us/core/tax/state-rules.js`, `src/us/core/tax/federal-tax.js`, `src/us/core/cliff-plan/solver.js`,
`src/us/core/healthcare/aca.js`, `src/us/core/healthcare/irmaa.js`, `src/us/core/income/contributions.js`, the two `index.html` version
badges and `README.md`; in the tests `engine-purity.json`, `state-rules.test.js`, `tax-brackets.test.js` and `ui_us.json`. Regenerate rather than
merge `docs/state-tax-rules.md` (`npm run gen:states`), the inventory files (`npm run analyze`) and the snapshots. The surcharge and poverty-line fixes
here index from the 2026 base; the other branch's 2027 tables must become the base year, not be indexed twice.
