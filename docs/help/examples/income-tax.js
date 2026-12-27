// Federal income tax. Every number under `steps` and every `hand` is worked out from the stated rule, never copied from the planner.
const ctx = (e, patch = {}) => e.contextOf({ stateTax: 'tx', ...patch });
module.exports = [
  {
    id: 'brackets-joint', title: 'income tax of a married couple',
    given: 'A couple filing jointly in 2027, both 62, with $133,200 of income from a pension and 401(k) withdrawals. No other income.',
    steps: [
      { text: 'Take off the standard deduction', calc: '133200 - 33200', value: 100000 },
      { text: 'The first $25,600 is taxed at 10%', calc: '25600 * 0.10', value: 2560 },
      { text: 'The rest, up to $104,050, is taxed at 12%', calc: '(100000 - 25600) * 0.12', value: 8928 },
      { text: 'Add the two', calc: '2560 + 8928', value: 11488 },
    ],
    results: [{ label: 'Federal income tax', hand: 11488, planner: (e) => e.tax.ordinaryTax(ctx(e), 133200, 0, 'mfj') }],
  },
  {
    id: 'brackets-single', title: 'income tax of a single person',
    given: 'A single person of 60 in 2027 with $80,000 of ordinary income.',
    steps: [
      { text: 'Take off the standard deduction', calc: '80000 - 16600', value: 63400 },
      { text: 'The first $12,800 at 10%', calc: '12800 * 0.10', value: 1280 },
      { text: 'From $12,800 to $52,025 at 12%', calc: '(52025 - 12800) * 0.12', value: 4707 },
      { text: 'From $52,025 to $63,400 at 22%', calc: '(63400 - 52025) * 0.22', value: 2502.5 },
      { text: 'Add them', calc: '1280 + 4707 + 2502.50', value: 8489.5 },
    ],
    results: [{ label: 'Federal income tax', hand: 8489.5, planner: (e) => e.tax.ordinaryTax(ctx(e), 80000, 0, 'single') }],
  },
  {
    id: 'deduction-65', title: 'the deductions of a couple over 65',
    given: 'A couple filing jointly in 2027, 67 and 66, with an income of $170,000 (their MAGI).',
    steps: [
      { text: 'Standard deduction, joint', value: 33200 },
      { text: 'More for each person 65 or older', calc: '2 * 1700', value: 3400 },
      { text: 'Senior deduction: $6,000 each, less 6% of the income above $150,000', calc: '6000 - 0.06 * (170000 - 150000)', value: 4800 },
      { text: 'For both of them', calc: '2 * 4800', value: 9600 },
      { text: 'Add it all', calc: '33200 + 3400 + 9600', value: 46200 },
    ],
    results: [{ label: 'Total deduction', hand: 46200, planner: (e) => { const c = ctx(e); return e.rules.standardDeduction(c, 'mfj', 0, [67, 66]) + e.rules.seniorDeduction(c, 'mfj', 0, [67, 66], 170000); } }],
  },
  {
    id: 'itemize', title: 'itemizing instead of the standard deduction',
    given: 'A couple under 65 with an income (MAGI) of $200,000 pays $15,000 of state income tax, $9,000 of property tax and $20,000 of interest on a $600,000 mortgage, and $18,000 of medical costs.',
    steps: [
      { text: 'State and property tax, below the limit of $40,804', calc: 'min(15000 + 9000, 40804)', value: 24000 },
      { text: 'Mortgage interest: the loan is under $750,000, so all of it', value: 20000 },
      { text: 'Medical costs above 7.5% of income', calc: '18000 - 0.075 * 200000', value: 3000 },
      { text: 'Add them. That is more than the $33,200 standard deduction, so the planner itemizes', calc: '24000 + 20000 + 3000', value: 47000 },
    ],
    results: [{ label: 'Itemized deduction', hand: 47000, planner: (e) => e.rules.itemizedDeduction(ctx(e), 0, 200000, 15000, 9000, 20000 * e.rules.mortgageInterestShare(600000), 18000) }],
  },
];
