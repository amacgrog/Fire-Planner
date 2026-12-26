// The spousal RRSP (spousal.js) and the children's RESPs (resp.js): grants, limits and payments by hand, the three-year rule, and the engine
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 91;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const near = (a, b, t = 0.01) => c.expect(Math.abs(a - b) <= t, `${a} ~ ${b}`).toBe(true);
const COUPLE = {
  singlePerson: false, ageA: 50, ageB: 48, retireAgeA: 55, retireAgeB: 50, lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 150000, incomeB: 0, incomeGrowth: 0, inflation: 0,
  returnRate: 0, bondReturn: 0, hysaRate: 0, rrspA: 300000, rrspB: 100000, tfsaA: 0, tfsaB: 0, taxable: 0, cash: 0, cashReserve: 0, bondYears: 0, spending: 60000, tenure: 'rent', rentMonthly: 0,
  rrspPctA: 100, rrspPctB: 0, tfsaPctA: 0, tfsaPctB: 0, matchA: 0, matchB: 0, province: 'on',
};
const simOf = async (patch) => {
  const w = await world();
  await w.setState(patch);
  const e = await engine(w);
  return { w, e, rows: e.simulate().rows };
};

it('RESP: the grant, its catch-up, its yearly and lifetime caps', async () => {
  const w = await world(), { newRespRun, respYear } = await w.load('canada/core/accounts/resp.js');
  const run = (child, years, ret = 0, from = 2026) => {
    const r = newRespRun({ children: [child] }), out = [];
    for (let y = 0; y < years; y++) { respYear(r, from + y, ret, 1); out.push([r.contrib, r.grant, r.paid, r.held]); }
    return out;
  };
  // A newborn, 2,500 a year: 500 a year, 14 years to 7,000, the 15th 200 (7,200), then none; 18 years of contributions.
  const a = run({ birthYear: 2026, respYearly: 2500 }, 23);
  c.expect(a.slice(0, 14).every((x) => x[0] === 2500 && x[1] === 500)).toBe(true);
  c.expect(a[14].slice(0, 3)).toStrictEqual([2500, 200, 0]);
  c.expect(a.slice(15, 18).every((x) => x[0] === 2500 && x[1] === 0)).toBe(true);
  // 45,000 + 7,200 paid over four years.
  c.expect(a.slice(18, 23).map((x) => x[2])).toStrictEqual([13050, 13050, 13050, 13050, 0]);
  c.expect(a[21][3]).toBe(0);
  // Ten years old with nothing so far: 5,000 a year catches up 1,000 a year; room 500 x 11 = 5,500 at first.
  const b = run({ birthYear: 2016, respYearly: 5000 }, 8);
  c.expect(b.map((x) => x[1])).toStrictEqual([1000, 1000, 1000, 1000, 1000, 1000, 1000, 200]);
  // 5,000 a year with 4,500 already received at 10: room 1,000 (5,500 - 4,500), then 500 opened each year, then the 7,200 cap.
  c.expect(run({ birthYear: 2016, respYearly: 5000, respGrants: 4500 }, 8).map((x) => x[1])).toStrictEqual([1000, 500, 500, 500, 200, 0, 0, 0]);
  // The 50,000 limit; 4,000 of grants stand for 20,000 already paid in.
  c.expect(run({ birthYear: 2024, respYearly: 20000 }, 4).map((x) => x[0])).toStrictEqual([20000, 20000, 10000, 0]);
  c.expect(run({ birthYear: 2016, respYearly: 20000, respGrants: 4000 }, 3).map((x) => x[0])).toStrictEqual([20000, 10000, 0]);
  // Nothing saved before the year of 16: no grant at 16 and 17; with a balance, there is.
  c.expect(run({ birthYear: 2010, respYearly: 2500 }, 2).map((x) => x[1])).toStrictEqual([0, 0]);
  c.expect(run({ birthYear: 2010, respYearly: 2500, respBalance: 2000 }, 2).map((x) => x[1])).toStrictEqual([500, 500]);
  // A study age typed out of range is held to 16; a child who joins in 2028 has nothing paid in before.
  c.expect(run({ birthYear: 2012, respBalance: 1000, respStudyAge: 12 }, 3).map((x) => x[2])).toStrictEqual([0, 0, 250]);
  c.expect(run({ birthYear: 2016, joinYear: 2028, respYearly: 1000 }, 3).map((x) => x[0])).toStrictEqual([0, 0, 1000]);
  // $1,000 at 15 is under the $2,000 asked: 20% of it at 15, then none.
  c.expect(run({ birthYear: 2011, respYearly: 1000 }, 3).map((x) => x[1])).toStrictEqual([200, 0, 0]);
  // Growth on the opening balance; studies already under way: what is left over what is left of the four years; past them, at once.
  c.expect(run({ birthYear: 2006, respBalance: 1000 }, 2, 0.5)).toStrictEqual([[0, 0, 750, 750], [0, 0, 1125, 0]]);
  c.expect(run({ birthYear: 1996, respBalance: 1000 }, 1)).toStrictEqual([[0, 0, 1000, 0]]);
  c.expect(run({ birthYear: 2006, respBalance: 1000, respStudyAge: 20 }, 1)).toStrictEqual([[0, 0, 250, 750]]);
  // A child not born yet; no RESP at all.
  c.expect(run({ birthYear: 2028, respYearly: 2500 }, 3).map((x) => x[0])).toStrictEqual([0, 0, 2500]);
  c.expect(newRespRun({ children: [{ birthYear: 2020 }] })).toBe(null);
  c.expect(newRespRun({})).toBe(null);
});

it('RESP in the plan: contributions are spending, payments are untaxed cash, and the balance is in no total', async () => {
  const kids = [{ birthYear: 2010 }],
    base = await simOf({ ...COUPLE, children: kids }),
    withR = await simOf({ ...COUPLE, children: [{ birthYear: 2010, respBalance: 40000, respYearly: 2500, respGrants: 5000 }] });
  c.expect('resp' in base.rows[0]).toBe(false);
  const r = withR.rows;
  // 2026 and 2027 (16 and 17): 2,500 + 500 each; then 46,000 over 2028 to 2031.
  c.expect(r.slice(0, 7).map((x) => [x.respContrib, x.respGrant, x.respPaid, x.resp])).toStrictEqual([
    [2500, 500, 0, 43000], [2500, 500, 0, 46000], [0, 0, 11500, 34500], [0, 0, 11500, 23000], [0, 0, 11500, 11500], [0, 0, 11500, 0], [0, 0, 0, 0],
  ]);
  for (let i = 0; i < 4; i++) {
    // (the contributions leave a little less in the non-registered account, so a little less dividend income: under 40 a year)
    near(r[i].tax, base.rows[i].tax, i === 0 ? 0 : 40);
    near(r[i].expenses - base.rows[i].expenses, r[i].respContrib);
    near(r[i].wages - base.rows[i].wages, r[i].respPaid);
  }
  near(r[1].total, base.rows[1].total - 5000, 40);
  near(r[3].total, base.rows[3].total - 5000 + 23000, 40);
});

it('RESP boxes: read, limited and left off when empty', async () => {
  const w = await world(),
    s = await w.setState({ children: [{ birthYear: 'x', respYearly: 9 }, { birthYear: 2020, respYearly: '2500', respBalance: -4, respGrants: 9000, respStudyAge: 40 }, { birthYear: 2021, respYearly: 0, respStudyAge: null }] });
  c.expect(s.children).toStrictEqual([{ birthYear: 2020, student: false, respYearly: 2500, respGrants: 7200, respStudyAge: 30 }, { birthYear: 2021, student: false }]);
});

it('spousal RRSP: the deduction stays, the account moves', async () => {
  const own = await simOf(COUPLE), sp = await simOf({ ...COUPLE, spousalPctA: 100 }), half = await simOf({ ...COUPLE, spousalPctA: 50 });
  // 18% of 150,000 = 27,000 a year; no draws while A works enough: the taxes are the same to the cent.
  c.expect(own.rows[0].contribRrsp).toBe(27000);
  c.expect(sp.rows[0].spousalContrib).toBe(27000);
  c.expect(half.rows[0].spousalContrib).toBe(13500);
  c.expect('spousalContrib' in own.rows[0]).toBe(false);
  for (let i = 0; i < 5; i++) c.expect(sp.rows[i].tax).toBe(own.rows[i].tax);
  c.expect(sp.rows[4].total).toBe(own.rows[4].total);
  // Retired at 55 with 435,000 against 100,000 (own) or 300,000 against 235,000: the closer split pays less tax over the plan.
  const tax = (x) => x.rows.slice(5).reduce((n, r) => n + r.tax, 0);
  c.expect(tax(sp) < tax(own)).toBe(true);
  // Mirrored partners give the mirrored plan.
  const m = await simOf({ ...COUPLE, ageA: 48, ageB: 50, lifeExpectancyA: 90, lifeExpectancyB: 90, retireAgeA: 50, retireAgeB: 55, incomeA: 0, incomeB: 150000, rrspA: 100000, rrspB: 300000, rrspPctA: 0, rrspPctB: 100, spousalPctB: 100 });
  for (const i of [0, 4, 5, 6, 7, 12]) { near(m.rows[i].tax, sp.rows[i].tax); near(m.rows[i].total, sp.rows[i].total); }
});

it('the three-year rule: draws are taxed to the contributor up to the last three years of contributions', async () => {
  const w = await world(), S = await w.load('canada/core/accounts/spousal.js'), { extraDrawA } = await w.load('canada/core/accounts/partner-accounts.js');
  const inputs = { singlePerson: false, spousalPctA: 100, spousalPctB: 0 }, run = S.newSpousalRun(inputs), p = {};
  const top = (contrib, ageB = 60) => S.spousalYearTop(run, inputs, p, { rrspContribA: contrib, rrspContribB: 0, age: 60, ageB });
  top(1000); top(2000); top(3000);
  c.expect([p.attrToA, p.attrToB]).toStrictEqual([6000, 0]);
  // 1,500 taken: the oldest first, so 500 of the second year is used too.
  c.expect(S.settleSpousal(run, 800, 1500)).toBe(1500);
  top(0);
  c.expect(p.attrToA).toBe(4500);
  top(0);
  c.expect(p.attrToA).toBe(3000);
  c.expect(S.settleSpousal(run, 0, 9000)).toBe(3000);
  top(500, 72);
  c.expect([run.toBNow, p.attrToA]).toStrictEqual([0, 0]);
  c.expect(S.newSpousalRun({ singlePerson: true, spousalPctA: 100 })).toBe(null);
  // On the return: B's 40% of 10,000 is A's up to 2,500; a mirrored pot moves A's 6,000 the other way.
  const prof = { tradShareA: 0.6, meltA: 0, meltB: 0, drawnA: 0, drawnAll: 0, lifDrawnA: 0, lifDrawnB: 0, lifRoomA: 0, lifRoomB: 0, attrToA: 2500, attrToB: 0 };
  c.expect(extraDrawA(prof, 10000)).toBe(8500);
  c.expect(extraDrawA({ ...prof, attrToA: 9000 }, 10000)).toBe(10000);
  c.expect(extraDrawA({ ...prof, attrToA: 0, attrToB: 2500 }, 10000)).toBe(3500);
  c.expect(extraDrawA({ ...prof, attrToA: 0 }, 10000)).toBe(6000);
  // In the plan: the last contribution is in the year A is 54, so draws at 55 and 56 can be A's, and none from 57 on.
  const { rows } = await simOf({ ...COUPLE, spousalPctA: 100 });
  c.expect(rows[5].spousalAttributed > 0 && rows[6].spousalAttributed > 0).toBe(true);
  c.expect(rows.slice(7).some((r) => r.spousalAttributed !== undefined)).toBe(false);
  // B's 4,000 of a draw, 3,000 of it from a LIF: only 1,000 can be the spousal plan's.
  c.expect(extraDrawA({ ...prof, attrToA: 9000, lifRoomB: 3000 }, 10000)).toBe(7000);
  // Already retired: 20,000 paid in before the plan is A's income as B draws it, in the first two years at most.
  const past = (await simOf({ ...COUPLE, ageA: 58, ageB: 56, retireAgeA: 58, retireAgeB: 56, spousalPastA: 20000 })).rows,
    taxed = past.map((r) => r.spousalAttributed || 0);
  c.expect(taxed[0] > 0 && taxed[0] + taxed[1] <= 20000.01 && taxed.slice(2).every((x) => x === 0)).toBe(true);
});

it('a small spousal contribution does not stop the other partner\'s meltdown', async () => {
  const S = await (await world()).load('canada/core/accounts/spousal.js');
  c.expect([S.meltAfterRule(50000, 5000), S.meltAfterRule(50000, 5001), S.meltAfterRule(50000, 0)]).toStrictEqual([50000, 0, 50000]);
  const plan = { ...COUPLE, ageA: 50, ageB: 50, retireAgeA: 55, retireAgeB: 50, incomeA: 150000, incomeB: 0, rrspA: 100000, rrspB: 600000, taxable: 600000, meltdownEnabled: true, meltdownStartAge: 50, meltdownEndAge: 70 };
  const none = (await simOf(plan)).rows, one = (await simOf({ ...plan, spousalPctA: 1 })).rows, all = (await simOf({ ...plan, spousalPctA: 100 })).rows;
  c.expect(none[0].meltdown > 50000 && one[0].meltdown === none[0].meltdown).toBe(true);
  c.expect(one[0].spousalAttributed > 0 && one[0].spousalAttributed === one[0].spousalContrib).toBe(true);
  c.expect(all[0].meltdown).toBe(0);
});

it('the RESP boxes do not change the market paths', async () => {
  const w = await world(), { monteCarloSeed } = await w.load('shared/core/projection/simulate.js'), kid = { birthYear: 2015, student: false };
  c.expect(monteCarloSeed(2026, 100, { children: [{ ...kid, respBalance: 5, respYearly: 9, respGrants: 1, respStudyAge: 19 }] })).toBe(monteCarloSeed(2026, 100, { children: [kid] }));
});

it('an RESP does not make the yearly draw look small', async () => {
  const plan = { ...COUPLE, ageA: 55, ageB: 55, retireAgeA: 55, retireAgeB: 55, incomeA: 0, rrspA: 900000, rrspB: 900000, returnRate: 4, guardrailsEnabled: true },
    a = await simOf(plan), b = await simOf({ ...plan, children: [{ birthYear: 2008, respBalance: 120000 }] });
  // The money helps for four years and never leads to a deeper cut.
  c.expect(b.rows.every((r, i) => r.baseSpend >= a.rows[i].baseSpend - 0.01)).toBe(true);
});

it('money is kept: every year in equals out with both on, in each timing and in a down year', async () => {
  for (const patch of [{}, { withdrawalTiming: 'mid', returnRate: 5 }, { returnRate: -4, bondYears: 3 }, { meltdownEnabled: true, meltdownStartAge: 55, meltdownEndAge: 70 }, { survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 56 }]) {
    const { rows, w } = await simOf({ ...COUPLE, tfsaA: 50000, taxable: 100000, spousalPctA: 100, children: [{ birthYear: 2010, respBalance: 40000, respYearly: 2500 }], ...patch }),
      { cashFlowParts } = await w.load('shared/core/format/cash-flow-parts.js'),
      { sankeyColumns } = await w.load('canada/core/income/sankey-columns.js'), ctx = await w.ctx();
    let worst = 0, issues = 0;
    for (const r of rows) {
      const p = cashFlowParts(r, null), s = (k) => p[k].reduce((n, x) => n + x.value, 0);
      worst = Math.max(worst, Math.abs(s('in') - s('out')));
      issues += sankeyColumns(ctx, r).issues.length;
    }
    c.expect(worst < 1.01, JSON.stringify(patch) + ' ' + worst).toBe(true);
    c.expect(issues, JSON.stringify(patch)).toBe(0);
  }
});
