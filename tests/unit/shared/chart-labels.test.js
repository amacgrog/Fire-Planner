// The projection chart's words and label places (chart-labels.js): the plan's and the shifted lines' names, the retirement markers' sides and rows, the line-end labels' spread.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const LABELS = 'shared/core/format/chart-labels.js';

it('the plan line names the retirement ages', async () => {
  const w = await world();
  const { planLineLabel } = await w.load(LABELS);
  expect(planLineLabel({ singlePerson: false, retireAgeA: 55, retireAgeB: 58 })).toBe('Your plan (55 / 58)');
  expect(planLineLabel({ singlePerson: true, retireAgeA: 55, retireAgeB: 58 })).toBe('Your plan (55)');
});

it('a shifted line says the years it really moves', async () => {
  const w = await world();
  const { shiftLineLabel } = await w.load(LABELS);
  expect(shiftLineLabel(3, 'later', [3, 3])).toBe('3 years later');
  expect(shiftLineLabel(1, 'earlier', [1])).toBe('1 year earlier');
  expect(shiftLineLabel(3, 'later', [1, 1])).toBe('1 year later');
  expect(shiftLineLabel(3, 'later', [3, 1])).toBe('Up to 3 years later');
  expect(shiftLineLabel(3, 'earlier', [1.5])).toBe('Up to 3 years earlier');
  expect(shiftLineLabel(3, 'earlier', [0, 0])).toBe('No earlier date possible');
});

it('the comparison heading says which way the dates really move', async () => {
  const w = await world();
  const { shiftTitle } = await w.load(LABELS);
  expect(shiftTitle(3, [3, 3], [3, 3])).toBe('If you retired 3 years sooner or later');
  expect(shiftTitle(1, [1], [1])).toBe('If you retired 1 year sooner or later');
  expect(shiftTitle(3, [0, 0], [3, 3])).toBe('If you retired 3 years later');
  expect(shiftTitle(3, [1.5], [3])).toBe('If you retired up to 3 years sooner or later');
  expect(shiftTitle(3, [0], [0])).toBe('Total assets by age');
});

it('marker labels sit beside their own lines, clear of each other', async () => {
  const w = await world();
  const { placeMarkerLabels } = await w.load(LABELS);
  const plot = { left: 40, right: 340 };
  // Alone or far apart: at the right of each line, on the first row.
  expect(placeMarkerLabels([{ x: 100, width: 50 }], plot)).toStrictEqual([{ side: 'right', row: 0, left: 105 }]);
  expect(placeMarkerLabels([{ x: 100, width: 50 }, { x: 200, width: 50 }], plot)).toStrictEqual([
    { side: 'right', row: 0, left: 105 },
    { side: 'right', row: 0, left: 205 },
  ]);
  // Close together: one label on each outer side, whichever partner is first.
  expect(placeMarkerLabels([{ x: 150, width: 50 }, { x: 160, width: 50 }], plot)).toStrictEqual([
    { side: 'left', row: 0, left: 95 },
    { side: 'right', row: 0, left: 165 },
  ]);
  expect(placeMarkerLabels([{ x: 160, width: 50 }, { x: 150, width: 50 }], plot)).toStrictEqual([
    { side: 'right', row: 0, left: 165 },
    { side: 'left', row: 0, left: 95 },
  ]);
  // No room at the right edge: to the left.
  expect(placeMarkerLabels([{ x: 330, width: 50 }], plot)).toStrictEqual([{ side: 'left', row: 0, left: 275 }]);
});

it('close to an edge the marker labels take two rows and stay inside the plot', async () => {
  const w = await world();
  const { placeMarkerLabels } = await w.load(LABELS);
  for (const [a, b] of [[45, 60], [60, 45], [335, 325], [325, 335]]) {
    const got = placeMarkerLabels([{ x: a, width: 50 }, { x: b, width: 50 }], { left: 40, right: 340 });
    expect(got[0].row).not.toBe(got[1].row);
    for (const g of got) {
      expect(g.left).toBeGreaterThanOrEqual(40);
      expect(g.left + 50).toBeLessThanOrEqual(340);
    }
  }
});

it('three marker labels near each other are all placed, none over another', async () => {
  const w = await world();
  const { placeMarkerLabels } = await w.load(LABELS);
  const plot = { left: 40, right: 340 };
  const marks = (...xs) => xs.map((x) => ({ x, width: 50 }));
  // Far apart: each at the right of its line, on the first row.
  expect(placeMarkerLabels(marks(50, 150, 250), plot)).toStrictEqual([
    { side: 'right', row: 0, left: 55 },
    { side: 'right', row: 0, left: 155 },
    { side: 'right', row: 0, left: 255 },
  ]);
  // Close together: the first outward to the left; the middle one has no clear spot, so it crosses the third's line on the first
  // row and the third drops to the second.
  expect(placeMarkerLabels(marks(150, 160, 170), plot)).toStrictEqual([
    { side: 'left', row: 0, left: 95 },
    { side: 'right', row: 0, left: 165 },
    { side: 'right', row: 1, left: 175 },
  ]);
  // Against an edge only one side has room: three rows.
  for (const xs of [[45, 50, 55], [325, 330, 335]]) {
    const got = placeMarkerLabels(marks(...xs), plot);
    expect(got.map((g) => g.row).sort()).toStrictEqual([0, 1, 2]);
    for (const g of got) {
      expect(g.left).toBeGreaterThanOrEqual(40);
      expect(g.left + 50).toBeLessThanOrEqual(340);
    }
  }
});

it('line-end labels keep their gap and their order inside the plot', async () => {
  const w = await world();
  const { spreadLabels } = await w.load(LABELS);
  expect(spreadLabels([100, 50, 150], 16, 20, 300)).toStrictEqual([100, 50, 150]);
  expect(spreadLabels([100, 104, 102], 16, 20, 300)).toStrictEqual([100, 132, 116]);
  expect(spreadLabels([300, 300, 298], 16, 20, 300)).toStrictEqual([284, 300, 268]);
  expect(spreadLabels([5, 6], 16, 20, 300)).toStrictEqual([20, 36]);
});
