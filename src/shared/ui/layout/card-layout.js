// The result cards: the registry, their places on the page, the tool shelf, the card preferences and showing a card a link points at

import { cardScreenId, closeCardScreen, phoneScreen, setMobileView } from './mobile-view.js';
import { isPhone } from './phone-only.js';
import { layoutPrefs, saveLayoutPrefs } from './layout-prefs.js';
import { render } from '#country/ui/seam-render';

  // Every result card below the headline tiles, in the default order (one shared list; an entry whose element is not in this
  // planner's page, the US-only claiming card in Canada, is skipped). `shelf`: a closed one is a small tile
  // on a tool shelf. `title: null` reads the card's <summary> (the bracket search's title is per country). `hide`, `widths` and
  // `heights` are the layout list's options (used from PR 3b), kept here so one entry says everything about a card. The
  // timeline table sits above the tools (owner), so the six tools share one shelf.
  export const CARD_REGISTRY = [
    { id: 'moreResultsCard', title: 'More results', shelf: false, hide: true, widths: ['full', 'half'] },
    { id: 'scenarioCompareCard', title: 'Scenario comparison', shelf: false, hide: true, widths: ['full'] },
    { id: 'mainChartCard', title: 'Main chart', shelf: false, hide: false, widths: ['full', 'half'], heights: ['compact', 'standard', 'tall'] },
    { id: 'overlayCard', title: 'Scenario overlay', shelf: false, hide: true, widths: ['full', 'half'] },
    { id: 'timelineTableCard', title: 'Retirement timeline table', shelf: false, hide: true, widths: ['full'] },
    { id: 'rothOptimizerCard', title: null, shelf: true, hide: true, widths: ['full'] },
    { id: 'claimingCard', title: 'When to claim Social Security', shelf: true, hide: true, widths: ['full'] },
    { id: 'cppClaimingCard', title: 'When to start CPP and OAS', shelf: true, hide: true, widths: ['full'] },
    { id: 'planOptimizerCard', title: 'Plan optimizer', shelf: true, hide: true, widths: ['full'] },
    { id: 'marketScenarioCard', title: 'Market scenario', shelf: true, hide: true, widths: ['full', 'half'] },
    { id: 'sankeyCard', title: 'Cash flow diagram', shelf: true, hide: true, widths: ['full', 'half'] },
    { id: 'methodologyCard', title: 'Methodology & assumptions', shelf: true, hide: false, widths: ['full'] },
  ];
  // A tile's dynamic line: [the box that is shown while there is one, the element holding its text]. Every other card shows
  // its data-shelf-line (cardLine).
  const DYNAMIC_LINES = {
    claimingCard: ['claimingStatus', 'claimingStatusLine'],
    cppClaimingCard: ['cppClaimingStatus', 'cppClaimingStatusLine'],
    planOptimizerCard: ['planOptimizerStatus', 'planOptimizerStatusText'],
  };

  // The entries present in this page, filled on the first call of cardEntries() (a cycle-safe module `let`, never a computed
  // initializer).
  let entries = null;
  // A restore of .content's aria-live is waiting for its animation frame.
  let livePending = false;
  // The card preferences after loadCardPrefs(): { order, pinned, hidden: Set, size: { id: { w?, h? } } }. `order` holds every
  // entry of this page (a pinned card's slot kept), `pinned` the pinned ones in pin order, `size` only what differs from the
  // defaults (Full width, Standard height). Saved under the `cards` member of the layout value, `hidden` as a sorted array.
  // Never in `state`, the undo history, the autosave or a scenario export.
  export let cardPrefs = null;
  // The header pins, id -> button, filled by wireCardLayout().
  let headerPins = null;
  // The ↑ ↓ beside each header pin, id -> [up, down], filled by wireCardLayout() (displayed on the phone's dashboard only).
  let headerMoves = null;
  // A render asked for by the `.content.cards-wide` observer is waiting for its animation frame.
  let wideFrame = 0;
  // load-time: an empty WeakSet from the global constructor; it reads nothing a statement or another function writes.
  // The shelf cards the phone's card screen closed as it was left (the `phone-screen-change` listener in wireCardLayout): their
  // next `toggle` skips keepInView once, so a window widened past 820 px on the card screen is not scrolled to the shelf.
  const closedByCardScreen = new WeakSet();
  // `.content` is at least this wide (px) while a Half card sits beside another (the `cards-wide` class).
  const WIDE_MIN = 1100;

  // The text of a summary without its tile line.
  function summaryTitle(summary) {
    let text = '';
    for (const node of summary.childNodes) {
      if (node.nodeType === 1 && node.classList.contains('shelf-line')) continue;
      text += node.textContent;
    }
    return text.trim();
  }
  // The entries whose element is in this planner's page, in registry order, each with `el` and its resolved `title`.
  export function cardEntries() {
    if (entries === null) {
      entries = [];
      for (const e of CARD_REGISTRY) {
        const el = document.getElementById(e.id);
        if (!el) continue;
        const summary = el.querySelector(':scope > summary');
        entries.push({ ...e, el, title: e.title ?? (summary ? summaryTitle(summary) : e.id) });
      }
    }
    return entries;
  }
  // The pinned cards, in pin order.
  function pinnedIds() {
    return cardPrefs ? cardPrefs.pinned : [];
  }
  // Every card in its order, the slot of a pinned one kept.
  function orderIds() {
    return cardPrefs ? cardPrefs.order : cardEntries().map((e) => e.id);
  }

  // The preferences of a default layout: the registry order, nothing pinned, hidden or sized.
  function defaultCardPrefs() {
    return { order: cardEntries().map((e) => e.id), pinned: [], hidden: new Set(), size: {} };
  }
  // A size value kept: `w` in the entry's widths and `h` in its heights, each only when it is not the default (Full, Standard).
  // Null for nothing kept.
  function cleanSize(entry, raw) {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    if (raw.w !== 'full' && (entry.widths ?? []).includes(raw.w)) out.w = raw.w;
    if (raw.h !== 'standard' && (entry.heights ?? []).includes(raw.h)) out.h = raw.h;
    return out.w || out.h ? out : null;
  }
  // Reads the `cards` member of the layout value, validated: what is bad (an unknown id, a repeat, a card that cannot hide, a
  // size outside the entry's options, a value that is not an object) takes its default and the rest is kept, with no error.
  // Builds new arrays and objects: layoutPrefs().cards is the stored object behind a shallow copy and is never written.
  export function loadCardPrefs() {
    const raw = layoutPrefs().cards,
      prefs = defaultCardPrefs();
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const byId = new Map(cardEntries().map((e) => [e.id, e]));
      const ids = (list) => (Array.isArray(list) ? [...new Set(list.filter((id) => typeof id === 'string' && byId.has(id)))] : []);
      // The saved order, then every entry missing from it right after the nearest entry before it in registry order that is
      // present (an inserted one counts, so a run of missing entries keeps its registry order), or first.
      const order = ids(raw.order);
      if (order.length) {
        const present = new Set(order);
        let prev = null;
        for (const e of cardEntries()) {
          if (!present.has(e.id)) {
            order.splice(prev === null ? 0 : order.indexOf(prev) + 1, 0, e.id);
            present.add(e.id);
          }
          prev = e.id;
        }
        prefs.order = order;
      }
      prefs.pinned = ids(raw.pinned);
      prefs.hidden = new Set(ids(raw.hidden).filter((id) => byId.get(id).hide));
      if (raw.size && typeof raw.size === 'object' && !Array.isArray(raw.size)) {
        for (const [id, value] of Object.entries(raw.size)) {
          const kept = byId.has(id) ? cleanSize(byId.get(id), value) : null;
          if (kept) prefs.size[id] = kept;
        }
      }
    }
    cardPrefs = prefs;
    applyCardPrefs();
  }
  // Whether the layout is the default one (it is saved as `cards: null`).
  function isDefaultLayout() {
    const reg = cardEntries();
    return (
      cardPrefs.pinned.length === 0 &&
      cardPrefs.hidden.size === 0 &&
      Object.keys(cardPrefs.size).length === 0 &&
      cardPrefs.order.length === reg.length &&
      cardPrefs.order.every((id, i) => id === reg[i].id)
    );
  }
  // The class and attributes of every card from the preferences: `card-user-hidden` (never the `hidden` attribute, which the
  // renderers own), `data-width="half"` and, on the main chart, `data-height="compact" | "tall"` (none for the defaults).
  function applyCardPrefs() {
    for (const e of cardEntries()) {
      e.el.classList.toggle('card-user-hidden', cardPrefs.hidden.has(e.id));
      const size = cardPrefs.size[e.id];
      if (size?.w) e.el.dataset.width = size.w;
      else delete e.el.dataset.width;
      if (size?.h) e.el.dataset.height = size.h;
      else delete e.el.dataset.height;
      const pin = headerPins?.get(e.id);
      if (pin) {
        const on = cardPrefs.pinned.includes(e.id);
        pin.setAttribute('aria-pressed', String(on));
        pin.title = on ? `Unpin ${e.title}` : `Pin ${e.title} to the top`;
      }
    }
    syncMoveButtons();
  }
  // The ↑ ↓ beside the pins: a pinned card carries the class `card-movable` while two or more pinned cards are displayed (the
  // CSS shows the pair on the phone's dashboard only), and each button is aria-disabled when moveCard would not move the card
  // (not `disabled`: a button that reaches an end keeps the focus). Writes only what changed. Called from applyCardPrefs(),
  // placeCards(), refreshShelfLines() and, for a renderer's write of a registered card's `hidden` outside a render (the scenario
  // comparison's checkboxes, the claim search's timer job), wireCardLayout()'s MutationObserver.
  function syncMoveButtons() {
    if (!headerMoves || !cardPrefs) return;
    const shownPinned = cardPrefs.pinned.filter(isCardDisplayed).length;
    for (const e of cardEntries()) {
      const pair = headerMoves.get(e.id);
      if (!pair) continue;
      const movable = shownPinned >= 2 && cardPrefs.pinned.includes(e.id);
      if (e.el.classList.contains('card-movable') !== movable) e.el.classList.toggle('card-movable', movable);
      pair.forEach((btn, i) => {
        const off = String(!movable || !canMoveCard(e.id, i === 0 ? -1 : 1));
        if (btn.getAttribute('aria-disabled') !== off) btn.setAttribute('aria-disabled', off);
      });
    }
  }
  // Turns .content's aria-live off until the next animation frame (after the mutation records of the change are delivered): a
  // card that is moved, or shown again, counts as an addition, so a screen reader could read a whole card. placeCards() calls
  // it before its first move, setCardHidden(id, false) and resetCardLayout() before they show a card; the goals pop-up (goals-dialog.js) before it moves the chip box out of the card or back.
  export function quietContent() {
    const content = document.querySelector('.content');
    if (!content) return;
    content.setAttribute('aria-live', 'off');
    if (livePending) return;
    livePending = true;
    requestAnimationFrame(() => {
      livePending = false;
      content.setAttribute('aria-live', 'polite');
    });
  }
  // After every setter: saved (an all-default layout as null, which keeps the value small), applied, placed, announced.
  function commitCardPrefs() {
    saveLayoutPrefs({
      cards: isDefaultLayout()
        ? null
        : { order: [...cardPrefs.order], pinned: [...cardPrefs.pinned], hidden: [...cardPrefs.hidden].sort(), size: JSON.parse(JSON.stringify(cardPrefs.size)) },
    });
    applyCardPrefs();
    placeCards();
    document.dispatchEvent(new CustomEvent('card-layout-change'));
  }
  function entryOf(id) {
    return cardEntries().find((e) => e.id === id) ?? null;
  }
  export function isCardHidden(id) {
    return !!cardPrefs?.hidden.has(id);
  }
  // Hides or shows a card (a card whose entry has hide: false is ignored). Hiding an open <details> closes it first, so every
  // existing `open` check stops drawing it. Showing renders once (the card is drawn for the first time since it was hidden),
  // with .content's aria-live off for that frame.
  export function setCardHidden(id, hidden) {
    const e = entryOf(id);
    if (!e || !e.hide || !cardPrefs || cardPrefs.hidden.has(id) === !!hidden) return;
    if (hidden) {
      if (e.el.tagName === 'DETAILS' && e.el.open) e.el.open = false;
      cardPrefs.hidden.add(id);
    } else {
      quietContent();
      cardPrefs.hidden.delete(id);
    }
    commitCardPrefs();
    if (!hidden) render();
  }
  // Pins a card (to the end of the pinned ones) or unpins it (it goes back to its kept slot in `order`). On the phone, outside
  // the card screen, an unpinned shelf card that is open is closed: the phone shows no shelf, so it leaves the dashboard
  // (its `toggle` places it on the hidden shelf and moves the focus to Explore). On the card screen it stays open; leaving
  // that screen closes it.
  export function setCardPinned(id, pinned) {
    const e = entryOf(id);
    if (!e || !cardPrefs || cardPrefs.pinned.includes(id) === !!pinned) return;
    cardPrefs.pinned = pinned ? [...cardPrefs.pinned, id] : cardPrefs.pinned.filter((p) => p !== id);
    commitCardPrefs();
    if (!pinned && e.shelf && e.el.tagName === 'DETAILS' && e.el.open && isPhone() && phoneScreen !== 'card') e.el.open = false;
  }
  // Whether a card is displayed now: in this page, its `hidden` attribute not set (a conditional card that is present) and not
  // hidden by the person. moveCard passes over a card that is not, and the Layout list disables Up / Down by the same rule.
  export function isCardDisplayed(id) {
    const e = entryOf(id);
    return !!e && !e.el.hidden && !isCardHidden(id);
  }
  // The displayed card next to `id` (dir -1 up, 1 down) within its group, the pinned or the rest of `order` (a pinned card's
  // kept slot is passed over), or null at the end of the group.
  function displayedNeighbour(id, dir) {
    const pinned = cardPrefs.pinned.includes(id),
      list = pinned ? cardPrefs.pinned : cardPrefs.order,
      pinnedSet = new Set(cardPrefs.pinned);
    for (let j = list.indexOf(id) + dir; j >= 0 && j < list.length; j += dir) {
      if (!pinned && pinnedSet.has(list[j])) continue;
      if (isCardDisplayed(list[j])) return list[j];
    }
    return null;
  }
  // Whether moveCard(id, dir) would move the card (a displayed neighbour in its group exists).
  export function canMoveCard(id, dir) {
    return !!entryOf(id) && !!cardPrefs && (dir === -1 || dir === 1) && displayedNeighbour(id, dir) !== null;
  }
  // Moves a card one step (dir -1 up, 1 down) within its group, past the next displayed card of the group: removed and put
  // in again right after (down) or before (up) that card, so the cards it passes over (absent or hidden) keep their places
  // relative to the others ([more, compare (absent), main] and Down give [compare, main, more]). Returns whether it moved;
  // with no displayed neighbour nothing changes (no save, no event).
  export function moveCard(id, dir) {
    if (!canMoveCard(id, dir)) return false;
    const next = displayedNeighbour(id, dir),
      pinned = cardPrefs.pinned.includes(id);
    const list = (pinned ? cardPrefs.pinned : cardPrefs.order).filter((x) => x !== id);
    list.splice(list.indexOf(next) + (dir === 1 ? 1 : 0), 0, id);
    if (pinned) cardPrefs.pinned = list;
    else cardPrefs.order = list;
    commitCardPrefs();
    return true;
  }
  // Sets a card's width (`w`: 'full' | 'half') and, for the main chart, height (`h`: 'compact' | 'standard' | 'tall'); a
  // value outside the entry's widths / heights is ignored. Renders once (the charts measure their wrap).
  export function setCardSize(id, { w, h } = {}) {
    const e = entryOf(id);
    if (!e || !cardPrefs) return;
    const cur = cardPrefs.size[id] ?? {},
      next = { ...cur };
    if (w !== undefined && (e.widths ?? []).includes(w)) next.w = w;
    if (h !== undefined && (e.heights ?? []).includes(h)) next.h = h;
    const kept = cleanSize(e, next);
    if ((kept?.w ?? null) === (cur.w ?? null) && (kept?.h ?? null) === (cur.h ?? null)) return;
    const size = { ...cardPrefs.size };
    if (kept) size[id] = kept;
    else delete size[id];
    cardPrefs.size = size;
    commitCardPrefs();
    render();
  }
  // Back to the default layout (the `cards` member only; the open section is kept). Not an edit: no undo entry, no toast.
  // Renders once when a card was hidden or sized (it is drawn again, at its default size), with .content's aria-live off for
  // that frame.
  export function resetCardLayout() {
    if (!cardPrefs) return;
    if (isDefaultLayout()) return;
    const redraw = cardPrefs.hidden.size > 0 || Object.keys(cardPrefs.size).length > 0;
    if (redraw) quietContent();
    cardPrefs = defaultCardPrefs();
    commitCardPrefs();
    if (redraw) render();
  }
  // The Layout item's tooltip line: "2 hidden, 1 pinned", "Custom layout" (moved or sized only) or "Default layout".
  export function cardLayoutSummary() {
    if (!cardPrefs || isDefaultLayout()) return 'Default layout';
    const parts = [];
    if (cardPrefs.hidden.size) parts.push(`${cardPrefs.hidden.size} hidden`);
    if (cardPrefs.pinned.length) parts.push(`${cardPrefs.pinned.length} pinned`);
    return parts.length ? parts.join(', ') : 'Custom layout';
  }

  // A card must not move while the chart is expanded, while the browser's fullscreen element is inside a card, or while the
  // Sankey overlay is up: moving an element that holds the fullscreen element exits fullscreen. The chart's collapse and the
  // overlay's close each call placeCards() to catch up.
  function expandedNow() {
    if (document.getElementById('mainChartCard')?.classList.contains('chart-expanded')) return true;
    if (document.fullscreenElement?.closest('.result-card')) return true;
    const overlay = document.getElementById('sankeyOverlay');
    return !!overlay && !overlay.hidden;
  }

  // The longest run of `seq` (numbers, -1 for "not here") that is strictly increasing, as a Set of the indexes into `seq` it keeps.
  function increasingKeep(seq) {
    const tails = [],
      prev = new Array(seq.length).fill(-1);
    for (let i = 0; i < seq.length; i++) {
      const v = seq[i];
      if (v < 0) continue;
      let lo = 0,
        hi = tails.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (seq[tails[mid]] < v) lo = mid + 1;
        else hi = mid;
      }
      prev[i] = lo > 0 ? tails[lo - 1] : -1;
      tails[lo] = i;
    }
    const keep = new Set();
    for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = prev[i]) keep.add(i);
    return keep;
  }
  // Puts `list` (elements) in `parent`, in order, right after `anchor` (or first, for a null anchor), moving only the elements
  // outside the longest subsequence that is already in order (a move of a .table-wrap loses its inner scroll, and every move is
  // a change in a live region). Returns whether anything moved; `beforeMove` runs once, before the first move.
  function arrange(parent, anchor, list, beforeMove) {
    const at = new Map();
    let i = 0;
    for (const child of parent.children) at.set(child, i++);
    const from = anchor ? at.get(anchor) : -1;
    const keep = increasingKeep(list.map((el) => (at.has(el) && at.get(el) > from ? at.get(el) : -1)));
    let prev = anchor,
      moved = false;
    list.forEach((el, k) => {
      const inPlace = el.parentNode === parent && (prev ? el.previousElementSibling === prev : el.previousElementSibling === null);
      if (!keep.has(k) && !inPlace) {
        if (!moved) beforeMove();
        moved = true;
        if (prev) prev.after(el);
        else parent.prepend(el);
      }
      prev = el;
    });
    return moved;
  }
  // The shelf element of run `index`, reused when it exists.
  function shelfAt(content, index) {
    const found = content.querySelector(`:scope > .tool-shelf[data-shelf="${index}"]`);
    if (found) return found;
    const shelf = document.createElement('div');
    shelf.className = 'tool-shelf';
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', 'Tools');
    shelf.dataset.shelf = String(index);
    return shelf;
  }

  // Puts every registered card in its place: the pinned cards, then the rest of the order. Each run of consecutive shelf cards
  // that are not pinned becomes a .tool-shelf holding its closed members (tiles) in run order, then its open members, full width,
  // in run order. The list goes right after .metrics-primary; the footer note and anything after the cards are untouched.
  // Moves only what is out of place, with .content's aria-live off for them (a re-inserted card counts as an addition, so a
  // screen reader could read a whole card), and gives back the focus a move took away (with preventScroll). A focused input
  // inside a moved card is blurred by the move and may fire `change` and `focusout` before its focus comes back: the same as a
  // click elsewhere, accepted.
  export function placeCards() {
    if (expandedNow()) return;
    const content = document.querySelector('.content'),
      anchor = content?.querySelector(':scope > .metrics-primary');
    if (!anchor) return;
    const byId = new Map(cardEntries().map((e) => [e.id, e]));
    const pinned = pinnedIds().filter((id) => byId.has(id)),
      pinnedSet = new Set(pinned),
      sequence = [...pinned, ...orderIds().filter((id) => byId.has(id) && !pinnedSet.has(id))];
    const top = [],
      runs = [];
    let run = null;
    for (const id of sequence) {
      const e = byId.get(id);
      if (e.shelf && !pinnedSet.has(id)) {
        if (run === null) {
          run = { shelf: shelfAt(content, runs.length), closed: [], open: [] };
          runs.push(run);
          top.push(run.shelf);
        }
        (e.el.open ? run.open : run.closed).push(e.el);
        continue;
      }
      if (run !== null) top.push(...run.open);
      run = null;
      top.push(e.el);
    }
    if (run !== null) top.push(...run.open);

    const active = document.activeElement;
    const beforeMove = quietContent;
    let moved = arrange(content, anchor, top, beforeMove);
    for (const r of runs) if (arrange(r.shelf, null, r.closed, beforeMove)) moved = true;
    const used = new Set(runs.map((r) => r.shelf));
    for (const shelf of content.querySelectorAll(':scope > .tool-shelf')) if (!used.has(shelf)) shelf.remove();
    if (moved && active && active.isConnected && document.activeElement !== active) active.focus({ preventScroll: true });
    syncMoveButtons();
  }

  // The reason a conditional card is absent: its data-card-when, on the element (a div card) or its <summary>; '' for none. The
  // Layout list's when-line and Explore's dimmed tile (explore.js) both read it.
  export function cardWhen(e) {
    return e.el.dataset.cardWhen || e.el.querySelector(':scope > summary')?.dataset.cardWhen || '';
  }
  // A card's one-line description: the dynamic line while the card has one (DYNAMIC_LINES), else its summary's
  // data-shelf-line (a <details> card) or its own (a div card); '' for none. The shelf tiles and Explore's tiles show it.
  export function cardLine(e) {
    const dyn = DYNAMIC_LINES[e.id];
    if (dyn) {
      const box = document.getElementById(dyn[0]),
        src = document.getElementById(dyn[1]);
      if (box && src && !box.hidden && src.textContent.trim()) return src.textContent.trim();
    }
    const summary = e.el.tagName === 'DETAILS' ? e.el.querySelector(':scope > summary') : null;
    return (summary ? summary.dataset.shelfLine : e.el.dataset.shelfLine) || '';
  }
  // Writes each shelf tile's line (cardLine), a write only when the text changed, then tells Explore (explore.js) that the
  // lines may have changed: `card-lines-change` on document, on every call. Called from the full render, the deferred pass and
  // once at start-up (never the light render).
  export function refreshShelfLines() {
    for (const e of cardEntries()) {
      if (!e.shelf) continue;
      const line = e.el.querySelector(':scope > summary > .shelf-line');
      if (!line) continue;
      const text = cardLine(e);
      if (line.textContent !== text) line.textContent = text;
    }
    syncMoveButtons();
    document.dispatchEvent(new CustomEvent('card-lines-change'));
  }

  // Shows a card a link points at: the dashboard on a phone, the card opened and placed (synchronously, so the `toggle` event's
  // own placement later finds nothing to move), scrolled to below the sticky bars and flashed. Returns the element, or null for
  // a card that is not in this page or whose `hidden` attribute is set (a conditional card that is absent: nothing to scroll to),
  // checked first, so such a link changes nothing (the phone stays on its screen).
  // A card the person hid (and that is present) is shown again for good (saved); its render() and the card's own `toggle` render (Market scenario,
  // Cash flow diagram, ...) then both run: a harmless double render.
  export function revealCard(id, { flash = true } = {}) {
    const el = document.getElementById(id);
    if (!el || el.hidden) return null;
    setMobileView('dashboard');
    if (isCardHidden(id)) setCardHidden(id, false);
    if (el.tagName === 'DETAILS' && !el.open) el.open = true;
    placeCards();
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (flash) {
      el.classList.add('flash-highlight');
      setTimeout(() => el.classList.remove('flash-highlight'), 2600);
    }
    return el;
  }

  // After a card's own toggle has placed the cards: an opened card whose top is above the sticky bars or below the window is
  // scrolled to the top (the scroll margin leaves the bars clear); a closed card, now a tile again, that is out of the window is
  // scrolled to the nearest edge. Nothing moves when it is already in view, while a card is expanded (placeCards did nothing),
  // or for a card the person just hid (closed by the hide, not displayed).
  function keepInView(el) {
    if (expandedNow() || el.classList.contains('card-user-hidden') || !el.getClientRects().length) return;
    const bar = document.getElementById('planStatusBar'),
      barBottom = bar && bar.getClientRects().length ? bar.getBoundingClientRect().bottom : 0,
      r = el.getBoundingClientRect();
    if (el.open) {
      if (r.top < barBottom - 0.5 || r.top >= window.innerHeight) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } else if (r.bottom <= barBottom || r.top >= window.innerHeight) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  // On the phone the tool shelf is not displayed (Explore lists its cards): a shelf card closed there goes back to the hidden
  // shelf and leaves the page. If the focus was inside it (`active`, read before placeCards()) and the dashboard shows, it moves
  // (preventScroll) to the first displayed of #exploreBtn (where the card is found again), the verdict's toggle (the bar is
  // hidden by the review pill or the keyboard) and #planVerdict itself (given tabindex="-1" when it has none), so the focus
  // never falls to <body>. Above 820 px, for an open card, or a card still displayed (pinned), nothing changes.
  function closedOffPage(el, active) {
    if (el.open || !isPhone() || phoneScreen !== 'dashboard' || el.getClientRects().length) return;
    if (!active || !el.contains(active)) return;
    const shown = (t) => !!t && t.getClientRects().length > 0;
    const verdict = document.getElementById('planVerdict');
    const target = [document.getElementById('exploreBtn'), document.querySelector('#planVerdict .banner-toggle'), verdict].find(shown);
    if (!target) return;
    if (target === verdict && !verdict.hasAttribute('tabindex')) verdict.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }

  // An arrow (dir -1 up, 1 down) in the same stroke style, for the ↑ ↓ beside the pins.
  function arrowIcon(dir) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
    for (const d of dir < 0 ? ['M12 19V5', 'M6 11l6-6 6 6'] : ['M12 5v14', 'M6 13l6 6 6-6']) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }
  // A pin drawn in the rail's stroke style (the header pins and the Layout list's).
  export function pinIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '16', height: '16', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(k, v);
    for (const d of ['M9 3h6l-1 6 3.5 3.5h-11L10 9z', 'M12 12.5V21']) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }
  // The pin in a card's header: a div card's in its .result-head (the main chart's beside its toolbar buttons), a <details>
  // card's right after its <summary>, absolutely placed at the card's top right (a closed <details> does not render it, so a
  // tile or a closed bar carries no control). A click pins or unpins the card; the focus stays on the button (placeCards gives
  // it back with preventScroll after the move), and the card, which jumped to the top or back to its slot, is scrolled into
  // view (the scroll margin keeps it below the sticky bars). A pin from the Layout list does not scroll the page.
  function addHeaderPin(e) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card-pin';
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', `Pin ${e.title} to the top`);
    btn.title = `Pin ${e.title} to the top`;
    btn.append(pinIcon());
    btn.addEventListener('click', () => {
      setCardPinned(e.id, !cardPrefs?.pinned.includes(e.id));
      // An open shelf card that the unpin closed (the phone) is leaving the page: nothing to scroll to.
      if (e.el.tagName !== 'DETAILS' || e.el.open) e.el.scrollIntoView({ block: 'nearest' });
    });
    const summary = e.el.tagName === 'DETAILS' ? e.el.querySelector(':scope > summary') : null;
    if (summary) summary.after(btn);
    else {
      const head = e.el.querySelector(':scope > .result-head');
      if (!head) return;
      // The main chart's head holds its legend and toolbar buttons in a flex box on the right: the pin goes last in it.
      (head.querySelector('#chartExpandBtn')?.parentElement ?? head).append(btn);
    }
    headerPins.set(e.id, btn);
    // ↑ ↓ just before the pin (the phone's reorder of the pinned cards; displayed only on the phone's dashboard while the card
    // is `card-movable`). A tap moves the card one step among the pinned ones (moveCard): the focus stays on the button
    // (placeCards gives it back) and the card is scrolled into view; an aria-disabled one does nothing.
    const pair = [-1, 1].map((dir) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `card-move ${dir < 0 ? 'card-move-up' : 'card-move-down'}`;
      const label = `Move ${e.title} ${dir < 0 ? 'up' : 'down'}`;
      b.setAttribute('aria-label', label);
      b.title = label;
      b.setAttribute('aria-disabled', 'true');
      b.append(arrowIcon(dir));
      b.addEventListener('click', () => {
        if (b.getAttribute('aria-disabled') === 'true') return;
        if (moveCard(e.id, dir)) e.el.scrollIntoView({ block: 'nearest' });
      });
      return b;
    });
    btn.before(...pair);
    headerMoves.set(e.id, pair);
  }
  // `.content.cards-wide` while .content is at least WIDE_MIN px wide: a Half card takes one of two columns only then. When the
  // class flips and a Half card is displayed among .content's children, one render() in the next frame (coalesced): the charts
  // measure their wrap. With no Half card the flip changes no width and renders nothing (a load with the panel closed costs no
  // extra render). During the panel's column transition the class may flip once mid-animation and render before the
  // transitionend render: harmless.
  function syncCardsWide(content, width) {
    const wide = width >= WIDE_MIN;
    if (content.classList.contains('cards-wide') === wide) return;
    content.classList.toggle('cards-wide', wide);
    if (wideFrame || !cardEntries().some((e) => e.el.dataset.width === 'half' && e.el.parentElement === content && isCardDisplayed(e.id))) return;
    wideFrame = requestAnimationFrame(() => {
      wideFrame = 0;
      render();
    });
  }

  // Start-up: resolves the entries (before the lines exist, so a summary's title never includes one), loads the card
  // preferences (the layout value is read by loadLayoutPrefs() earlier in start-up), gives each shelf card's
  // summary its line and a `toggle` listener that places the cards, then places them and writes the lines. The listener is a
  // capture one, so it runs before the card's own `toggle` listeners (at the target, capture listeners come first) whichever
  // module added them earlier: an opened card is moved before it renders, and a canvas it sizes from its box (Market
  // scenario's) is drawn at its final width, not at the shelf's, which can differ by a subpixel track. Every card gets its header
  // pin, and a ResizeObserver on .content (where there is one) keeps `.content.cards-wide`. The class is first set by
  // syncCardsWideNow(), which main.js calls right after wireInputRail() (a saved closed panel widens .content, so the
  // measurement waits for the panel state) (not a container query: that implies layout containment, which would make .content the containing block of
  // the expanded chart and the Sankey overlay, both position:fixed).
  export function wireCardLayout() {
    headerPins = new Map();
    headerMoves = new Map();
    for (const e of cardEntries()) {
      addHeaderPin(e);
      if (!e.shelf) continue;
      const summary = e.el.querySelector(':scope > summary');
      if (summary && !summary.querySelector(':scope > .shelf-line')) {
        const line = document.createElement('span');
        line.className = 'shelf-line';
        summary.append(line);
      }
      e.el.addEventListener('toggle', (ev) => {
        // A nested <details> inside the card toggles too (the event does not bubble, but a capture listener sees it).
        if (ev.target !== e.el) return;
        // Closed by its own summary on the phone's card screen: back to Explore (the screen change closes nothing more, and
        // the placement below puts the card back on the hidden shelf).
        if (isPhone() && phoneScreen === 'card' && ev.target.id === cardScreenId() && !e.el.open) closeCardScreen();
        const active = document.activeElement;
        const leftCardScreen = closedByCardScreen.delete(e.el);
        placeCards();
        // A card closed on the phone went back to the hidden shelf (no rects): nothing to keep in view. Nor for a card the card
        // screen closed as it was left (on a crossing of 820 px the desktop keeps its scroll position).
        if (!leftCardScreen && e.el.getClientRects().length) keepInView(e.el);
        closedOffPage(e.el, active);
      }, { capture: true });
    }
    // Leaving the phone's card screen: a shelf card it showed that is not pinned, or that the person hid (pinned too: a hidden
    // card must not stay open and keep drawing), is closed, which puts it back on the hidden shelf (its `toggle`, above, places
    // it; phoneScreen is no longer 'card' by then); any other card is left as it is.
    document.addEventListener('phone-screen-change', (ev) => {
      if (ev.detail?.from !== 'card') return;
      const e = entryOf(ev.detail.card);
      if (e && e.shelf && e.el.tagName === 'DETAILS' && e.el.open && (!pinnedIds().includes(e.id) || isCardHidden(e.id))) {
        closedByCardScreen.add(e.el);
        e.el.open = false;
      }
    });
    // A registered card's `hidden` written by its renderer (a conditional card that appeared or went) re-syncs the pairs.
    if (window.MutationObserver) {
      const watch = new MutationObserver(() => syncMoveButtons());
      for (const e of cardEntries()) watch.observe(e.el, { attributes: true, attributeFilter: ['hidden'] });
    }
    loadCardPrefs();
    placeCards();
    refreshShelfLines();
    const content = document.querySelector('.content');
    if (content) {
      if (window.ResizeObserver) new ResizeObserver((list) => syncCardsWide(content, list[list.length - 1].contentRect.width)).observe(content);
    }
  }
  // Measures .content and sets `.content.cards-wide`, with no render: called once from main.js after wireInputRail() has applied
  // a saved panel state, so the first render already has the class (the observer keeps it after that).
  // The workspace's column transition is switched off for the read (a transition just started by the panel state would give a
  // width part-way to its end) and the style put back at once: with no change of computed style after the read, none starts.
  export function syncCardsWideNow() {
    const content = document.querySelector('.content');
    if (!content) return;
    const workspace = content.closest('.workspace');
    if (workspace) workspace.style.transition = 'none';
    const width = content.getBoundingClientRect().width;
    if (workspace) workspace.style.transition = '';
    content.classList.toggle('cards-wide', width >= WIDE_MIN);
  }
