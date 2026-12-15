// Test helper (ESM): the 24 brokerage-heavy early retirees of bond reserve Step 4's AC6 (H12): single at 50 / couple at 52, retiring now, in 1 and in 3 years, splits 20/10/70 and 5/0/95, draw rates 4 and 5%.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { legacyToAccounts } = require('../../legacy_balances.js');
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');

export const EARLY_RATES = [0.04, 0.05];
// Traditional / Roth / brokerage, percent of the invested total.
export const EARLY_SPLITS = [
  [20, 10, 70],
  [5, 0, 95],
];
export const EARLY_TIMING = [0, 1, 3];
export const EARLY_TYPES = ['single', 'couple'];

// One household's inputs without balances (spec AC6). A single person retires at 50, a couple at 52 and 52; spending $40,000 /
// $70,000 a year, all of it (a renter with no rent: the spending is the whole budget); brokerage basis 50% of its value; ACA on;
// Texas; Social Security from 67 ($2,000 a month for the single person; $2,500 + $1,500 for the couple); no Roth conversions;
// $50,000 cash over a $30,000 cash reserve (so $20,000 of spare cash a retire-now bridge can take). The scan sets the bond
// settings per key; the template has no reserve and no bridge (the calibration's run). `opts.basisRatio` / `opts.stateTax`: the
// sensitivity runs (balances kept as calibrated).
export function templateOf(g, opts = {}) {
  const couple = g.type === 'couple';
  const retire = couple ? 52 : 50;
  const common = {
    // the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
    ...PRE_STEP6_BOND,
    tenure: 'rent',
    rent: 0,
    stateTax: opts.stateTax || 'tx',
    basisRatio: opts.basisRatio ?? 50,
    withdrawalTiming: 'end',
    bondYears: 0,
    bondGlideYears: 0,
    bridgeBondYears: 0,
    bondStart: 'build',
    cliffGuardEnabled: true,
    children: [],
    smoothWithdrawals: false,
    withdrawalMixEnabled: false,
    cash: 50000,
    cashReserve: 30000,
    incomeA: 90000,
    k401PctA: 0,
    k401PctB: 0,
    catchupPctA: 0,
    catchupPctB: 0,
    iraPctA: 0,
    iraPctB: 0,
    ageA: retire - g.retireIn,
    retireAgeA: retire,
    lifeExpectancyA: 95,
    ssStartAgeA: 67,
    ssBenefitBasisA: 'atClaim',
    acaEnabled: true,
    rothConvEnabled: false,
  };
  if (!couple) return { ...common, singlePerson: true, ssMonthlyA: 2000, spending: 40000 };
  return {
    ...common,
    singlePerson: false,
    filingStatus: 'mfj',
    marryLater: false,
    ageB: retire - g.retireIn,
    retireAgeB: retire,
    lifeExpectancyB: 95,
    incomeB: 60000,
    ssMonthlyA: 2500,
    ssMonthlyB: 1500,
    ssStartAgeB: 67,
    ssBenefitBasisB: 'atClaim',
    spending: 70000,
  };
}

// The 24 households' fields and names, in the fixed order: rate, then split, then timing, then type.
export function drawSpecs() {
  const out = [];
  for (const rate of EARLY_RATES)
    for (const split of EARLY_SPLITS)
      for (const retireIn of EARLY_TIMING)
        for (const type of EARLY_TYPES) {
          const g = { rate, split, retireIn, type };
          out.push({ name: `${(rate * 100).toFixed(1)}% ${split.join('/')} ${retireIn === 0 ? 'retires now' : 'retires in ' + retireIn} ${type}`, g });
        }
  return out;
}

// The balances at scale s as the five account fields [trad401kA, trad401kB, rothIraA, rothIraB, taxable], each rounded to $1,000:
// an invested total of s x $1,000,000 split by g.split (a couple's retirement accounts in halves).
export function balancesAt(g, s, round = true) {
  const total = s * 1000000,
    [t, r, b] = g.split;
  const a = legacyToAccounts({ traditional: (t / 100) * total, roth: (r / 100) * total }, { singlePerson: g.type === 'single' });
  return [a.trad401kA, a.trad401kB, a.rothIraA, a.rothIraB, (b / 100) * total].map((v) => (round ? Math.round(v / 1000) * 1000 : v));
}

// The patch of household `g` with the balances `b` (the five fields of balancesAt).
export function patchWith(g, b, opts = {}) {
  const [trad401kA, trad401kB, rothIraA, rothIraB, taxable] = b;
  return { ...templateOf(g, opts), tradIraA: 0, tradIraB: 0, trad401kA, trad401kB, rothIraA, rothIraB, roth401kA: 0, roth401kB: 0, taxable };
}

// The row index of the first year all Social Security is paid (both start at 67; a couple is the same age), for the netRate label.
export function firstSsYear(g, inputs) {
  return 67 - inputs.ageA;
}

// Calibrated by `node --conditions=us tests/history_draw_scan.mjs --set early-brokerage --calibrate` on 2026-12-12 (clock pinned
// 2026-06-15, tax year 2026): each household's balances [trad401kA, trad401kB, rothIraA, rothIraB, taxable] at its rate, rounded
// to $1,000, in drawSpecs() order. `netRate` (in g) is the draw net of Social Security in the first year all of it is paid, a label only.
const CALIBRATED = [
  { balances: [202000, 0, 101000, 0, 708000], netRate: 0.0245 }, // 4.0% 20/10/70 retires now single (rate 0.0400)
  { balances: [184000, 184000, 92000, 92000, 1288000], netRate: 0.0165 }, // 4.0% 20/10/70 retires now couple (rate 0.0400)
  { balances: [188000, 0, 94000, 0, 658000], netRate: 0.0245 }, // 4.0% 20/10/70 retires in 1 single (rate 0.0399)
  { balances: [172000, 172000, 86000, 86000, 1203000], netRate: 0.0165 }, // 4.0% 20/10/70 retires in 1 couple (rate 0.0399)
  { balances: [160000, 0, 80000, 0, 560000], netRate: 0.025 }, // 4.0% 20/10/70 retires in 3 single (rate 0.0401)
  { balances: [148000, 148000, 74000, 74000, 1032000], netRate: 0.0167 }, // 4.0% 20/10/70 retires in 3 couple (rate 0.0401)
  { balances: [51000, 0, 0, 0, 978000], netRate: 0.0241 }, // 4.0% 5/0/95 retires now single (rate 0.0401)
  { balances: [47000, 47000, 0, 0, 1775000], netRate: 0.0162 }, // 4.0% 5/0/95 retires now couple (rate 0.0400)
  { balances: [48000, 0, 0, 0, 911000], netRate: 0.0242 }, // 4.0% 5/0/95 retires in 1 single (rate 0.0399)
  { balances: [44000, 44000, 0, 0, 1660000], netRate: 0.0162 }, // 4.0% 5/0/95 retires in 1 couple (rate 0.0399)
  { balances: [41000, 0, 0, 0, 778000], netRate: 0.0245 }, // 4.0% 5/0/95 retires in 3 single (rate 0.0401)
  { balances: [38000, 38000, 0, 0, 1428000], netRate: 0.0164 }, // 4.0% 5/0/95 retires in 3 couple (rate 0.0401)
  { balances: [158000, 0, 79000, 0, 553000], netRate: 0.0403 }, // 5.0% 20/10/70 retires now single (rate 0.0501)
  { balances: [145000, 145000, 72000, 72000, 1013000], netRate: 0.0258 }, // 5.0% 20/10/70 retires now couple (rate 0.0500)
  { balances: [145000, 0, 73000, 0, 508000], netRate: 0.0406 }, // 5.0% 20/10/70 retires in 1 single (rate 0.0500)
  { balances: [133000, 133000, 67000, 67000, 934000], netRate: 0.026 }, // 5.0% 20/10/70 retires in 1 couple (rate 0.0501)
  { balances: [121000, 0, 61000, 0, 424000], netRate: 0.041 }, // 5.0% 20/10/70 retires in 3 single (rate 0.0500)
  { balances: [113000, 113000, 56000, 56000, 790000], netRate: 0.0261 }, // 5.0% 20/10/70 retires in 3 couple (rate 0.0500)
  { balances: [40000, 0, 0, 0, 762000], netRate: 0.0398 }, // 5.0% 5/0/95 retires now single (rate 0.0500)
  { balances: [37000, 37000, 0, 0, 1397000], netRate: 0.0253 }, // 5.0% 5/0/95 retires now couple (rate 0.0500)
  { balances: [37000, 0, 0, 0, 702000], netRate: 0.0399 }, // 5.0% 5/0/95 retires in 1 single (rate 0.0499)
  { balances: [34000, 34000, 0, 0, 1294000], netRate: 0.0254 }, // 5.0% 5/0/95 retires in 1 couple (rate 0.0499)
  { balances: [31000, 0, 0, 0, 586000], netRate: 0.0406 }, // 5.0% 5/0/95 retires in 3 single (rate 0.0500)
  { balances: [29000, 29000, 0, 0, 1094000], netRate: 0.0256 }, // 5.0% 5/0/95 retires in 3 couple (rate 0.0500)
];

export function drawHouseholds(opts = {}) {
  const specs = drawSpecs();
  if (CALIBRATED.length !== specs.length) throw new Error(`early-brokerage households: ${CALIBRATED.length} calibrated, expected ${specs.length}`);
  return specs.map(({ name, g }, i) => {
    const { balances, netRate } = CALIBRATED[i];
    return { name, patch: patchWith(g, balances, opts), g: { ...g, netRate } };
  });
}
