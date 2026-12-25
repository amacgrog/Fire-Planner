// The number boxes' limits, the repair of a stored plan's numbers, and what counts as a plan file.
import { it, expect, inject } from 'vitest';
import { world } from '../helpers/world.js';

const isUS = inject('country') === 'us';

it('typedProblem: empty, out of range, in range, dollars', async () => {
  const w = await world();
  const { FIELD_LIMITS: L, typedProblem } = await w.load('shared/core/inputs/field-limits.js');
  expect(typedProblem(L.mortgageYears, '')).toBe("can't be empty");
  expect(typedProblem(L.mortgageYears, '0')).toBe('goes from 1 to 50 years, not months');
  expect(typedProblem(L.mortgageYears, '360')).toBe('goes from 1 to 50 years, not months');
  expect(typedProblem(L.mortgageYears, '30')).toBe('');
  expect(typedProblem(L.ssStartAgeA, '55')).toBe('starts at 62');
  // over 70 is no refusal: the box lowers it to the latest start age
  expect(typedProblem(L.ssStartAgeA, '76')).toBe('');
  expect(typedProblem(L.returnRate, '700')).toBe('goes from -20 to 30%');
  expect(typedProblem(undefined, '')).toBe('');
  expect(typedProblem(undefined, '', { money: true })).toBe('');
  expect(typedProblem(undefined, '1000000000', { money: true })).toBe('');
  expect(typedProblem(undefined, '1000000000000000000', { money: true })).toBe('takes up to $1 billion');
});

it('normalizeState repairs numbers and reports each change of meaning', async () => {
  const w = await world();
  const { normalizeState } = await w.load(isUS ? 'us/ui/inputs/normalize-state.js' : 'canada/core/inputs/normalize-state.js');
  const read = (raw) => {
    const problems = [];
    const s = normalizeState(raw, { problems });
    return [s, problems];
  };
  // Read as meant: nothing to report
  let [s, p] = read({ incomeA: '$90,000', spending: '50000', ageA: '52' });
  expect([s.incomeA, s.spending, s.ageA]).toStrictEqual([90000, 50000, 52]);
  expect(p).toStrictEqual([]);
  // Not readable, or out of range
  [s, p] = read({ ageA: 'forty', spending: -60000, returnRate: 700, inflation: -90, ageB: 200, taxable: { a: 1 }, incomeB: 1e18, mortgageYears: 360, cash: null });
  expect(p).toStrictEqual([
    { key: 'ageA', was: 'forty', now: 48 }, { key: 'ageB', was: 200, now: 110 }, { key: 'incomeB', was: 1e18, now: 1e9 },
    { key: 'spending', was: -60000, now: 0 }, { key: 'inflation', was: -90, now: -20 }, { key: 'taxable', was: { a: 1 }, now: 50000 },
    { key: 'returnRate', was: 700, now: 30 }, { key: 'mortgageYears', was: 360, now: 30 },
  ]);
  expect([s.ageA, s.spending, s.mortgageYears, s.cash]).toStrictEqual([48, 0, 30, 0]);
  for (const k of Object.keys(s)) if (typeof s[k] === 'number') expect(Number.isFinite(s[k]), k).toBe(true);
  // A term of 0 with a loan is the example's; with no loan it is not read and stays
  expect(read({ mortgageYears: 0 })[1].map((x) => x.key)).toStrictEqual(['mortgageYears']);
  expect(read({ mortgageYears: 0, mortgage: 0, mortgagePrincipal: 0 })[1]).toStrictEqual([]);
  // A complete state is untouched
  const full = normalizeState(null);
  expect(read(structuredClone(full))[1]).toStrictEqual([]);
});

(isUS ? it : it.skip)('an old save with pooled balances opens with empty accounts and says so', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const problems = [];
  const s = normalizeState({ traditional: 800000, roth: 200000 }, { problems });
  expect([s.trad401kA, s.trad401kB, s.rothIraA, s.rothIraB]).toStrictEqual([0, 0, 0, 0]);
  expect(problems).toStrictEqual([{ key: 'pooled', was: [800000, 200000], now: 0 }]);
});

it('readPlanFile: a plan, a list, the other country, and files that are no plan', async () => {
  const w = await world();
  const { readPlanFile } = await w.load('shared/core/inputs/plan-file.js');
  const { defaults } = await w.load(`${isUS ? 'us' : 'canada'}/core/inputs/defaults.js`);
  const read = (x) => readPlanFile(typeof x === 'string' ? x : JSON.stringify(x), defaults);
  expect(read({ name: 5, state: { spending: 1 } }).plans).toStrictEqual([{ name: '5', savedAt: null, state: { spending: 1 } }]);
  expect(read({ spending: 1 }).plans[0].name).toBe('Imported scenario');
  expect(read({ scenarios: [{ name: 'a', state: { ageA: 1 } }, null, { name: 'left-pad' }] }).plans.length).toBe(1);
  expect(read('not json').error).toMatch(/^That file is not a plan/);
  for (const x of [{}, { name: 'left-pad', version: '1.0.0' }, [], 7, null, { scenarios: [] }]) expect(read(x)).toStrictEqual({ error: 'That file holds no FIRE Planner plan.' });
  const foreign = isUS ? { cppMonthlyA: 1, ageA: 50 } : { ssMonthlyA: 1, ageA: 50 };
  expect(read(foreign).error).toBe(isUS ? 'That file is a Canadian plan. Open it in the Canadian planner.' : 'That file is a US plan. Open it in the US planner.');
});

it('an emptied box of an older save (0) says nothing when it changes nothing', async () => {
  const w = await world();
  const { normalizeState } = await w.load(isUS ? 'us/ui/inputs/normalize-state.js' : 'canada/core/inputs/normalize-state.js');
  const run = (raw) => {
    const problems = [];
    const s = normalizeState(raw, { problems });
    return [s, problems.map((p) => p.key)];
  };
  const [quiet, none] = run({ pensionStartAgeA: 0, ltcAgeB: 0, marriageAgeA: 0, buyTerm: 0, tenure: 'own' });
  expect(none).toStrictEqual([]);
  expect(quiet.pensionStartAgeA).toBe(18);
  expect(run({ buyTerm: 0, tenure: 'rentThenBuy' })[1]).toStrictEqual(['buyTerm']);
  // A rate is never read as dollars: "2,5" is not 25%.
  const [rate, told] = run({ inflation: '2,5' });
  expect(rate.inflation).toBe(run({})[0].inflation);
  expect(told).toStrictEqual(['inflation']);
});

it('the assistant is held to the limits of the boxes', async () => {
  const w = await world();
  const { numberInLimits } = await w.load('shared/core/inputs/field-limits.js');
  const T = [['ageA', 5, false], ['ageA', 40, true], ['spending', -100, false], ['spending', 0, true], ['mortgageYears', 360, false],
    ['returnRate', 500, false], ['returnRate', -3, true], ['incomeA', 2e9, false]];
  for (const [key, v, ok] of T) expect(numberInLimits(key, v), `${key} ${v}`).toBe(ok);
});
