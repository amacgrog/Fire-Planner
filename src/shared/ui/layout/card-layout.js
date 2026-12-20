// The result cards: the registry, their places on the page, the tool shelf and showing a card a link points at

import { setMobileView } from './mobile-view.js';

  // Every result card below the headline tiles, in the default order (one shared list; an entry whose element is not in this
  // planner's page, the US-only claiming and plan optimizer cards in Canada, is skipped). `shelf`: a closed one is a small tile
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
    { id: 'planOptimizerCard', title: 'Plan optimizer', shelf: true, hide: true, widths: ['full'] },
    { id: 'marketScenarioCard', title: 'Market scenario', shelf: true, hide: true, widths: ['full', 'half'] },
    { id: 'sankeyCard', title: 'Cash flow diagram', shelf: true, hide: true, widths: ['full', 'half'] },
    { id: 'methodologyCard', title: 'Methodology & assumptions', shelf: true, hide: false, widths: ['full'] },
  ];
  // A tile's dynamic line: [the box that is shown while there is one, the element holding its text]. Every other tile shows
  // its summary's data-shelf-line.
  const DYNAMIC_LINES = {
    claimingCard: ['claimingStatus', 'claimingStatusLine'],
    planOptimizerCard: ['planOptimizerStatus', 'planOptimizerStatusText'],
  };

  // The entries present in this page, filled on the first call of cardEntries() (a cycle-safe module `let`, never a computed
  // initializer).
  let entries = null;
  // A restore of .content's aria-live is waiting for its animation frame.
  let livePending = false;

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
  // The pinned cards, in pin order (none until the preferences of PR 3b).
  function pinnedIds() {
    return [];
  }
  // Every card in its order, the slot of a pinned one kept (the registry order until the preferences of PR 3b).
  function orderIds() {
    return cardEntries().map((e) => e.id);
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
    const beforeMove = () => {
      content.setAttribute('aria-live', 'off');
      if (livePending) return;
      livePending = true;
      // After the mutation records of the moves are delivered.
      requestAnimationFrame(() => {
        livePending = false;
        content.setAttribute('aria-live', 'polite');
      });
    };
    let moved = arrange(content, anchor, top, beforeMove);
    for (const r of runs) if (arrange(r.shelf, null, r.closed, beforeMove)) moved = true;
    const used = new Set(runs.map((r) => r.shelf));
    for (const shelf of content.querySelectorAll(':scope > .tool-shelf')) if (!used.has(shelf)) shelf.remove();
    if (moved && active && active.isConnected && document.activeElement !== active) active.focus({ preventScroll: true });
  }

  // Writes each tile's line: the card's dynamic line while it has one, else its summary's data-shelf-line. A write only when
  // the text changed. Called from the full render and the deferred pass (never the light render).
  export function refreshShelfLines() {
    for (const e of cardEntries()) {
      if (!e.shelf) continue;
      const summary = e.el.querySelector(':scope > summary'),
        line = summary?.querySelector(':scope > .shelf-line');
      if (!line) continue;
      let text = summary.dataset.shelfLine || '';
      const dyn = DYNAMIC_LINES[e.id];
      if (dyn) {
        const box = document.getElementById(dyn[0]),
          src = document.getElementById(dyn[1]);
        if (box && src && !box.hidden && src.textContent.trim()) text = src.textContent.trim();
      }
      if (line.textContent !== text) line.textContent = text;
    }
  }

  // Shows a card a link points at: the dashboard on a phone, the card opened and placed (synchronously, so the `toggle` event's
  // own placement later finds nothing to move), scrolled to below the sticky bars and flashed. Returns the element, or null for
  // a card that is not in this page or whose `hidden` attribute is set (a conditional card that is absent: nothing to scroll to).
  export function revealCard(id, { flash = true } = {}) {
    const el = document.getElementById(id);
    if (!el) return null;
    setMobileView('dashboard');
    if (el.hidden) return null;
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
  // scrolled to the nearest edge. Nothing moves when it is already in view, or while a card is expanded (placeCards did nothing).
  function keepInView(el) {
    if (expandedNow() || !el.getClientRects().length) return;
    const bar = document.getElementById('planStatusBar'),
      barBottom = bar && bar.getClientRects().length ? bar.getBoundingClientRect().bottom : 0,
      r = el.getBoundingClientRect();
    if (el.open) {
      if (r.top < barBottom - 0.5 || r.top >= window.innerHeight) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } else if (r.bottom <= barBottom || r.top >= window.innerHeight) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  // Start-up: resolves the entries (before the lines exist, so a summary's title never includes one), gives each shelf card's
  // summary its line and a `toggle` listener that places the cards, then places them and writes the lines. The listener is a
  // capture one, so it runs before the card's own `toggle` listeners (at the target, capture listeners come first) whichever
  // module added them earlier: an opened card is moved before it renders, and a canvas it sizes from its box (Market
  // scenario's) is drawn at its final width, not at the shelf's, which can differ by a subpixel track.
  export function wireCardLayout() {
    for (const e of cardEntries()) {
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
        placeCards();
        keepInView(e.el);
      }, { capture: true });
    }
    placeCards();
    refreshShelfLines();
  }
