// The year-dependent page text (src/shared/core/format/year-text.js)
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

it('tokens are filled, an unknown one stays', async () => {
  const w = await world();
  const { assignYearValues, yearText } = await w.load('shared/core/format/year-text.js');
  assignYearValues({ taxYear: '2027', stdJoint: '$33,200' });
  expect(yearText('[[stdJoint]] in [[taxYear]] ([[nope]])')).toBe('$33,200 in 2027 ([[nope]])');
  expect(yearText('no token')).toBe('no token');
  expect(yearText(undefined)).toBe(undefined);
});

it('the caption names the clock year, and the table year when they differ', async () => {
  const w = await world();
  const { dollarCaption, tableYearNote } = await w.load('shared/core/format/year-text.js');
  expect(dollarCaption('real', 2026, 2026)).toBe('Values shown in inflation-adjusted 2026 dollars.');
  expect(dollarCaption('real', 2026, 2027)).toBe("Values shown in inflation-adjusted 2027 dollars. Tax figures are 2026's: this version has none for 2027.");
  expect(dollarCaption('nominal', 2027, 2027)).toBe('Future nominal dollars; expenses rise with inflation each year.');
  expect(tableYearNote(2027, 2026)).toBe(" Tax figures are 2027's: this version has none for 2026.");
});
