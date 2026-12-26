// Already widowed (Canada): the CPP survivor's pension from the first year, the Allowance for the Survivor and the start-age search, by hand.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(19);
});
const HH = {
  singlePerson: true, ageA: 58, retireAgeA: 58, lifeExpectancyA: 70, spending: 30000, tenure: 'rent', rent: 0, rentGrowth: 0, inflation: 0, returnRate: 0, bondReturn: 0, hysaRate: 0,
  dividendYield: 0, taxable: 0, cash: 0, cashReserve: 0, fhsa: 0, rrspA: 0, tfsaA: 900000, bondYears: 0, healthcare: 0, healthPremiumA: 0, province: 'ab',
  cppMonthlyA: 600, cppStartAgeA: 62, cppBenefitBasisA: 'at65', oasMonthlyA: 700, oasStartAgeA: 65, oasBenefitBasisA: 'at65', cppWidowed: true, cppLateSpouseMonthly: 1000,
  pensionYearlyA: 0, meltdownEnabled: false, survivorEnabled: false,
};
const cents = (x) => Math.round(x * 100);
async function rowsOf(patch = {}) {
  const w = await world();
  await w.setState({ ...HH, ...patch });
  return (await engine(w)).simulateRaw().rows;
}

it("a year of CPP: the survivor's pension from today, then with their own", async () => {
  const rows = await rowsOf(),
    month = (age) => cents(rows[age - 58].ss / 12);
  c.expect(month(58)).toBe(61317); // 238.17 + 37.5% of 1,000
  // From 62: their own 600 x 0.784 (36 months x 0.6% off) = 470.40; 238.17; 375 less 40% of 375 = 225; the 150 taken off is not
  // reduced by the early start, 150 x 0.216 = 32.40.
  c.expect(month(62)).toBe(96597);
  // 65: 470.40 + 600 - 240 + 240 x 0.216 = 882.24, and OAS of 700.
  c.expect(month(65)).toBe(158224);
  const alone = await rowsOf({ cppWidowed: false });
  c.expect([alone[0].ss, cents(alone[4].ss / 12), cents(alone[7].ss / 12)]).toStrictEqual([0, 47040, 117040]);
});

it('read only for a single person, and only while ticked', async () => {
  const couple = { singlePerson: false, ageB: 58, retireAgeB: 58, lifeExpectancyB: 70 };
  c.expect(JSON.stringify(await rowsOf(couple))).toBe(JSON.stringify(await rowsOf({ ...couple, cppWidowed: false, cppLateSpouseMonthly: 0 })));
  c.expect(JSON.stringify(await rowsOf({ cppWidowed: false }))).toBe(JSON.stringify(await rowsOf({ cppWidowed: false, cppLateSpouseMonthly: 0 })));
});

it('the Allowance for the Survivor from 60 to 64, and GIS from 65', async () => {
  // No CPP at all: the whole Allowance, 20,714.16 a year (ESDC, October to December 2026), and none for a person who is not widowed.
  const none = { cppMonthlyA: 0, cppLateSpouseMonthly: 0 },
    rows = await rowsOf(none),
    alone = await rowsOf({ ...none, cppWidowed: false });
  c.expect(rows.map((r) => cents(r.benefitAllowance)).slice(0, 8)).toStrictEqual([0, 0, 2071416, 2071416, 2071416, 2071416, 2071416, 0]);
  c.expect(alone.every((r) => r.benefitAllowance === 0)).toBe(true);
  c.expect(rows[7].benefitGis > 0 && rows[7].benefitGis === alone[7].benefitGis).toBe(true);
  // The survivor's pension is income: at 60, 7,358.04 a year is on the table's line from 2,048 (19,190.16) to 10,464 (10,754.16).
  const paid = (await rowsOf())[2];
  c.expect(cents(paid.benefitAllowance)).toBe(cents(19190.16 - ((7358.04 - 2048) * (19190.16 - 10754.16)) / (10464 - 2048)));
});

it('a plan start month: what was paid before the start stays on the return', async () => {
  // July: half a year. Their own CPP starts at the plan's start, at 62: the return has six months at 613.17 and six at 965.97.
  const stub = await rowsOf({ ageA: 62, retireAgeA: 62, planStartMonth: 7 });
  c.expect(cents(stub[0].ss)).toBe(cents(965.97 * 6));
  const gross = (r) => r.grossIncome;
  c.expect(cents(gross(stub[0]))).toBe(cents(965.97 * 6 + 613.17 * 6));
  // The benefit cut takes the whole year, the months before the start with it.
  const cut = await rowsOf({ ageA: 62, retireAgeA: 62, planStartMonth: 7, benefitCutPct: 50, benefitCutYear: 2026 });
  c.expect(cents(gross(cut[0]))).toBe(cents((965.97 * 6 + 613.17 * 6) / 2));
});

it('the start-age card counts it, and the guards hold', async () => {
  const w = await world();
  const s = await w.setState({ ...HH, ageA: 60, retireAgeA: 60, lifeExpectancyA: 85, taxable: 0, tfsaA: 700000 });
  const { stateContextFor } = await w.load('shared/ui/results/state-context.js');
  const { claimSearchSteps } = await w.load('canada/core/optimizer/claim-search.js');
  const drain = (g) => {
    let x = g.next();
    while (!x.done) x = g.next();
    return x.value;
  };
  const widowed = drain(claimSearchSteps(s, stateContextFor())),
    alone = drain(claimSearchSteps({ ...s, cppWidowed: false }, stateContextFor()));
  c.expect(widowed.status).toBe('ok');
  c.expect(widowed.now.today > alone.now.today).toBe(true);
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const off = { ...s, cppWidowed: false, cppLateSpouseMonthly: 0 };
  c.expect(monteCarloSeed(2026, 500, s)).toBe(monteCarloSeed(2026, 500, off));
  const { drawPlanFingerprint } = await w.load('canada/core/withdrawals/draw-plan.js');
  const { cppWidowed, cppLateSpouseMonthly, ...before } = off;
  c.expect(drawPlanFingerprint(off)).toBe(drawPlanFingerprint(before));
  c.expect(drawPlanFingerprint(s) === drawPlanFingerprint(off)).toBe(false);
  const odd = await w.setState({ ...HH, cppWidowed: 'yes', cppLateSpouseMonthly: -5 });
  c.expect([odd.cppWidowed, odd.cppLateSpouseMonthly]).toStrictEqual([false, 0]);
});
