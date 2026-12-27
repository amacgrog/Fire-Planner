// The Roth IRA income limit (US, IRC 408A(c)(3)): the reduced limit and its ranges, then the year loop: what is over the limit
// stays in the year's cash flow, or takes the backdoor (Form 8606 pro rata) when the partner's box is on.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();

// Flat money (no returns, no inflation), one IRA type Roth, nothing else saved, spending under pay.
const FLAT = {
  taxable: 0, cash: 0, cashReserve: 0, spending: 20000, cliffGuardEnabled: false, returnRate: 0, bondReturn: 0, inflation: 0, hysaRate: 0,
  bondYears: 0, trad401kA: 0, trad401kB: 0, tradIraA: 0, tradIraB: 0, roth401kA: 0, roth401kB: 0, rothIraA: 0, rothIraB: 0, k401PctA: 0,
  k401PctB: 0, catchupPctA: 0, catchupPctB: 0, matchA: 0, matchB: 0, iraPctA: 100, iraPctB: 100, stateTax: 'tx', healthPremiumA: 0,
  healthPremiumB: 0, incomeGrowth: 0,
};
const SINGLE = { ...FLAT, singlePerson: true, filingStatus: 'single', ageA: 40, retireAgeA: 60, iraTypeA: 'roth' };
const COUPLE = { ...FLAT, filingStatus: 'mfj', ageA: 40, ageB: 40, retireAgeA: 60, retireAgeB: 60, iraTypeA: 'roth', iraTypeB: 'roth' };

async function runOf(patch) {
  const w = await world();
  await w.setState(patch);
  return (await engine(w)).simulateRaw();
}
const first = async (patch) => (await runOf(patch)).rows[0];

it('the reduced limit: Publication 590-A Worksheet 2-2 and the statute\'s rounding', async () => {
  const w = await world();
  const { iraDeductionLimit, rothIraRange } = await w.load('us/core/income/ira-deduction.js');
  // Pub 590-A (2025), Worksheet 2-2's illustrated example: $151,000 against $150,000-$165,000 leaves $6,540 of $7,000
  c.expect(iraDeductionLimit(7000, 151000, 150000, 165000)).toBe(6540);
  // 2026 (Notice 2025-67)
  c.expect(rothIraRange({ taxYear: 2026 }, 'single', false, 1)).toStrictEqual([153000, 168000]);
  c.expect(rothIraRange({ taxYear: 2026 }, 'hoh', false, 1)).toStrictEqual([153000, 168000]);
  c.expect(rothIraRange({ taxYear: 2026 }, 'mfj', false, 1)).toStrictEqual([242000, 252000]);
  c.expect(rothIraRange({ taxYear: 2026 }, 'qss', false, 1)).toStrictEqual([242000, 252000]);
  // two returns in the year: each files as single
  c.expect(rothIraRange({ taxYear: 2026 }, 'mfj', true, 1)).toStrictEqual([153000, 168000]);
  // the start is indexed, the $15,000 / $10,000 width never is (408A(c)(3)(D) names only the start)
  c.expect(rothIraRange({ taxYear: 2026 }, 'single', false, 2)).toStrictEqual([306000, 321000]);
  c.expect(rothIraRange({ taxYear: 2026 }, 'mfj', false, 2)).toStrictEqual([484000, 494000]);
});

it('a single person: under, inside, at the $200 floor and over the range', async () => {
  const at = (incomeA) => first({ ...SINGLE, incomeA });
  const under = await at(153000);
  c.expect(under.rothIraOver).toBe(undefined);
  c.expect(under.contribRoth).toBe(7500);
  // 7,500 x 7,500 / 15,000 = 3,750
  const mid = await at(160500);
  c.expect(mid.rothIraMagi).toBe(160500);
  c.expect(mid.rothIraOver).toBe(3750);
  c.expect(mid.contribRoth).toBe(3750);
  // $100 under the top: 50 left, raised to $200
  c.expect((await at(167900)).contribRoth).toBe(200);
  const over = await at(168000);
  c.expect(over.contribRoth).toBe(0);
  c.expect(over.rothIraOver).toBe(7500);
});

it('the box off: the money stays in the cash flow, exactly as if it had not been contributed', async () => {
  const over = await runOf({ ...SINGLE, incomeA: 230000, tradIraA: 200000 }),
    none = await runOf({ ...SINGLE, incomeA: 230000, tradIraA: 200000, iraPctA: 0 });
  c.expect(over.rows[0].reinvested).toBe(none.rows[0].reinvested);
  c.expect(over.rows[0].tax).toBe(none.rows[0].tax);
  c.expect(over.rows[0].backdoor).toBe(undefined);
  c.expect(over.rows.map((r) => r.total)).toStrictEqual(none.rows.map((r) => r.total));
});

it('the box on with no pre-tax money: all of it reaches the Roth IRA, tax-free', async () => {
  const P = { ...SINGLE, incomeA: 230000 },
    on = await first({ ...P, iraBackdoorA: true }),
    off = await first(P);
  c.expect(on.backdoor).toBe(7500);
  c.expect(on.backdoorTaxable).toBe(0);
  c.expect(on.tax).toBe(off.tax);
  c.expect(on.magiProxy).toBe(off.magiProxy);
  c.expect(on.roth).toBe(7500);
  c.expect(on.traditional).toBe(0);
  c.expect(on.iraBasis).toBe(0);
  c.expect(on.iraBasisRecovered).toBe(7500);
  c.expect(on.contribTraditional).toBe(7500);
  c.expect(on.contribRoth).toBe(0);
  c.expect(on.reinvested).toBe(off.reinvested - 7500);
});

it('the pro rata rule reads the balance and its basis', async () => {
  // Form 8606: 42,500 of pre-tax IRA money + 7,500 new: 7,500 / 50,000 = 15% free, 6,375 taxable
  const pre = await first({ ...SINGLE, incomeA: 230000, tradIraA: 42500, iraBackdoorA: true });
  c.expect(pre.backdoor).toBe(7500);
  c.expect(pre.backdoorTaxable).toBe(6375);
  c.expect(pre.rothIraTaxedA).toBe(6375);
  // the taxable part is income for everything but this limit (408A(c)(3)(B)(i))
  c.expect(pre.magiProxy).toBe(230000 + 6375);
  c.expect(pre.rothIraMagi).toBe(230000);
  c.expect(pre.iraBasis).toBe(7500 - 1125);
  // 40% of the 42,500 is basis: (17,000 + 7,500) / 50,000 = 49% free
  const basis = await first({ ...SINGLE, incomeA: 230000, tradIraA: 42500, tradIraBasisPctA: 40, iraBackdoorA: true });
  c.expect(basis.backdoorTaxable).toBe(7500 * (1 - 24500 / 50000));
  c.expect(Math.abs(basis.iraBasis - (24500 - 3675)) < 1e-6).toBe(true);
  // a 401(k) is outside the rule
  const k401 = await first({ ...SINGLE, incomeA: 230000, trad401kA: 200000, iraBackdoorA: true });
  c.expect(k401.backdoorTaxable).toBe(0);
  // inside the range only the part over the limit takes the backdoor
  const mid = await first({ ...SINGLE, incomeA: 160500, tradIraA: 42500, iraBackdoorA: true });
  c.expect(mid.contribRoth).toBe(3750);
  c.expect(mid.backdoor).toBe(3750);
  c.expect(mid.backdoorTaxable).toBe(3750 * (1 - 3750 / 46250));
});

it('a couple: one household MAGI, partner by partner', async () => {
  // 247,000: half of each 7,500
  const both = await first({ ...COUPLE, incomeA: 147000, incomeB: 100000 });
  c.expect(both.rothIraOverA).toBe(3750);
  c.expect(both.rothIraOverB).toBe(3750);
  c.expect(both.contribRoth).toBe(7500);
  // only B ticks the box, and only B's own IRA counts (A's 200,000 does not)
  const b = await first({ ...COUPLE, incomeA: 160000, incomeB: 100000, tradIraA: 200000, iraBackdoorB: true });
  c.expect(b.rothIraOver).toBe(15000);
  c.expect(b.backdoor).toBe(7500);
  c.expect(b.backdoorTaxable).toBe(0);
  c.expect(b.rothIraViaA).toBe(0);
  c.expect(b.rothIraViaB).toBe(7500);
  // A deducts a traditional IRA (nobody has a workplace plan): the MAGI adds the deduction back, so B is still over the limit
  const mixed = await first({ ...COUPLE, iraTypeA: 'traditional', incomeA: 152000, incomeB: 100000 });
  c.expect(mixed.iraDeducted).toBe(7500);
  c.expect(mixed.rothIraMagi).toBe(252000);
  c.expect(mixed.rothIraOverA).toBe(0);
  c.expect(mixed.rothIraOverB).toBe(7500);
  // one of each over both limits, both boxes on: A's nondeductible dollars and B's over-limit ones convert together
  const two = await first({ ...COUPLE, iraTypeA: 'traditional', k401TypeA: 'roth', k401PctA: 10, incomeA: 160000, incomeB: 100000, iraBackdoorA: true, iraBackdoorB: true });
  c.expect(two.iraNondeductible).toBe(7500);
  c.expect(two.backdoor).toBe(15000);
  c.expect(two.backdoorTaxable).toBe(0);
});

it('an unmarried couple: each partner\'s own MAGI against the single range', async () => {
  const r = await first({ ...COUPLE, filingStatus: 'single', incomeA: 180000, incomeB: 100000 });
  c.expect(r.rothIraOverA).toBe(7500);
  c.expect(r.rothIraOverB).toBe(0);
  c.expect(r.contribRoth).toBe(7500);
});

it('Social Security counts at 85%', async () => {
  // 68, working, on Social Security: 24,000 a year adds 20,400. 140,100 + 20,400 = 160,500
  const r = await first({ ...SINGLE, ageA: 68, retireAgeA: 70, incomeA: 140100, ssMonthlyA: 2000, ssStartAgeA: 67, ssCollectingA: true, ssBenefitBasisA: 'atClaim' });
  c.expect(r.ss).toBe(24000);
  c.expect(Math.abs(r.rothIraMagi - 160500) < 1e-6).toBe(true);
  c.expect(r.contribRoth).toBe(4300); // 8,600 x 7,500 / 15,000
});

it('the limit rises with inflation, its width does not', async () => {
  // pay and the start both grow 10%: 156,000 is $3,000 over 153,000; next year 171,600 is $3,300 over 168,300
  const R = await runOf({ ...SINGLE, incomeA: 156000, inflation: 10, incomeGrowth: 10, dividendYield: 0 });
  c.expect(R.rows[0].rothIraOver).toBe(1500); // 7,500 x 3,000 / 15,000
  c.expect(Math.abs(R.rows[1].rothIraOver - 1810) < 1e-6).toBe(true); // 8,250 x 3,300 / 15,000 = 1,815, down to 1,810
});

it('a working year that draws from traditional money holds the limit at the MAGI it ends with', async () => {
  for (let incomeA = 110000; incomeA <= 150000; incomeA += 5000)
    for (const iraBackdoorA of [false, true]) {
      const r = await first({ ...SINGLE, ageA: 61, retireAgeA: 67, incomeA, spending: 120000, tradIraA: 900000, trad401kA: 900000, iraBackdoorA }),
        m = r.magiProxy - (r.backdoorTaxable ?? 0) - (r.conversionAmount ?? 0),
        left = m <= 153000 ? 8600 : m >= 168000 ? 0 : Math.min(8600, Math.max(200, 8600 - Math.floor((8600 * (m - 153000)) / 15000 / 10) * 10));
      // (one $10 step: the pass converges within a dollar)
      c.expect(Math.abs(r.contribRoth - left) <= 10, `${incomeA} ${iraBackdoorA}: ${r.contribRoth} against ${left} at ${m}`).toBe(true);
    }
});

it('a couple with both Roth IRAs over the limit and the boxes off settles too', async () => {
  // Inside the $10,000 joint range a dollar of MAGI removes $1.72 of the two contributions, which then pay part of the draw. The $10
  // rounding leaves no exact answer: within three steps for each partner (and clear of the top of the range, where the
  // last few hundred dollars would themselves push the income over it).
  let inside = 0;
  const pretax = { trad401kA: 1500000, trad401kB: 1500000 },
    brokerage = { taxable: 3000000, basisRatio: 10, dividendYield: 0 };
  for (const [name, P, from] of [['tx', { ...pretax, stateTax: 'tx' }, 157000], ['ca', { ...pretax, stateTax: 'ca' }, 142000], ['gains', brokerage, 170000]])
    for (let spending = from; spending <= from + 15000; spending += 2500) {
      const r = await first({ ...COUPLE, ageA: 61, ageB: 61, retireAgeA: 67, retireAgeB: 67, incomeA: 100000, incomeB: 100000, spending, ...P }),
        m = r.magiProxy - (r.conversionAmount ?? 0);
      if (m <= 242000 || m >= 251000) continue;
      inside++;
      const left = 2 * (8600 - Math.floor((8600 * (m - 242000)) / 10000 / 10) * 10);
      expect.soft(Math.abs(r.contribRoth - left), `${name} ${spending}: ${r.contribRoth} against ${left} at ${m}`).toBeLessThanOrEqual(60);
    }
  c.expect(inside >= 12, `${inside} years inside the range`).toBe(true);
});

it('a 72(t) IRA never converts: the money stays in the cash flow', async () => {
  // A is retired and paid under 72(t), with a part-time W-2 stream that funds a Roth IRA; B's pay puts the couple over the limit
  const job = { name: 'Job', owner: 'a', kind: 'wages', type: 'income', contribute: true, amount: 40000, startAge: 56, endAge: 60, personalPct: 100, deferralPct: 0 };
  const r = await first({ ...COUPLE, ageA: 56, ageB: 56, retireAgeA: 56, incomeA: 0, incomeB: 300000, iraPctB: 0, tradIraA: 100000, sepp72tIraA: true, incomeSources: [job], iraBackdoorA: true });
  c.expect(r.sepp72 > 0).toBe(true);
  c.expect(r.rothIraOverA).toBe(8600);
  c.expect(r.backdoor).toBe(undefined);
  c.expect(r.rothIraViaA).toBe(0);
  c.expect(r.contribTraditional).toBe(0);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(90);
});
