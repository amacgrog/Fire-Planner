// The premium before 65 estimated by state and age (healthcareMode 'state', US V353): the prices, every place the engine reads them, and that a
// typed premium gives what it gave. The expected prices are worked out by hand: KFF's 2026 average for a 40-year-old a month x 12 x
// the CMS factor at the age / the factor at 40 (Texas 661, federal 1.278; DC 610, 0.975; Massachusetts 494, 1.393; Utah 640, 1.479).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const cents = (x) => Math.round(x * 100) / 100;
const PERSON = {
  singlePerson: true, ageA: 55, retireAgeA: 55, lifeExpectancyA: 80, stateTax: 'tx', acaEnabled: false, healthcare: 12000, medicareYearly: 6000, children: [],
  incomeA: 0, incomeB: 0, spending: 30000, tenure: 'rent', rent: 0, cash: 0, taxable: 3000000, basisRatio: 100, dividendYield: 0, inflation: 0, medicalInflation: 0,
  ssMonthlyA: 0, ssMonthlyB: 0, tradIraA: 0, trad401kA: 0, rothIraA: 0, roth401kA: 0, ltcEnabled: false, rothConvEnabled: false, healthcareMode: 'state',
};
const COUPLE = { ...PERSON, singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyB: 85, tradIraB: 0, trad401kB: 0, rothIraB: 0, roth401kB: 0 };

async function setup(patch, year = 2026) {
  const w = await world();
  w.setTaxYear(year);
  const state = await w.setState(patch);
  return { w, state, ctx: await w.ctx(), P: await w.load('us/core/healthcare/premium-by-age.js') };
}
async function run(patch, year) {
  const s = await setup(patch, year);
  const { simulateWith } = await s.w.load('shared/core/projection/runs.js');
  return { ...s, sim: simulateWith(s.ctx) };
}
const at = (sim, age) => sim.rows.find((r) => r.age === age);

it('the price of one adult by state and age', async () => {
  for (const [stateTax, age, want] of [
    ['tx', 40, 7932], ['tx', 55, 13840.66], ['tx', 60, 16844.64], ['tx', 64, 18619.72],
    ['tx', 70, 18619.72], ['tx', 18, 6206.57], // held at the ends of the curve
    ['dc', 60, 15758.65], ['ma', 60, 10064.41], ['ma', 64, 10064.41], ['ut', 59, 15578.09], ['ut', 64, 15578.09],
    ['ny', 30, 9804], ['ny', 64, 9804], ['vt', 55, 15588],
  ]) {
    const { P, ctx } = await setup({ ...PERSON, stateTax });
    c.expect(cents(P.statePremium(ctx, age, 0)), `${stateTax} at ${age}`).toBe(want);
  }
  const { P, ctx } = await setup(PERSON, 2027);
  c.expect(cents(P.statePremium(ctx, 40, 0))).toBe(8844); // 737 x 12
  // a saved state the planner does not know: the country's average, $625 a month
  const odd = await setup({ ...PERSON, stateTax: 'zz' });
  c.expect(cents(odd.P.statePremium(odd.ctx, 40, 0))).toBe(7500);
  // KFF prints $15,914 for the US average at 60 in 2026 ($625 a month at 40)
  c.expect(Math.round(625 * 12 * P.ageFactor('tx', 60))).toBe(15927);
});

it('every state has a price in both years', async () => {
  const { w } = await setup(PERSON);
  const { STATE_RULES } = await w.load('us/core/tax/state-rules.js'),
    { US_2026, US_2027 } = await w.load('us/core/tax/year-tables.js');
  for (const T of [US_2026, US_2027]) {
    c.expect(Object.keys(T.premium40).sort()).toStrictEqual([...Object.keys(STATE_RULES), 'us'].sort());
    c.expect(Object.values(T.premium40).every((v) => v > 300 && v < 1400)).toBe(true);
  }
});

it('a year charges each partner at their own age, and stops at 65', async () => {
  const one = (await run(PERSON)).sim;
  c.expect(cents(at(one, 55).healthcare)).toBe(13840.66);
  c.expect(cents(at(one, 64).healthcare)).toBe(18619.72);
  c.expect(at(one, 65).healthcare).toBe(6000);
  c.expect(cents(at(one, 64).premiumFull)).toBe(18619.72);
  c.expect('premiumFull' in at(one, 65)).toBe(false);
  const two = (await run(COUPLE)).sim;
  c.expect(cents(at(two, 55).healthcare)).toBe(30685.3); // 13,840.66 + 16,844.64
  c.expect([cents(at(two, 55).premiumFullA), cents(at(two, 55).premiumFullB)]).toStrictEqual([13840.66, 16844.64]);
  c.expect([cents(at(two, 60).premiumFullA), at(two, 60).premiumFullB]).toStrictEqual([16844.64, 0]); // B is on Medicare
  c.expect(cents(at(two, 60).healthcare)).toBe(19844.64); // A at 60, and B at 65 on half of the Medicare cost
  c.expect(cents(at(two, 60).premiumFull)).toBe(16844.64);
  c.expect(cents(at(two, 60).premiumPaid)).toBe(16844.64); // B's Medicare is not in it
  const late = (await run({ ...PERSON, retireAgeA: 60, incomeA: 50000 })).sim;
  c.expect('premiumFull' in at(late, 59)).toBe(false);
  c.expect(cents(at(late, 60).premiumFull)).toBe(16844.64);
});

it('it follows a move and grows with prices', async () => {
  const moved = (await run({ ...PERSON, stateMoves: [{ state: 'ny', age: 60 }] })).sim;
  c.expect(cents(at(moved, 59).healthcare)).toBe(16155.71);
  c.expect(cents(at(moved, 60).healthcare)).toBe(9804);
  const grown = (await run({ ...PERSON, inflation: 3, medicalInflation: 1 })).sim;
  c.expect(cents(at(grown, 56).healthcare)).toBe(15063.48); // 14,479.94 x 1.03 x 1.01
});

it('after a death only the survivor is priced', async () => {
  const { sim } = await run({ ...COUPLE, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 62 });
  const row = sim.rows.find((r) => r.ageB === 63);
  c.expect(cents(row.healthcare)).toBe(cents(7932 * 2.548 / 1.278)); // A at 58 alone
});

it('the credit is taken against the price at the age', async () => {
  const { sim } = await run({ ...PERSON, acaEnabled: true, pensionCoverage: 'a', pensionYearlyA: 40000, pensionStartAgeA: 55 });
  for (const age of [55, 64]) {
    const r = at(sim, age);
    c.expect(r.healthcare < r.premiumFull).toBe(true);
    c.expect(r.premiumPaid).toBe(r.healthcare);
  }
  c.expect(at(sim, 55).magiProxy).toBe(40000);
  c.expect(cents(at(sim, 55).healthcare)).toBe(3443.99); // 255.59% of $15,650: 8.44 + 1.52 x 5.59 / 50 = 8.610% of 40,000
  // over four times the poverty line the full price is charged, at each age
  const over = (await run({ ...PERSON, acaEnabled: true, pensionCoverage: 'a', pensionYearlyA: 90000, pensionStartAgeA: 55 })).sim;
  c.expect(cents(at(over, 64).healthcare)).toBe(18619.72);
  c.expect(at(over, 64).premiumPaid).toBe(at(over, 64).premiumFull);
});

it('the typed amount is never read under the estimate, and the estimate never under a typed one', async () => {
  const a = (await run({ ...COUPLE, acaEnabled: true, healthcare: 0 })).sim,
    b = (await run({ ...COUPLE, acaEnabled: true, healthcare: 99999 })).sim;
  c.expect(a.rows).toStrictEqual(b.rows);
  c.expect(a.retirementExpense).toBe(b.retirementExpense);
  const typed = (await run({ ...COUPLE, healthcareMode: 'typed' })).sim;
  c.expect(at(typed, 55).healthcare).toBe(12000);
  c.expect(at(typed, 60).healthcare).toBe(6000 + 3000);
  c.expect(typed.rows.some((r) => 'premiumFull' in r)).toBe(false);
  const tx = (await run({ ...COUPLE, healthcareMode: 'nonsense' })).state;
  c.expect(tx.healthcareMode).toBe('typed');
});

it('the projected expense: the price at the age, then the Medicare cost', async () => {
  c.expect(cents((await run(PERSON)).sim.retirementExpense)).toBe(43840.66); // 30,000 + 13,840.66
  c.expect((await run({ ...PERSON, ageA: 66, retireAgeA: 66 })).sim.retirementExpense).toBe(36000);
  c.expect((await run({ ...PERSON, ageA: 66, retireAgeA: 66, healthcareMode: 'typed' })).sim.retirementExpense).toBe(42000); // the typed stand-in goes on
});

it('a nest egg counts the years before 65 once, and the Medicare cost for life', async () => {
  const egg = async (patch) => {
    const s = await run({ fiWithdrawalRate: 4, ...PERSON, ...patch });
    const { nestEggs } = await s.w.load('shared/core/analysis/nest-egg.js');
    return nestEggs(s.ctx, s.sim).retirement;
  };
  // Texas at 63 and 64: 18,321.80 + 18,619.72, less 6,000 each; (30,000 + 6,000) x 25
  const e63 = await egg({ ageA: 63, retireAgeA: 63 });
  c.expect(cents(e63.ongoing)).toBe(36000);
  c.expect(cents(e63.insurance)).toBe(24941.52);
  c.expect(cents(e63.total)).toBe(924941.52);
  // retiring one or two years later moves it by one year of premiums, not 25
  c.expect(cents((await egg({ ageA: 63, retireAgeA: 64 })).total)).toBe(912619.72);
  c.expect((await egg({ ageA: 63, retireAgeA: 65 })).total).toBe(900000);
  // a couple, A 63 and B 64: the first two plus B's one year, each less half of the Medicare cost
  c.expect(cents((await egg({ ...COUPLE, ageA: 63, retireAgeA: 63, ageB: 64, retireAgeB: 64 })).insurance)).toBe(46561.24);
  // B, 50, would stop at 66 but dies at 52: the plan is first retired in year 2, with A at 57. A's eight years and nothing of B's after the
  // death; the cost for life is the Medicare cost of both, as the projected expense leaves a death out
  const dies = { ...COUPLE, ageB: 50, retireAgeB: 66, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 52 };
  const widowed = await egg(dies);
  c.expect([widowed.year, cents(widowed.ongoing)]).toStrictEqual([2, 36000]);
  c.expect(cents(widowed.insurance)).toBe(112153.59);
  // a plan from 62 that ends at 63 pays for those two years only: 17,831.483 + 18,321.803 less 6,000 each
  c.expect(cents((await egg({ ageA: 62, retireAgeA: 62, lifeExpectancyA: 63 })).insurance)).toBe(24153.29);
  // typed: as before, the amount goes on for life
  const typed = await egg({ ageA: 63, retireAgeA: 63, healthcareMode: 'typed' });
  c.expect([typed.ongoing, typed.insurance, typed.total]).toStrictEqual([42000, 0, 1050000]);
});

it('two returns before a wedding: each partner at their own price', async () => {
  const { sim } = await run({ ...COUPLE, filingStatus: 'single', marryLater: true, marriageAgeA: 58 });
  c.expect(cents(at(sim, 55).healthcare)).toBe(30685.3);
  c.expect(cents(at(sim, 55).premiumPaid)).toBe(30685.3);
});

it('a part first year, Medicaid, and a partner with an IRMAA charge', async () => {
  const stub = (await run({ ...PERSON, planStartMonth: 7 })).sim.rows[0];
  c.expect(cents(stub.premiumFull)).toBe(13840.66); // the whole year's price
  c.expect(cents(stub.premiumPaid)).toBe(13840.66);
  c.expect(stub.healthcare < 13840).toBe(true);
  const free = (await run({ ...PERSON, stateTax: 'wa', acaEnabled: true, medicaidWhenEligible: true })).sim.rows[0];
  c.expect([free.healthcare, free.premiumPaid]).toStrictEqual([0, 0]);
  const rich = (await run({ ...COUPLE, ageB: 66, retireAgeB: 66, lifeExpectancyB: 90, pensionCoverage: 'a', pensionYearlyA: 400000, pensionStartAgeA: 55 })).sim;
  const r = at(rich, 58);
  c.expect(r.healthcare > r.premiumFull + 3000.01).toBe(true); // half of the Medicare cost and a surcharge
  c.expect(cents(r.premiumPaid)).toBe(cents(r.premiumFull));
});

it('children are not priced', async () => {
  const { sim } = await run({ ...PERSON, children: [{ birthYear: 2015 }] });
  c.expect(cents(at(sim, 55).healthcare)).toBe(13840.66);
});

it('the bridge to 59 and a half counts the dearer years', async () => {
  const { w, ctx } = await setup({ ...PERSON, ageA: 57, retireAgeA: 57, ssMonthlyA: 0 });
  const { bridgeNeed } = await w.load('us/core/cliff-plan/solver.js');
  const at57 = { year: 0, age: 57, ageB: null, singlePerson: true, factor: 1, reserveSpend: 50000, wagesTo: null };
  c.expect(bridgeNeed(ctx, at57)).toStrictEqual({ early: 100000, late: 0 });
  // Texas 15,125.42 at 57, 15,814.35 at 58 and 16,155.71 at 59: 688.93 + 1,030.29 more
  c.expect(cents(bridgeNeed(ctx, { ...at57, covered: { a: true, b: false, paid: 1 } }).early)).toBe(101719.22);
  c.expect(cents(bridgeNeed(ctx, { ...at57, covered: { a: true, b: false, paid: 0.5 } }).early)).toBe(100859.61);
  // a partner who reaches 65 inside the bridge: half of the Medicare cost in full, against the share paid of the premium.
  // B at 64 pays 18,619.72 x 0.2 = 3,723.94, then 3,000 from next year: 723.94 less in each of two years; A's rise x 0.2 = 343.84
  const two = await setup({ ...COUPLE, ageA: 57, retireAgeA: 57, ageB: 64, retireAgeB: 64 });
  const T = await two.w.load('us/core/cliff-plan/solver.js');
  c.expect(cents(T.bridgeNeed(two.ctx, { ...at57, ageB: 64, singlePerson: false, covered: { a: true, b: true, paid: 0.2 } }).early)).toBe(98895.96);
  const typed = await setup({ ...PERSON, ageA: 57, retireAgeA: 57, ssMonthlyA: 0, healthcareMode: 'typed' });
  const S = await typed.w.load('us/core/cliff-plan/solver.js');
  c.expect(S.bridgeNeed(typed.ctx, { ...at57, covered: { a: true, b: false, paid: 1 } })).toStrictEqual({ early: 100000, late: 0 });
});

it('saved plans stay fresh and the Monte Carlo paths stay', async () => {
  const { w, state } = await setup({ ...PERSON, healthcareMode: 'typed' });
  const { planFingerprintJson } = await w.load('us/core/cliff-plan/plan-fingerprint.js'),
    { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const { healthcareMode, ...before } = state,
    on = { ...state, healthcareMode: 'state' };
  c.expect(planFingerprintJson(state)).toBe(planFingerprintJson(before));
  c.expect(planFingerprintJson(on) === planFingerprintJson(state)).toBe(false);
  for (const s of [before, on]) c.expect(monteCarloSeed(2026, 500, s)).toBe(monteCarloSeed(2026, 500, state));
});

it('a new plan does not ask for a premium it estimates', async () => {
  const { w, state } = await setup(PERSON);
  const { SETUP_ITEMS } = await w.load('us/core/inputs/setup-items.js');
  const item = SETUP_ITEMS.find((i) => i.id === 'healthcare'), closed = () => false;
  c.expect(item.applies(state, closed)).toBe(false);
  c.expect(item.applies({ ...state, healthcareMode: 'typed' }, closed)).toBe(true);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(85);
});
