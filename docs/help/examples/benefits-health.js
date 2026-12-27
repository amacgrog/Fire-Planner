// Social Security, health insurance and Medicare. The hand side is worked out from the stated rule.
const ctx = (e, patch = {}) => e.contextOf({ stateTax: 'tx', ...patch });
module.exports = [
  {
    id: 'claim-62', title: 'claiming at 62',
    given: 'Someone born in 1964 (full retirement age 67) would get $2,000 a month at 67. They claim at 62.',
    steps: [
      { text: 'Months early', calc: '12 * (67 - 62)', value: 60, unit: 'months' },
      { text: 'First 36 months: 5/9 of 1% each', calc: '36 * 5 / 9', value: 20, unit: '%' },
      { text: 'The other 24 months: 5/12 of 1% each', calc: '24 * 5 / 12', value: 10, unit: '%' },
      { text: 'The benefit is cut by 30%', calc: '2000 * (1 - 0.30)', value: 1400 },
    ],
    results: [{ label: 'Benefit a month', hand: 1400, planner: (e) => 2000 * e.ss.ssClaimFactor(e.ss.ssFullRetirementAgeMonths(1964), 62) }],
  },
  {
    id: 'claim-70', title: 'waiting until 70',
    given: 'The same person waits until 70.',
    steps: [
      { text: 'Months late', calc: '12 * (70 - 67)', value: 36, unit: 'months' },
      { text: '2/3 of 1% more for each', calc: '36 * 2 / 3', value: 24, unit: '%' },
      { text: 'The benefit', calc: '2000 * 1.24', value: 2480 },
    ],
    results: [{ label: 'Benefit a month', hand: 2480, planner: (e) => 2000 * e.ss.ssClaimFactor(e.ss.ssFullRetirementAgeMonths(1964), 70) }],
  },
  {
    id: 'spouse', title: 'a spouse with a small benefit of their own',
    given: 'One partner would get $2,800 a month at full retirement age, the other $900. Both are 62 and born in 1964. Both claim at 62.',
    steps: [
      { text: 'Half of the larger benefit', calc: '2800 / 2', value: 1400 },
      { text: 'Less the smaller one: the spousal part at full retirement age', calc: '1400 - 900', value: 500 },
      { text: 'Cut for 60 months early: 25/36 of 1% for the first 36, 5/12 of 1% for the rest', calc: '36 * 25 / 36 + 24 * 5 / 12', value: 35, unit: '%' },
      { text: 'Spousal part', calc: '500 * (1 - 0.35)', value: 325 },
      { text: 'Their own benefit, cut by 30%', calc: '900 * 0.70', value: 630 },
      { text: 'Together', calc: '325 + 630', value: 955 },
    ],
    results: [{ label: 'The second partner’s benefit a month', hand: 955, planner: (e) => { const c = ctx(e, { ageA: 62, ageB: 62, retireAgeA: 62, retireAgeB: 62, ssMonthlyA: 2800, ssMonthlyB: 900, ssStartAgeA: 62, ssStartAgeB: 62, ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia' }); return e.ss.paidBenefitYearly(c, 'B', 62, 1, 1) / 12; } }],
  },
  {
    id: 'survivor', title: 'a survivor benefit started at 63',
    given: 'A widowed person born in 1964 starts survivor benefits at 63. The late spouse’s benefit was $2,400 a month, not cut for claiming early.',
    steps: [
      { text: 'Months from 60 to 67', calc: '12 * (67 - 60)', value: 84, unit: 'months' },
      { text: 'Months early', calc: '12 * (67 - 63)', value: 48, unit: 'months' },
      { text: 'The largest cut, 28.5%, is spread evenly over the 84 months', calc: '28.5 * 48 / 84', value: 16.2857, unit: '%', tolerance: 0.0001 },
      { text: 'The benefit', calc: '2400 * (1 - 0.285 * 48 / 84)', value: 2009.14 },
    ],
    results: [{ label: 'Benefit a month', hand: 2009.14, planner: (e) => 2400 * e.ss.ssSurvivorFactor(e.ss.ssSurvivorFraMonths(1964), 63) }],
  },
  {
    id: 'aca-credit', title: 'the health insurance credit',
    given: 'A couple in Texas with an income (MAGI) of $60,000 in 2027. Their marketplace premium would be $20,000 a year.',
    steps: [
      { text: 'Poverty line for two people', calc: '15960 + 5680', value: 21640 },
      { text: 'Their income against it', calc: '60000 / 21640', value: 2.772643, unit: 'times', tolerance: 0.00001 },
      { text: 'Between 2.5 (8.66%) and 3 times (10.22%), the share of income they pay', calc: '8.66 + (10.22 - 8.66) * (2.772643 - 2.5) / 0.5', value: 9.510647, unit: '%', tolerance: 0.00001 },
      { text: 'What they pay', calc: '60000 * 0.09510647', value: 5706.39 },
      { text: 'What the credit pays', calc: '20000 - 5706.39', value: 14293.61 },
    ],
    results: [{ label: 'They pay, for the year', hand: 5706.39, planner: (e) => e.aca.acaNetCost(ctx(e, { acaEnabled: true, acaEnhanced: false }), 60000, 2, 20000, 0) }],
  },
  {
    id: 'aca-cliff', title: 'one dollar over the line',
    given: 'The same couple with an income of $86,560, and then of $86,561.',
    steps: [
      { text: 'The line: four times the poverty line', calc: '4 * 21640', value: 86560 },
      { text: 'At the line they pay 10.22% of income', calc: '86560 * 0.1022', value: 8846.432 },
      { text: 'One dollar more, and there is no credit: they pay the full premium', value: 20000 },
    ],
    results: [
      { label: 'At $86,560', hand: 8846.432, planner: (e) => e.aca.acaNetCost(ctx(e, { acaEnabled: true, acaEnhanced: false }), 86560, 2, 20000, 0) },
      { label: 'At $86,561', hand: 20000, planner: (e) => e.aca.acaNetCost(ctx(e, { acaEnabled: true, acaEnhanced: false }), 86561, 2, 20000, 0) },
    ],
  },
  {
    id: 'irmaa', title: 'the Medicare surcharge of a couple',
    given: 'A couple, both on Medicare in 2027, filed jointly two years earlier with an income (MAGI) of $230,000.',
    steps: [
      { text: 'That is above $224,000 and not above $282,000: $99.10 a month each', value: 99.1 },
      { text: 'A year, for each', calc: '99.10 * 12', value: 1189.2 },
      { text: 'For both', calc: '1189.20 * 2', value: 2378.4 },
    ],
    results: [{ label: 'Surcharge for the year', hand: 2378.4, planner: (e) => 2 * e.irmaa.irmaaSurcharge(ctx(e), 230000, 'mfj', 0) }],
  },
];
