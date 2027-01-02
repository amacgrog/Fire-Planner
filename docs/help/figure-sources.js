// Where each figure of the two planners' yearly tables comes from: the page "Where each figure comes from" (figure-sources) is made from
// this file, and the amounts beside each line come from the planners' own tables. scripts/lib/help/provenance.js fails the build when a
// key of a year table, a province, a benefit or a state has no line here. After a yearly refresh: write the new document and page.
//
// A reference is [document, place, how]. `how`: 'read' (left out: read on the document itself), 'worked' (worked out here, not printed
// anywhere), 'estimate' (not published yet: worked out from a published rule and prices; the page `estimates` lists it), 'second' (through a summary or a search extract), 'memory'. Pages count the file's own pages, from its first.
const DOCS = {
  rp35: ['IRS Revenue Procedure 2026-35', 'https://www.irs.gov/pub/irs-drop/rp-26-35.pdf', 'December 23 and 26, 2026'],
  rp32: ['IRS Revenue Procedure 2025-32', 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf', 'October 2026'],
  n66: ['IRS Notice 2026-66', 'https://www.irs.gov/pub/irs-drop/n-26-66.pdf', 'December 23 and 26, 2026'],
  n67: ['IRS Notice 2025-67', 'https://www.irs.gov/pub/irs-drop/n-25-67.pdf', 'December 2026'],
  rp2626: ['IRS Revenue Procedure 2026-26', 'https://www.irs.gov/pub/irs-drop/rp-26-26.pdf', 'December 23, 2026'],
  rp2525: ['IRS Revenue Procedure 2025-25', 'https://www.irs.gov/pub/irs-drop/rp-25-25.pdf', 'October 2026'],
  rp2624: ['IRS Revenue Procedure 2026-24', 'https://www.irs.gov/pub/irs-drop/rp-26-24.pdf', 'December 26, 2026'],
  rp2519: ['IRS Revenue Procedure 2025-19', 'https://www.irs.gov/pub/irs-drop/rp-25-19.pdf', 'December 2026'],
  p15: ['IRS Publication 15 for 2027', 'https://www.irs.gov/pub/irs-pdf/p15.pdf', 'December 23, 2026'],
  ssa26: ['SSA 2026 fact sheet', 'https://www.ssa.gov/cola/factsheets/2026.html', 'December 2026'],
  frBend27: ['Federal Register, October 26, 2026: 2027 cost-of-living increase and other determinations (2026-21796)', 'https://www.federalregister.gov/d/2026-21796', 'December 28, 2026'],
  frBend26: ['Federal Register, November 3, 2025: 2026 cost-of-living increase and other determinations (2025-19763)', 'https://www.federalregister.gov/d/2025-19763', 'December 28, 2026'],
  rtea: ['SSA, Office of the Chief Actuary: Exempt Amounts Under the Earnings Test', 'https://www.ssa.gov/oact/cola/rtea.html', 'December 26, 2026'],
  hhs: ['HHS poverty guidelines, 2026', 'https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines', 'December 26, 2026'],
  hhs25: ['HHS poverty guidelines, 2025', 'https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines/prior-hhs-poverty-guidelines-federal-register-references/2025-poverty-guidelines-computations', 'October 2026'],
  cms27: ['CMS fact sheet: 2027 Medicare Parts A and B Premiums and Deductibles', 'https://www.cms.gov/newsroom/fact-sheets/2027-medicare-parts-b-premiums-deductibles', 'December 23 and 26, 2026'],
  kffBench: ['KFF: Marketplace Average Benchmark Premiums', 'https://www.kff.org/affordable-care-act/state-indicator/marketplace-average-benchmark-premiums/', 'January 2, 2027'],
  cms26: ['CMS fact sheet: 2026 Medicare Parts A and B', 'https://www.cms.gov/newsroom/fact-sheets/2026-medicare-parts-b-premiums-deductibles', 'October 2026'],
  mm: ['CMS MLN Matters MM14279', 'https://www.cms.gov/files/document/mm14279-medicare-deductible-coinsurance-premium-rates-cy-2026-update.pdf', 'December 2026'],
  irc: ['US Code, title 26', 'https://www.law.cornell.edu/uscode/text/26', 'December 2026'],
  craIndex: ['CRA: Indexation adjustment for personal income tax and benefit amounts', 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/frequently-asked-questions-individuals/adjustment-personal-income-tax-benefit-amounts.html', 'December 23, 2026'],
  craLimits: ['CRA: MP, DB, RRSP, DPSP, ALDA, TFSA limits', 'https://www.canada.ca/en/revenue-agency/services/tax/registered-plans-administrators/pspa/mp-rrsp-dpsp-tfsa-limits-ympe.html', 'December 23, 2026'],
  t4127: ['CRA T4127, Payroll Deductions Formulas, 124th edition (January 2027)', 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html', 'December 23, 2026'],
  t4127old: ['CRA T4127, Payroll Deductions Formulas, 2026 edition', 'https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html', 'October 2026'],
  oasTax: ['Government of Canada: Old Age Security pension recovery tax', 'https://www.canada.ca/en/services/benefits/publicpensions/old-age-security/recovery-tax.html', 'October 2026'],
  t691: ['CRA form T691, Alternative Minimum Tax', 'https://www.canada.ca/en/revenue-agency/services/forms-publications/forms/t691.html', 'December 2026'],
  cppMax: ['Government of Canada: CPP and OAS, maximum benefit amounts', 'https://www.canada.ca/en/employment-social-development/programs/pensions/pension/statistics/2026-quarterly-january-march.html', 'December 2026'],
  osfi: ['OSFI: Life Income Funds, Restricted Life Income Funds and Variable Benefits Accounts', 'https://www.osfi-bsif.gc.ca/en/supervision/pensions/administering-pension-plans/guidance-topic/life-income-funds-restricted-life-income-funds-variable-benefits-accounts', 'December 26, 2026'],
  qc27: ['Finances Québec: Parameters of the Personal Income Tax System for 2027', 'https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2027.pdf', 'December 23 and 26, 2026'],
  qc26: ['Finances Québec: Parameters of the Personal Income Tax System for 2026', 'https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTEN_IncomeTax2026.pdf', 'December 26, 2026'],
  qcDrug: ['Finances Québec, Information Bulletin 2026-9', 'https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/Bulletins/EN/BULEN_2026-9.pdf', 'December 26, 2026'],
  rq27: ['Retraite Québec: Benefits amounts, key data', 'https://www.retraitequebec.gouv.qc.ca/en/benefits-amounts-key-data', 'December 26, 2026'],
  rq26: ['Retraite Québec: 2026 benefits amounts, key data', 'https://www.retraitequebec.gouv.qc.ca/en/2026-benefits-amounts-key-data', 'December 26, 2026'],
  mb126: ['Manitoba Finance, Information Bulletin 126, Budget 2026', 'https://www.gov.mb.ca/finance/taxation/pubs/bulletins/2026budget.pdf', 'December 26, 2026'],
};

const usd = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
const three = (v) => `${usd(v.mfj)} joint, ${usd(v.single)} single, ${usd(v.hoh)} head of household`;
const range = ([a, b]) => `${usd(a)} to ${usd(b)}`;
const tops = (rows) => rows.filter(([t]) => t !== Infinity).map(([t]) => usd(t)).join(', ');
const line = (l) => `${usd(l[0])} for one person, ${usd(l[1])} for each more`;

// [label, the keys it covers, its text from a year's table, the reference for 2027, the reference for 2026]
const US = [
  ['Federal income tax', [
    ['Standard deduction', ['stdDeduction'], (y) => three(y.stdDeduction), ['rp35', 'section 3.15, page 13'], ['rp32', 'section 4.14, page 18']],
    ['More for each person 65 or older', ['stdExtra65'], (y) => `${usd(y.stdExtra65.mfj)} joint, ${usd(y.stdExtra65.single)} single or head of household`, ['rp35', 'section 3.15, page 13'], ['rp32', 'section 4.14, page 18']],
    ['Brackets, joint: income up to', ['brackets'], (y) => tops(y.brackets.mfj), ['rp35', 'section 3.01, from page 5'], ['rp32', 'section 4.01, from page 10']],
    ['Brackets, single: income up to', ['brackets'], (y) => tops(y.brackets.single), ['rp35', 'section 3.01, from page 5'], ['rp32', 'section 4.01, from page 10']],
    ['Brackets, head of household: income up to', ['brackets'], (y) => tops(y.brackets.hoh), ['rp35', 'section 3.01, from page 5'], ['rp32', 'section 4.01, from page 10']],
    ['Gains: where the 0% and the 15% rate end', ['gainBands'], (y) => ['mfj', 'single', 'hoh'].map((k, i) => `${y.gainBands[k].map(usd).join(' and ')} ${['joint', 'single', 'head of household'][i]}`).join('; '), ['rp35', 'section 3.03, page 7'], ['rp32', 'section 4.03, page 13']],
    ['Minimum tax: exemption', ['amt.exemption'], (y) => `${usd(y.amt.exemption.mfj)} joint, ${usd(y.amt.exemption.single)} others`, ['rp35', 'section 3.11, page 11'], ['rp32', 'section 4.10, page 16']],
    ['Minimum tax: where the exemption starts to shrink', ['amt.phaseStart'], (y) => `${usd(y.amt.phaseStart.mfj)} joint, ${usd(y.amt.phaseStart.single)} others`, ['rp35', 'section 3.11, page 12'], ['rp32', 'section 4.10, page 17']],
    ['Minimum tax: where the 28% rate starts', ['amt.start28'], (y) => usd(y.amt.start28), ['rp35', 'section 3.11, page 11'], ['rp32', 'section 4.10, page 16']],
    ['Child tax credit, for each child', ['ctcPerChild'], (y) => usd(y.ctcPerChild), ['rp35', 'section 3.05, page 8'], ['rp32', 'section 4.05, page 14']],
    ['The part of it that can be paid out', ['ctcRefundableCap'], (y) => usd(y.ctcRefundableCap), ['rp35', 'section 3.05, page 8'], ['rp32', 'section 4.05, page 14']],
    ['Business income deduction: where its limits start', ['qbi.joint', 'qbi.other'], (y) => `${usd(y.qbi.joint)} joint, ${usd(y.qbi.other)} others`, ['rp35', 'section 3.28, page 17'], ['rp32', 'section 4.26, page 22']],
    ['Business income deduction: the least it can be, and the income that takes', ['qbi.minimum', 'qbi.minimumQbi'], (y) => `${usd(y.qbi.minimum)} from ${usd(y.qbi.minimumQbi)}`, ['rp35', 'section 3.28, page 17'], ['irc', 'section 199A(i)', 'memory']],
  ]],
  ['Payroll tax and Social Security', [
    ['The most pay Social Security tax applies to', ['wageBase'], (y) => usd(y.wageBase), ['p15', '“What’s New”, page 2, and page 30'], ['ssa26', 'maximum taxable earnings', 'second']],
    ['Social Security benefit formula: the average monthly pay where its rate drops', ['bendPoints'], (y) => y.bendPoints.map(usd).join(' and '), ['frBend27', 'the benefit formula bend points; also worked out by hand from the average wages', 'second'], ['frBend26', 'the benefit formula bend points', 'second']],
    ['Earnings test: pay before anything is held back', ['earningsTest'], (y) => `${usd(y.earningsTest.lower)}; ${usd(y.earningsTest.higher)} in the year of full retirement age`, ['rtea', 'the table of exempt amounts'], ['ssa26', 'retirement earnings test', 'second']],
  ]],
  ['Contribution limits', [
    ['401(k), from your own pay', ['limits.deferral'], (y) => usd(y.limits.deferral), ['n66', 'section 402(g), page 1'], ['n67', 'section 402(g), page 1']],
    ['401(k), more from age 50', ['limits.catchUp50'], (y) => usd(y.limits.catchUp50), ['n66', 'section 414(v), page 1'], ['n67', 'section 414(v), page 1']],
    ['401(k), more at ages 60 to 63, instead', ['limits.catchUp60to63'], (y) => usd(y.limits.catchUp60to63), ['n66', 'section 414(v), page 2'], ['n67', 'section 414(v), page 2']],
    ['Everything into one employer’s plan', ['limits.annualAdditions'], (y) => usd(y.limits.annualAdditions), ['n66', 'section 415(c), page 1'], ['n67', 'section 415(c), page 1']],
    ['The most pay a percentage of pay can count', ['limits.compensation'], (y) => usd(y.limits.compensation), ['n66', 'section 401(a)(17), page 2'], ['n67', 'section 401(a)(17), page 2']],
    ['Pay above which catch-up money must be Roth', ['limits.rothCatchUpWages'], (y) => usd(y.limits.rothCatchUpWages), ['n66', 'section 414(v)(7), page 2'], ['n67', 'section 414(v)(7), page 2']],
    ['IRA, and more from age 50', ['limits.ira', 'limits.iraCatchUp'], (y) => `${usd(y.limits.ira)}, and ${usd(y.limits.iraCatchUp)} more`, ['n66', 'section 219(b)(5), page 3'], ['n67', 'section 219(b)(5), page 4']],
    ['IRA deduction shrinks, with a plan at work', ['iraCovered'], (y) => `${range(y.iraCovered.mfj)} joint, ${range(y.iraCovered.single)} single`, ['n66', 'section 219(g)(3), page 4'], ['n67', 'section 219(g)(3), page 4']],
    ['IRA deduction shrinks, only the spouse has a plan', ['iraSpouseCovered'], (y) => range(y.iraSpouseCovered), ['n66', 'section 219(g)(7), page 4'], ['n67', 'section 219(g)(7), page 4']],
    ['Roth IRA: income where the limit starts to shrink', ['rothIraStart'], (y) => `${usd(y.rothIraStart.mfj)} joint, ${usd(y.rothIraStart.single)} single`, ['n66', 'section 408A(c)(3), page 4'], ['n67', 'section 408A(c)(3), page 5']],
    ['HSA', ['hsa'], (y) => `${usd(y.hsa.self)} for one person, ${usd(y.hsa.family)} for a family`, ['rp2624', 'section 3.01, page 2'], ['rp2519', 'section 2.01, page 2']],
  ]],
  ['Health insurance and Medicare', [
    ['Poverty line, 48 states', ['fpl.states'], (y) => line(y.fpl.states), ['hhs', 'the table for the 48 contiguous states (2026, used for 2027 insurance)'], ['hhs25', 'the table for the 48 contiguous states']],
    ['Poverty line, Alaska', ['fpl.ak'], (y) => line(y.fpl.ak), ['hhs', 'the table for Alaska'], ['hhs25', 'taken from another program’s code', 'second']],
    ['Poverty line, Hawaii', ['fpl.hi'], (y) => line(y.fpl.hi), ['hhs', 'the table for Hawaii'], ['hhs25', 'taken from another program’s code', 'second']],
    ['Share of income expected toward marketplace insurance', ['acaPct', 'acaUnder133'], (y) => `${y.acaUnder133}% below 1.33 times the poverty line, then ${y.acaPct[0][1]}% to ${y.acaPct.at(-1)[1]}%`, ['rp2626', 'section 3.01, the table on page 3'], ['rp2525', 'section 3.01, the table on page 3']],
    ['Average benchmark silver premium a month at age 40, lowest and highest state', ['premium40'], (y) => range([Math.min(...Object.values(y.premium40)), Math.max(...Object.values(y.premium40))]), ['kffBench', 'the table for 2027, as KFF corrected it on November 6, 2026'], ['kffBench', 'the table for 2026']],
    ['Medicare Part B, standard premium a month', ['partB'], (y) => usd(y.partB), ['cms27', 'the part on Part B'], ['mm', 'page 3']],
    ['Medicare surcharge, single: income up to', ['irmaa'], (y) => tops(y.irmaa.single), ['cms27', '“Medicare Part B Income-Related Monthly Adjustment Amounts”'], ['cms26', 'the same heading']],
    ['Medicare surcharge, joint: income up to', ['irmaa'], (y) => tops(y.irmaa.mfj), ['cms27', '“Medicare Part B Income-Related Monthly Adjustment Amounts”'], ['cms26', 'the same heading']],
    ['Medicare surcharge a month, Parts B and D added', ['irmaa'], (y) => y.irmaa.single.slice(1).map((r) => usd(r[1])).join(', '), ['cms27', 'the Part B and the Part D adjustment tables, added'], ['cms26', 'the Part B and the Part D adjustment tables, added']],
  ]],
];
const CANADA = [
  ['Federal income tax', [
    ['Brackets: income up to', ['fedCaps'], (y) => y.fedCaps.filter((t) => t !== Infinity).map(usd).join(', '), ['craIndex', 'the table “Tax bracket thresholds”, column 2027'], ['craIndex', 'the same table, column 2026']],
    ['Basic personal amount, largest and smallest', ['bpaMin', 'bpaEnhanced'], (y) => `${usd(y.bpaMin + y.bpaEnhanced)} and ${usd(y.bpaMin)}`, ['craIndex', 'the table “Amounts relating to non-refundable tax credits”, column 2027'], ['craIndex', 'the same table, column 2026']],
    ['Income over which it shrinks', ['bpaPhaseStart', 'bpaPhaseEnd'], (y) => range([y.bpaPhaseStart, y.bpaPhaseEnd]), ['craIndex', 'the starts of the fourth and fifth brackets, column 2027'], ['craIndex', 'the same, column 2026']],
    ['Age amount, and the income where it starts to shrink', ['ageAmount', 'ageThreshold'], (y) => `${usd(y.ageAmount)}, from ${usd(y.ageThreshold)}`, ['craIndex', 'the table “Amounts relating to non-refundable tax credits”, column 2027'], ['craIndex', 'the same table, column 2026']],
    ['Medical costs: the part you carry', ['medicalThreshold'], (y) => usd(y.medicalThreshold), ['craIndex', 'the table “Amounts relating to non-refundable tax credits”, column 2027'], ['craIndex', 'the same table, column 2026']],
    ['Employment amount', ['employmentAmount'], (y) => usd(y.employmentAmount), ['craIndex', 'the table “Amounts relating to non-refundable tax credits”, column 2027'], ['craIndex', 'the same table, column 2026']],
    ['Income where OAS is paid back', ['oasRecoveryThreshold'], (y) => usd(y.oasRecoveryThreshold), ['craIndex', 'the OAS repayment threshold, column 2027'], ['oasTax', 'the table of income thresholds']],
    ['Minimum tax: exemption', ['amtExemption'], (y) => usd(y.amtExemption), ['craIndex', 'the law sets it equal to the start of the fourth bracket, which is published; no page prints the exemption for 2027', 'estimate'], ['t691', 'the basic exemption']],
  ]],
  ['CPP, QPP and EI', [
    ['Pay that CPP and QPP count, first and second ceiling', ['ympe', 'yampe'], (y) => `${usd(y.ympe)} and ${usd(y.yampe)}`, ['t4127', 'Tables 8.3 to 8.6'], ['t4127old', 'the CPP tables of chapter 8']],
    ['Pay left out of CPP and QPP', ['pensionExemption'], (y) => usd(y.pensionExemption), ['t4127', 'Table 8.3'], ['t4127old', 'the CPP tables of chapter 8']],
    ['The most pay EI counts', ['eiMaximum'], (y) => usd(y.eiMaximum), ['t4127', 'Table 8.7'], ['t4127old', 'the EI table of chapter 8']],
    ['The most EI pays in a week', ['eiWeekly'], (y) => usd(y.eiWeekly), ['t4127', '55% of the most pay EI counts, divided by 52', 'worked'], ['t4127old', '55% of the most pay EI counts, divided by 52', 'worked']],
    ['CPP survivor’s pension: the flat amount a month under 65', ['cpp.flat'], (y) => usd(y.cpp.flat), ['cppMax', 'the amount of 2026 raised by 2.7%, the increase of CPP pensions in January 2027', 'estimate'], ['cppMax', '“Survivor’s pension – younger than 65”']],
    ['CPP: the largest basic pension a month', ['cpp.baseMax'], (y) => usd(y.cpp.baseMax), ['t4127', 'a quarter of the average yearly pay ceiling of 2023 to 2027, divided by 12; Retraite Québec prints the same amount for the QPP', 'estimate'], ['t4127old', 'a quarter of the average yearly pay ceiling of 2022 to 2026, divided by 12', 'worked']],
    ['QPP pension at 65, the most a month', ['qpp.retirement'], (y) => usd(y.qpp.retirement), ['rq27', 'Québec Pension Plan, retirement pension'], ['rq26', 'Québec Pension Plan, retirement pension']],
    ['Its base part', ['qpp.baseMax'], (y) => usd(y.qpp.baseMax), ['rq27', 'Québec Pension Plan, retirement pension'], ['rq26', 'Québec Pension Plan, retirement pension']],
    ['QPP survivor’s pension, the most a month', ['qpp.survivorYoung', 'qpp.survivorParent', 'qpp.survivor45', 'qpp.survivor65'], (y) => `under 45 ${usd(y.qpp.survivorYoung)} without and ${usd(y.qpp.survivorParent)} with children; 45 to 64 ${usd(y.qpp.survivor45)}; from 65 ${usd(y.qpp.survivor65)}`, ['rq27', 'Québec Pension Plan, surviving spouse’s pension'], ['rq26', 'Québec Pension Plan, surviving spouse’s pension']],
    ['Its fixed part under 65', ['qpp.fixedYoung', 'qpp.fixedParent', 'qpp.fixed45'], (y) => `under 45 ${usd(y.qpp.fixedYoung)} without and ${usd(y.qpp.fixedParent)} with children; from 45 ${usd(y.qpp.fixed45)}`, ['rq27', 'the parts of 2022 in Retraite Québec’s actuarial valuation of 2021 (appendix I), raised by the plan’s yearly increases', 'worked'], ['rq26', 'the same, to 2026', 'worked']],
  ]],
  ['Savings plans', [
    ['RRSP, the most new room in a year', ['rrsp'], (y) => usd(y.rrsp), ['craLimits', 'the table of limits, row 2027'], ['craLimits', 'the table of limits, row 2026']],
    ['TFSA, new room in a year', ['tfsa'], (y) => usd(y.tfsa), ['craLimits', 'the table of limits, row 2027'], ['craLimits', 'the table of limits, row 2026']],
    ['FHSA, in a year', ['fhsa'], (y) => usd(y.fhsa), ['craLimits', 'fixed by law, not raised with prices; no change was found', 'worked'], ['craLimits', 'fixed by law, not raised with prices', 'worked']],
    ['Bond yield behind the federal LIF maximum', ['lifRate'], (y) => `${+(y.lifRate * 100).toFixed(2)}%`, ['osfi', 'the 2027 table; the planner gives the same share at every age in it'], ['osfi', 'the 2026 table']],
    ['Quebec LIF under 55, the most in a year', ['qcLifRate'], (y) => `${+(y.qcLifRate * 100).toFixed(2)}% of the balance`, ['rq27', 'the prescribed rate for LIFs'], ['rq26', 'the prescribed rate for LIFs']],
  ]],
  ['Quebec', [
    ['Workers’ deduction, the most', ['qcWorkersDeduction'], (y) => usd(y.qcWorkersDeduction), ['qc27', 'Table 3, page 13'], ['qc26', 'Table 3, page 13']],
    ['Quebec minimum tax: exemption', ['qcAmtExemption'], (y) => usd(y.qcAmtExemption), ['qc27', 'Table 3, page 13'], ['qc26', 'Table 3, page 13']],
  ]],
];

// Provincial tax: where the brackets and credits of the table year stand, and what stands elsewhere.
const PROVINCES = {
  on: [['t4127', 'Tables 8.1 and 8.2; surtax, health premium and tax reduction in chapter 4, step 5']],
  bc: [['t4127', 'Tables 8.1 and 8.2; tax reduction (factor S) in chapter 4, step 5; the pause in indexing under “Provincial and Territorial Changes”']],
  ab: [['t4127', 'Tables 8.1 and 8.2; supplemental credit (K5P) in chapter 4, step 5']],
  sk: [['t4127', 'Tables 8.1 and 8.2']],
  mb: [['t4127', 'Tables 8.1 and 8.2; basic amount (BPAMB) in chapter 2']],
  qc: [['qc27', 'Table 3, pages 13 to 15'], ['qcDrug', 'the drug insurance premium, page 17'], ['t4127', 'Tables 8.3 to 8.8: QPP, EI and QPIP']],
  nb: [['t4127', 'Tables 8.1 and 8.2']],
  ns: [['t4127', 'Tables 8.1 and 8.2']],
  pe: [['t4127', 'Tables 8.1 and 8.2']],
  nl: [['t4127', 'Tables 8.1 and 8.2']],
};
// Benefits whose place in the document is known; the others are web pages without page numbers.
const BENEFITS = {
  cgeb: 'the table on this benefit, column 2027', cwb: 'the table on this benefit, column 2027; Alberta and Quebec: Schedule 6 of 2025', ccb: 'the table on this benefit, column 2027', qcfa: 'Table 3, page 15', qcsol: 'Table 4, page 16', qcwp: 'section 3, page 9; the rates are worked out from the largest amounts',
  mbhatc: 'page 1, “School Tax”', mbratc: 'page 1, “Income Tax Credits”', nbpta: 'Statutes of New Brunswick 2026, chapter 26',
};

// State income tax: [title of the main document, place], then other documents: [title, address, place].
const PAGE = 'a web page, no page numbers';
const STATES = {
  al: [['Alabama Form 40A, 2025', 'the return and its charts'], ['Alabama Form 40 booklet, 2025', 'https://www.revenue.alabama.gov/wp-content/uploads/2026/01/25f40bk.pdf', 'lines 11 and 12, page 8']],
  ak: [['Alaska Tax Division, 2024 annual report', 'the history of the individual income tax']],
  az: [['Arizona Form 140 instructions, 2025', 'pages 20 and 21: lines 38 ($2,100 at 65), 43 (standard deduction) and 46 (2.5%)'], ['Arizona Laws 2026, chapter 140 (House Bill 4168)', 'https://www.azleg.gov/legtext/57leg/2R/laws/0140.pdf', 'section 43-1073.01, page 31 (dependent credit)']],
  ar: [['Arkansas withholding tax formula, 2026', 'page 2'], ['Arkansas AR1000F instructions, 2025', 'https://www.dfa.arkansas.gov/wp-content/uploads/2025_AR1000F_and_AR1000NR_Instructions.pdf', 'filing status 4, page 12'], ['Arkansas Code, sections 26-51-201 and 26-51-430', 'https://codes.findlaw.com/ar/title-26-taxation/ar-code-sect-26-51-201.html', 'subsection (d): the rule behind the estimate for 2027 (a copy, current to 2024)']],
  ca: [['California FTB, 2026 tax rate schedules', 'Schedules X, Y and Z']],
  co: [['Colorado DR 0104 booklet, 2025', 'lines 3 and 4, pages 18 and 19 (retirement income); tax table, page 34'], ['Colorado 2026 ballot information booklet', 'https://leg.colorado.gov/ballots/graduated-income-tax-2/files/blue-book', 'Amendment 87: the rates from 2027'], ['Colorado Individual Income Tax Guide, December 2026', 'https://tax.colorado.gov/individual-income-tax-guide', 'part 3: the deduction with income over $300,000']],
  ct: [['Connecticut Form CT-1040 TCS, 2025', 'Tables A to E, pages 1 to 5'], ['Office of Legislative Research, 2026 Acts Affecting Taxes', 'https://www.cga.ct.gov/OLR/Documents/year/AA/2026AA-0076_2026%20Acts%20Affecting%20Taxes.pdf', 'page 18 (property tax credit)']],
  de: [['Delaware Code, title 30, chapter 11', 'section 1102(a)(14)'], ['Delaware PIT-RES instructions, 2025', 'https://revenuefiles.delaware.gov/2025/PITForms_Instructions/Instructions/PIT-RES_Instructions_2025-01.pdf', 'line 6, page 6 (retirement income); line 21, page 8 (standard deduction)']],
  fl: [['Florida Constitution', 'article VII, section 5(a)']],
  ga: [['Georgia Department of Revenue, Important Tax Updates', '“2026 Income Tax Changes”'], ['House Bill 463, 2026, as passed', 'https://www.legis.ga.gov/api/legislation/document/20252026/249080', 'section 2-3, pages 5 and 6 (retirement income)']],
  hi: [['Hawaii Department of Taxation, Announcement 2024-03', 'the tables by year, pages 3 to 7']],
  id: [['Idaho State Tax Commission, What’s new for 2025 income tax returns', '“Income tax rate decreased”'], ['Idaho Code, section 63-3024', 'https://legislature.idaho.gov/statutesrules/idstat/title63/t63ch30/sect63-3024/', 'the rule behind the estimate for 2027']],
  il: [['Illinois Department of Revenue, Bulletin FY 2026-15', '“What is coming in 2026?”']],
  in: [['Indiana Departmental Notice #1, effective January 1, 2027', 'page 2']],
  ia: [['Iowa Department of Revenue, 2026 Individual Income Tax and Interest Rates', '“Individual Income Tax Rate”']],
  ks: [['Kansas withholding tax guide KW-100', 'pages 6 and 20']],
  ky: [['Kentucky withholding tax formula, 2026', 'page 1'], ['Kentucky withholding tax formula, 2027', 'https://revenue.ky.gov/Forms/2027%20Withholding%20Formula.pdf', 'the deduction and the rate'], ['Kentucky Form 740 packet, 2025', 'https://revenue.ky.gov/Forms/740%20Packet%20Instructions.pdf', 'pages 9 and 28 ($31,110)']],
  la: [['Louisiana IT-540 instructions, 2025', 'line 8, and code 06E on page 7']],
  me: [['Maine Revenue Services, 2026 rate schedules', 'the schedules by filing status'], ['Maine Revenue Services, 2027 rate schedules', 'https://www.maine.gov/revenue/sites/maine.gov.revenue/files/inline-files/ind_tax_rate_sched_2027.pdf', 'the schedules by filing status'], ['Maine worksheet for the standard deduction and the exemption, 2026', 'https://www.maine.gov/revenue/sites/maine.gov.revenue/files/inline-files/26_item_stand_%20ded_phaseout_wksht_0.pdf', 'the incomes from which they shrink'], ['Maine Form 1040ME general instructions, 2025', 'https://www.maine.gov/revenue/sites/maine.gov.revenue/files/inline-files/25_1040me_gen_instr_w_cover_pg.pdf', 'page 7 (pension deduction, Roth conversions)']],
  md: [['Maryland Comptroller, tax alert on the 2025 session', 'page 2 (rates), page 3 (standard deduction)'], ['Maryland Form MW507, 2026', 'https://www.marylandcomptroller.gov/content/dam/mdcomp/tax/forms/2026/mw507.pdf', 'page 2 (deduction and exemptions)'], ['Maryland employer withholding guide, 2026', 'https://www.marylandcomptroller.gov/content/dam/mdcomp/tax/instructions/withholding/2026/withholding-guide.pdf', 'page 3 (county rates)'], ['Maryland Form MW507, 2027', 'https://www.marylandcomptroller.gov/content/dam/mdcomp/tax/forms/2027/mw507.pdf', 'page 2 (the single deduction and the exemptions of 2027)']],
  ma: [['Massachusetts Department of Revenue, Personal Income Tax Exemptions', PAGE]],
  mi: [['Michigan Treasury, Calendar Year Tax Information', '2026'], ['Michigan withholding guide, 2026', 'https://www.michigan.gov/taxes/-/media/Project/Websites/taxes/Forms/SUW/TY2026/446_Withholding-Guide_2026.pdf', 'the retirement deduction limits'], ['Revenue Administrative Bulletin 2026-1', 'https://www.michigan.gov/taxes/rep-legal/rab/2026-revenue-administrative-bulletins/revenue-administrative-bulletin-2026-1', PAGE]],
  mn: [['Minnesota Department of Revenue, amounts for tax year 2026', 'the two tables on brackets and on deductions'], ['Tax Year 2026 Inflation-Adjusted Amounts', 'https://www.revenue.state.mn.us/sites/default/files/2025-12/inflation-adjusted-amounts-2026.pdf', 'the table; the edition for 2027 gave the 2027 amounts']],
  ms: [['Mississippi House Bill 1, 2025', 'section 1 (section 27-7-5(1)(b)(ii) of the Code)']],
  mo: [['Missouri Department of Revenue, Individual Income Tax Year Changes', '“Tax Rate Changes” and “Standard and Additional Standard Deduction”']],
  mt: [['Montana Department of Revenue, HB337: 2026–2027 changes', '“Tax Year 2026” and “Tax Year 2027 Income Tax Brackets”'], ['Montana Publication 1, 2026', 'https://revenuefiles.mt.gov/files/Forms/Publication-1/Publication-1-2026.pdf', 'page 11 ($5,660 at 65), page 18 (rates)']],
  ne: [['Nebraska Form 1040N-ES, 2026', 'page 4 (standard deduction), page 6 (rates and the exemption credit)']],
  nv: [['Nevada Constitution', 'article 10, section 1(9)']],
  nh: [['New Hampshire Department of Revenue Administration, notice of January 23, 2025', PAGE]],
  nj: [['New Jersey Division of Taxation, Retirement Income Exclusions', '“Pension Exclusion”'], ['New Jersey P.L. 2026, chapter 26', 'https://pub.njleg.gov/Bills/2026/PL26/26_.HTM', 'the child tax credit']],
  nm: [['New Mexico PIT-ADJ instructions, 2025', 'Table 1, page 4 (65 or older); page 5 (gains); page 7 (Social Security)']],
  ny: [['New York Tax Law, section 601', 'subsections (a) to (c), paragraph (1)(B), clauses (vii) and (viii)']],
  nc: [['North Carolina Department of Revenue, Child Deduction', '“Child Deduction Table”']],
  nd: [['North Dakota Tax Commissioner, Individual Income Tax', '“Tax Rate”'], ['North Dakota Century Code, chapter 57-38', 'https://ndlegis.gov/cencode/t57c38.pdf', 'section 57-38-30.3, subsection 1(g): the rule behind the estimate for 2027']],
  oh: [['Ohio Revised Code, section 5747.02', 'division (A)(3)(c)']],
  ok: [['Oklahoma House Bill 2764, 2025', 'pages 11 and 12']],
  or: [['Oregon Withholding Tax Formulas, 2026', 'pages 5 to 7'], ['Oregon Withholding Tax Formulas, 2027', 'https://www.oregon.gov/dor/forms/FormsPubs/withholding-tax-formulas_206-436_2027.pdf', 'pages 5 to 7 (the amounts of 2027)']],
  pa: [['Pennsylvania Department of Revenue, Personal Income Tax', PAGE]],
  ri: [['Rhode Island Advisory 2025-22', 'page 1 (deduction, exemption and the range where they shrink), page 2 (rates)'], ['Rhode Island Advisory 2026-24, for 2027', 'https://tax.ri.gov/sites/g/files/xkgbur541/files/2026-11/ADV_2026_24_Inflation_Adjustments.pdf', 'page 1 (deduction, exemption and the range where they shrink), page 2 (rates), page 4 (retirement income limits)'], ['Rhode Island tax rate schedule and worksheets, 2025', 'https://tax.ri.gov/sites/g/files/xkgbur541/files/2026-01/2025%20Tax%20Rate%20and%20Worksheets.pdf', 'the steps by which they shrink']],
  sc: [['South Carolina Department of Revenue, Information about H. 4216', 'the list of changes'], ['Information Letter 26-20', 'https://dor.sc.gov/sites/dor/files/policies/IL26-20.pdf', 'page 3 (how the deduction shrinks)']],
  sd: [['South Dakota Department of Revenue, Individual Taxes', PAGE]],
  tn: [['Tennessee Department of Revenue, notice HIT-3', PAGE]],
  tx: [['Texas Constitution', 'article VIII, section 24-a']],
  ut: [['Utah TC-40 line-by-line instructions', 'lines 16 to 20 (taxpayer tax credit)'], ['Utah Code 59-10-1042', 'https://le.utah.gov/xcode/Title59/Chapter10/C59-10-S1042_2026010120250507.pdf', 'page 1 (Social Security credit)'], ['Utah Code 59-10-1018', 'https://le.utah.gov/xcode/Title59/Chapter10/59-10-S1018.html', 'subsections (5) and (6): the rule behind the estimate for 2027']],
  vt: [['Vermont IN-114 instructions, 2026', 'the 2026 tax rate schedules (preliminary)'], ['Vermont Statutes, title 32, section 5830e', 'https://legislature.vermont.gov/statutes/section/32/151/05830e', 'the Social Security limits'], ['Vermont withholding instructions, tables and charts, 2027', 'https://tax.vermont.gov/sites/tax/files/documents/GB-1210-2027.pdf', 'pages 8 and 9 (brackets and exemption of 2027)'], ['Vermont Statutes, title 32, section 5822', 'https://legislature.vermont.gov/statutes/section/32/151/05822', 'the base amounts behind the estimates for 2027']],
  va: [['Virginia Tax, Deductions', '“Standard Deduction”'], ['Virginia Form 760 instructions, 2025', 'https://www.tax.virginia.gov/sites/default/files/vatax-pdf/2025-760-instructions.pdf', 'page 16 (the age deduction)']],
  wa: [['Washington Department of Revenue, Capital gains tax', '“Deductions” and the tiered rates'], ['Final bill report, ESSB 6346', 'https://lawfilesext.leg.wa.gov/biennium/2025-26/Pdf/Bill%20Reports/Senate/6346-S.E%20SBR%20FBR%2026.pdf', 'the tax from 2028']],
  wv: [['West Virginia Tax Division, 2026 Income Tax Rate Cut', '“Individuals”'], ['West Virginia Schedule M, 2025', 'https://tax.wv.gov/Documents/PIT/2025/it140.Schedule-M.2025.pdf', 'lines 34 and 47, page 2']],
  wi: [['Wisconsin Form 1-ES instructions, 2026', 'pages 2 and 3 (rates and standard deduction)'], ['Wisconsin Form 1 instructions, 2025', 'https://www.revenue.wi.gov/TaxForms2025/2025-Form1-inst.pdf', 'exemptions, page 15; retirement income, page 14'], ['Wisconsin Statutes 71.06(2e)', 'https://docs.legis.wisconsin.gov/statutes/statutes/71/i/06/2e', 'the rule behind the estimate for 2027']],
  wy: [['Wyoming Business Council', PAGE]],
  dc: [['D.C. Code, section 47-1806.03', 'subsection (a)(11)'], ['D-40 booklet, 2025', 'https://otr.cfo.dc.gov/sites/default/files/dc/sites/otr/publication/attachments/2025_D40_Book_082026_v1.pdf', 'Schedule S, Calculation J']],
};

module.exports = { DOCS, US, CANADA, PROVINCES, BENEFITS, STATES };
