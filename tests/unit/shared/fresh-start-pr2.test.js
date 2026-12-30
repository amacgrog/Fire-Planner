// Fresh start PR 2, the parts with no screen: typical amounts, the assumptions and "Estimated" lists, the contribution in dollars, and
// the example household.
import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

async function setup() {
  const w = await world();
  const us = w.country === 'us';
  const { defaults } = await w.load(`${w.country}/core/inputs/defaults.js`);
  const rec = await w.load('shared/core/inputs/setup-record.js');
  const { SETUP_ITEMS } = await w.load(`${w.country}/core/inputs/setup-items.js`);
  const { freshPlan } = await w.load('shared/core/inputs/fresh-plan.js');
  const { assumptionKeys, freshEstimateIds } = await w.load('shared/core/inputs/assumption-keys.js');
  // The example's values, every one of them typed.
  const answered = (values = {}) => {
    const s = Object.assign(freshPlan(), structuredClone(defaults), values);
    s.setupRecord = freshPlan().setupRecord;
    rec.answerKeys(s, rec.allOpenKeys());
    return s;
  };
  return { ...rec, w, us, defaults, SETUP_ITEMS, freshPlan, assumptionKeys, freshEstimateIds, answered };
}

describe('typical amounts', () => {
  it('are the sourced figures, and Canada has none', async () => {
    const { SETUP_ITEMS, us } = await setup();
    const typical = SETUP_ITEMS.filter((i) => i.typical !== null).map((i) => [i.id, i.typical]);
    expect(typical).toStrictEqual(us ? [['healthcare', 32000], ['medicareYearly', 10000]] : []);
  });
  it('follow the household until edited or confirmed', async () => {
    const { us, answered, answerTypical, answerKeys } = await setup();
    if (!us) return;
    const s = answered();
    answerTypical(s, 'healthcare');
    answerTypical(s, 'medicareYearly');
    expect([s.healthcare, s.medicareYearly]).toStrictEqual([32000, 10000]);
    s.singlePerson = true;
    answerKeys(s, ['singlePerson']);
    expect([s.healthcare, s.medicareYearly]).toStrictEqual([16000, 5000]);
    expect(s.setupRecord.typical).toStrictEqual(['healthcare', 'medicareYearly']);
    s.healthcare = 16000; // typed, the same figure
    answerKeys(s, ['healthcare']);
    s.dismissedEstimates.push('medicareYearly'); // confirmed
    s.singlePerson = false;
    answerKeys(s, ['singlePerson']);
    expect([s.healthcare, s.medicareYearly]).toStrictEqual([16000, 5000]);
  });
  it('take a confirmation back when asked for again', async () => {
    const { us, answered, answerTypical, freshEstimateIds } = await setup();
    if (!us) return;
    const s = answered({ dismissedEstimates: ['healthcare'] });
    answerTypical(s, 'healthcare');
    expect(freshEstimateIds(s)).toStrictEqual(['healthcare']);
  });
});

describe('what is marked Estimated on a new plan', () => {
  it('is nothing at the example\'s values, and nothing at all on an old plan', async () => {
    const { answered, defaults, freshEstimateIds, assumptionKeys } = await setup();
    expect(freshEstimateIds(answered())).toStrictEqual([]);
    expect(freshEstimateIds(structuredClone(defaults))).toStrictEqual([]);
    expect(assumptionKeys(structuredClone(defaults))).toStrictEqual([]);
  });
  it('is a feature just turned on, until edited or confirmed', async () => {
    const { answered, freshEstimateIds, assumptionKeys } = await setup();
    const s = answered({ ltcEnabled: true });
    expect(freshEstimateIds(s)).toStrictEqual(['ltcYearlyA', 'ltcAgeA', 'ltcYearlyB', 'ltcAgeB']);
    expect(assumptionKeys(s).slice(-4)).toStrictEqual(['ltcYearlyA', 'ltcAgeA', 'ltcYearlyB', 'ltcAgeB']);
    s.ltcYearlyA = 60000;
    s.dismissedEstimates.push('ltcAgeA');
    s.singlePerson = true;
    expect(freshEstimateIds(s)).toStrictEqual([]);
  });
  it('counts an added pension\'s start age', async () => {
    const { answered, freshEstimateIds } = await setup();
    const s = answered({ pensionCoverage: 'b', pensionYearlyB: 9000 });
    expect(freshEstimateIds(s)).toStrictEqual(['pensionStartAgeB']);
    s.pensionStartAgeB = 65;
    expect(freshEstimateIds(s)).toStrictEqual([]);
  });
});

describe('the assumptions list', () => {
  it('follows the household and the home', async () => {
    const { answered, assumptionKeys, us } = await setup();
    const own = assumptionKeys(answered());
    expect(own).toContain('homeGrowth');
    expect(own).not.toContain('rentGrowth');
    expect(own).not.toContain('buyTerm');
    const buyer = assumptionKeys(answered({ tenure: 'rentThenBuy', singlePerson: true, rothIraA: 0 }));
    for (const key of ['homeGrowth', 'rentGrowth', 'buyDownPct', 'buyClosingPct', 'buyTerm', 'buyCash']) expect(buyer).toContain(key);
    for (const key of ['lifeExpectancyB', 'filingStatus', 'rothIraBasisA']) expect(buyer).not.toContain(key);
    expect(own.includes('filingStatus')).toBe(us);
    expect(own.includes('acaEnabled')).toBe(us);
    expect(assumptionKeys(answered({ acaEnabled: true }))).not.toContain('acaEnabled');
  });
  it('names no item the person was asked for', async () => {
    const { answered, assumptionKeys, allOpenKeys } = await setup();
    const asked = allOpenKeys();
    for (const tenure of ['own', 'rent', 'rentThenBuy'])
      expect(assumptionKeys(answered({ tenure, ltcEnabled: true, survivorEnabled: true })).filter((k) => asked.includes(k))).toStrictEqual([]);
  });
  it('but for the rate of a later mortgage, until it is given', async () => {
    const { answered, assumptionKeys, neededItems, isOpenKey } = await setup();
    const buyer = (values) => {
      const s = answered({ tenure: 'rentThenBuy', ...values });
      s.setupRecord.open = ['mortgageRate'];
      return s;
    };
    const listed = (s) => assumptionKeys(s).includes('mortgageRate');
    expect([listed(buyer({})), listed(buyer({ buyCash: true })), listed(answered({ tenure: 'rentThenBuy' })), listed(buyer({ tenure: 'rent' }))]).toStrictEqual([true, false, false, false]);
    // still to be asked of an owner who owes
    const owner = buyer({ tenure: 'own' });
    expect([isOpenKey(owner, 'mortgageRate'), listed(owner), neededItems(owner).length]).toStrictEqual([true, false, 1]);
    expect(neededItems(buyer({}))).toStrictEqual([]);
  });
});

describe('the contribution in dollars', () => {
  it('is what the projection\'s first whole year contributes', async () => {
    const { w, us } = await setup();
    const { yearlySaving } = await w.load(`${w.country}/core/income/yearly-saving.js`);
    const { simulateFresh } = await w.load('shared/core/projection/simulate.js');
    const keys = us ? ['k401PctA', 'iraPctA', 'k401PctB', 'iraPctB'] : ['rrspPctA', 'tfsaPctA', 'rrspPctB', 'tfsaPctB'];
    const shares = us
      ? { k401PctA: 40, catchupPctA: 40, iraPctA: 70, k401PctB: 100, catchupPctB: 100, iraPctB: 0, ageA: 52 }
      : { rrspPctA: 40, tfsaPctA: 5, rrspPctB: 100, tfsaPctB: 0 };
    const s = await w.setState(shares);
    const { rows } = simulateFresh();
    const total = keys.reduce((sum, key) => sum + yearlySaving(s, key, s[key]), 0);
    const row = rows[0].contributions;
    expect(Math.abs(total - row) < 0.005).toBe(true);
    expect(total > 0).toBe(true);
  });
  it('is hand-computed at one figure', async () => {
    const { w, us } = await setup();
    const { yearlySaving } = await w.load(`${w.country}/core/income/yearly-saving.js`);
    // US 2026: the $24,500 deferral limit at age 43. Canada: 18% of $100,000 of pay.
    const s = await w.setState({});
    expect(us ? yearlySaving(s, 'k401PctB', 50) : yearlySaving(s, 'rrspPctB', 50)).toBe(us ? 12250 : 9000);
    if (us) expect(yearlySaving({ ...s, incomeKindB: 'self' }, 'k401PctB', 50)).toBe(null);
  });
  it('the employer match, hand-computed, and warned about past 15% of pay', async () => {
    const { w, us } = await setup();
    const { yearlyMatch } = await w.load(`${w.country}/core/income/yearly-saving.js`);
    const { matchText } = await w.load('shared/core/format/match-text.js');
    const s = await w.setState({ incomeA: 85000, matchA: 50, incomeB: 500000, matchB: 4 });
    expect(yearlyMatch(s, 'A')).toBe(42500);
    // US 2026: pay counts up to $360,000.
    expect(yearlyMatch(s, 'B')).toBe(us ? 14400 : 20000);
    expect(yearlyMatch({ ...s, ageA: 72 }, 'A')).toBe(us ? 42500 : 0);
    expect(matchText(4, 0)).toStrictEqual({ text: '', warn: false });
    expect(matchText(0.05, 42.5).text).toBe("About $43 a year at today's pay.");
    expect(matchText(0, 0)).toStrictEqual({ text: '', warn: false });
    expect(matchText(15, 12750)).toStrictEqual({ text: "About $12,800 a year at today's pay.", warn: false });
    expect(matchText(15.1, 12835).warn).toBe(true);
  });
  it('counts the US catch-up at its own share, and at the 401(k) share until it has one', async () => {
    const { w, us } = await setup();
    if (!us) return;
    const { yearlySaving } = await w.load('us/core/income/yearly-saving.js');
    // 2026 at 52: a $24,500 deferral limit and an $8,000 catch-up.
    const s = await w.setState({ ageA: 52, k401PctA: 100, catchupPctA: 0 });
    expect(yearlySaving(s, 'k401PctA', 100)).toBe(24500);
    expect(yearlySaving({ ...s, catchupPctA: 100 }, 'k401PctA', 100)).toBe(32500);
    expect(yearlySaving({ ...s, setupRecord: { open: ['catchupPctA'], skipped: [], typical: [] } }, 'k401PctA', 100)).toBe(32500);
  });
});

describe('the example household', () => {
  it('has no record, and in Canada differs from the defaults in the three home costs only', async () => {
    const { w, us, defaults } = await setup();
    const { exampleHousehold } = await w.load(`${w.country}/ui/plans/example-household.js`);
    const s = exampleHousehold();
    expect('setupRecord' in s).toBe(false);
    if (us) return;
    const differs = Object.keys(defaults).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(defaults[k]));
    expect(differs.sort()).toStrictEqual(['homeInsurance', 'maintenance', 'propertyTax']);
  });
  it('gives the landing page\'s figures (US)', async () => {
    const { w, us } = await setup();
    if (!us) return;
    const { exampleHousehold } = await w.load('us/ui/plans/example-household.js');
    await w.setState({});
    const store = await w.load('shared/core/store.js');
    store.assignState(exampleHousehold());
    const { simulate, runHistoricalCycles } = await w.load('shared/core/projection/simulate.js');
    const sim = simulate(),
      { cycles } = runHistoricalCycles(),
      price = (year) => Math.pow(1.025, year);
    const both = sim.rows.find((r) => r.age >= 64 && r.ageB >= 62);
    const rmd = sim.rows.find((r) => r.rmd > 0),
      ss = sim.rows.filter((r) => r.ss > 0),
      today = (v, r) => Math.round(v / price(r.year));
    expect([cycles.filter((c) => !c.depletedAge).length, cycles.length]).toStrictEqual([49, 59]);
    expect([rmd.age, today(rmd.rmd, rmd)]).toStrictEqual([75, 11861]);
    expect(today(both.housing + both.healthcare, both)).toBe(44075);
    expect([ss[0].age, today(ss[0].ss, ss[0])]).toStrictEqual([67, 32400]);
    expect(today(ss[2].ss, ss[2])).toBe(57600);
    const last = sim.rows.at(-1);
    expect(Math.round(last.investable / price(last.year + 1))).toBe(211650);
  });
});
