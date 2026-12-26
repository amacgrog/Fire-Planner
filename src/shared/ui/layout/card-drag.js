// Moving and resizing the result cards with the mouse: the header grip, the edges, and the grip's arrow keys

import { CHART_H, canMoveCard, cardEntries, cardPlan, cardPrefs, columnsNow, dragColumns, dropCard, isCardDisplayed, moveCard, moveCardSideways, returnToShelf, setCardSize, setCardSpan, shelfRun } from './card-layout.js';
import { isPhone } from './phone-only.js';
import { GAP, trackOf } from './card-bands.js';

  // Above 820 px only (the CSS shows the grip and the edges there, on hover or focus). Nothing on the page moves during a drag:
  // a mark shows where the card would go, and the drop calls one card-layout.js setter. Esc, a lost pointer or a drop where
  // there is no place leaves everything as it was. A layout choice, not the plan: no undo entry.
  // The drag under way: { stop } (one at a time), the mark and the live line for screen readers, made by wireCardDrag().
  let drag = null,
    mark = null,
    chip = null,
    status = null;

  function content() {
    return document.querySelector('.content');
  }
  // The left edge and width of the columns [c, c + s) of `cols`, in window coordinates.
  function columnBox(c, s, cols) {
    const r = content().getBoundingClientRect(),
      unit = (r.width - GAP * (cols - 1)) / cols;
    return { left: r.left + c * (unit + GAP), width: s * unit + (s - 1) * GAP };
  }
  // The column under x (0 to cols - 1).
  function columnAt(x, cols) {
    const r = content().getBoundingClientRect();
    return Math.max(0, Math.min(cols - 1, Math.floor(((x - r.left) / r.width) * cols)));
  }
  // The columns a card has now, among `cols`.
  function placeOf(id, cols) {
    const at = columnsNow() > 1 ? trackOf(cardPlan(), id) : null;
    return at ? { c: at.track.c, s: at.track.s } : { c: 0, s: cols };
  }
  function showMark(box, line = false) {
    mark.hidden = false;
    mark.classList.toggle('is-line', line);
    for (const k of ['left', 'top', 'width', 'height']) mark.style[k] = `${box[k]}px`;
  }

  // Under the last note (the moves, the goals, ...) when `id` is More results joined to the figures: the CSS shows those notes
  // below it, and a card dropped at any side of it goes under them. Null for any other card, or with no note.
  function notesBelow(id) {
    if (getComputedStyle(document.getElementById(id)).order !== '-2') return null;
    const notes = [...content().children].filter((el) => el.getClientRects().length && getComputedStyle(el).order === '-1');
    return notes.length ? Math.max(...notes.map((el) => el.getBoundingClientRect().bottom)) : null;
  }

  // Where a card dropped at (x, y) would go: { plan, box, line }, `plan` for dropCard() or { shelf: true }, or null. On a card
  // at full width, its left and right thirds put the two side by side; elsewhere the nearer of its top and bottom edge. On
  // a stacked card, above or below it in that stack. In an empty column beside a band, a place of one column there.
  function findDrop(id, x, y) {
    const cols = dragColumns(),
      own = placeOf(id, cols),
      isShelf = cardEntries().find((e) => e.id === id).shelf;
    const targets = cardEntries()
      .filter((e) => e.id !== id && isCardDisplayed(e.id) && !e.el.parentElement.classList.contains('tool-shelf'))
      .map((e) => ({ id: e.id, r: e.el.getBoundingClientRect(), at: columnsNow() > 1 ? trackOf(cardPlan(), e.id)?.track ?? null : null }));
    for (const el of content().querySelectorAll(':scope > .tool-shelf')) {
      const first = [...el.children].find((k) => k.id !== id);
      if (first && el.getClientRects().length) targets.push({ id: first.id, r: el.getBoundingClientRect(), at: null, shelf: true });
    }
    const pointed = columnAt(x, cols),
      across = (t) => x >= t.r.left - GAP / 2 && x <= t.r.right + GAP / 2;
    // The columns of the card dropped above or below `t`, not in a stack: its own width, under the pointer when it is narrow.
    const keep = () => (own.s >= cols ? { c: 0, s: cols } : { c: Math.min(pointed, cols - own.s), s: own.s });
    // The line where it goes: at the target's edge, or, for a tool on the shelf, at that of the shelf with its open tools.
    const edge = (t, after, span) => {
      const group = targets.filter((k) => k === t || shelfRun(t.id).includes(k.id)).map((k) => k.r);
      const top = after ? Math.max(...group.map((r) => r.bottom)) + GAP / 2 : Math.min(...group.map((r) => r.top)) - GAP / 2;
      const low = notesBelow(t.id);
      return { plan: { target: t.id, after, ...span }, box: { ...columnBox(span.c, span.s, cols), top: (low === null ? top : low + GAP / 2) - 2, height: 4 }, line: true };
    };

    const over = targets.find((t) => across(t) && y >= t.r.top && y <= t.r.bottom);
    if (over) {
      if (over.shelf && isShelf) return { plan: { shelf: true }, box: { left: over.r.left, top: over.r.top, width: over.r.width, height: over.r.height } };
      if (over.at) return edge(over, y > (over.r.top + over.r.bottom) / 2, { c: over.at.c, s: over.at.s });
      const part = (x - over.r.left) / over.r.width;
      if (!over.shelf && cols > 1 && (part < 1 / 3 || part > 2 / 3)) {
        const right = part > 0.5,
          mine = { c: right ? cols - 1 : 0, s: 1 },
          low = notesBelow(over.id);
        return {
          plan: { target: over.id, after: right, ...mine, split: { c: right ? 0 : 1, s: cols - 1 } },
          box: { ...columnBox(mine.c, 1, cols), top: low === null ? over.r.top : low + GAP, height: over.r.height },
        };
      }
      return edge(over, y > (over.r.top + over.r.bottom) / 2, keep());
    }
    // Between cards, or in the empty part of a column: after the lowest card above the pointer in this column.
    const above = targets.filter((t) => across(t) && t.r.bottom < y).sort((a, b) => b.r.bottom - a.r.bottom)[0];
    const bandEl = [...content().querySelectorAll(':scope > .card-band')].find((el) => { const r = el.getBoundingClientRect(); return y >= r.top && y <= r.bottom; });
    if (bandEl && cols > 1) {
      const r = bandEl.getBoundingClientRect(),
        ids = [...bandEl.querySelectorAll('.result-card')].map((el) => el.id),
        stacked = above && ids.includes(above.id) ? above : null;
      const span = stacked ? { c: stacked.at.c, s: stacked.at.s } : pointed >= own.c && pointed < own.c + own.s && ids.includes(id) ? own : { c: pointed, s: 1 };
      const top = stacked ? stacked.r.bottom + GAP : r.top;
      // In an empty column the target is a card of this band, never one before it (whose band could take the card in), and one
      // that is pinned, or not, as the dragged card is where there is a choice.
      const others = ids.filter((k) => k !== id),
        isPinned = (k) => cardPrefs.pinned.includes(k);
      const target = stacked?.id ?? others.find((k) => isPinned(k) === isPinned(id)) ?? others[0] ?? id;
      return { plan: { target, after: true, ...span }, box: { ...columnBox(span.c, span.s, cols), top, height: Math.max(40, r.bottom - top) } };
    }
    if (above) return edge(above, true, keep());
    const below = targets.filter((t) => across(t) && t.r.top > y).sort((a, b) => a.r.top - b.r.top)[0];
    return below ? edge(below, false, keep()) : null;
  }

  // Follows the pointer from a press on `handle` until it is let go: move(x, y) on each move (and while the page scrolls under a
  // pointer held near the window's top or bottom), drop() at the end, clear() in every case.
  function follow(ev, handle, { move, drop, clear, scroll = false }) {
    if (ev.button !== 0 || drag || isPhone()) return;
    ev.preventDefault();
    handle.focus?.({ preventScroll: true });
    let x = ev.clientX,
      y = ev.clientY,
      moving = false,
      frame = 0;
    const x0 = x,
      y0 = y;
    const tick = () => {
      frame = 0;
      if (!moving) return;
      const bar = document.getElementById('planStatusBar')?.getBoundingClientRect().bottom ?? 0,
        top = Math.max(bar, 80) + 40,
        low = window.innerHeight - 60;
      const by = !scroll ? 0 : y < top ? -Math.min(18, (top - y) / 4) : y > low ? Math.min(18, (y - low) / 3) : 0;
      if (by) window.scrollBy(0, by);
      move(x, y);
      if (by) frame = requestAnimationFrame(tick);
    };
    const onMove = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      x = e.clientX;
      y = e.clientY;
      if (!moving && Math.hypot(x - x0, y - y0) < 5) return;
      if (!moving) document.documentElement.classList.add('card-dragging');
      moving = true;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const stop = (done) => {
      if (!drag) return;
      drag = null;
      if (frame) cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onCancel);
      handle.removeEventListener('lostpointercapture', onCancel);
      document.removeEventListener('keydown', onKey, true);
      if (done && moving) move(x, y);
      document.documentElement.classList.remove('card-dragging');
      mark.hidden = chip.hidden = true;
      clear?.();
      if (done && moving) drop();
    };
    const onUp = () => stop(true),
      onCancel = () => stop(false),
      onKey = (e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        stop(false);
      };
    handle.setPointerCapture(ev.pointerId);
    drag = { stop };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onCancel);
    handle.addEventListener('lostpointercapture', onCancel);
    document.addEventListener('keydown', onKey, true);
  }

  function startMove(ev, e, grip) {
    let found = null;
    follow(ev, grip, {
      scroll: true,
      move(x, y) {
        e.el.classList.add('is-dragged');
        chip.hidden = false;
        chip.textContent = e.title;
        chip.style.left = `${x + 14}px`;
        chip.style.top = `${y + 12}px`;
        found = findDrop(e.id, x, y);
        if (found) showMark(found.box, found.line);
        else mark.hidden = true;
      },
      clear: () => e.el.classList.remove('is-dragged'),
      drop() {
        if (!found) return;
        if (found.plan.shelf) {
          returnToShelf(e.id);
          if (e.el.open) e.el.open = false;
        } else dropCard(e.id, found.plan);
        status.textContent = `${e.title} moved`;
        e.el.scrollIntoView({ block: 'nearest' });
      },
    });
  }
  // The left or right edge: the nearest column line, at least one column wide.
  function startWidth(ev, e, handle, side) {
    const cols = dragColumns();
    if (cols < 2 || ev.pointerType === 'touch') return;
    let next = null;
    follow(ev, handle, {
      move(x) {
        const now = placeOf(e.id, cols),
          r = content().getBoundingClientRect(),
          line = Math.round(((x - r.left) / r.width) * cols);
        const from = side < 0 ? Math.max(0, Math.min(now.c + now.s - 1, line)) : now.c,
          to = side < 0 ? now.c + now.s : Math.max(now.c + 1, Math.min(cols, line));
        next = { c: from, s: to - from };
        const box = e.el.getBoundingClientRect();
        showMark({ ...columnBox(next.c, next.s, cols), top: box.top, height: box.height });
      },
      drop() {
        if (!setCardSpan(e.id, next.c, next.s)) return;
        status.textContent = next.s >= cols ? `${e.title}: full width` : `${e.title}: ${next.s} of ${cols} columns`;
        e.el.scrollIntoView({ block: 'nearest' });
      },
    });
  }
  // A chart card's bottom edge: the chart's height follows the pointer (its canvas stretches) and is drawn anew at the end.
  function startHeight(ev, e, handle) {
    if (ev.pointerType === 'touch') return;
    const wrap = e.el.querySelector('.chart-wrap'),
      // The pointer's distance below the chart's bottom: the height is read from the chart's top on the screen, so a scroll
      // during the drag cannot add to it.
      below = ev.clientY - wrap.getBoundingClientRect().bottom;
    let h = 0;
    follow(ev, handle, {
      scroll: true,
      move(x, y) {
        h = Math.min(CHART_H.max, Math.max(CHART_H.min, Math.round(y - below - wrap.getBoundingClientRect().top)));
        wrap.style.height = `${h}px`;
      },
      clear: () => (wrap.style.height = ''),
      drop() {
        setCardSize(e.id, { h });
        status.textContent = `${e.title}: ${h} pixels high`;
      },
    });
  }

  function gripIcon() {
    const ns = 'http://www.w3.org/2000/svg',
      svg = document.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '16', height: '16', fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
    for (const cx of [9, 15]) {
      for (const cy of [6, 12, 18]) {
        const dot = document.createElementNS(ns, 'circle');
        for (const [k, v] of Object.entries({ cx, cy, r: 1.7 })) dot.setAttribute(k, v);
        svg.append(dot);
      }
    }
    return svg;
  }
  function edgeHandle(cls, title) {
    const el = document.createElement('div');
    el.className = `card-edge ${cls}`;
    el.title = title;
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  // Start-up, after wireCardLayout() (the grip goes beside its header pins): each card's grip and edges, the mark, the chip that
  // follows the pointer and the live line.
  export function wireCardDrag() {
    const div = (cls) => {
      const el = document.createElement('div');
      el.className = cls;
      return el;
    };
    mark = div('card-drop-mark');
    chip = div('card-drag-chip');
    status = div('layout-status');
    status.setAttribute('aria-live', 'polite');
    mark.hidden = chip.hidden = true;
    document.body.append(mark, chip, status);
    for (const e of cardEntries()) {
      const pin = e.el.querySelector('.card-pin');
      if (pin) {
        const grip = document.createElement('button');
        grip.type = 'button';
        grip.className = 'card-grip';
        grip.title = 'Drag to move, or use the arrow keys';
        grip.setAttribute('aria-label', `Move ${e.title}: arrow keys, or drag`);
        grip.append(gripIcon());
        grip.addEventListener('pointerdown', (ev) => startMove(ev, e, grip));
        grip.addEventListener('keydown', (ev) => {
          const dir = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[ev.key];
          if (!dir || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || isPhone()) return;
          ev.preventDefault();
          const upDown = ev.key === 'ArrowUp' || ev.key === 'ArrowDown';
          const moved = upDown ? canMoveCard(e.id, dir) && moveCard(e.id, dir) : moveCardSideways(e.id, dir);
          status.textContent = moved ? `${e.title} moved ${ev.key.slice(5).toLowerCase()}` : `${e.title} cannot move ${ev.key.slice(5).toLowerCase()}`;
          if (moved) e.el.scrollIntoView({ block: 'nearest' });
        });
        // Left of every other button of the head, so its place shows no hole between them while it is not seen.
        (pin.parentElement.querySelector(':scope > #chartExpandBtn') ?? pin.parentElement.querySelector(':scope > .card-move') ?? pin).before(grip);
      }
      const left = edgeHandle('card-edge-left', 'Drag to change the width'),
        right = edgeHandle('card-edge-right', 'Drag to change the width');
      left.addEventListener('pointerdown', (ev) => startWidth(ev, e, left, -1));
      right.addEventListener('pointerdown', (ev) => startWidth(ev, e, right, 1));
      e.el.append(left, right);
      if (e.heights) {
        const low = edgeHandle('card-edge-low', 'Drag to change the height, double-click for the standard height');
        low.addEventListener('pointerdown', (ev) => startHeight(ev, e, low));
        low.addEventListener('dblclick', () => setCardSize(e.id, { h: 'standard' }));
        e.el.append(low);
      }
    }
  }
