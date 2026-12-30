// What a Comfortable plan can add and still read Comfortable: the figure from the room, the search as typed in, history, and its sentence.
import { it, expect, inject } from 'vitest';
import { world } from '../helpers/world.js';

const isUS = inject('country') === 'us';
const PATH = 'shared/core/analysis/comfortable-room.js';

it('the figure leaves the rest of the room at a tenth of the higher spending', async () => {
  const w = await world();
  const { comfortableGuess } = await w.load(PATH);
  const of = (room, shareBase, more = {}) => comfortableGuess({ room, shown: Math.floor(room / 1000) * 1000, shareBase, ...more });
  // 20,000 of room on 50,000: 13,000 leaves 7,000, over 6,300; 14,000 leaves 6,000, under 6,400.
  expect(of(20000, 50000)).toBe(13000);
  // 5,000 of room on 50,000: any 500 more leaves 4,500, under 5,050.
  expect(of(5000, 50000)).toBe(0);
  // 7,000 on 50,000: 1,000 leaves 6,000 (5,100 needed), 1,500 leaves 5,500 shown as 5,000 (5,150 needed).
  expect(of(7000, 50000)).toBe(1000);
  // The home is not to be spent: no more than the room without it; nothing when that is below zero.
  expect(of(20000, 50000, { roomWithoutHome: 8200 })).toBe(8000);
  expect(of(20000, 50000, { roomWithoutHome: -3000 })).toBe(0);
  // A shown room under the measured one counts (12,000: 6,000 leaves 6,000, over 5,600; 7,000 leaves 5,000).
  expect(of(20000, 50000, { shown: 12000 })).toBe(6000);
});

// One retiree with nothing but a TFSA (US: a Roth IRA) and no growth, so the arithmetic is by hand; no history (longer than the record).
const PLAIN = {
  singlePerson: true, ageA: 65, retireAgeA: 65, lifeExpectancyA: 74, incomeA: 0, inflation: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0,
  healthcare: 0, medicareYearly: 0, ltcEnabled: false, ssMonthlyA: 0, cppMonthlyA: 0, oasMonthlyA: 0, tenure: 'rent', rent: 0, taxable: 0, cash: 0, cashReserve: 0, bondYears: 0,
  trad401kA: 0, rrspA: 0, rothIraA: 1000000, rothIraBasisA: 1000000, tfsaA: 1000000, spending: 30000, withdrawalTiming: 'end',
};

async function measured(patch, own) {
  const w = await world();
  if (isUS) w.setTaxYear(2026);
  const state = await w.setState({ ...PLAIN, ...patch });
  if (isUS) (await w.load('us/core/cliff-plan/planning.js')).refreshCliffPlan();
  const { stateContextFor } = await w.load('shared/ui/results/state-context.js');
  const { projectionVerdict } = await w.load('shared/core/analysis/projection-verdict.js');
  const { comfortableRoomSteps, comfortableGuess } = await w.load(PATH);
  const { drainSteps, spendingVariant } = await w.load('shared/core/analysis/spending-room.js');
  const { ownPlanContextFor } = await w.load(`${w.country}/core/projection/store-context.js`);
  const f = stateContextFor(),
    v = projectionVerdict(state, f, null, { withoutHome: true }),
    wordAt = (d) => {
      const typed = spendingVariant(state, d);
      return projectionVerdict(typed, ownPlanContextFor(typed)).word;
    };
  return { w, state, f, v, guess: comfortableGuess(v), wordAt, find: (g = ownPlanContextFor) => drainSteps(comfortableRoomSteps(v, state, f, g)) };
}

it('history that fails under a fifth of the starting years changes nothing; more makes it smaller, or null when the plan is Tight already', async () => {
  // No growth in the projection and real markets in history: the projection is the stricter of the two, so its figure stands.
  const easy = await measured({});
  expect(easy.v.word).toBe('comfortable');
  expect(easy.guess).toBeGreaterThan(0);
  expect(easy.find()).toBe(easy.guess);
  expect(easy.wordAt(easy.guess)).toBe('comfortable');
  // 12% a year in the projection: history is the stricter one, and it caps the figure or empties it.
  const rate = async (m, d) => {
    const { drainSteps, spendingVariant } = await m.w.load('shared/core/analysis/spending-room.js');
    const h = await m.w.load('shared/core/analysis/history-rank.js');
    const typed = spendingVariant(m.state, d),
      { ownPlanContextFor } = await m.w.load(`${m.w.country}/core/projection/store-context.js`),
      ctx = ownPlanContextFor(typed)(typed),
      r = drainSteps(h.historyOutcomeSteps(ctx, typed, ctx.plan));
    return r.survived / r.n;
  };
  const rich = await measured({ returnRate: 12, lifeExpectancyA: 95 });
  const got = rich.find();
  expect(got).toBeLessThan(rich.guess);
  expect(got).toBeGreaterThan(0);
  expect(await rate(rich, got)).toBeGreaterThanOrEqual(0.8);
  expect(await rate(rich, got + 1000)).toBeLessThan(0.8);
  const tight = await measured({ returnRate: 12, lifeExpectancyA: 95, spending: 90000 });
  expect(tight.v.word).toBe('comfortable');
  expect(tight.find()).toBe(null);
  expect(await rate(tight, 0)).toBeLessThan(0.8);
});

it('the spending answer leads with it, then the most the money lasts with', async () => {
  const w = await world();
  const { spendAnswerText } = await w.load('shared/core/format/answer-text.js');
  const base = { spending: 60000, spendingTiers: [] },
    v = { shown: 20000 };
  expect(spendAnswerText(base, v, null, 13000)).toBe('About $73K a year and stay Comfortable, $13K more than today. The most your money lasts with is about $80K.');
  expect(spendAnswerText(base, v, null, 0)).toBe('About what you spend now, to stay Comfortable. The most your money lasts with is about $20K more a year.');
  // Stopped by the search's cap: more would do too, so the first figure says so; one that history lowered is a real limit.
  const capped = { ...v, room: 20000, shareBase: 50000, atCap: true };
  expect(spendAnswerText(base, capped, null, 13000)).toBe('More than $73K a year and stay Comfortable, $13K more than today. The most your money lasts with is more than $80K.');
  expect(spendAnswerText(base, capped, null, 12000)).toBe('About $72K a year and stay Comfortable, $12K more than today. The most your money lasts with is more than $80K.');
  expect(spendAnswerText({ ...base, spendingTiers: [{}] }, v, null, 13000)).toBe('About $13K a year more than you plan, in every retired year, and stay Comfortable. The most your money lasts with is about $20K more.');
  // Tight, or not known: as before.
  expect(spendAnswerText(base, v, null)).toBe('About $80K a year, $20K more than today.');
});
