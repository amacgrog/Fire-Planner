// Federal income tax. Every number under `steps` and every `hand` is worked out from the stated rule, never copied from the planner.
const ctx = (e, patch = {}) => e.contextOf({ stateTax: 'tx', ...patch });
module.exports = [
  {
    id: 'brackets-joint', title: 'income tax of a married couple',
    given: 'A couple filing jointly in 2026, both 62, with $132,200 of income from a pension and 401(k) withdrawals. No other income.',
    steps: [
      { text: 'Take off the standard deduction', calc: '132200 - 32200', value: 100000 },
      { text: 'The first $24,800 is taxed at 10%', calc: '24800 * 0.10', value: 2480 },
      { text: 'The rest, up to $100,800, is taxed at 12%', calc: '(100000 - 24800) * 0.12', value: 9024 },
      { text: 'Add the two', calc: '2480 + 9024', value: 11504 },
    ],
    results: [{ label: 'Federal income tax', hand: 11504, planner: (e) => e.tax.ordinaryTax(ctx(e), 132200, 0, 'mfj') }],
  },
  {
    id: 'brackets-single', title: 'income tax of a single person',
    given: 'A single person of 60 in 2026 with $80,000 of ordinary income.',
    steps: [
      { text: 'Take off the standard deduction', calc: '80000 - 16100', value: 63900 },
      { text: 'The first $12,400 at 10%', calc: '12400 * 0.10', value: 1240 },
      { text: 'From $12,400 to $50,400 at 12%', calc: '(50400 - 12400) * 0.12', value: 4560 },
      { text: 'From $50,400 to $63,900 at 22%', calc: '(63900 - 50400) * 0.22', value: 2970 },
      { text: 'Add them', calc: '1240 + 4560 + 2970', value: 8770 },
    ],
    results: [{ label: 'Federal income tax', hand: 8770, planner: (e) => e.tax.ordinaryTax(ctx(e), 80000, 0, 'single') }],
  },
  {
    id: 'deduction-65', title: 'the deductions of a couple over 65',
    given: 'A couple filing jointly in 2026, 67 and 66, with an income of $170,000 (their MAGI).',
    steps: [
      { text: 'Standard deduction, joint', value: 32200 },
      { text: 'More for each person 65 or older', calc: '2 * 1650', value: 3300 },
      { text: 'Senior deduction: $6,000 each, less 6% of the income above $150,000', calc: '6000 - 0.06 * (170000 - 150000)', value: 4800 },
      { text: 'For both of them', calc: '2 * 4800', value: 9600 },
      { text: 'Add it all', calc: '32200 + 3300 + 9600', value: 45100 },
    ],
    results: [{ label: 'Total deduction', hand: 45100, planner: (e) => { const c = ctx(e); return e.rules.standardDeduction(c, 'mfj', 0, [67, 66]) + e.rules.seniorDeduction(c, 'mfj', 0, [67, 66], 170000); } }],
  },
  {
    id: 'itemize', title: 'itemizing instead of the standard deduction',
    given: 'A couple under 65 with an income (MAGI) of $200,000 pays $15,000 of state income tax, $9,000 of property tax and $20,000 of interest on a $600,000 mortgage, and $18,000 of medical costs.',
    steps: [
      { text: 'State and property tax, below the limit of $40,400', calc: 'min(15000 + 9000, 40400)', value: 24000 },
      { text: 'Mortgage interest: the loan is under $750,000, so all of it', value: 20000 },
      { text: 'Medical costs above 7.5% of income', calc: '18000 - 0.075 * 200000', value: 3000 },
      { text: 'Add them. That is more than the $32,200 standard deduction, so the planner itemizes', calc: '24000 + 20000 + 3000', value: 47000 },
    ],
    results: [{ label: 'Itemized deduction', hand: 47000, planner: (e) => e.rules.itemizedDeduction(ctx(e), 0, 200000, 15000, 9000, 20000 * e.rules.mortgageInterestShare(600000), 18000) }],
  },
];
