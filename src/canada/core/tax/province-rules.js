// PROVINCE_RULES: one data row per province, the 2027 changes, and the current province lookup

import { tableYearFor } from './year-tables.js';

  // load-time: a literal data table (uses the global Infinity); reads nothing else
  // 2026 provincial rules for all 10 provinces (no territories), one data row each
  // and one evaluator, `provincialTaxCA`. The block between the `PROVINCE_RULES:begin`
  // and `end` comments is pure literals so `scripts/gen-province-rules.js` can read it
  // and write docs/province-tax-rules.md (the review artifact; `npm test` fails if it
  // is stale). Every family is explicit per row: `creditRate` (the lowest bracket rate,
  // the rate every non-refundable credit is worth), `brackets` (cap, rate), `bpa`
  // (amount, optional high-income phase-down to a floor), `age` (amount, income
  // threshold, 15% reduction rate, optional supplement that is not reduced), `pension`
  // (maximum), `pooled` (Quebec age, retirement-income and living-alone amounts,
  // reduced together by family income), `payroll` (the employee pension contribution
  // rate, CPP or QPP, and Quebec QPIP premium), `dividend` (eligible-dividend credit as a share of the grossed-up
  // dividend), Ontario's `surtax` and `healthPremium`. `indexing` has one boolean per
  // family; a true flag scales that family by `taxIndexFactor`, from the year after `pausedTo` (null: from the start). `verified` records, per
  // family, whether the figure was read on a primary page or only on a secondary one.
  // `creditTopUp`: Alberta's supplemental tax credit, a further 2% on credit amounts over the first bracket (CRA T4032-AB, January 2026,
  // step 19 of its second example, read 2026-12-26); indexed with the brackets.
  // Credits are subtracted from the tax at `creditRate`, floored at zero, never taken
  // off income as deductions. Quebec's mechanisms are the `pooled` and `payroll` fields and the federal abatement.
  // `familyBenefit`: Manitoba's family tax benefit, a credit amount less 9% of net income (Schedule MB428-A 2025, read 2026-12-29).
  // PLACEHOLDER 9 (docs/canada-figures-to-check.md): every row's 2026 medical floor, and New Brunswick's low-income reduction, is the 2025 form's raised by the index rate. The
  // `verified` entries describe the family, not that figure.
  // PROVINCE_RULES:begin
  export const PROVINCE_RULES = {
    on: {
      name: 'Ontario',
      source: 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html',
      amountsSource: 'https://www.taxtips.ca/nrcredits/tax-credits-2026.htm',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.0505,
      creditTopUp: null,
      brackets: [[53891, 0.0505], [107785, 0.0915], [150000, 0.1116], [220000, 0.1216], [Infinity, 0.1316]],
      bpa: { amount: 12989, phase: null },
      age: { amount: 6342, threshold: 47210, rate: 0.15, supplement: 0 },
      pension: { amount: 1796 },
      spouse: { amount: 11029, threshold: 1103 },
      childAmount: null,
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: null,
      medical: { threshold: 2940, familyIncome: false },
      careAtHome: { age: 70, rate: 0.25, maxExpenses: 6000, startIncome: 35000, reductionRate: 0.05 },
      lowIncomeReduction: { kind: "perReturn", basic: 300, spouse: 0, dependant: 0, child: 554, age: 0, multiplier: 2, rate: 0, base: 0, baseWithDependants: null, eligibility: null, ageTaxCredit: null },
      familyBenefit: null,
      healthContributions: null,
      probate: { steps: [[50000, 0]], base: 0, bands: [[50000, 15]] },
      dividend: { eligible: 0.1 },
      surtax: { first: 5818, firstRate: 0.2, second: 7446, secondRate: 0.36 },
      healthPremium: true,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: true, surtaxIndexed: true, pausedTo: null, capsFixedFrom: 150000 },
      notes: 'Surtax: 20% of Ontario tax over $5,818 plus 36% of Ontario tax over $7,446 (both apply above the second threshold, a 56% surtax on the top slice), computed on the tax after non-refundable credits and before the dividend tax credit (the order on CRA form ON428). Until 7K the code used 16% for the second tier, a bug. The Ontario Health Premium (up to $900) is based on taxable income. The Ontario tax reduction for low incomes is in the reduction row (7N N6). Medical and dividend families (read 2026-11-16): the 2025 ON428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5006-c/5006-c-25e.pdf), line 40, medical floor the lesser of 3% of net income and $2,885 for 2025, and Worksheet ON428 (5006-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. 2026: 2,885 x 1.019 = 2,940.',
    },
    bc: {
      name: 'British Columbia',
      source: 'https://www2.gov.bc.ca/gov/content/taxes/income-taxes/personal/tax-rates',
      amountsSource: 'https://www.taxtips.ca/nrcredits/tax-credits-2026.htm',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.056,
      creditTopUp: null,
      brackets: [[50363, 0.056], [100728, 0.077], [115648, 0.105], [140430, 0.1229], [190405, 0.147], [265545, 0.168], [Infinity, 0.205]],
      bpa: { amount: 13216, phase: null },
      age: { amount: 5927, threshold: 44119, rate: 0.15, supplement: 0 },
      pension: { amount: 1000 },
      spouse: { amount: 11317, threshold: 1132 },
      childAmount: null,
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: null,
      medical: { threshold: 2748, familyIncome: false },
      careAtHome: null,
      lowIncomeReduction: { kind: "income", basic: 690, spouse: 0, dependant: 0, child: 0, age: 0, multiplier: 1, rate: 0.0356, base: 25570, baseWithDependants: null, eligibility: null, ageTaxCredit: null },
      familyBenefit: null,
      healthContributions: null,
      probate: { steps: [[25000, 0]], base: 0, bands: [[25000, 6], [50000, 14]] },
      dividend: { eligible: 0.12 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: false, surtaxIndexed: false, pausedTo: 2030, capsFixedFrom: Infinity },
      notes: 'The lowest rate is 5.60% for 2026 (BC Ministry of Finance); the CRA payroll guide used 5.06% until June and a prorated 6.14% from July (T4032-BC, July 2026, read 2026-12-26). The same guide: the basic tax reduction is $690 for 2026, not the $575 of January. No Medical Services Plan premium since 2020. Medical and dividend families (read 2026-11-16): the 2025 BC428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5010-c/5010-c-25e.pdf), line 50, medical floor the lesser of 3% of net income and $2,689 for 2025, and Worksheet BC428 (5010-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. 2026: 2,689 x 1.022 = 2,748.',
    },
    ab: {
      name: 'Alberta',
      source: 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html',
      amountsSource: 'https://www.taxtips.ca/nrcredits/tax-credits-2026.htm',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.08,
      creditTopUp: { over: 61200, rate: 0.02 },
      brackets: [[61200, 0.08], [154259, 0.1], [185111, 0.12], [246813, 0.13], [370220, 0.14], [Infinity, 0.15]],
      bpa: { amount: 22769, phase: null },
      age: { amount: 6345, threshold: 47234, rate: 0.15, supplement: 0 },
      pension: { amount: 1753 },
      spouse: { amount: 22769, threshold: 0 },
      childAmount: null,
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: null,
      medical: { threshold: 2942, familyIncome: false },
      careAtHome: null,
      lowIncomeReduction: null,
      familyBenefit: null,
      healthContributions: null,
      probate: { steps: [[10000, 35], [25000, 135], [125000, 275], [250000, 400]], base: 525, bands: [] },
      dividend: { eligible: 0.0812 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: true, surtaxIndexed: false, pausedTo: null, capsFixedFrom: Infinity },
      notes: ' Medical and dividend families (read 2026-11-16): the 2025 AB428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5009-c/5009-c-25e.pdf), line 48, medical floor the lesser of 3% of net income and $2,884 for 2025, and Worksheet AB428 (5009-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. 2026: 2,884 x 1.020 = 2,942.',
    },
    sk: {
      name: 'Saskatchewan',
      source: 'https://www.saskatchewan.ca/residents/taxes-and-investments/personal-income-tax/2026-personal-income-tax-structure',
      amountsSource: 'https://www.saskatchewan.ca/residents/taxes-and-investments/personal-income-tax/2026-personal-income-tax-structure',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.105,
      creditTopUp: null,
      brackets: [[54532, 0.105], [155805, 0.125], [Infinity, 0.145]],
      bpa: { amount: 20381, phase: null },
      age: { amount: 5901, threshold: 43927, rate: 0.15, supplement: 2569 },
      pension: { amount: 1000 },
      spouse: { amount: 20381, threshold: 2038 },
      childAmount: { amount: 8358, maxAge: 17 },
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: { amount: 15000 },
      medical: { threshold: 2735, familyIncome: false },
      careAtHome: null,
      lowIncomeReduction: null,
      familyBenefit: null,
      healthContributions: null,
      probate: { steps: [], base: 0, bands: [[0, 7]] },
      dividend: { eligible: 0.11 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: false, surtaxIndexed: false, pausedTo: null, capsFixedFrom: Infinity },
      notes: 'The senior supplement ($2,569, age 65+, claimable even when the age amount is nil) is added to the age amount and is not reduced by income. Saskatchewan raises its personal amounts by a further $500 a year by statute; modeled as ordinary indexing only. Medical and dividend families (read 2026-11-16): the 2025 SK428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5008-c/5008-c-25e.pdf), the medical expense lines, medical floor the lesser of 3% of net income and $2,681 for 2025, and Worksheet SK428 (5008-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. 2026: $2,735, as the Government of Saskatchewan 2026 Personal Income Tax Structure page states (the row had $2,736 until V1).',
    },
    mb: {
      name: 'Manitoba',
      source: 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html',
      amountsSource: 'https://www.taxtips.ca/nrcredits/tax-credits-2026.htm',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.108,
      creditTopUp: null,
      brackets: [[47000, 0.108], [100000, 0.1275], [Infinity, 0.174]],
      bpa: { amount: 15780, phase: { start: 200000, end: 400000, floor: 0 } },
      age: { amount: 3728, threshold: 27749, rate: 0.15, supplement: 0 },
      pension: { amount: 1000 },
      spouse: { amount: 9134, threshold: 0 },
      childAmount: null,
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: null,
      medical: { threshold: 1728, familyIncome: false },
      careAtHome: null,
      lowIncomeReduction: null,
      familyBenefit: { amount: 2065, child: 2752, rate: 0.09 },
      healthContributions: null,
      probate: { steps: [], base: 0, bands: [] },
      dividend: { eligible: 0.08 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: false, bpaIndexed: false, ageAmountIndexed: false, pensionAmountIndexed: false, surtaxIndexed: false, pausedTo: null, capsFixedFrom: Infinity },
      notes: 'The basic personal amount is $15,780 up to $200,000 of net income, reduced proportionally to nil at $400,000 (amount x (400,000 - income) / 200,000 between); it, the phase-down range and the brackets are frozen, not indexed (CRA T4127). The age amount is also unindexed for 2026 per TaxTips (factor 1.000, secondary). Medical and dividend families (read 2026-11-16): the 2025 MB428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5007-c/5007-c-25e.pdf), the medical expense lines, medical floor the lesser of 3% of net income and $1,728 for 2025, and Worksheet MB428 (5007-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. Manitoba does not index it: $1,728 for 2026. The family tax benefit (Schedule MB428-A, 2025) is a credit amount, not indexed: 2,065 for the person, a claimed spouse or eligible dependant, and age 65, and 2,752 for a child when no spouse is claimed, less 9% of net income.',
    },
    qc: {
      name: 'Quebec',
      source: 'https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2026.pdf',
      amountsSource: 'https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2026.pdf',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.14,
      creditTopUp: null,
      brackets: [[54345, 0.14], [108680, 0.19], [132245, 0.24], [Infinity, 0.2575]],
      bpa: { amount: 18952, phase: null },
      age: null,
      pension: null,
      spouse: null,
      childAmount: null,
      pooled: { ageAmount: 3986, retirementAmount: 3541, retirementMultiplier: 1.25, livingAlone: 2172, reductionThreshold: 42955, reductionRate: 0.1875 },
      payroll: { pensionRate: 0.063, eiRate: 0.013, premium: { rate: 0.0043, max: 103000 } },
      homeBuyer: { amount: 10000 },
      medical: { threshold: null, familyIncome: true },
      careAtHome: null,
      lowIncomeReduction: null,
      familyBenefit: null,
      healthContributions: { hsf: { t1: 18500, t2: 64355, rate: 0.01, cap1: 150, cap2: 1000 }, ramq: { max: 777.5, step: 5000, couple: { exempt: 33010, childOne: 4305, childMore: 8285, low: 0.0405, high: 0.0606 }, single: { exempt: 20360, childOne: 12650, childMore: 16955, low: 0.0807, high: 0.1211 } } },
      probate: { steps: [], base: 0, bands: [] },
      dividend: { eligible: 0.117 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: true, surtaxIndexed: false, pausedTo: null, capsFixedFrom: Infinity },
      notes: 'Quebec files its own provincial return and residents get a 16.5% federal abatement (applied after the federal credits). Its age ($3,986), retirement-income ($3,541) and living-alone ($2,172) amounts are one pool, reduced by 18.75% of family income over $42,955 (Revenu Quebec form TP-1015.3-V 2026, Work Chart 2, and the Finance Quebec parameters PDF); the retirement-income amount is the lesser of $3,541 and 1.25 times the qualifying retirement income (pension and RRIF income, not CPP, QPP or OAS); for a couple the two spouses amounts are added and reduced once, by 18.75% of their combined net income over $42,955; every amount is indexed (Quebec uses its own CPI factor, 2.05% for 2026; the planner applies its plan inflation). Contributions: QPP 6.30% (basic plus first additional) on earnings from $3,500 to $74,600 and a 4% second tier to $85,000; QPIP 0.430% up to $103,000, a separate ceiling (relayed from a review citing the Act respecting the Quebec Pension Plan, CQLR c. R-9, ss. 44 to 44.3 and 50, and the Act respecting parental insurance, CQLR c. A-29.011, s. 6, which leaves the rate to a regulation; not read on a primary page: backlog). Not modeled: a spouse unused-amount transfer beyond the pooled split (each spouse takes a share of the reduced pool in proportion to their own amounts), the additional amount for a person living alone in a single-parent family (it needs a child 18 or over in post-secondary studies and no Family Allowance), the solidarity credit and work premium (paid benefits, 7L). Modeled since 7N: the Health Services Fund contribution (Revenu Quebec Schedule F: 1% of income other than employment income and OAS over 18,500, to 150 at 33,500, flat to 64,355, then 1% to a 1,000 maximum) and the RAMQ drug insurance premium of every retired adult (Schedule K table, 2026 maximum 777.48, scaled from the 2025 table; a working partner is assumed to be on a group plan; the premium is also a medical expense). Dividend family (read 2026-11-16): Revenu Quebec, line 415, the credit is 16.146% of the actual eligible dividend, which is 11.7% of the dividend grossed up by 38%. Probate: quebec.ca, Probating the will (updated 2026-04-16): a notarial will is an authentic act and needs no probate (the planner assumes one).',
    },
    nb: {
      name: 'New Brunswick',
      source: 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html',
      amountsSource: 'https://www.taxtips.ca/nrcredits/tax-credits-2026.htm',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.094,
      creditTopUp: null,
      brackets: [[52333, 0.094], [104666, 0.14], [193861, 0.16], [Infinity, 0.195]],
      bpa: { amount: 13664, phase: null },
      age: { amount: 6158, threshold: 45844, rate: 0.15, supplement: 0 },
      pension: { amount: 1000 },
      spouse: { amount: 10709, threshold: 1072 },
      childAmount: null,
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: null,
      medical: { threshold: 2854, familyIncome: false },
      careAtHome: null,
      lowIncomeReduction: { kind: "family", basic: 818, spouse: 818, dependant: 818, child: 0, age: 0, multiplier: 1, rate: 0.03, base: 22358, baseWithDependants: null, eligibility: { singleBelow: 49626, familyBelow: 76895 }, ageTaxCredit: null },
      familyBenefit: null,
      healthContributions: null,
      probate: { steps: [[20000, 200]], base: 200, bands: [[20000, 5], [100000, 15]] },
      dividend: { eligible: 0.14 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: false, surtaxIndexed: false, pausedTo: null, capsFixedFrom: Infinity },
      notes: ' Medical and dividend families (read 2026-11-16): the 2025 NB428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5004-c/5004-c-25e.pdf), the medical expense lines, medical floor the lesser of 3% of net income and $2,798 for 2025, and Worksheet NB428 (5004-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. 2026: 2,798 x 1.020 = 2,854. Low-income reduction for 2026: the 2025 form (802, 21,920, 48,653 and 75,387) x 1.020, the same index rate, until the 2026 form is out.',
    },
    ns: {
      name: 'Nova Scotia',
      source: 'https://www.novascotia.ca/personal-income-tax-rates-and-indexation',
      amountsSource: 'https://www.novascotia.ca/personal-income-tax-rates-and-indexation',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.0879,
      creditTopUp: null,
      brackets: [[30995, 0.0879], [61991, 0.1495], [97417, 0.1667], [157124, 0.175], [Infinity, 0.21]],
      bpa: { amount: 11932, phase: null },
      age: { amount: 5826, threshold: 30828, rate: 0.15, supplement: 0 },
      pension: { amount: 1173 },
      spouse: { amount: 11932, threshold: 888 },
      childAmount: null,
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: null,
      medical: { threshold: 1637, familyIncome: false },
      careAtHome: null,
      lowIncomeReduction: { kind: "family", basic: 300, spouse: 300, dependant: 300, child: 165, age: 0, multiplier: 1, rate: 0.05, base: 15000, baseWithDependants: null, eligibility: null, ageTaxCredit: { amount: 1000, incomeBelow: 24000, age: 65 } },
      familyBenefit: null,
      healthContributions: null,
      probate: { steps: [[10000, 85.6], [25000, 215.2], [50000, 358.15], [100000, 1002.65]], base: 1002.65, bands: [[100000, 16.95]] },
      dividend: { eligible: 0.0885 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: true, surtaxIndexed: false, pausedTo: null, capsFixedFrom: Infinity },
      notes: 'The old income-tested reduction of the basic personal amount no longer applies in 2026 (CRA T4127: the maximum is available at every income). Medical and dividend families (read 2026-11-16): the 2025 NS428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5003-c/5003-c-25e.pdf), the medical expense lines, medical floor the lesser of 3% of net income and $1,637 for 2025, and Worksheet NS428 (5003-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. The floor stayed $1,637 through the 3.1% indexation of 2025, so it is not indexed: $1,637 for 2026.',
    },
    pe: {
      name: 'Prince Edward Island',
      source: 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html',
      amountsSource: 'https://www.taxtips.ca/nrcredits/tax-credits-2026.htm',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.095,
      creditTopUp: null,
      brackets: [[33928, 0.095], [65820, 0.1347], [106890, 0.166], [142520, 0.1762], [200000, 0.19], [Infinity, 0.2]],
      bpa: { amount: 15000, phase: null },
      age: { amount: 6510, threshold: 36600, rate: 0.15, supplement: 0 },
      pension: { amount: 1000 },
      spouse: { amount: 12740, threshold: 1274 },
      childAmount: null,
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: null,
      medical: { threshold: 1678, familyIncome: false },
      careAtHome: null,
      lowIncomeReduction: { kind: "family", basic: 350, spouse: 350, dependant: 350, child: 300, age: 250, multiplier: 1, rate: 0.05, base: 23000, baseWithDependants: null, eligibility: null, ageTaxCredit: null },
      familyBenefit: null,
      healthContributions: null,
      probate: { steps: [[10000, 50], [25000, 100], [50000, 200], [100000, 400]], base: 400, bands: [[100000, 4]] },
      dividend: { eligible: 0.105 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: false, surtaxIndexed: false, pausedTo: null, capsFixedFrom: Infinity },
      notes: 'The fourth threshold is $142,520 (CRA T4127 and PEI Finance; the code had $142,250). The 20% bracket over $200,000 applies from 2026 (CRA T4032-PE, July 2026, read 2026-12-26; it withholds a prorated 21% from July). CRA says no statutory indexing applies for 2026 (the budget raised thresholds by hand); modeled as indexed as a planning assumption. Medical and dividend families (read 2026-11-16): the 2025 PE428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5002-c/5002-c-25e.pdf), the medical expense lines, medical floor the lesser of 3% of net income and $1,678 for 2025, and Worksheet PE428 (5002-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. No indexing applies to Prince Edward Island (T4127): $1,678 for 2026. Probate: Probate Act, R.S.P.E.I. c. P-21, s. 119.1(4) (office consolidation current to 2026-03-30): $50 to $10,000, $100 to $25,000, $200 to $50,000, $400 to $100,000, then $400 plus $4 per $1,000 or part. Low-income reduction: $23,000 for 2026 (princeedwardisland.ca, Provincial Personal Income Tax, dated 2026-06-22, read 2026-12-29).',
    },
    nl: {
      name: 'Newfoundland and Labrador',
      source: 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html',
      amountsSource: 'https://www.taxtips.ca/nrcredits/tax-credits-2026.htm',
      asOf: '2026',
      retrieved: '2026-10-05',
      verified: { probate: 'primary', healthContributions: 'primary', lowIncome: 'primary', medical: 'primary', spouse: 'primary', brackets: 'primary', bpa: 'primary', age: 'primary', pension: 'primary', dividend: 'primary' },
      creditRate: 0.087,
      creditTopUp: null,
      brackets: [[44678, 0.087], [89354, 0.145], [159528, 0.158], [223340, 0.178], [285319, 0.198], [570638, 0.208], [1141275, 0.213], [Infinity, 0.218]],
      bpa: { amount: 13094, phase: null },
      age: { amount: 7142, threshold: 39138, rate: 0.15, supplement: 0 },
      pension: { amount: 1000 },
      spouse: { amount: 9142, threshold: 915 },
      childAmount: null,
      pooled: null,
      payroll: { pensionRate: 0.0595, eiRate: 0.0163, premium: null },
      homeBuyer: null,
      medical: { threshold: 2437, familyIncome: false },
      careAtHome: null,
      lowIncomeReduction: { kind: "family", basic: 842, spouse: 563, dependant: 563, child: 0, age: 0, multiplier: 1, rate: 0.16, base: 24191, baseWithDependants: 40905, eligibility: null, ageTaxCredit: null },
      familyBenefit: null,
      healthContributions: null,
      probate: { steps: [[1000, 60]], base: 60, bands: [[1000, 6]] },
      dividend: { eligible: 0.063 },
      surtax: null,
      healthPremium: false,
      indexing: { bracketsIndexed: true, bpaIndexed: true, ageAmountIndexed: true, pensionAmountIndexed: false, surtaxIndexed: false, pausedTo: null, capsFixedFrom: Infinity },
      notes: 'Basic personal amount: $13,094 for the whole of 2026 (CRA T4032-NL, July 2026, read 2026-12-26: raised from $11,188 on April 29; payroll withholds on a prorated $15,000 from July). The planner indexes $13,094 forward. Medical and dividend families (read 2026-11-16): the 2025 NL428 (https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/5001-c/5001-c-25e.pdf), the medical expense lines, medical floor the lesser of 3% of net income and $2,410 for 2025, and Worksheet NL428 (5001-D), line 61520, the eligible dividend credit; the 2026 floor is the 2025 one raised by the 2026 index rate in CRA T4127 (122nd edition) Table 8.2. 2026: 2,410 x 1.011 = 2,437. Low-income reduction 2026: 842, and 563 for a spouse or eligible dependant (Newfoundland and Labrador Regulation 18/26, read 2026-12-29; 997 and 557 in 2025). Its income limits are estimated: the 2025 ones (23,928 and 40,460) raised by the 2026 index rate, 1.1 percent, as the Income Tax Act, 2000, s. 21.1, indexes them.',
    },
  };
  // PROVINCE_RULES:end

  // load-time: a literal data table (uses the global Infinity); reads nothing else
  // The fields that change for tax year 2027, per province; every other field keeps its 2026 value. CRA T4127, 124th edition (January
  // 2027), Tables 8.1 and 8.2, and the 2027 TD1 forms, read 2026-12-23, except where a row names its own source; a figure that
  // `estimated` names (text, for the help and the generated docs) is not published: it is the 2026 one raised by the province's published index rate. Dividend credit rates, probate fees and the home
  // buyers amounts were not re-read for 2027. Pure literals (scripts/gen-province-rules.js reads this block too).
  // T4127: https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/payroll-deductions-t4127-payroll-deductions-formulas/t4127-jan-124th-edition-effective-january-1-2027/t4127-jan-payroll-deductions-formulas-computer-programs.html
  // PROVINCE_CHANGES_2027:begin
  export const PROVINCE_CHANGES_2027 = {
    on: {
      brackets: [[55023, 0.0505], [110049, 0.0915], [150000, 0.1116], [220000, 0.1216], [Infinity, 0.1316]],
      bpa: { amount: 13261, phase: null },
      age: { amount: 6475, threshold: 48202, rate: 0.15, supplement: 0 },
      pension: { amount: 1834 },
      spouse: { amount: 11261, threshold: 1126 },
      medical: { threshold: 3002, familyIncome: false },
      lowIncomeReduction: { kind: "perReturn", basic: 306, spouse: 0, dependant: 0, child: 566, age: 0, multiplier: 2, rate: 0, base: 0, baseWithDependants: null, eligibility: null, ageTaxCredit: null },
      surtax: { first: 5940, firstRate: 0.2, second: 7603, secondRate: 0.36 },
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      estimated: 'the medical expense floor',
      notes: 'Estimated, needs checking: the medical floor, 2,940 x 1.021 (the T4127 index rate); the 2027 form is not out.',
    },
    bc: {
      lowIncomeReduction: { kind: "income", basic: 690, spouse: 0, dependant: 0, child: 0, age: 0, multiplier: 1, rate: 0.0356, base: 25570, baseWithDependants: null, eligibility: null, ageTaxCredit: null },
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      notes: 'British Columbia does not index its brackets and amounts from 2027 to 2030: the planner holds them still through 2030 and raises them with inflation from 2031 (BC Ministry of Finance, read 2026-12-26). The tax reduction is $690 less 3.56% of net income over $25,570.',
    },
    ab: {
      creditTopUp: { over: 62424, rate: 0.02 },
      brackets: [[62424, 0.08], [157344, 0.1], [188813, 0.12], [251750, 0.13], [377625, 0.14], [Infinity, 0.15]],
      bpa: { amount: 23225, phase: null },
      age: { amount: 6472, threshold: 48179, rate: 0.15, supplement: 0 },
      pension: { amount: 1788 },
      spouse: { amount: 23225, threshold: 0 },
      medical: { threshold: 3001, familyIncome: false },
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      estimated: 'the medical expense floor',
      notes: 'Estimated, needs checking: the medical floor, 2,942 x 1.020 (the T4127 index rate); the 2027 form is not out.',
    },
    sk: {
      brackets: [[55950, 0.105], [159856, 0.125], [Infinity, 0.145]],
      bpa: { amount: 21411, phase: null },
      age: { amount: 6054, threshold: 45069, rate: 0.15, supplement: 3136 },
      spouse: { amount: 21411, threshold: 2141 },
      childAmount: { amount: 9075, maxAge: 17 },
      medical: { threshold: 2806, familyIncome: false },
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      estimated: 'the medical expense floor',
      notes: 'The basic, spouse, child and senior supplement amounts are the 2026 ones indexed by 2.6% plus the statutory $500. Estimated, needs checking: the medical floor, 2,735 x 1.026 (the T4127 index rate); the 2027 form is not out.',
    },
    mb: {
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      notes: 'Brackets and amounts stay frozen.',
    },
    qc: {
      source: 'https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2027.pdf',
      amountsSource: 'https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2027.pdf',
      brackets: [[56055, 0.14], [112105, 0.19], [136410, 0.24], [Infinity, 0.2575]],
      bpa: { amount: 19549, phase: null },
      pooled: { ageAmount: 4112, retirementAmount: 3653, retirementMultiplier: 1.25, livingAlone: 2240, reductionThreshold: 44310, reductionRate: 0.1875 },
      payroll: { pensionRate: 0.063, eiRate: 0.0129, premium: { rate: 0.0043, max: 106000 } },
      healthContributions: { hsf: { t1: 19085, t2: 66380, rate: 0.01, cap1: 150, cap2: 1000 }, ramq: { max: 777.5, step: 5000, couple: { exempt: 33010, childOne: 4305, childMore: 8285, low: 0.0405, high: 0.0606 }, single: { exempt: 20360, childOne: 12650, childMore: 16955, low: 0.0807, high: 0.1211 } } },
      notes: 'Finance Quebec 2027 parameters (index 3.15%); payroll from CRA T4127. The drug insurance premium is the 2026 one: the rate for the year from July 2027 is not set yet.',
    },
    nb: {
      brackets: [[53693, 0.094], [107388, 0.14], [198902, 0.16], [Infinity, 0.195]],
      bpa: { amount: 14019, phase: null },
      age: { amount: 6318, threshold: 47035, rate: 0.15, supplement: 0 },
      spouse: { amount: 10988, threshold: 1099 },
      medical: { threshold: 2928, familyIncome: false },
      lowIncomeReduction: { kind: "family", basic: 839, spouse: 839, dependant: 839, child: 0, age: 0, multiplier: 1, rate: 0.03, base: 22939, baseWithDependants: null, eligibility: { singleBelow: 50916, familyBelow: 78894 }, ageTaxCredit: null },
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      estimated: 'the medical expense floor and the low-income tax reduction',
      notes: 'Estimated, needs checking: the medical floor and the low-income reduction, the 2026 figures x 1.026 (the T4127 index rate); the 2027 form is not out.',
    },
    ns: {
      brackets: [[32080, 0.0879], [64160, 0.1495], [100827, 0.1667], [162624, 0.175], [Infinity, 0.21]],
      bpa: { amount: 12350, phase: null },
      age: { amount: 6030, threshold: 30828, rate: 0.15, supplement: 0 },
      spouse: { amount: 12350, threshold: 919 },
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      notes: 'The pension amount, the age threshold, the medical floor and the low-income reduction do not change.',
    },
    pe: {
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      notes: 'Prince Edward Island does not index: the T4127 lists the 2026 brackets and amounts for 2027.',
    },
    nl: {
      brackets: [[46152, 0.087], [92303, 0.145], [164792, 0.158], [230710, 0.178], [294734, 0.198], [589469, 0.208], [1178938, 0.213], [Infinity, 0.218]],
      bpa: { amount: 15495, phase: null },
      age: { amount: 7378, threshold: 40429, rate: 0.15, supplement: 0 },
      spouse: { amount: 9444, threshold: 945 },
      medical: { threshold: 2517, familyIncome: false },
      lowIncomeReduction: { kind: "family", basic: 870, spouse: 582, dependant: 582, child: 0, age: 0, multiplier: 1, rate: 0.16, base: 24989, baseWithDependants: 42255, eligibility: null, ageTaxCredit: null },
      payroll: { pensionRate: 0.0575, eiRate: 0.0164, premium: null },
      estimated: 'the medical expense floor and the low-income tax reduction',
      notes: 'The basic personal amount is the first full year at $15,000, indexed. Estimated, needs checking: the medical floor and the low-income reduction, the 2026 figures x 1.033 (the T4127 index rate); the 2027 form is not out. The reduction was cut for 2026 when the basic personal amount rose, so it may be cut again for 2027.',
    },
  };
  // PROVINCE_CHANGES_2027:end
  // Each row is resolved once per province code and table year: the 2027 row is the 2026 one with the changed fields over it (the
  // notes joined), and the brackets are split into flat cap and rate arrays so the evaluator allocates nothing.
  const PROVINCE_COMPILED = { first: {}, later: {} }; // by table year, 2026 and 2027: named, since number keys are slow to read
  function compileProvince(code, year) {
    const compiled = year === 2027 ? PROVINCE_COMPILED.later : PROVINCE_COMPILED.first;
    let c = compiled[code];
    if (c) return c;
    const base = PROVINCE_RULES[code],
      changes = year === 2027 ? PROVINCE_CHANGES_2027[code] : undefined,
      rule = changes ? { ...base, ...changes, notes: base.notes + ' 2027: ' + changes.notes } : base;
    c = compiled[code] = {
      rule,
      caps: rule.brackets.map((b) => b[0]),
      rates: rule.brackets.map((b) => b[1]),
    };
    return c;
  }
  // The rules of the plan's province in the table year the plan's first year reads.
  export function currentProvince(ctx) {
    const code = ctx.inputs.province;
    return compileProvince(PROVINCE_RULES[code] ? code : 'on', tableYearFor(ctx.taxYear));
  }
  export function provinceTaxTreatmentNote(code, year) {
    const name = compileProvince(PROVINCE_RULES[code] ? code : 'on', year).rule.name;
    const capGainsText =
      "Capital gains use the standard 50% inclusion rate and are taxed at each person's marginal federal + provincial rate, alongside CPP, OAS, RRIF/RRSP withdrawals, and pension income.";
    let special = '';
    if (code === 'on')
      special =
        ' plus the two-tier Ontario surtax (20%/36% on Ontario tax payable above its thresholds) and the income-tested Ontario Health Premium (up to $900/year)';
    else if (code === 'qc')
      special =
        " Quebec residents also receive a 16.5% federal tax abatement (a reduction of federal tax), since Quebec collects its own provincial tax independently — this is netted against Quebec's noticeably higher provincial brackets, not an extra credit on top of them.";
    else if (code === 'bc')
      special =
        ' BC eliminated its Medical Services Plan premium in 2020, so no separate provincial health premium is modeled.';
    else if (code === 'pe')
      special =
        ' PEI eliminated its provincial surtax for 2024 and later years, so none is modeled.';
    return `<b>${name} provincial tax.</b> The model applies ${name}'s ${year} provincial brackets and basic personal amount on top of federal tax${code === 'on' ? special : ''}. ${capGainsText}${code !== 'on' ? special : ''} ${code === 'qc' ? "The basic personal amount is a credit at Quebec's lowest rate, not a deduction; the age, retirement-income and living-alone amounts are pooled and reduced by 18.75% of family income above the threshold. Quebec has no spouse amount, and its single-parent amount is not modeled." : "The basic personal amount, the spouse amount (claimed by the higher-income partner) and the eligible-dependant amount (a single parent or survivor with a child under 18) are credits at the province's lowest rate, not deductions."}`;
  }
