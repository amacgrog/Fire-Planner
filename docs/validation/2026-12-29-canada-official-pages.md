# Canada: the blocked pages, read in the owner's browser (2026-12-29, Canada V191)

The Canadian rows of `blocked-pages.md`, opened in the owner's Chrome. **The four corrections were made in V192**; the column "The planner" describes V191. Read by an AI session; no tax or pension professional has checked it.
Several addresses on the list were wrong or out of date, not refused: the ones below are those that opened.

**Result: four rules needed a correction, ten questions are settled as the planner has them, and the rest stay on the list.**

## Corrected in V192

| # | What | What the source says | The planner (V191) | Source |
|---|---|---|---|---|
| 1 | QPP survivor's pension with one's own QPP pension | See "The Quebec rule" below | the CPP's rule (`cppWithSurvivor`); up to about $4,000 a year either way (`2026-12-29-canada-pensions-check.md`, finding 1) | Act respecting the Québec Pension Plan, sections 116.6, 120, 120.1, 133 to 137.2, up to date to 2026-10-15: https://www.legisquebec.gouv.qc.ca/en/document/cs/r-9 |
| 2 | Quebec credits passed to the spouse | A negative line 430 can be passed on whole to the spouse of December 31. Both must file a return. With a split income deduction (line 295), form TP-766.3.4-V decides. If the year's tuition is passed to a parent, the negative amount is reduced by 14% of it. The page does not name the basic amount; it excludes no credit. The minimum tax form's work chart 8 shows that line 425, with the dividend credit (line 415), is part of the negative amount | not built; worth up to about $2,650 a year | [Line 431](https://www.revenuquebec.ca/en/citizens/income-tax-return/completing-your-income-tax-return/how-to-complete-your-income-tax-return/line-by-line-help/400-to-447-income-tax-and-contributions/line-431/) (2025 return) |
| 3 | Ontario health premium | Section 24 fixes every step and amount in dollars, and section 23 (1), the list of what is indexed, does not name it | `ontarioHealthPremium` multiplies each of them by the price factor | [Taxation Act, 2007](https://www.ontario.ca/laws/statute/07t11), sections 23 and 24 |
| 4 | Prince Edward Island, low-income reduction | Threshold 23,000 for 2026 | 22,650. The amount for age 65 (250) is not on the page | [Provincial Personal Income Tax](https://www.princeedwardisland.ca/en/information/finance-and-affordability/provincial-personal-income-tax) (2026-06-22) |

### The Quebec rule

`a` is the deceased's base pension (section 137), `b` the fixed part, `c` the largest base pension of the year, `d` one's own base pension as paid.

- **Under 65 (section 136):** the smaller of `37.5% × a + b` and `b + (c − d)`, less a disability pension in the second.
- **From 65 (section 136.1):** the smaller of `c − d` and the larger of `37.5% × a` and `60% × a − 40% × d`.
- Both: plus half of each of the two additional parts (sections 137.1 and 137.2), with nothing taken off. Never below zero.
- **`c` follows the survivor's own start age.** It is adjusted by section 120.1 with the ratio taken as one: 0.6% a month less for a start before 65 (0.5% plus 0.1%), 0.7% a month more after 65, up to 84 months. This was the
  open detail, and it is the reading that finding 1 of the pensions check was sized with.
- **`d`** is the base part only, after the same early or late adjustment (with the person's own ratio) and indexed; a split of pensions and the supplement for work after the start are left out of it.

## Settled: the planner is right

| What | The source | The planner |
|---|---|---|
| Ontario brackets at $150,000 and $220,000 | Section 23 (1) indexes the amounts of paragraphs 1 to 3 of section 6 (1) "except for the amount of $150,000", and leaves out paragraphs 4 and 5 | fixed since V191 |
| GIS: contributions and the work exemption | Old Age Security Act, section 2, "income": CPP / QPP and EI contributions come off the pay first; then $5,000 and half of the next $5,000. QPIP premiums are not named | the same order; QPIP is not taken off |
| GIS with a partial OAS pension | Section 12 (5): the supplement is raised by the full pension less one's own, then reduced by half of the income. With under 10 years in Canada the sum is multiplied by years / 10; the planner was not checked on that | the missing part is added (`gisWithShort`) |
| Ontario LIF maximum | FSRA's table PE0196INF, by the age reached **during** the year: 7.37988% at 66, 9.71347% at 76. It holds for every year in which long bonds yield 6% or less | 7.3799% and 9.7135% at 65 and 75 **on January 1**: the same people |
| BC LIF maximum | [BCFSA](https://www.bcfsa.ca/public-resources/pensions/lif-maximum-annual-withdrawal): 7.38% at 65, 9.71% at 75 | equal |
| Alberta LIF maximum | [Interpretive Guideline 18](https://open.alberta.ca/dataset/623fa691-3296-4bf4-ae01-ebd3cd657f99/resource/f3497e09-0666-4975-851a-2d1c8c716637/download/ig-18-life-income-funds-lifs.pdf), page 11, by age on January 1: 7.38% at 65, 9.71% at 75. The table is for 2016 | equal |
| Nova Scotia LIF factors | [Pension Benefits Regulations](https://novascotia.ca/just/regulations/regs/pbpensionregs.htm), Schedule 5, by age at the end of the previous year, 6% column: 0.072 at 65, 0.091 at 75. "Under 55" is one row, 0.061 | equal at 65 and 75 |
| Quebec minimum tax: rate and exemption for 2026 | Form TP-776.42-V (2026-10), lines 23 and 25: 183,680 and 19% | equal |
| Quebec minimum tax: gains, dividends, credits, carryover | Gains in full, dividends at the amount received, non-refundable credits at 50% (gifts at 80%), seven years | the same, gifts apart |
| Quebec minimum tax: credits a spouse passes on | Work chart 8: at 50% (gifts at 80%) | not passed on in V191; at 50% since V192 |

The Old Age Security Act was read in two places: section 12 on laws-lois.justice.gc.ca (current to 2026-12-07, last amended 2025-10-01), section 2 in Justice Canada's own copy,
`eng/acts/O-9.xml` of github.com/justicecanada/laws-lois-xml (dated 2025-10-14, so after that last amendment).

**What Quebec's minimum tax adds back** (work chart 4), and the planner leaves out: half of the deduction for workers (line 201), of the deductions for additional QPP / CPP contributions and for a self-employed person's QPP and
QPIP, of employment and moving expenses, and of interest and fees paid to earn investment income. The planner leaves out the federal equivalent too (`amt.js`). Not sized here.

## Partly answered

- **Quebec drug insurance premium.** RAMQ's rate is up to $789 from July 2026 to June 2027 ([rates in effect](https://www.ramq.gouv.qc.ca/en/citizens/prescription-drug-insurance/rates-effect)); a search excerpt gives $766 for the year
  before. The planner's 777.50 is their average. Revenu Québec's line 447 still shows only 2025: $755. Whether the maximum of a tax year is that average was not confirmed.
- **Ontario tax reduction, amount per child.** Indexed (sections 20 (5) and 23 (1)), each year from the unrounded amount, so 2025's rounded 544 raised by the index can be a dollar off. The 2026 amount was not found.
- **New Brunswick's LIF maximum.** Its web page refuses Chrome as well ("Access denied"). A search excerpt of its 2026 table gives 6.23197% at 50, Ontario's figure for 50 reached in the year.

## Facts for later

- **BC renter's tax credit, 2026** (not in the planner): $400, less 2% of adjusted family income over $66,189, nothing from $86,189. At least six months of rent in the year.
  ([Province](https://www2.gov.bc.ca/gov/content/taxes/income-taxes/personal/credits/renters-tax-credit))
- **Ontario GAINS, July 2026 to June 2027** (not in the planner): up to $92 a month a person, tax-free, with OAS and GIS; private income up to $4,416 (single) or $8,832 (couple).
  ([Ontario](https://www.ontario.ca/page/guaranteed-annual-income-system-payments-seniors))
- **Bill C-43 (Budget 2026) is not law:** second reading passed on 2026-12-07, now in committee in the House. ([LEGISinfo](https://www.parl.ca/legisinfo/en/bill/45-1/c-43))
