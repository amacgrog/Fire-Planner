// The phone's screens: the dashboard, the section grid and one section, and the "Edit inputs" button

import { hadSavedState } from '../plans/saved-plan.js';
import { openSection, setOpenSection } from '../inputs/category-rail.js';
import { syncPlanStatusOffsets } from './layout-metrics.js';
import { render } from '#country/ui/seam-render';

  // At 820 px and under the page is one of three screens: the dashboard (the results and a fixed "Edit inputs" button), the
  // grid of the eleven sections (the rail, laid out as tiles; it replaces <main>) and one section (the panel, with a back
  // arrow to the grid and a Results button). `phoneScreen` is not saved: a load starts on the dashboard. It is written to
  // #appBody's data-phone-screen; #workspace's data-mobile-view stays the internal switch the CSS reads ('dashboard', or
  // 'inputs' for the grid and a section), so a test or a caller that sets it by hand still shows the panel. Above 820 px
  // no CSS reads either attribute.
  export let phoneScreen = 'dashboard';
  // The history entries this module pushes are { fp: screen, depth, load }: depth counts this module's entries under and
  // including it (the dashboard is 0), load is a token made once per page load (history.state survives a reload,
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
  // Shows a screen at once (synchronously: the callers that go to the dashboard scroll to a card in the same tick). Nothing
  // happens when it is already showing (the review walk calls setMobileView('inputs') on every Next, and a section-to-section
  // change on the section screen adds no history entry). `push`: a forward step adds a history entry; a back step (by a
  // button or by code) is shown with push false and then trims the history (back(), below).
  export function showPhoneScreen(screen, { push = true, focus = true } = {}) {
    if (screen === 'section' && !openSection) screen = 'grid'; // no section to show
    if (screen === phoneScreen) return;
    const from = phoneScreen;
    phoneScreen = screen;
    const body = document.getElementById('appBody'),
      workspace = document.getElementById('workspace');
    if (body) body.dataset.phoneScreen = screen;
    if (workspace) workspace.dataset.mobileView = screen === 'dashboard' ? 'dashboard' : 'inputs';
    if (!phone()) {
      syncEditInputsButton();
      return;
    }
    // The charts measure 0 while .content is hidden: redraw once it shows again.
    if (screen === 'dashboard') render();
    syncPlanStatusOffsets();
    syncEditInputsButton();
    if (screen !== 'dashboard') window.scrollTo(0, 0);
    if (push && screen !== 'dashboard') {
      const depth = screen === 'grid' || from === 'dashboard' ? 1 : 2;
      history.pushState({ fp: screen, depth, load: loadToken }, '');
    }
    if (!focus) return;
    if (screen === 'grid') {
      focusQuiet(from === 'section' && openSection ? document.querySelector(`#categoryRail button[data-cat="${openSection}"]`) : document.getElementById('gridTitle'));
    } else if (screen === 'section') focusQuiet(document.getElementById('panelSectionTitle'));
    else focusQuiet(document.getElementById('editInputsBtn'));
  }
  // A step back by a button or by code: show the target now, then bring the history into line. history.go(0) reloads the
  // page, so it is never called.
  function back(target) {
    const leaving = phoneScreen;
    const st = ownState(leaving);
    showPhoneScreen(target, { push: false });
    if (!st) return;
    if (target === 'grid') {
      if (st.depth === 2) history.go(-1);
      else history.replaceState({ fp: 'grid', depth: 1, load: loadToken }, '');
    } else if (target === 'dashboard' && st.depth > 0) history.go(-st.depth);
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
  // "Edit inputs" shows on the dashboard only (CSS), and is hidden while the review pill shows, while the on-screen keyboard
  // is up (a dashboard field is being typed in) and above 820 px. The toasts and the dashboard's bottom padding rise by its
  // height (--edit-inputs-h), 0 when it is not shown.
  export function syncEditInputsButton() {
    const btn = document.getElementById('editInputsBtn');
    if (!btn) return;
    const nav = document.getElementById('reviewNav'),
      inset = parseFloat(document.documentElement.style.getPropertyValue('--keyboard-inset')) || 0;
    const root = document.documentElement.style;
    // Above 820 px (every render calls this): no layout read, and the property is written once.
    if (!phone()) {
      if (!btn.hidden) btn.hidden = true;
      if (root.getPropertyValue('--edit-inputs-h') !== '0px') root.setProperty('--edit-inputs-h', '0px');
      return;
    }
    btn.hidden = (nav && !nav.hidden) || inset > 0;
    // A fixed element has no offsetParent: whether it is displayed is whether it has a box.
    const h = (btn.getClientRects().length > 0 ? btn.offsetHeight + 14 : 0) + 'px';
    if (root.getPropertyValue('--edit-inputs-h') !== h) root.setProperty('--edit-inputs-h', h);
  }
  // At 820 px and under a step back through the history would otherwise put back the scroll position saved with the entry,
  // after the caller (the status bar, a goal answer's card link) has already scrolled to what it shows. Above 820 px this
  // module pushes no entry, and the browser's own restoration (a reload keeps the page's scroll position) stays on.
  function syncScrollRestoration() {
    if (!('scrollRestoration' in history)) return;
    const want = phone() ? 'manual' : 'auto';
    if (history.scrollRestoration !== want) history.scrollRestoration = want;
  }
  export function wirePhoneInputs() {
    loadToken = Math.random().toString(36).slice(2);
    syncScrollRestoration();
    window.addEventListener('resize', syncScrollRestoration);
    history.replaceState({ fp: 'dashboard', depth: 0, load: loadToken }, '');
    const body = document.getElementById('appBody'),
      workspace = document.getElementById('workspace');
    // The start: the dashboard. Under the test-only show-all global a first visit starts on the inputs view, as before the
    // rail, so the root scripts that load at 390 px and act on a field keep working.
    const start = globalThis.__testShowAllSections === true && !hadSavedState ? 'section' : 'dashboard';
    phoneScreen = start;
    if (body) body.dataset.phoneScreen = start;
    if (workspace) workspace.dataset.mobileView = start === 'dashboard' ? 'dashboard' : 'inputs';
    document.getElementById('editInputsBtn')?.addEventListener('click', () => showPhoneScreen('grid'));
    document.getElementById('gridBackBtn')?.addEventListener('click', () => back('dashboard'));
    document.getElementById('panelBackBtn')?.addEventListener('click', () => back('grid'));
    document.getElementById('panelResultsBtn')?.addEventListener('click', () => back('dashboard'));
    // A tile tap opens its section's screen; it never closes a section (only the desktop has a closed panel).
    document.getElementById('categoryRail')?.addEventListener('click', (e) => {
      if (!phone()) return;
      const btn = e.target.closest('button[data-cat]');
      if (!btn) return;
      setOpenSection(btn.dataset.cat, { openLone: true });
      showPhoneScreen('section');
    });
    // The open section was left with nothing to show (category-rail.js opened Profile in its place): its screen goes back
    // to the grid.
    document.addEventListener('input-section-empty', () => {
      if (phone() && phoneScreen === 'section') back('grid');
    });
    window.addEventListener('popstate', (e) => {
      if (!phone() || modalShowing()) return;
      let target = e.state && e.state.load === loadToken ? e.state.fp : 'dashboard';
      if (target === 'section' && !openSection) target = 'grid';
      showPhoneScreen(target, { push: false });
    });
    syncEditInputsButton();
  }
