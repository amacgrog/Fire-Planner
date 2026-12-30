// The historical backtest in words: the rounded-down success percent, the count of starting years that ran out, the history line, and whether the money ran out in a working year.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const TEXT = 'shared/core/format/history-text.js';

it('successPercent rounds down and never reads 100 after a failure', async () => {
  const w = await world();
  const { successPercent } = await w.load(TEXT);
  const T = [[1, 100], [0.995, 99], [0.8, 80], [0.796, 79], [0.79, 79], [0.29, 29], [0, 0], [55 / 70, 78], [56 / 70, 80]];
  for (const [rate, want] of T) expect(successPercent(rate)).toBe(want);
});

it('failedYearsText gives the exact count', async () => {
  const w = await world();
  const { failedYearsText } = await w.load(TEXT);
  expect(failedYearsText(1, 70)).toBe('1 of the 70 historical starting years with a full record');
  expect(failedYearsText(22, 70)).toBe('22 of the 70 historical starting years with a full record');
  expect(failedYearsText(70, 70)).toBe('every one of the 70 historical starting years with a full record');
});

it('historyLine: all of them, or the percent rounded down', async () => {
  const w = await world();
  const { historyLine } = await w.load(TEXT);
  expect(historyLine({ failed: 0, total: 41, span: '1928–1968', word: 'comfortable', returnRate: 7 }))
    .toStrictEqual({ text: 'Held up in all 41 past starting years (1928–1968)', link: 'see them on the chart' });
  // 40 of 41 is 97.56%
  expect(historyLine({ failed: 1, total: 41, span: '1928–1968', word: 'comfortable', returnRate: 7 }))
    .toStrictEqual({ text: 'Held up in 97% of 41 past starting years (1928–1968)', link: 'see the bad ones' });
  expect(historyLine({ failed: 14, total: 39, span: '1928–1966', word: 'tight', returnRate: 7, onHome: true }).text)
    .toBe('Held up in 64% of 39 past starting years (1928–1966), counting your home');
  expect(historyLine({ failed: 41, total: 41, span: '1928–1968', word: 'short', returnRate: 7 }))
    .toStrictEqual({ text: 'Held up in 0% of 41 past starting years (1928–1968)', link: 'see the bad ones' });
});

it('historyLine: a Short plan that held up in half or more says why the two differ', async () => {
  const w = await world();
  const { historyLine, shortButHeldUp } = await w.load(TEXT);
  expect(historyLine({ failed: 0, total: 32, span: '1928–1959', word: 'short', returnRate: 6.5 }).text)
    .toBe('Held up in all 32 past starting years (1928–1959). These runs use what markets actually returned, not the 6.5% this plan assumes.');
  expect(historyLine({ failed: 7, total: 32, span: '1928–1959', word: 'short', returnRate: 7 }).text)
    .toBe('Held up in 78% of 32 past starting years (1928–1959). These runs use what markets actually returned, not the 7% this plan assumes.');
  expect(historyLine({ failed: 21, total: 40, span: '1928–1967', word: 'short', returnRate: 7 }).text)
    .toBe('Held up in 47% of 40 past starting years (1928–1967)');
  expect(historyLine({ failed: 8, total: 40, span: '1928–1967', word: 'short', returnRate: 7 }))
    .toStrictEqual({ text: 'Held up in 80% of 40 past starting years (1928–1967). These runs use what markets actually returned, not the 7% this plan assumes.', link: 'see the bad ones' });
  expect(historyLine({ failed: 8, total: 40, span: '1928–1967', word: 'tight', returnRate: 7 }).text)
    .toBe('Held up in 80% of 40 past starting years (1928–1967)');
  expect(shortButHeldUp('short', 0.5)).toBe(true);
  expect(shortButHeldUp('short', 0.49)).toBe(false);
  expect(shortButHeldUp('tight', 1)).toBe(false);
});

it('stillWorkingAt reads the row of that age', async () => {
  const w = await world();
  const { stillWorkingAt } = await w.load(TEXT);
  expect(stillWorkingAt([{ age: 50, working: true }], 50)).toBe(true);
  expect(stillWorkingAt([{ age: 60, working: false }], 60)).toBe(false);
  expect(stillWorkingAt([{ age: 59, working: true }, { age: 60, working: false }], 60)).toBe(false);
  expect(stillWorkingAt([{ age: 50, working: true }], null)).toBe(false); // nothing runs out
});
