// Fractional-age series PR 2: the lookups at the first retired year, both planners. Rows carry whole years and a year is working
// while age < retireAge, so retiring at 55.5 from 50 (retirementYear 5.5) works years 0-5 and is first retired in year 6. The
// reserve's and the FIRE number's sizing, the maintained rules (the trims and the standard target; US: the glide and the cap) and
// the key-years table read year 6; a whole retirement age is unchanged. Synthetic households; hand-computed figures (rule 6), plus
// comparisons of two runs in one process.
import { it, expect, afterAll, inject } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';
import { createRequire } from 'node:module';

const { OLD_BOND_CA } = createRequire(import.meta.url)('../../helpers/pre-step6-bond.js');

const c = makeCounter();

// A 0% loan of 120,000 over 20 years: 6,000 a year, every year of the run.
const LOAN = { name: 'Car', principal: 120000, balance: 120000, rate: 0, term: 20, extra: 0 };
// Every growth source zeroed (inflation, the medical premium, wages, the returns); no housing, LTC, benefits or bridge; spending
// 40,000; a two-year reserve, gross sizing; the US glide and cap off unless a case sets them.
function household(us, patch) {
  return {
    singlePerson: true, ageA: 50, retireAgeA: 55, lifeExpectancyA: 70, tenure: 'rent', rent: 0, maintenance: 0, spending: 40000,
    healthcare: 0, medicalInflation: 0, inflation: 0, incomeGrowth: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0,
    incomeA: 100000, taxable: 2000000, basisRatio: 100, cash: 0, cashReserve: 0, bondYears: 2, ltcEnabled: false, loans: [LOAN],
    ...(us
      ? { stateTax: 'tx', bridgeBondYears: 0, bondGlideYears: 0, bondCapPct: 0, ssMonthlyA: 0, medicareYearly: 0, trad401kA: 0, rothIraA: 0, bondSizing: 'gross' }
      : { province: 'on', cppMonthlyA: 0, oasMonthlyA: 0, traditional: 0, roth: 0 }),
    ...patch,
  };
}
async function run(patch) {
  const w = await world();
  await w.setState({ ...(w.country === 'us' ? {} : OLD_BOND_CA), ...household(w.country === 'us', patch) });
  return { us: w.country === 'us', sim: (await engine(w)).simulateRaw() };
}
const bonds = (sim, from, to) => sim.rows.filter((r) => r.year >= from && r.year <= to).map((r) => r.bonds);

it('firstRetiredYear: the first year index the year loop counts as retired', async () => {
  const w = await world();
  const { firstRetiredYear } = await w.load('shared/core/projection/retirement-row.js');
  c.expect(firstRetiredYear(55, 55)).toBe(0);
  c.expect(firstRetiredYear(55, 60)).toBe(5);
  c.expect(firstRetiredYear(55, 60.5)).toBe(6);
  c.expect(firstRetiredYear(55, 60.25)).toBe(6);
  c.expect(firstRetiredYear(55, 55.5)).toBe(1);
  c.expect(firstRetiredYear(60, 55)).toBe(0);
  c.expect(firstRetiredYear(55, NaN)).toBe(0);
});

it('keyTableYears: the retirement row is the first retired year (a fractional age has no row of its own)', async () => {
  const w = await world();
  const { keyTableYears } = await w.load('shared/core/projection/retirement-row.js');
  // From 50 the age rows are 5 (55), 12, 17, 25, 32, 40 and the life expectancy's 45; a retirement at 57 is year 7.
  const base = { singlePerson: true, ageA: 50, retireAgeA: 57, ageB: 45, retireAgeB: 55, lifeExpectancyA: 95 };
  c.expect(keyTableYears(base, 45)).toStrictEqual([0, 5, 7, 12, 17, 25, 32, 40, 45]);
  // 57.5 works year 7: its first retired row is 8 (57.5 - 50 = 7.5 is no row).
  c.expect(keyTableYears({ ...base, retireAgeA: 57.5 }, 45)).toStrictEqual([0, 5, 8, 12, 17, 25, 32, 40, 45]);
  // A couple: B retiring at 57.5 from 45 (works years 0-12) adds year 13.
  c.expect(keyTableYears({ ...base, singlePerson: false, retireAgeB: 57.5 }, 45)).toStrictEqual([0, 5, 7, 12, 13, 17, 25, 32, 40, 45]);
  // A past retirement age is year 0 (listed once); a run shorter than the list keeps only its own years.
  c.expect(keyTableYears({ ...base, retireAgeA: 48 }, 45)).toStrictEqual([0, 5, 12, 17, 25, 32, 40, 45]);
  c.expect(keyTableYears({ ...base, retireAgeA: 57.5 }, 10)).toStrictEqual([0, 5, 8]);
});

it('the reserve and the FIRE number count the loan at a fractional retirement age (55.5), as at 55', async () => {
  // Two years of (spending 40,000 + the loan's 6,000): 92,000; the FIRE number's year, 46,000. At 55.5 the tranches were priced at
  // years 5.5 and 6.5, where the loan's payment table has no entry: 80,000 and 40,000.
  for (const age of [55, 55.5]) {
    const { sim } = await run({ retireAgeA: age });
    c.expect(sim.ladderTarget, `${age}: ladderTarget`).toBe(92000);
    c.expect(sim.retirementExpense, `${age}: retirementExpense`).toBe(46000);
  }
});

it('with inflation the 55.5 sizing is priced from the first retired year, as a retirement at 56', async () => {
  const half = await run({ retireAgeA: 55.5, inflation: 3 });
  const next = await run({ retireAgeA: 56, inflation: 3 });
  c.expect(half.sim.retirementYear).toBe(5.5);
  c.expect(half.sim.ladderTarget).toBe(next.sim.ladderTarget);
  c.expect(half.sim.retirementExpense).toBe(next.sim.retirementExpense);
  // and the loan is in it: above the no-loan run's by at least two loan payments
  const noLoan = await run({ retireAgeA: 55.5, inflation: 3, loans: [] });
  c.expect(half.sim.ladderTarget - noLoan.sim.ladderTarget >= 12000).toBe(true);
});

it('the maintained rules start in the first retired year: the last working year keeps the built reserve', async () => {
  // Healthcare 10,000 from retirement: the target is 2 x (40,000 + 6,000 + 10,000) = 112,000. Year 5 is still working at 55.5, and
  // its spending has no healthcare (2 x 46,000 = 92,000): a maintained rule there trimmed the built reserve to 92,000.
  const half = await run({ retireAgeA: 55.5, healthcare: 10000 });
  c.expect(half.sim.ladderTarget).toBe(112000);
  c.expect(half.sim.rows[5].working).toBe(true);
  c.expect(half.sim.rows[6].working).toBe(false);
  c.expect(bonds(half.sim, 4, 9)).toStrictEqual([112000, 112000, 112000, 112000, 112000, 112000]);
  // A whole age is unchanged: built by year 4, held from year 5.
  const whole = await run({ retireAgeA: 55, healthcare: 10000 });
  c.expect(bonds(whole.sim, 4, 9)).toStrictEqual([112000, 112000, 112000, 112000, 112000, 112000]);
});

it('US: the glide starts in the first retired year at 55.5 (full in year 6, then a quarter a year)', async () => {
  const half = await run({ retireAgeA: 55.5, healthcare: 10000, bondGlideYears: 4 });
  if (!half.us) return;
  // 112,000 x (1, 0.75, 0.5, 0.25) in years 6-9; the half-year start gave 0.875 and 0.625 in years 6 and 7.
  c.expect(bonds(half.sim, 5, 9)).toStrictEqual([112000, 112000, 84000, 56000, 28000]);
  const whole = await run({ retireAgeA: 55, healthcare: 10000, bondGlideYears: 4 });
  c.expect(bonds(whole.sim, 5, 9)).toStrictEqual([112000, 84000, 56000, 28000, 0]);
});

it('US: the cap starts in the first retired year at 55.5, as a retirement at 56', async () => {
  // No pay: the working years 0-5 draw their 46,000 (spending and the loan; no healthcare before retirement, no tax on a sale at
  // full basis) from the 2,000,000, so year 6 opens with 1,724,000 and a 1% cap binds at 17,240 against 112,000. The cap's first
  // year is year 6; the working year 5 holds the uncapped build.
  const half = await run({ retireAgeA: 55.5, healthcare: 10000, bondCapPct: 1, incomeA: 0 });
  if (!half.us) return;
  const next = await run({ retireAgeA: 56, healthcare: 10000, bondCapPct: 1, incomeA: 0 });
  c.expect(half.sim.rows[5].bonds).toBe(112000);
  c.expect(half.sim.reserveCappedAt).toBe(17240);
  c.expect(next.sim.reserveCappedAt).toBe(17240);
  c.expect(half.sim.rows[6].bonds).toBe(next.sim.rows[6].bonds);
  // With inflation the readout's two figures in today's dollars (their ratio is the tile's years funded) are deflated from year 6,
  // as at 56: the capped size by capFirstYear, one reserve year by defl.
  const halfI = await run({ retireAgeA: 55.5, healthcare: 10000, bondCapPct: 1, inflation: 3 });
  const nextI = await run({ retireAgeA: 56, healthcare: 10000, bondCapPct: 1, inflation: 3 });
  c.expect(halfI.sim.reserveCappedToday).toBe(nextI.sim.reserveCappedToday);
  c.expect(halfI.sim.reserveYearToday).toBe(nextI.sim.reserveYearToday);
  c.expect(halfI.sim.reserveCappedToday !== null).toBe(true);
});

it('US: the bridge is over in the first retired year: none at 59.25 from 50 (first retired at 60), bought at 59', async () => {
  const late = await run({ retireAgeA: 59.25, bridgeBondYears: 3 });
  if (!late.us) return;
  c.expect(late.sim.bridgeYearsEff).toBe(0);
  c.expect(late.sim.bridgeFilled).toBe(0);
  // At 59 the first retired year is 9 (age 59, under 59 and a half): the bridge is bought, three years of 46,000.
  const whole = await run({ retireAgeA: 59, bridgeBondYears: 3 });
  c.expect(whole.sim.bridgeYearsEff).toBe(3);
  c.expect(whole.sim.bridgeFilled).toBe(138000);
});

it('US: a retirement within the year (50.5 from 50) buys the nominal reserve on day one: no owned bonds claimed, no bridge short', async () => {
  // Retire-now (retirementYear 0.5 < 1): the reserve is bought on day one inside the traditional account, toward the targets priced
  // from year 1. Deflating them to today (a 1.03 factor) left the reserve note counting the difference as bonds already owned and the
  // bridge reporting the difference as not bought.
  const now = await run({ ageA: 50, retireAgeA: 50.5, inflation: 3, trad401kA: 500000, cash: 400000, bridgeBondYears: 1 });
  if (!now.us) return;
  c.expect(now.sim.retirementYear).toBe(0.5);
  c.expect(now.sim.reserveBoughtNow).toBe(Math.round(now.sim.ladderTarget));
  c.expect(now.sim.reserveShortNow).toBe(0);
  c.expect(now.sim.bridgeShortfall).toBe(0);
  c.expect(now.sim.bridgeFilled > 0).toBe(true);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  // 7 + 5 + 4 + 4 + 5, and in the US 2 + 7 + 4 + 5
  expect(c.total).toBe(inject('country') === 'canada' ? 25 : 43);
});
