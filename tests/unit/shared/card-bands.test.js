// The dashboard's columns (src/shared/ui/layout/card-bands.js): bands, stacks and a dragged edge
import { describe, expect, it } from 'vitest';
import { world } from '../helpers/world.js';

const load = async () => (await world()).load('shared/ui/layout/card-bands.js');
const card = (id, w, c, shown = true) => ({ id, w, c, shown });
const t = (c, s, ...ids) => ({ c, s, ids });

describe('buildBands', () => {
  it('one column: every card alone, in order', async () => {
    const { buildBands } = await load();
    expect(buildBands([card('a', 'half', 1), card('b')], 1)).toStrictEqual([{ id: 'a' }, { id: 'b' }]);
  });
  it('two columns: stacks by column, a full card ends the band', async () => {
    const { buildBands } = await load();
    expect(buildBands([card('a', 'half', 1), card('b', 'half', 0), card('c', 'half', 1), card('d'), card('e', 'half', 1)], 2)).toStrictEqual([
      { tracks: [t(0, 1, 'b'), t(1, 1, 'a', 'c')] },
      { id: 'd' },
      { tracks: [t(1, 1, 'e')] },
    ]);
  });
  it('without a column, cards fill the row in turn (a layout saved before there were columns)', async () => {
    const { buildBands } = await load();
    expect(buildBands([card('a', 'half'), card('b', 'half'), card('c', 'half')], 2)).toStrictEqual([{ tracks: [t(0, 1, 'a', 'c'), t(1, 1, 'b')] }]);
  });
  it('a card that is not displayed goes before the band and does not end it', async () => {
    const { buildBands } = await load();
    expect(buildBands([card('a', 'half', 0), card('x', undefined, undefined, false), card('b', 'half', 1)], 2)).toStrictEqual([{ id: 'x' }, { tracks: [t(0, 1, 'a'), t(1, 1, 'b')] }]);
    expect(buildBands([card('a', 'half', 0), card('x', undefined, undefined, false), card('b')], 2)).toStrictEqual([{ tracks: [t(0, 1, 'a')] }, { id: 'x' }, { id: 'b' }]);
  });
  it('three columns: two and one; a card across two stacks opens a new band', async () => {
    const { buildBands } = await load();
    expect(buildBands([card('a', 'wide', 0), card('b', 'half', 2), card('c', 'wide', 1)], 3)).toStrictEqual([{ tracks: [t(0, 2, 'a'), t(2, 1, 'b')] }, { tracks: [t(1, 2, 'c')] }]);
  });
  it('fewer columns than saved: two columns of two are full width, a column past the last moves in', async () => {
    const { buildBands } = await load();
    expect(buildBands([card('a', 'wide', 0), card('b', 'half', 2)], 2)).toStrictEqual([{ id: 'a' }, { tracks: [t(1, 1, 'b')] }]);
  });
});

describe('resizeTrack', () => {
  it('takes the stack along and the neighbour gives way', async () => {
    const { resizeTrack } = await load();
    const band = { tracks: [t(0, 1, 'a', 'b'), t(1, 2, 'c')] };
    expect(resizeTrack({ band, track: band.tracks[0] }, 0, 2, 3)).toStrictEqual([{ id: 'a', c: 0, s: 2 }, { id: 'b', c: 0, s: 2 }, { id: 'c', c: 2, s: 1 }]);
      });
  it('a neighbour covered whole joins the stack that is left', async () => {
    const { resizeTrack } = await load();
    const band = { tracks: [t(0, 1, 'a'), t(1, 1, 'b'), t(2, 1, 'c')] };
    expect(resizeTrack({ band, track: band.tracks[0] }, 0, 2, 3)).toStrictEqual([{ id: 'a', c: 0, s: 2 }, { id: 'b', c: 2, s: 1 }]);
    expect(resizeTrack({ band, track: band.tracks[2] }, 1, 2, 3)).toStrictEqual([{ id: 'c', c: 1, s: 2 }, { id: 'b', c: 0, s: 1 }]);
  });
  it('narrower leaves the neighbour as it is', async () => {
    const { resizeTrack } = await load();
    const band = { tracks: [t(0, 2, 'a'), t(2, 1, 'b')] };
    expect(resizeTrack({ band, track: band.tracks[0] }, 0, 1, 3)).toStrictEqual([{ id: 'a', c: 0, s: 1 }]);
  });
});
