// The fresh plan: a new plan with nothing answered (fresh-plan.js).
import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

async function setup() {
  const w = await world();
  const { defaults } = await w.load(`${w.country}/core/inputs/defaults.js`);
  const { freshPlan } = await w.load('shared/core/inputs/fresh-plan.js');
  return { w, us: w.country === 'us', defaults, freshPlan, ...(await w.load('shared/core/inputs/setup-record.js')) };
}

describe('the fresh plan', () => {
  it('starts every open amount at 0 and keeps the choices', async () => {
    const t = await setup();
    const both = (...keys) => keys.flatMap((k) => [k + 'A', k + 'B']);
    const zeros = [
      'spending', 'taxable', 'cash', 'rent', 'homeValue', 'mortgage', 'mortgagePrincipal', 'propertyTax', 'homeInsurance', 'maintenance', 'healthcare',
      ...both('income'),
      ...(t.us
        ? ['medicareYearly', 'medicalCare', ...both('trad401k', 'tradIra', 'roth401k', 'rothIra', 'k401Pct', 'catchupPct', 'iraPct', 'ssMonthly')]
        : both('rrsp', 'tfsa', 'rrspPct', 'tfsaPct', 'cppMonthly', 'oasMonthly')),
    ];
    const kept = {
      singlePerson: false, retireAgeA: 55, retireAgeB: 55, tenure: 'own', buyAge: 50, mortgageRate: 5.5,
      ...(t.us
        ? { stateTax: 'ma', mortgageYears: 30, ssStartAgeA: 62, ssStartAgeB: 62 }
        : { province: 'on', mortgageYears: 25, cppStartAgeA: 65, cppStartAgeB: 65, oasStartAgeA: 65, oasStartAgeB: 65 }),
    };
    const expected = { ...Object.fromEntries(zeros.map((k) => [k, 0])), ...kept, ageA: 18, ageB: 18, loans: [] };
    const s = t.freshPlan();
    expect(Object.keys(expected).sort()).toStrictEqual(t.allOpenKeys().sort());
    expect(Object.fromEntries(Object.keys(expected).map((k) => [k, s[k]]))).toStrictEqual(expected);
    expect(s.setupRecord).toStrictEqual({ open: t.allOpenKeys(), skipped: ['pension', 'matchA', 'matchB'], typical: [] });
    expect(t.isReady(s)).toBe(false);
  });

  it('no example amount is left behind', async () => {
    const t = await setup();
    const s = t.freshPlan();
    // Kept on purpose: the emergency reserve is a stated assumption, and long-term care starts switched off.
    const kept = ['cashReserve', 'ltcYearlyA', 'ltcYearlyB'];
    const left = Object.keys(t.defaults).filter((k) => typeof t.defaults[k] === 'number' && t.defaults[k] >= 500 && !/Year$/.test(k) && s[k] !== 0);
    expect(left.sort()).toStrictEqual(kept);
  });

  it("answers at the example's values give the example", async () => {
    const t = await setup();
    const s = t.freshPlan();
    const open = [...s.setupRecord.open];
    for (const k of open) s[k] = structuredClone(t.defaults[k]);
    t.answerKeys(s, open);
    for (const id of ['pension', 'matchA', 'matchB']) expect(t.answerNone(s, id)).toBe(true);
    expect(t.isReady(s)).toBe(true);
    expect(t.leftOutItems(s)).toStrictEqual([]);
    const { setupRecord, ...rest } = s;
    expect(setupRecord).toStrictEqual({ open: [], skipped: [], typical: [] });
    expect(rest).toStrictEqual(structuredClone(t.defaults));
  });

  it('shares nothing between calls or with the defaults', async () => {
    const t = await setup();
    const before = structuredClone(t.defaults);
    const s = t.freshPlan();
    for (const v of Object.values(s)) if (Array.isArray(v)) v.push('x');
    s.setupRecord.open.push('x');
    s.setupRecord.skipped.push('x');
    expect(t.defaults).toStrictEqual(before);
    const next = t.freshPlan();
    expect(next.loans).toStrictEqual([]);
    expect(next.setupRecord).toStrictEqual({ open: t.allOpenKeys(), skipped: ['pension', 'matchA', 'matchB'], typical: [] });
  });
});
