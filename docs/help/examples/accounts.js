// Contributions, withdrawals, Roth rules, loans and homes, state tax, strategies and results. The hand side is worked out from the stated rule.
const ctx = (e, patch = {}) => e.contextOf({ stateTax: 'tx', ...patch });
const noHome = { tenure: 'rent', rent: 0 };
const plain = { stateTax: 'tx', ...noHome, singlePerson: true, incomeA: 0, trad401kA: 0, tradIraA: 0, roth401kA: 0, rothIraA: 0, taxable: 0, cash: 0, cashReserve: 0, healthcare: 0, ssMonthlyA: 0, pensionYearlyA: 0, bondYears: 0, returnRate: 5, dividendYield: 0 };
const first = (e, patch) => e.runPlan({ ...plain, ...patch }).sim.rows[0];
const contributions = (e, patch, wage, age) => e.contrib.retirementContributions(ctx(e, { singlePerson: true, megaBackdoor: false, profitSharingPctA: 0, iraPctA: 0, ...patch }), { wageA: wage, wageB: 0, age, ageB: null, singlePerson: true, limitFactor: 1 });
const worker = { ...plain, ageA: 45, retireAgeA: 46, lifeExpectancyA: 47, incomeA: 80000, k401PctA: 0, catchupPctA: 0, iraPctA: 0, matchA: 0, profitSharingPctA: 0, healthPremiumA: 0, spending: 20000 };
// The household of 'hsa-year': $10,000 in a brokerage account, or in an HSA with $4,000 more a year from pay.
const hsaYear = (e, on) => first(e, { ...worker, spending: 40000, medicalCare: 3000, returnRate: 0, ...(on ? { hsaEnabled: true, hsaBalanceA: 10000, hsaContribA: 4000, hsaCoverage: 'self' } : { taxable: 10000, basisRatio: 100 }) });
module.exports = [
  {
    id: 'one-year', title: 'one year of a plan without tax',
    given: 'A retired single person of 62 has $400,000 in a Roth IRA and nothing else. They spend $40,000 a year, spread over the year. The return is 5%.',
    steps: [
      { text: 'The balance grows for a whole year', calc: '400000 * 1.05', value: 420000 },
      { text: 'The spending comes out', calc: '420000 - 40000', value: 380000 },
      { text: 'That money left during the year, so it missed half a year of growth', calc: '40000 * 0.05 * 0.5', value: 1000 },
      { text: 'Balance at the end of the year', calc: '380000 - 1000', value: 379000 },
    ],
    results: [{ label: 'Balance at the end of the year', hand: 379000, planner: (e) => first(e, { ageA: 62, retireAgeA: 62, lifeExpectancyA: 63, rothIraA: 400000, spending: 40000, withdrawalTiming: 'mid' }).investable }],
  },
  {
    id: 'gross-up', title: 'withdrawing enough to cover the tax too',
    given: 'A single person of 62 in Texas needs $30,000 in 2027. All their money is in a traditional IRA.',
    steps: [
      { text: 'The first $16,600 is covered by the standard deduction, the next $12,800 is taxed at 10%', calc: '16600 + 12800', value: 29400 },
      { text: 'Left after tax at that point', calc: '29400 - 1280', value: 28120 },
      { text: 'Still needed', calc: '30000 - 28120', value: 1880 },
      { text: 'From here each dollar is taxed at 12%, so 88 cents are left', calc: '1880 / 0.88', value: 2136.36 },
      { text: 'The withdrawal', calc: '29400 + 2136.36', value: 31536.36 },
      { text: 'The tax in it', calc: '31536.36 - 30000', value: 1536.36 },
    ],
    results: [
      { label: 'Withdrawn', hand: 31536.36, planner: (e) => first(e, { ageA: 62, retireAgeA: 62, lifeExpectancyA: 63, tradIraA: 500000, spending: 30000 }).traditionalWithdrawn },
      { label: 'Income tax', hand: 1536.36, planner: (e) => first(e, { ageA: 62, retireAgeA: 62, lifeExpectancyA: 63, tradIraA: 500000, spending: 30000 }).tax },
    ],
  },
  {
    id: 'rmd', title: 'a required withdrawal',
    given: 'Someone who is 80 has $500,000 in a traditional IRA at the start of the year.',
    steps: [
      { text: 'The number for age 80 in the IRS table', value: 20.2, unit: 'years' },
      { text: 'The withdrawal', calc: '500000 / 20.2', value: 24752.48 },
    ],
    results: [{ label: 'Required withdrawal', hand: 24752.48, planner: (e) => first(e, { ageA: 80, retireAgeA: 60, lifeExpectancyA: 81, tradIraA: 500000, spending: 10000 }).rmd }],
  },
  {
    id: 'sepp', title: 'a 72(t) payment',
    given: 'Someone retires at 52 with $400,000 in an IRA and starts 72(t) payments.',
    steps: [
      { text: 'Life expectancy at 52 in the IRS table', value: 34.3, unit: 'years' },
      { text: 'The payment for the year', calc: '400000 / 34.3', value: 11661.81 },
    ],
    results: [{ label: 'Payment', hand: 11661.81, planner: (e) => first(e, { ageA: 52, retireAgeA: 52, lifeExpectancyA: 53, tradIraA: 400000, sepp72tIraA: true, spending: 10000 }).sepp72 }],
  },
  {
    id: 'limits', title: 'what goes into a 401(k) at 61',
    given: 'Someone of 61 earns $140,000 in 2027, puts in the most allowed, and gets a match of 4% of pay.',
    steps: [
      { text: 'Their own contribution', value: 25500 },
      { text: 'The higher catch-up for ages 60 to 63', value: 11750 },
      { text: 'Match', calc: '140000 * 0.04', value: 5600 },
      { text: 'Into the 401(k)', calc: '25500 + 11750 + 5600', value: 42850 },
    ],
    results: [{ label: 'Into the 401(k)', hand: 42850, planner: (e) => { const r = contributions(e, { k401PctA: 100, catchupPctA: 100, matchA: 4, k401TypeA: 'traditional' }, 140000, 61); return r.traditionalContribA + r.matchA; } }],
  },
  {
    id: 'hsa-year', title: 'one year with and without an HSA',
    given: 'A single person of 45 in Texas earns $80,000 in 2027, spends $40,000 and pays $3,000 for care. They have $10,000: in a brokerage account, or in an HSA with $4,000 more going in from pay. Growth is left at 0% to keep the figures plain.',
    steps: [
      { text: 'Without the HSA: taxable income, after the standard deduction', calc: '80000 - 16600', value: 63400 },
      { text: 'Income tax: 10% up to $12,800, 12% up to $52,025, 22% above', calc: '12800 * 0.10 + 39225 * 0.12 + (63400 - 52025) * 0.22', value: 8489.5 },
      { text: 'Payroll tax', calc: '80000 * 0.0765', value: 6120 },
      { text: 'All tax', calc: '8489.50 + 6120', value: 14609.5 },
      { text: 'Savings at the end of the year', calc: '10000 + 80000 - 14609.50 - 40000 - 3000', value: 32390.5 },
      { text: 'With the HSA: the $4,000 is free of income tax at 22% and of payroll tax at 7.65%', calc: '4000 * 0.22 + 4000 * 0.0765', value: 1186 },
      { text: 'All tax', calc: '14609.50 - 1186', value: 13423.5 },
      { text: 'In the HSA at the end: it paid the care', calc: '10000 + 4000 - 3000', value: 11000 },
      { text: 'In the brokerage account', calc: '80000 - 4000 - 13423.50 - 40000', value: 22576.5 },
      { text: 'Savings at the end of the year, $1,186 more', calc: '11000 + 22576.50', value: 33576.5 },
    ],
    results: [
      { label: 'Without: all tax', hand: 14609.5, planner: (e) => hsaYear(e, false).tax },
      { label: 'Without: savings at the end', hand: 32390.5, planner: (e) => hsaYear(e, false).investable },
      { label: 'With: all tax', hand: 13423.5, planner: (e) => hsaYear(e, true).tax },
      { label: 'With: in the HSA at the end', hand: 11000, planner: (e) => hsaYear(e, true).hsaBalance },
      { label: 'With: savings at the end', hand: 33576.5, planner: (e) => hsaYear(e, true).investable },
    ],
  },
  {
    id: 'mega-room', title: 'room for after-tax contributions',
    given: 'Someone of 45 earns $200,000 in 2027, fills their 401(k), gets a 4% match, and uses the whole mega backdoor.',
    steps: [
      { text: 'The limit for everything into one plan', value: 75000 },
      { text: 'Less their own contribution', calc: '75000 - 25500', value: 49500 },
      { text: 'Less the match', calc: '49500 - 200000 * 0.04', value: 41500 },
    ],
    results: [{ label: 'After-tax money moved to Roth', hand: 41500, planner: (e) => contributions(e, { k401PctA: 100, catchupPctA: 0, matchA: 4, k401TypeA: 'traditional', megaBackdoor: true, megaPctA: 100 }, 200000, 45).rothContrib }],
  },
  {
    id: 'ira-deduction', title: 'an IRA contribution that is only partly deductible',
    given: 'A couple filing jointly in 2027 with an income (MAGI) of $143,000. The person contributing $7,500 has a 401(k) at work.',
    steps: [
      { text: 'How far into the range from $133,000 to $153,000', calc: '(143000 - 133000) / (153000 - 133000)', value: 0.5, unit: 'of the way' },
      { text: 'That part of the contribution can’t be deducted', calc: '7500 * 0.5', value: 3750 },
      { text: 'What can be deducted', calc: '7500 - 3750', value: 3750 },
    ],
    results: [{ label: 'Deduction', hand: 3750, planner: (e) => { const [a, b] = e.iraDed.iraRange(ctx(e), 'mfj', true, false, false, 1); return e.iraDed.iraDeductionLimit(7500, 143000, a, b); } }],
  },
  {
    id: 'roth-limit', title: 'a Roth IRA contribution inside the income range',
    given: 'A single person of 40 with an income (MAGI) of $165,500 in 2027, who wants to pay in the full $7,500.',
    steps: [
      { text: 'How far into the range from $158,000 to $173,000', calc: '(165500 - 158000) / (173000 - 158000)', value: 0.5, unit: 'of the way' },
      { text: 'That part is over the limit', calc: '7500 * 0.5', value: 3750 },
      { text: 'What can go into the Roth IRA', calc: '7500 - 3750', value: 3750 },
    ],
    results: [{ label: 'Most they can pay in', hand: 3750, planner: (e) => { const [a, b] = e.iraDed.rothIraRange(ctx(e), 'single', false, 1); return e.iraDed.iraDeductionLimit(7500, 165500, a, b); } }],
  },
  {
    id: 'pro-rata', title: 'the pro rata rule',
    given: 'An IRA holds $100,000, of which $7,000 was paid in after tax. The owner converts $7,000 to Roth.',
    steps: [
      { text: 'Part of the IRA that was already taxed', calc: '7000 / 100000', value: 0.07, unit: 'of the IRA' },
      { text: 'Tax-free part of the conversion', calc: '7000 * 0.07', value: 490 },
      { text: 'Taxed part', calc: '7000 - 490', value: 6510 },
    ],
    results: [{ label: 'Taxed part of the conversion', hand: 6510, planner: (e) => 7000 * e.iraBasis.groupTaxableFraction(e.iraBasis.iraBasisRatios([7000, 0], [100000, 0, 0, 0], [0, 0]), [1, 0, 0, 0], [0]) }],
  },
  {
    id: 'fill-bracket', title: 'filling the 12% bracket with a conversion',
    given: 'A couple filing jointly in 2027, both 60, with $30,000 of pension income and nothing else. They convert up to the top of the 12% bracket.',
    steps: [
      { text: 'Top of the 12% bracket, plus the standard deduction', calc: '104050 + 33200', value: 137250 },
      { text: 'Less the pension', calc: '137250 - 30000', value: 107250 },
    ],
    results: [{ label: 'Converted', hand: 107250, tolerance: 0.5, planner: (e) => e.conversion.solveRothConversionTop(ctx(e), { filing: 'mfj', singlePerson: false, otherA: 30000, otherB: 0, ssA: 0, ssB: 0, ageA: 60, ageB: 60, invOrd: 0, invQual: 0 }, 1000000, 0, 12, 0, 0) }],
  },
  {
    id: 'mortgage', title: 'a mortgage payment',
    given: 'A loan of $300,000 at 6% for 30 years.',
    steps: [
      { text: 'Rate a month', calc: '0.06 / 12', value: 0.005, unit: 'a month' },
      { text: 'Number of payments', calc: '30 * 12', value: 360, unit: 'payments' },
      { text: '1.005 multiplied by itself 360 times', value: 6.022575, unit: '' },
      { text: 'Payment', calc: '300000 * 0.005 * 6.022575 / (6.022575 - 1)', value: 1798.65 },
    ],
    results: [{ label: 'Payment a month', hand: 1798.65, planner: (e) => e.loans.mortgagePayment(300000, 0.06, 30) }],
  },
  {
    id: 'car', title: 'the value of a car',
    given: 'A car worth $40,000 today loses 15% of its value a year. General inflation is set to 0% here.',
    steps: [
      { text: 'After one year', calc: '40000 * 0.85', value: 34000 },
      { text: 'After two', calc: '34000 * 0.85', value: 28900 },
      { text: 'After three', calc: '28900 * 0.85', value: 24565 },
    ],
    results: [{ label: 'Value after three years', hand: 24565, planner: (e) => e.assets.assetValue({ owned: true, price: 40000, growth: 0, depreciation: 15, sell: 'keep' }, 50, 3, 1) }],
  },
  {
    id: 'illinois', title: 'a state with one rate: Illinois',
    given: 'A single person of 45 with $80,000 of pay in Illinois, with no retirement contributions. The amounts are those of 2026, the latest the state has published.',
    steps: [
      { text: 'Pay less the personal exemption', calc: '80000 - 2925', value: 77075 },
      { text: 'At the one rate of 4.95%', calc: '77075 * 0.0495', value: 3815.21 },
    ],
    results: [{ label: 'State income tax', hand: 3815.21, planner: (e) => first(e, { ...worker, stateTax: 'il' }).tax - first(e, worker).tax }],
  },
  {
    id: 'virginia', title: 'a state with brackets: Virginia',
    given: 'The same person in Virginia, with the amounts of 2027.',
    steps: [
      { text: 'Pay less the standard deduction and the exemption', calc: '80000 - 9200 - 930', value: 69870 },
      { text: 'The first $3,000 at 2%', calc: '3000 * 0.02', value: 60 },
      { text: 'The next $2,000 at 3%', calc: '2000 * 0.03', value: 60 },
      { text: 'The next $12,000 at 5%', calc: '12000 * 0.05', value: 600 },
      { text: 'The rest at 5.75%', calc: '(69870 - 17000) * 0.0575', value: 3040.025 },
      { text: 'Add them', calc: '60 + 60 + 600 + 3040.025', value: 3760.025 },
    ],
    results: [{ label: 'State income tax', hand: 3760.025, planner: (e) => first(e, { ...worker, stateTax: 'va' }).tax - first(e, worker).tax }],
  },
  {
    id: 'guardrail-cut', title: 'a guardrail cut',
    given: 'Someone’s first withdrawal is $40,000 from $1,000,000. Two years later, after a crash, they withdrew $42,000 from $800,000.',
    steps: [
      { text: 'First withdrawal rate', calc: '100 * 40000 / 1000000', value: 4, unit: '%' },
      { text: 'Upper line, 20% above it', calc: '4 * 1.2', value: 4.8, unit: '%' },
      { text: 'Rate last year', calc: '100 * 42000 / 800000', value: 5.25, unit: '%' },
      { text: 'Above the line, so this year’s everyday spending is multiplied by', value: 0.9, unit: '' },
    ],
    results: [{ label: 'Spending multiplied by', hand: 0.9, unit: '', planner: (e) => { const g = { ...e.guardrails.newGuardrails(), initialWR: 0.04, prevNeed: 42000, prevPortfolio: 800000 }; return e.guardrails.guardrailSpendingMultiplier(ctx(e, { guardrailsEnabled: true }), g, false); } }],
  },
  {
    id: 'reserve-size', title: 'the size of a bond reserve',
    given: 'Someone retires now, spends $50,000 a year, and wants two and a half years in bonds. Inflation is set to 0% here.',
    steps: [
      { text: 'Two whole years', calc: '2 * 50000', value: 100000 },
      { text: 'Half of the third', calc: '0.5 * 50000', value: 25000 },
      { text: 'The reserve', calc: '100000 + 25000', value: 125000 },
    ],
    results: [{ label: 'The reserve', hand: 125000, planner: (e) => e.ladder.planBondLadder({ retirementYear: 0, bondYears: 2.5, projectedExpense: () => 50000 }).ladderTarget }],
  },
  {
    id: 'todays-dollars', title: 'a future balance in today’s dollars',
    given: 'The plan shows $2,000,000 at the end of its 20th year. Inflation is 2.5%.',
    steps: [
      { text: 'What $1 of today will cost then: 1.025 multiplied by itself 20 times', value: 1.638616, unit: '' },
      { text: 'The balance in today’s dollars', calc: '2000000 / 1.638616', value: 1220542, tolerance: 0.5 },
    ],
    results: [{ label: 'In today’s dollars', hand: 1220542, tolerance: 1, planner: (e) => e.balanceValueOf('real', 2.5, 2000000, { year: 19 }) }],
  },
  {
    id: 'end-tax', title: 'tax on a traditional balance left at the end',
    given: 'A single person in Texas dies at 90 with $300,000 left in a traditional IRA. In their last year they had no other taxable income. To keep the sum short, the amounts here are those of 2027.',
    steps: [
      { text: 'One tenth of the balance', calc: '300000 / 10', value: 30000 },
      { text: 'Standard deduction, with the extra for 65 and older', calc: '16600 + 2100', value: 18700 },
      { text: 'Senior deduction', value: 6000 },
      { text: 'Taxable', calc: '30000 - 18700 - 6000', value: 5300 },
      { text: 'Tax at 10%', calc: '5300 * 0.10', value: 530 },
      { text: 'Ten times that', calc: '10 * 530', value: 5300 },
    ],
    results: [{ label: 'Tax taken off the end value', hand: 5300, planner: (e) => e.endTaxUS(ctx(e), { estate: { profile: { filing: 'single', singlePerson: true, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, otherA: 0, otherB: 0, extraA: 0, extraB: 0, ssA: 0, ssB: 0, invOrd: 0, invQual: 0, year: 0, ageA: 90, ageB: null, propertyTax: 0, mortgageInterest: 0, medicalExpense: 0, ownerShareA: 1, seOn: false, dependents: [] }, traditional: 300000, traditionalBasis: 0, lastGain: 0, lastTrad: 0 } }) }],
  },
  {
    id: 'nest-egg', title: 'the savings a plan needs',
    given: 'Someone spends $60,000 a year besides loan payments, uses a withdrawal rate of 4%, and owes $50,000.',
    steps: [
      { text: 'Yearly cost divided by the rate', calc: '60000 / 0.04', value: 1500000 },
      { text: 'Plus the debt', calc: '1500000 + 50000', value: 1550000 },
    ],
    results: [{ label: 'Savings needed', hand: 1550000, planner: (e) => { const r = e.runPlan({ ...plain, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, taxable: 500000, spending: 60000, fiWithdrawalRate: 4, loans: [{ name: 'Loan', type: 'installment', balance: 50000, principal: 50000, rate: 5, term: 5, extra: 0 }] }); return e.nestEgg.nestEggs(r.ctx, r.sim).now.total; } }],
  },
];
