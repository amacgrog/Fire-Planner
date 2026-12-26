// The Layout list: every result card as a row to show or hide, pin, move up or down and size

import { cardEntries, cardPrefs, cardWhen, canMoveCard, chosenColumns, columnsNow, isCardHidden, isCardPlaced, moveCard, pinIcon, resetCardLayout, returnToShelf, setCardHidden, setCardPinned, setCardSize, setColumns } from './card-layout.js';

  // The list in the docked panel (#layoutList, shown while the Layout item is the open panel key: category-rail.js sets the
  // panel's data-open and the stylesheet does the rest). One row per entry of cardEntries(), in the stored order (the pinned
  // cards, then the rest; see listOrder()). Every control calls a card-layout.js setter: a layout choice, never `state`, the
  // undo history or the autosave (saved-plan.js's example-mode listener ignores the list).
  //
  // The rows are built once and updated in place, never rebuilt: the scroll compensation (input-gestures.js) reads the changed
  // checkbox's or select's rect in the capture phase and again two frames later, and a rebuilt row would leave it a detached
  // element with an all-zero rect (the panel would scroll by minus its old top). syncRows() sets each row's values and moves
  // the existing rows into the list's order; it runs on `card-layout-change`, when the Layout list opens, when a card's `hidden`
  // attribute or the applied plan's status line changes while it is open, and after every action here. The rows' notes alone
  // (syncNotes()) follow `.content`'s class (`cards-wide`).

  // The reason a card cannot be hidden (an entry with hide: false).
  const ALWAYS_SHOWN = { methodologyCard: 'Always shown: it holds the limitations', mainChartCard: 'Always shown' };
  const WIDTH_NAMES = { full: 'Full width', half: 'One column', wide: 'Two columns' };
  const HEIGHT_NAMES = { compact: 'Compact', standard: 'Standard', tall: 'Tall', custom: 'Custom' };
  // A row's hint while its card is hidden by the person and the element named is shown: [that element's id, the hint]. The
  // plan optimizer (US) holds the applied plan's status line and its Clear button, so hiding it hides the only way to clear the
  // plan (owner, 2026-12-20).
  const HIDDEN_HINTS = { planOptimizerCard: ['planOptimizerStatus', 'A plan is applied — show this card to clear it'] };
  // id -> { e, row, show, pin, up, down, shelf, width, height, when, half, hint }, filled by wireLayoutList().
  let rows = null;
  // A repeated status text is set again a frame after it is cleared (a screen reader announces a change, not a write of the
  // same text); the frame waiting, if any.
  let announceFrame = 0;

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v);
    }
    node.append(...children);
    return node;
  }
  function selectOf(cls, label, values, names) {
    const select = el('select', { class: cls, 'aria-label': label });
    for (const v of values) select.append(el('option', { value: v, text: names[v] }));
    return select;
  }
  function buildRow(e) {
    const show = el('input', { type: 'checkbox', class: 'layout-show' });
    const label = el('label', { class: 'layout-name' }, show, ` ${e.title}`);
    const text = el('div', { class: 'layout-text' }, label);
    if (!e.hide) {
      show.disabled = true;
      text.append(el('small', { class: 'layout-reason', id: `layoutReason-${e.id}`, text: ALWAYS_SHOWN[e.id] ?? 'Always shown' }));
      show.setAttribute('aria-describedby', `layoutReason-${e.id}`);
    }
    const when = el('small', { class: 'layout-when', id: `layoutWhen-${e.id}`, text: cardWhen(e) });
    when.hidden = true;
    text.append(when);
    let hint = null,
      half = null;
    if (HIDDEN_HINTS[e.id]) {
      hint = el('small', { class: 'layout-hint', id: `layoutHint-${e.id}`, text: HIDDEN_HINTS[e.id][1] });
      hint.hidden = true;
      text.append(hint);
    }
    if ((e.widths ?? []).includes('half')) {
      half = el('small', { class: 'layout-half-note', id: `layoutHalf-${e.id}`, text: 'Shown at full width: columns need wider results — close the panel or widen the window' });
      half.hidden = true;
      text.append(half);
    }
    const pin = el('button', { type: 'button', class: 'layout-pin', 'aria-pressed': 'false', 'aria-label': `Pin ${e.title} to the top` }, pinIcon());
    const up = el('button', { type: 'button', class: 'layout-up', 'aria-label': `Move ${e.title} up`, text: '↑' });
    const down = el('button', { type: 'button', class: 'layout-down', 'aria-label': `Move ${e.title} down`, text: '↓' });
    const controls = el('div', { class: 'layout-controls' }, pin, up, down);
    let shelf = null;
    if (e.shelf) {
      shelf = el('button', { type: 'button', class: 'layout-shelf', 'aria-label': `Put ${e.title} back with the tools`, title: 'Back to the tools', text: '⤓' });
      shelf.hidden = true;
      controls.append(shelf);
    }
    let width = null,
      height = null;
    if ((e.widths ?? []).length > 1) {
      width = selectOf('layout-width layout-size', `${e.title} width`, e.widths, WIDTH_NAMES);
      width.querySelector('[value="wide"]').hidden = width.querySelector('[value="wide"]').disabled = true;
      controls.append(width);
    }
    if ((e.heights ?? []).length > 1) {
      height = selectOf('layout-height layout-size', `${e.title} height`, [...e.heights, 'custom'], HEIGHT_NAMES);
      // A height dragged on the page: shown, not chosen here.
      height.querySelector('[value="custom"]').hidden = height.querySelector('[value="custom"]').disabled = true;
      controls.append(height);
    }
    const row = el('div', { class: 'layout-row', 'data-card': e.id }, text, controls);
    return { e, row, show, pin, up, down, shelf, width, height, when, half, hint };
  }
  // Sets (or removes, for none) an element's aria-describedby to the ids of the descriptions shown.
  function describedBy(node, ids) {
    if (ids.length) node.setAttribute('aria-describedby', ids.join(' '));
    else node.removeAttribute('aria-describedby');
  }
  // A row's notes: the absent card's reason (set by the caller), the hint, the Half note (Half chosen while `.content` is not
  // `cards-wide`, so the card is full width); and the checkbox's and width select's descriptions, from the notes shown.
  function syncNotes(r) {
    const { e } = r;
    if (r.hint) {
      const box = document.getElementById(HIDDEN_HINTS[e.id][0]);
      r.hint.hidden = !(isCardHidden(e.id) && box && !box.hidden);
    }
    if (r.half) {
      const wide = !!document.querySelector('.content')?.classList.contains('cards-wide');
      r.half.hidden = wide || cardPrefs?.cols === 1 || !cardPrefs?.size[e.id]?.w;
    }
    const ids = [];
    if (!e.hide) ids.push(`layoutReason-${e.id}`);
    for (const note of [r.when, r.hint]) if (note && !note.hidden) ids.push(note.id);
    describedBy(r.show, ids);
    if (r.width) describedBy(r.width, r.half && !r.half.hidden ? [r.half.id] : []);
  }

  // The list's order: the pinned cards, then the rest of the stored order. Not always the page's order: an open tool sits after
  // the closed tiles of its shelf on the page (placeCards()), and keeps its stored place here.
  function listOrder() {
    const ids = cardEntries().map((e) => e.id);
    if (!cardPrefs) return ids;
    const have = new Set(ids),
      pinned = cardPrefs.pinned.filter((id) => have.has(id)),
      pinnedSet = new Set(pinned);
    return [...pinned, ...cardPrefs.order.filter((id) => have.has(id) && !pinnedSet.has(id))];
  }
  // Sets every row's values and puts the rows in page order (moving only a row whose previous sibling is wrong). The focus a
  // row move takes away comes back (preventScroll); an arrow that became disabled hands it to the other arrow of its row, or
  // to its pin when both are disabled.
  function syncRows() {
    if (!rows) return;
    const active = document.activeElement;
    for (const r of rows.values()) {
      const { e } = r;
      r.show.checked = !isCardHidden(e.id);
      r.pin.setAttribute('aria-pressed', String(!!cardPrefs?.pinned.includes(e.id)));
      r.up.disabled = !canMoveCard(e.id, -1);
      r.down.disabled = !canMoveCard(e.id, 1);
      const size = cardPrefs?.size[e.id] ?? {};
      if (r.shelf) r.shelf.hidden = !isCardPlaced(e.id);
      if (r.width) {
        // Disabled too: Safari shows a hidden option.
        const wide = r.width.querySelector('[value="wide"]');
        wide.hidden = wide.disabled = cardPrefs?.cols !== 3 && size.w !== 'wide';
        r.width.value = size.w ?? 'full';
      }
      if (r.height) r.height.value = typeof size.h === 'number' ? 'custom' : (size.h ?? 'standard');
      const absent = e.el.hidden;
      r.row.classList.toggle('is-absent', absent);
      r.when.hidden = !absent || !r.when.textContent;
      syncNotes(r);
    }
    const chosen = chosenColumns();
    for (const b of document.querySelectorAll('#layoutColumns button')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.columns) === chosen));
      b.classList.toggle('active', Number(b.dataset.columns) === chosen);
    }
    syncColumnsNote();
    const list = document.getElementById('layoutRows');
    let prev = null;
    for (const id of listOrder()) {
      const row = rows.get(id)?.row;
      if (!row) continue;
      if (prev ? row.previousElementSibling !== prev : list.firstElementChild !== row) {
        if (prev) prev.after(row);
        else list.prepend(row);
      }
      prev = row;
    }
    if (!active || !active.closest?.('#layoutRows')) return;
    let target = active;
    if (active.disabled && (active.classList.contains('layout-up') || active.classList.contains('layout-down'))) {
      // The other arrow of the row, or its pin when both arrows are disabled.
      const other = active.parentNode.querySelector(active.classList.contains('layout-up') ? '.layout-down' : '.layout-up');
      target = other && !other.disabled ? other : active.parentNode.querySelector('.layout-pin');
    }
    if (target.isConnected && document.activeElement !== target) target.focus({ preventScroll: true });
  }
  // Under the column buttons: why fewer columns show than were chosen, or what the buttons do.
  function syncColumnsNote() {
    const note = document.getElementById('layoutColumnsNote'),
      chosen = chosenColumns(),
      now = columnsNow();
    if (!note) return;
    const text =
      chosen > now
        ? `Showing ${now} for now: ${chosen} columns need results at least ${chosen === 3 ? '1,350' : '880'} px wide (close this panel or widen the window).`
        : 'Then drag a card by its grip, or drag its edges, to arrange them.';
    if (note.textContent !== text) note.textContent = text;
  }
  // What the last action did, for a screen reader (the paragraph is visually hidden). The same text twice in a row (Reset
  // again) is cleared and set again in the next frame, so it is announced again.
  function announce(text) {
    const status = document.getElementById('layoutStatus');
    if (!status) return;
    if (announceFrame) cancelAnimationFrame(announceFrame);
    announceFrame = 0;
    if (status.textContent !== text) {
      status.textContent = text;
      return;
    }
    status.textContent = '';
    announceFrame = requestAnimationFrame(() => {
      announceFrame = 0;
      status.textContent = text;
    });
  }
  // A row's place in the list, "4 of 11" (so a second move the same way is a new text).
  function placeOf(id) {
    return `${listOrder().indexOf(id) + 1} of ${rows.size}`;
  }
  // After a move from a mouse click: the list's scroll container (the docked panel; the window on the phone's Layout screen)
  // scrolls by the pressed button's change in top, so the button stays under the pointer where the scroll range allows and a
  // second click moves the same card again. The focus is the button's already (syncRows()).
  function keepUnderPointer(btn, before) {
    const delta = btn.getBoundingClientRect().top - before;
    if (Math.abs(delta) < 1) return;
    if (window.innerWidth <= 820) window.scrollBy(0, delta);
    else {
      const panel = btn.closest('.panel');
      if (panel) panel.scrollTop += delta;
    }
  }

  // Start-up, after wireCardLayout() (the preferences are loaded there) and before wireInputRail() (whose start-up opening
  // fires input-section-change: a reload with the Layout list open finds the rows built).
  export function wireLayoutList() {
    const host = document.getElementById('layoutList');
    if (!host) return;
    rows = new Map();
    const list = el('div', { id: 'layoutRows', class: 'layout-rows', role: 'list', 'aria-label': 'Result cards' });
    for (const e of cardEntries()) {
      const r = buildRow(e);
      r.row.setAttribute('role', 'listitem');
      rows.set(e.id, r);
      list.append(r.row);
    }
    // The intro's "and size" and the note are not displayed at 820 px and under, where no size step applies (D13).
    host.replaceChildren(
      el('p', { class: 'layout-intro' }, 'Show or hide the result cards, pin them to the top and change their order', el('span', { class: 'layout-intro-sizes', text: ' and size' }), '. Saved in this browser, not in the plan.'),
      el(
        'div',
        { class: 'layout-columns' },
        el('div', { id: 'layoutColumns', class: 'chart-view-toggle', role: 'group', 'aria-label': 'Columns' }, ...['1 column', '2 columns', '3 columns'].map((text, i) => el('button', { type: 'button', 'data-columns': i + 1, 'aria-pressed': 'false', text }))),
        el('p', { class: 'layout-note', id: 'layoutColumnsNote' }),
      ),
      list,
      el('div', { class: 'layout-foot' }, el('button', { type: 'button', class: 'btn-card', id: 'layoutResetBtn', text: 'Reset layout' })),
      el('p', { class: 'layout-status', id: 'layoutStatus', 'aria-live': 'polite' }),
    );
    const rowOf = (target) => rows.get(target.closest('.layout-row')?.dataset.card);
    list.addEventListener('change', (ev) => {
      const r = rowOf(ev.target);
      if (!r) return;
      const { e } = r;
      if (ev.target === r.show) {
        setCardHidden(e.id, !r.show.checked);
        announce(`${e.title} ${r.show.checked ? 'shown' : 'hidden'}`);
      } else if (ev.target === r.width) {
        setCardSize(e.id, { w: r.width.value });
        announce(`${e.title}: ${WIDTH_NAMES[r.width.value].toLowerCase()} width`);
      } else if (ev.target === r.height) {
        setCardSize(e.id, { h: r.height.value });
        announce(`${e.title}: ${HEIGHT_NAMES[r.height.value].toLowerCase()} height`);
      }
      syncRows();
    });
    list.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button');
      const r = btn && rowOf(btn);
      if (!r) return;
      const { e } = r;
      if (btn === r.pin) {
        const pinned = !cardPrefs?.pinned.includes(e.id);
        setCardPinned(e.id, pinned);
        announce(`${e.title} ${pinned ? 'pinned to the top' : 'unpinned'}`);
      } else if (btn === r.shelf) {
        returnToShelf(e.id);
        announce(`${e.title} back with the tools`);
        r.pin.focus({ preventScroll: true });
      } else if (btn === r.up || btn === r.down) {
        const dir = btn === r.up ? -1 : 1;
        // A mouse click (detail > 0; Enter and Space give 0) keeps the button under the pointer.
        const before = ev.detail > 0 ? btn.getBoundingClientRect().top : null;
        if (moveCard(e.id, dir)) {
          syncRows();
          if (before !== null) keepUnderPointer(btn, before);
          announce(`${e.title} moved ${dir === -1 ? 'up' : 'down'}, ${placeOf(e.id)}`);
        }
      }
      syncRows();
    });
    document.getElementById('layoutColumns').addEventListener('click', (ev) => {
      const btn = ev.target.closest('button');
      if (!btn) return;
      setColumns(Number(btn.dataset.columns));
      syncRows();
      announce(btn.textContent);
    });
    document.getElementById('layoutResetBtn').addEventListener('click', () => {
      resetCardLayout();
      syncRows();
      announce('Layout reset');
    });
    document.addEventListener('card-layout-change', syncRows);
    document.addEventListener('input-section-change', (ev) => {
      if (ev.detail?.to === 'layout') syncRows();
    });
    // A conditional card comes or goes (its `hidden` attribute, the renderers'): its row is greyed with the reason, and the
    // arrows of its neighbours follow (Up / Down pass over a card that is not displayed). A hint's element (the applied plan's
    // status line, its `hidden` attribute) is watched too. Every render writes `hidden` (the light one too, and a write of the
    // same value still makes a record), so only while the list is open: opening it syncs. `.content`'s class (`cards-wide`
    // flips, which no render writes; the panel's own open and close flip it) updates the rows' notes, open or not.
    if (typeof MutationObserver === 'function') {
      const observer = new MutationObserver(() => {
        if (document.getElementById('inputPanel')?.dataset.open === 'layout') syncRows();
      });
      for (const e of cardEntries()) observer.observe(e.el, { attributes: true, attributeFilter: ['hidden'] });
      const content = document.querySelector('.content');
      if (content) {
        new MutationObserver(() => {
          for (const r of rows.values()) syncNotes(r);
          syncColumnsNote();
        }).observe(content, { attributes: true, attributeFilter: ['class'] });
      }
      for (const [boxId] of Object.values(HIDDEN_HINTS)) {
        const box = document.getElementById(boxId);
        if (box) observer.observe(box, { attributes: true, attributeFilter: ['hidden'] });
      }
    }
    syncRows();
  }
