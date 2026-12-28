// The phone's screens: the dashboard, the section grid, one section, Explore and one result card, and their fixed bottom bars ("Edit inputs" and "Explore", Previous · Results · Next)

import { hadSavedState } from '../plans/saved-plan.js';
import { openSection, sectionEmpty, sectionLabel, setOpenSection } from '../inputs/category-rail.js';
import { keyboardUp, syncPlanStatusOffsets } from './layout-metrics.js';
import { planReady } from '../plans/plan-ready.js';
import { openSetupPanel, refuseUnfinished } from '../plans/setup-panel.js';
import { quietContent } from './card-layout.js';
import { render } from '#country/ui/seam-render';

  // At 820 px and under the page is one of five screens: the dashboard (the results and a fixed bar, #dashBar, with "Edit
  // inputs" and "Explore"), the grid of the eleven sections (the rail, laid out as tiles; it replaces <main>; the rail's
  // Layout item is hidden there by CSS), one section (the panel, with a back button at the top, "‹ All sections" back to the
  // grid or "‹ Explore" back to Explore, whichever it was opened from (sectionFrom), and a fixed bar at the bottom: the
  // previous section, Results, the next section), Explore (the results menu, #exploreScreen, a grid of tiles; it replaces
  // <main> too; Layout is not on the phone) and one result card (a card tile's screen, over Explore:
  // the dashboard view with only that card of .content displayed, under a sticky "‹ Explore" head, #cardScreenHead; the card
  // is not moved, it carries the class phone-card-shown; showCardScreen). `phoneScreen` is not saved: a load starts on the dashboard. It is written to
  // #appBody's data-phone-screen; #workspace's data-mobile-view stays the internal switch the CSS reads ('dashboard' for the
  // dashboard and the card screen, or 'inputs' for the grid, a section and Explore), so a test or a caller that sets it by hand
  // still shows the panel. Above 820 px no CSS reads either attribute.
  export let phoneScreen = 'dashboard';
  // The screen the section screen was opened from: 'explore' (a jump to a field while Explore or a card screen showed), else
  // 'grid'. Its back button returns there and names it.
  let sectionFrom = 'grid';
  // The id of the card the card screen shows (showCardScreen), null on every other screen, and the key of the Explore tile
  // that opened it (the focus goes back there).
  let cardShown = null;
  let cardTile = null;
  // Goes back to the setup: set while a section shows that the setup's Add button opened, and its back button does this instead.
  let setupReturn = null;
  export function offerSetupReturn(fn) {
    setupReturn = fn;
    paintBackName();
  }
  function paintBackName() {
    const el = document.querySelector('#panelBackBtn .panel-back-name');
    const name = setupReturn ? 'Back to setup' : sectionFrom === 'explore' ? 'Explore' : 'All sections';
    if (el && el.textContent !== name) el.textContent = name;
  }
  // The history entries this module pushes are { fp: screen, depth, over, load }: depth counts this module's entries under and
  // including it (the dashboard is 0), over is the screen it was shown over (the step back that goes to it is one entry), load is a token made once per page load (history.state survives a reload,
  // phoneScreen does not).
  let loadToken = '';
  function ownState(screen) {
    const st = history.state;
    return st && st.load === loadToken && (screen === undefined || st.fp === screen) ? st : null;
  }
  function modalShowing() {
    return [...document.querySelectorAll('[aria-modal="true"]')].some((el) => el.getClientRects().length > 0);
  }
  function phone() {
    return window.innerWidth <= 820;
  }
  function focusQuiet(el) {
    el?.focus({ preventScroll: true });
  }
  // Tells the listeners (the ⋯ menu closes; card-layout.js closes a shelf card the card screen showed) that the screen changed:
  // detail { screen, from, card }, `card` the id of the card shown on the card screen being entered or left (else null).
  function screenChanged(screen, from, card) {
    document.dispatchEvent(new CustomEvent('phone-screen-change', { detail: { screen, from, card } }));
  }
  // Shows a screen at once (synchronously: the callers that go to the dashboard scroll to a card in the same tick). Nothing
  // happens when it is already showing (the review walk calls setMobileView('inputs') on every Next, and a section-to-section
  // change on the section screen adds no history entry). `push`: a forward step adds a history entry; a back step (by a
  // button or by code) is shown with push false and then trims the history (back(), below).
  export function showPhoneScreen(screen, { push = true, focus = true } = {}) {
    if (screen === 'section' && !openSection) screen = 'grid'; // no section to show
    // A plan that still needs answers has no result to list or show: the dashboard, where the panel says what is missing.
    if ((screen === 'explore' || screen === 'card') && !planReady()) {
      screen = 'dashboard';
      if (phoneScreen === 'dashboard') openSetupPanel();
    }
    if (screen === 'card' && cardShown === null) screen = 'explore'; // no card to show (a forward step, a test hook)
    if (screen === phoneScreen) return;
    const from = phoneScreen;
    phoneScreen = screen;
    if (from === 'section') setupReturn = null;
    if (screen === 'section') {
      sectionFrom = from === 'explore' || from === 'card' ? 'explore' : 'grid';
      paintBackName();
    }
    // Leaving the card screen (above 820 px too: a crossing): the card loses its class, with .content's aria-live off (the
    // dashboard's children show again).
    let left = null,
      leftTile = null;
    if (from === 'card') {
      left = cardShown;
      leftTile = cardTile;
      document.getElementById(left)?.classList.remove('phone-card-shown');
      cardShown = null;
      cardTile = null;
      quietContent();
    } else if (screen === 'card') quietContent();
    const card = screen === 'card' ? cardShown : left;
    const body = document.getElementById('appBody'),
      workspace = document.getElementById('workspace');
    if (body) body.dataset.phoneScreen = screen;
    if (workspace) workspace.dataset.mobileView = screen === 'dashboard' || screen === 'card' ? 'dashboard' : 'inputs';
    if (!phone()) {
      syncPhoneBar();
      screenChanged(screen, from, card);
      return;
    }
    // The charts measure 0 while .content is hidden: redraw once it shows again (the card screen shows a card that was hidden).
    if (screen === 'dashboard' || screen === 'card') render();
    syncPlanStatusOffsets();
    syncPhoneBar();
    // Every screen starts at the top, the dashboard too (Results, the back gesture and the status bar tap land on the
    // verdict; a caller that shows a card scrolls there after this).
    window.scrollTo(0, 0);
    if (push && screen !== 'dashboard') run(() => {
      // An entry's depth is its place on the stack: one more than the entry it is pushed over (the dashboard's is 0).
      const under = ownState()?.depth ?? 0;
      // A screen opened from the card screen (a section by a guidance row or a "Go to the field" link, the grid by the bar's
      // Edit inputs) takes the card's entry and its depth: the stack stays dashboard, Explore, that screen, so its back
      // button goes back one step to Explore's entry (a section) and Results the whole depth.
      const st = ownState();
      if (from === 'card') history.replaceState({ fp: screen, depth: under || 2, over: st?.over ?? 'explore', load: loadToken }, '');
      else history.pushState({ fp: screen, depth: under + 1, over: from, load: loadToken }, '');
    });
    screenChanged(screen, from, card);
    if (!focus) return;
    if (screen === 'grid') {
      focusQuiet(from === 'section' && openSection ? document.querySelector(`#categoryRail button[data-cat="${openSection}"]`) : document.getElementById('gridTitle'));
    } else if (screen === 'section') focusQuiet(document.getElementById('panelSectionTitle'));
    else if (screen === 'card') focusQuiet(document.getElementById('cardScreenTitle'));
    // Explore: back from a card screen, that card's tile (paintExplore built the tiles in screenChanged, above); back from a
    // section shown from Explore (a revealField() while Explore showed), and every other arrival, the title.
    else if (screen === 'explore') {
      const tile = from === 'card' ? leftTile : null;
      focusQuiet((tile && document.querySelector(`#exploreTiles [data-explore="${tile}"]`)) || document.getElementById('exploreTitle'));
    }
    // Back on the dashboard: the button that left it (Explore, also from a card screen or a section screen opened from
    // Explore), else Edit inputs.
    else focusQuiet(document.getElementById(from === 'explore' || from === 'card' || (from === 'section' && sectionFrom === 'explore') ? 'exploreBtn' : 'editInputsBtn'));
  }
  // Shows a result card on the card screen, over Explore (a card tile, explore.js; the phone only): `id` is the card's element,
  // already a direct child of .content (a <details> card opened and placed by the caller), `name` the head's title, `tile` the
  // key of the Explore tile that opened it (the card's id, or 'fill' for the guidance card), focused again on the way back.
  export function showCardScreen(id, name, tile = id) {
    const el = document.getElementById(id);
    if (!el) return;
    cardShown = id;
    cardTile = tile;
    const title = document.getElementById('cardScreenTitle');
    if (title) title.textContent = name;
    el.classList.add('phone-card-shown');
    showPhoneScreen('card');
  }
  // The id of the card the card screen shows, or null.
  export function cardScreenId() {
    return cardShown;
  }
  // Leaves the card screen for Explore (the card closed by its own summary, or gone: card-layout.js, explore.js).
  export function closeCardScreen() {
    if (phoneScreen === 'card') back('explore');
  }
  // Every change this module makes to the history goes through run(), in order: a step asked of the browser lands later (its popstate), and
  // what comes after it waits for it. `at` is the depth of the entry the page is on, which tells a step forward from a step back.
  let at = 0,
    landing = null;
  const waiting = [];
  function run(change) {
    waiting.push(change);
    settle();
  }
  function settle() {
    while (landing === null && waiting.length > 0) {
      waiting.shift()();
      if (landing === null) at = ownState()?.depth ?? 0;
    }
  }
  function landed() {
    clearTimeout(landing);
    landing = null;
    at = ownState()?.depth ?? 0;
    settle();
  }
  // history.go(0) reloads the page, so it is never called. A step the browser cannot make fires nothing: a second later the rest goes on.
  function step(n) {
    if (n === 0) return;
    landing = setTimeout(landed, 1000);
    history.go(n);
  }
  // The setup's own entries, so that the back gesture goes back a step in it instead of leaving the page. `setup` counts them; the rest is the
  // entry of the screen the setup covers. A touch screen gets them at every width (a phone held sideways is often over 820 px).
  const hasGesture = () => phone() || window.matchMedia('(pointer:coarse)').matches;
  export function pushSetupEntry() {
    if (!hasGesture()) return;
    run(() => {
      history.scrollRestoration = 'manual'; // closing the setup steps back, which must not scroll the page
      const st = ownState();
      history.pushState({ fp: phoneScreen, depth: (st?.depth ?? 0) + 1, over: st?.over, load: loadToken, setup: (st?.setup ?? 0) + 1 }, '');
    });
  }
  // The setup closed over the screen it was opened from: its entries go. (Closed for the dashboard, back() has taken them with the rest.)
  export function dropSetupEntries() {
    run(() => step(-(ownState()?.setup ?? 0)));
    run(syncScrollRestoration);
  }
  // A step back by a button or by code: show the target now, then bring the history into line.
  function back(target) {
    const leaving = phoneScreen;
    showPhoneScreen(target, { push: false });
    run(() => backInHistory(leaving, target));
  }
  function backInHistory(leaving, target) {
    const st = ownState(leaving);
    if (!st) return;
    // The grid and Explore: one step back from a screen shown over them (`over`), else the entry is rewritten in place,
    // keeping its depth (a section reached by a jump from the dashboard, perhaps over entries a crossing of 820 px left).
    if (target === 'grid' || target === 'explore') {
      if (st.over === target) step(-1);
      else history.replaceState({ fp: target, depth: st.depth, over: st.over, load: loadToken }, '');
    } else if (target === 'dashboard') step(-st.depth);
  }
  // The internal switch every caller uses: 'dashboard', or 'inputs' (a section's screen when one is open, else the grid).
  export function setMobileView(view) {
    if (view === 'dashboard') {
      if (phoneScreen !== 'dashboard') back('dashboard');
      return;
    }
    showPhoneScreen(openSection ? 'section' : 'grid', { focus: false });
  }
  // Leaves the grid or a section for the dashboard (the unusual toast with nothing to review; the disclaimer link goes through revealCard).
  export function switchToDashboardTab() {
    if (phoneScreen !== 'dashboard') setMobileView('dashboard');
  }
  // The two fixed bottom bars (class phone-bar): #dashBar ("Edit inputs" and "Explore", hidden together) on the dashboard
  // and the card screen, and #sectionNav on a section screen (CSS displays each on its screen only). Both are hidden while the review pill shows (it sits there too) and while the
  // on-screen keyboard is up (keyboardUp: also while the page is scrolled under it), and above 820 px; #sectionNav also under the test-only show-all
  // global, whose root scripts load at 390 px on a section screen and must not find a bar over the window's bottom. The
  // toasts and the dashboard's bottom padding rise by the displayed bar's distance from the window's bottom to its top
  // (--phone-bar-h), 0 when none is displayed. On a section screen it also repaints the bar's labels.
  export function syncPhoneBar() {
    const bar = document.getElementById('dashBar'),
      nav = document.getElementById('sectionNav');
    if (!bar && !nav) return;
    const review = document.getElementById('reviewNav'),
      inset = parseFloat(document.documentElement.style.getPropertyValue('--keyboard-inset')) || 0;
    const root = document.documentElement.style;
    // Above 820 px (every render calls this): no layout read, nothing painted, and the property is written once.
    if (!phone()) {
      if (bar && !bar.hidden) bar.hidden = true;
      if (nav && !nav.hidden) nav.hidden = true;
      if (root.getPropertyValue('--phone-bar-h') !== '0px') root.setProperty('--phone-bar-h', '0px');
      return;
    }
    const covered = (review && !review.hidden) || inset > 0 || keyboardUp();
    if (bar && bar.hidden !== covered) bar.hidden = covered;
    const navHidden = covered || globalThis.__testShowAllSections === true;
    if (nav && nav.hidden !== navHidden) nav.hidden = navHidden;
    paintSectionNav();
    // A fixed element has no offsetParent: whether it is displayed is whether it has a box.
    const shownBar = [...document.querySelectorAll('.phone-bar')].find((el) => el.getClientRects().length > 0);
    const h = shownBar ? Math.ceil(window.innerHeight - shownBar.getBoundingClientRect().top) + 'px' : '0px';
    if (root.getPropertyValue('--phone-bar-h') !== h) root.setProperty('--phone-bar-h', h);
  }
  // The bar's order: the grid's tiles as shown (the rail's buttons in DOM order), less Layout (not a step on the phone: it
  // is not on the phone, and on its screen, reached only by the test hooks, both steps hide) and the sections with nothing to show. It reads the groups' own `hidden` (sectionEmpty), which is current, not the buttons' `hidden`, which
  // category-rail.js only updates later, from its MutationObserver callback.
  function sectionOrder() {
    return [...document.querySelectorAll('#categoryRail button[data-cat]')].map((b) => b.dataset.cat).filter((key) => key !== 'layout' && !sectionEmpty(key));
  }
  function paintStep(id, key, prefix) {
    const btn = document.getElementById(id);
    if (!btn) return;
    const hide = key === undefined;
    if (btn.hidden !== hide) btn.hidden = hide;
    if (hide) return;
    const name = sectionLabel(key),
      nameEl = btn.querySelector('.section-nav-name');
    if (nameEl && nameEl.textContent !== name) nameEl.textContent = name;
    if (btn.getAttribute('aria-label') !== prefix + name) btn.setAttribute('aria-label', prefix + name);
  }
  // Names the open section's neighbours on the bar (a step with none is hidden). Only on the phone's section screen.
  function paintSectionNav() {
    if (!phone() || phoneScreen !== 'section') return;
    const order = sectionOrder(),
      i = openSection ? order.indexOf(openSection) : -1;
    paintStep('sectionPrevBtn', i > 0 ? order[i - 1] : undefined, 'Previous section: ');
    paintStep('sectionNextBtn', i >= 0 ? order[i + 1] : undefined, 'Next section: ');
  }
  // Previous (-1) or Next (1): opens the neighbour on the same screen, at the top, its name focused (a screen reader hears
  // it). No history entry: the back gesture still goes to the grid. A typed query was cleared first (field-search.js).
  function stepSection(dir) {
    const order = sectionOrder(),
      i = openSection ? order.indexOf(openSection) : -1;
    const key = i < 0 ? undefined : order[i + dir];
    if (key === undefined) return;
    setOpenSection(key, { openLone: true });
    window.scrollTo(0, 0);
    syncPlanStatusOffsets();
    paintSectionNav();
    focusQuiet(document.getElementById('panelSectionTitle'));
  }
  // At 820 px and under a step back through the history would otherwise put back the scroll position saved with the entry,
  // after the caller (the status bar, a goal answer's card link) has already scrolled to what it shows. Above 820 px this
  // module pushes no entry, and the browser's own restoration (a reload keeps the page's scroll position) stays on.
  function syncScrollRestoration() {
    if (!('scrollRestoration' in history)) return;
    const want = phone() ? 'manual' : 'auto';
    if (history.scrollRestoration !== want) history.scrollRestoration = want;
  }
  // The setup's answer to a step through the history (wizard.js): 'taken', 'refused' (the page goes off the entry again) or null, when it has
  // nothing to do with it. `entry` is the setup entry now current, 0 for none.
  let setupStepBack = () => null;
  export function onSetupStepBack(fn) {
    setupStepBack = fn;
  }
  export function wirePhoneInputs() {
    loadToken = Math.random().toString(36).slice(2);
    syncScrollRestoration();
    window.addEventListener('resize', syncScrollRestoration);
    // A reload keeps the entries of the page before it, which nothing answers to any more: back to the first of them.
    const left = history.state;
    if (hasGesture() && left && left.fp && left.depth > 0) run(() => step(-left.depth));
    run(() => history.replaceState({ fp: 'dashboard', depth: 0, load: loadToken }, ''));
    const body = document.getElementById('appBody'),
      workspace = document.getElementById('workspace');
    // The start: the dashboard. Under the test-only show-all global a first visit starts on the inputs view, as before the
    // rail, so the root scripts that load at 390 px and act on a field keep working.
    const start = globalThis.__testShowAllSections === true && !hadSavedState ? 'section' : 'dashboard';
    phoneScreen = start;
    if (body) body.dataset.phoneScreen = start;
    if (workspace) workspace.dataset.mobileView = start === 'dashboard' ? 'dashboard' : 'inputs';
    document.getElementById('editInputsBtn')?.addEventListener('click', () => showPhoneScreen('grid'));
    // On the card screen (the bar shows there too) Explore is a step back to the screen under the card, as "‹ Explore" is.
    document.getElementById('exploreBtn')?.addEventListener('click', () => {
      // On an unfinished plan the panel is what already shows: the note above it says why nothing opens.
      if (refuseUnfinished('there is anything to explore')) window.scrollTo({ top: 0, behavior: 'smooth' });
      else if (phoneScreen === 'card') back('explore');
      else showPhoneScreen('explore');
    });
    document.getElementById('exploreBackBtn')?.addEventListener('click', () => back('dashboard'));
    document.getElementById('cardBackBtn')?.addEventListener('click', () => back('explore'));
    document.getElementById('gridBackBtn')?.addEventListener('click', () => back('dashboard'));
    document.getElementById('panelBackBtn')?.addEventListener('click', () => (setupReturn ? setupReturn() : back(sectionFrom)));
    document.getElementById('sectionResultsBtn')?.addEventListener('click', () => back('dashboard'));
    document.getElementById('sectionPrevBtn')?.addEventListener('click', () => stepSection(-1));
    document.getElementById('sectionNextBtn')?.addEventListener('click', () => stepSection(1));
    // The bar's labels follow a section change from elsewhere (a jump to a field, the review walk) and a tile that
    // appeared or went (the household type).
    document.addEventListener('input-section-change', paintSectionNav);
    document.addEventListener('input-section-shown-change', paintSectionNav);
    // A tile tap opens its section's screen; it never closes a section (only the desktop has a closed panel).
    document.getElementById('categoryRail')?.addEventListener('click', (e) => {
      if (!phone()) return;
      const btn = e.target.closest('button[data-cat]');
      if (!btn) return;
      setOpenSection(btn.dataset.cat, { openLone: true });
      showPhoneScreen('section');
    });
    // The open section was left with nothing to show (category-rail.js opened Profile in its place): its screen goes back
    // to the screen it was opened from.
    document.addEventListener('input-section-empty', () => {
      if (phone() && phoneScreen === 'section') back(sectionFrom);
    });
    window.addEventListener('popstate', (e) => {
      if (landing !== null) return landed(); // a step of this module's own: what it goes to already shows
      const own = e.state && e.state.load === loadToken ? e.state : null,
        was = at,
        entry = own?.setup ?? 0;
      at = own?.depth ?? 0;
      const showUnder = () => showPhoneScreen(own.fp, { push: false, focus: false });
      const answer = setupStepBack({ entry, forward: at > was, blocked: modalShowing(), showUnder });
      if (answer === 'taken') return;
      if (answer === 'refused') {
        if (at > was) run(() => step(was - at));
        else {
          showUnder();
          run(() => step(-entry));
        }
        return;
      }
      if (!phone() || modalShowing()) return;
      let target = own ? own.fp : 'dashboard';
      if (target === 'section' && !openSection) target = 'grid';
      // A forward step onto a card entry this module left (no card is shown any more): skipped, back to the entry under it
      // (Explore's), which shows the screen.
      if (target === 'card' && cardShown === null) {
        history.back();
        return;
      }
      showPhoneScreen(target, { push: false });
    });
    syncPhoneBar();
  }
