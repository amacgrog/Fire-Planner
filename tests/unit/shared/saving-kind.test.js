// How a yearly saving is set (a share of the limit, or the way people know it): old plans keep theirs, the new keys leave every seed and
// fingerprint alone until used, and the setup record asks one question for the two boxes.
import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const KEYS = { us: ['k401ModeA', 'k401ModeB', 'k401PayPctA', 'k401PayPctB', 'iraModeA', 'iraModeB', 'iraYearlyA', 'iraYearlyB'], canada: ['rrspModeA', 'rrspModeB', 'rrspPayPctA', 'rrspPayPctB'] };
const OWN = { us: { main: 'k401PctA', mode: 'k401ModeA', key: 'k401PayPctA' }, canada: { main: 'rrspPctA', mode: 'rrspModeA', key: 'rrspPayPctA' } };

describe('old plans', () => {
  it('keep the share of the limit, with the value they had', async () => {
    const w = await world();
    const { main, mode } = OWN[w.country];
    const s = await w.setState({ [main]: 37 });
    expect([s[main], s[mode]]).toStrictEqual([37, 'limit']);
    const bad = await w.setState({ [main]: 37, [mode]: 'nonsense' });
    expect([bad[main], bad[mode]]).toStrictEqual([37, 'limit']);
  });
  it('keep their Monte Carlo seed', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = { ...(await w.setState({})) };
    const before = structuredClone(s);
    for (const key of KEYS[w.country]) {
      expect(Object.hasOwn(before, key)).toBe(true);
      delete before[key];
    }
    expect(monteCarloSeed(2026, 1000, s)).toBe(monteCarloSeed(2026, 1000, before));
  });
  it('keep an applied plan fresh; one set the new way counts', async () => {
    const w = await world();
    const { mode, key } = OWN[w.country];
    const s = { ...(await w.setState({})) };
    const mod = await w.load(w.country === 'us' ? 'us/core/cliff-plan/plan-fingerprint.js' : 'canada/core/withdrawals/draw-plan.js');
    const print = w.country === 'us' ? (x) => mod.planFingerprintJson(x) : (x) => mod.drawPlanFingerprint(x, 'spend');
    const before = structuredClone(s);
    for (const k of KEYS[w.country]) delete before[k];
    expect(print(s)).toBe(print(before));
    expect(print({ ...s, [key]: 12 })).toBe(print(before)); // not in use
    expect(print({ ...s, [mode]: 'pay', [key]: 12 })).not.toBe(print(before));
    expect(print({ ...s, [mode]: 'pay', [key]: 12 })).not.toBe(print({ ...s, [mode]: 'pay', [key]: 13 }));
  });
});

describe('the setup record', () => {
  it('asks one question for the two boxes, answered by either', async () => {
    const w = await world();
    const { main, mode, key } = OWN[w.country];
    const rec = await w.load('shared/core/inputs/setup-record.js');
    const { defaults } = await w.load(`${w.country}/core/inputs/defaults.js`);
    const s = { ...structuredClone(defaults), setupRecord: { open: rec.allOpenKeys(), skipped: [], typical: [] } };
    expect([rec.isOpenKey(s, main), rec.isOpenKey(s, key), s.setupRecord.open.includes(key)]).toStrictEqual([true, true, false]);
    Object.assign(s, { [mode]: 'pay', [key]: 10 });
    rec.answerKeys(s, [key]);
    expect([rec.isOpenKey(s, main), rec.isOpenKey(s, key)]).toStrictEqual([false, false]);
    // "None" goes back to the share, at 0.
    rec.reopenKeys(s, [main]);
    expect(rec.answerNone(s, w.country === 'us' ? 'saving401kA' : 'savingRrspA')).toBe(true);
    expect([s[mode], s[main]]).toStrictEqual(['limit', 0]);
  });
  it('a stored plan whose percent of pay cannot be read asks again', async () => {
    const w = await world();
    const { main, mode, key } = OWN[w.country];
    const { reopenUnread } = await w.load('shared/core/inputs/setup-record.js');
    const read = (raw, problems = []) => {
      const s = { ...raw, setupRecord: { open: [], skipped: [], typical: [] }, [mode]: raw[mode] === 'pay' ? 'pay' : 'limit' };
      reopenUnread(s, raw, problems);
      return s.setupRecord.open.includes(main);
    };
    expect(read({ [main]: 50, [mode]: 'pay', [key]: 10 })).toBe(false);
    expect(read({ [main]: 50, [mode]: 'pay' })).toBe(true);
    expect(read({ [main]: 50, [mode]: 'pay', [key]: 'x' }, [{ key }])).toBe(true);
    expect(read({ [main]: 50, [mode]: 'payday', [key]: 10 })).toBe(true);
    expect(read({ [main]: 50 })).toBe(false);
  });
});

it('the line under the box', async () => {
  const w = await world();
  const { savingText } = await w.load('shared/core/format/saving-text.js');
  expect(savingText({ asked: 8500, amount: 8500, most: 24500 })).toBe('About $8,500 a year. The most allowed is $24,500.');
  expect(savingText({ asked: 34000, amount: 24500, most: 24500 })).toBe('That is about $34,000 a year. The most allowed is $24,500, so the plan uses that.');
  expect(savingText({ asked: 0, amount: 0, most: 24500 })).toBe('');
});
