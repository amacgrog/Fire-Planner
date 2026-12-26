// The dashboard's columns: how an ordered list of result cards becomes bands of side-by-side column stacks (pure, no DOM)

  // The space between columns and stacks (.content's --gap above 820 px), in px.
  export const GAP = 22;
  // A card's width: 'full', 'half' (one column) or 'wide' (two columns; full width while there are only two). 'half' is the
  // name saved before there were three columns.
  export function spanOf(w, cols) {
    const s = w === 'half' ? 1 : w === 'wide' ? 2 : cols;
    return Math.min(s, cols);
  }
  export function widthOf(span, cols) {
    return span >= cols ? 'full' : span === 2 ? 'wide' : 'half';
  }
  // items: [{ id, w, c, shown }] in page order (`c`, the first column, may be missing); cols: 1 to 3. Returns, in page order,
  // { id } for a card that stands alone at full width and { tracks: [{ c, s, ids }] } for a band: tracks sorted by column, each
  // a stack of cards, so a short card leaves no hole beside a tall one. A narrow card joins the open band when its columns are
  // exactly one of the band's tracks or meet none of them; otherwise it opens a new band. A full card closes the band. A card
  // that is not displayed takes no part: the band goes on past it, and it is put before the band, or after it when no card
  // of the band follows. With no `c` a card takes the columns
  // right after the previous card of the band, or the first ones.
  export function buildBands(items, cols) {
    const out = [];
    let band = null,
      next = 0,
      passed = [];
    // The cards not displayed since the band's last card: before the band when it goes on, else where they are.
    const settle = (goesOn) => {
      out.splice(goesOn ? out.indexOf(band) : out.length, 0, ...passed);
      passed = [];
    };
    for (const it of items) {
      if (!it.shown) {
        passed.push({ id: it.id });
        continue;
      }
      const s = spanOf(it.w, cols);
      if (s >= cols) {
        settle(false);
        band = null;
        out.push({ id: it.id });
        continue;
      }
      const c = Number.isInteger(it.c) ? Math.min(it.c, cols - s) : band !== null && next + s <= cols ? next : 0;
      let track = band?.tracks.find((t) => t.c === c && t.s === s);
      if (!track) {
        if (band === null || band.tracks.some((t) => c < t.c + t.s && t.c < c + s)) {
          settle(false);
          out.push((band = { tracks: [] }));
        }
        track = { c, s, ids: [] };
        band.tracks.push(track);
        band.tracks.sort((a, b) => a.c - b.c);
      }
      settle(true);
      track.ids.push(it.id);
      next = c + s;
    }
    settle(false);
    return out;
  }
  // The band and track a card is in, or null for a card at full width.
  export function trackOf(plan, id) {
    for (const band of plan) {
      const track = band.tracks?.find((t) => t.ids.includes(id));
      if (track) return { band, track };
    }
    return null;
  }
  // The new places after a card in a track takes the columns [c, c + s) of `cols` (s < cols): every card of its track goes with
  // it, and a track it now covers gives those columns up. One covered whole goes to the columns left beside it, where its cards
  // join the stack there. Returns [{ id, c, s }], the cards whose place changes.
  export function resizeTrack({ band, track }, c, s, cols) {
    const out = track.ids.map((id) => ({ id, c, s })),
      end = c + s;
    for (const t of band.tracks) {
      const tEnd = t.c + t.s;
      if (t === track || c >= tEnd || t.c >= end) continue;
      let from = t.c > track.c ? end : t.c,
        to = t.c > track.c ? tEnd : c;
      if (to <= from) [from, to] = end < cols ? [end, cols] : [0, c];
      for (const id of t.ids) out.push({ id, c: from, s: to - from });
    }
    return out;
  }
