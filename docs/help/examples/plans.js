// The example plans of the strategy pages. Each is run by the planner's own engine when the help is built; every sentence about the
// results is a claim with a test (`holds`). The households are made up. Texas has no income tax, so state tax does not blur a comparison.
const noHome = { stateTax: 'tx', tenure: 'own', homeValue: 0, mortgage: 0, mortgagePrincipal: 0, maintenance: 0, propertyTax: 0, homeInsurance: 0 };

// A couple of 60 and 58 who have just stopped working.
const couple = {
  ...noHome, ageA: 60, ageB: 58, retireAgeA: 60, retireAgeB: 58, incomeA: 0, incomeB: 0,
  trad401kA: 900000, trad401kB: 600000, rothIraA: 50000, rothIraB: 50000, taxable: 500000, basisRatio: 60, cash: 40000,
  spending: 105000, healthcare: 18000, acaEnabled: true, lifeExpectancyA: 95, lifeExpectancyB: 95,
  ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', ssMonthlyA: 2800, ssStartAgeA: 67, ssMonthlyB: 2000, ssStartAgeB: 67,
};
const coupleWho = 'A made-up couple, 60 and 58, both just retired, in Texas. They have $1.5 million in 401(k)s, $100,000 in Roth IRAs, $500,000 in a brokerage account and $40,000 in cash. They spend $105,000 a year plus health insurance, and claim Social Security at 67.';

const single = {
  ...noHome, singlePerson: true, incomeA: 0, basisRatio: 70, cash: 30000, healthcare: 9000, acaEnabled: true, lifeExpectancyA: 95,
  ssBenefitBasisA: 'pia', ssMonthlyA: 2600, ssStartAgeA: 67,
};
const early52 = { ...single, ageA: 52, retireAgeA: 52, trad401kA: 900000, rothIraA: 60000, rothIraBasisA: 40000, taxable: 120000, spending: 48000 };
const retire55 = { ...early52, ageA: 55, retireAgeA: 55, trad401kA: 1000000, taxable: 60000 };
const saver40 = {
  ...noHome, singlePerson: true, ageA: 40, retireAgeA: 60, incomeA: 140000, trad401kA: 200000, rothIraA: 20000, taxable: 40000, cash: 30000,
  cashReserve: 20000, spending: 60000, healthcare: 9000, ssBenefitBasisA: 'pia', ssMonthlyA: 3000, ssStartAgeA: 67, lifeExpectancyA: 95,
};
const high40 = { ...saver40, incomeA: 230000, spending: 90000 };
const worker50 = {
  ...noHome, singlePerson: true, ageA: 50, retireAgeA: 62, incomeA: 110000, trad401kA: 350000, rothIraA: 40000, rothIraBasisA: 30000, taxable: 80000,
  cash: 30000, cashReserve: 20000, spending: 62000, healthcare: 9000, ssBenefitBasisA: 'pia', ssMonthlyA: 2900, ssStartAgeA: 67, lifeExpectancyA: 95,
};
const single62 = { ...single, ageA: 62, retireAgeA: 62, trad401kA: 550000, rothIraA: 50000, rothIraBasisA: 50000, taxable: 150000, spending: 50000, healthcare: 12000, ssMonthlyA: 2400 };

const lasts = { label: 'Money lasts', get: (x) => (x.lasts ? `through ${x.inputs.lifeExpectancyA}` : `runs out at ${x.depletedAge}`) };
const history = { label: 'Past starting years that last', get: (x) => `${x.history.lasted} of ${x.history.of}` };
const end = { label: 'Left at the end, after tax', get: (x) => x.endAfterTax };
const tax = { label: 'Tax over retirement', get: (x) => x.retiredTax };
const taxAll = { label: 'All tax over retirement, that 10% included', get: (x) => x.retiredTax };
const health = { label: 'Health costs over retirement', get: (x) => x.healthcare };
const penalty = { label: '10% early-withdrawal tax', get: (x) => x.penalty };
const near = (a, b, share) => Math.abs(a - b) <= share * Math.max(a, b);

module.exports = [
  {
    id: 'retirement-date', history: true, base: worker50,
    who: 'A made-up person of 50 in Texas earning $110,000, with $350,000 in a 401(k), $40,000 in a Roth IRA and $80,000 in a brokerage account. They spend $62,000 a year and claim Social Security at 67.',
    variants: [{ label: 'Retire at 58', patch: { retireAgeA: 58 } }, { label: 'At 60', patch: { retireAgeA: 60 } }, { label: 'At 62', patch: {} }, { label: 'At 64', patch: { retireAgeA: 64 } }],
    rows: [lasts, history, end],
    claims: [
      { text: (r, k) => `Two more years of work, from 60 to 62, add about ${k(r[2].endAfterTax - r[1].endAfterTax)} at the end, and ${r[2].history.lasted - r[1].history.lasted} more of the ${r[2].history.of} past starting years last.`, holds: (r) => r[2].history.lasted > r[1].history.lasted && r[2].endAfterTax > r[1].endAfterTax },
      { text: (r) => `At 58 the money runs out at ${r[0].depletedAge}, even with steady returns.`, holds: (r) => !r[0].lasts },
      { text: (r) => `At 60 the main projection lasts, but ${r[1].history.of - r[1].history.lasted} past starting years do not. That is why the planner shows both.`, holds: (r) => r[1].lasts && r[1].history.lasted < r[1].history.of },
    ],
  },
  {
    id: 'spending-changes', history: true, base: couple, who: coupleWho,
    variants: [{ label: '$105,000 throughout', patch: {} }, { label: '5% less, always', patch: { spending: 99750 } }, { label: '$90,000 from age 75', patch: { spendingTiers: [{ name: 'Slower years', amount: 90000, startAge: 75, endAge: 95, followGrowth: true, growth: 0 }] } }],
    rows: [lasts, history, end],
    claims: [
      { text: (r, k) => `Spending 5% less from the start leaves about ${k(r[1].endAfterTax - r[0].endAfterTax)} more at the end.`, holds: (r) => r[1].endAfterTax > r[0].endAfterTax },
      { text: (r, k) => `Spending $15,000 a year less from 75 on does about as much (${k(r[2].endAfterTax)} left, against ${k(r[1].endAfterTax)}).`, holds: (r) => near(r[1].endAfterTax, r[2].endAfterTax, 0.06) },
    ],
  },
  {
    id: 'guardrails', history: true, base: couple, who: coupleWho,
    variants: [{ label: 'Guardrails off', patch: {} }, { label: 'Guardrails on', patch: { guardrailsEnabled: true } }],
    rows: [lasts, history, { label: 'Everyday spending over retirement', get: (x) => x.total(x.retired, (r) => r.baseSpend) }, end],
    claims: [
      { text: (r) => `With guardrails, ${r[1].history.lasted} of ${r[1].history.of} past starting years last, against ${r[0].history.lasted} without.`, holds: (r) => r[1].history.lasted > r[0].history.lasted },
      { text: (r, k) => `With steady returns the rule raises spending, because the savings grow faster than they are used. That is why less is left at the end: ${k(r[1].endAfterTax)} instead of ${k(r[0].endAfterTax)}. The difference was spent, not lost.`, holds: (r) => r[1].endAfterTax < r[0].endAfterTax && r[1].total(r[1].retired, (x) => x.baseSpend) > r[0].total(r[0].retired, (x) => x.baseSpend) },
    ],
  },
  {
    id: 'orders', history: true, base: couple, who: coupleWho,
    variants: [{ label: 'Normal order', patch: {} }, { label: 'Smooth withdrawals', patch: { smoothWithdrawals: true } }, { label: 'Tax-aware order', patch: { withdrawalMixEnabled: true } }],
    rows: [tax, health, end, history],
    claims: [
      { text: (r, k) => `Smoothing cuts the tax by about ${k(r[0].retiredTax - r[1].retiredTax)}, but health costs rise by about ${k(r[1].healthcare - r[0].healthcare)}, because higher income in the early years shrinks the insurance credit.`, holds: (r) => r[1].retiredTax < r[0].retiredTax && r[1].healthcare > r[0].healthcare },
      { text: (r, k) => `What is left after tax differs by about ${k(Math.max(...r.map((x) => x.endAfterTax)) - Math.min(...r.map((x) => x.endAfterTax)))} between the best and the worst of the three: small beside the plan's other choices.`, holds: (r) => near(Math.max(...r.map((x) => x.endAfterTax)), Math.min(...r.map((x) => x.endAfterTax)), 0.05) },
      { text: (r, k) => `The tax-aware order cuts the tax the most, by about ${k(r[0].retiredTax - r[2].retiredTax)}, but it has the highest health costs, ends about level with the normal order, and fewer past starting years last (${r[2].history.lasted} against ${r[0].history.lasted}).`, holds: (r) => r[2].retiredTax < r[1].retiredTax && r[2].healthcare > r[1].healthcare && near(r[2].endAfterTax, r[0].endAfterTax, 0.02) && r[2].history.lasted < r[0].history.lasted },
    ],
  },
  {
    id: 'bond-size', history: true, base: { ...couple, bondGlideYears: 0 }, who: `${coupleWho} Here the bonds are kept for life.`,
    variants: [{ label: 'No bonds', patch: { bondYears: 0 } }, { label: '2 years of spending', patch: { bondYears: 2 } }, { label: '4 years', patch: { bondYears: 4 } }, { label: '6 years', patch: { bondYears: 6 } }],
    rows: [lasts, history, end],
    claims: [
      { text: (r) => `More bonds carried this plan through more bad markets, up to four years of spending: ${r.map((x) => x.history.lasted).join(', ')} of ${r[0].history.of} past starting years last. Six years added nothing more.`, holds: (r) => r[0].history.lasted < r[1].history.lasted && r[1].history.lasted < r[2].history.lasted && r[3].history.lasted === r[2].history.lasted },
      { text: (r, k) => `It costs money when markets are kind: six years in bonds left ${k(r[3].endAfterTax)} at the end, against ${k(r[0].endAfterTax)} with none.`, holds: (r) => r[3].endAfterTax < r[0].endAfterTax },
    ],
  },
  {
    id: 'bond-glide', history: true, base: { ...couple, bondYears: 5 }, who: `${coupleWho} They start with five years of spending in bonds.`,
    variants: [{ label: 'Kept for life', patch: { bondGlideYears: 0 } }, { label: 'Moved to stocks over 5 years', patch: { bondGlideYears: 5 } }, { label: 'Over 10 years', patch: { bondGlideYears: 10 } }],
    rows: [lasts, history, end],
    claims: [
      { text: (r) => `Moving the bonds to stocks over ten years did no harm here: ${r[2].history.lasted} of ${r[2].history.of} past starting years last, and ${r[0].history.lasted} with the bonds kept for life.`, holds: (r) => r[2].history.lasted === r[0].history.lasted },
      { text: (r, k) => `It leaves more at the end (${k(r[2].endAfterTax)} against ${k(r[0].endAfterTax)}), because the money is in stocks for longer.`, holds: (r) => r[2].endAfterTax > r[0].endAfterTax },
    ],
  },
  {
    id: 'bridge', history: true, base: { ...early52, trad401kA: 600000, taxable: 450000, spending: 46000, bondStart: 'held' },
    who: 'A made-up person of 52, just retired, in Texas, with $600,000 in a 401(k), $60,000 in a Roth IRA, $450,000 in a brokerage account and $30,000 in cash, spending $46,000 a year plus health insurance. Their retirement bonds are already in place.',
    variants: [{ label: 'No bridge', patch: { bridgeBondYears: 0 } }, { label: '2 years', patch: { bridgeBondYears: 2 } }, { label: '4 years', patch: { bridgeBondYears: 4 } }, { label: '7 years', patch: { bridgeBondYears: 7 } }],
    rows: [lasts, history, end],
    claims: [
      { text: (r) => `Four years of bridge bonds carried this plan through ${r[2].history.lasted} of ${r[2].history.of} past starting years, against ${r[0].history.lasted} with none.`, holds: (r) => r[2].history.lasted > r[0].history.lasted },
      { text: (r) => `Seven years did no better than two (${r[3].history.lasted} against ${r[1].history.lasted}).`, holds: (r) => r[3].history.lasted <= r[1].history.lasted },
      { text: (r, k) => `Each version leaves less when markets are kind: ${r.map((x) => k(x.endAfterTax)).join(', ')}.`, holds: (r) => r.every((x, i) => i === 0 || x.endAfterTax < r[i - 1].endAfterTax) },
    ],
  },
  {
    id: 'conversions', history: true, base: { ...couple, rothConvStartAge: 60, rothConvEndAge: 74, rothConvBracket: 12 }, who: `${coupleWho} With conversions on, they convert between 60 and 74, up to the top of the 12% bracket.`,
    variants: [{ label: 'No conversions', patch: {} }, { label: 'Conversions on', patch: { rothConvEnabled: true } }],
    rows: [{ label: 'Converted in all', get: (x) => x.converted }, tax, health, end, history],
    claims: [
      { text: (r, k) => `They pay about ${k(r[0].retiredTax - r[1].retiredTax)} less tax over retirement, and about ${k(r[1].healthcare - r[0].healthcare)} more for health insurance, because converting raises their income before 65.`, holds: (r) => r[1].retiredTax < r[0].retiredTax && r[1].healthcare > r[0].healthcare },
      { text: (r, k) => `They end with about ${k(r[1].endAfterTax - r[0].endAfterTax)} more after tax, ${Math.round((r[1].endAfterTax / r[0].endAfterTax - 1) * 100)}% of what is left.`, holds: (r) => r[1].endAfterTax > r[0].endAfterTax },
      { text: (r) => `The number of past starting years that last does not change (${r[1].history.lasted} of ${r[1].history.of}). Converting is about tax, not about surviving a bad market.`, holds: (r) => r[0].history.lasted === r[1].history.lasted },
    ],
  },
  {
    id: 'ladder', history: true, base: { ...early52, rothConvStartAge: 52, rothConvEndAge: 60, rothConvBracket: 12 },
    who: 'A made-up person of 52, just retired, in Texas, with $900,000 in a 401(k), $60,000 in a Roth IRA ($40,000 of it paid in), $120,000 in a brokerage account and $30,000 in cash, spending $48,000 a year plus health insurance.',
    variants: [{ label: 'Nothing special', patch: {} }, { label: 'Conversion ladder', patch: { rothConvEnabled: true } }, { label: '72(t) payments', patch: { sepp72tK401A: true } }, { label: '$280,000 of the 401(k) in a brokerage account instead', patch: { taxable: 400000, trad401kA: 620000 } }],
    rows: [penalty, taxAll, end, history],
    claims: [
      { text: (r, k) => `With nothing special this person pays about ${k(r[0].penalty)} in early-withdrawal tax.`, holds: (r) => r[0].penalty > 0 },
      { text: (r, k) => `The ladder avoids only part of it (${k(r[1].penalty)} is still paid). A conversion must wait five years, and this person has too little outside the 401(k) to live on until then.`, holds: (r) => r[1].penalty > 0 && r[1].penalty < r[0].penalty },
      { text: (r) => `72(t) payments avoid all of it, but fewer past starting years last (${r[2].history.lasted} against ${r[0].history.lasted}), because the rest of that 401(k) is locked until 59½. After a bad start the other money runs out before then.`, holds: (r) => r[2].penalty === 0 && r[2].history.lasted < r[0].history.lasted },
      { text: (r) => `Having more in a brokerage account before retiring does best: ${r[3].history.lasted} of ${r[3].history.of}.`, holds: (r) => r[3].penalty === 0 && r[3].history.lasted === Math.max(...r.map((x) => x.history.lasted)) },
    ],
    basis: "The last column is not quite a fair race: money in a brokerage account has already been taxed. Amounts are in today's dollars, rounded to the nearest $1,000.",
  },
  {
    id: 'cliff-plan', base: { ...couple, taxable: 300000, rothIraA: 150000, rothIraB: 100000, spending: 100000 },
    who: 'The same made-up couple of 60 and 58, but with $300,000 in the brokerage account and $250,000 in Roth IRAs, spending $100,000 a year plus health insurance.',
    variants: [{ label: 'Cliff plan off', patch: { cliffGuardEnabled: false } }, { label: 'Cliff plan on', patch: {} }],
    rows: [{ label: 'Income that counts, age 63', get: (x) => x.at(63).magiProxy / Math.pow(1 + x.inputs.inflation / 100, x.at(63).year) }, { label: 'Health insurance at 63', get: (x) => x.real(x.at(63), x.at(63).healthcare) }, { label: 'Income that counts, age 64', get: (x) => x.at(64).magiProxy / Math.pow(1 + x.inputs.inflation / 100, x.at(64).year) }, { label: 'Health insurance at 64', get: (x) => x.real(x.at(64), x.at(64).healthcare) }, tax, health, end],
    claims: [
      { text: (r, k) => `At 63 and 64 the plan keeps their income under the line where the insurance credit ends. It takes some of the money from the Roth IRAs instead of the 401(k)s.`, holds: (r) => [63, 64].every((a) => r[1].at(a).magiProxy < r[0].at(a).magiProxy && r[1].at(a).rothWithdrawn > r[0].at(a).rothWithdrawn) },
      { text: (r, k) => `They pay about ${k(r[0].healthcare - r[1].healthcare)} less for health care, and about ${k(r[1].retiredTax - r[0].retiredTax)} more tax later on.`, holds: (r) => r[1].healthcare < r[0].healthcare && r[1].retiredTax > r[0].retiredTax },
      { text: (r, k) => `In the end about ${k(r[1].endAfterTax - r[0].endAfterTax)} more is left.`, holds: (r) => r[1].endAfterTax > r[0].endAfterTax },
    ],
  },
  {
    id: 'rule-55', history: true, base: retire55,
    who: 'A made-up person who retires at 55 in Texas with $1 million in their employer’s 401(k), $60,000 in a Roth IRA, $60,000 in a brokerage account and $30,000 in cash, spending $48,000 a year plus health insurance.',
    variants: [{ label: 'Neither', patch: {} }, { label: 'Rule of 55', patch: { ruleOf55A: true } }, { label: '72(t) payments', patch: { sepp72tK401A: true } }],
    rows: [penalty, taxAll, end, history],
    claims: [
      { text: (r, k) => `The rule of 55 saves about ${k(r[0].penalty)} of early-withdrawal tax here, for ticking one box.`, holds: (r) => r[1].penalty === 0 && r[0].penalty > 0 },
      { text: (r) => `72(t) payments save the same tax, but only ${r[2].history.lasted} past starting years last, against ${r[1].history.lasted}: the payments follow a formula and the rest of the account is locked, while the rule of 55 lets you take what you need.`, holds: (r) => r[2].penalty === 0 && r[2].history.lasted < r[1].history.lasted },
    ],
  },
  {
    id: 'trad-roth', base: saver40,
    who: 'A made-up person of 40 in Texas earning $140,000, saving the most allowed in a 401(k) and an IRA, retiring at 60 and spending $60,000 a year. The second person earns $230,000 and spends $90,000.',
    variants: [{ label: '$140,000, traditional', patch: {} }, { label: '$140,000, Roth', patch: { k401TypeA: 'roth', iraTypeA: 'roth' } }, { label: '$230,000, traditional', patch: { incomeA: 230000, spending: 90000 } }, { label: '$230,000, Roth (IRA by backdoor)', patch: { incomeA: 230000, spending: 90000, k401TypeA: 'roth', iraTypeA: 'roth', iraBackdoorA: true } }],
    rows: [{ label: 'Tax while working', get: (x) => x.tax - x.retiredTax }, tax, end],
    claims: [
      { text: (r, k) => `Roth contributions cost more tax now and less later. In both cases Roth ends ahead: by about ${Math.round((r[1].endAfterTax / r[0].endAfterTax - 1) * 100)}% at $140,000 and ${Math.round((r[3].endAfterTax / r[2].endAfterTax - 1) * 100)}% at $230,000.`, holds: (r) => r[1].endAfterTax > r[0].endAfterTax && r[3].endAfterTax > r[2].endAfterTax },
      { text: () => 'The lead is smaller at the higher income, where the deduction given up today is worth more.', holds: (r) => r[3].endAfterTax / r[2].endAfterTax < r[1].endAfterTax / r[0].endAfterTax },
    ],
    basis: "Steady 7% returns make the traditional account grow very large, which raises later tax and favors Roth. With lower returns or higher spending the gap narrows or turns around, so run your own numbers. Amounts are in today's dollars, rounded to the nearest $1,000.",
  },
  {
    id: 'backdoor', base: high40,
    who: 'A made-up person of 40 in Texas earning $230,000, saving the most allowed in a traditional 401(k) and IRA, retiring at 60 and spending $90,000 a year.',
    variants: [{ label: 'Leave it in the traditional IRA', patch: {} }, { label: 'Backdoor Roth', patch: { iraBackdoorA: true } }],
    rows: [tax, end],
    claims: [
      { text: (r, k) => `Moving the IRA money to Roth each year leaves about ${k(r[1].endAfterTax - r[0].endAfterTax)} more after tax (${Math.round((r[1].endAfterTax / r[0].endAfterTax - 1) * 100)}%).`, holds: (r) => r[1].endAfterTax > r[0].endAfterTax },
      { text: () => 'The tax while working is the same either way: at this income the contribution could not be deducted in the first place.', holds: (r) => Math.abs((r[0].tax - r[0].retiredTax) - (r[1].tax - r[1].retiredTax)) < 500 },
    ],
  },
  {
    id: 'roth-limit', base: { ...high40, tradIraA: 0, iraTypeA: 'roth' },
    who: 'The same person, set to Roth, with no other traditional IRA money. At $230,000 they earn too much to pay into a Roth IRA directly.',
    variants: [{ label: 'Backdoor off: ordinary savings', patch: {} }, { label: 'Backdoor on', patch: { iraBackdoorA: true } }],
    rows: [tax, end],
    claims: [
      { text: (r, k) => `The backdoor leaves about ${k(r[1].endAfterTax - r[0].endAfterTax)} more after tax (${((r[1].endAfterTax / r[0].endAfterTax - 1) * 100).toFixed(1)}%). None of the conversions is taxed.`, holds: (r) => r[1].endAfterTax > r[0].endAfterTax && r[1].rows.some((y) => y.backdoor > 0) && r[1].rows.every((y) => !(y.backdoorTaxable > 0.01)) },
    ],
  },
  {
    id: 'roth-limit-old-ira', base: { ...high40, tradIraA: 200000, iraTypeA: 'roth' },
    who: 'The same person, but with $200,000 of untaxed money in an old rollover IRA.',
    variants: [{ label: 'Backdoor off: ordinary savings', patch: {} }, { label: 'Backdoor on', patch: { iraBackdoorA: true } }],
    rows: [tax, end],
    claims: [
      { text: (r, k) => `Here the backdoor leaves about ${k(r[0].endAfterTax - r[1].endAfterTax)} less (${((1 - r[1].endAfterTax / r[0].endAfterTax) * 100).toFixed(1)}%), because almost all of each conversion is taxed.`, holds: (r) => { const y = r[1].rows.find((x) => x.backdoor > 0); return r[1].endAfterTax < r[0].endAfterTax && y.backdoorTaxable / y.backdoor > 0.9; } },
    ],
  },
  {
    id: 'mega', base: high40,
    who: 'The same made-up person: 40, earning $230,000, spending $90,000 a year and retiring at 60.',
    variants: [{ label: 'Extra savings go to a brokerage account', patch: {} }, { label: 'Mega backdoor Roth', patch: { megaBackdoor: true } }],
    rows: [{ label: 'Roth balance at retirement', get: (x) => x.balance(x.at(59).roth, x.at(59)) }, { label: 'Brokerage balance at retirement', get: (x) => x.balance(x.at(59).taxable, x.at(59)) }, tax, end],
    claims: [
      { text: (r, k) => `It leaves about ${k(r[1].endAfterTax - r[0].endAfterTax)} more after tax. Dividends and gains on that money are no longer taxed.`, holds: (r) => r[1].endAfterTax > r[0].endAfterTax },
      { text: () => 'It also leaves far less in the brokerage account at 60, so an earlier retirement would need another source of money until 59½.', holds: (r) => r[1].balance(r[1].at(59).taxable, r[1].at(59)) < 0.25 * r[0].balance(r[0].at(59).taxable, r[0].at(59)) },
    ],
  },
  {
    id: 'claiming', history: true, base: single62,
    who: 'A made-up person of 62, just retired, in Texas, with $550,000 in a 401(k), $50,000 in a Roth IRA, $150,000 in a brokerage account and $30,000 in cash, spending $50,000 a year plus health insurance. Social Security would pay $2,400 a month at 67.',
    variants: [
      { label: 'Claim at 62, live to 80', patch: { ssStartAgeA: 62, lifeExpectancyA: 80 } }, { label: 'Claim at 70, live to 80', patch: { ssStartAgeA: 70, lifeExpectancyA: 80 } },
      { label: 'Claim at 62, live to 95', patch: { ssStartAgeA: 62 } }, { label: 'Claim at 70, live to 95', patch: { ssStartAgeA: 70 } }],
    rows: [{ label: 'Social Security received in all', get: (x) => x.ss }, lasts, history, end],
    claims: [
      { text: (r, k) => `For a life to 80, claiming at 62 leaves more: ${k(r[0].endAfterTax)} against ${k(r[1].endAfterTax)}.`, holds: (r) => r[0].endAfterTax > r[1].endAfterTax },
      { text: (r) => `For a life to 95, waiting until 70 is safer: ${r[3].history.lasted} of ${r[3].history.of} past starting years last, against ${r[2].history.lasted}, and the main projection no longer runs out.`, holds: (r) => r[3].history.lasted > r[2].history.lasted && r[3].lasts && !r[2].lasts },
    ],
  },
  {
    id: 'home', history: true, base: { ...couple, trad401kA: 600000, trad401kB: 400000, taxable: 250000, spending: 85000, homeValue: 500000, homeGrowth: 3, maintenance: 5000, propertyTax: 6000, homeInsurance: 2000 },
    who: 'A made-up couple, 60 and 58, just retired in Texas, with $1 million in 401(k)s, $100,000 in Roth IRAs, $250,000 in a brokerage account and a paid-off home worth $500,000. They spend $85,000 a year, $13,000 on the home, and health insurance.',
    variants: [{ label: 'Stay in the home', patch: {} }, { label: 'Move now to a $300,000 home and invest the rest', patch: { homeValue: 300000, taxable: 450000, maintenance: 3000, propertyTax: 3600, homeInsurance: 1200 } }],
    rows: [{ label: 'Savings last', get: (x) => (x.rows.find((r) => r.investable < 1) ? `until ${x.rows.find((r) => r.investable < 1).age}` : `through ${x.inputs.lifeExpectancyA}`) }, { label: 'First year spending from the home', get: (x) => { const h = x.rows.find((r) => r.homeWithdrawn > 0); return h ? `age ${h.age}` : 'never'; } }, history, end],
    claims: [
      { text: (r) => `If they stay, the plan starts spending the home's value at ${r[0].rows.find((x) => x.homeWithdrawn > 0).age}. The planner calls such a plan Tight at best.`, holds: (r) => r[0].rows.some((x) => x.homeWithdrawn > 0) },
      { text: (r) => `Moving now, the home is never spent, and ${r[1].history.lasted} of ${r[1].history.of} past starting years last instead of ${r[0].history.lasted}.`, holds: (r) => !r[1].rows.some((x) => x.homeWithdrawn > 0) && r[1].history.lasted > r[0].history.lasted },
    ],
    basis: "The move is typed in as a new home value and a larger brokerage account, with no selling costs. Amounts are in today's dollars, rounded to the nearest $1,000.",
  },
  {
    id: 'heirs', base: { ...couple, ageA: 66, ageB: 66, retireAgeA: 60, retireAgeB: 60, spending: 70000, rothConvStartAge: 66, rothConvEndAge: 74, rothConvBracket: 22, heirsEnabled: true, heirsTaxPct: 32 },
    who: 'A made-up couple, both 66, retired in Texas, with $1.5 million in 401(k)s, $100,000 in Roth IRAs and $500,000 in a brokerage account, spending $70,000 a year. They expect their children to pay 32% tax on what they inherit in a 401(k).',
    variants: [{ label: 'No conversions', patch: {} }, { label: 'Conversions on', patch: { rothConvEnabled: true } }],
    rows: [{ label: 'Left in traditional accounts at the end', get: (x) => x.balance(x.last.traditional, x.last) }, { label: 'What the heirs keep, after their tax', get: (x) => x.endAfterTax }],
    claims: [{ text: (r, k) => `Converting leaves the children about ${k(r[1].endAfterTax - r[0].endAfterTax)} more, because the couple pays the tax at a lower rate than the children would.`, holds: (r) => r[1].endAfterTax > r[0].endAfterTax && r[1].last.traditional < r[0].last.traditional }],
  },
];
