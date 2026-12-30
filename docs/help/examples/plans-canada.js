// The example plans of the Canadian strategy pages, run by the Canadian engine (see plans.js). The households are made up, in Ontario.
const noHome = { province: 'on', tenure: 'own', homeValue: 0, mortgage: 0, mortgagePrincipal: 0, maintenance: 0, propertyTax: 0, homeInsurance: 0 };
const single = { ...noHome, singlePerson: true, incomeA: 0, basisRatio: 70, cash: 30000, healthcare: 2000, lifeExpectancyA: 95, cppMonthlyA: 1100, cppStartAgeA: 65, oasMonthlyA: 762.5, oasStartAgeA: 65 };
const couple = {
  ...noHome, ageA: 60, ageB: 58, retireAgeA: 60, retireAgeB: 58, incomeA: 0, incomeB: 0, basisRatio: 70, cash: 40000, healthcare: 3000, lifeExpectancyA: 95, lifeExpectancyB: 95,
  cppMonthlyA: 1200, cppMonthlyB: 700, oasMonthlyA: 762.5, oasMonthlyB: 762.5, cppStartAgeA: 65, cppStartAgeB: 65, oasStartAgeA: 65, oasStartAgeB: 65,
};
const PENSIONS = 'At 65, CPP pays $1,100 a month and OAS $762.50.';
const near = (n) => Math.round(n / 1000) * 1000; // as the table shows it, so a difference in a sentence matches the table
const lasts = { label: 'Money lasts', get: (x) => (x.lasts ? `through ${x.inputs.lifeExpectancyA}` : `runs out at ${x.depletedAge}`) };
const history = { label: 'Past starting years that last', get: (x) => `${x.history.lasted} of ${x.history.of}` };
const end = { label: 'Left at the end, after tax', get: (x) => x.endAfterTax };
const tax = { label: 'Tax over retirement', get: (x) => x.retiredTax };
const melt = (bracket) => ({ meltdownEnabled: true, meltdownStartAge: 60, meltdownEndAge: 70, meltdownBracket: bracket });

module.exports = [
  {
    id: 'ca-meltdown', history: true, base: { ...single, ageA: 60, retireAgeA: 60, rrspA: 900000, tfsaA: 60000, tfsaRoomA: 50000, taxable: 350000, spending: 55000 },
    who: `A made-up single person of 60 in Ontario, just retired, with $900,000 in an RRSP, $60,000 in a TFSA with $50,000 of room, $350,000 in a non-registered account and $30,000 in cash. They spend $55,000 a year and $2,000 on health. ${PENSIONS}`,
    variants: [{ label: 'No meltdown', patch: {} }, { label: 'To the top of the 14% bracket', patch: melt(14) }, { label: 'To the top of the 20.5% bracket', patch: melt(20.5) }],
    rows: [tax, { label: 'OAS paid back', get: (x) => x.total(x.rows, (r) => r.oasClawback) }, end, history],
    claims: [
      { text: (r, k) => `Filling the 14% bracket from 60 to 70 cuts the tax by about ${k(near(r[0].retiredTax) - near(r[1].retiredTax))} and leaves about ${k(near(r[1].endAfterTax) - near(r[0].endAfterTax))} more.`, holds: (r) => r[1].retiredTax < r[0].retiredTax && r[1].endAfterTax > r[0].endAfterTax },
      { text: (r, k) => `Going on to the 20.5% bracket is too much here: it leaves ${k(r[2].endAfterTax)}, less than doing nothing.`, holds: (r) => r[2].endAfterTax < r[0].endAfterTax },
      { text: (r) => `Every version lasts in all ${r[1].history.of} past starting years, so the choice here is about tax and what is left, not about running out.`, holds: (r) => r.every((x) => x.history.lasted === x.history.of) },
    ],
  },
  {
    id: 'ca-splitting', base: { ...couple, ageA: 66, ageB: 66, retireAgeA: 60, retireAgeB: 60, rrspA: 900000, rrspB: 50000, tfsaA: 60000, tfsaB: 60000, taxable: 100000, spending: 75000, pensionCoverage: 'a', pensionYearlyA: 35000, pensionStartAgeA: 65 },
    who: 'A made-up couple in Ontario, both 66 and retired. One has a pension of $35,000 a year and $900,000 in an RRSP; the other has $50,000 in one. Each has $60,000 in a TFSA, and they have $100,000 in a non-registered account and $40,000 in cash. They spend $75,000 a year.',
    variants: [{ label: 'No splitting', patch: { pensionSplitEnabled: false } }, { label: 'Splitting on', patch: { pensionSplitEnabled: true } }],
    rows: [{ label: 'Pension received in all', get: (x) => x.total(x.rows, (r) => r.pension) }, tax, end],
    claims: [{ text: (r, k) => `Splitting cuts the tax by about ${k(near(r[0].retiredTax) - near(r[1].retiredTax))} and leaves about ${k(near(r[1].endAfterTax) - near(r[0].endAfterTax))} more, with no change in what they spend.`, holds: (r) => r[0].total(r[0].rows, (y) => y.pension) > 500000 && r[1].retiredTax < r[0].retiredTax && r[1].endAfterTax > r[0].endAfterTax }],
  },
  {
    id: 'ca-claiming', history: true, base: { ...single, ageA: 60, retireAgeA: 60, rrspA: 500000, tfsaA: 80000, taxable: 120000, spending: 46000 },
    who: 'A made-up single person of 60 in Ontario, just retired, with $500,000 in an RRSP, $80,000 in a TFSA, $120,000 in a non-registered account and $30,000 in cash, spending $46,000 a year. At 65, CPP would pay $1,100 a month and OAS $762.50.',
    variants: [
      { label: 'CPP at 60, OAS at 65, live to 80', patch: { cppStartAgeA: 60, lifeExpectancyA: 80 } }, { label: 'Both at 70, live to 80', patch: { cppStartAgeA: 70, oasStartAgeA: 70, lifeExpectancyA: 80 } },
      { label: 'CPP at 60, OAS at 65, live to 95', patch: { cppStartAgeA: 60 } }, { label: 'Both at 70, live to 95', patch: { cppStartAgeA: 70, oasStartAgeA: 70 } }],
    rows: [{ label: 'CPP and OAS received in all', get: (x) => x.ss }, { label: 'GIS and credits received', get: (x) => x.total(x.rows, (r) => r.benefits) }, lasts, history, end],
    claims: [
      { text: (r, k) => `For a life to 80, starting early leaves more: ${k(r[0].endAfterTax)} against ${k(r[1].endAfterTax)}.`, holds: (r) => r[0].endAfterTax > r[1].endAfterTax },
      { text: (r, k) => `For a life to 95, waiting brings in about ${k(near(r[3].ss) - near(r[2].ss))} more CPP and OAS and leaves about ${k(near(r[3].endAfterTax) - near(r[2].endAfterTax))} more. The money lasts either way.`, holds: (r) => r[3].ss > r[2].ss && r[3].endAfterTax > r[2].endAfterTax && r[2].lasts && r[3].lasts },
      { text: (r) => `In past markets the two are close: ${r[2].history.lasted} and ${r[3].history.lasted} of ${r[3].history.of} starting years last.`, holds: (r) => Math.abs(r[3].history.lasted - r[2].history.lasted) <= 3 },
    ],
  },
  {
    id: 'ca-order', history: true, base: { ...couple, rrspA: 800000, rrspB: 400000, tfsaA: 80000, tfsaB: 80000, taxable: 400000, spending: 85000 },
    who: 'A made-up couple in Ontario, 60 and 58, both just retired, with $1.2 million in RRSPs, $160,000 in TFSAs, $400,000 in a non-registered account and $40,000 in cash. They spend $85,000 a year and $3,000 on health. At 65, CPP pays them $1,200 and $700 a month and OAS $762.50 each.',
    variants: [{ label: 'Non-registered first', patch: {} }, { label: 'RRSP first', patch: { drawOrder: 'rrsp' } }, { label: 'RRSP first, up to the 14% bracket', patch: { drawOrder: 'rrsp', drawLine: 'b14' } }, { label: 'No RRSP beyond the minimum', patch: { drawLine: 'zero' } }],
    rows: [tax, { label: 'GIS and credits received', get: (x) => x.total(x.rows, (r) => r.benefits) }, end, history],
    claims: [
      { text: (r, k) => `RRSP first pays about ${k(near(r[0].retiredTax) - near(r[1].retiredTax))} less tax, but leaves ${k(near(r[0].endAfterTax) - near(r[1].endAfterTax))} less at the end. The lowest tax bill is not the best plan.`, holds: (r) => r[1].retiredTax < r[0].retiredTax && r[1].endAfterTax < r[0].endAfterTax },
      { text: (r, k) => `Stopping at the top of the 14% bracket pays only a little more tax and leaves ${k(near(r[2].endAfterTax) - near(r[1].endAfterTax))} more than going on. The normal order still leaves the most of the four (${k(r[0].endAfterTax)}).`, holds: (r) => r[2].retiredTax < 1.1 * r[1].retiredTax && r[2].endAfterTax > r[1].endAfterTax && r[0].endAfterTax === Math.max(...r.map((x) => x.endAfterTax)) },
      { text: (r, k) => `Leaving the RRSP alone until the minimum forces money out pays the most tax, and ends about ${k(near(r[0].endAfterTax) - near(r[3].endAfterTax))} under the normal order.`, holds: (r) => r[3].retiredTax === Math.max(...r.map((x) => x.retiredTax)) && r[3].endAfterTax < r[0].endAfterTax },
    ],
  },
  {
    id: 'ca-locked', history: true, base: { ...single, ageA: 57, retireAgeA: 57, rrspA: 120000, lockedA: 450000, tfsaA: 40000, taxable: 120000, spending: 36000 },
    who: `A made-up single person of 57 in Ontario, just retired, with $450,000 in a LIRA, $120,000 in an RRSP, $40,000 in a TFSA, $120,000 in a non-registered account and $30,000 in cash. They spend $36,000 a year and $2,000 on health. The LIRA is under federal pension law. ${PENSIONS}`,
    variants: [{ label: 'LIF from 65', patch: { lockedStartAgeA: 65 } }, { label: 'LIF from 57', patch: { lockedStartAgeA: 57 } }, { label: 'LIF from 57, half unlocked', patch: { lockedStartAgeA: 57, lockedUnlockPctA: 50 } }, { label: 'If it were all in the RRSP', patch: { lockedA: 0, rrspA: 570000 } }],
    rows: [lasts, history, tax, end],
    claims: [
      { text: (r) => `With steady returns every version lasts. In past markets the start age matters: ${r[1].history.lasted} of ${r[1].history.of} starting years last with the LIF from 57, against ${r[0].history.lasted} from 65. In a bad start the other savings run out while the LIRA is still locked.`, holds: (r) => r.every((x) => x.lasts) && r[1].history.lasted > r[0].history.lasted + 5 },
      { text: (r, k) => `Unlocking half changes little here: it lasts in ${r[2].history.lasted} of ${r[2].history.of} starting years against ${r[1].history.lasted}, and leaves ${k(r[2].endAfterTax)} against ${k(r[1].endAfterTax)}.`, holds: (r) => Math.abs(r[2].history.lasted - r[1].history.lasted) <= 2 && Math.abs(r[2].endAfterTax - r[1].endAfterTax) < 0.05 * r[1].endAfterTax },
      { text: () => 'The small gaps between the last three columns come from when the tax is paid. They do not mean that locking money in is safer.', holds: () => true },
    ],
  },
];
