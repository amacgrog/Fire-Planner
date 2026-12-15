// Test helper (ESM): the 48 measuring households of the history draw scan (bond reserve Step 1): draw rates 3.5-5%, renters and owners, retiring now / in 3 / in 5 years, single and couple.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { legacyToAccounts } = require('../../legacy_balances.js');
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');

export const DRAW_RATES = [0.035, 0.04, 0.045, 0.05];
export const DRAW_HOUSING = ['rent', 'own'];
export const DRAW_TIMING = [0, 3, 5];
export const DRAW_TYPES = ['single', 'couple'];

// One household's inputs without balances (the spec, "The measuring households"). A single person retires at 65 and has no Social
// Security; a couple retires at 62, collects $2,500 + $1,500 a month from 67 and converts to the 22% bracket from retirement to 72.
// Owners keep the default home and mortgage; renters pay the default rent. The bond reserve is pinned at 5 years, not the default.
export function templateOf(g) {
  const couple = g.type === 'couple';
  const retire = couple ? 62 : 65;
  const common = {
    // the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
    ...PRE_STEP6_BOND,
    tenure: g.housing,
    stateTax: 'tx',
    withdrawalTiming: 'end',
    bondYears: 5,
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
  };
  if (!couple) return { ...common, singlePerson: true, ssMonthlyA: 0, spending: 40000, rothConvEnabled: false, acaEnabled: false };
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
    ssStartAgeA: 67,
    ssStartAgeB: 67,
    ssBenefitBasisA: 'atClaim',
    ssBenefitBasisB: 'atClaim',
    spending: 70000,
    acaEnabled: true,
    rothConvEnabled: true,
    rothConvStartAge: retire,
    rothConvEndAge: 72,
    rothConvBracket: 22,
  };
}

// The 48 households' fields and names, in the fixed order: rate, then housing, then timing, then type.
export function drawSpecs() {
  const out = [];
  for (const rate of DRAW_RATES)
    for (const housing of DRAW_HOUSING)
      for (const retireIn of DRAW_TIMING)
        for (const type of DRAW_TYPES) {
          const g = { rate, housing, retireIn, type };
          out.push({ name: `${(rate * 100).toFixed(1)}% ${housing === 'rent' ? 'renter' : 'owner'} ${retireIn === 0 ? 'retires now' : 'retires in ' + retireIn} ${type}`, g });
        }
  return out;
}

// The balances at scale s as the five account fields [trad401kA, trad401kB, rothIraA, rothIraB, taxable], each rounded to $1,000:
// an invested total of s x $1,000,000 split 60% traditional (A's 401(k); a couple's halves), 10% Roth IRA, 30% taxable.
export function balancesAt(g, s, round = true) {
  const total = s * 1000000;
  const a = legacyToAccounts({ traditional: 0.6 * total, roth: 0.1 * total }, { singlePerson: g.type === 'single' });
  return [a.trad401kA, a.trad401kB, a.rothIraA, a.rothIraB, 0.3 * total].map((v) => (round ? Math.round(v / 1000) * 1000 : v));
}

// The patch of household `g` with the balances `b` (the five fields of balancesAt).
export function patchWith(g, b) {
  const [trad401kA, trad401kB, rothIraA, rothIraB, taxable] = b;
  return { ...templateOf(g), tradIraA: 0, tradIraB: 0, trad401kA, trad401kB, rothIraA, rothIraB, roth401kA: 0, roth401kB: 0, taxable };
}

// Calibrated by `node --conditions=us tests/history_draw_scan.mjs --calibrate` on 2026-12-11 (clock pinned 2026-06-15, tax year 2026):
// each household's balances [trad401kA, trad401kB, rothIraA, rothIraB, taxable] at its rate, rounded to $1,000, in drawSpecs() order.
// `netRate` (in g) is the draw net of Social Security in the first year all of it is paid, a label only.
const CALIBRATED = [
  { balances: [1341000, 0, 223000, 0, 670000], netRate: 0.035 }, // 3.5% renter retires now single (rate 0.0350)
  { balances: [915000, 915000, 153000, 153000, 915000], netRate: 0.0199 }, // 3.5% renter retires now couple (rate 0.0350)
  { balances: [1194000, 0, 199000, 0, 597000], netRate: 0.035 }, // 3.5% renter retires in 3 single (rate 0.0350)
  { balances: [794000, 794000, 132000, 132000, 794000], netRate: 0.0205 }, // 3.5% renter retires in 3 couple (rate 0.0350)
  { balances: [1110000, 0, 185000, 0, 555000], netRate: 0.035 }, // 3.5% renter retires in 5 single (rate 0.0350)
  { balances: [724000, 724000, 121000, 121000, 724000], netRate: 0.0205 }, // 3.5% renter retires in 5 couple (rate 0.0350)
  { balances: [1279000, 0, 213000, 0, 639000], netRate: 0.035 }, // 3.5% owner retires now single (rate 0.0350)
  { balances: [884000, 884000, 147000, 147000, 884000], netRate: 0.0184 }, // 3.5% owner retires now couple (rate 0.0350)
  { balances: [1104000, 0, 184000, 0, 552000], netRate: 0.035 }, // 3.5% owner retires in 3 single (rate 0.0350)
  { balances: [749000, 749000, 125000, 125000, 749000], netRate: 0.0187 }, // 3.5% owner retires in 3 couple (rate 0.0350)
  { balances: [1003000, 0, 167000, 0, 502000], netRate: 0.035 }, // 3.5% owner retires in 5 single (rate 0.0350)
  { balances: [670000, 670000, 112000, 112000, 670000], netRate: 0.0187 }, // 3.5% owner retires in 5 couple (rate 0.0350)
  { balances: [1172000, 0, 195000, 0, 586000], netRate: 0.0399 }, // 4.0% renter retires now single (rate 0.0399)
  { balances: [797000, 797000, 133000, 133000, 797000], netRate: 0.0236 }, // 4.0% renter retires now couple (rate 0.0401)
  { balances: [1043000, 0, 174000, 0, 521000], netRate: 0.04 }, // 4.0% renter retires in 3 single (rate 0.0400)
  { balances: [690000, 690000, 115000, 115000, 690000], netRate: 0.0242 }, // 4.0% renter retires in 3 couple (rate 0.0401)
  { balances: [969000, 0, 162000, 0, 485000], netRate: 0.0399 }, // 4.0% renter retires in 5 single (rate 0.0399)
  { balances: [628000, 628000, 105000, 105000, 628000], netRate: 0.0243 }, // 4.0% renter retires in 5 couple (rate 0.0400)
  { balances: [1116000, 0, 186000, 0, 558000], netRate: 0.04 }, // 4.0% owner retires now single (rate 0.0400)
  { balances: [772000, 772000, 129000, 129000, 772000], netRate: 0.0217 }, // 4.0% owner retires now couple (rate 0.0400)
  { balances: [964000, 0, 161000, 0, 482000], netRate: 0.04 }, // 4.0% owner retires in 3 single (rate 0.0400)
  { balances: [651000, 651000, 108000, 108000, 651000], netRate: 0.0221 }, // 4.0% owner retires in 3 couple (rate 0.0401)
  { balances: [874000, 0, 146000, 0, 437000], netRate: 0.04 }, // 4.0% owner retires in 5 single (rate 0.0400)
  { balances: [580000, 580000, 97000, 97000, 580000], netRate: 0.0221 }, // 4.0% owner retires in 5 couple (rate 0.0401)
  { balances: [1037000, 0, 173000, 0, 518000], netRate: 0.045 }, // 4.5% renter retires now single (rate 0.0450)
  { balances: [707000, 707000, 118000, 118000, 707000], netRate: 0.0273 }, // 4.5% renter retires now couple (rate 0.0450)
  { balances: [924000, 0, 154000, 0, 462000], netRate: 0.045 }, // 4.5% renter retires in 3 single (rate 0.0450)
  { balances: [611000, 611000, 102000, 102000, 611000], netRate: 0.0282 }, // 4.5% renter retires in 3 couple (rate 0.0450)
  { balances: [857000, 0, 143000, 0, 428000], netRate: 0.0451 }, // 4.5% renter retires in 5 single (rate 0.0451)
  { balances: [555000, 555000, 93000, 93000, 555000], netRate: 0.0283 }, // 4.5% renter retires in 5 couple (rate 0.0450)
  { balances: [989000, 0, 165000, 0, 495000], netRate: 0.045 }, // 4.5% owner retires now single (rate 0.0450)
  { balances: [684000, 684000, 114000, 114000, 684000], netRate: 0.0252 }, // 4.5% owner retires now couple (rate 0.0450)
  { balances: [851000, 0, 142000, 0, 426000], netRate: 0.0451 }, // 4.5% owner retires in 3 single (rate 0.0451)
  { balances: [575000, 575000, 96000, 96000, 575000], netRate: 0.0258 }, // 4.5% owner retires in 3 couple (rate 0.0451)
  { balances: [773000, 0, 129000, 0, 386000], netRate: 0.045 }, // 4.5% owner retires in 5 single (rate 0.0450)
  { balances: [513000, 513000, 85000, 85000, 513000], netRate: 0.0257 }, // 4.5% owner retires in 5 couple (rate 0.0449)
  { balances: [930000, 0, 155000, 0, 465000], netRate: 0.05 }, // 5.0% renter retires now single (rate 0.0500)
  { balances: [637000, 637000, 106000, 106000, 637000], netRate: 0.0313 }, // 5.0% renter retires now couple (rate 0.0499)
  { balances: [829000, 0, 138000, 0, 414000], netRate: 0.0501 }, // 5.0% renter retires in 3 single (rate 0.0501)
  { balances: [547000, 547000, 91000, 91000, 547000], netRate: 0.0325 }, // 5.0% renter retires in 3 couple (rate 0.0501)
  { balances: [773000, 0, 129000, 0, 386000], netRate: 0.0499 }, // 5.0% renter retires in 5 single (rate 0.0499)
  { balances: [496000, 496000, 83000, 83000, 496000], netRate: 0.0326 }, // 5.0% renter retires in 5 couple (rate 0.0500)
  { balances: [888000, 0, 148000, 0, 444000], netRate: 0.05 }, // 5.0% owner retires now single (rate 0.0500)
  { balances: [614000, 614000, 102000, 102000, 614000], netRate: 0.029 }, // 5.0% owner retires now couple (rate 0.0500)
  { balances: [764000, 0, 127000, 0, 382000], netRate: 0.05 }, // 5.0% owner retires in 3 single (rate 0.0500)
  { balances: [516000, 516000, 86000, 86000, 516000], netRate: 0.0296 }, // 5.0% owner retires in 3 couple (rate 0.0499)
  { balances: [694000, 0, 116000, 0, 347000], netRate: 0.0499 }, // 5.0% owner retires in 5 single (rate 0.0499)
  { balances: [457000, 457000, 76000, 76000, 457000], netRate: 0.0296 }, // 5.0% owner retires in 5 couple (rate 0.0500)
];

export function drawHouseholds() {
  const specs = drawSpecs();
  if (CALIBRATED.length !== specs.length) throw new Error(`draw households: ${CALIBRATED.length} calibrated, expected ${specs.length}`);
  return specs.map(({ name, g }, i) => {
    const { balances, netRate } = CALIBRATED[i];
    return { name, patch: patchWith(g, balances), g: { ...g, netRate } };
  });
}
