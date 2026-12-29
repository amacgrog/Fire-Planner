// Medicaid's work requirement from 2027 (US V335): a household MAGI of 80 hours a month at the federal minimum wage, $7.25 x 80 x 12 =
// $6,960 a year, meets it, earned or not (42 CFR 435.552(f), 91 FR June 3, 2026). The cost, its kind on the return, and the cliff plan's
// line at that income. Household: one person of 60 in Washington, a premium of 12,000, no child, no other income.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const AT = 6960, GROSS = 12000;
const PERSON = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, stateTax: 'wa', acaEnabled: true, acaEnhanced: false, medicaidWhenEligible: true,
  healthcare: GROSS, children: [], incomeA: 0, spending: 30000, tenure: 'rent', rent: 0, cash: 0, taxable: 300000, basisRatio: 100, dividendYield: 0,
  tradIraA: 300000, trad401kA: 0, rothIraA: 1000000, rothIraBasisA: 1000000, roth401kA: 0, rothConvEnabled: false, withdrawalMixEnabled: false,
};

async function costs(year, patch) {
  const w = await world();
  w.setTaxYear(year);
  await w.setState({ ...PERSON, ...patch });
  const aca = await w.load('us/core/healthcare/aca.js'), ctx = await w.ctx();
  return (magi, y = 0) => [aca.acaNetCost(ctx, magi, 1, GROSS, y), aca.acaCoverageKind(ctx, magi, 1, GROSS, y)];
}

it('from $6,960 of income Medicaid costs nothing; under it the full premium', async () => {
  const at = await costs(2027);
  c.expect(at(0)).toStrictEqual([GROSS, 2]);
  c.expect(at(AT - 0.01)).toStrictEqual([GROSS, 2]);
  c.expect(at(AT)).toStrictEqual([0, 3]);
  c.expect(at(20000)).toStrictEqual([0, 3]);
  // the dollar amount does not rise with prices: the same line fifteen years on
  c.expect(at(AT - 0.01, 15)).toStrictEqual([GROSS, 2]);
  c.expect(at(AT, 15)).toStrictEqual([0, 3]);
});

it('no rule before 2027, with a child of 13 or younger, or where Medicaid is declined or does not exist', async () => {
  const y2026 = await costs(2026);
  c.expect(y2026(0)).toStrictEqual([0, 3]);
  c.expect(y2026(-0.01)).toStrictEqual([0, 3]); // where no rule applies no income is asked for
  c.expect(y2026(0, 1)).toStrictEqual([GROSS, 2]);
  c.expect((await costs(2027, { children: [{ birthYear: 2014 }] }))(0)).toStrictEqual([0, 3]);
  c.expect((await costs(2027, { children: [{ birthYear: 2013 }] }))(0)).toStrictEqual([GROSS, 2]);
  c.expect((await costs(2027, { medicaidWhenEligible: false }))(AT)).toStrictEqual([GROSS, 2]);
  c.expect((await costs(2027, { stateTax: 'tx' }))(AT)).toStrictEqual([GROSS, 2]);
  c.expect((await costs(2027, { stateTax: 'wi' }))(AT)).toStrictEqual([0, 3]);
});

async function planOf(patch) {
  const w = await world();
  w.setTaxYear(2027);
  const state = await w.setState({ ...PERSON, ...patch });
  const P = await w.load('us/core/cliff-plan/planning.js');
  P.refreshCliffPlan();
  const { ownPlanContextFor } = await w.load('us/core/seam-ownPlanContextFor.js');
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const ctx = ownPlanContextFor(state)(state), sim = simulateWith(ctx);
  return { plan: ctx.plan, sim, text: P.cliffPlanSummary(ctx.plan, null, sim) };
}
const lineIds = (plan) => [...Object.values(plan.intents).map((i) => i.line), ...Object.values(plan.conv ?? {}).map((t) => t.id)];

it('the cliff plan takes just enough income to be covered, and says so', async () => {
  const { plan, sim, text } = await planOf({});
  c.expect(plan.intents[60]).toStrictEqual({ kind: 'fill', line: 'medicaidWork', ret: 'H' });
  const row = sim.rows[0];
  c.expect(row.magiProxy >= AT && row.magiProxy <= AT + 2).toBe(true);
  c.expect(row.healthcare).toBe(0);
  c.expect(text.includes("fill to the income Medicaid's work rule asks for at 60")).toBe(true);
  c.expect(text.includes("At 60-61 this counts on Medicaid, with no premium; if you wouldn't enroll")).toBe(true);
  c.expect(text.includes('From 2027 Medicaid asks for $580 of income in each month your state checks')).toBe(true);
});

it('Medicaid declined, a young child or Texas: no such line in the plan', async () => {
  for (const patch of [{ medicaidWhenEligible: false }, { children: [{ birthYear: 2026 }] }, { stateTax: 'tx' }]) c.expect(lineIds((await planOf(patch)).plan).includes('medicaidWork')).toBe(false);
});

it('under 59 and a half, living on Roth money: converting under the Medicaid line brings the income it asks for, and every such year is named', async () => {
  const at55 = { ageA: 55, retireAgeA: 55, taxable: 0, rothIraA: 700000, rothIraBasisA: 700000, spending: 40000 };
  const without = await planOf(at55),
    converting = await planOf({ ...at55, rothConvEnabled: true, rothConvStartAge: 55, rothConvEndAge: 64 });
  c.expect(without.sim.rows[0].healthcare).toBe(GROSS);
  c.expect(converting.sim.rows[0].conversionAmount >= AT).toBe(true);
  c.expect(converting.sim.rows[0].healthcare).toBe(0);
  // the conversion years at 55-59 are named with the stay-unders after them
  c.expect(converting.text.includes('At 55-61 this counts on Medicaid')).toBe(true);
  c.expect(without.sim.rows[0].medicaid).toBe(undefined);
});

it('a conversion sized to cross the income Medicaid asks for, in a plan with no other steering', async () => {
  const { plan, sim, text } = await planOf({ ageA: 61, retireAgeA: 61, stateTax: 'mn', healthcare: 23000, spending: 15000, taxable: 0, tradIraA: 37000, rothIraA: 696000, rothIraBasisA: 696000,
    ssMonthlyA: 0, rothConvEnabled: true, rothConvBracket: 12, rothConvStartAge: 61, rothConvEndAge: 64 });
  const ages = Object.keys(plan.conv ?? {}).filter((a) => plan.conv[a].id === 'medicaidWork');
  c.expect(ages.length > 0).toBe(true);
  for (const r of sim.rows.filter((x) => ages.includes(String(x.age)))) c.expect([r.magiProxy >= AT, r.healthcare, r.medicaid]).toStrictEqual([true, 0, 'income']);
  c.expect(text.startsWith('Cliff plan: no steering helps this plan.')).toBe(true);
  c.expect(text.includes('this counts on Medicaid')).toBe(true);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(32);
});
