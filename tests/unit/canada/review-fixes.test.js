// The Canada review fixes of V158: the home buyers' amount on the higher income after the draws, a part first year whose benefits change
// after the draws, the applied plan's fingerprint and wording, and the MCP tool's limits.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(28);
});

const COUPLE = {
  singlePerson: false, ageA: 60, ageB: 60, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 70, lifeExpectancyB: 70, incomeA: 0, incomeB: 0, spending: 60000, spendingChanges: [],
  taxable: 0, tfsaA: 0, tfsaB: 0, cash: 0, cashReserve: 0, fhsa: 0, bondYears: 0, province: 'on', returnRate: 0, dividendYield: 0, hysaRate: 0, inflation: 0, medicalInflation: 0,
  tenure: 'rentThenBuy', buyAge: 62, homeValue: 100000, rent: 0, healthcare: 0, healthPremiumA: 0, healthPremiumB: 0, ltcEnabled: false, cppMonthlyA: 0, cppMonthlyB: 0, oasMonthlyA: 0, oasMonthlyB: 0,
  pensionYearlyA: 0, pensionYearlyB: 0, pensionSplitEnabled: false, meltdownEnabled: false, survivorEnabled: false, guardrailsEnabled: false, smoothWithdrawals: false,
  incomeSources: [], loans: [], children: [],
};
async function run(patch) {
  const w = await world();
  await w.setState(patch);
  return (await engine(w)).simulateRaw().rows;
}

it("the home buyers' amount is used whichever partner holds the RRSP", async () => {
  // No income but the draws, so only the partner with the RRSP has tax for the credit to reduce.
  const a = await run({ ...COUPLE, rrspA: 1500000, rrspB: 0 }),
    b = await run({ ...COUPLE, rrspA: 0, rrspB: 1500000 });
  c.expect(a[2].tax > 0).toBe(true);
  c.expect(b.map((r) => r.tax)).toStrictEqual(a.map((r) => r.tax));
  c.expect(b.map((r) => r.total)).toStrictEqual(a.map((r) => r.total));
});

it("incomeTaxCA places the amount by the income with the draws in it", async () => {
  const w = await world();
  await w.setState(COUPLE);
  const ctx = await w.ctx();
  const { incomeTaxCA } = await w.load('canada/core/tax/tax.js');
  const base = { singlePerson: false, ageA: 60, ageB: 60, otherA: 0, otherB: 0, dtcA: 0, dtcB: 0, year: 0 };
  const tax = (share, hbFed) => incomeTaxCA(ctx, { ...base, tradShareA: share, meltA: 0, meltB: 0, drawnA: 0, drawnAll: 0, hbFed, hbProv: 0 }, 0, 100000);
  // 10,000 at the 14% federal rate, for either partner.
  for (const share of [1, 0]) c.expect(Math.round((tax(share, 0) - tax(share, 10000)) * 100) / 100).toBe(1400);
});

it('a rounding difference between equal incomes does not move the claims for a child', async () => {
  // Two partners melted down to the same line: in Ontario the parent who claims changes the total tax here (90.70).
  const w = await world();
  await w.setState({ ...COUPLE, children: [{ birthYear: 2021 }] });
  const ctx = await w.ctx();
  const { incomeTaxCA } = await w.load('canada/core/tax/tax.js');
  const tax = (otherA, otherB) => incomeTaxCA(ctx, { singlePerson: false, ageA: 65, ageB: 68, penA: 7000, otherA, otherB, dtcA: 0, dtcB: 0, year: 0, dependents: [{ age: 5 }] }, 0, 0);
  const tie = tax(45000, 45000);
  c.expect(Math.abs(tax(45000 + 1e-9, 45000) - tie) < 0.01).toBe(true);
  c.expect(Math.abs(tax(45000, 45000 + 1e-9) - tie) < 0.01).toBe(true);
});

it('a part first year whose benefits rise after the withdrawals takes the rest from the bond reserve and shows no negative cash', async () => {
  // Nine months in British Columbia, all the money in a bond reserve: 40,000 less the spending and the tax plus the benefits is what is left.
  const one = { ...COUPLE, singlePerson: true, tenure: 'rent', province: 'bc', ageA: 55, retireAgeA: 55, planStartMonth: 4, spending: 40000, rrspA: 40000, rrspB: 0, bondYears: 1, bondStart: 'held', bondTradPct: 0, bondReturn: 0, smoothWithdrawals: true };
  const r = (await run(one))[0];
  c.expect(r.expenses).toBe(30000);
  c.expect(r.cashTopUp).toBe(0);
  c.expect(r.cashWithdrawn > 0).toBe(true);
  c.expect(Math.abs(r.total - (40000 - r.expenses - r.tax + r.benefits)) < 0.01).toBe(true);
  c.expect(r.total > 0).toBe(true);
});

it('the applied plan stays current when only the FI withdrawal rate changes, and an older fingerprint still matches', async () => {
  const w = await world();
  const s = await w.setState({});
  const D = await w.load('canada/core/withdrawals/draw-plan.js');
  const { fnv1a32 } = await w.load('shared/core/format/hash.js');
  const plan = { v: 1, goal: 'endValue', madeFor: D.drawPlanFingerprint(s), years: { 70: { line: 'oas' } } };
  c.expect(D.drawPlanIsFor(plan, s)).toBe(true);
  c.expect(D.drawPlanIsFor(plan, { ...s, fiWithdrawalRate: s.fiWithdrawalRate + 1 })).toBe(true);
  c.expect(D.drawPlanIsFor(plan, { ...s, spending: s.spending + 1 })).toBe(false);
  // As V154 to V156 made it: the withdrawal rate counted.
  const { drawPlan, rrspModeA, rrspModeB, rrspPayPctA, rrspPayPctB, dismissedEstimates, dismissedUnusualAssumptions, guidanceGoals, marketScenario, benefitCutPct, benefitCutYear, fedRateChangePct, fedRateChangeYear, cppWorkAgeA, cppWorkAgeB, cppEarlyA, cppEarlyB, cppWidowed, cppLateSpouseMonthly, pensionSurvivorPctA, pensionSurvivorPctB, lockedA, lockedB, lockedStartAgeA, lockedStartAgeB, lockedUnlockPctA, lockedUnlockPctB, lockedLawA, lockedLawB, spousalPctA, spousalPctB, spousalPastA, spousalPastB, homeMoves, ...rest } = s;
  const sorted = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).filter((x) => x !== 'name').sort().map((x) => [x, v[x]])) : v);
  const old = String(fnv1a32(JSON.stringify(rest, sorted)));
  c.expect(old === plan.madeFor).toBe(false);
  c.expect(D.drawPlanIsFor({ ...plan, madeFor: old }, s)).toBe(true);
  c.expect(D.planSetsMeltdown({ ...s, drawPlan: null })).toBe(false);
  c.expect(D.planSetsMeltdown({ ...s, drawPlan: plan })).toBe(false);
  c.expect(D.planSetsMeltdown({ ...s, drawPlan: { ...plan, years: { 70: { melt: 'none' } } } })).toBe(true);
});

it('the RRSP is said to come first only where it does', async () => {
  const w = await world();
  const { rrspDrawnFirst, drawOrderText } = await w.load('canada/core/withdrawals/draw-plan.js');
  const s = { drawOrder: 'rrsp', drawLine: 'none', smoothWithdrawals: false, meltdownEnabled: false };
  c.expect(rrspDrawnFirst(s)).toBe(true);
  c.expect(rrspDrawnFirst({ ...s, drawLine: 'zero' })).toBe(false);
  c.expect(rrspDrawnFirst({ ...s, smoothWithdrawals: true })).toBe(false);
  c.expect(rrspDrawnFirst({ ...s, drawOrder: 'taxable' })).toBe(false);
  c.expect(/^RRSP first/.test(drawOrderText(s))).toBe(true);
  c.expect(/^RRSP first/.test(drawOrderText({ ...s, drawLine: 'zero' }))).toBe(false);
});

it('the MCP tool refuses a number outside the box limits', async () => {
  const w = await world();
  const { mcpAccepts } = await w.load('canada/core/inputs/field-meta.js');
  const field = { type: 'number', min: 0, max: 100 };
  c.expect([0, 100, -1, 101, NaN].map((v) => mcpAccepts(field, v))).toStrictEqual([true, true, false, false, false]);
  c.expect(mcpAccepts({ type: 'number' }, -5)).toBe(true);
});
