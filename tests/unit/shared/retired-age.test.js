// Somebody already retired (2026-12-28): an edit of the retirement age is held to the age now at once, as a load holds it, so the plan
// reads the same before and after a reload. Before the fix 62 typed at 68 stayed 62 until the reload made it 68.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const fieldsOf = async (w) => (await w.load(w.country === 'us' ? 'us/ui/inputs/fields.js' : 'canada/core/inputs/fields.js')).FIELDS;

it('an edit of the retirement age stores what a reload gives, for both partners', async () => {
  const w = await world();
  const fields = await fieldsOf(w);
  for (const p of ['A', 'B'])
    for (const [age, typed, kept] of [[68, 62, 68], [72, 62, 72], [68, 69, 69], [50, 62, 62]]) {
      const s = { ...(await w.setState({ singlePerson: false, ageA: 40, ageB: 40, ['age' + p]: age })) };
      s['retireAge' + p] = typed;
      fields.find((f) => f.key === 'retireAge' + p).onInput(s);
      expect(s['retireAge' + p]).toBe(kept);
      expect((await w.setState({ ...s }))['retireAge' + p]).toBe(kept);
    }
});
it('the words for it', async () => {
  const w = await world();
  const { retiringText, retireShort, retireLine } = await w.load('shared/core/format/retire-text.js');
  const couple = (ageA, retireAgeA, ageB, retireAgeB) => ({ singlePerson: false, ageA, retireAgeA, ageB, retireAgeB });
  expect(retiringText({ ...couple(68, 68, 40, 60), singlePerson: true })).toBe('Retired now');
  expect(retiringText({ ...couple(50, 62, 40, 60), singlePerson: true })).toBe('Retiring at 62');
  expect(retiringText(couple(68, 68, 66, 66))).toBe('With both of you retired now');
  expect(retiringText(couple(68, 68, 55, 60))).toBe('With A retired now and B retiring at 60');
  expect(retireShort(couple(68, 68, 66, 66), (a) => `Retire ${a}`, (a, b) => `Retire ${a}/${b}`)).toBe('Retired now');
  expect(retireLine(couple(68, 68, 55, 60))).toBe('A retired now · B at 60');
  expect(retireLine(couple(50, 60, 66, 66))).toBe('A at 60 · B retired now');
  expect(retireLine(couple(50, 60, 50, 62))).toBe('Retire at 60 · 62');
});
