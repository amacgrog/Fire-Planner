// The Canadian rules read on 2026-12-26: Quebec's minimum tax, pension plan and pension splitting, British Columbia's pause in indexing,
// Alberta's 2027 credit, the pension laws' LIF rules, and the 2027 provincial credits. Expected values are worked by hand.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(95);
});
const near = (a, b, label = '', tol = 0.005) => c.expect(Math.abs(a - b) <= tol, `${label}: ${a} is not ${b}`).toBe(true);
async function setup(patch = {}, year = 2026) {
  const w = await world();
  const inputs = await w.setState({ inflation: 0, ...patch });
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  return { w, inputs, tax: await w.load('canada/core/tax/tax.js'), ctx: newRunContext({ inputs, taxYear: year }) };
}

it('Quebec minimum tax: 19% over the exemption, less half of the credits, and its own carryover', async () => {
  const { w, tax, ctx } = await setup({ province: 'qc' });
  const { AMT_OUT } = await w.load('canada/core/tax/amt.js'),
    { PROV_TAX } = await w.load('canada/core/tax/rules.js');
  // A gain of 600,000 and nothing else. Quebec's own tax on the 300,000 counted: 7,608.30 + 10,323.65 + 5,655.60 + 25.75% x 167,755 =
  // 66,784.4625, less 14% x 18,952 = 2,653.28 (no living-alone amount is left): 64,131.1825.
  // The minimum: 19% x (600,000 - 183,680) = 79,100.80, less 1,326.64: 77,774.16.
  tax.personTaxCA(ctx, 0, 600000, 0);
  near(PROV_TAX.last, 64131.1825, 'the regular tax');
  near(AMT_OUT.addQ, 13642.9775, 'what the minimum adds');
  // The next year, 100,000 of income and no gain: 7,608.30 + 19% x 45,655 - 2,653.28 = 13,629.47, all of which the carryover can take off.
  const p = (carry, carryQ) => tax.personTaxCA(ctx, 100000, 0, 1, 0, 0, 0, null, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, carry, 0, 0, carryQ);
  const plain = p(0, 0);
  near(plain - p(0, 5000), 5000, 'a carryover of 5,000');
  near(plain - p(0, 20000), 13629.47, 'never more than the tax over the minimum');
  // A final return (-1) owes none, and no other province has it.
  tax.personTaxCA(ctx, 0, 600000, 0, 0, 0, 0, null, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, -1);
  c.expect(AMT_OUT.addQ).toBe(0);
  const on = await setup({ province: 'on' });
  on.tax.personTaxCA(on.ctx, 0, 600000, 0);
  c.expect((await on.w.load('canada/core/tax/amt.js')).AMT_OUT.addQ).toBe(0);
  // 2027's exemption: 19% x 5,785 less.
  const next = await setup({ province: 'qc' }, 2027);
  next.tax.personTaxCA(next.ctx, 0, 600000, 0);
  const T = await next.w.load('canada/core/tax/rules.js');
  // Regular: 7,847.70 + 10,649.50 + 5,833.20 + 25.75% x 163,590 (42,124.425) = 66,454.825, less 2,736.86; minimum 78,001.65 - 1,368.43.
  near(T.PROV_TAX.last, 63717.965, 'the 2027 regular tax');
  near((await next.w.load('canada/core/tax/amt.js')).AMT_OUT.addQ, 12915.255, 'the 2027 minimum');
});

it('a Quebec plan that pays the minimum tax gets it back', async () => {
  const { w } = await setup({
    province: 'qc', singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 75, incomeA: 0, returnRate: 0, dividendYield: 0, pensionCoverage: 'a', pensionYearlyA: 90000, pensionStartAgeA: 60,
    cppMonthlyA: 0, oasMonthlyA: 0, spending: 40000, bondYears: 0, taxable: 1500000, basisRatio: 0, tenure: 'rent', rent: 0,
    otherAssets: [], oneTimeIncome: [{ name: 'Shop', age: 60, amount: 800000, kind: 'gain', gainPct: 100, owner: 'A' }],
  });
  const { rows } = (await w.load('shared/core/projection/simulate.js')).simulateFresh();
  const sum = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  c.expect(rows[0].amt > 10000).toBe(true);
  c.expect(sum('amtCredit') > 0 && sum('amtCredit') <= sum('amt') + 1e-6).toBe(true);
});

it("before 65 a pension split moves nothing on Quebec's return", async () => {
  const { tax, ctx, w } = await setup({ province: 'qc' });
  const { PROV_TAX } = await w.load('canada/core/tax/rules.js');
  c.expect([tax.quebecKeeps(ctx, 20000, 64, 70), tax.quebecKeeps(ctx, 20000, 65, 60), tax.quebecKeeps(ctx, -20000, 70, 64), tax.quebecKeeps(ctx, -20000, 60, 65)]).toStrictEqual([20000, 0, -20000, 0]);
  // 80,000 of pension, 20,000 of it moved federally: Quebec still taxes 80,000 here and nothing of it there.
  const quebec = (income, pension, shift) => (tax.personTaxCA(ctx, income, 0, 0, 0, 60, pension, 80000, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, shift), PROV_TAX.last);
  c.expect(quebec(60000, 60000, 20000)).toBe(quebec(80000, 80000, 0));
  c.expect(quebec(20000, 20000, -20000)).toBe(quebec(0, 0, 0));
  const on = await setup({ province: 'on' });
  c.expect(on.tax.quebecKeeps(on.ctx, 20000, 60, 60)).toBe(0);
});

it('the QPP start factor: 0.5% to 0.6% a month before 65 by the size of the pension, 0.7% after it to 72', async () => {
  const { w, inputs } = await setup({ province: 'qc' });
  const { qppStartFactor, cppYearly, survivorCppYearly } = await w.load('canada/core/income/cpp-oas.js');
  near(qppStartFactor(60, 1), 0.64, '', 1e-12);
  near(qppStartFactor(60, 0.5), 0.67, '', 1e-12);
  near(qppStartFactor(62, 0), 0.82, '', 1e-12);
  near(qppStartFactor(72, 1), 1.588, '', 1e-12);
  // Retraite Quebec's 2026 maxima, a month: 964.90 at 60, 2,394.15 at 72; 2027: 1,010.19 and 2,506.53.
  const own = (monthly, start, year) => cppYearly({ ...inputs, cppMonthlyA: monthly, cppBenefitBasisA: 'at65', cppStartAgeA: start }, 'A', year) / 12;
  near(own(1507.65, 60, 2026), 964.9);
  near(own(1507.65, 72, 2026), 2394.15);
  near(own(1578.42, 60, 2027), 1010.19);
  near(own(1578.42, 72, 2027), 2506.53);
  // An amount entered as paid at 60 comes back to the amount at 65: 720.625 (half of the base maximum) x 0.67 = 482.81875.
  const late = (monthly, basis, start) => survivorCppYearly({ ...inputs, cppMonthlyA: monthly, cppBenefitBasisA: basis, cppStartAgeA: start, cppMonthlyB: 0 }, 'B', 70, 2026) / 12;
  near(late(482.81875, 'atClaim', 60), 432.375); // 60% of 720.625
  near(late(720.625, 'at65', 60), 432.375);
  near(late(1507.65 * 0.64, 'atClaim', 60), 881.48);
  near(late(720.625 * 1.588, 'atClaim', 72), 432.375);
});

it("the QPP survivor's pension: Retraite Quebec's maxima by age", async () => {
  const at = async (year, kids) => {
    const { w, inputs } = await setup({ province: 'qc', ageA: 40, ageB: 40, children: kids ? [{ name: 'Kid', birthYear: 2020, joinYear: 2020 }] : [] });
    const { survivorCppYearly } = await w.load('canada/core/income/cpp-oas.js');
    return (age, late) => survivorCppYearly({ ...inputs, cppMonthlyA: late, cppBenefitBasisA: 'at65', cppStartAgeA: 65, cppMonthlyB: 0 }, 'B', age, year) / 12;
  };
  const a = await at(2026, false);
  near(a(44, 1507.65), 719.5, 'under 45');
  near(a(45, 1507.65), 1173.58, '45 to 64');
  near(a(64, 1507.65), 1173.58, '64');
  near(a(65, 1507.65), 881.48, 'from 65');
  // Half a pension, all of it base: the fixed part of 610.43 (524.61 in 2022, raised) and 37.5% of 720.
  near(a(50, 720), 880.43, 'a smaller pension');
  near(a(44, 720), 426.35, 'a smaller pension, under 45'); // 156.35 + 270
  const kids = await at(2026, true);
  near(kids(44, 1507.65), 1129.95, 'under 45 with a child');
  near(kids(44, 720), 836.8, 'a smaller pension, under 45 with a child'); // 566.80 + 270
  near(kids(45, 1507.65), 1173.58, 'a child changes nothing from 45');
  const b = await at(2027, false);
  near(b(44, 1578.42), 759.33, '2027');
  near(b(50, 1578.42), 1225.67, '2027');
  near(b(70, 1578.42), 931.8, '2027');
  near(b(50, 720), 896.91, '2027, a smaller pension'); // 626.91 + 270
});

it('QPP contributions stop after the year of the 72nd birthday, CPP at 70', async () => {
  const qc = await setup({ province: 'qc' }),
    on = await setup({ province: 'on' });
  // 2026: QPP 6.3% x 71,100 = 4,479.30 and 4% x 10,400 = 416; CPP 5.95% x 71,100 = 4,230.45 and 416.
  const cash = (s, age) => s.tax.payrollItems(s.ctx, 90000, 0, age).cash;
  near(cash(qc, 71) - cash(qc, 72), 4895.3, 'QPP');
  c.expect(cash(qc, 71)).toBe(cash(qc, 50));
  near(cash(on, 69) - cash(on, 70), 4646.45, 'CPP');
});

it('the start age: to 72 in Quebec, 70 elsewhere', async () => {
  const w = await world();
  c.expect((await w.setState({ province: 'qc', cppStartAgeA: 72, cppStartAgeB: 71 })).cppStartAgeA).toBe(72);
  const s = await w.setState({ province: 'on', cppStartAgeA: 72, cppStartAgeB: 71 });
  c.expect([s.cppStartAgeA, s.cppStartAgeB]).toStrictEqual([70, 70]);
});

it('British Columbia holds its amounts still to 2030, then indexes them', async () => {
  const { tax, ctx } = await setup({ province: 'bc', inflation: 3 });
  const at = (income, y) => tax.provincialTaxCA(ctx, income, y);
  for (const y of [1, 4]) c.expect(at(90000, y)).toBe(at(90000, 0));
  const f = 1.03 ** 3;
  near(at(90000 * f, 7), f * at(90000, 0), '2033', 0.1);
  // A plan that starts in 2027 has three still years after the first.
  const later = await setup({ province: 'bc', inflation: 3 }, 2027),
    from27 = (income, y) => later.tax.provincialTaxCA(later.ctx, income, y);
  c.expect(from27(90000, 3)).toBe(from27(90000, 0));
  near(from27(90000 * 1.03, 4), 1.03 * from27(90000, 0), '2031', 0.1);
});

it("Alberta's supplemental credit for 2027: 2% of the credit amounts over 62,424", async () => {
  const { tax, ctx } = await setup({ province: 'ab' }, 2027);
  // Credit amounts of 23,225 + 70,000 = 93,225: 8% of the 70,000 and 2% of 30,801.
  near(tax.provincialTaxCA(ctx, 200000, 0) - tax.provincialTaxCA(ctx, 200000, 0, 0, 0, 0, null, 0, -1, 0, 0, 70000), 5600 + 616.02);
});

it("each pension law's yearly maximum", async () => {
  const w = await world();
  const { LIF_LAWS: L, lawMaxShare, smallBalance } = await w.load('canada/core/accounts/locked-in.js');
  const pct = (code, age, rate = 0.0392, qcRate = 0.0675) => +(100 * lawMaxShare(L[code], age, rate, qcRate)).toFixed(4);
  // OSFI's 2027 table; the 6% table Newfoundland and Labrador prints; Manitoba's factors.
  c.expect([55, 60, 65, 70, 75, 80, 85].map((a) => pct('federal', a))).toStrictEqual([5.4205, 5.7465, 6.2494, 7.0785, 8.6065, 11.8168, 21.5668]);
  for (const code of ['on', 'ab', 'bc', 'nl']) c.expect([55, 60, 65, 70, 75, 80, 85].map((a) => pct(code, a))).toStrictEqual([6.507, 6.8537, 7.3799, 8.225, 9.7135, 12.8177, 22.3959]);
  c.expect([50, 55, 60, 64].map((a) => pct('mb', a))).toStrictEqual([6.1, 6.4, 6.7, 7.1]);
  c.expect([55, 65, 70, 75, 80, 85, 87, 88, 95].map((a) => pct('ns', a))).toStrictEqual([6.4, 7.2, 7.9, 9.1, 11.5, 16, 18.9, 20, 20]);
  // New Brunswick (Regulation 91-195, s. 22(2) and (5)) has Ontario's formula; FCNB prints 6.23197% for 50 reached in the year, 49 on January 1.
  c.expect([49, 65, 75, 85, 89].map((a) => pct('nb', a))).toStrictEqual([6.232, 7.3799, 9.7135, 22.3959, 100]);
  for (const a of [55, 70]) c.expect(lawMaxShare(L.nb, a, 0.0392)).toBe(lawMaxShare(L.on, a, 0.0392));
  // No maximum: Quebec from 55, Saskatchewan at any age, Manitoba from 65; and everywhere at 89 but under Nova Scotia's table.
  c.expect([pct('qc', 54), pct('qc', 55), pct('sk', 50), pct('mb', 65), pct('nb', 88), pct('on', 89), pct('federal', 89)]).toStrictEqual([6.75, 100, 100, 100, 51.4563, 100, 100]);
  // Small balances on 2026's 74,600: shares of 50, 40 and 20%.
  const small = (code, age) => +smallBalance(L[code], age, 74600).toFixed(2);
  c.expect([small('federal', 53), small('federal', 54), small('ns', 54), small('on', 54)]).toStrictEqual([0, 37300, 37300, 29840]);
  c.expect([small('qc', 64), small('qc', 65), small('bc', 64), small('bc', 65), small('ab', 40), small('sk', 70)]).toStrictEqual([0, 29840, 14920, 29840, 14920, 14920]);
  c.expect([small('nl', 40), small('nl', 54)]).toStrictEqual([7460, 29840]);
  // Manitoba grows the balance at 6% a year to 65 first: 29,840 / 1.06^5 at 60.
  c.expect([small('mb', 60), small('mb', 65)]).toStrictEqual([22298.18, 29840]);
});

// Nothing grows and prices stand still.
const FLAT = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 95, incomeA: 0, inflation: 0, medicalInflation: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0,
  tenure: 'rent', rent: 0, healthcare: 0, bondYears: 0, pensionCoverage: 'none', cppMonthlyA: 0, oasMonthlyA: 0, cppMonthlyB: 0, oasMonthlyB: 0,
  taxable: 0, basisRatio: 100, cash: 0, cashReserve: 0, rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0, spending: 20000, lockedStartAgeA: 60,
};
async function sim(patch) {
  const w = await world();
  await w.setState({ ...FLAT, ...patch });
  return (await w.load('shared/core/projection/simulate.js')).simulateFresh().rows;
}

it('the law picked decides what the LIF pays and unlocks', async () => {
  const first = async (law, patch) => (await sim({ lockedLawA: law, lockedA: 400000, ...patch }))[0];
  // 6.8537% of 400,000 in Ontario, 6.7% in Nova Scotia, all that is needed in Quebec and Saskatchewan.
  const rich = { spending: 120000 };
  near((await first('on', rich)).lifPaid, 27414.8, 'Ontario', 0.3);
  near((await first('ns', rich)).lifPaid, 26800, 'Nova Scotia');
  for (const law of ['qc', 'sk']) c.expect((await first(law, rich)).shortfall).toBe(0);
  // Half can be unlocked at 60 under some laws; none in British Columbia, Quebec, Saskatchewan and Newfoundland and Labrador.
  const half = { lockedUnlockPctA: 50 };
  for (const law of ['federal', 'on', 'ab', 'mb', 'ns']) c.expect((await first(law, half)).unlocked).toBe(200000);
  for (const law of ['bc', 'qc', 'sk', 'nl']) c.expect((await first(law, half)).unlocked).toBe(undefined);
  // New Brunswick: three yearly maximums (6.8537% at 60) are less than 25%.
  near((await first('nb', half)).unlocked, 82244.4, 'New Brunswick', 0.5);
  // Alberta from 50, Ontario from the year of the 55th birthday.
  const young = { ageA: 50, retireAgeA: 50, lockedStartAgeA: 50, ...half };
  // Quebec under 55: 6.25% of 400,000 in 2026.
  near((await first('qc', { ...young, spending: 60000 })).lifPaid, 25000, 'Quebec under 55');
  c.expect([(await first('ab', young)).unlocked, (await first('on', young)).unlocked]).toStrictEqual([200000, undefined]);
});

it("under some laws last year's return can be drawn when it is more", async () => {
  const run = (law) => sim({ lockedLawA: law, lockedA: 400000, returnRate: 10, spending: 120000 });
  const on = await run('on');
  // 400,000 earned 10% in the first year: 40,000, more than 6.94147% of what was left.
  near(on[1].lifPaid, 40000, 'Ontario', 0.05);
  const ns = await run('ns');
  near(ns[1].lifPaid, ns[0].locked * 0.068, 'Nova Scotia', 0.05);
});

it('a change of law makes a stored draw plan stale only while there is a locked-in balance', async () => {
  const w = await world();
  const { drawPlanFingerprint } = await w.load('canada/core/withdrawals/draw-plan.js');
  const of = async (patch) => drawPlanFingerprint(await w.setState({ ...FLAT, ...patch }));
  c.expect(await of({ lockedLawA: 'qc' })).toBe(await of({}));
  c.expect(await of({ lockedA: 1000, lockedLawA: 'qc' })).not.toBe(await of({ lockedA: 1000 }));
});

it('the 2027 credits of Manitoba and New Brunswick', async () => {
  const run = async (province, over) => {
    const { w, ctx } = await setup({ province }, 2027);
    const b = await w.load('canada/core/benefits/benefits.js');
    b.benefitsFor(ctx, { year: 0, singlePerson: true, otherA: 30000, otherB: 0, oasA: 0, oasB: 0, ageA: 50, ageB: null, dependents: [], ...over }, 0, 0);
    return b.getBenefits().provCredit;
  };
  // Manitoba homeowners: 1,700, less 3.40 per 1,000 of value over 1,000,000.
  const home = (homeAssessed) => run('mb', { propertyTaxPaid: 3000, homeAssessed });
  near(await home(600000), 1700);
  near(await home(1250000), 850);
  near(await home(1500000), 0);
  // Renters: 675; at 70 with 20,000: 675 + 385.71 - 0.9643% x 20,000 = 867.85; and the personal tax credit, 195 + 113 - 1% x 20,000 = 108.
  near(await run('mb', { rentPaid: 12000 }), 675);
  near(await run('mb', { rentPaid: 12000, ageA: 70, otherA: 20000 }), 975.85);
  // New Brunswick: 400, 300, 200 and 100. (Its other credits are the same with and without the property tax.)
  for (const [income, want] of [[24000, 400], [28000, 300], [32000, 200], [35000, 100], [36000, 0]])
    near((await run('nb', { otherA: income, propertyTaxPaid: 3000 })) - (await run('nb', { otherA: income })), want, `NB at ${income}`);
});
