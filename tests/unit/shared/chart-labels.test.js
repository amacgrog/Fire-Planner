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

it('with one partner fixed, the other moves the full years either way', async () => {
  const w = await world();
  const { partnerShift } = await w.load(LABELS);
  const s = { singlePerson: false, ageA: 33, ageB: 34, retireAgeA: 40, retireAgeB: 40 };
  const a = partnerShift(s, 'A', 3);
  expect([a.earlyAges, a.lateAges]).toStrictEqual([[37, 40], [43, 40]]);
  expect(a.title).toBe('If only Partner A retired 3 years sooner or later');
  expect([a.earlyLabel, a.lateLabel]).toStrictEqual(['Partner A at 37 (3 years earlier)', 'Partner A at 43 (3 years later)']);
  expect(a.note).toBe("Only Partner A's date moves; Partner B's stays fixed at retirement age 40.");
  // Past the other partner's age, and the other partner picked.
  expect(partnerShift({ ...s, retireAgeA: 41 }, 'B', 3).lateAges).toStrictEqual([41, 43]);
  // The limits: today's age and 70; nobody is moved the wrong way.
  const cut = partnerShift({ ...s, retireAgeA: 34, retireAgeB: 69 }, 'A', 3);
  expect([cut.earlyAges, cut.earlyEnd]).toStrictEqual([[33, 69], '1 year earlier']);
  const old = partnerShift({ ...s, ageA: 72, retireAgeA: 72 }, 'A', 3);
  expect([old.earlyAges, old.lateAges, old.lateLabel]).toStrictEqual([[72, 40], [72, 40], 'Partner A: no later date possible']);
  // A part-year keeps its part.
  expect(partnerShift({ ...s, retireAgeA: 60.1 }, 'A', 3).earlyAges).toStrictEqual([57.1, 40]);
});

it('both together: the limits never move a date the wrong way, and a part-year moves whole years', async () => {
  const w = await world();
  const { shiftedAges, canShiftDates, shiftLineLabel } = await w.load(LABELS);
  const s = { singlePerson: true, ageA: 72, ageB: 50, retireAgeA: 72, retireAgeB: 55 };
  expect(shiftedAges(s, 'A', 3)).toStrictEqual({ early: 72, late: 72, movedEarlier: 0, movedLater: 0 });
  expect(canShiftDates(s)).toBe(false);
  expect(canShiftDates({ ...s, singlePerson: false })).toBe(true);
  expect(canShiftDates({ ...s, ageA: 69, retireAgeA: 69 })).toBe(true);
  for (const age of [61.1, 62.4, 63.9]) {
    const { movedEarlier, movedLater } = shiftedAges({ ...s, ageA: 50, retireAgeA: age }, 'A', 3);
    expect([shiftLineLabel(3, 'earlier', [movedEarlier]), shiftLineLabel(3, 'later', [movedLater])]).toStrictEqual(['3 years earlier', '3 years later']);
  }
});

it('a partner at the age limit does not move: the other is picked, and the note says so', async () => {
  const w = await world();
  const { movingPartner, togetherNote } = await w.load(LABELS);
  const s = { singlePerson: false, ageA: 72, ageB: 65, retireAgeA: 72, retireAgeB: 65 };
  expect(movingPartner(s, null)).toBe('B');
  expect(movingPartner(s, 'A')).toBe('A');
  expect(togetherNote(s, 3)).toBe("Only Partner B's date moves; the other partner has no other date possible.");
  const young = { ...s, ageA: 50, ageB: 50, retireAgeA: 60, retireAgeB: 60 };
  expect(togetherNote(young, 3)).toBe("Both partners' dates move together, by the same amount.");
  expect(togetherNote({ ...young, retireAgeB: 69 }, 3)).toBe("Both partners' dates move together, each as far as the age limits allow.");
});

it('the partner who moves: the one picked, the one still working, the first to retire by date', async () => {
  const w = await world();
  const { movingPartner } = await w.load(LABELS);
  const s = { singlePerson: false, ageA: 33, ageB: 34, retireAgeA: 40, retireAgeB: 40 };
  expect(movingPartner(s, null)).toBe('B');
  expect(movingPartner(s, 'A')).toBe('A');
  expect(movingPartner({ ...s, ageB: 33 }, null)).toBe('A');
  expect(movingPartner({ ...s, ageB: 40 }, null)).toBe('A');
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
