// Pension splitting once the year's draws are known (V208, src/canada/core/projection/split-after-draws.js): the half the law allows, the
// year put back in full before it is drawn again, and nothing else changed
import { afterAll, describe, expect, it } from 'vitest';
import { makeCounter } from '../helpers/count.js';
import { world } from '../helpers/world.js';

const c = makeCounter();
const near = (a, b, tol, what) => c.expect(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`).toBe(true);
// Two retired partners of 75 with an RRSP and nothing else: no pension, CPP or OAS, no dividends, prices that stand still.
const BARE = {
  singlePerson: false, province: 'on', ageA: 75, ageB: 75, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90, tenure: 'rent', rent: 0, spending: 90000, healthcare: 0,
  cppMonthlyA: 0, cppMonthlyB: 0, oasMonthlyA: 0, oasMonthlyB: 0, pensionCoverage: 'none', rrspA: 1200000, rrspB: 0, tfsaA: 0, tfsaB: 0, taxable: 0, cash: 0, cashReserve: 0, bondYears: 0,
  returnRate: 4, inflation: 0, medicalInflation: 0, pensionSplitEnabled: true, planStartMonth: 1, withdrawalTiming: 'end',
};
async function runs(patch) {
  const w = await world('canada');
  const s = await w.setState(patch);
  const { newRunContext } = await w.load('shared/core/projection/run-context.js'),
    { simulateWith } = await w.load('shared/core/projection/runs.js'),
    ctx = await w.ctx();
  return (splitStep = null, inputs = {}, splits = []) => {
    const sim = simulateWith(newRunContext({ ...ctx, inputs: { ...ctx.inputs, ...inputs }, stats: { splits }, test: { ...ctx.test, splitStep } }));
    return { sim, rows: sim.rows, splits, s, w, ctx };
  };
}
// Couples of many kinds, made from a fixed list of numbers.
function couples(count) {
  let k = 11;
  const u = () => (k = (k * 48271) % 2147483647) / 2147483647,
    pick = (...a) => a[Math.floor(u() * a.length)];
  return Array.from({ length: count }, (_, i) => {
    const ageA = pick(62, 66, 69, 71, 74), ageB = ageA + pick(-8, -3, 0, 2);
    return {
      ...BARE, province: pick('on', 'qc', 'bc', 'ab', 'mb', 'ns'), ageA, ageB, spending: pick(60000, 90000, 130000), returnRate: pick(3, 5), inflation: 2,
      rrspA: pick(300000, 900000, 2000000), rrspB: pick(0, 100000, 600000), taxable: pick(0, 200000, 800000), basisRatio: 60, tfsaA: pick(0, 90000), tfsaB: 60000, cash: 20000, cashReserve: pick(0, 20000), dividendYield: 2,
      cppMonthlyA: 1000, cppMonthlyB: pick(0, 600), oasMonthlyA: 740, oasMonthlyB: 740, healthcare: pick(0, 4000), drawOrder: pick('taxable', 'rrsp'), drawLine: pick('none', 'none', 'oas', 'b14'), smoothWithdrawals: i % 5 === 0,
      ...(i % 3 === 0 ? { pensionCoverage: 'a', pensionYearlyA: 40000, pensionStartAgeA: 60 } : {}),
      ...(i % 4 === 0 ? { lockedA: 300000, lockedB: 100000, lockedStartAgeA: 65, lockedStartAgeB: 65, lockedLawA: 'on', lockedLawB: 'on' } : {}),
      ...(i % 4 === 1 ? { bondYears: 4, bondStart: 'held' } : {}), ...(i % 5 === 2 ? { meltdownEnabled: true, meltdownStartAge: 62, meltdownEndAge: 78, meltdownBracket: 20.5 } : {}),
      ...(i % 6 === 3 ? { spousalPastA: 60000 } : {}), ...(i % 6 === 4 ? { tenure: 'own', homeValue: 500000, mortgage: 0 } : {}), ...(i % 7 === 5 ? { guardrailsEnabled: true } : {}), withdrawalTiming: pick('start', 'mid', 'end'),
    };
  });
}

describe('the year drawn for the better split', () => {
  it('splits all a RRIF pays: as if each partner held half of it', async () => {
    // One RRIF split in half is two returns alike, each with half of the payment as pension income: the couple who hold half each.
    // (British Columbia: Ontario's health premium makes two unequal returns a little cheaper.)
    const bc = { ...BARE, province: 'bc' },
      own = (await runs(bc))(),
      half = (await runs({ ...bc, rrspA: 600000, rrspB: 600000, pensionSplitEnabled: false }))();
    for (const y of [0, 5, 10]) {
      near(own.rows[y].tax, half.rows[y].tax, 0.05, `tax in year ${y}`);
      near(own.rows[y].traditional, half.rows[y].traditional, 0.5, `RRSP after year ${y}`);
    }
    const off = (await runs(bc))('off');
    c.expect(off.rows[0].traditionalWithdrawn > off.rows[0].rmd + 20000).toBe(true); // (a draw well above the minimum)
    c.expect(off.rows[0].tax - own.rows[0].tax > 1000).toBe(true);
  });

  it('pays for a year that also sells stock for the bond reserve, to the cent', async () => {
    // The sale's tax is part of the tax before the draws, which the new split changes too (an Opus review found $5,858 lost here).
    const plan = { province: 'sk', ageA: 70, ageB: 75, taxable: 810000, rrspA: 635000, mortgageYears: 6, singlePerson: false, pensionSplitEnabled: true, meltdownEnabled: true, meltdownEndAge: 80, meltdownBracket: 26 },
      splits = [];
    (await runs(plan))(null, {}, splits);
    c.expect(splits.filter((s) => !(Math.abs(s.gap) < 0.02)).map((s) => [s.split.year, s.gap])).toStrictEqual([]);
    c.expect(splits.some((s) => s.redraws > 0 && s.gains > 100000)).toBe(true);
  });

  it('solves the split for the year as it ends, gains included', async () => {
    // A sale of stock puts a quarter of its gain on each return: the full search at the final draws finds nothing better.
    const found = [];
    let withGains = 0;
    for (const province of ['on', 'bc', 'sk'])
      for (const taxable of [300000, 900000]) {
        const splits = [], run = await runs({ ...BARE, province, spending: 130000, rrspA: 900000, rrspB: 100000, taxable, basisRatio: 20, dividendYield: 0, drawOrder: 'taxable', smoothWithdrawals: true, oasMonthlyA: 740, oasMonthlyB: 740, cppMonthlyA: 1000 }),
          { ctx, w } = run(null, {}, splits), { taxFor } = await w.load('canada/core/tax/tax.js');
        for (const s of splits) {
          const q = s.split, at = (x) => taxFor(ctx, { ...s.profile, otherA: q.totalA - x, otherB: q.totalB + x, penA: q.eligibleA - x, penB: q.eligibleB + x }, s.gains, s.trad);
          let best = Infinity;
          for (let i = 0; i <= 400; i++) best = Math.min(best, at(-s.halfB + ((s.halfA + s.halfB) * i) / 400));
          if (s.gains > 20000) withGains++;
          if (at(q.x) - best > 15) found.push([province, taxable, q.year, at(q.x) - best]);
        }
      }
    c.expect(withGains > 20, String(withGains)).toBe(true);
    c.expect(found).toStrictEqual([]);
  });

  it('counts a draw from 71, by the age of the partner who draws', async () => {
    const at = async (patch) => {
      const run = await runs({ ...BARE, lifeExpectancyA: 76, lifeExpectancyB: 76, ...patch }), splits = [];
      run(null, {}, splits);
      return splits;
    };
    const at70 = await at({ ageA: 70, ageB: 70 });
    c.expect([at70[0].halfA, at70[0].split.x, at70[1].split.x > 10000]).toStrictEqual([0, 0, true]);
    c.expect((await at({ ageA: 70, ageB: 75 }))[0].split.x).toBe(0);
    c.expect((await at({ ageA: 75, ageB: 66 }))[0].split.x > 10000).toBe(true);
    c.expect((await at({ ageA: 75, ageB: 75, rrspA: 0, rrspB: 1200000 }))[0].split.x < -10000).toBe(true);
  });

  it("leaves a spousal RRSP's draws taxed to the other partner out of the split and the pension credit", async () => {
    const plan = { ...BARE, ageA: 73, ageB: 66, rrspA: 0, rrspB: 900000, spousalPastA: 60000, lifeExpectancyA: 76, lifeExpectancyB: 69 },
      run = await runs(plan), splits = [],
      on = run(null, {}, splits);
    c.expect([splits[0].redraws, splits[0].split.x, splits[0].halfA, splits[0].halfB]).toStrictEqual([0, 0, 0, 0]);
    c.expect(on.rows).toStrictEqual(run('off').rows);
    // The other way round: A's draws taxed to B, 73.
    const other = await runs({ ...plan, ageA: 66, ageB: 73, rrspA: 900000, rrspB: 0, spousalPastA: 0, spousalPastB: 60000, lifeExpectancyA: 69, lifeExpectancyB: 76 }), back = [],
      onB = other(null, {}, back);
    c.expect([back[0].split.x, back[0].halfA, back[0].halfB]).toStrictEqual([0, 0, 0]);
    c.expect(onB.rows).toStrictEqual(other('off').rows);
    near(onB.rows[0].tax, on.rows[0].tax, 0.005, 'the same plan with the partners swapped');
    // The credit: the same return with the income as other income of A's.
    const w = await world('canada');
    await w.setState(plan);
    const { incomeTaxCA } = await w.load('canada/core/tax/tax.js'), ctx = await w.ctx(),
      p = { otherA: 0, otherB: 0, dtcA: 0, dtcB: 0, penA: 0, penB: 0, ageA: 73, ageB: 66, singlePerson: false, year: 0, oasA: 0, oasB: 0, earnedA: 0, earnedB: 0, dependents: [], tradShareA: 0, attrToA: 60000, attrToB: 0, meltA: 0, meltB: 0, drawnA: 0, drawnAll: 0, lifDrawnA: 0, lifDrawnB: 0, lifRoomA: 0, lifRoomB: 0 };
    near(incomeTaxCA(ctx, p, 0, 50000), incomeTaxCA(ctx, { ...p, otherA: 50000, attrToA: 0 }, 0, 0), 0.005, 'tax on the attributed draw');
  });

  it('is never more than half, is paid in full, and puts the year back before drawing it again', async () => {
    const seen = { 0: 0, 1: 0, 2: 0, 3: 0 }, over = [], unpaid = [], moved = [], badBack = [], costlier = [], worse = [], stale = [], lost = [], leak = [];
    for (const [i, plan] of couples(60).entries()) {
      const run = await runs(plan), splits = [], on = run(null, {}, splits), off = run('off'), ctx = on.ctx,
        { quebecKeeps, taxFor } = await on.w.load('canada/core/tax/tax.js');
      for (const s of splits) {
        seen[s.redraws]++;
        const { x, year, age, ageB, totalA, totalB, eligibleA, eligibleB } = s.split, p = s.profile, kept = quebecKeeps(ctx, x, age, ageB) || 0;
        if (x > s.halfA + 0.02 || -x > s.halfB + 0.02) over.push([i, s]);
        if (!(Math.abs(s.gap) < 0.02)) leak.push([i, year, s.gap]);
        // The profile holds this split, in every field one changes.
        if (p.otherA !== totalA - x || p.otherB !== totalB + x || p.penA !== eligibleA - x || p.penB !== eligibleB + x || p.provShift !== kept) stale.push([i, year]);
        // A split taken without drawing again costs less than the one before the draws.
        if (s.redraws === 0 && x !== s.from) {
          const was = { ...p, otherA: totalA - s.from, otherB: totalB + s.from, penA: eligibleA - s.from, penB: eligibleB + s.from, provShift: quebecKeeps(ctx, s.from, age, ageB) || 0 };
          if (!(taxFor(ctx, p, s.gains, s.trad) < taxFor(ctx, was, s.gains, s.trad))) worse.push([i, year]);
        }
        if (s.redraws === 3 && s.need > 0.02) unpaid.push([i, year]);
      }
      // The first year that differs had the same accounts at its start.
      const y = on.rows.findIndex((r, j) => r.tax !== off.rows[j].tax);
      if (y >= 0) {
        const a = on.rows[y], b = off.rows[y];
        if (a.expenses !== b.expenses) moved.push(i);
        if (a.shortfall > b.shortfall + 0.01) unpaid.push(i);
        const paid = (r) => r.tax + r.oasClawback - r.benefits, saved = paid(b) - paid(a); // (a row's tax leaves the OAS recovery out)
        if (plan.drawLine === 'none' && saved < -0.01) costlier.push([i, y]);
        // What the tax falls by stays in the accounts.
        if (saved > 1 && !(a.total - b.total > 0.5 * saved)) lost.push([i, y, saved, a.total - b.total]);
      }
      // Drawing again with the same split, or with another and back, is the year as it was, to the last bit.
      for (const how of ['redraw', 'swap']) if (JSON.stringify(run(how).rows) !== JSON.stringify(on.rows)) badBack.push([i, how]);
    }
    c.expect(over).toStrictEqual([]);
    c.expect(moved).toStrictEqual([]);
    c.expect(unpaid).toStrictEqual([]);
    c.expect(costlier).toStrictEqual([]);
    c.expect(badBack).toStrictEqual([]);
    c.expect(worse).toStrictEqual([]);
    c.expect(stale).toStrictEqual([]);
    c.expect(lost).toStrictEqual([]);
    c.expect(leak).toStrictEqual([]);
    for (const n of [0, 1, 2, 3]) c.expect(seen[n] > (n === 3 ? 0 : 20), `${n} redraws: ${JSON.stringify(seen)}`).toBe(true);
  });

  it("keeps Quebec's tax on a pension split before 65 with the partner who got it, for the new split too", async () => {
    const run = await runs({ ...BARE, province: 'qc', ageA: 62, ageB: 75, lifeExpectancyA: 64, lifeExpectancyB: 77, pensionCoverage: 'a', pensionYearlyA: 90000, pensionStartAgeA: 60, rrspA: 0, rrspB: 700000, spending: 130000 }), splits = [];
    run(null, {}, splits);
    // B's withdrawals turn the split round: from A's pension to B's RRIF, which a partner of 75 may split in full.
    c.expect(splits[0].from > 1000 && splits[0].split.x < -1000, `${splits[0].from} ${splits[0].split.x}`).toBe(true);
    c.expect(splits[0].profile.provShift).toBe(0);
  });
  it("counts a meltdown before the year's first tax, also in a year that needs no draw", async () => {
    const run = await runs({ ...BARE, ageA: 75, ageB: 75, rrspA: 400000, pensionCoverage: 'a', pensionYearlyA: 90000, pensionStartAgeA: 60, spending: 50000, meltdownEnabled: true, meltdownStartAge: 72, meltdownEndAge: 80, meltdownBracket: 26 }), splits = [],
      on = run(null, {}, splits).rows[0], off = run('off').rows[0];
    c.expect(splits.length === 0 || splits[0].split.year > 0).toBe(true);
    c.expect(off.tax - on.tax > 100, `${off.tax} ${on.tax}`).toBe(true);
  });

  it('changes nothing where there is nothing to split again', async () => {
    const same = async (patch) => {
      const run = await runs({ ...BARE, ...patch });
      c.expect(run().rows, JSON.stringify(patch)).toStrictEqual(run('off').rows);
    };
    await same({ pensionSplitEnabled: false });
    await same({ singlePerson: true });
    await same({ ageA: 62, ageB: 62, retireAgeA: 62, retireAgeB: 62, lifeExpectancyA: 70, lifeExpectancyB: 70 }); // (no RRIF yet)
    await same({ tfsaA: 3000000, rrspA: 0 }); // (TFSA money only)
    // After a death, and in a short first year.
    const dies = await runs({ ...BARE, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 76 }), splits = [];
    dies(null, {}, splits);
    c.expect(splits.every((s) => s.split.year <= 1)).toBe(true);
    const stub = await runs({ ...BARE, spending: 220000, planStartMonth: 7 }), short = [];
    stub(null, {}, short);
    c.expect(short[0].split.year).toBe(1);
    c.expect(stub().rows[0]).toStrictEqual(stub('off').rows[0]);
    c.expect(stub().rows[0].traditionalWithdrawn > stub().rows[0].rmd + 10000).toBe(true); // (it draws)
  });

  it('a search from a start is within $10 of the full one', async () => {
    const w = await world('canada');
    let k = 977;
    const u = () => (k = (k * 48271) % 2147483647) / 2147483647, worst = [];
    for (const province of ['on', 'qc', 'mb']) {
      await w.setState({ province, singlePerson: false });
      const tax = await w.load('canada/core/tax/tax.js'), ctx = await w.ctx();
      for (let i = 0; i < 100; i++) {
        const eA = u() * 90000, eB = u() < 0.5 ? 0 : u() * 40000, a = eA + 9000 + u() * 40000, b = eB + 9000 + u() * 30000, ageA = 65 + Math.floor(u() * 20), ageB = 60 + Math.floor(u() * 20), oasB = ageB >= 65 ? 9000 : 0,
          solve = (start) => tax.solvePensionSplit(ctx, a, b, eA, eB, 3, ageA, ageB, 9000, oasB, 0, null, start),
          // (earnings above the income: no Quebec health contributions, which neither search counts)
          cost = (x) => tax.incomeTaxCA(ctx, { otherA: a - x, otherB: b + x, dtcA: 0, dtcB: 0, penA: eA - x, penB: eB + x, ageA, ageB, singlePerson: false, year: 3, oasA: 9000, oasB, earnedA: 1e6, earnedB: 1e6, dependents: [], provShift: tax.quebecKeeps(ctx, x, ageA, ageB) }, 0, 0);
        worst.push(cost(solve(0.3 * eA)) - cost(solve(null)));
      }
    }
    c.expect(Math.max(...worst) < 10, String(Math.max(...worst))).toBe(true);
  });
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(48);
});
