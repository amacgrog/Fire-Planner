// The Roth-conversion bracket fill counts the year's investment income as taxFor does (US V232): the non-qualified dividends and
// the bond and cash interest (profile.invOrd) are ordinary income, and the year's gains (the pass's estimated gain, the qualified
// dividends profile.invQual and a lump year's gains) raise the provisional income that sets taxable Social Security, never the
// ordinary total. The hand literals are the 2026 federal figures (federal-rules.js), year 0, both 60 (no age addition): MFJ 10% top
// 24,800, MFJ 24% top 403,550, MFJ standard deduction 32,200; single 24% top 201,775, single standard deduction 16,100; SS_BASE mfj
// 32,000 / 44,000 / 6,000. The bisection's last step is 1e6 / 2^24 (about 0.0596).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const MFJ = { filing: 'mfj', ageA: 60, ageB: 60, otherA: 0, otherB: 0, ssA: 0, ssB: 0 };
const SINGLE = { filing: 'single', singlePerson: true, ageA: 60, ageB: null, otherA: 0, otherB: 0, ssA: 0, ssB: 0 };
const STEP = 0.06;

async function setup() {
  const w = await world();
  await w.setState({ stateTax: 'tx' });
  const rc = await w.load('us/core/withdrawals/roth-conversion.js');
  const ctx = await w.ctx();
  return { w, ctx, ...rc };
}

it('dividends and interest fill the bracket below the conversion (MFJ, 24%)', async () => {
  const { ctx, solveRothConversionTop } = await setup();
  // 403,550 + 32,200 - 30,000 of ordinary investment income = 405,750
  const x = solveRothConversionTop(ctx, { ...MFJ, invOrd: 30000 }, 1e6, 0, 24, 0, 0);
  expect(Math.abs(x - 405750) <= STEP).toBe(true);
});

it('dividends and interest fill the bracket on a one-person return (single, 24%)', async () => {
  const { ctx, solveRothConversionTop } = await setup();
  // 201,775 + 16,100 - 30,000 = 187,875
  const x = solveRothConversionTop(ctx, { ...SINGLE, invOrd: 30000 }, 1e6, 0, 24, 0, 0);
  expect(Math.abs(x - 187875) <= STEP).toBe(true);
});

it('the year\'s gains raise taxable Social Security under the fill (MFJ, 10%)', async () => {
  const { ctx, solveRothConversionTop } = await setup();
  const ss = { ...MFJ, ssA: 20000, ssB: 20000 };
  // With 50,000 of gains the provisional income x + 50,000 + 20,000 is past the 85% cap at the fill, so ordinary income is
  // x + 34,000 and the fill is 57,000 - 34,000 = 23,000.
  const withGains = solveRothConversionTop(ctx, ss, 1e6, 0, 10, 0, 50000);
  expect(Math.abs(withGains - 23000) <= STEP).toBe(true);
  // Without them: x + 0.85 (x + 20,000 - 44,000) + 6,000 = 57,000, x = 71,400 / 1.85 = 38,594.594...
  const noGains = solveRothConversionTop(ctx, ss, 1e6, 0, 10, 0, 0);
  expect(Math.abs(noGains - 38594.5946) <= STEP).toBe(true);
});

it('qualified dividends and lump gains count in provisional income only', async () => {
  const { ctx, solveRothConversionTop } = await setup();
  const ss = { ...MFJ, ssA: 20000, ssB: 20000 };
  const q = solveRothConversionTop(ctx, { ...ss, invQual: 50000 }, 1e6, 0, 10, 0, 0);
  expect(Math.abs(q - 23000) <= STEP).toBe(true);
  const lump = solveRothConversionTop(ctx, { ...ss, lumpOn: true, lumpGainA: 30000, lumpGainB: 20000 }, 1e6, 0, 10, 0, 0);
  expect(Math.abs(lump - 23000) <= STEP).toBe(true);
  // No Social Security: gains and qualified dividends leave the ordinary room alone (24,800 + 32,200 = 57,000).
  const none = solveRothConversionTop(ctx, { ...MFJ, invQual: 50000 }, 1e6, 0, 10, 0, 50000);
  expect(Math.abs(none - 57000) <= STEP).toBe(true);
});

// Explicit zeros and absent fields give the same doubles (each term is added only when non-zero), and an omitted gainsBelow is 0.
it('with no investment income and no gains the fill gives the same doubles', async () => {
  const { ctx, solveRothConversionTop } = await setup();
  const ss = { ...MFJ, ssA: 18000, ssB: 9000, otherA: 12000 };
  const base = solveRothConversionTop(ctx, ss, 1e6, 0, 22, 15000, 0);
  expect(solveRothConversionTop(ctx, { ...ss, invOrd: 0, invQual: 0, lumpOn: false }, 1e6, 0, 22, 15000, 0)).toBe(base);
  expect(solveRothConversionTop(ctx, ss, 1e6, 0, 22, 15000)).toBe(base);
});

// The fill lands on the bracket top as taxFor prices it: the marginal federal rate over $1,000 below the fill is the bracket's,
// over $1,000 above it the next bracket's (Texas: no state tax; ages 60: no senior deduction; no dependents, no self-employment).
// Test 1: MAGI is past NIIT's line on both sides, so NIIT is the same 3.8% of the 30,000 and adds nothing to the slope. Test 2:
// the Social Security stays at its 85% cap and the 50,000 of gains stay in the 0% band on both sides.
async function slopes(profile, bracket, gains) {
  const { w, ctx, solveRothConversionTop } = await setup();
  const { taxFor } = await w.load('us/core/tax/federal-tax.js');
  const x = solveRothConversionTop(ctx, profile, 1e6, 0, bracket, 0, gains);
  const t = (c) => taxFor(ctx, { ...profile, year: 0, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0 }, gains, c);
  return { below: (t(x - 1) - t(x - 1001)) / 1000, above: (t(x + 1001) - t(x + 1)) / 1000 };
}

it('the dividend fill ends where taxFor\'s 24% bracket ends', async () => {
  const { below, above } = await slopes({ ...MFJ, invOrd: 30000 }, 24, 0);
  expect(Math.abs(below - 0.24) <= 1e-9).toBe(true);
  expect(Math.abs(above - 0.32) <= 1e-9).toBe(true);
});

it('the Social Security and gains fill ends where taxFor\'s 10% bracket ends', async () => {
  const { below, above } = await slopes({ ...MFJ, ssA: 20000, ssB: 20000 }, 10, 50000);
  expect(Math.abs(below - 0.1) <= 1e-9).toBe(true);
  expect(Math.abs(above - 0.12) <= 1e-9).toBe(true);
});

// The wiring: a converting year with a taxable account and cash (dividends and interest every year) and no finite limit (single,
// under 63: no IRMAA ceiling; ACA off) fills against its kept pass's draw and gain estimates, and the profile carries the year's
// investment income.
it('a converting year with investment income fills against both estimates', async () => {
  const { engine } = await import('../helpers/engine.js');
  const w = await world();
  await w.setState({
    singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, stateTax: 'tx', acaEnabled: false,
    ssMonthlyA: 0, pensionCoverage: 'none', pensionYearlyA: 0,
    tradIraA: 0, trad401kA: 1500000, rothIraA: 0, roth401kA: 0, taxable: 600000, cash: 100000, spending: 120000,
    rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 62, rothConvBracket: 24, cliffGuardEnabled: false,
  });
  const e = await engine(w);
  const { solveRothConversionTop } = await w.load('us/core/withdrawals/roth-conversion.js');
  const ctx = await w.ctx();
  const { rows } = e.simulateRaw();
  const trace = e.accountTrace();
  for (const age of [60, 61]) {
    const i = rows.findIndex((r) => r.age === age);
    const row = rows[i], t = trace[i];
    expect(t.profile.invOrd > 0).toBe(true);
    expect(row.conversionAmount > 0).toBe(true);
    expect(row.conversionAmount).toBe(solveRothConversionTop(ctx, t.profile, t.convertible, i, 24, t.estTrad, t.estGain));
    // (not vacuous: leaving the investment income out converts more)
    expect(solveRothConversionTop(ctx, { ...t.profile, invOrd: 0 }, t.convertible, i, 24, t.estTrad, t.estGain) > row.conversionAmount).toBe(true);
  }
});

// The secant step reads the draw estimate; the fill now moves with the gain estimate too (Opus plan review, finding 3). A year
// whose Social Security sits in the phase-in (single, 67, $24,000 of benefits, the 10% fill), with gains from taxable draws
// feeding its provisional income, still converges: not forced, the realized gain within MAGI_ITER_TOL of the estimate the fill
// read, and the conversion the fill at the kept pass's estimates. Not vacuous: the fill with no gain converts more.
it('a Social Security phase-in year with taxable gains converges', async () => {
  const { engine } = await import('../helpers/engine.js');
  const w = await world();
  await w.setState({
    singlePerson: true, ageA: 67, retireAgeA: 67, lifeExpectancyA: 75, stateTax: 'tx', acaEnabled: false,
    ssMonthlyA: 2000, ssStartAgeA: 67, pensionCoverage: 'none', pensionYearlyA: 0, basisRatio: 85,
    tradIraA: 0, trad401kA: 600000, rothIraA: 0, roth401kA: 0, taxable: 800000, cash: 20000, spending: 45000,
    rothConvEnabled: true, rothConvStartAge: 67, rothConvEndAge: 70, rothConvBracket: 10, cliffGuardEnabled: false,
  });
  const e = await engine(w);
  const { solveRothConversionTop } = await w.load('us/core/withdrawals/roth-conversion.js');
  const { MAGI_ITER_TOL } = await w.load('us/core/projection/engine-state.js');
  const ctx = await w.ctx();
  const { rows } = e.simulateRaw();
  const trace = e.accountTrace();
  for (const age of [67, 68, 69, 70]) {
    const i = rows.findIndex((r) => r.age === age);
    const row = rows[i], t = trace[i];
    expect(t.forcedPass).toBe(false);
    expect(t.estGain > 0).toBe(true);
    expect(Math.abs(t.gainRealized - t.estGain) <= MAGI_ITER_TOL).toBe(true);
    // (the cap the engine bisects over: the balance under the year's IRMAA room)
    const cap = Math.min(t.convertible, t.magiSafeRoom);
    expect(row.conversionAmount).toBe(solveRothConversionTop(ctx, t.profile, cap, i, 10, t.estTrad, t.estGain));
    expect(solveRothConversionTop(ctx, t.profile, cap, i, 10, t.estTrad, 0) > row.conversionAmount).toBe(true);
  }
});
