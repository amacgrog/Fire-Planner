// HSA and medical care in the US engine (2026-12-26 design, the risk table): zero-return plans followed by hand, two-run comparisons.
import { describe, it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 163;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const near = (got, want, what, tol = 1e-6) => c.expect(Math.abs(got - want) <= tol, `${what}: ${got}, expected ${want}`).toBe(true);
const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], otherAssets: [], incomeChanges: [], medicalChanges: [] };
// Texas, no returns, prices or premiums, no contributions to retirement accounts, no Social Security (from 70), the money in cash.
const FLAT = {
  ...LISTS0, stateTax: 'tx', inflation: 0, medicalInflation: 0, incomeGrowth: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0,
  bondYears: 0, cliffGuardEnabled: false, rothConvEnabled: false, acaEnabled: false, healthcare: 0, medicareYearly: 0, healthPremiumA: 0, healthPremiumB: 0,
  tenure: 'rent', rent: 0, taxable: 0, basisRatio: 100, cash: 500000, cashReserve: 0, tradIraA: 0, tradIraB: 0, trad401kA: 0, trad401kB: 0, rothIraA: 0, rothIraB: 0,
  roth401kA: 0, roth401kB: 0, k401PctA: 0, k401PctB: 0, catchupPctA: 0, catchupPctB: 0, iraPctA: 0, iraPctB: 0, ssMonthlyA: 0, ssMonthlyB: 0, ssStartAgeA: 70, ssStartAgeB: 70,
  survivorEnabled: false, spending: 20000,
};
const SINGLE = { ...FLAT, singlePerson: true, ageA: 50, retireAgeA: 50, lifeExpectancyA: 54 };
const COUPLE = { ...FLAT, singlePerson: false, filingStatus: 'mfj', ageA: 50, ageB: 50, retireAgeA: 50, retireAgeB: 50, lifeExpectancyA: 54, lifeExpectancyB: 54 };
const HSA = { hsaEnabled: true, hsaBalanceA: 0, hsaBalanceB: 0, hsaContribA: 0, hsaContribB: 0, hsaEmployerA: 0, hsaEmployerB: 0, hsaCoverage: 'family', hsaUse: 'now' };

async function run(patch, { hist = null, taxFn = null } = {}) {
  const w = await world();
  await w.setState(patch);
  const e = await engine(w);
  const sim = hist ? e.simulateHistoricalRaw(hist) : e.simulateRaw();
  return { w, e, sim, rows: sim.rows, trace: taxFn ? e.accountTrace() : null };
}
const col = (rows, k) => rows.map((r) => r[k]);
const ZERO_HIST = (y) => [1960 + y, 0, 0, 0, 0];
const change = (o) => ({ name: '', owner: 'A', unemployed: false, amount: 0, startAge: 50, endAge: 120, weeks: 26, ...o });

describe('medical care and the payment', () => {
  it('a retired single person, by hand, in both withdrawal strategies', async () => {
    for (const hist of [null, ZERO_HIST]) {
      const { rows } = await run({ ...SINGLE, medicalCare: 3000, ...HSA, hsaBalanceA: 10000 }, { hist });
      c.expect(col(rows, 'medicalCare')).toStrictEqual([3000, 3000, 3000, 3000, 3000]);
      c.expect(col(rows, 'hsaPaid')).toStrictEqual([3000, 3000, 3000, 1000, 0]);
      c.expect(col(rows, 'hsaBalance')).toStrictEqual([7000, 4000, 1000, 0, 0]);
      c.expect(col(rows, 'expenses')).toStrictEqual([23000, 23000, 23000, 23000, 23000]);
      // 510,000 less 23,000 a year, whoever pays
      c.expect(col(rows, 'investable')).toStrictEqual([487000, 464000, 441000, 418000, 395000]);
      c.expect(col(rows, 'total')).toStrictEqual([487000, 464000, 441000, 418000, 395000]);
      c.expect(col(rows, 'tax')).toStrictEqual([0, 0, 0, 0, 0]);
    }
  });
  it('care without an HSA comes from the cash flow; no key, no change without either', async () => {
    const plain = await run(SINGLE);
    c.expect(col((await run({ ...SINGLE, medicalCare: 3000 })).rows, 'investable')).toStrictEqual([477000, 454000, 431000, 408000, 385000]);
    c.expect(plain.rows.some((r) => Object.keys(r).some((k) => k === 'medicalCare' || k.startsWith('hsa')))).toBe(false);
    // amounts left behind with the box off
    const off = await run({ ...SINGLE, ...HSA, hsaEnabled: false, hsaBalanceA: 9000, hsaContribA: 1000 });
    c.expect(JSON.stringify(off.rows)).toBe(JSON.stringify(plain.rows));
    c.expect(off.sim.estate.traditional).toBe(plain.sim.estate.traditional);
    const care = (await run({ ...SINGLE, medicalCare: 3000 })).rows[0];
    c.expect('hsaBalance' in care).toBe(false);
    c.expect('medicalCare' in (await run({ ...SINGLE, ...HSA })).rows[0]).toBe(false);
  });
  it('the change list, prices and the extra healthcare growth', async () => {
    const list = { medicalChanges: [{ name: '', amount: 5000, startAge: 52, endAge: 53 }] };
    c.expect(col((await run({ ...SINGLE, medicalCare: 3000, ...list })).rows, 'medicalCare')).toStrictEqual([3000, 3000, 5000, 5000, 3000]);
    c.expect(col((await run({ ...SINGLE, ...list })).rows, 'medicalCare')).toStrictEqual([0, 0, 5000, 5000, 0]);
    // prices 10% up and 20% more for healthcare: x1.32 a year
    const { rows } = await run({ ...SINGLE, medicalCare: 1000, inflation: 10, medicalInflation: 20 });
    near(rows[2].medicalCare, 1742.4, 'year 2');
  });
  it('only once retired: while one partner works the balance is kept', async () => {
    const P = { ...COUPLE, retireAgeB: 52, incomeB: 50000, medicalCare: 2000, ...HSA, hsaBalanceA: 10000 };
    c.expect(col((await run({ ...P, hsaUse: 'retired' })).rows, 'hsaPaid')).toStrictEqual([0, 0, 2000, 2000, 2000]);
    c.expect(col((await run(P)).rows, 'hsaPaid')).toStrictEqual([2000, 2000, 2000, 2000, 2000]);
  });
  it('an account that pays everything leaves every other balance as without the costs', async () => {
    const P = { ...SINGLE, cash: 0, tradIraA: 900000, returnRate: 6, dividendYield: 2, inflation: 2, medicalInflation: 1, ltcEnabled: true, ltcAgeA: 52, spending: 30000, lifeExpectancyA: 60 };
    const with0 = (await run({ ...P, medicalCare: 4000, ltcYearlyA: 7000, ...HSA, hsaBalanceA: 500000 })).rows,
      none = (await run({ ...P, ltcYearlyA: 0 })).rows;
    c.expect(with0.every((r, i) => Math.abs(r.traditional - none[i].traditional) < 0.01 && Math.abs(r.tax - none[i].tax) < 0.01)).toBe(true);
    c.expect(with0.every((r) => Math.abs(r.hsaPaid - r.medicalCare - r.ltc) < 1e-6)).toBe(true);
    c.expect(with0[2].ltc > 7000).toBe(true);
  });
  it('the bond reserve is sized on costs less the payment', async () => {
    const P = { ...SINGLE, cash: 0, tradIraA: 900000, bondYears: 4, bondCapPct: 0, bondGlideYears: 0, spending: 30000 };
    const none = (await run(P)).rows,
      paid = (await run({ ...P, medicalCare: 5000, ...HSA, hsaBalanceA: 100000 })).rows,
      unpaid = (await run({ ...P, medicalCare: 5000 })).rows;
    near(paid[3].bonds, none[3].bonds, 'paid by the HSA', 0.01);
    c.expect(unpaid[3].bonds > none[3].bonds + 10000).toBe(true);
  });
  it('Part B from 65: the standard premium, at most the partner\'s part of the entered cost', async () => {
    const P = { ...COUPLE, ageA: 64, ageB: 63, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 67, lifeExpectancyB: 66, ...HSA, hsaBalanceA: 100000 };
    // 202.90 x 12 = 2,434.80 a person; B's from 65, which A's account pays too
    const std = col((await run({ ...P, medicareYearly: 10000 })).rows, 'hsaPaid');
    [0, 2434.8, 4869.6, 4869.6].forEach((x, i) => near(std[i], x, `year ${i}`));
    c.expect(col((await run({ ...P, medicareYearly: 3000 })).rows, 'hsaPaid')).toStrictEqual([0, 1500, 3000, 3000]);
    // an owner under 65 pays no Medicare premium
    c.expect(col((await run({ ...P, medicareYearly: 3000, hsaBalanceA: 0, hsaBalanceB: 100000 })).rows, 'hsaPaid')).toStrictEqual([0, 0, 3000, 3000]);
    const one = { ...SINGLE, ageA: 65, retireAgeA: 65, lifeExpectancyA: 66, ...HSA, hsaBalanceA: 100000 };
    c.expect(col((await run({ ...one, medicareYearly: 2000 })).rows, 'hsaPaid')).toStrictEqual([2000, 2000]);
    // on an employer's plan at 65: no Medicare yet
    c.expect(col((await run({ ...one, retireAgeA: 66, incomeA: 50000, medicareYearly: 2000 })).rows, 'hsaPaid')).toStrictEqual([0, 2000]);
    // self-employed with the 162(l) deduction open: the premium is not the HSA's
    c.expect(col((await run({ ...one, retireAgeA: 66, incomeA: 50000, incomeKindA: 'self', medicareYearly: 2000 })).rows, 'hsaPaid')).toStrictEqual([0, 2000]);
  });
});

describe('contributions and tax', () => {
  const WORK = { ...COUPLE, retireAgeA: 60, retireAgeB: 60, incomeA: 120000, incomeB: 60000, spending: 60000 };
  const SAME = ['tax', 'magiProxy', 'wages', 'expenses', 'taxable', 'cash', 'traditional'];
  it('a W-2 contribution equals the same dollars of premium, to the cent and every year', async () => {
    // 100 a paycheck x 26 and 50 x 26
    const hsa = (await run({ ...WORK, ...HSA, hsaContribA: 2600, hsaContribB: 1300 })).rows,
      prem = (await run({ ...WORK, healthPremiumA: 100, healthPremiumB: 50 })).rows;
    for (const k of SAME) c.expect(col(hsa, k)).toStrictEqual(col(prem, k));
    c.expect(col(hsa, 'payrollPremiums')).toStrictEqual([0, 0, 0, 0, 0]);
    c.expect(col(hsa, 'hsaContrib')).toStrictEqual([3900, 3900, 3900, 3900, 3900]);
    c.expect(col(hsa, 'hsaBalance')).toStrictEqual([3900, 7800, 11700, 15600, 19500]);
    // the employer's money is no one's income and no one's cash
    const er = (await run({ ...WORK, ...HSA, hsaContribA: 2600, hsaContribB: 1300, hsaEmployerB: 500 })).rows;
    for (const k of SAME) c.expect(col(er, k)).toStrictEqual(col(prem, k));
    c.expect(er[4].hsaBalance).toBe(22000);
    c.expect(er[0].hsaEmployer).toBe(500);
  });
  it('conservation: every row\'s balances move by what came in less what went out', async () => {
    const P = { ...WORK, retireAgeA: 52, retireAgeB: 53, lifeExpectancyA: 60, lifeExpectancyB: 60, k401PctA: 50, matchA: 5, stateTax: 'ca', medicalCare: 15000, ...HSA, hsaBalanceA: 4000, hsaBalanceB: 1000, hsaContribA: 3000, hsaContribB: 2000, hsaEmployerA: 700 };
    for (const hist of [null, ZERO_HIST]) {
      const { rows } = await run(P, { hist });
      let last = 505000, worst = 0;
      for (const r of rows) {
        const want = last + r.wages + r.employerContrib + r.hsaContrib + r.hsaEmployer - r.tax - r.expenses;
        worst = Math.max(worst, Math.abs(r.investable - want));
        last = r.investable;
      }
      c.expect(worst < 0.02, `worst ${worst}`).toBe(true);
      c.expect(rows.some((r) => r.hsaPaid > 0 && r.hsaPaid < 15000)).toBe(true);
    }
  });
  it('contributions stop in an Unemployed change and at retirement; from 65 with Social Security', async () => {
    const P = { ...WORK, retireAgeA: 53, ...HSA, hsaContribA: 1000 };
    c.expect(col((await run(P)).rows, 'hsaContrib')).toStrictEqual([1000, 1000, 1000, 0, 0]);
    c.expect(col((await run({ ...P, incomeChanges: [change({ unemployed: true, startAge: 51, endAge: 51, weeks: 0 })] })).rows, 'hsaContrib')).toStrictEqual([1000, 0, 1000, 0, 0]);
    const old = { ...SINGLE, ageA: 63, retireAgeA: 70, lifeExpectancyA: 67, incomeA: 80000, ...HSA, hsaContribA: 2000, hsaEmployerA: 100 };
    c.expect(col((await run(old)).rows, 'hsaContrib')).toStrictEqual([2000, 2000, 2000, 2000, 2000]);
    const ss = (await run({ ...old, ssMonthlyA: 2000, ssStartAgeA: 63 })).rows;
    c.expect(col(ss, 'hsaContrib')).toStrictEqual([2000, 2000, 0, 0, 0]);
    c.expect(col(ss, 'hsaEmployer')).toStrictEqual([100, 100, 0, 0, 0]);
    // self-employed: on Medicare from 65
    c.expect(col((await run({ ...old, incomeKindA: 'self' })).rows, 'hsaContrib')).toStrictEqual([2000, 2000, 0, 0, 0]);
  });
  it('the family limit is shared by a married couple and not by an unmarried one', async () => {
    const P = { ...WORK, ...HSA, hsaContribA: 8750, hsaContribB: 8750 };
    c.expect((await run(P)).rows[0].hsaContrib).toBe(8750);
    c.expect((await run({ ...P, filingStatus: 'single' })).rows[0].hsaContrib).toBe(17500);
  });
  it('self-employed: off the income, not off the self-employment tax', async () => {
    const P = { ...SINGLE, retireAgeA: 60, incomeA: 100000, incomeKindA: 'self' };
    const off = await run(P, { taxFn: true }),
      on = await run({ ...P, ...HSA, hsaContribA: 4000 }, { taxFn: true });
    near(on.rows[0].magiProxy, off.rows[0].magiProxy - 4000, 'MAGI');
    near(on.rows[0].wages, off.rows[0].wages - 4000, 'cash');
    c.expect(on.trace[0].ficaTax).toBe(off.trace[0].ficaTax);
    c.expect(on.trace[0].profile.sePlanNetA).toBe(off.trace[0].profile.sePlanNetA);
    c.expect(on.rows[0].tax < off.rows[0].tax).toBe(true);
    near(on.rows[0].investable, off.rows[0].investable + off.rows[0].tax - on.rows[0].tax, 'the tax saved');
  });
  it('own money is held to the pay the return has left, so no deduction is lost', async () => {
    // $30,000 of pay, 80% of it to a traditional 401(k) (80% of the $24,500 limit and 55% of the $8,000 from 50: $24,000): $6,000 is left, and nothing is taxed
    const W2 = { ...SINGLE, retireAgeA: 60, incomeA: 30000, k401PctA: 80, catchupPctA: 55, k401TypeA: 'traditional', ...HSA, hsaContribA: 8750 };
    const w2 = (await run(W2)).rows[0];
    c.expect(w2.hsaContrib).toBe(6000);
    c.expect(w2.magiProxy).toBe(0);
    // the premium counts too: 100 x 26
    c.expect((await run({ ...W2, healthPremiumA: 100 })).rows[0].hsaContrib).toBe(3400);
    // a Roth 401(k) is taxed pay: the limit holds
    c.expect((await run({ ...W2, k401TypeA: 'roth' })).rows[0].hsaContrib).toBe(8750);
    // from July: $15,000 of pay, $12,000 to the 401(k)
    near((await run({ ...W2, planStartMonth: 7 })).rows[0].hsaContrib, 3000, 'half a year');
    // $6,000 of profit: 6,000 x 0.9235 x 0.153 = 847.773 of self-employment tax, half of it 423.8865, leaves 5,576.1135
    const SE = { ...COUPLE, retireAgeA: 60, retireAgeB: 60, incomeA: 6000, incomeKindA: 'self', incomeB: 80000, ...HSA, hsaContribA: 6000 };
    const se = (await run(SE)).rows[0];
    near(se.hsaContrib, 5576.1135, 'self-employed');
    near(se.magiProxy, 80000, 'the other income is untouched');
    // half of that to the Solo 401(k) (2,788.05675), half of the rest to a traditional IRA (1,394.028375)
    near((await run({ ...SE, k401PctA: 50, k401TypeA: 'traditional', iraPctA: 50, iraTypeA: 'traditional' })).rows[0].hsaContrib, 1394.028375, 'after the plans');
  });
  it('a self-employed partner has no employer: the amount counts as 0', async () => {
    const P = { ...WORK, incomeKindA: 'self', ...HSA, hsaContribA: 8000, hsaEmployerA: 3000, hsaEmployerB: 500 };
    const { rows } = await run(P);
    c.expect(rows[0].hsaEmployer).toBe(500);
    c.expect(rows[0].hsaContrib).toBe(8000);
    c.expect((await run({ ...P, incomeKindA: 'w2' })).rows[0].hsaEmployer).toBe(3500);
  });
  it('W-2 pay with a business beside it: the contribution frees Social Security wage base, as the premium does', async () => {
    const P = {
      ...SINGLE, retireAgeA: 60, incomeA: 180000,
      incomeSources: [{ name: '', kind: 'self', owner: 'A', amount: 20000, startAge: 50, endAge: 60, contribute: true, deferralPct: 20, deferralType: 'traditional', profitSharingPct: 10 }],
    };
    for (const more of [{}, { planStartMonth: 7 }]) {
      const hsa = (await run({ ...P, ...more, ...HSA, hsaContribA: 2600 })).rows,
        prem = (await run({ ...P, ...more, healthPremiumA: 100 })).rows;
      for (const k of SAME) c.expect(col(hsa, k)).toStrictEqual(col(prem, k));
    }
    // 2,600 less pay under the $184,500 base: 12.4% more on the business (322.40), 7.65% less on the pay (198.90)
    const off = await run(P, { taxFn: true }), on = await run({ ...P, ...HSA, hsaContribA: 2600 }, { taxFn: true });
    near(on.trace[0].ficaTax, off.trace[0].ficaTax + 123.5, 'payroll and self-employment tax');
  });
  it('California and New Jersey tax both contributions and the dividends; Texas and New York do not', async () => {
    const one = { ...SINGLE, retireAgeA: 60, incomeA: 150000 },
      two = { ...COUPLE, retireAgeA: 60, retireAgeB: 60, incomeA: 100000, incomeB: 100000 },
      H = { ...HSA, hsaContribA: 3000, hsaEmployerA: 500, hsaEmployerB: 500, hsaBalanceA: 25000, hsaBalanceB: 25000, dividendYield: 2 };
    const tax = async (p) => (await run({ ...p, cash: 0 })).rows[0].tax;
    // [household, employer money + dividends: 500 + 500 (B's too for two)]
    for (const [name, p, extra] of [['single', one, 1000], ['joint', two, 2000], ['two returns', { ...two, filingStatus: 'single' }, 2000]]) {
      const fed = (await tax({ ...p, ...H })) - (await tax({ ...p, dividendYield: 2 }));
      c.expect(fed < 0).toBe(true);
      // the state's marginal rate on all of the HSA money but the own contribution, which it taxed before as pay
      for (const [st, rate] of [['ca', 0.093], ['nj', 0.0637]]) {
        const d = (await tax({ ...p, ...H, stateTax: st })) - (await tax({ ...p, dividendYield: 2, stateTax: st }));
        near(d, fed + rate * extra, `${name} ${st}`);
      }
      const ny = (await tax({ ...p, ...H, stateTax: 'ny' })) - (await tax({ ...p, dividendYield: 2, stateTax: 'ny' }));
      c.expect(ny < fed).toBe(true);
    }
  });
  it('a survivor\'s state money is on the survivor\'s return, whoever died', async () => {
    const P = { ...COUPLE, stateTax: 'ca', retireAgeA: 60, retireAgeB: 60, incomeA: 100000, incomeB: 100000, survivorEnabled: true, survivorDeathAge: 51, ...HSA, hsaContribA: 2000, hsaContribB: 2000, hsaEmployerA: 500, hsaEmployerB: 500, hsaBalanceA: 20000, hsaBalanceB: 20000, dividendYield: 2 };
    const a = (await run({ ...P, survivorPartner: 'A' }, { taxFn: true })), b = (await run({ ...P, survivorPartner: 'B' }, { taxFn: true }));
    c.expect(col(a.rows, 'tax')).toStrictEqual(col(b.rows, 'tax'));
    c.expect(col(a.rows, 'investable')).toStrictEqual(col(b.rows, 'investable'));
    // year 1: 2,500 in and 2% of 45,000
    c.expect([a.trace[1].profile.stateHsaA, a.trace[1].profile.stateHsaB]).toStrictEqual([3400, 0]);
    c.expect([a.trace[0].profile.stateHsaA, a.trace[0].profile.stateHsaB]).toStrictEqual([2900, 2900]);
  });
  it('the marketplace premium reads a MAGI lower by the contribution, and the year converges', async () => {
    const P = { ...COUPLE, retireAgeA: 60, incomeA: 70000, employerCoversSpouseA: false, acaEnabled: true, healthcare: 24000, tradIraA: 500000, retireAgeB: 50, spending: 90000, cash: 0 };
    const hsa = await run({ ...P, ...HSA, hsaContribA: 2600 }, { taxFn: true }),
      prem = await run({ ...P, healthPremiumA: 100 }, { taxFn: true });
    for (const k of ['healthcare', 'tax', 'magiProxy', 'traditionalWithdrawn']) c.expect(col(hsa.rows, k)).toStrictEqual(col(prem.rows, k));
    c.expect(hsa.trace.some((t) => t.passes > 1)).toBe(true);
    c.expect(hsa.trace.every((t) => !t.forcedPass && !t.capPicked)).toBe(true);
    // the same draws from cash: the MAGI falls by exactly the contribution, and the premium with it
    const Q = { ...P, tradIraA: 0, cash: 900000 },
      a = (await run({ ...Q, ...HSA, hsaContribA: 2600 })).rows, b = (await run(Q)).rows;
    c.expect(col(a, 'magiProxy').map((m, i) => b[i].magiProxy - m)).toStrictEqual([2600, 2600, 2600, 2600, 2600]);
    c.expect(a[0].healthcare < b[0].healthcare).toBe(true);
  });
  it('conversions up to an IRMAA line with the guard on: as with the same dollars of premium, and every year converges', async () => {
    const P = { ...COUPLE, stateTax: 'ny', ageA: 60, ageB: 60, retireAgeA: 63, retireAgeB: 63, lifeExpectancyA: 72, lifeExpectancyB: 72, incomeA: 90000, medicareYearly: 0, tradIraA: 1500000, taxable: 600000, ssMonthlyA: 2500, spending: 70000, rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 72, rothConvBracket: 22, cliffGuardEnabled: true };
    const on = await run({ ...P, ...HSA, hsaContribA: 2600 }, { taxFn: true }), prem = await run({ ...P, healthPremiumA: 100 });
    for (const k of ['tax', 'magiProxy', 'healthcare', 'conversionAmount', 'traditional', 'roth']) c.expect(col(on.rows, k)).toStrictEqual(col(prem.rows, k));
    c.expect(on.rows.some((r) => r.conversionAmount > 0 && r.age >= 63)).toBe(true);
    c.expect(on.trace.every((t) => !t.forcedPass && !t.capPicked)).toBe(true);
  });
  it('the medical deduction counts the care less what the HSA paid', async () => {
    const P = { ...SINGLE, ageA: 60, retireAgeA: 60, lifeExpectancyA: 61, pensionCoverage: 'a', pensionYearlyA: 100000, pensionStartAgeA: 60 };
    const tax = async (p) => (await run({ ...P, ...p })).rows[0].tax;
    const base = await tax({});
    // 40,000 less 7.5% of 100,000 is 32,500 against the standard 16,100: 16,400 at 22%
    near(await tax({ medicalCare: 40000 }), base - 3608, 'no HSA');
    // the HSA paid 10,000: 22,500, so 6,400 at 22%
    near(await tax({ medicalCare: 40000, ...HSA, hsaBalanceA: 10000 }), base - 1408, '10,000 from the HSA');
    c.expect(await tax({ medicalCare: 40000, ...HSA, hsaBalanceA: 90000 })).toBe(base);
  });
});

describe('returns, deaths, a part year, two returns, the estate', () => {
  it('the balance follows its rule on a historical path', async () => {
    const R = [10, -20, 30, 5, 0];
    const { rows } = await run({ ...COUPLE, retireAgeA: 52, incomeA: 90000, medicalCare: 3000, ...HSA, hsaBalanceA: 20000, hsaContribA: 5000, hsaEmployerA: 1000 }, { hist: (y) => [1960 + y, R[y], 0, 0, 0] });
    // mid-year money: open x (1 + r) + (in - 3,000) x (1 + r / 2)
    let b = 20000;
    R.forEach((p, i) => {
      const r = p / 100;
      b = b * (1 + r) + ((i < 2 ? 6000 : 0) - 3000) * (1 + r / 2);
      near(rows[i].hsaBalance, b, `year ${i}`);
    });
  });
  it('the timing growth covers the HSA: the year\'s balances against an end-of-year run', async () => {
    const P = { ...SINGLE, returnRate: 10, medicalCare: 3000, ...HSA, hsaBalanceA: 10000, cash: 0, rothIraA: 200000 };
    const mid = (await run({ ...P, withdrawalTiming: 'mid' })).rows[0], end = (await run({ ...P, withdrawalTiming: 'end' })).rows[0];
    near(mid.hsaBalance - end.hsaBalance, -150, 'the HSA');
    near(mid.timingGrowth, mid.investable - end.investable, 'the row');
  });
  it('a death: the survivor takes the account over, the care halves', async () => {
    for (const who of ['A', 'B']) {
      const own = who === 'A' ? { hsaBalanceA: 10000 } : { hsaBalanceB: 10000 };
      const { rows } = await run({ ...COUPLE, medicalCare: 2000, survivorEnabled: true, survivorPartner: who, survivorDeathAge: 52, ...HSA, ...own });
      c.expect(col(rows, 'medicalCare')).toStrictEqual([2000, 2000, 1000, 1000, 1000]);
      c.expect(col(rows, 'hsaPaid')).toStrictEqual([2000, 2000, 1000, 1000, 1000]);
      c.expect(col(rows, 'hsaBalance')).toStrictEqual([8000, 6000, 5000, 4000, 3000]);
    }
  });
  it('a first year from July: half the care, half the contributions', async () => {
    const { rows } = await run({ ...SINGLE, retireAgeA: 52, incomeA: 100000, planStartMonth: 7, medicalCare: 3000, ...HSA, hsaContribA: 4000, hsaEmployerA: 1000 });
    c.expect(rows[0].share).toBe(0.5);
    c.expect(col(rows, 'medicalCare')).toStrictEqual([1500, 3000, 3000, 3000, 3000]);
    c.expect(col(rows, 'hsaContrib')).toStrictEqual([2000, 4000, 0, 0, 0]);
    c.expect(col(rows, 'hsaEmployer')).toStrictEqual([500, 1000, 0, 0, 0]);
    c.expect(col(rows, 'hsaBalance')).toStrictEqual([1000, 3000, 0, 0, 0]);
  });
  it('two unmarried people each pay their half', async () => {
    const P = { ...COUPLE, medicalCare: 4000, ...HSA, hsaBalanceA: 3000, hsaBalanceB: 10000 };
    c.expect(col((await run({ ...P, filingStatus: 'single' })).rows, 'hsaPaid')).toStrictEqual([4000, 3000, 2000, 2000, 2000]);
    const joint = col((await run(P)).rows, 'hsaPaid');
    [4000, 4000, 4000, 1000, 0].forEach((x, i) => near(joint[i], x, `joint, year ${i}`));
  });
  it('what is left is taxed to the heirs as traditional money', async () => {
    const w = await run({ ...SINGLE, ...HSA, hsaBalanceA: 10000, heirsEnabled: true, heirsTaxPct: 25 });
    const { afterTaxEndValueUS } = await w.w.load('us/core/cliff-plan/solver.js');
    c.expect(w.sim.estate.traditional).toBe(10000);
    c.expect(afterTaxEndValueUS(await w.w.ctx(), w.sim)).toBe(400000 + 7500);
  });
});
