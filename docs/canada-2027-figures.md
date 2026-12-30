# Canada: the 2027 figures

Compiled 2026-12-26. **In the planner since Canada V165** (2026-12-26): sections 1, 5 and 6, with the pages of section 4 that the owner's Chrome could open. What is left is in
[canada-figures-to-check.md](canada-figures-to-check.md).

Status words: **read** = on the official page or document; **partly** = the rule or part of the figure was read, the rest is worked out or comes from a search
summary, as the row says; **not out** = not published on 2026-12-26; **not opened** = the site refused or is not on the environment's allowed list.

## 1. Ready to use

| Figure | 2027 | Status and source |
|---|---|---|
| Federal brackets, basic, age, medical and employment amounts, CGEB (July), CCB (July) | The branch's `CA_2027` and `BENEFIT_CHANGES_2027`; read again, no difference | read, CRA indexation page |
| OAS recovery tax threshold | 97,801 | read, same page |
| RRSP limit, TFSA limit | 35,390 (36,390 in 2028), 7,500 | read, CRA limits page. The FHSA's 8,000 and the RESP's grant limits have no announced change |
| CPP and EI | CPP 5.75% (was 5.95%) on 3,500 to 76,700, CPP2 4% to 87,400; EI 1.64% to 70,800 | read, CRA T4127 (124th edition) and CRA rates page. One CRA text words the lower CPP rate as intended; enactment not checked |
| QPP, QPIP, Quebec EI | 6.30%, 0.430% to 106,000, 1.29% | read, same |
| Benefits already being paid | CPP and QPP up 2.7% in January | read, canada.ca and Retraite Québec |
| Provincial brackets and credits | The branch's `PROVINCE_CHANGES_2027`; read again, no difference | read, T4127, T4032 and TD1 for 2027; Finance Québec |
| Alberta supplemental credit (`creditTopUp`) | 2% over 62,424 (was 61,200) | read, T4032-AB |
| Quebec family allowance, solidarity credit, work premium | The branch's rows; read again, no difference | read, Finance Québec. The work premium's rates are worked out and reproduce its maxima to the cent |
| QPP maximums, a month | Retirement at 65: 1,578.42. Survivor: under 45 without children 759.33, 45 to 64 1,225.67, 65 and over 931.80 | read, Retraite Québec |
| Quebec minimum tax exemption | 189,465 (2026: 183,680); the rate is 19% | read, Finance Québec. What is added back was not read |
| Manitoba homeowners credit | 1,700, less 3.40 per 1,000 of assessed value over 1,000,000, nil at 1,500,000 | read, Manitoba 2026 budget bulletin |
| Manitoba renters credit | 675; seniors' top-up 385.71 less 0.9643% of family income | read, bulletin and Bill 53 |
| New Brunswick property tax allowance | 400 to 25,000 of combined taxable income, 300 to 28,000, 200 to 32,000, 100 to 35,000; indexed from 2028 | read, S.N.B. 2026 c. 26 |
| Federal LIF maximum | 3.92% (2026: 3.49%, now confirmed). `lifMaxShare` reproduces all 70 rows of both tables | read, OSFI |

## 2. Partly known

The planner uses the estimates in this section and in section 3 since V166, marked as needing checking; the help page "Estimated amounts for 2027" lists them.

| Figure | What we have | What is missing |
|---|---|---|
| Minimum tax exemption, federal | 186,157, the 2027 start of the fourth bracket | No page states it for 2027 |
| OAS and GIS, January to March | **Published 2026-12-29, in the planner since V188:** OAS 765.55 at 65 to 74 and the five GIS tables (`docs/sources/gis-tables-2027q1.json`) | Nothing |
| Canada Workers Benefit, Alberta and Quebec | Alberta's 2025 form raised by the federal index; Quebec's from its 2027 work premium thresholds | The 2027 forms |
| Medical expense floors (ON 3,002, AB 3,001, SK 2,806, NB 2,928, NL 2,517), and the low-income reductions of NB and NL | The earlier figure raised by the index rate | The 2027 forms (even the 2026 ones are not out) |
| Quebec drug insurance premium | 2026's maximum is 777.50 | 2027's depends on the rate set in July 2027 |
| LIF small-balance limits | Half of 76,700 is 38,350 (Nova Scotia prints it; Quebec's 40% is 30,680) | Printed 2027 amounts elsewhere |

## 3. Not published yet

- The CPP maximums for pensions that start in 2027, the survivor's flat amount included. Press figures (1,548.36) are 2026's raised by 2.7%, which is not how the maximum is set.
  Estimated: the flat amount 244.60 (238.17 x 1.027), the largest basic pension 1,490.42 (25% of 71,540 / 12, which is also Retraite Québec's figure).
- The provincial benefits that change in April or July: Ontario, BC, Alberta, Saskatchewan, Nova Scotia, Newfoundland and Labrador, PEI, and the rest of Manitoba's and New Brunswick's.
  Estimated from the province's 2027 index, because its 2026 index gives the July 2026 amounts from those of July 2025: the Ontario Child Benefit (149.74 a month, from
  27,429), the Ontario Sales Tax Credit (386; 29,657 and 37,071), Ontario's energy and property tax credit, Alberta's Child and Family Benefit, Saskatchewan's
  Low-Income Tax Credit (496 and 195, with the 5% of the law; its income limit does not follow the index and stays) and Newfoundland and Labrador's Seniors' Benefit
  (1,944 from 31,412). Not estimated: BC (its limits followed the province's 2.2% in 2026, but no 2027 rate is out, since the tax brackets are paused), and the rest.
- Eligible dividend credit rates and provincial minimum tax rates for 2027: no table and no announced change. Saskatchewan's home buyers' amount: not found.
- LIF tables for Alberta, New Brunswick and Newfoundland and Labrador. They should repeat 2026's: the bond yield is under their 6% floor.

## 4. Could not be opened

| Page | Needed for |
|---|---|
| **BC Financial Services Authority** (refuses automated readers) | BC's LIF rules; the row in section 6 is from search results |
| **Revenu Québec** (refuses) | Pension splitting before 65; what Quebec's minimum tax adds back; Schedule K for 2027 |
| **FCNB, New Brunswick** (web pages refuse; one PDF opened) | Nothing: Regulation 91-195 has the rules, read 2026-12-29 (`validation/2026-12-29-remaining-official-pages.md`) |
| FSRA, Ontario (browser check) | Nothing: Regulation 909 on ontario.ca has the rule |
| LégisQuébec (not on the allowed list) | How the QPP survivor's pension combines with one's own |
| data.ontario.ca (not on the list) | Ontario GAINS, which the planner does not have (up to 92 a month) |
| parl.ca (not on the list) | Whether Bill C-43 (Budget 2026) is law |
| ramq.gouv.qc.ca, www.quebec.ca (not on the list) | The drug premium's rate notice |
| PEI | No official page on LIFs was found |

## 5. What the planner had wrong for 2026

Found on the way and corrected in V165. The numbers are those of [canada-figures-to-check.md](canada-figures-to-check.md).

| # | Item | Planner before V165 | Official |
|---|---|---|---|
| 6 | Quebec family allowance above the threshold | One line down to 107,000 for any family size | 4% of income over the threshold, on the family's total. A couple with two children at 107,000 gets 4,272, not 2,442; with three, 7,340, not 3,663 |
| 1 | QPP survivor's pension maximum, a month | 803.54 under 65, 904.59 from 65 | Under 45 without children 719.50; 45 to 64 1,173.58; from 65 881.48 |
| 2 | QPP start age | 0.6% a month before 65 for everyone; latest 70 | 0.5% to 0.6% by the pension's size; rises to 72 (158.8%) |
| 3 | End of QPP contributions | Never | From the January after the 72nd birthday; optional from 65 |
| 4 | Quebec minimum tax | Not charged | 19% over 183,680 |
| 5 | Quebec drug premium | 2025's table scaled: about 40 to 57 too much an adult below the maximum | Exemptions 20,360 / 33,010 / 37,315 (one adult), 33,010 / 37,315 / 41,295 (two); 8.07% and 12.11%, or 4.05% and 6.06%; maximum 777.50 |
| 10 | British Columbia, 2027 to 2030 | Brackets and credits rise with inflation from the second year | Both frozen until 2031 |
| 16 | Saskatchewan Seniors Income Plan, spouse under 60 | Ends at 11,568 | 11,808 |
| 18 | Manitoba 55 PLUS, couples | Six more rows, 34.70 down to 13.00 a quarter | The table ends at 1,535.99 |
| 19 | Manitoba homeowners and renters credits | 1,500 and 575 | 1,600 and 625 for 2026 |
| 21, 22 | LIF maximum | The federal table at 3.49% in every province | Section 6 |

**Confirmed as built:** 7, 12, 13, 17, and most of 20. **Still open:** 9, 14 (two rates), 15 (the rate, ages and single parents), 23 (search results say Quebec
splits only from 65).

## 6. LIF rules by province

| Law | Yearly maximum | Earliest start | One-time unlock | Small balance |
|---|---|---|---|---|
| Federal | Bond yield table, 3.92% for 2027 | (not on the pages read) | 50% from 55 | 50% of the YMPE, from 55 |
| Quebec | **None from 55**; under 55, 6.75% of the balance less temporary income | Any age | Not needed | 40%, from 65 |
| Ontario | 6% table, or last year's earnings if more | The plan's earliest date, or 55 | 50% of money moved in | Under 40%, from 55 |
| Alberta | 6% table, or last year's gains if more | 50 | 50%, once, from 50 | Under 20% before 65, under 40% from 65 |
| Saskatchewan | **None** (a prescribed RRIF) | 55, or earlier by the plan | Not needed | 20% |
| Manitoba | Factor table (7.2% at 65), or last year's growth if more | Any age | 50% once from 55; **all of it from 65** | Under 40%, the balance first grown at 6% to 65 |
| Nova Scotia | The same factor table | The plan's earliest date, or 55 | 50% of money moved in, from 55 | Under 50%, from 55 |
| New Brunswick | 6% table; the regulation gives Ontario's ages, not one later (read 2026-12-29, not corrected yet) | 55 (search) | The lesser of 25% and three yearly maximums (FCNB, read) | Under 40%, the balance grown at 6% to 65 (worked out: it gives the 20,475 FCNB prints for age 60 in 2024) |
| Newfoundland and Labrador | 6% table, or last year's earnings if more | 55, or earlier by the plan | None found | Under 40% from that age; a LIRA under 10% at any age |
| British Columbia (BCFSA, read) | 6% table, or last year's return if more | 50 | None | Under 20% before 65, under 40% from 65 |
| PEI | Not found | | | |

Maximum by age on January 1, percent of the balance. The 6% table is `lifMaxShare(age, 0.06)`: it matches Newfoundland's and Alberta's printed tables, and New Brunswick's too, by the age on January 1 (Regulation 91-195, read 2026-12-29; the planner still reads it one age later).

| Age | 55 | 60 | 65 | 70 | 75 | 80 | 85 |
|---|---|---|---|---|---|---|---|
| Federal, 2027 | 5.4205 | 5.7465 | 6.2494 | 7.0785 | 8.6065 | 11.8168 | 21.5668 |
| 6% table | 6.5070 | 6.8537 | 7.3799 | 8.2250 | 9.7135 | 12.8177 | 22.3959 |
| Manitoba, Nova Scotia | 6.4 | 6.7 | 7.2 | 7.9 | 9.1 | 11.5 | 16.0 |

The Manitoba and Nova Scotia factor for every age: under 55 .061; from 55: .064 .065 .065 .066 .067 .067 .068 .069 .070 .071 .072 .073 .074 .076 .077 .079 .081 .083
.085 .088 .091 .094 .098 .103 .108 .115 .121 .129 .138 .148 .160 .173 .189; from 88 .200. In every law with a maximum, the RRIF minimum is paid when it is higher.

## 7. Proposed, not to be used yet

Federal Budget 2026 (Bill C-43 and other measures; whether it is law was not confirmed): a refundable caregiver credit, a larger workers benefit, a one-time
groceries benefit supplement and a May 15 filing date. The merged "RRSP for life" is a consultation only. No change to brackets, the minimum tax, pension
splitting, the TFSA or the RESP was found in its tax annex.

## 8. Sources

- CRA: [indexation](https://www.canada.ca/en/revenue-agency/services/tax/individuals/frequently-asked-questions-individuals/adjustment-personal-income-tax-benefit-amounts.html),
  [limits](https://www.canada.ca/en/revenue-agency/services/tax/registered-plans-administrators/pspa/mp-rrsp-dpsp-tfsa-limits-ympe.html),
  [T4127](https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html)
  (the address in the branch's comments returns 404)
- [OAS payments](https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/payments.html);
  [OSFI's LIF tables](https://www.osfi-bsif.gc.ca/en/supervision/pensions/administering-pension-plans/guidance-topic/life-income-funds-restricted-life-income-funds-variable-benefits-accounts)
- Quebec: [Finance Québec 2027](https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2027.pdf),
  [Bulletin 2026-9](https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/Bulletins/EN/BULEN_2026-9.pdf) (drug premium),
  Retraite Québec's [key data](https://www.retraitequebec.gouv.qc.ca/en/benefits-amounts-key-data),
  [family allowance table](https://www.retraitequebec.gouv.qc.ca/en/citizens/children/amounts-family-allowance-payments-based-family-income) and
  [LIF page](https://www.retraitequebec.gouv.qc.ca/en/professionals-employers/professionals-involved-pension-plans/liras-lifs/characteristics-lif)
- Ontario: [Regulation 909](https://www.ontario.ca/laws/regulation/900909), Schedule 1.1. Alberta: Interpretive Guideline 18 and "Accessing Pension Funds" (January 2026), open.alberta.ca.
  Saskatchewan: "Unlocking Pension Money" (December 2025), fcaa.gov.sk.ca
- Manitoba: [2026 budget bulletin](https://www.gov.mb.ca/finance/taxation/pubs/bulletins/2026budget.pdf), [LIF table](https://www.gov.mb.ca/pension/industry/tables.html), M.R. 65/90.
  Nova Scotia: [Pension Benefits Regulations](https://novascotia.ca/just/regulations/regs/pbpensionregs.htm) and the 2027 LIF calculator
- New Brunswick: S.N.B. 2026 c. 26 (www2.gnb.ca), FCNB's 2026 LIF table. Newfoundland and Labrador: pension Directives 4 and 5, gov.nl.ca
