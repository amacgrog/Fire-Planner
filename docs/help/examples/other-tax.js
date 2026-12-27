// Gains, other federal taxes, payroll tax and the taxed part of Social Security. The hand side is worked out from the stated rule.
const ctx = (e, patch = {}) => e.contextOf({ stateTax: 'tx', ...patch });
const bare = (p = {}) => ({ filing: 'single', singlePerson: true, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, otherA: 0, otherB: 0, extraA: 0, extraB: 0, ssA: 0, ssB: 0, invOrd: 0, invQual: 0, year: 0, ageA: 50, ageB: null, propertyTax: 0, mortgageInterest: 0, medicalExpense: 0, ownerShareA: 1, seOn: false, dependents: [], ...p });
module.exports = [
  {
    id: 'gain-share', title: 'the gain in a brokerage sale',
    given: 'A single person of 50 in 2027 with no other income sells $40,000 from a brokerage account. It is worth $500,000, and they paid $300,000 for what is in it.',
    steps: [
      { text: 'Part of the account that is gain', calc: '1 - 300000 / 500000', value: 0.4, unit: 'of the account' },
      { text: 'The same part of the sale is gain', calc: '40000 * 0.4', value: 16000 },
      { text: 'What was paid for the part sold', calc: '40000 - 16000', value: 24000 },
      { text: 'The $16,000 gain is below the standard deduction, so no tax is due', value: 0 },
    ],
    results: [
      { label: 'Gain', hand: 16000, planner: (e) => e.drawTaxable(ctx(e), 500000, 300000, 40000, bare()).gain },
      { label: 'Sold to have $40,000 to spend', hand: 40000, planner: (e) => e.drawTaxable(ctx(e), 500000, 300000, 40000, bare()).taken },
    ],
  },
  {
    id: 'gains-joint', title: 'tax on a long-term gain',
    given: 'A couple filing jointly in 2027, under 65, with $60,000 of ordinary income and $80,000 of long-term gains.',
    steps: [
      { text: 'Ordinary income after the standard deduction', calc: '60000 - 33200', value: 26800 },
      { text: 'Room left in the 0% band, which ends at $102,100', calc: '102100 - 26800', value: 75300 },
      { text: 'The part of the gain above that room', calc: '80000 - 75300', value: 4700 },
      { text: 'It is taxed at 15%', calc: '4700 * 0.15', value: 705 },
    ],
    results: [{ label: 'Tax on the gain', hand: 705, planner: (e) => e.tax.longTermGainTax(ctx(e), 80000, 60000, 0, 'mfj') }],
  },
  {
    id: 'dividends', title: 'dividends in a brokerage account',
    given: 'A brokerage account of $400,000 with a dividend yield of 1.5%, of which 90% is qualified, and $50,000 in savings at 4%.',
    steps: [
      { text: 'Dividends', calc: '400000 * 0.015', value: 6000 },
      { text: 'Qualified dividends, taxed like long-term gains', calc: '6000 * 0.9', value: 5400 },
      { text: 'Interest', calc: '50000 * 0.04', value: 2000 },
      { text: 'Ordinary income: interest and the other dividends', calc: '2000 + 600', value: 2600 },
    ],
    results: [
      { label: 'Taxed like gains', hand: 5400, planner: (e) => e.tax.investmentIncome(ctx(e, { dividendYield: 1.5, qualifiedDivPct: 90 }), 400000, 0, 50000, 0.04, 0.04).qualified },
      { label: 'Taxed as ordinary income', hand: 2600, planner: (e) => e.tax.investmentIncome(ctx(e, { dividendYield: 1.5, qualifiedDivPct: 90 }), 400000, 0, 50000, 0.04, 0.04).ordinary },
    ],
  },
  {
    id: 'niit', title: 'net investment income tax',
    given: 'A couple filing jointly with an income (MAGI) of $300,000, of which $60,000 is dividends and gains.',
    steps: [
      { text: 'Income above $250,000', calc: '300000 - 250000', value: 50000 },
      { text: 'The smaller of that and the investment income', calc: 'min(50000, 60000)', value: 50000 },
      { text: 'Taxed at 3.8%', calc: '50000 * 0.038', value: 1900 },
    ],
    results: [{ label: 'Net investment income tax', hand: 1900, planner: (e) => e.tax.niitTax(300000, 60000, 'mfj') }],
  },
  {
    id: 'child-credit', title: 'the child tax credit at a high income',
    given: 'A couple filing jointly in 2027 with children of 10 and 14, an income (MAGI) of $410,000 and far more income tax than the credit.',
    steps: [
      { text: 'Credit for two children', calc: '2 * 2300', value: 4600 },
      { text: 'Income above $400,000, in thousands', calc: '(410000 - 400000) / 1000', value: 10, unit: 'thousand' },
      { text: 'The credit shrinks by $50 for each', calc: '10 * 50', value: 500 },
      { text: 'What is left', calc: '4600 - 500', value: 4100 },
    ],
    results: [{ label: 'Credit', hand: 4100, planner: (e) => { const c = e.tax.childCredits(ctx(e), [{ age: 10, qualifyingChild: true }, { age: 14, qualifyingChild: true }], 'mfj', 0, 410000, 60000, 400000); return c.nonrefundable + c.refundable; } }],
  },
  {
    id: 'amt', title: 'minimum tax after a very large gain',
    given: 'A couple filing jointly in 2027, both 50, with $150,000 of ordinary income and a long-term gain of $1,250,000. They take the standard deduction.',
    steps: [
      { text: 'Regular tax on ordinary income: taxable income', calc: '150000 - 33200', value: 116800 },
      { text: 'Tax on it: 10%, 12% and 22%', calc: '25600 * 0.10 + (104050 - 25600) * 0.12 + (116800 - 104050) * 0.22', value: 14779 },
      { text: 'Minimum tax counts all income, with no standard deduction', calc: '150000 + 1250000', value: 1400000 },
      { text: 'Its exemption of $144,700 shrinks by half of the income above $1,031,900, so none is left', calc: 'max(0, 144700 - 0.5 * (1400000 - 1031900))', value: 0 },
      { text: 'Ordinary income at the 26% rate', calc: '150000 * 0.26', value: 39000 },
      { text: 'The gain is taxed the same way in both, so the extra tax is the difference', calc: '39000 - 14779', value: 24221 },
    ],
    results: [{ label: 'Added by the minimum tax', hand: 24221, planner: (e) => { const c = ctx(e), reg = e.tax.ordinaryTax(c, 150000, 0, 'mfj') + e.tax.longTermGainTax(c, 1250000, 150000, 0, 'mfj'); return e.tax.amtTax(c, 150000, 1250000, 0, 'mfj', [50, 50], 33200, 0, reg, 0, 0, 1); } }],
  },
  {
    id: 'qbi', title: 'the deduction for business income',
    given: 'A couple filing jointly in 2027 with $80,000 of business income, a taxable income of $100,000 and, in it, $10,000 of long-term gains.',
    steps: [
      { text: '20% of the business income', calc: '0.2 * 80000', value: 16000 },
      { text: '20% of taxable income without the gains', calc: '0.2 * (100000 - 10000)', value: 18000 },
      { text: 'The smaller one is the deduction', calc: 'min(16000, 18000)', value: 16000 },
    ],
    results: [{ label: 'Deduction', hand: 16000, planner: (e) => e.tax.qbiDeduction(ctx(e), 80000, 100000, 10000, true, 0) }],
  },
  {
    id: 'payroll', title: 'payroll tax on a high salary',
    given: 'A single person with a salary of $210,000 in 2027 and no pre-tax health premium.',
    steps: [
      { text: 'Social Security, 6.2% of pay up to $192,300', calc: '192300 * 0.062', value: 11922.6 },
      { text: 'Medicare, 1.45% of all pay', calc: '210000 * 0.0145', value: 3045 },
      { text: 'Extra Medicare tax, 0.9% of pay above $200,000', calc: '(210000 - 200000) * 0.009', value: 90 },
      { text: 'Add them', calc: '11922.60 + 3045 + 90', value: 15057.6 },
    ],
    results: [{ label: 'Payroll tax', hand: 15057.6, planner: (e) => e.tax.payrollTax(ctx(e), { wageA: 210000, wageB: 0, healthPremiumA: 0, healthPremiumB: 0, filing: 'single', year: 0 }) }],
  },
  {
    id: 'self-employed', title: 'self-employment tax',
    given: 'A person with $60,000 of profit from their own business in 2027 and no other job.',
    steps: [
      { text: 'The part of profit that counts', calc: '0.9235 * 60000', value: 55410 },
      { text: 'Social Security part, 12.4%', calc: '55410 * 0.124', value: 6870.84 },
      { text: 'Medicare part, 2.9%', calc: '55410 * 0.029', value: 1606.89 },
      { text: 'Add them', calc: '6870.84 + 1606.89', value: 8477.73 },
      { text: 'Half of it comes off income before income tax', calc: '8477.73 / 2', value: 4238.87 },
    ],
    results: [
      { label: 'Self-employment tax', hand: 8477.73, planner: (e) => e.tax.selfEmploymentTax(ctx(e), 60000, 0, 0, { tax: 0, half: 0, ne: 0 }).tax },
      { label: 'Half, taken off income', hand: 4238.87, planner: (e) => e.tax.selfEmploymentTax(ctx(e), 60000, 0, 0, { tax: 0, half: 0, ne: 0 }).half },
    ],
  },
  {
    id: 'ss-joint', title: 'how much of a couple’s Social Security is taxed',
    given: 'A couple filing jointly with $40,000 of Social Security and $50,000 of other income.',
    steps: [
      { text: 'Provisional income: other income plus half the benefits', calc: '50000 + 40000 / 2', value: 70000 },
      { text: '85% of what is above $44,000', calc: '0.85 * (70000 - 44000)', value: 22100 },
      { text: 'Plus the smaller of $6,000 and half the benefits', calc: '22100 + min(6000, 20000)', value: 28100 },
      { text: 'But never more than 85% of the benefits', calc: '0.85 * 40000', value: 34000 },
      { text: 'The smaller of the two is taxed', calc: 'min(28100, 34000)', value: 28100 },
    ],
    results: [{ label: 'Taxed part of the benefits', hand: 28100, planner: (e) => e.ssTax.taxableSocialSecurity(40000, 50000, 'mfj') }],
  },
  {
    id: 'ss-single', title: 'the same for a single person with less income',
    given: 'A single person with $24,000 of Social Security and $20,000 of other income.',
    steps: [
      { text: 'Provisional income', calc: '20000 + 24000 / 2', value: 32000 },
      { text: 'It lies between $25,000 and $34,000: half of what is above $25,000', calc: '0.5 * (32000 - 25000)', value: 3500 },
      { text: 'That is less than half the benefits ($12,000), so it stands', calc: 'min(3500, 12000)', value: 3500 },
    ],
    results: [{ label: 'Taxed part of the benefits', hand: 3500, planner: (e) => e.ssTax.taxableSocialSecurity(24000, 20000, 'single') }],
  },
];
