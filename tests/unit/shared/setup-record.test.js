// The setup record: which items a new plan's owner has not answered (setup-record.js and each country's setup-items.js).
import { describe, it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const LEFT_OUT = ['pension', 'matchA', 'matchB'];

// One world: the record's functions, and `start()`, the example's values with nothing answered.
async function setup() {
  const w = await world();
  const { defaults } = await w.load(`${w.country}/core/inputs/defaults.js`);
  const { SETUP_ITEMS } = await w.load(`${w.country}/core/inputs/setup-items.js`);
  const rec = await w.load('shared/core/inputs/setup-record.js');
  const start = () => ({ ...structuredClone(defaults), setupRecord: { open: rec.allOpenKeys(), skipped: [...LEFT_OUT], typical: [] } });
  const needed = (s) => rec.neededItems(s).map((i) => i.id);
  const leftOut = (s) => rec.leftOutItems(s).map((i) => i.id);
  // Writes the values, then answers their keys, as an edit does.
  const type = (s, values) => {
    Object.assign(s, values);
    rec.answerKeys(s, Object.keys(values));
  };
  const answered = (values = {}) => {
    const s = Object.assign(start(), values);
    rec.answerKeys(s, rec.allOpenKeys());
    return s;
  };
  return { ...rec, us: w.country === 'us', defaults, SETUP_ITEMS, start, needed, leftOut, type, answered };
}

describe('the setup record', () => {
  it('lists the items in the setup order', async () => {
    const t = await setup();
    const both = (...ids) => ids.flatMap((id) => [id + 'A', id + 'B']);
    const home = ['tenure', 'rent', 'homeValue', 'buyAge', 'mortgage', 'mortgagePrincipal', 'mortgageRate', 'mortgageYears', 'propertyTax', 'homeInsurance', 'maintenance', 'loans'];
    const first = ['household', ...both('age', 'retireAge', 'income'), 'spending', 'taxable', 'cash'];
    expect(t.SETUP_ITEMS.map((i) => i.id)).toStrictEqual(
      t.us
        ? [...first, ...both('trad401k', 'tradIra', 'roth401k', 'rothIra', 'saving401k', 'savingIra'), 'stateTax', ...home, ...both('ss'), 'healthcare', 'medicareYearly', 'medicalCare']
        : [...first, ...both('rrsp', 'tfsa', 'savingRrsp', 'savingTfsa'), 'province', ...home, ...both('cpp', 'oas'), 'healthcare'],
    );
    const keys = t.allOpenKeys();
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((k) => !Object.hasOwn(t.defaults, k))).toStrictEqual([]);
    expect(keys.filter((k) => /^(pension|match)/.test(k))).toStrictEqual([]);
    expect(keys.filter((k) => k.startsWith('catchup'))).toStrictEqual(t.us ? ['catchupPctA', 'catchupPctB'] : []);
  });

  it('an old plan needs nothing', async () => {
    const t = await setup();
    const s = structuredClone(t.defaults);
    const copy = structuredClone(s);
    expect(t.isTracked(s)).toBe(false);
    expect(t.isTracked(t.start())).toBe(true);
    expect(t.neededItems(s)).toStrictEqual([]);
    expect(t.leftOutItems(s)).toStrictEqual([]);
    expect(t.isReady(s)).toBe(true);
    s.catchupPctA = copy.catchupPctA = 70;
    t.answerKeys(s, ['spending', 'k401PctA', 'pensionCoverage']);
    expect(t.answerNone(s, 'cash')).toBe(false);
    expect(t.answerNone(s, 'pension')).toBe(false);
    expect(t.answerTypical(s, 'healthcare')).toBe(false);
    t.reopenKeys(s, ['spending']);
    expect(t.settleMovedAges(s, { retireAgeA: 40, retireAgeB: 40, ready: false })).toStrictEqual([]);
    expect(t.isOpenKey(s, 'spending')).toBe(false);
    expect(s).toStrictEqual(copy);
  });

  it('Partner B and the home wait for their questions', async () => {
    const t = await setup();
    const s = t.start();
    expect(t.needed(s).filter((id) => /B$/.test(id))).toStrictEqual([]);
    for (const id of ['rent', 'homeValue', 'buyAge', 'mortgage', 'mortgagePrincipal', 'propertyTax']) expect(t.needed(s)).not.toContain(id);
    t.type(s, { singlePerson: false });
    expect(t.needed(s)).toContain('ageB');
    t.type(s, { tenure: 'rent' });
    expect(t.needed(s)).toContain('rent');
    expect(t.needed(s)).not.toContain('propertyTax');
    t.type(s, { tenure: 'rentThenBuy' });
    for (const id of ['rent', 'homeValue', 'buyAge', 'propertyTax']) expect(t.needed(s)).toContain(id);
    expect(t.needed(s)).not.toContain('mortgage');
  });

  it('one item left holds the plan', async () => {
    const t = await setup();
    for (const singlePerson of [false, true])
      for (const tenure of ['own', 'rent', 'rentThenBuy']) {
        const s = t.answered({ singlePerson, tenure, mortgage: 100000, mortgagePrincipal: 200000 });
        expect(t.isReady(s)).toBe(true);
        const items = t.SETUP_ITEMS.filter((i) => i.applies(s, () => false));
        expect(items.length).toBeGreaterThan(15);
        for (const item of items) {
          t.reopenKeys(s, item.keys);
          expect(t.needed(s)).toStrictEqual([item.id]);
          expect(t.isReady(s)).toBe(false);
          t.answerKeys(s, item.keys);
          expect(t.isReady(s)).toBe(true);
        }
      }
  });

  it('a benefit needs its amount and its start age', async () => {
    const t = await setup();
    for (const [id, amount, age] of t.us ? [['ssA', 'ssMonthlyA', 'ssStartAgeA']] : [['cppA', 'cppMonthlyA', 'cppStartAgeA'], ['oasA', 'oasMonthlyA', 'oasStartAgeA']]) {
      const s = t.start();
      t.type(s, { [amount]: 2400 });
      expect(t.needed(s)).toContain(id);
      t.type(s, { [age]: 67 });
      expect(t.needed(s)).not.toContain(id);

      const none = t.start();
      const before = none[age];
      expect(t.answerNone(none, id)).toBe(true);
      expect(none[amount]).toBe(0);
      expect(none[age]).toBe(before);
      expect(t.isOpenKey(none, age)).toBe(true);
      expect(t.needed(none)).not.toContain(id);
      t.type(none, { [amount]: 2400 });
      expect(t.needed(none)).toContain(id);
      t.type(none, { [age]: 67 });
      expect(t.needed(none)).not.toContain(id);

      const zero = t.start();
      t.type(zero, { [amount]: 0 });
      expect(t.needed(zero)).not.toContain(id);

      const aged = t.start();
      t.type(aged, { [age]: 67 });
      expect(t.needed(aged)).toContain(id);
      t.answerNone(aged, id);
      expect(t.isOpenKey(aged, age)).toBe(false);
    }
  });

  it('the original mortgage is at least what is owed', async () => {
    const t = await setup();
    const s = t.start();
    t.type(s, { tenure: 'own', mortgage: 280000, mortgagePrincipal: 0 });
    expect(t.needed(s)).toContain('mortgagePrincipal');
    t.type(s, { mortgagePrincipal: 280000 });
    expect(t.needed(s)).not.toContain('mortgagePrincipal');
    t.type(s, { mortgage: 300000 });
    expect(t.needed(s)).toContain('mortgagePrincipal');
    expect(t.answerNone(s, 'mortgage')).toBe(true);
    for (const id of ['mortgage', 'mortgagePrincipal', 'mortgageRate', 'mortgageYears']) expect(t.needed(s)).not.toContain(id);
  });

  it('a change of plan asks again', async () => {
    const t = await setup();
    const s = t.start();
    s.singlePerson = true;
    s.tenure = 'rent';
    for (let i = 0; i < 100 && !t.isReady(s); i++) t.answerKeys(s, t.neededItems(s)[0].keys);
    expect(t.isReady(s)).toBe(true);
    t.type(s, { singlePerson: false });
    expect(t.needed(s)).toContain('ageB');
    expect(t.needed(s)).toContain('incomeB');
    expect(t.needed(s).filter((id) => !/B$/.test(id))).toStrictEqual([]);
    t.type(s, { singlePerson: true });
    expect(t.isReady(s)).toBe(true);
    t.type(s, { tenure: 'own' });
    expect(t.needed(s)).toStrictEqual(['homeValue', 'mortgage', 'mortgagePrincipal', 'mortgageRate', 'mortgageYears', 'propertyTax', 'homeInsurance', 'maintenance']);
  });

  it('None is refused where it makes no sense', async () => {
    const t = await setup();
    const s = t.start();
    const copy = structuredClone(s);
    for (const id of ['household', 'ageA', 'retireAgeA', 'spending', 'tenure', 'rent', 'homeValue', 'buyAge', 'mortgagePrincipal', 'mortgageRate', 'mortgageYears', 'nothing']) expect(t.answerNone(s, id)).toBe(false);
    expect(s).toStrictEqual(copy);
  });

  it('a loan answers once the projection can pay it', async () => {
    const t = await setup();
    const loan = { type: 'amortized', principal: 0, balance: 0, rate: 0, term: 0 };
    const card = { type: 'revolving', balance: 0 };
    const rows = [[loan, false], [{ ...loan, balance: 9000 }, false], [{ ...loan, term: 5 }, false], [{ ...loan, balance: 9000, term: 5 }, true], [card, false], [{ ...card, balance: 500 }, true],
      // One that starts in ten years borrows its principal.
      [{ ...loan, startAge: 50, balance: 9000, term: 5 }, false], [{ ...loan, startAge: 50, principal: 9000, term: 5 }, true]];
    for (const [row, done] of rows) {
      const s = t.start();
      t.type(s, { ageA: 40, loans: [{ ...row }] });
      expect([row, !t.needed(s).includes('loans')]).toStrictEqual([row, done]);
      t.type(s, { loans: [{ ...row }, { ...loan }] });
      expect(t.needed(s)).toContain('loans');
      t.type(s, { loans: [] });
      expect(t.needed(s)).not.toContain('loans');
    }
  });

  it('an answer elsewhere finishes a loan, or undoes it', async () => {
    const t = await setup();
    // A loan from age 45: at 60 it already runs (its balance is missing), at 40 it borrows its principal.
    const loan = { type: 'amortized', principal: 20000, balance: 0, rate: 0, term: 5, startAge: 45 };
    const s = t.start();
    t.type(s, { ageA: 60 });
    t.type(s, { loans: [{ ...loan }] });
    expect(t.needed(s)).toContain('loans');
    t.type(s, { ageA: 40 });
    expect(t.needed(s)).not.toContain('loans');
    t.type(s, { ageA: 60 });
    expect(t.needed(s)).toContain('loans');
  });

  it('a loan added to a finished plan does not take it back, on an unfinished one it does', async () => {
    const t = await setup();
    const blank = { type: 'amortized', principal: 0, balance: 0, rate: 0, term: 0 };
    const s = t.answered({ loans: [] });
    t.type(s, { loans: [{ ...blank }] });
    expect(t.isReady(s)).toBe(true);
    t.reopenKeys(s, ['spending']);
    t.type(s, { loans: [{ ...blank }] });
    expect(t.needed(s)).toStrictEqual(['spending', 'loans']);
  });

  it('None writes 0, and a new list for the loans', async () => {
    const t = await setup();
    const s = t.start();
    s.loans = [{ name: 'Car' }];
    expect(t.answerNone(s, 'loans')).toBe(true);
    expect(s.loans).toStrictEqual([]);
    s.loans.push({ name: 'Boat' });
    const other = t.start();
    t.answerNone(other, 'loans');
    expect(other.loans).toStrictEqual([]);
    expect(t.answerNone(s, 'cash')).toBe(true);
    expect(s.cash).toBe(0);
    expect(t.needed(s)).not.toContain('cash');
  });

  it('typical amounts', async () => {
    const t = await setup();
    const amounts = t.us ? [['healthcare', 32000, 16000], ['medicareYearly', 10000, 5000]] : [];
    for (const [id, couple, single] of amounts) {
      const item = t.SETUP_ITEMS.find((i) => i.id === id);
      const s = t.start();
      s[id] = 0;
      expect(t.typicalAmount(s, item)).toBe(null);
      expect(t.answerTypical(s, id)).toBe(false);
      expect(s[id]).toBe(0);
      t.type(s, { singlePerson: false });
      expect(t.typicalAmount(s, item)).toBe(couple);
      t.type(s, { singlePerson: true });
      expect(t.typicalAmount(s, item)).toBe(single);
      expect(t.answerTypical(s, id)).toBe(true);
      expect(s[id]).toBe(single);
      expect(t.needed(s)).not.toContain(id);
      expect(s.setupRecord.typical).toStrictEqual([id]);
      expect(t.answerTypical(s, id)).toBe(true);
      expect(s.setupRecord.typical).toStrictEqual([id]);
      t.answerKeys(s, [id]);
      expect(s.setupRecord.typical).toStrictEqual([]);
    }
    const s = t.answered();
    expect(t.answerTypical(s, 'spending')).toBe(false);
    expect(t.answerTypical(s, t.us ? 'medicalCare' : 'healthcare')).toBe(false);
    expect(t.typicalAmount(s, t.SETUP_ITEMS.find((i) => i.id === 'spending'))).toBe(null);
  });

  it('reopening keeps the table order, once each', async () => {
    const t = await setup();
    const s = t.answered();
    t.answerTypical(s, 'healthcare');
    expect(s.setupRecord.open).toStrictEqual([]);
    for (const k of t.allOpenKeys().reverse()) t.reopenKeys(s, [k, k, 'nothing']);
    expect(s.setupRecord.open).toStrictEqual(t.allOpenKeys());
    expect(s.setupRecord.typical).toStrictEqual([]);
  });

  it('health insurance before 65 (US), always asked (Canada)', async () => {
    const t = await setup();
    const asked = (values) => {
      const s = t.answered(values);
      t.reopenKeys(s, ['healthcare']);
      return t.needed(s).includes('healthcare');
    };
    expect(asked({ ageA: 66, ageB: 67 })).toBe(!t.us);
    expect(asked({ ageA: 65, ageB: 65 })).toBe(!t.us);
    expect(asked({ ageA: 66, ageB: 60 })).toBe(true);
    expect(asked({ singlePerson: true, ageA: 66, ageB: 43 })).toBe(!t.us);
    const s = t.answered({ ageA: 66, ageB: 67 });
    t.reopenKeys(s, ['healthcare', 'ageB']);
    expect(t.needed(s)).toStrictEqual(['ageB', 'healthcare']);
  });

  it('the catch-up share follows the 401(k) share (US)', async () => {
    const t = await setup();
    if (!t.us) return;
    const s = t.start();
    expect(t.isOpenKey(s, 'catchupPctA')).toBe(false);
    expect(t.isOpenKey(s, 'k401PctA')).toBe(true);
    t.type(s, { k401PctA: 10 });
    t.type(s, { k401PctA: 40 });
    expect(s.catchupPctA).toBe(40);
    expect(s.catchupPctB).toBe(100);
    t.type(s, { catchupPctA: 100 });
    t.type(s, { k401PctA: 20 });
    expect(s.catchupPctA).toBe(100);
    const both = t.start();
    t.type(both, { k401PctA: 50, catchupPctA: 100 });
    expect(both.catchupPctA).toBe(100);
    const none = t.start();
    t.answerNone(none, 'saving401kB');
    expect(none.k401PctB).toBe(0);
    expect(none.catchupPctB).toBe(0);
  });

  it('a moved retirement age is asked for again until the plan is ready', async () => {
    const t = await setup();
    const moved = (ready) => {
      const s = t.start();
      t.type(s, { retireAgeA: 40 });
      const before = { retireAgeA: s.retireAgeA, retireAgeB: s.retireAgeB, ready };
      Object.assign(s, { ageA: 66, retireAgeA: 66 });
      return [t.settleMovedAges(s, before), t.isOpenKey(s, 'retireAgeA')];
    };
    expect(moved(false)).toStrictEqual([['retireAgeA'], true]);
    expect(moved(true)).toStrictEqual([['retireAgeA'], false]);
    const open = t.start();
    open.retireAgeA = 66;
    expect(t.settleMovedAges(open, { retireAgeA: 40, retireAgeB: open.retireAgeB, ready: false })).toStrictEqual([]);
    const edited = t.start();
    t.type(edited, { retireAgeA: 60 });
    expect(t.settleMovedAges(edited, { ready: false })).toStrictEqual([]);
    expect(t.isOpenKey(edited, 'retireAgeA')).toBe(false);
  });

  it('left out: the employer match, per partner who works for wages', async () => {
    const t = await setup();
    const s = t.answered();
    expect(t.leftOut(s)).toStrictEqual(LEFT_OUT);
    t.type(s, { matchA: 4000 });
    expect(t.leftOut(s)).toStrictEqual(['pension', 'matchB']);
    expect(t.answerNone(s, 'matchB')).toBe(true);
    expect(s.matchB).toBe(0);
    expect(t.leftOut(s)).toStrictEqual(['pension']);
    expect(t.leftOut(t.answered({ singlePerson: true, incomeA: 0, incomeB: 100000 }))).toStrictEqual(['pension']);
    expect(t.leftOut(t.answered({ ageA: 55, retireAgeA: 55 }))).toStrictEqual(['pension', 'matchB']);
    expect(t.leftOut(t.answered({ incomeKindA: 'self' }))).toStrictEqual(['pension', 'matchB']);
  });

  it('left out: a pension comes off when the plan really counts one', async () => {
    const t = await setup();
    const named = (s) => t.leftOut(s).includes('pension');
    const s = t.answered();
    t.type(s, { pensionCoverage: 'a' });
    expect(named(s)).toBe(true);
    t.type(s, { pensionYearlyA: 20000 });
    expect(named(s)).toBe(false);
    const other = t.answered();
    t.type(other, { pensionYearlyA: 20000 });
    expect(named(other)).toBe(true);
    t.type(other, { pensionCoverage: 'a' });
    expect(named(other)).toBe(false);
    const both = t.answered();
    t.type(both, { pensionCoverage: 'both', pensionYearlyA: 20000 });
    expect(named(both)).toBe(true);
    t.type(both, { pensionYearlyB: 9000 });
    expect(named(both)).toBe(false);
    const no = t.answered();
    t.type(no, { pensionCoverage: 'none' });
    expect(named(no)).toBe(false);
    const single = t.answered({ singlePerson: true });
    t.type(single, { pensionYearlyA: 20000 });
    expect(named(single)).toBe(false);
    const none = t.answered({ pensionCoverage: 'a', pensionYearlyA: 20000 });
    expect(t.answerNone(none, 'pension')).toBe(true);
    expect(named(none)).toBe(false);
    expect([none.pensionCoverage, none.pensionYearlyA, none.pensionYearlyB]).toStrictEqual(['none', 0, 0]);
  });

  it('left out: a pension the plan stops counting is named again', async () => {
    const t = await setup();
    const named = (s) => t.leftOut(s).includes('pension');
    // One person with a pension becomes a couple: the coverage is still 'none', so the engine pays none of it.
    const grown = t.answered({ singlePerson: true });
    t.type(grown, { pensionYearlyA: 20000 });
    expect(named(grown)).toBe(false);
    t.type(grown, { singlePerson: false });
    expect(named(grown)).toBe(true);
    expect(grown.setupRecord.skipped).toStrictEqual(LEFT_OUT);
    t.type(grown, { singlePerson: true });
    expect(named(grown)).toBe(false);
    // "None" from one person says nothing about the partner who joins.
    const alone = t.answered({ singlePerson: true });
    t.answerNone(alone, 'pension');
    t.type(alone, { singlePerson: false });
    expect(named(alone)).toBe(true);
    t.answerNone(alone, 'pension');
    t.type(alone, { spending: 50000 });
    expect(named(alone)).toBe(false);
    // The same values, in any order, end the same way.
    const wider = t.answered();
    t.type(wider, { pensionCoverage: 'a' });
    t.type(wider, { pensionYearlyA: 20000 });
    t.type(wider, { pensionCoverage: 'both' });
    expect(named(wider)).toBe(true);
    t.type(wider, { pensionYearlyB: 9000 });
    expect(named(wider)).toBe(false);
    // "None", then a coverage with no amount, or an amount the coverage ignores.
    const none = t.answered();
    t.answerNone(none, 'pension');
    t.type(none, { pensionCoverage: 'a' });
    expect(named(none)).toBe(true);
    const ignored = t.answered();
    t.answerNone(ignored, 'pension');
    t.type(ignored, { pensionYearlyB: 9000 });
    expect(named(ignored)).toBe(true);
    // A 0 typed after "None" takes nothing back.
    const zero = t.answered();
    t.answerNone(zero, 'pension');
    t.type(zero, { pensionYearlyB: 0 });
    expect(named(zero)).toBe(false);
  });

  it('names only the partner whose pension nobody answered for, and None for them keeps the other', async () => {
    const t = await setup();
    const s = t.answered({ singlePerson: false, pensionCoverage: 'a', pensionYearlyA: 9000, pensionYearlyB: 0 });
    s.setupRecord.skipped = ['pension'];
    const pension = t.leftOutItems(s).find((i) => i.id === 'pension');
    expect(t.pensionLeftOutFor(s)).toBe('B');
    expect(t.itemName(s, pension)).toBe("Partner B's pension");
    expect(t.pensionLeftOutFor({ ...s, pensionCoverage: 'none' })).toBe(null);
    expect(t.pensionLeftOutFor({ ...s, singlePerson: true })).toBe(null);
    expect(t.pensionLeftOutFor({ ...s, pensionCoverage: 'both', pensionYearlyB: 5000 })).toBe(null);
    expect(t.pensionLeftOutFor({ ...s, pensionCoverage: 'both', pensionYearlyA: 0, pensionYearlyB: 5000 })).toBe('A');
    t.answerNone(s, 'pension');
    expect([s.pensionCoverage, s.pensionYearlyA, t.leftOut(s).includes('pension')]).toStrictEqual(['a', 9000, false]);
    // An old plan has no record: nothing is left out.
    const { setupRecord, ...old } = s;
    expect(t.pensionLeftOutFor(old)).toBe(null);
  });

  it('nobody without pay is asked for a retirement age or yearly saving, until pay is given', async () => {
    const t = await setup();
    const saving = t.us ? ['saving401k', 'savingIra'] : ['savingRrsp', 'savingTfsa'];
    const asked = (s, p) => ['retireAge', ...saving].map((id) => t.needed(s).includes(id + p));
    const s = t.start();
    t.type(s, { singlePerson: false, ageA: 40, ageB: 38, incomeA: 85000 });
    expect([asked(s, 'A'), asked(s, 'B')]).toStrictEqual([[true, true, true], [true, true, true]]);
    t.type(s, { incomeB: 0 });
    expect([asked(s, 'A'), asked(s, 'B')]).toStrictEqual([[true, true, true], [false, false, false]]);
    // No paid work: the age now, which follows an age corrected later; the other partner's stays.
    expect([s.retireAgeA, s.retireAgeB]).toStrictEqual([t.defaults.retireAgeA, 38]);
    t.type(s, { ageB: 36 });
    expect(s.retireAgeB).toBe(36);
    // Pay brings the questions back, and the resting age.
    t.type(s, { incomeB: 30000 });
    expect(asked(s, 'B')).toStrictEqual([true, true, true]);
    expect(s.retireAgeB).toBe(t.defaults.retireAgeB);
    // An answer given stands, with and without pay.
    t.type(s, { retireAgeB: 62 });
    t.type(s, { incomeB: 0 });
    expect(s.retireAgeB).toBe(62);
    expect(t.isOpenKey(s, 'retireAgeB')).toBe(false);
  });

  it('a job that starts later is pay too; no pay and a single person\'s other partner are not', async () => {
    const t = await setup();
    const s = t.start();
    const change = (owner, more = {}) => [{ owner, startAge: 45, endAge: 55, amount: 30000, unemployed: false, ...more }];
    t.type(s, { singlePerson: false, ageA: 40, ageB: 38, incomeA: 0, incomeB: 0 });
    const asks = () => ['A', 'B'].map((p) => t.needed(s).includes('retireAge' + p));
    expect(asks()).toStrictEqual([false, false]);
    t.type(s, { incomeChanges: change('B') });
    expect(asks()).toStrictEqual([false, true]);
    t.type(s, { incomeChanges: change('B', { unemployed: true, amount: 0 }) });
    expect(asks()).toStrictEqual([false, false]);
    // A second job; rent is not one.
    const job = (kind) => [{ name: 'Job', owner: 'B', kind, amount: 30000, startAge: 38, endAge: 50, taxablePct: 100 }];
    t.type(s, { incomeChanges: [], incomeSources: job('wages') });
    expect(asks()).toStrictEqual([false, true]);
    t.type(s, { incomeSources: job('other') });
    expect(asks()).toStrictEqual([false, false]);
    // One person: every row is theirs, as the engine reads it.
    t.type(s, { singlePerson: true, incomeChanges: change('B') });
    expect(asks()).toStrictEqual([true, false]);
  });

  it('a plan saved without pay and without a retirement age rests at the age now when it is loaded', async () => {
    const t = await setup();
    const s = t.answered({ singlePerson: true, ageA: 40, incomeA: 0, retireAgeA: 55 });
    t.reopenKeys(s, ['retireAgeA']);
    s.retireAgeA = 55;
    t.reopenUnread(s, structuredClone(s), []);
    expect([s.retireAgeA, t.isReady(s)]).toStrictEqual([40, true]);
    // answered: as saved
    const said = t.answered({ singlePerson: true, ageA: 40, incomeA: 0, retireAgeA: 55 });
    t.reopenUnread(said, structuredClone(said), []);
    expect(said.retireAgeA).toBe(55);
  });
});
