// Whole-number ages (fractional-age series PR 1, owner 2026-12-16): every age but the retirement ages is a whole number. A range
// row's start rounds up and its end down (the engine's own reading, so a saved plan's projection does not move); every other age
// rounds to the nearest. On load (normalizeState / normalizeLists), on typing (FIELDS `int`, dyn `int` / `intHow`) and in the MCP
// tool. Both projects run this file. Hand-written literals (rule 6).
import { it, expect, afterAll, inject } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

// 43 checks plus three for each whole age field (20 in the US, 16 in Canada), the list-spec scan (one per list: 11 in the US, 8 in Canada) and, US, the
// late-start check (2) and the ages of the two moves lists (2 each).
const NEW_COUNT = inject('country') === 'us' ? 103 + 2 + 11 + 4 : 97 + 8 + 3 + 6;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// The top-level age fields that are whole (the plan's table); the retirement ages are not among them.
const INT_KEYS = {
  us: ['ageA', 'ageB', 'lifeExpectancyA', 'lifeExpectancyB', 'ssStartAgeA', 'ssStartAgeB', 'ssSurvivorQuoteAge', 'pensionStartAgeA',
    'pensionStartAgeB', 'ltcAgeA', 'ltcAgeB', 'marriageAgeA', 'survivorDeathAge', 'rothConvStartAge', 'rothConvEndAge',
    'sepp72tIraAgeA', 'sepp72tK401AgeA', 'sepp72tIraAgeB', 'sepp72tK401AgeB', 'buyAge'],
  canada: ['ageA', 'ageB', 'lifeExpectancyA', 'lifeExpectancyB', 'lockedStartAgeA', 'lockedStartAgeB', 'cppStartAgeA', 'cppStartAgeB', 'cppWorkAgeA', 'cppWorkAgeB', 'oasStartAgeA', 'oasStartAgeB',
    'pensionStartAgeA', 'pensionStartAgeB', 'ltcAgeA', 'ltcAgeB', 'survivorDeathAge', 'meltdownStartAge', 'meltdownEndAge', 'buyAge'],
};
// Each list's age keys and the direction each rounds (both planners: the shared normalizeLists).
const LIST_AGES = {
  incomeSources: { startAge: 'up', endAge: 'down' },
  extraExpenses: { startAge: 'up', endAge: 'down' },
  spendingTiers: { startAge: 'up', endAge: 'down' },
  oneTimeIncome: { age: 'round' },
  lumpExpenses: { age: 'round', untilAge: 'down' },
  ...(inject('country') === 'us' ? { stateMoves: { age: 'round' } } : {}),
  homeMoves: { age: 'round' },
};
const fieldsPath = (w) => (w.country === 'us' ? 'us/ui/inputs/fields.js' : 'canada/core/inputs/fields.js');

it('wholeAge: nearest, up or down; a numeric string is read as its number; anything else is returned as is', async () => {
  const w = await world();
  const { wholeAge } = await w.load('shared/core/inputs/clamps.js');
  c.expect(wholeAge(54.4)).toBe(54);
  c.expect(wholeAge(54.5)).toBe(55);
  c.expect(wholeAge(60)).toBe(60);
  c.expect(wholeAge(52.3, 'up')).toBe(53);
  c.expect(wholeAge(52, 'up')).toBe(52);
  c.expect(wholeAge(60.7, 'down')).toBe(60);
  c.expect(wholeAge(60, 'down')).toBe(60);
  c.expect(wholeAge('54.5')).toBe(55);
  c.expect(wholeAge(NaN)).toBe(NaN);
  c.expect(wholeAge(null)).toBe(null);
  c.expect(wholeAge('')).toBe('');
  c.expect(wholeAge('abc')).toBe('abc');
});

it('the whole age fields are exactly the plan\'s list (never the retirement ages)', async () => {
  const w = await world();
  const { FIELDS } = await w.load(fieldsPath(w));
  const tagged = FIELDS.filter((f) => f.int).map((f) => f.key);
  c.expect(tagged).toStrictEqual(INT_KEYS[w.country]);
  // A guard for a later field: every number field named like an age is tagged, except the retirement ages.
  const named = FIELDS.filter((f) => f.type === 'number' && /Age[AB]?$|^age[AB]$|^lifeExpectancy[AB]$/.test(f.key) && !/^retireAge[AB]$/.test(f.key)).map((f) => f.key);
  c.expect(named).toStrictEqual(INT_KEYS[w.country]);
});

it('the list age boxes are whole, each in its direction', async () => {
  const w = await world();
  const { DYN } = await w.load(w.country + '/core/inputs/dyn.js');
  for (const [list, keys] of Object.entries(LIST_AGES)) {
    for (const [key, how] of Object.entries(keys)) {
      const f = DYN[list].fields.find((x) => x && x.key === key);
      c.expect(f && f.int, `${list}.${key} int`).toBe(true);
      c.expect(f && (f.intHow || 'round'), `${list}.${key} direction`).toBe(how);
    }
  }
});

it('every list spec age box is whole (a scan, so a new list or age key cannot miss it)', async () => {
  const w = await world();
  const { DYN } = await w.load(w.country + '/core/inputs/dyn.js');
  for (const [list, spec] of Object.entries(DYN)) {
    const loose = (spec.fields || []).filter((f) => f && f.kind === 'num' && /^(startAge|endAge|age|untilAge|buyAge|sell)$/.test(f.key) && !f.int).map((f) => f.key);
    c.expect(loose, list).toStrictEqual([]);
  }
});

it('US: the late-start switch is inferred from the whole start age (70.4 is 70, not past 70)', async () => {
  const w = await world();
  if (w.country !== 'us') return;
  c.expect((await w.setState({ ssStartAgeA: 70.4 })).ssLateStartEnabled).toBe(false);
  c.expect((await w.setState({ ssStartAgeA: 70.6, ssStartAgeB: 67 })).ssLateStartEnabled).toBe(true);
});

it('normalizeState rounds every whole age field to the nearest and keeps a fractional retirement age', async () => {
  const w = await world();
  for (const key of INT_KEYS[w.country]) {
    // ageA / ageB stay at or under the retirement ages, so the clamps leave the result alone: 40.4 and 40.5.
    const base = key.startsWith('age') ? 40 : key.startsWith('lifeExpectancy') ? 88 : key.startsWith('ssStartAge') || key.startsWith('oasStartAge') ? 66 : key === 'ssSurvivorQuoteAge' ? 62 : 64;
    const low = await w.setState({ retireAgeA: 60.5, retireAgeB: 60.5, [key]: base + 0.4 });
    c.expect(low[key], `${key} ${base}.4`).toBe(base);
    c.expect(low.retireAgeA, `${key}: retireAgeA`).toBe(60.5);
    const high = await w.setState({ retireAgeA: 60.5, retireAgeB: 60.5, [key]: base + 0.5 });
    c.expect(high[key], `${key} ${base}.5`).toBe(base + 1);
  }
});

it('a fractional current age above the retirement age loads both whole', async () => {
  const w = await world();
  const s = await w.setState({ ageA: 61.6, retireAgeA: 60 });
  c.expect(s.ageA).toBe(62);
  c.expect(s.retireAgeA).toBe(62);
});

it('normalizeLists rounds each list age in its direction', async () => {
  const w = await world();
  const s = await w.setState({
    incomeSources: [{ name: 'job', amount: 1000, startAge: 52.3, endAge: 60.7 }],
    extraExpenses: [{ name: 'x', amount: 1000, startAge: 52.3, endAge: 60.7 }],
    spendingTiers: [{ name: 't', amount: 1000, startAge: 52.3, endAge: 60.7 }],
    oneTimeIncome: [{ name: 'gift', amount: 1000, age: 54.4 }],
    lumpExpenses: [{ name: 'car', amount: 1000, age: 54.5, repeatEvery: 5, untilAge: 70.9 }],
  });
  for (const list of ['incomeSources', 'extraExpenses', 'spendingTiers']) {
    c.expect(s[list][0].startAge, `${list} start`).toBe(53);
    c.expect(s[list][0].endAge, `${list} end`).toBe(60);
  }
  c.expect(s.oneTimeIncome[0].age).toBe(54);
  c.expect(s.lumpExpenses[0].age).toBe(55);
  c.expect(s.lumpExpenses[0].untilAge).toBe(70);
});
