// The Canadian formulas. The hand side is worked out from the stated rule and the 2027 amounts; `country: 'canada'` runs the Canadian engine.
const ctx = (e, patch = {}) => e.contextOf({ province: 'on', ...patch });
const couple = { singlePerson: false, cppBenefitBasisA: 'at65', cppBenefitBasisB: 'at65', cppMonthlyA: 1000, cppMonthlyB: 1000, cppStartAgeA: 65, cppStartAgeB: 65 };
module.exports = [
  {
    id: 'ca-federal', title: 'federal income tax',
    given: 'A person of 50 with $90,000 of net income in 2027 and no credits but the basic one.',
    steps: [
      { text: 'The first $60,044 at 14%', calc: '60044 * 0.14', value: 8406.16 },
      { text: 'The rest at 20.5%', calc: '(90000 - 60044) * 0.205', value: 6140.98 },
      { text: 'The basic personal amount, worth 14% of itself', calc: '16879 * 0.14', value: 2363.06 },
      { text: 'Federal tax', calc: '8406.16 + 6140.98 - 2363.06', value: 12184.08 },
    ],
    results: [{ label: 'Federal tax', hand: 12184.08, tolerance: 0.006, planner: (e) => e.tax.federalTaxCA(ctx(e), 90000, 0) }],
  },
  {
    id: 'ca-province', title: 'provincial income tax: Saskatchewan',
    given: 'The same person in Saskatchewan.',
    steps: [
      { text: 'The first $55,950 at 10.5%', calc: '55950 * 0.105', value: 5874.75 },
      { text: 'The rest at 12.5%', calc: '(90000 - 55950) * 0.125', value: 4256.25 },
      { text: 'The province’s basic amount, worth 10.5% of itself', calc: '21411 * 0.105', value: 2248.155 },
      { text: 'Provincial tax', calc: '5874.75 + 4256.25 - 2248.155', value: 7882.845 },
    ],
    results: [{ label: 'Provincial tax', hand: 7882.85, tolerance: 0.006, planner: (e) => e.tax.provincialTaxCA(ctx(e, { province: 'sk' }), 90000, 0, 0, 50) }],
  },
  {
    id: 'ca-oas-recovery', title: 'the OAS recovery tax',
    given: 'Someone gets $9,150 of OAS in 2027. Their net income is $110,000, the OAS included.',
    steps: [
      { text: 'Income over the line', calc: '110000 - 97801', value: 12199 },
      { text: '15% of it, but never more than the OAS itself', calc: 'min(9150, 12199 * 0.15)', value: 1829.85 },
    ],
    results: [{ label: 'OAS paid back', hand: 1829.85, planner: (e) => e.tax.oasClawback(ctx(e), 110000, 9150, 0) }],
  },
  {
    id: 'ca-rrif', title: 'a RRIF minimum',
    given: 'Someone who is 75 on January 1 has $400,000 in a RRIF.',
    steps: [{ text: 'The table’s share at 75', value: 5.82, unit: '%' }, { text: 'The minimum', calc: '400000 * 0.0582', value: 23280 }],
    results: [{ label: 'Minimum withdrawal', hand: 23280, planner: (e) => 400000 * e.rrifMinPct(75) }],
  },
  {
    id: 'ca-cpp-start', title: 'CPP at 62, OAS at 68',
    given: 'CPP would pay $1,000 a month at 65 and OAS $762.50.',
    steps: [
      { text: 'Months before 65', calc: '3 * 12', value: 36, unit: 'months' },
      { text: 'CPP at 62', calc: '1000 * (1 - 36 * 0.006)', value: 784 },
      { text: 'OAS at 68, also 36 months', calc: '762.50 * (1 + 36 * 0.006)', value: 927.2 },
    ],
    results: [
      { label: 'CPP a month', hand: 784, planner: (e) => 1000 * e.cppOas.cppStartFactor(62) },
      { label: 'OAS a month', hand: 927.2, planner: (e) => 762.5 * e.cppOas.oasStartFactor(68) },
    ],
  },
  {
    id: 'ca-survivor', title: 'the CPP survivor’s pension at 70',
    given: 'Both partners would get $1,000 a month at 65 and start then. One dies; the other is 70.',
    steps: [
      { text: '60% of the late partner’s amount', calc: '1000 * 0.6', value: 600 },
      { text: 'Less 40% of the smaller of that and the survivor’s own', calc: '600 - 0.4 * min(600, 1000)', value: 360 },
      { text: 'With their own pension', calc: '1000 + 360', value: 1360 },
    ],
    results: [{ label: 'CPP a month for the survivor', hand: 1360, planner: (e) => e.cppOas.survivorCppYearly(ctx(e, couple).inputs, 'A', 70) / 12 }],
  },
  {
    id: 'ca-gis', title: 'GIS for a single person',
    given: 'A single person with OAS and $6,000 a year of other income, in early 2027.',
    steps: [
      { text: 'The payment at $2,040 of income, from the government’s table', value: 12701.52 },
      { text: 'What each further dollar takes away, up to $10,544', calc: '(12701.52 - 6328.08) / (10544 - 2040)', value: 0.749464, unit: 'dollars', tolerance: 0.000001 },
      { text: 'The payment', calc: '12701.52 - (6000 - 2040) * 0.749464', value: 9733.64 },
    ],
    results: [{ label: 'GIS a year', hand: 9733.64, planner: (e) => e.benefits.gisAnnual('single', 6000, 1, e.benefitRules({ taxYear: 2027 })) }],
  },
  {
    id: 'ca-cwb', title: 'low pay for a single person',
    given: 'A single person in Ontario earns $30,000 in 2027 and has no other income.',
    steps: [
      { text: '27% of the pay over $3,000', calc: '0.27 * (30000 - 3000)', value: 7290 },
      { text: 'But at most the maximum of 2027', calc: 'min(7290, 1709)', value: 1709 },
      { text: 'Less 15% of the income over $28,104', calc: '1709 - 0.15 * (30000 - 28104)', value: 1424.6 },
    ],
    results: [{ label: 'Canada Workers Benefit', hand: 1424.6, planner: (e) => { e.benefits.benefitsFor(ctx(e), { otherA: 30000, earnedA: 30000, singlePerson: true, year: 0, ageA: 50 }, 0, 0); return e.benefits.getBenefits().cwb; } }],
  },
  {
    id: 'ca-meltdown', title: 'filling the 14% bracket from the RRSP',
    given: 'A person of 62 has a pension of $20,000 in 2027 and melts the RRSP down to the top of the 14% bracket.',
    steps: [{ text: 'Top of the bracket less the pension', calc: '60044 - 20000', value: 40044 }],
    results: [{ label: 'Taken from the RRSP', hand: 40044, tolerance: 1, planner: (e) => e.solveMeltdown(ctx(e, { meltdownBracket: 14 }), 20000, 1000000, 0) }],
  },
  {
    id: 'ca-minimum-tax', title: 'the minimum tax on a large gain',
    given: 'Someone of 60 sells a cottage with a gain of $500,000 in 2027 and has no other income.',
    steps: [
      { text: 'Net income: half of the gain', calc: '500000 / 2', value: 250000 },
      { text: 'Tax on the brackets', calc: '60044 * 0.14 + 60044 * 0.205 + 66069 * 0.26 + (250000 - 186157) * 0.29', value: 56407.59 },
      { text: 'The basic personal amount at this income', calc: '16879 - 1665 * (250000 - 186157) / (265203 - 186157)', value: 15534.23 },
      { text: 'The credit for it', calc: '15534.23 * 0.14', value: 2174.79 },
      { text: 'Regular federal tax', calc: '56407.59 - 2174.79', value: 54232.80 },
      { text: 'The minimum: 20.5% of the whole gain over the exemption, less half of the credit', calc: '(500000 - 186157) * 0.205 - 2174.79 / 2', value: 63250.42 },
      { text: 'Added to the federal tax', calc: '63250.42 - 54232.80', value: 9017.62 },
    ],
    results: [{ label: 'Added', hand: 9017.62, tolerance: 0.02, planner: (e) => { e.tax.personTaxCA(ctx(e), 0, 500000, 0, 0, 60); return e.amt.AMT_OUT.add; } }],
  },
  {
    id: 'ca-lif-max', title: 'the most a LIF can pay at 60',
    given: 'Someone who is 60 on January 1, 2027 has $500,000 in a LIF under federal law. The bond yield the law points to is 3.92%.',
    steps: [
      { text: 'What $1 a year costs for the first 15 years, at 3.92%', calc: '(1 - 1.0392 ** -15) / (1 - 1 / 1.0392)', value: 11.61913, unit: '', tolerance: 0.00001 },
      { text: 'And for the 15 years after them, at 6%', calc: '1.0392 ** -15 * (1 - 1.06 ** -15) / (1 - 1 / 1.06)', value: 5.782806, unit: '', tolerance: 0.000001 },
      { text: 'The maximum', calc: '500000 / (11.61913 + 5.782806)', value: 28732.43, tolerance: 0.01 },
    ],
    results: [{ label: 'Most it can pay in the year', hand: 28732.43, tolerance: 0.01, planner: (e) => 500000 * e.locked.lifMaxShare(60, 0.0392) }],
  },
  {
    id: 'ca-resp', title: 'catching up on the education grant',
    given: 'A child of 10 has no RESP yet. The parents put in $5,000 a year from now on.',
    steps: [
      { text: 'Grant room so far: $500 for each of 11 calendar years', calc: '11 * 500', value: 5500 },
      { text: 'Grant at 20%', calc: '5000 * 0.2', value: 1000 },
      { text: 'Seven years of that, to age 16', calc: '7 * 1000', value: 7000 },
      { text: 'The eighth year stops at the lifetime limit', calc: '7200 - 7000', value: 200 },
    ],
    results: [{ label: 'Grants in all', hand: 7200, planner: (e) => { const run = e.resp.newRespRun({ children: [{ birthYear: 2017, respYearly: 5000 }] }); let sum = 0; for (let y = 2027; y < 2035; y++) sum += e.resp.respYear(run, y, 0, 1).grant; return sum; } }],
  },
].map((x) => ({ ...x, country: 'canada' }));
