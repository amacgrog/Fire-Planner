// The result cards: the registry, their places on the page, the tool shelf, the card preferences and showing a card a link points at

import { planReady } from '../plans/plan-ready.js';
import { openSetupPanel } from '../plans/setup-panel.js';
import { cardScreenId, closeCardScreen, phoneScreen, setMobileView } from './mobile-view.js';
import { isPhone, onPhoneChange } from './phone-only.js';
import { GAP, buildBands, resizeTrack, spanOf, trackOf, widthOf } from './card-bands.js';
import { layoutPrefs, saveLayoutPrefs } from './layout-prefs.js';
import { render } from '#country/ui/seam-render';

  // Every result card below the headline tiles, in the default order (one shared list; an entry whose element is not in this
  // planner's page, the US-only claiming card in Canada, is skipped). `shelf`: a closed one is a small tile
  // on a tool shelf. `title: null` reads the card's <summary> (the bracket search's title is per country). `hide`, `widths` and
  // `heights` are the layout list's options (used from PR 3b), kept here so one entry says everything about a card. The
  // timeline table sits above the tools (owner), so the six tools share one shelf.
  export const CARD_REGISTRY = [
    { id: 'moreResultsCard', title: 'More results', shelf: false, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'scenarioCompareCard', title: 'Scenario comparison', shelf: false, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'mainChartCard', title: 'Main chart', shelf: false, hide: false, widths: ['full', 'half', 'wide'], heights: ['compact', 'standard', 'tall'] },
    { id: 'overlayCard', title: 'Scenario overlay', shelf: false, hide: true, widths: ['full', 'half', 'wide'], heights: ['compact', 'standard', 'tall'] },
    { id: 'timelineTableCard', title: 'Retirement timeline table', shelf: false, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'rothOptimizerCard', title: null, shelf: true, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'claimingCard', title: 'When to claim Social Security', shelf: true, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'cppClaimingCard', title: 'When to start CPP and OAS', shelf: true, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'planOptimizerCard', title: 'Plan optimizer', shelf: true, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'marketScenarioCard', title: 'Market scenario', shelf: true, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'sankeyCard', title: 'Cash flow diagram', shelf: true, hide: true, widths: ['full', 'half', 'wide'] },
    { id: 'methodologyCard', title: 'Methodology & assumptions', shelf: true, hide: false, widths: ['full', 'half', 'wide'] },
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
  // The card preferences after loadCardPrefs(): { order, pinned, hidden: Set, size: { id: { w?, h?, c? } }, cols, placed, open }. `order` holds every
  // entry of this page (a pinned card's slot kept), `pinned` the pinned ones in pin order, `size` only what differs from the
  // defaults (Full width, Standard height; `h` may be a number of pixels, `c` is a narrow card's first column). `cols` is the
  // most columns the person asked for (null: two), `placed` the tools taken off the shelf to a place of their own, `open` the
  // tools off the shelf that were left open (reopened by a reload). Saved under the `cards` member of the layout value, `hidden` as a sorted array.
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
  // `.content` is at least this wide (px) for two and for three columns.
  const TWO_MIN = 880,
    THREE_MIN = 1350;
  // The height a chart can be dragged to (px).
  export const CHART_H = { min: 260, max: 800 };
  // How many columns .content has room for (1 to 3), from its last measured width, and the arrangement placeCards() last made
  // (buildBands()).
  let fitCols = 1,
    lastPlan = [];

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
  // Whether a tool stands on the page by itself, not on the shelf: pinned, or placed by the person (above 820 px only; the
  // phone shows no shelf and keeps its placed tools in Explore).
  function offShelf(id) {
    return !!cardPrefs && (cardPrefs.pinned.includes(id) || (cardPrefs.placed.has(id) && !isPhone()));
  }
  // The columns in use now, and the most a drag can use (two when there is room, also while the person has one).
  export function columnsNow() {
    return isPhone() ? 1 : Math.min(fitCols, cardPrefs?.cols ?? 2);
  }
  export function dragColumns() {
    return isPhone() ? 1 : Math.max(columnsNow(), Math.min(fitCols, 2));
  }
  export function cardPlan() {
    return lastPlan;
  }
  // The column button that is pressed: one while no card is narrow.
  export function chosenColumns() {
    if (!cardPrefs || cardPrefs.cols === 1 || !Object.values(cardPrefs.size).some((z) => z.w)) return 1;
    return cardPrefs.cols ?? 2;
  }
  // Every card in its order, the slot of a pinned one kept.
  function orderIds() {
    return cardPrefs ? cardPrefs.order : cardEntries().map((e) => e.id);
  }

  // The preferences of a default layout: the registry order, nothing pinned, hidden or sized.
  function defaultCardPrefs() {
    return { order: cardEntries().map((e) => e.id), pinned: [], hidden: new Set(), size: {}, cols: null, placed: new Set(), open: [] };
  }
  // A size value kept: `w` in the entry's widths and `h` in its heights, each only when it is not the default (Full, Standard).
  // Null for nothing kept.
  function cleanSize(entry, raw) {
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    if (raw.w !== 'full' && (entry.widths ?? []).includes(raw.w)) out.w = raw.w;
    if (out.w && Number.isInteger(raw.c) && raw.c >= 0 && raw.c <= 2) out.c = raw.c;
    if (raw.h !== 'standard' && (entry.heights ?? []).includes(raw.h)) out.h = raw.h;
    else if (entry.heights && Number.isFinite(raw.h)) out.h = Math.min(CHART_H.max, Math.max(CHART_H.min, Math.round(raw.h)));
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
      if ([1, 3].includes(raw.cols)) prefs.cols = raw.cols;
      prefs.placed = new Set(ids(raw.placed).filter((id) => byId.get(id).shelf));
      prefs.open = ids(raw.open).filter((id) => byId.get(id).shelf && !prefs.hidden.has(id) && (prefs.placed.has(id) || prefs.pinned.includes(id)));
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
      cardPrefs.cols === null &&
      cardPrefs.placed.size === 0 &&
      Object.keys(cardPrefs.size).length === 0 &&
      cardPrefs.order.length === reg.length &&
      cardPrefs.order.every((id, i) => id === reg[i].id)
    );
  }
  // The class and attributes of every card from the preferences: `card-user-hidden` (never the `hidden` attribute, which the
  // renderers own), `data-width="half" | "wide"` and, on a chart card, `data-height="compact" | "tall" | "custom"` with the custom height in
  // `--card-h` (none for the defaults).
  function applyCardPrefs() {
    for (const e of cardEntries()) {
      e.el.classList.toggle('card-user-hidden', cardPrefs.hidden.has(e.id));
      const size = cardPrefs.size[e.id];
      if (size?.w) e.el.dataset.width = size.w;
      else delete e.el.dataset.width;
      if (size?.h) e.el.dataset.height = typeof size.h === 'number' ? 'custom' : size.h;
      else delete e.el.dataset.height;
      if (typeof size?.h === 'number') e.el.style.setProperty('--card-h', `${size.h}px`);
      else e.el.style.removeProperty('--card-h');
      const pin = headerPins?.get(e.id);
      if (pin) {
        const on = cardPrefs.pinned.includes(e.id);
        pin.setAttribute('aria-pressed', String(on));
        pin.title = on ? `Unpin ${e.title}` : `Pin ${e.title} to the top`;
      }
    }
    document.querySelector('.content')?.classList.toggle('cards-three', chosenColumns() === 3);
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
  function savePrefs() {
    if (!isPhone()) cardPrefs.open = cardEntries().filter((e) => e.shelf && offShelf(e.id) && !isCardHidden(e.id) && e.el.open).map((e) => e.id);
    const value = { order: [...cardPrefs.order], pinned: [...cardPrefs.pinned], hidden: [...cardPrefs.hidden].sort(), size: JSON.parse(JSON.stringify(cardPrefs.size)) };
    if (cardPrefs.cols !== null) value.cols = cardPrefs.cols;
    if (cardPrefs.placed.size) value.placed = [...cardPrefs.placed].sort();
    if (cardPrefs.open.length) value.open = [...cardPrefs.open];
    saveLayoutPrefs({ cards: isDefaultLayout() ? null : value });
  }
  // After every setter: saved (an all-default layout as null, which keeps the value small), applied, placed, announced.
  function commitCardPrefs() {
    savePrefs();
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
      pinnedSet = new Set(cardPrefs.pinned),
      at = columnsNow() > 1 ? trackOf(lastPlan, id) : null;
    for (let j = list.indexOf(id) + dir; j >= 0 && j < list.length; j += dir) {
      if (!pinned && pinnedSet.has(list[j])) continue;
      // In a band only the cards of its own column count: passing one of another column would move nothing on the page.
      if (at && at.band.tracks.some((t) => t !== at.track && t.ids.includes(list[j]))) continue;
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
  // Sets a card's width (`w`: 'full' | 'half' | 'wide') and, for a chart card, height (`h`: 'compact' | 'standard' | 'tall' or a
  // number of pixels); a value outside the entry's widths / heights is ignored. Renders once (the charts measure their wrap).
  export function setCardSize(id, { w, h } = {}) {
    const e = entryOf(id);
    if (!e || !cardPrefs) return;
    const cur = cardPrefs.size[id] ?? {},
      next = { ...cur };
    if (w !== undefined && (e.widths ?? []).includes(w)) next.w = w;
    if (h !== undefined && ((e.heights ?? []).includes(h) || (e.heights && Number.isFinite(h)))) next.h = h;
    // A narrow card chosen while the person has one column: the columns come back, or the choice would show nothing.
    const widen = (w === 'half' || w === 'wide') && cardPrefs.cols === 1;
    const kept = cleanSize(e, next);
    if ((kept?.w ?? null) === (cur.w ?? null) && (kept?.h ?? null) === (cur.h ?? null) && !widen) return;
    if (widen) cardPrefs.cols = null;
    const size = { ...cardPrefs.size };
    if (kept) size[id] = kept;
    else delete size[id];
    cardPrefs.size = size;
    commitCardPrefs();
    render();
  }
  // Writes a card's columns: [c, c + s) of `cols`, full width dropping both.
  function writeSpan(id, c, s, cols) {
    const w = widthOf(s, cols),
      kept = cleanSize(entryOf(id), { ...cardPrefs.size[id], w, c }),
      size = { ...cardPrefs.size };
    if (kept) size[id] = kept;
    else delete size[id];
    cardPrefs.size = size;
  }
  // Before a card is put somewhere by hand: every narrow card whose column followed from the order keeps the one it has now, so
  // only the card that is moved moves.
  function holdColumns() {
    for (const band of lastPlan) {
      for (const t of band.tracks ?? []) {
        for (const id of t.ids) {
          const size = cardPrefs.size[id];
          if (size?.w && size.c === undefined) cardPrefs.size = { ...cardPrefs.size, [id]: { ...size, c: t.c } };
        }
      }
    }
  }
  // One column chosen gives way to an arrangement that needs more: a drop at a card's side, an edge, ← and →.
  function wantColumns() {
    holdColumns();
    if (cardPrefs.cols === 1) cardPrefs.cols = null;
  }
  // Gives a card the columns [c, c + s) of dragColumns() (its edge dragged). The cards stacked with it go along and a
  // neighbouring stack gives way (resizeTrack()); full width takes only the card itself. Returns whether anything changed.
  export function setCardSpan(id, c, s) {
    const cols = dragColumns();
    if (!entryOf(id) || !cardPrefs || cols < 2) return false;
    const at = columnsNow() > 1 ? trackOf(lastPlan, id) : null;
    if (at ? at.track.c === c && at.track.s === s : s >= cols) return false;
    wantColumns();
    const moves = at && s < cols ? resizeTrack(at, c, s, cols) : null;
    for (const m of moves ?? [{ id, c, s }]) writeSpan(m.id, m.c, m.s, cols);
    commitCardPrefs();
    render();
    return true;
  }
  // Takes a tool off its shelf where it stands open: after the shelf's tiles, or the shelf would be split around it.
  function takeOffShelf(id) {
    const last = shelfRun(id).at(-1);
    if (last !== id) {
      const order = cardPrefs.order.filter((x) => x !== id);
      order.splice(order.indexOf(last) + 1, 0, id);
      cardPrefs.order = order;
    }
    cardPrefs.placed.add(id);
  }
  // Moves a card one column sideways (dir -1 left, 1 right); a full card becomes one column wide at that side. A card alone in
  // its column changes places with the stack beside it, so that no column is left empty.
  export function moveCardSideways(id, dir) {
    const cols = dragColumns();
    if (!entryOf(id) || !cardPrefs || cols < 2) return false;
    const at = columnsNow() > 1 ? trackOf(lastPlan, id) : null,
      s = at ? at.track.s : 1,
      c = at ? at.track.c + dir : dir < 0 ? 0 : cols - 1;
    if (c < 0 || c + s > cols) return false;
    const next = at?.track.ids.length === 1 ? at.band.tracks.find((t) => (dir < 0 ? t.c + t.s === at.track.c : t.c === at.track.c + s)) : null;
    wantColumns();
    if (entryOf(id).shelf && !offShelf(id)) takeOffShelf(id);
    if (next) {
      for (const x of next.ids) writeSpan(x, dir < 0 ? next.c + s : at.track.c, next.s, cols);
      writeSpan(id, dir < 0 ? next.c : at.track.c + next.s, s, cols);
    } else writeSpan(id, c, s, cols);
    commitCardPrefs();
    render();
    return true;
  }
  // The unpinned cards around `id` that share its tool shelf (a run of `order`), or only itself for a card off the shelf.
  export function shelfRun(id) {
    const list = cardPrefs.order.filter((x) => !cardPrefs.pinned.includes(x)),
      onShelf = (x) => entryOf(x).shelf && !offShelf(x);
    let from = list.indexOf(id),
      to = from;
    if (from < 0 || !onShelf(id)) return [id];
    while (from > 0 && onShelf(list[from - 1])) from--;
    while (to < list.length - 1 && onShelf(list[to + 1])) to++;
    return list.slice(from, to + 1);
  }
  // Drops a card: before or after the card `target` (among the pinned ones when that is pinned; past a whole shelf when it is on
  // one), at the columns [c, c + s) of dragColumns(); `split` ({ c, s }) is what the target keeps when the card is dropped at its
  // side. A card that keeps the columns it is shown at keeps its saved width: a move in a narrower window is a change of order only.
  // A tool dropped on the page, or with a card dropped at its side, is `placed`: it stays there, open or closed, until it goes
  // back to the shelf.
  export function dropCard(id, { target, after, c, s, split }) {
    const e = entryOf(id),
      cols = dragColumns();
    if (!e || !cardPrefs || !entryOf(target)) return;
    const at = columnsNow() > 1 ? trackOf(lastPlan, id)?.track : null,
      stays = at ? at.c === c && at.s === s : s >= cols;
    // An open tool let go where it stands, the last thing under its own shelf: still on the shelf.
    if (e.shelf && !offShelf(id) && stays && !split && after) {
      const run = shelfRun(id);
      if (run.includes(target) && !run.slice(run.indexOf(id) + 1).some((x) => entryOf(x).el.open && isCardDisplayed(x))) return;
    }
    if (split) wantColumns();
    else holdColumns();
    if (target !== id) {
      if (split && entryOf(target).shelf && !offShelf(target)) takeOffShelf(target);
      const run = shelfRun(target).filter((x) => x !== id),
        beside = after ? run[run.length - 1] : run[0];
      const toPinned = cardPrefs.pinned.includes(target);
      cardPrefs.pinned = cardPrefs.pinned.filter((x) => x !== id);
      const list = (toPinned ? cardPrefs.pinned : cardPrefs.order).filter((x) => x !== id);
      list.splice(list.indexOf(beside) + (after ? 1 : 0), 0, id);
      if (toPinned) cardPrefs.pinned = list;
      else cardPrefs.order = list;
      if (split) writeSpan(target, split.c, split.s, cols);
    }
    if (e.shelf && !cardPrefs.pinned.includes(id)) cardPrefs.placed.add(id);
    if (!stays) writeSpan(id, c, s, cols);
    commitCardPrefs();
    render();
  }
  // Whether a tool is off the shelf by the person's placing, and back to the shelf (its place in `order` returns to the other
  // tools', its width to Full).
  export function isCardPlaced(id) {
    return !!cardPrefs?.placed.has(id);
  }
  export function returnToShelf(id) {
    const e = entryOf(id);
    if (!e?.shelf || !cardPrefs || !offShelf(id)) return;
    holdColumns();
    cardPrefs.placed.delete(id);
    cardPrefs.pinned = cardPrefs.pinned.filter((x) => x !== id);
    const order = cardPrefs.order.filter((x) => x !== id),
      reg = cardEntries().filter((x) => x.shelf && x.id !== id && !offShelf(x.id)).map((x) => x.id),
      mine = cardEntries().findIndex((x) => x.id === id);
    // Before the first tool on the shelf that comes after it in the registry, else after the last one, else at the end.
    const later = reg.find((x) => cardEntries().findIndex((y) => y.id === x) > mine);
    order.splice(later ? order.indexOf(later) : reg.length ? order.indexOf(reg[reg.length - 1]) + 1 : order.length, 0, id);
    cardPrefs.order = order;
    writeSpan(id, 0, 3, 3);
    commitCardPrefs();
    render();
  }
  // The column buttons. One: every card at full width, the arrangement kept for later. Two or three: the arrangement the person
  // had at that count (kept until the page is closed), else the one there is, when it already reaches the last column, else a ready-made one: the main chart leads the first column, More results and the
  // tables fill the others, and the tools the person took off the shelf are dealt out in turn.
  const READY_MADE = {
    2: { scenarioCompareCard: 0, mainChartCard: 0, overlayCard: 0, moreResultsCard: 1, timelineTableCard: 1 },
    3: { mainChartCard: 0, overlayCard: 0, scenarioCompareCard: 1, moreResultsCard: 1, timelineTableCard: 2 },
  };
  // The widths left behind at two and at three columns, and the count the present widths were made for while one column shows.
  let leftWidths = {},
    madeFor = 2;
  export function setColumns(n) {
    if (!cardPrefs || ![1, 2, 3].includes(n) || (n === chosenColumns() && (n > 1 || cardPrefs.cols !== 3))) return;
    const from = cardPrefs.cols === 1 ? madeFor : (cardPrefs.cols ?? 2),
      widths = Object.entries(cardPrefs.size).filter(([, z]) => z.w);
    if (n === 1) madeFor = from;
    else if (widths.length) leftWidths[from] = widths;
    cardPrefs.cols = n === 3 || (n === 1 && Object.values(cardPrefs.size).some((z) => z.w)) ? n : null;
    if (n > 1) {
      const narrow = Object.values(cardPrefs.size).filter((z) => z.w);
      const reaches = narrow.some((z) => (z.c ?? n - 1) + spanOf(z.w, n) >= n && (n === 2 || z.c !== undefined));
      if (n !== from && leftWidths[n]) {
        for (const e of cardEntries()) writeSpan(e.id, 0, 3, 3);
        for (const [id, z] of leftWidths[n]) {
          if (entryOf(id).shelf && !offShelf(id)) continue;
          cardPrefs.size = { ...cardPrefs.size, [id]: cleanSize(entryOf(id), { ...cardPrefs.size[id], w: z.w, c: z.c }) };
        }
      } else if (!reaches) {
        let turn = 0;
        for (const e of cardEntries()) {
          if (e.shelf && !offShelf(e.id)) continue;
          writeSpan(e.id, READY_MADE[n][e.id] ?? turn++ % n, 1, n);
        }
      }
    }
    if (isDefaultLayout()) cardPrefs = defaultCardPrefs();
    commitCardPrefs();
    render();
  }
  // Back to the default layout (the `cards` member only; the open section is kept). Not an edit: no undo entry, no toast.
  // Renders once when a card was hidden or sized or the columns changed (it is drawn again, at its default size), with .content's aria-live off for
  // that frame.
  export function resetCardLayout() {
    if (!cardPrefs) return;
    leftWidths = {};
    if (isDefaultLayout()) return;
    const redraw = cardPrefs.hidden.size > 0 || cardPrefs.cols !== null || Object.keys(cardPrefs.size).length > 0;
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
  export function expandedNow() {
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

  // The `index`th direct child of `parent` with class `cls`, or a new one (reused, so cards that stay do not move).
  function wrapperAt(parent, index, cls) {
    const found = [...parent.children].filter((el) => el.classList.contains(cls))[index];
    if (found) return found;
    const el = document.createElement('div');
    el.className = cls;
    return el;
  }

  // Puts every registered card in its place: the pinned cards, then the rest of the order. Each run of consecutive shelf cards
  // that are not pinned becomes a .tool-shelf holding its closed members (tiles) in run order, then its open members, full width,
  // in run order. Narrow cards go side by side: `.card-band` holds a run of them, one `.card-col` stack per track
  // (buildBands()); with every card full, or one column, there is no such wrapper. The list goes right after .metrics-primary; the footer note and anything after the cards are untouched.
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
    const items = [],
      runs = [];
    let run = null;
    const card = (e) => ({ id: e.id, el: e.el, w: cardPrefs?.size[e.id]?.w, c: cardPrefs?.size[e.id]?.c, shown: isCardDisplayed(e.id) });
    for (const id of sequence) {
      const e = byId.get(id);
      if (e.shelf && !offShelf(id)) {
        if (run === null) {
          run = { shelf: shelfAt(content, runs.length), closed: [], open: [] };
          runs.push(run);
          items.push({ id: run.shelf, el: run.shelf, shown: true });
        }
        if (e.el.open) run.open.push(card(e));
        else run.closed.push(e.el);
        continue;
      }
      if (run !== null) items.push(...run.open);
      run = null;
      items.push(card(e));
    }
    if (run !== null) items.push(...run.open);
    const cols = columnsNow(),
      elOf = new Map(items.map((i) => [i.id, i.el])),
      bands = [];
    lastPlan = buildBands(items, cols);
    const top = lastPlan.map((p) => {
      if (!p.tracks) return elOf.get(p.id);
      const el = wrapperAt(content, bands.length, 'card-band');
      el.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
      bands.push({ el, tracks: p.tracks });
      return el;
    });

    const active = document.activeElement;
    const beforeMove = quietContent;
    let moved = arrange(content, anchor, top, beforeMove);
    for (const r of runs) if (arrange(r.shelf, null, r.closed, beforeMove)) moved = true;
    for (const band of bands) {
      const stacks = band.tracks.map((t, i) => {
        const el = wrapperAt(band.el, i, 'card-col');
        el.style.gridColumn = `${t.c + 1} / span ${t.s}`;
        return el;
      });
      if (arrange(band.el, null, stacks, beforeMove)) moved = true;
      band.tracks.forEach((t, i) => {
        if (arrange(stacks[i], null, t.ids.map((id) => elOf.get(id)), beforeMove)) moved = true;
      });
    }
    // Every card is in its place now, so a wrapper past the ones in use is empty.
    for (const cls of ['.card-col', '.card-band']) for (const el of content.querySelectorAll(cls)) if (!el.children.length) el.remove();
    const used = new Set(runs.map((r) => r.shelf));
    for (const shelf of content.querySelectorAll(':scope > .tool-shelf')) if (!used.has(shelf)) shelf.remove();
    if (moved && active && active.isConnected && document.activeElement !== active) active.focus({ preventScroll: true });
    syncColumnClasses(content, content.getBoundingClientRect().width);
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
    // A plan that still needs answers has no card to show: the list of what is missing instead.
    if (!planReady()) {
      openSetupPanel();
      return null;
    }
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
  // `.content.cards-wide` while two or more columns are in use; `.cards-tight` while one of them is narrow for the main chart's
  // toolbar. Returns whether the number of columns changed.
  function measureColumns(content, width) {
    const before = columnsNow();
    fitCols = width >= THREE_MIN ? 3 : width >= TWO_MIN ? 2 : 1;
    syncColumnClasses(content, width);
    return columnsNow() !== before;
  }
  function syncColumnClasses(content, width) {
    const cols = columnsNow();
    content.classList.toggle('cards-wide', cols > 1);
    // One column chosen where two have room: the edges still work (a drag brings the columns back).
    content.classList.toggle('cards-can-split', cols < 2 && dragColumns() > 1);
    content.classList.toggle('cards-tight', cols > 1 && (width - GAP * (cols - 1)) / cols < 560);
  }
  // From the ResizeObserver. When the number of columns changes, the cards are placed again in the next frame and, with a narrow
  // card displayed, one render() follows (the charts measure their wrap). With none, no width changes and nothing is rendered.
  function syncCardsWide(content, width) {
    if (!measureColumns(content, width) || wideFrame) return;
    wideFrame = requestAnimationFrame(() => {
      wideFrame = 0;
      placeCards();
      if (cardEntries().some((e) => e.el.dataset.width && isCardDisplayed(e.id))) render();
      document.dispatchEvent(new CustomEvent('card-layout-change'));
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
        // A tool off the shelf is reopened by a reload when it was left open.
        if (offShelf(e.id) && !isPhone()) savePrefs();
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
      // The renderers write `hidden` on every render: the cards are placed again only when one came or went among columns.
      const shownNow = () => cardEntries().map((e) => (e.el.hidden ? '0' : '1')).join('');
      let seen = shownNow();
      const watch = new MutationObserver(() => {
        const now = shownNow();
        if (now !== seen && columnsNow() > 1 && chosenColumns() > 1) {
          placeCards();
          // One that appeared was drawn before it had its column's width.
          if (cardEntries().some((e, i) => now[i] === '1' && seen[i] === '0' && trackOf(lastPlan, e.id))) {
            seen = now;
            render();
          }
        }
        seen = now;
        syncMoveButtons();
      });
      for (const e of cardEntries()) watch.observe(e.el, { attributes: true, attributeFilter: ['hidden'] });
    }
    loadCardPrefs();
    if (!isPhone()) for (const id of cardPrefs.open) entryOf(id).el.open = true;
    placeCards();
    refreshShelfLines();
    // Placed tools leave the page on the phone and come back above 820 px.
    onPhoneChange(() => placeCards());
    const content = document.querySelector('.content');
    if (content) {
      if (window.ResizeObserver) new ResizeObserver((list) => syncCardsWide(content, list[list.length - 1].contentRect.width)).observe(content);
    }
  }
  // Measures .content, sets `.content.cards-wide` and places the cards in their columns, with no render: called once from main.js after wireInputRail() has applied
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
    if (measureColumns(content, width)) placeCards();
  }
