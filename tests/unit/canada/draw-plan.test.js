// Canada's draw order, income line, yearly plan and plan search (V154): hand-computed draws at zero returns, the plan's guard, money
// conserved under random plans, and what the searches promise.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
// Retired at 60, no income or tax-bearing return: 40,000 a year out of the savings. The non-registered account has no gain.
const HH = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, incomeA: 0, incomeB: 0, incomeGrowth: 0, spending: 40000, spendingChanges: [], tenure: 'rent', rent: 0, rentGrowth: 0,
  rrspA: 600000, tfsaA: 300000, taxable: 300000, basisRatio: 100, cash: 0, cashReserve: 0, fhsa: 0, bondYears: 0, province: 'ab',
  returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0, inflation: 0, medicalInflation: 0, healthcare: 0, healthPremiumA: 0, ltcEnabled: false,
  cppMonthlyA: 0, cppMonthlyB: 0, oasMonthlyA: 0, oasMonthlyB: 0, pensionYearlyA: 0, pensionYearlyB: 0, meltdownEnabled: false, survivorEnabled: false,
  guardrailsEnabled: false, smoothWithdrawals: false, incomeSources: [], loans: [], children: [],
};
const PLAN = (years) => ({ v: 1, goal: 'endValue', madeFor: 'x', years });
async function setup(patch = {}) {
  const w = await world();
  const s = await w.setState({ ...HH, ...patch });
  return { w, s, e: await engine(w) };
}
const run = async (patch) => (await setup(patch)).e.simulateRaw();
const drain = (g) => {
  let x = g.next();
  while (!x.done) x = g.next();
  return x.value;
};
const cents = (n) => Math.round(n * 100) / 100;

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(81);
});

it('the settings are guarded, and leave the Monte Carlo paths alone', async () => {
  const { w, s } = await setup();
  const { normalizeState } = await w.load('canada/core/inputs/normalize-state.js');
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect([s.drawOrder, s.drawLine, s.drawPlan]).toStrictEqual(['taxable', 'none', null]);
  const odd = normalizeState({ drawOrder: 'x', drawLine: 7, drawPlan: { v: 1 } });
  c.expect([odd.drawOrder, odd.drawLine, odd.drawPlan]).toStrictEqual(['taxable', 'none', null]);
  const ok = PLAN({ 60: { line: 'oas' } });
  c.expect(normalizeState({ drawPlan: ok }).drawPlan).toBe(ok);
  for (const years of [{}, { 60: {} }, { x: { line: 'oas' } }, { 60: { line: 'nope' } }, { 60: { melt: 'zero' } }, { 60: { other: 1 } }, [], null])
    c.expect(normalizeState({ drawPlan: PLAN(years) }).drawPlan).toBe(null);
  c.expect(monteCarloSeed(2026, 500, { ...s, drawOrder: 'rrsp', drawLine: 'oas', drawPlan: ok })).toBe(monteCarloSeed(2026, 500, s));
});

it('the default draws non-registered, then RRSP, then TFSA', async () => {
  const r = (await run()).rows;
  c.expect(r[0].traditionalWithdrawn).toBe(0);
  c.expect(r[12].traditionalWithdrawn > 0).toBe(true);
  c.expect(cents(r[8].roth)).toBe(300000);
});

it('RRSP first drains the RRSP before the other accounts', async () => {
  const r = (await run({ drawOrder: 'rrsp' })).rows;
  c.expect(r[0].taxableWithdrawn).toBe(0);
  c.expect(cents(r[5].taxable)).toBe(300000);
  c.expect(r[0].traditionalWithdrawn > 40000).toBe(true); // the draw also pays its own tax
});

it('a line stops the RRSP draw at one income, in both orders and both withdrawal strategies', async () => {
  // The basic personal amount, 16,452 in 2026; no other income, so the draw is the line itself.
  const first = (await run({ drawOrder: 'rrsp', drawLine: 'basic' })).rows;
  c.expect(cents(first[0].traditionalWithdrawn)).toBe(16452);
  c.expect(first[0].taxableWithdrawn > 20000).toBe(true);
  // Non-registered first: the RRSP waits until it runs out, then stops at the line and the TFSA pays the rest.
  const second = (await run({ drawLine: 'basic' })).rows,
    after = second.find((x) => x.taxable < 1 && x.age > 60 && x.taxableWithdrawn === 0);
  c.expect(second[0].traditionalWithdrawn).toBe(0);
  c.expect(cents(after.traditionalWithdrawn)).toBe(16452);
  c.expect(after.rothWithdrawn > 0).toBe(true);
  const { e } = await setup({ drawOrder: 'rrsp', drawLine: 'basic' });
  const hist = e.simulateHistoricalRaw(() => [2000, 0, 0, 0, 0]);
  c.expect(cents(hist.rows[0].traditionalWithdrawn)).toBe(16452);
});

it('the zero line leaves the RRSP for last, and money above a line is used before spending goes unpaid', async () => {
  const r = await run({ drawLine: 'zero' });
  // 600,000 outside the RRSP pays 40,000 a year less the credits for 15 years and more; the RRIF minimum starts at 71.
  c.expect(r.rows.slice(0, 11).every((x) => x.traditionalWithdrawn === 0)).toBe(true);
  const only = { taxable: 0, tfsaA: 0, rrspA: 900000 };
  const plain = await run(only),
    zero = await run({ ...only, drawLine: 'zero' });
  c.expect(zero.depletedAge).toBe(plain.depletedAge);
  c.expect(zero.rows.map((x) => cents(x.total))).toStrictEqual(plain.rows.map((x) => cents(x.total)));
});

it('the lines follow inflation', async () => {
  const r = (await run({ drawOrder: 'rrsp', drawLine: 'basic', inflation: 2, spending: 60000 })).rows;
  c.expect(cents(r[3].traditionalWithdrawn)).toBe(cents(16452 * 1.02 ** 3));
});

it('a couple stops when the first partner reaches the line', async () => {
  // Partner A holds three quarters of the money, so takes three quarters of every draw: 16,452 / 0.75.
  const two = { singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyB: 90, rrspA: 450000, rrspB: 150000, tfsaB: 0, spending: 80000, drawOrder: 'rrsp', drawLine: 'basic' };
  c.expect(cents((await run(two)).rows[0].traditionalWithdrawn)).toBe(21936);
  c.expect(cents((await run({ ...two, rrspA: 600000, rrspB: 0 })).rows[0].traditionalWithdrawn)).toBe(16452);
  c.expect(cents((await run({ ...two, rrspA: 0, rrspB: 600000 })).rows[0].traditionalWithdrawn)).toBe(16452);
});

it('a yearly plan rules the ages it names, and the settings the rest', async () => {
  const r = (await run({ drawPlan: PLAN({ 61: { order: 'rrsp', line: 'basic' }, 62: { melt: 'b14' }, 64: { melt: 'none' } }), meltdownEnabled: true, meltdownStartAge: 63, meltdownEndAge: 64, meltdownBracket: 14 })).rows;
  // (what a meltdown pays of the year is inside traditionalWithdrawn)
  c.expect(r.slice(0, 5).map((x) => cents(x.traditionalWithdrawn - (x.meltdownSpent ?? 0)))).toStrictEqual([0, 16452, 0, 0, 0]);
  c.expect(r.slice(0, 5).map((x) => cents(x.meltdown))).toStrictEqual([0, 0, 58523, 58523, 0]);
});

it('what a sale raised over the need goes to cash', async () => {
  const { w } = await setup();
  const { bankOvershoot } = await w.load('canada/core/withdrawals/strategies.js');
  const wd = { need: -80, bal: { cash: 5 } };
  c.expect(bankOvershoot(wd)).toBe(80);
  c.expect([wd.need, wd.bal.cash]).toStrictEqual([0, 85]);
  const tiny = { need: -0.001, bal: { cash: 5 } };
  c.expect(bankOvershoot(tiny)).toBe(0);
  c.expect(tiny.bal.cash).toBe(5);
});

it('random plans conserve money', async () => {
  let seed = 7;
  const pick = (list) => list[(seed = (seed * 1103515245 + 12345) & 0x7fffffff) % list.length];
  const lines = ['none', 'zero', 'basic', 'age', 'b14', 'oas', 'b20', 'b26'],
    melts = ['none', 'basic', 'age', 'b14', 'oas'];
  for (let i = 0; i < 12; i++) {
    const years = {};
    for (let a = 60; a <= 90; a++) years[a] = { order: pick(['taxable', 'rrsp']), line: pick(lines), melt: pick(melts) };
    const patch = { drawPlan: PLAN(years), basisRatio: pick([100, 60]), smoothWithdrawals: pick([true, false]), oasMonthlyA: 700, oasStartAgeA: 65, cppMonthlyA: 900, cppStartAgeA: 65, province: pick(['ab', 'on', 'qc']) };
    const r = (await run(patch)).rows;
    let worst = 0;
    for (let y = 1; y < r.length; y++) {
      const x = r[y];
      worst = Math.max(worst, Math.abs(x.total - r[y - 1].total - (x.ss + x.benefits + x.shortfall - x.expenses - x.tax)));
    }
    c.expect(worst < 0.05 ? 'ok' : `case ${i}: off by ${worst}`).toBe('ok');
  }
});

const RICH = { rrspA: 900000, tfsaA: 100000, taxable: 200000, basisRatio: 70, spending: 60000, returnRate: 5, inflation: 2, dividendYield: 2, bondYears: 3, province: 'on', cppMonthlyA: 1000, oasMonthlyA: 762.5 };
async function searchWorld(patch) {
  const { w, s, e } = await setup({ ...RICH, ...patch });
  const { stateContextFor } = await w.load('shared/ui/results/state-context.js');
  return { w, s, e, contextFor: stateContextFor(), ...(await w.load('canada/core/optimizer/plan-search.js')), ...(await w.load('canada/core/withdrawals/draw-plan.js')) };
}

it('the estate search beats the settings, and its plan replays to the same estate', async () => {
  const S = await searchWorld({});
  const r = drain(S.searchPlanSteps(S.s, S.contextFor, {}));
  c.expect(r.winner).toBe('search');
  c.expect(r.gain > 1000).toBe(true);
  c.expect(S.isValidDrawPlan(PLAN(r.years))).toBe(true);
  c.expect(S.planBeats(r.best, r.now)).toBe(true);
  // With the plan applied the settings and the plan are both runs of the same engine: the plan is today's, worth what the search said.
  const again = drain(S.searchPlanSteps({ ...S.s, drawPlan: PLAN(r.years) }, S.contextFor, { budget: 2 }));
  c.expect(again.now.value).toBe(r.best.value);
  c.expect(again.winner).toBe('current');
  c.expect(again.gain).toBe(0);
});

it('the deeper search is checked against market history', async () => {
  const S = await searchWorld({});
  const r = drain(S.searchPlanSteps(S.s, S.contextFor, { deep: true, budget: 900 }));
  c.expect(r.deep.stats.now.n > 50).toBe(true);
  c.expect(typeof r.deep.holds).toBe('boolean');
});

it('a history goal never ends worse on its own first count, nor sooner on the plan', async () => {
  const S = await searchWorld({ spending: 66000 });
  for (const ranking of ['histSurvive', 'histWorst']) {
    const r = drain(S.historySearchSteps(S.s, S.contextFor, { ranking }));
    c.expect(r.status).toBe('ok');
    c.expect(ranking === 'histSurvive' ? r.stats.best.survived >= r.stats.now.survived : r.stats.best.worst10 >= r.stats.now.worst10).toBe(true);
    c.expect((r.best.depletedAge ?? Infinity) >= (r.now.depletedAge ?? Infinity)).toBe(true);
  }
  c.expect(drain(S.historySearchSteps({ ...S.s, marketScenario: {} }, S.contextFor, { ranking: 'histWorst' })).status).toBe('scenario');
});

it('an RRSP draw that nets more than the need keeps the rest as cash', async () => {
  // The GIS starts in a step as the RRSP income falls under its limit. At zero returns the savings move by exactly the year's cash flow.
  for (const patch of [{ drawOrder: 'rrsp' }, { drawLine: 'b14', drawOrder: 'rrsp' }, { taxable: 0 }]) {
    const { e } = await setup({ ageA: 75, retireAgeA: 75, lifeExpectancyA: 95, rrspA: 300000, taxable: 500000, spending: 25000, ...patch });
    for (const out of [e.simulateRaw(), e.simulateHistoricalRaw(() => [2000, 0, 0, 0, 0])]) {
      const r = out.rows;
      let worst = 0;
      for (let i = 1; i < r.length; i++) worst = Math.max(worst, Math.abs(r[i].total - r[i - 1].total - (r[i].ss + r[i].benefits + r[i].shortfall - r[i].expenses - r[i].tax)));
      c.expect(worst < 0.02).toBe(true);
    }
  }
});

it('with smooth withdrawals a line sends the RRSP share above it to the non-registered account, then the TFSA', async () => {
  const r = (await run({ smoothWithdrawals: true, drawLine: 'zero' })).rows;
  c.expect(r[0].traditionalWithdrawn).toBe(0);
  c.expect(cents(r[0].roth)).toBe(300000);
  c.expect(cents(r[5].roth)).toBe(300000);
  const S = await searchWorld({ smoothWithdrawals: true });
  c.expect(S.drawPlanPhases({ 60: { order: 'rrsp', line: 'oas' } }, S.s)[0].text).toBe('non-registered and RRSP split by balance, the RRSP up to the income where OAS recovery starts, then TFSA');
});

it('a part first year whose meltdown raises the benefits leaves no negative cash', async () => {
  const { e } = await setup({ ageA: 55, retireAgeA: 55, province: 'ns', rrspA: 50000, tfsaA: 0, taxable: 500000, spending: 25000, smoothWithdrawals: true, planStartMonth: 11, drawPlan: PLAN({ 55: { melt: 'basic' } }) });
  const out = e.simulateRaw();
  c.expect(out.rows.every((x) => x.cash >= 0)).toBe(true);
  c.expect(out.depletedAge === null || out.depletedAge > 60).toBe(true);
});

it('a plan reads as age ranges, and its fingerprint follows the inputs that matter', async () => {
  const S = await searchWorld({});
  const phases = S.drawPlanPhases({ 60: { line: 'zero' }, 61: { line: 'zero' }, 62: { order: 'rrsp', line: 'oas', melt: 'b14' } }, S.s);
  c.expect(phases.map((p) => [p.from, p.to])).toStrictEqual([[60, 61], [62, 62]]);
  c.expect(phases[1].text).toBe('RRSP first up to the income where OAS recovery starts, then non-registered and TFSA; melt the RRSP down to fill the top of the 14% bracket');
  const f = S.drawPlanFingerprint(S.s);
  c.expect(S.drawPlanFingerprint({ ...S.s, drawPlan: PLAN({ 60: { line: 'oas' } }), guidanceGoals: ['x'] })).toBe(f);
  c.expect(S.drawPlanFingerprint({ ...S.s, spending: 1 }) === f).toBe(false);
});
