// Loading a plan with a setup record, and keeping the record out of every result (setup-record.js, normalizeState, the seed and the fingerprints).
import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LEFT_OUT = ['pension', 'matchA', 'matchB'];
const EMPTY = { open: [], skipped: [], typical: [] };

async function setup() {
  const w = await world();
  const us = w.country === 'us';
  const { defaults } = await w.load(`${w.country}/core/inputs/defaults.js`);
  const { normalizeState } = await w.load(us ? 'us/ui/inputs/normalize-state.js' : 'canada/core/inputs/normalize-state.js');
  const { freshPlan } = await w.load('shared/core/inputs/fresh-plan.js');
  const rec = await w.load('shared/core/inputs/setup-record.js');
  // The example's values, all answered.
  const finished = (values = {}) => ({ ...structuredClone(defaults), setupRecord: structuredClone(EMPTY), ...values });
  return { w, us, defaults, normalizeState, freshPlan, finished, ...rec };
}

describe('loading the setup record', () => {
  it('a fresh plan loads as it is', async () => {
    const t = await setup();
    for (const opts of [{}, { save: true }]) {
      expect(t.normalizeState(t.freshPlan(), opts)).toStrictEqual(t.freshPlan());
      expect(t.normalizeState(JSON.parse(JSON.stringify(t.freshPlan())), opts)).toStrictEqual(t.freshPlan());
    }
  });

  it('an old plan gets no record', async () => {
    const t = await setup();
    for (const raw of [undefined, {}, { setupRecord: null }, { setupRecord: undefined }, { ...t.defaults }]) expect(Object.hasOwn(t.normalizeState(raw), 'setupRecord')).toBe(false);
  });

  it('an empty record stays, and is a copy', async () => {
    const t = await setup();
    const raw = t.finished();
    const s = t.normalizeState(raw);
    expect(s.setupRecord).toStrictEqual(EMPTY);
    expect(s.setupRecord.open).not.toBe(raw.setupRecord.open);
    expect(t.isReady(s)).toBe(true);
  });

  it('a damaged record is unanswered', async () => {
    const t = await setup();
    for (const setupRecord of ['x', 5, true, [], {}, { open: 'x' }])
      expect(t.normalizeState(t.finished({ setupRecord })).setupRecord).toStrictEqual({ open: t.allOpenKeys(), skipped: LEFT_OUT, typical: [] });
    const listed = { open: ['spending', 'nothing', 'ageA', 'spending', 'healthcare', 7], skipped: ['matchB', 'nothing', 'pension', 'matchB'], typical: ['healthcare', 'spending', 'nothing'] };
    expect(t.normalizeState(t.finished({ setupRecord: listed })).setupRecord).toStrictEqual({ open: ['ageA', 'spending', 'healthcare'], skipped: ['pension', 'matchB'], typical: [] });
    const typical = { open: [], skipped: [], typical: ['healthcare', 'healthcare'] };
    expect(t.normalizeState(t.finished({ setupRecord: typical })).setupRecord).toStrictEqual({ open: [], skipped: [], typical: t.us ? ['healthcare'] : [] }); // Canada has no typical amount
  });

  it('an unknown key does not make a plan ready', async () => {
    const t = await setup();
    const s = t.normalizeState(t.finished({ setupRecord: { open: ['renamedKey'], skipped: [], typical: [] } }));
    expect(s.setupRecord.open).toStrictEqual(t.allOpenKeys());
  });

  it('an unread value is asked for again on a plan with a record, and loads as before on an old one', async () => {
    const t = await setup();
    const drop = Symbol('drop');
    // key, the saved value, what it loads as, whether it is asked for again
    const cases = [
      ['incomeA', drop, 100000, true],
      ['incomeA', null, 0, true],
      ['incomeA', 'abc', 100000, true],
      ['spending', drop, 60000, true],
      ['tenure', 'castle', 'own', true],
      ['singlePerson', 'yes', 'yes', true],
      ['loans', 'x', [], true],
      ['incomeA', '90000', 90000, false],
      ['loans', [], [], false],
    ];
    for (const [key, saved, loaded, asked] of cases)
      for (const tracked of [true, false]) {
        const raw = t.finished({ [key]: saved });
        if (saved === drop) delete raw[key];
        if (!tracked) delete raw.setupRecord;
        const s = t.normalizeState(raw);
        expect(s[key]).toStrictEqual(loaded);
        expect(s.setupRecord).toStrictEqual(tracked ? { ...EMPTY, open: asked ? [key] : [] } : undefined);
        expect(Object.hasOwn(s, 'setupRecord')).toBe(tracked);
      }
  });

  it('a loan or a state that cannot be read is asked for again', async () => {
    const t = await setup();
    const loan = { name: 'Car', principal: 20000, balance: 9000, rate: 5, term: 5, extra: 0 };
    const open = (values) => t.normalizeState(t.finished(values)).setupRecord.open;
    expect(open({ loans: [loan] })).toStrictEqual([]);
    expect(open({ loans: [{ ...loan, balance: '9000' }] })).toStrictEqual([]);
    for (const row of ['x', null, { ...loan, balance: 'abc' }, { ...loan, principal: null }, { name: 'Car' }]) expect(open({ loans: [loan, row] })).toStrictEqual(['loans']);
    const place = t.us ? 'stateTax' : 'province';
    for (const code of ['abc', '', 5]) expect(open({ [place]: code })).toStrictEqual([place]);
    expect(open({ [place]: t.us ? 'tx' : 'bc' })).toStrictEqual([]);
  });

  it('a left-out amount that cannot be read is named again', async () => {
    const t = await setup();
    const skipped = (values, drop) => {
      const raw = t.finished(values);
      if (drop) delete raw[drop];
      return t.normalizeState(raw).setupRecord.skipped;
    };
    expect(skipped({})).toStrictEqual([]);
    for (const was of ['abc', null]) {
      expect(skipped({ pensionYearlyA: was })).toStrictEqual(['pension']);
      expect(skipped({ matchB: was })).toStrictEqual(['matchB']);
    }
    expect(skipped({}, 'pensionYearlyB')).toStrictEqual(['pension']);
    expect(skipped({ pensionCoverage: 'everyone' })).toStrictEqual(['pension']);
    expect(skipped({}, 'matchA')).toStrictEqual(['matchA']);
  });

  it("an age that cannot be read leaves the retirement age as typed", async () => {
    const t = await setup();
    for (const p of ['A', 'B'])
      for (const was of [undefined, null, 'abc']) {
        const s = t.normalizeState(t.finished({ ['retireAge' + p]: 40, ['age' + p]: was }));
        expect(s.setupRecord.open).toStrictEqual(['age' + p]);
        expect(s['age' + p]).toBe(18);
        expect(s['retireAge' + p]).toBe(40);
      }
    // An old plan keeps today's rule.
    const old = t.normalizeState({ ...t.defaults, ageA: 'abc', retireAgeA: 40 });
    expect([old.ageA, old.retireAgeA]).toStrictEqual([48, 48]);
  });

  it('still tells the caller what it repaired', async () => {
    const t = await setup();
    for (const tracked of [true, false]) {
      const raw = t.finished({ incomeA: 'abc' });
      if (!tracked) delete raw.setupRecord;
      const problems = [];
      t.normalizeState(raw, { problems });
      expect(problems).toStrictEqual([{ key: 'incomeA', was: 'abc', now: 100000 }]);
    }
  });

  it('a retirement age typed first survives a reload', async () => {
    const t = await setup();
    const s = t.freshPlan();
    s.retireAgeA = 40;
    t.answerKeys(s, ['retireAgeA']);
    const back = t.normalizeState(JSON.parse(JSON.stringify(s)), { save: true });
    expect(back.retireAgeA).toBe(40);
    expect(t.isOpenKey(back, 'retireAgeA')).toBe(false);
    expect(back).toStrictEqual(s);
  });
});

describe('the record moves no result', () => {
  it('the seed and the fingerprints are the same', async () => {
    const t = await setup();
    const { monteCarloSeed } = await t.w.load('shared/core/projection/simulate.js');
    const plain = t.normalizeState({ spending: 65000 });
    const prints = [(s) => monteCarloSeed(2026, 1000, s)];
    if (t.us) {
      const { planFingerprintJson, historyPlanFingerprint } = await t.w.load('us/core/cliff-plan/plan-fingerprint.js');
      prints.push(planFingerprintJson, historyPlanFingerprint);
    } else {
      const { drawPlanFingerprint, drawPlanIsFor, PLAN_GOALS } = await t.w.load('canada/core/withdrawals/draw-plan.js');
      for (const goal of PLAN_GOALS) prints.push((s) => drawPlanFingerprint(s, goal), (s) => drawPlanIsFor({ goal, madeFor: drawPlanFingerprint(plain, goal) }, s));
    }
    for (const setupRecord of [EMPTY, t.freshPlan().setupRecord]) for (const print of prints) expect(print({ ...plain, setupRecord })).toStrictEqual(print(plain));
  });

  it('every run is the same', async () => {
    const run = async (tracked) => {
      const t = await setup();
      const plain = t.normalizeState({ spending: 65000 });
      await t.w.setState(tracked ? { ...plain, setupRecord: { open: ['spending'], skipped: ['pension'], typical: ['healthcare'] } } : plain);
      const e = await engine(t.w);
      return [e.simulateRaw(), e.runHistoricalCyclesRaw(), e.runMonteCarlo(60)].map((x) => JSON.stringify(x));
    };
    const [a, b] = [await run(true), await run(false)];
    expect(a[0].length).toBeGreaterThan(1000);
    for (let i = 0; i < 3; i++) expect(a[i] === b[i]).toBe(true);
  });
});
