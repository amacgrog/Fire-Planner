// Explore, the phone's results menu: a full-screen grid of tiles for the goals, "Fill these in next", the result cards and Layout

import { chosenGoals } from '../../core/inputs/guidance-scope.js';
import { state } from '../../core/store.js';
import { openGoalsDialog } from '../results/goals-dialog.js';
import { setGuidanceListOpen } from '../results/guidance.js';
import { setOpenSection } from '../inputs/category-rail.js';
import { cardEntries, cardLayoutSummary, cardLine, cardWhen, isCardHidden, placeCards } from './card-layout.js';
import { cardScreenId, closeCardScreen, phoneScreen, showCardScreen, showPhoneScreen } from './mobile-view.js';
import { isPhone } from './phone-only.js';

  // The screen itself (#exploreScreen, phoneScreen 'explore', its history entry, its back button and its focus) is
  // mobile-view.js's; this module fills #exploreTiles and acts on a tile. Every listener here acts only while isPhone()
  // (phone-only.js): showPhoneScreen dispatches phone-screen-change above 820 px too, and nothing is built above 820 px.
  //
  // The tiles, in this order: Goals, Fill these in next, every registry card (cardEntries(), registry order) but the main chart
  // and More results and but a card the person hid, then Layout. A card whose `hidden` attribute is set (a conditional card
  // that is absent: the overlay and the comparison with nothing compared, the bracket search with the ladder off, ...) gives a
  // dimmed tile (aria-disabled, the card's data-card-when as its line; a tap does nothing). In example mode
  // (#workspace.example-mode, where the guidance card is hidden by CSS) Goals and Fill these in next are dimmed the same way.
  // The tiles are built on every arrival (paintExplore) and rebuilt on card-layout-change; every other change while Explore
  // shows (a render, the guidance job, a goal, the pop-up's close, a Reset from the top bar) rewrites the lines and the dimmed
  // state in place (refreshExploreLines), so the focused tile and the pop-up's opener stay connected.
  // A card tile and Fill these in next open their card on the card screen (mobile-view.js showCardScreen), over Explore; Goals
  // opens its pop-up over Explore.

  // The icons (the sprite in exploreScreen.html, plus the rail's i-markets and i-layout), by key or card id; a card with none
  // gets i-layout.
  const ICONS = {
    goals: 'i-goals',
    fill: 'i-fill',
    layout: 'i-layout',
    scenarioCompareCard: 'i-compare',
    overlayCard: 'i-overlay',
    timelineTableCard: 'i-table',
    rothOptimizerCard: 'i-bracket',
    claimingCard: 'i-claim',
    planOptimizerCard: 'i-optimizer',
    marketScenarioCard: 'i-markets',
    sankeyCard: 'i-flow',
    methodologyCard: 'i-method',
  };
  // The cards that are never a tile: the main chart is the dashboard itself, More results is not a tool.
  const NOT_TILES = ['mainChartCard', 'moreResultsCard'];
  const EXAMPLE_LINE = 'Once you enter your numbers';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function exampleMode() {
    return !!document.getElementById('workspace')?.classList.contains('example-mode');
  }
  // The cards that get a tile, in registry order.
  function tileCards() {
    return cardEntries().filter((e) => !NOT_TILES.includes(e.id) && !isCardHidden(e.id));
  }
  // "Fill these in next"'s line: the card's count without its brackets, or its list's one line while nothing is estimated
  // (data-none), or a placeholder until the guidance job has written the count.
  function fillLine() {
    const card = document.getElementById('guidanceCard');
    if (card?.hasAttribute('data-none')) {
      const text = document.getElementById('guidanceList')?.textContent.trim();
      if (text) return text;
    }
    const count = (document.getElementById('guidanceCount')?.textContent ?? '').trim().replace(/^\(|\)$/g, '').trim();
    return count || 'Fields still on an estimate';
  }
  function goalsLine() {
    const n = chosenGoals(state).length;
    return n === 0 ? 'Pick what you want answered' : `${n} chosen`;
  }
  // A tile's { name, line, off } now; null for a card key that no longer has a tile.
  function tileInfo(key) {
    if (key === 'goals' || key === 'fill') {
      const off = exampleMode();
      return { name: key === 'goals' ? 'Goals' : 'Fill these in next', off, line: off ? EXAMPLE_LINE : key === 'goals' ? goalsLine() : fillLine() };
    }
    if (key === 'layout') return { name: 'Layout', off: false, line: cardLayoutSummary() };
    const e = cardEntries().find((x) => x.id === key);
    if (!e) return null;
    const off = e.el.hidden;
    return { name: e.title, off, line: off ? cardWhen(e) || 'Not shown with your current inputs' : cardLine(e) };
  }
  function setOff(tile, off) {
    if ((tile.getAttribute('aria-disabled') === 'true') !== off) {
      if (off) tile.setAttribute('aria-disabled', 'true');
      else tile.removeAttribute('aria-disabled');
    }
    if (tile.classList.contains('explore-tile-off') !== off) tile.classList.toggle('explore-tile-off', off);
  }
  function buildTile(key, info) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'explore-tile';
    tile.dataset.explore = key;
    tile.setAttribute('aria-labelledby', `exploreName-${key}`);
    tile.setAttribute('aria-describedby', `exploreLine-${key}`);
    const svg = document.createElementNS(SVG_NS, 'svg');
    for (const [k, v] of Object.entries({ class: 'rail-icon', 'aria-hidden': 'true', focusable: 'false', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) svg.setAttribute(k, v);
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', `#${ICONS[key] ?? 'i-layout'}`);
    svg.append(use);
    const name = document.createElement('span');
    name.className = 'explore-name';
    name.id = `exploreName-${key}`;
    name.textContent = info.name;
    const line = document.createElement('span');
    line.className = 'explore-line';
    line.id = `exploreLine-${key}`;
    line.textContent = info.line;
    tile.append(svg, name, line);
    setOff(tile, info.off);
    return tile;
  }

  // Rebuilds #exploreTiles' children from the current cards and preferences.
  export function paintExplore() {
    const grid = document.getElementById('exploreTiles');
    if (!grid) return;
    const keys = ['goals', 'fill', ...tileCards().map((e) => e.id), 'layout'];
    grid.replaceChildren(...keys.map((key) => buildTile(key, tileInfo(key))));
  }
  // Rewrites each existing tile's line and dimmed state in place, a write only when it changed.
  export function refreshExploreLines() {
    const grid = document.getElementById('exploreTiles');
    if (!grid) return;
    for (const tile of grid.querySelectorAll(':scope > .explore-tile')) {
      const info = tileInfo(tile.dataset.explore);
      if (!info) continue;
      const line = tile.querySelector('.explore-line');
      if (line && line.textContent !== info.line) line.textContent = info.line;
      setOff(tile, info.off);
    }
  }

  // A tap on a tile (a dimmed one does nothing).
  function act(tile) {
    if (tile.getAttribute('aria-disabled') === 'true') return;
    const key = tile.dataset.explore;
    if (key === 'goals') {
      openGoalsDialog(tile);
      return;
    }
    // Fill these in next: the guidance card on the card screen, its list open (data-open, kept when the screen is left).
    if (key === 'fill') {
      setGuidanceListOpen(true);
      showCardScreen('guidanceCard', 'Fill these in next', 'fill');
      return;
    }
    // Layout: the Layout section's screen, its back button "‹ Explore" (mobile-view.js's sectionFrom).
    if (key === 'layout') {
      setOpenSection('layout', { openLone: true });
      showPhoneScreen('section');
      return;
    }
    // A card: opened (a <details> card) and placed at once, so it is a direct child of .content (not on the hidden shelf), then
    // shown alone on the card screen. No scroll, no flash, no change of the card preferences. (While the chart is expanded
    // placeCards() does nothing, but Explore cannot be reached then.)
    const e = cardEntries().find((x) => x.id === key);
    if (!e || e.el.hidden) return;
    if (e.el.tagName === 'DETAILS' && !e.el.open) e.el.open = true;
    placeCards();
    showCardScreen(key, e.title);
  }

  // Called once from main.js, right after wirePhoneInputs().
  export function wireExplore() {
    const showing = () => isPhone() && phoneScreen === 'explore';
    document.addEventListener('phone-screen-change', (e) => {
      if (isPhone() && e.detail?.screen === 'explore') paintExplore();
    });
    for (const type of ['card-lines-change', 'guidance-change', 'goals-dialog-close']) {
      document.addEventListener(type, () => {
        if (showing()) refreshExploreLines();
      });
    }
    // The card the card screen shows went away (Undo or Reset flipped its `hidden`, or the page went back to example mode,
    // where the guidance card is hidden): back to Explore.
    for (const type of ['card-lines-change', 'guidance-change']) {
      document.addEventListener(type, () => {
        if (!isPhone() || phoneScreen !== 'card') return;
        const el = document.getElementById(cardScreenId());
        if (!el || el.hidden || (el.id === 'guidanceCard' && exampleMode())) closeCardScreen();
      });
    }
    // A hide or a reset of the layout changes the list of tiles: rebuilt, the focus kept on the same key while it is there.
    document.addEventListener('card-layout-change', () => {
      if (!showing()) return;
      const focused = document.activeElement?.closest?.('#exploreTiles .explore-tile')?.dataset.explore;
      paintExplore();
      if (focused) document.querySelector(`#exploreTiles [data-explore="${focused}"]`)?.focus({ preventScroll: true });
    });
    document.getElementById('exploreTiles')?.addEventListener('click', (e) => {
      if (!isPhone()) return;
      const tile = e.target.closest('.explore-tile');
      if (tile) act(tile);
    });
  }
