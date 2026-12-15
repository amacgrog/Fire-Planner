// The reserve's net sizing and cap (bond reserve Step 5): the inputs (Task 1: normalization, the readers, the plan fingerprints, the Monte Carlo seed), the engine (Task 3) and the Fable review's added runs (I1).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');

const c = makeCounter();

it('normalizeState reads bondSizing: only "net" stays, everything else is "gross"', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  c.expect(normalizeState({}).bondSizing).toBe('gross');
  c.expect(normalizeState({ bondSizing: 'x' }).bondSizing).toBe('gross');
  c.expect(normalizeState({ bondSizing: null }).bondSizing).toBe('gross');
  c.expect(normalizeState({ bondSizing: 'net' }).bondSizing).toBe('net');
});

it('normalizeState reads bondCapPct: missing or junk the default (a save: 0), rounded, clamped 0-50', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { defaults } = await w.load('us/core/inputs/defaults.js');
  // a missing or junk key reads the default; a save reads it at its value before Step 6 (0), whatever the default now is
  c.expect(normalizeState({}).bondCapPct).toBe(defaults.bondCapPct);
  expect(normalizeState({}, { save: true }).bondCapPct).toBe(0);
  c.expect(normalizeState({ bondCapPct: '22.6' }).bondCapPct).toBe(23);
  c.expect(normalizeState({ bondCapPct: -3 }).bondCapPct).toBe(0);
  c.expect(normalizeState({ bondCapPct: 80 }).bondCapPct).toBe(50);
  c.expect(normalizeState({ bondCapPct: 'x' }).bondCapPct).toBe(defaults.bondCapPct);
  expect(normalizeState({ bondCapPct: 'x' }, { save: true }).bondCapPct).toBe(0);
  c.expect(normalizeState({ bondCapPct: '' }).bondCapPct).toBe(defaults.bondCapPct);
  expect(normalizeState({ bondCapPct: '' }, { save: true }).bondCapPct).toBe(0);
});

it('getBondCapPct and bondSizingNet read the inputs', async () => {
  const w = await world();
  const { getBondCapPct, bondSizingNet } = await w.load('shared/core/projection/year-factors.js');
  c.expect(getBondCapPct({})).toBe(0);
  c.expect(getBondCapPct({ bondCapPct: 25 })).toBe(25);
  c.expect(bondSizingNet({})).toBe(false);
  c.expect(bondSizingNet({ bondSizing: 'net' })).toBe(true);
});

it('the plan fingerprints count sizing and cap only away from their defaults and only with a reserve', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  // the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
  const base = normalizeState({ ...PRE_STEP6_BOND, bondYears: 2 });
  const { bondSizing, bondCapPct, ...noKeys } = base;
  c.expect(bondSizing).toBe('gross');
  c.expect(bondCapPct).toBe(0);
  c.expect(planFingerprintJson(base)).toBe(planFingerprintJson(noKeys));
  c.expect(historyPlanFingerprint(base)).toBe(historyPlanFingerprint(noKeys));
  for (const on of [{ bondSizing: 'net' }, { bondCapPct: 25 }]) {
    c.expect(planFingerprintJson({ ...base, ...on })).not.toBe(planFingerprintJson(base));
    c.expect(historyPlanFingerprint({ ...base, ...on })).not.toBe(historyPlanFingerprint(base));
  }
  const bare = { ...base, bondYears: 0 };
  for (const on of [{ bondSizing: 'net' }, { bondCapPct: 25 }]) {
    c.expect(planFingerprintJson({ ...bare, ...on })).toBe(planFingerprintJson(bare));
    c.expect(historyPlanFingerprint({ ...bare, ...on })).toBe(historyPlanFingerprint(bare));
  }
});

it('monteCarloSeed ignores bondSizing and bondCapPct', async () => {
  const w = await world();
  const s = await w.setState({});
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect(monteCarloSeed(2026, 500, { ...s, bondSizing: 'net', bondCapPct: 25 })).toBe(monteCarloSeed(2026, 500, { ...s, bondSizing: 'gross', bondCapPct: 0 }));
  const { bondSizing, bondCapPct, ...noKeys } = s;
  c.expect(monteCarloSeed(2026, 500, s)).toBe(monteCarloSeed(2026, 500, noKeys));
});

// ---- Task 3: the engine (runProjection, the standard and the bucket modes) ----
// The households keep every target a sum of round numbers (rule 6: hand-computed literals; engine runs compared to each other or to
// those): inflation 0 (medical inflation too) unless a case needs it, healthcare 0 (healthcare and Medicare 0, no ACA, an income
// below the IRMAA tiers: so a row's `expenses` is the spending alone, checked before it is relied on), no LTC, renters at rent 0, no
// loans and no lumps, Texas. The couple of case 3: both 64 and retiring now, $1.5M all in A's traditional 401(k) (no brokerage,
// Roth or cash: the reserve is one account, so a trimmed reserve is compared with toBe), a 5-year reserve held from the start,
// timing 'end', bonds earning 0% (a year-end reserve is the post-trim one), no dividends, no conversions, no cliff plan. A's Social
// Security $24,000 a year from 67 and B's $15,000 from 67, both as paid at the start age (B's own above half of A's: no spousal
// excess). A not-earned income stream of B's ($150,000 a year; G never counts the income list) leaves a surplus every year: no
// draw mixes into the reserve, which the trim cuts to the year's target (the target falls from year to year, so the trim shows it).

const { legacyToAccounts } = require('../../legacy_balances.js');

const stream = (amount) => ({ name: 'Surplus', amount, startAge: 40, endAge: 100, followGrowth: false, growth: 0, owner: 'B', kind: 'other' });
// the other bond keys off (the bond settings before Step 6); this test's subject is the reserve, not the new defaults (bond reserve Step 6)
const C3 = {
  ...PRE_STEP6_BOND, singlePerson: false, ageA: 64, ageB: 64, retireAgeA: 64, retireAgeB: 64, lifeExpectancyA: 95, lifeExpectancyB: 95,
  spending: 80000, inflation: 0, medicalInflation: 0, incomeGrowth: 0, healthcare: 0, medicareYearly: 0, acaEnabled: false, ltcEnabled: false,
  tenure: 'rent', rent: 0, stateTax: 'tx', ssMonthlyA: 2000, ssStartAgeA: 67, ssMonthlyB: 1250, ssStartAgeB: 67,
  ssBenefitBasisA: 'atClaim', ssBenefitBasisB: 'atClaim', pensionCoverage: 'none', bondYears: 5, bondStart: 'held', bondSizing: 'net',
  bondReturn: 0, withdrawalTiming: 'end', cash: 0, cashReserve: 0, taxable: 0, trad401kA: 1500000, trad401kB: 0, tradIraA: 0, tradIraB: 0,
  rothIraA: 0, rothIraB: 0, roth401kA: 0, roth401kB: 0, rothConvEnabled: false, cliffGuardEnabled: false, dividendYield: 0,
  incomeSources: [stream(150000)],
};
// Case 8's household: case 3's couple with no benefits, gross sizing, $1,000,000 all in traditional and a 20% cap. The gross
// 5-year target is 5 x 80,000 = 400,000; the cap is 20% of the opening $1,000,000 = 200,000 in year 0.
const C8 = { ...C3, bondSizing: 'gross', ssMonthlyA: 0, ssMonthlyB: 0, trad401kA: 1000000, bondCapPct: 20 };

// A hand-made history path [year, stock%, inflation%, bond%, yield%]: the listed stock returns, then +5%; inflation and bonds 0%.
const path = (stocks) => (y) => [2000 + y, y < stocks.length ? stocks[y] : 5, 0, 0, 0];

// One run of `patch` (setState normalizes it) in a fresh world: the standard projection through runSourceFor, or (rowFn) the bucket
// mode on a history path. Returns the result (rows, ladderTarget, reserveCappedAt, ...), its trace and the run's context.
async function run(patch, rowFn) {
  const w = await world();
  w.setTaxYear(2026);
  // the other bond keys off (the bond settings before Step 6); this test's subject is the reserve, not the new defaults (bond reserve Step 6)
  await w.setState({ ...PRE_STEP6_BOND, ...patch });
  const { runProjection } = await w.load('us/core/projection/run-projection.js');
  const { BUCKET_MODE } = await w.load('us/core/projection/year-modes.js');
  const { historicalYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { runSourceFor } = await w.load('shared/core/projection/run-source.js');
  let src;
  if (rowFn) {
    const ctx = await w.ctx({ taxFactors: [] });
    src = { ctx, mode: BUCKET_MODE, source: historicalYearSource(ctx.inputs, rowFn, ctx.taxFactors) };
  } else src = runSourceFor(await w.ctx());
  const trace = [];
  const result = runProjection(src.ctx, { mode: src.mode, source: src.source, retireAgeA: src.ctx.inputs.retireAgeA, retireAgeB: src.ctx.inputs.retireAgeB, trace });
  return { ...result, trace, ctx: src.ctx };
}
const histRow = async (start) => {
  const { HIST } = await (await world()).load('shared/core/projection/historical-data.js');
  const i = HIST.findIndex((h) => h[0] === start);
  return (y) => HIST[i + y];
};
// The retirement reserve at a year's end (the bridge counter is not part of it); the investable portfolio at a year's end, which
// is the next year's opening portfolio (the cap's base: every account's stocks, bonds and cash; no inherited accounts here).
const reserve = (t) => t.bondTaxable - (t.bridgeBonds || 0) + t.bondTraditional + t.bondRoth;
const portfolio = (r, y) => r.trace[y].tradPool + r.trace[y].rothPool + r.trace[y].taxable + r.trace[y].bondTaxable + r.rows[y].cash;

it('case 1, off is today: gross and a 0 cap set explicitly, or no keys at all, run the default household\'s rows', async () => {
  for (const rowFn of [undefined, await histRow(1966)]) {
    const def = (await run({}, rowFn)).rows;
    c.expect((await run({ bondSizing: 'gross', bondCapPct: 0 }, rowFn)).rows).toStrictEqual(def);
    // an old save the engine reads directly (the keys deleted after normalization): bondSizingNet and getBondCapPct read off
    const w = await world();
    const st = await w.setState({ ...PRE_STEP6_BOND });
    delete st.bondSizing;
    delete st.bondCapPct;
    const { runSourceFor } = await w.load('shared/core/projection/run-source.js');
    const { runProjection } = await w.load('us/core/projection/run-projection.js');
    const { BUCKET_MODE } = await w.load('us/core/projection/year-modes.js');
    const { historicalYearSource } = await w.load('shared/core/projection/year-sources.js');
    const ctx = rowFn ? await w.ctx({ taxFactors: [] }) : null;
    const src = rowFn ? { ctx, mode: BUCKET_MODE, source: historicalYearSource(ctx.inputs, rowFn, ctx.taxFactors) } : runSourceFor(await w.ctx());
    c.expect(runProjection(src.ctx, { mode: src.mode, source: src.source, retireAgeA: src.ctx.inputs.retireAgeA, retireAgeB: src.ctx.inputs.retireAgeB }).rows).toStrictEqual(def);
  }
});

it('case 2, a single person with no benefits is a fixed point (AC2): net runs the gross rows, standard and history', async () => {
  const S = legacyToAccounts({
    singlePerson: true, ageA: 60, retireAgeA: 62, lifeExpectancyA: 90, taxable: 150000, traditional: 1300000, roth: 50000,
    bondYears: 2, stateTax: 'tx', acaEnabled: false, rothConvEnabled: false, cliffGuardEnabled: false, ssMonthlyA: 0, pensionCoverage: 'none',
  }, null);
  for (const rowFn of [undefined, await histRow(1966)]) {
    const gross = await run({ ...S, bondSizing: 'gross' }, rowFn), net = await run({ ...S, bondSizing: 'net' }, rowFn);
    c.expect(net.rows).toStrictEqual(gross.rows);
    c.expect(net.ladderTarget).toBe(gross.ladderTarget);
    c.expect(gross.rows[3].bonds > 0).toBe(true);
  }
});

it('case 3, the window: full years before the benefits start, net years after; a fractional window; guaranteedIncomeAt', async () => {
  const r = await run(C3);
  for (let y = 0; y <= 4; y++) c.expect(r.rows[y].expenses, 'year ' + y).toBe(80000);
  // 64: 3 x 80,000 + 2 x (80,000 - 39,000) = 322,000 (the held placement, then the trim); 65: 283,000; 66: 80,000 + 4 x 41,000 =
  // 244,000; from 67: 5 x 41,000 = 205,000 (the reserve stays there).
  c.expect(r.ladderTarget).toBe(322000);
  c.expect([0, 1, 2, 3, 4].map((y) => r.trace[y].bondTraditional)).toStrictEqual([322000, 283000, 244000, 205000, 205000]);
  c.expect([0, 1, 2, 3, 4].map((y) => r.trace[y].bondTaxable)).toStrictEqual([0, 0, 0, 0, 0]);
  // The gross run holds 5 x 80,000 throughout (not vacuous).
  c.expect((await run({ ...C3, bondSizing: 'gross' })).trace[3].bondTraditional).toBe(400000);
  // bondYears 2.5: 64: 80,000 + 80,000 + 0.5 x 80,000 = 200,000; 65: 80,000 + 80,000 + 0.5 x 41,000 = 180,500; 66: 80,000 +
  // 41,000 + 0.5 x 41,000 = 141,500.
  const f = await run({ ...C3, bondYears: 2.5 });
  c.expect([0, 1, 2].map((y) => f.trace[y].bondTraditional)).toStrictEqual([200000, 180500, 141500]);
  // guaranteedIncomeAt is socialSecurityIncome's ss plus pensionIncome's pension, at each year of year 0's window (and at a price
  // level away from 1): 0 to 66, 39,000 from 67.
  const w = await world();
  w.setTaxYear(2026);
  await w.setState(C3);
  const ctx = await w.ctx();
  const { guaranteedIncomeAt } = await w.load('us/core/withdrawals/reserve-size.js');
  const { socialSecurityIncome } = await w.load('us/core/income/social-security.js');
  const { pensionIncome } = await w.load('shared/core/income/pension-income.js');
  const hand = [0, 0, 0, 39000, 39000];
  for (let y = 0; y <= 4; y++) {
    const age = 64 + y;
    c.expect(guaranteedIncomeAt(ctx, y, age, age, 1, false, Infinity, false), 'year ' + y).toBe(hand[y]);
    for (const factor of [1, 1.25]) {
      const a = { year: y, age, ageB: age, singlePerson: false, factor, isSurvivorPeriod: false, deceasedIsA: false, deathYear: Infinity };
      c.expect(guaranteedIncomeAt(ctx, y, age, age, factor, false, Infinity, false), 'year ' + y + ', factor ' + factor)
        .toBe(socialSecurityIncome(ctx, a).ss + pensionIncome(ctx, a).pension);
    }
  }
});

it('guaranteedIncomeAt with a death inside the window and a pension on both partners, before and after the death', async () => {
  // Case 3's couple, A dies at 69 (death year 5), A's pension $12,000 from 65, B's $6,000 from 66, a 20% benefit cut from 2031
  // (year 5). Hand: 64: 0; 65: 12,000; 66: 18,000; 67, 68: 39,000 + 18,000 = 57,000; 69 on: the survivor's benefit (the higher of
  // the two own benefits as paid at the start age, A's 24,000) x 0.8 = 19,200, plus B's pension (A's is gone) = 25,200.
  const w = await world();
  w.setTaxYear(2026);
  await w.setState({ ...C3, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 69, pensionCoverage: 'both', pensionYearlyA: 12000,
    pensionStartAgeA: 65, pensionYearlyB: 6000, pensionStartAgeB: 66, ssBenefitCutPct: 20, ssBenefitCutStartYear: 2031 });
  const ctx = await w.ctx();
  const { guaranteedIncomeAt } = await w.load('us/core/withdrawals/reserve-size.js');
  const { socialSecurityIncome } = await w.load('us/core/income/social-security.js');
  const { pensionIncome } = await w.load('shared/core/income/pension-income.js');
  const hand = [0, 12000, 18000, 57000, 57000, 25200, 25200, 25200];
  for (let y = 0; y <= 7; y++) {
    const age = 64 + y;
    c.expect(guaranteedIncomeAt(ctx, y, age, age, 1, false, 5, true), 'year ' + y).toBe(hand[y]);
    for (const factor of [1, 1.25]) {
      const a = { year: y, age, ageB: age, singlePerson: false, factor, isSurvivorPeriod: y >= 5, deceasedIsA: true, deathYear: 5 };
      c.expect(guaranteedIncomeAt(ctx, y, age, age, factor, false, 5, true), 'year ' + y + ', factor ' + factor)
        .toBe(socialSecurityIncome(ctx, a).ss + pensionIncome(ctx, a).pension);
    }
  }
});

it('case 4, pensions and the benefit cut: each window year net of that year\'s pension and cut benefit', async () => {
  // Case 3's couple plus A's pension $12,000 from 65 and a 20% benefit cut from the year A is 68 (2030, year 4). 64: 80,000 +
  // 2 x (80,000 - 12,000) + (80,000 - 12,000 - 39,000) + (80,000 - 12,000 - 0.8 x 39,000) = 80,000 + 136,000 + 29,000 + 36,800
  // = 281,800; 65: 136,000 + 29,000 + 2 x 36,800 = 238,600; 66: 68,000 + 29,000 + 3 x 36,800 = 207,400; 67: 29,000 + 4 x 36,800
  // = 176,200.
  const C4 = { ...C3, pensionCoverage: 'a', pensionYearlyA: 12000, pensionStartAgeA: 65, ssBenefitCutPct: 20, ssBenefitCutStartYear: 2030 };
  const w = await world();
  w.setTaxYear(2026);
  await w.setState(C4);
  const ctx = await w.ctx();
  const { ssPaidShare } = await w.load('us/core/income/social-security.js');
  c.expect([ssPaidShare(ctx, 3), ssPaidShare(ctx, 4)]).toStrictEqual([1, 0.8]);
  const r = await run(C4);
  for (let y = 0; y <= 3; y++) c.expect(r.rows[y].expenses, 'year ' + y).toBe(80000);
  c.expect(r.ladderTarget).toBe(281800);
  c.expect([0, 1, 2, 3].map((y) => r.trace[y].bondTraditional)).toStrictEqual([281800, 238600, 207400, 176200]);
  c.expect([0, 1, 2, 3].map((y) => r.trace[y].bondTaxable)).toStrictEqual([0, 0, 0, 0]);
});

it('case 5, the survivor (decision 11): the window\'s years from a modeled death take the survivor\'s spending and benefit', async () => {
  // Case 3's couple, A dies at 69 (year 5), the survivor spending 75% (the default). Healthcare 0 and no housing: the spending is
  // all base spending, so the cut (off the base only) makes the survivor's year 80,000 x 0.75 = 60,000 (S'), and the survivor's
  // benefit is A's 24,000 (the higher as paid at the start age): a net 36,000. 64: 3 x 80,000 + 2 x 41,000 = 322,000; 65: 2 x
  // 80,000 + 2 x 41,000 + 36,000 = 278,000; 66: 80,000 + 2 x 41,000 + 2 x 36,000 = 234,000; 67: 2 x 41,000 + 3 x 36,000 = 190,000;
  // 68: 41,000 + 4 x 36,000 = 185,000; 69 (the survivor period: this year's spending is already cut): 5 x 36,000 = 180,000.
  const r = await run({ ...C3, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 69 });
  c.expect([0, 1, 2, 3, 4, 5].map((y) => r.rows[y].expenses)).toStrictEqual([80000, 80000, 80000, 80000, 80000, 60000]);
  c.expect([0, 1, 2, 3, 4, 5].map((y) => r.trace[y].bondTraditional)).toStrictEqual([322000, 278000, 234000, 190000, 185000, 180000]);
  c.expect([0, 1, 2, 3, 4, 5].map((y) => r.trace[y].bondTaxable)).toStrictEqual([0, 0, 0, 0, 0, 0]);
});

it('case 6, the floor: benefits above the spending in every reserve year: a 0 target, nothing bought, ladderTarget 0', async () => {
  // Both 65, working (A earns $120,000) until 67, a Build plan; from 67 Social Security pays 72,000 + 24,000 = 96,000 a year,
  // above the 80,000 spent. No income stream: the benefits alone leave a surplus.
  const F = { ...C3, ageA: 65, ageB: 65, retireAgeA: 67, retireAgeB: 67, ssMonthlyA: 6000, ssMonthlyB: 2000, bondStart: 'build',
    incomeA: 120000, incomeB: 0, incomeSources: [] };
  const net = await run(F), gross = await run({ ...F, bondSizing: 'gross' });
  for (let y = 2; y <= 6; y++) c.expect(net.rows[y].expenses, 'year ' + y).toBe(80000);
  c.expect(net.ladderTarget).toBe(0);
  c.expect(net.reserveYearToday).toBe(0);
  for (let y = 0; y <= 6; y++) c.expect(reserve(net.trace[y]), 'year ' + y).toBe(0);
  // gross buys the 5 x 80,000 over the two working years (not vacuous)
  c.expect(gross.ladderTarget).toBe(400000);
  c.expect(reserve(gross.trace[1])).toBe(400000);
});

it('case 7, the build: the ladder target is the sum of the net tranches at the plan\'s inflation; the bridge stays gross', async () => {
  // Both 55, retiring at 57 (year 2), inflation 2%, a 5-year reserve built and a 3-year bridge. A's pension $30,000 from 57 and
  // B's $20,000 from 60 (the build's tranches, years 2-6, ages 57-61: no Social Security before 62). Each tranche is the year's
  // projected spending less its pensions, both at 1.02^y: 50,000 x (1.0404 + 1.061208 + 1.08243216) + 30,000 x (1.1040808032 +
  // 1.126162419264) = 159,202.008 + 66,907.29667392 = 226,109.30467392. Gross: 80,000 x (the five factors, 5.414283382464) =
  // 433,142.67059712. The engine raises 1.02 by Math.pow: within a millionth of a dollar.
  const B = { ...C3, ageA: 55, ageB: 55, retireAgeA: 57, retireAgeB: 57, ssMonthlyA: 0, ssMonthlyB: 0, inflation: 2, medicalInflation: 2,
    bondStart: 'build', bridgeBondYears: 3, taxable: 400000, pensionCoverage: 'both', pensionYearlyA: 30000, pensionStartAgeA: 57,
    pensionYearlyB: 20000, pensionStartAgeB: 60, incomeA: 100000, incomeB: 0 };
  const net = await run(B), gross = await run({ ...B, bondSizing: 'gross' });
  c.expect(Math.abs(net.ladderTarget - 226109.30467392) <= 1e-6).toBe(true);
  c.expect(Math.abs(gross.ladderTarget - 433142.67059712) <= 1e-6).toBe(true);
  // The bridge's bonds follow the gross run's through the build and its years: 80,000 x (1.0404 + 1.061208 + 1.08243216) =
  // 254,723.2128 filled by the end of the build (year 1), within a cent (the brokerage purchase goes through drawTaxable's solve).
  c.expect(net.trace.slice(0, 5).map((t) => t.bridgeBonds)).toStrictEqual(gross.trace.slice(0, 5).map((t) => t.bridgeBonds));
  c.expect(Math.abs(net.trace[1].bridgeBonds - 254723.2128) <= 0.01).toBe(true);
});

it('case 8, the cap: year 0 of a held plan retiring now is trimmed to 20% of $1,000,000 inside traditional, with no tax', async () => {
  const on = await run(C8), off = await run({ ...C8, bondCapPct: 0 });
  c.expect(on.rows[0].expenses).toBe(80000);
  c.expect([on.ladderTarget, off.ladderTarget]).toStrictEqual([400000, 400000]);
  c.expect([on.trace[0].bondTraditional, off.trace[0].bondTraditional]).toStrictEqual([200000, 400000]);
  // The excess moved to traditional stocks: the pool is the same, its stocks 200,000 higher; brokerage, basis, tax and gains are
  // the uncapped run's (no sale).
  c.expect(on.trace[0].tradPool).toBe(off.trace[0].tradPool);
  c.expect(on.trace[0].tradPool - on.trace[0].bondTraditional - (off.trace[0].tradPool - off.trace[0].bondTraditional)).toBe(200000);
  c.expect([on.trace[0].bondTaxable, on.trace[0].taxable, on.trace[0].taxableBasis]).toStrictEqual([off.trace[0].bondTaxable, off.trace[0].taxable, off.trace[0].taxableBasis]);
  c.expect(on.rows[0].tax).toBe(off.rows[0].tax);
  c.expect([on.trace[0].gainRealized, off.trace[0].gainRealized]).toStrictEqual([0, 0]);
  // A target below the cap: 50% of $1,000,000 is above 400,000, so nothing changes.
  c.expect((await run({ ...C8, bondCapPct: 50 })).rows).toStrictEqual(off.rows);
});

it('case 8, the cap: the ramp buys uncapped, the first maintained year trims to the cap; the bridge counts in the base, untrimmed', async () => {
  // A Build plan, both 62, retiring at 64: the ramp (years 0-1) buys the full 400,000, above 20% of the portfolio; year 2 (the
  // first maintained year) trims it to 20% of its opening portfolio, which is the year-1 closing one.
  const R = { ...C8, ageA: 62, ageB: 62, bondStart: 'build' };
  const on = await run(R), off = await run({ ...R, bondCapPct: 0 });
  c.expect(on.rows.slice(0, 2)).toStrictEqual(off.rows.slice(0, 2));
  c.expect(reserve(on.trace[1])).toBe(400000);
  c.expect(reserve(on.trace[1]) > 0.2 * portfolio(on, 0)).toBe(true);
  const cap2 = 0.2 * portfolio(on, 1);
  c.expect(cap2 < 400000).toBe(true);
  c.expect(Math.abs(reserve(on.trace[2]) - cap2) <= 1e-6).toBe(true);
  c.expect(Math.abs(on.reserveCappedAt - cap2) <= 1e-6).toBe(true);
  c.expect(reserve(off.trace[2])).toBe(400000);
  // Held, both 55, retiring now with a 3-year bridge: $700,000 traditional and $300,000 brokerage, so the bridge (3 x 80,000 =
  // 240,000) is relabelled from brokerage. The cap's base is the whole $1,000,000, the bridge's bonds included: 200,000 (152,000
  // without them); the bridge keeps its 240,000.
  const b = await run({ ...C8, ageA: 55, ageB: 55, retireAgeA: 55, retireAgeB: 55, trad401kA: 700000, taxable: 300000, bridgeBondYears: 3 });
  c.expect([b.trace[0].bondTraditional, b.trace[0].bridgeBonds, b.trace[0].bondTaxable]).toStrictEqual([200000, 240000, 240000]);
  c.expect(b.reserveCappedAt).toBe(200000);
});

it('the cap in a bucket-mode down year with no glide: no trim that year; the next up years trim to it and refill only to it', async () => {
  // Case 8's household on a path: -30% in year 0 (down: the trigger is off, so the year's own return), then +10%, +30%, +10%.
  const P = path([-30, 10, 30, 10]);
  const on = await run(C8, P), off = await run({ ...C8, bondCapPct: 0 }, P);
  // Year 0 is down: the held 400,000 stays, above its capped target (20% of $1,000,000); the readout records the cap.
  c.expect(reserve(on.trace[0])).toBe(400000);
  c.expect(on.reserveCappedAt).toBe(200000);
  // Year 1 is up: trimmed to 20% of its opening portfolio.
  const cap1 = 0.2 * portfolio(on, 0);
  c.expect(Math.abs(reserve(on.trace[1]) - cap1) <= 1e-6).toBe(true);
  // Year 2 is up and its portfolio grew: the surplus tops the reserve up to the capped target, not to the gross one.
  const cap2 = 0.2 * portfolio(on, 1);
  c.expect(cap2 > reserve(on.trace[1]) + 1000).toBe(true);
  c.expect(Math.abs(reserve(on.trace[2]) - cap2) <= 1e-6).toBe(true);
  c.expect(reserve(off.trace[2]) > cap2 + 100000).toBe(true);
});

it('reserveCappedAt in a first retired year that iterates the MAGI (conversions) is the single-pass figure', async () => {
  // Case 8's household with no income stream (a draw year) and conversions to the 24% bracket: year 0 runs several passes.
  const r = await run({ ...C8, incomeSources: [], rothConvEnabled: true, rothConvStartAge: 64, rothConvEndAge: 70, rothConvBracket: 24 });
  c.expect(r.trace[0].passes > 1).toBe(true);
  c.expect(r.rows[0].conversionAmount > 0).toBe(true);
  c.expect(r.reserveCappedAt).toBe(200000);
});

it('case 9, the glide and the trigger compose with net sizing and the cap', async () => {
  // Glide 5 (held, retiring now: the glide starts at year 0): year 1 is 0.8 x 283,000 = 226,400, year 2 (66) 0.6 x 244,000 =
  // 146,400.
  const g = await run({ ...C3, bondGlideYears: 5 });
  c.expect([g.trace[1].bondTraditional, g.trace[2].bondTraditional]).toStrictEqual([226400, 146400]);
  // The trigger (bondDrawdownPct 10) with a 10% cap, the bucket mode on +10%, -30%, +10%, +10%: year 2 reads a 30% drawdown and is
  // down; the reserve is above its capped target (10% of the opening portfolio, after the fall) and is not trimmed. With the
  // trigger off, year 2 (+10%) is up and is trimmed to that capped target.
  const T = path([10, -30, 10, 10]);
  const on = await run({ ...C3, bondCapPct: 10, bondDrawdownPct: 10 }, T), off = await run({ ...C3, bondCapPct: 10, bondDrawdownPct: 0 }, T);
  c.expect(on.reserveCappedAt).toBe(150000);
  const capOn = 0.1 * portfolio(on, 1);
  c.expect(capOn < 244000).toBe(true);
  c.expect(reserve(on.trace[1]) > capOn + 10000).toBe(true);
  c.expect(reserve(on.trace[2])).toBe(reserve(on.trace[1]));
  c.expect(Math.abs(reserve(off.trace[2]) - 0.1 * portfolio(off, 1)) <= 1e-6).toBe(true);
});

it('case 10, a stub year: the window reads the whole year\'s spending; the cap reads the opening portfolio, not pro-rated', async () => {
  // A July start: year 0 is half a year (its expenses 40,000), but the held reserve stays at case 3's 322,000 (a lower target
  // would trim it, a higher one would take the year's surplus).
  const r = await run({ ...C3, planStartMonth: 7 });
  c.expect([r.rows[0].share, r.rows[0].expenses]).toStrictEqual([0.5, 40000]);
  c.expect([r.ladderTarget, r.trace[0].bondTraditional, r.trace[1].bondTraditional]).toStrictEqual([322000, 322000, 283000]);
  // Case 8 starting in July: 20% of the opening $1,000,000.
  const k = await run({ ...C8, planStartMonth: 7 });
  c.expect([k.rows[0].share, k.trace[0].bondTraditional, k.reserveCappedAt]).toStrictEqual([0.5, 200000, 200000]);
});

it('case 12, reserveCappedAt: the capped target when the cap binds in the first maintained year, else null', async () => {
  c.expect((await run(C8)).reserveCappedAt).toBe(200000);
  c.expect((await run({ ...C8, bondCapPct: 0 })).reserveCappedAt).toBe(null);
  c.expect((await run({ ...C8, bondCapPct: 50 })).reserveCappedAt).toBe(null);
  // A year-0 held plan: the first maintained year is year 0, price factor 1, so the today's-dollars figure is the same number.
  const t = await run(C8);
  c.expect(t.reserveCappedToday).toBe(t.reserveCappedAt);
  c.expect((await run({ ...C8, bondCapPct: 0 })).reserveCappedToday).toBe(null);
});

it('case 11, the standard projection moves under net sizing for a couple with benefits; the plan fingerprints differ', async () => {
  // The default household (a couple, Social Security from 62, a 2-year reserve).
  const gross = await run({}), net = await run({ bondSizing: 'net' });
  const last = (r) => r.rows[r.rows.length - 1];
  c.expect(last(net).total === last(gross).total).toBe(false);
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const g = normalizeState({}), n = normalizeState({ bondSizing: 'net' });
  c.expect(planFingerprintJson(n) === planFingerprintJson(g)).toBe(false);
  c.expect(historyPlanFingerprint(n) === historyPlanFingerprint(g)).toBe(false);
});

// ---- The Fable review's I1: the rules with no hand-computed run before it ----

it('case 3 in the bucket mode: the maintained net target is the window\'s sum, as in the standard mode', async () => {
  // Case 3's couple on a flat +5% path (every year up, inflation and bonds 0): the same targets as the standard run, 64: 3 x 80,000
  // + 2 x 41,000 = 322,000; 65: 2 x 80,000 + 3 x 41,000 = 283,000; 66: 80,000 + 4 x 41,000 = 244,000; 67: 5 x 41,000 = 205,000.
  const r = await run(C3, path([5, 5, 5, 5]));
  for (let y = 0; y <= 3; y++) c.expect(r.rows[y].expenses, 'year ' + y).toBe(80000);
  c.expect(r.ladderTarget).toBe(322000);
  c.expect([0, 1, 2, 3].map((y) => reserve(r.trace[y]))).toStrictEqual([322000, 283000, 244000, 205000]);
  // The gross bucket run holds 5 x 80,000 (not vacuous).
  c.expect(reserve((await run({ ...C3, bondSizing: 'gross' }, path([5, 5, 5, 5]))).trace[3])).toBe(400000);
});

it('the window at 3% inflation: every G[k] is priced at the year\'s own price level, not at year t + k\'s', async () => {
  // Case 3's couple at 3% inflation (the benefits 'atClaim', so paid as monthly x 12 x the year's factor 1.03^t). Year t's spending
  // is 80,000 x 1.03^t and every window year's benefit 39,000 x 1.03^t (the year's level), so a benefit year nets 41,000 x 1.03^t:
  //   64 (t 0): 3 x 80,000 + 2 x 41,000                       = 322,000
  //   65 (t 1): 2 x 82,400 + 3 x 42,230                       = 164,800 + 126,690 = 291,490
  //   66 (t 2): 84,872 + 4 x 43,496.9                         = 84,872 + 173,987.6 = 258,859.6
  //   67 (t 3): 5 x 44,801.807                                = 224,009.035
  //   68 (t 4): 5 x 46,145.86121                              = 230,729.30605 (a rise: the year's surplus tops the reserve up, in
  //             brokerage bonds, so the reserve is read whole)
  // G at year t + k's level would be larger in every later window year (65: 164,800 + 3 x 82,400 - 39,000 x (1.092727 + 1.12550881
  // + 1.1592740743) = 280,277.11, not 291,490); G at level 1 would give 65: 164,800 + 3 x 43,400 = 295,000. The engine raises 1.03 by Math.pow (rule 6): within a millionth of a dollar.
  const r = await run({ ...C3, inflation: 3, medicalInflation: 3 });
  const spend = [80000, 82400, 84872, 87418.16, 90040.7048],
    target = [322000, 291490, 258859.6, 224009.035, 230729.30605];
  for (let y = 0; y <= 4; y++) {
    c.expect(Math.abs(r.rows[y].expenses - spend[y]) <= 1e-6, 'expenses, year ' + y).toBe(true);
    c.expect(Math.abs(reserve(r.trace[y]) - target[y]) <= 1e-6, 'reserve, year ' + y + ': ' + reserve(r.trace[y])).toBe(true);
  }
  c.expect(r.trace[4].bondTaxable > 6000).toBe(true);
});

it('the build\'s survivor tranches: a death inside the ladder cuts the base spending and pays the survivor\'s benefit', async () => {
  // Case 3's couple at 62, retiring at 64 (year 2), a Build plan, A dies at 67 (year 5). The tranches are years 2-6 (64-68): 64,
  // 65, 66 at 80,000 (no benefit before 67); 67, 68 in the survivor period: 80,000 less the cut of the base spending (25% of 80,000
  // = 20,000) less the survivor's benefit (A's 24,000, the higher as paid at the start age) = 36,000. 3 x 80,000 + 2 x 36,000 =
  // 312,000. Gross: 5 x 80,000 = 400,000 (no cut: not vacuous).
  const D = { ...C3, ageA: 62, ageB: 62, bondStart: 'build', survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 67 };
  const net = await run(D), gross = await run({ ...D, bondSizing: 'gross' });
  c.expect(net.ladderTarget).toBe(312000);
  c.expect(gross.ladderTarget).toBe(400000);
  // The build fills the target by its end (year 1); year 2 (64, the first maintained year) reads its own window: 3 x 80,000 +
  // 2 x 36,000 = 312,000 as well.
  c.expect(reserve(net.trace[1])).toBe(312000);
  c.expect(reserve(net.trace[2])).toBe(312000);
});

it('reserveCappedToday deflates the capped size from the first maintained year: a Build plan retiring in 2 years at 3%', async () => {
  // Case 8's Build plan (both 62, retiring at 64) at 3% inflation: the first maintained year is year 2 (rotationEndYear 1), so
  // the readout is reserveCappedAt / 1.03^2 = reserveCappedAt / 1.0609 (Math.pow: a relative millionth of a cent).
  const r = await run({ ...C8, ageA: 62, ageB: 62, bondStart: 'build', inflation: 3, medicalInflation: 3 });
  c.expect(r.reserveCappedAt !== null && r.reserveCappedAt > 0).toBe(true);
  c.expect(Math.abs(r.reserveCappedToday - r.reserveCappedAt / 1.0609) <= 1e-8).toBe(true);
  // not vacuous: undeflated, or deflated by one year, it is more than $10,000 away
  c.expect(r.reserveCappedAt - r.reserveCappedToday > 10000).toBe(true);
  c.expect(Math.abs(r.reserveCappedToday - r.reserveCappedAt / 1.03) > 5000).toBe(true);
});

it('Partner B dies inside the window: the survivor A keeps A\'s pension and takes the survivor benefit', async () => {
  // Case 3's couple plus A's pension $12,000 from 64, B dies at 69 (year 5), survivor spending 75%. G: 64-66: 12,000; 67, 68:
  // 39,000 + 12,000 = 51,000; from 69 (A survives): the survivor benefit (A's own 24,000, the higher) + A's pension = 36,000. Net:
  // 68,000, then 29,000, then from the death 80,000 - 20,000 (the cut) - 36,000 = 24,000.
  //   64: 3 x 68,000 + 2 x 29,000 = 262,000;  65: 2 x 68,000 + 2 x 29,000 + 24,000 = 218,000;  66: 68,000 + 58,000 + 48,000 =
  //   174,000;  67: 58,000 + 3 x 24,000 = 130,000;  68: 29,000 + 4 x 24,000 = 125,000;  69 (survivor period, 60,000 spent):
  //   5 x 24,000 = 120,000.
  // Read with A as the deceased instead, the pension would stop from 69 (net 36,000 there): every figure would differ.
  const r = await run({ ...C3, pensionCoverage: 'a', pensionYearlyA: 12000, pensionStartAgeA: 64, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: 69 });
  c.expect([0, 1, 2, 3, 4, 5].map((y) => r.rows[y].expenses)).toStrictEqual([80000, 80000, 80000, 80000, 80000, 60000]);
  c.expect(r.rows[5].pension).toBe(12000);
  c.expect(r.ladderTarget).toBe(262000);
  c.expect([0, 1, 2, 3, 4, 5].map((y) => r.trace[y].bondTraditional)).toStrictEqual([262000, 218000, 174000, 130000, 125000, 120000]);
});

it('a pia couple with a spousal excess: the window reads paidBenefitYearly (own plus the excess)', async () => {
  // Both 64 in 2026 (born 1962: full retirement age 67), both 'pia', both claiming at 67 (unreduced). A's PIA $2,000 a month; B's
  // $500, so B's spousal excess is (0.5 x 2,000 - 500) x 12 = 6,000 a year from 67: B is paid 6,000 + 6,000 = 12,000, A 24,000,
  // 36,000 together, and a benefit year nets 80,000 - 36,000 = 44,000. 64: 3 x 80,000 + 2 x 44,000 = 328,000; 65: 2 x 80,000 +
  // 3 x 44,000 = 292,000; 66: 80,000 + 4 x 44,000 = 256,000; 67: 5 x 44,000 = 220,000. Without the excess (own only) 67 would
  // be 5 x 50,000 = 250,000.
  const r = await run({ ...C3, ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', ssMonthlyA: 2000, ssMonthlyB: 500 });
  c.expect([r.rows[2].ss, r.rows[3].ss]).toStrictEqual([0, 36000]);
  c.expect(r.ladderTarget).toBe(328000);
  c.expect([0, 1, 2, 3].map((y) => r.trace[y].bondTraditional)).toStrictEqual([328000, 292000, 256000, 220000]);
});

it('the cap\'s base counts the inherited accounts: 20% of $750,000 traditional plus a $250,000 inherited Roth', async () => {
  // Case 8 (a held 400,000 gross reserve, a 20% cap, retiring now) with $750,000 in A's traditional 401(k) and an inherited Roth
  // of $250,000 received last year (A's age 63; a 10-year Roth row: nothing is drawn before year 10). Year 0's opening investable
  // portfolio is 750,000 + 250,000 = 1,000,000: the cap is 200,000 (150,000 without the inherited term).
  const I = { ...C8, trad401kA: 750000, oneTimeIncome: [{ name: 'Inherited', age: 63, amount: 250000, kind: 'inheritedRoth', owner: 'A' }] };
  const r = await run(I);
  c.expect(r.trace[0].bondTraditional).toBe(200000);
  c.expect(r.reserveCappedAt).toBe(200000);
  // without the inherited row: 20% of 750,000
  c.expect((await run({ ...I, oneTimeIncome: [] })).reserveCappedAt).toBe(150000);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(198);
});
