// The chart toolbar: dollar mode dropdown and Monte Carlo path count; on the phone, Chart options, the subtitle's tap and the view toggle's fade

import { assignChartExpanded, assignChartToolbarCollapsed, assignLogScale, assignMcPathCount, chartExpanded, chartToolbarCollapsed } from '../../core/chart-prefs.js';
import { tryEnterLandscapeFullscreen, tryExitLandscapeFullscreen } from './landscape-fullscreen.js';
import { placeCards } from '../layout/card-layout.js';
import { isPhone, onPhoneChange, phoneToggle, setToggleExpanded } from '../layout/phone-only.js';
import { render } from '#country/ui/seam-render';

  export function setMcPathCount(n) {
    assignMcPathCount(n);
    [
      ['mcPaths500Btn', 500],
      ['mcPaths1000Btn', 1000],
      ['mcPaths2000Btn', 2000],
    ].forEach(([id, value]) => {
      const active = value === n;
      document.getElementById(id).classList.toggle('active', active);
      document.getElementById(id).setAttribute('aria-checked', active);
    });
    render();
  }
  function setChartExpanded(next) {
    assignChartExpanded(next);
    document.getElementById('mainChartCard').classList.toggle('chart-expanded', next);
    document.body.classList.toggle('chart-scroll-locked', next);
    if (next) tryEnterLandscapeFullscreen();
    // placeCards() does nothing while the chart is expanded or is the fullscreen element: it catches up once both are gone.
    else tryExitLandscapeFullscreen().then(placeCards);
    // See chartToolbarCollapsed's declaration: never leave the toolbar
    // stuck collapsed with no visible button to bring it back once we're
    // off a context (expanded, or the phone) where a button for it shows.
    // On the phone the expanded view opens with its options showing, and
    // closing it gives back the phone's default (folded, behind Chart
    // options); above 820 px expanding changes nothing and closing unfolds.
    if (next && isPhone()) setChartToolbarCollapsed(false, { redraw: false });
    if (!next) setChartToolbarCollapsed(isPhone(), { redraw: false });
    // The canvas is sized from its own bounding box on every renderChart()
    // call (see the "Mobile layout" note in CLAUDE.md on this same
    // pattern for the Dashboard tab switch), so entering/leaving the
    // overlay just needs another render() once the CSS transition has
    // actually resized the box — a microtask via requestAnimationFrame,
    // not immediately synchronously, since the class toggle above hasn't
    // been painted yet at this point in the same call stack.
    requestAnimationFrame(() => requestAnimationFrame(render));
  }
  // Folds or unfolds the toolbar: the expanded view's chevron and, on the phone, Chart options (#chartOptionsBtn) show its state.
  // redraw false: the caller draws (setChartExpanded) or nothing moved the canvas (the phone's default at start-up).
  function setChartToolbarCollapsed(next, { redraw = true } = {}) {
    assignChartToolbarCollapsed(next);
    const btn = document.getElementById('chartToolbarToggleBtn');
    document.getElementById('mainChartCard').classList.toggle('chart-toolbar-collapsed', next);
    btn.textContent = next ? '⌄' : '⌃';
    btn.setAttribute('aria-label', next ? 'Show chart options' : 'Hide chart options');
    btn.title = next ? 'Show chart options' : 'Hide chart options';
    const opts = document.getElementById('chartOptionsBtn');
    opts.textContent = next ? 'Chart options ▾' : 'Chart options ▴';
    opts.setAttribute('aria-expanded', String(!next));
    // Same resize reasoning as setChartExpanded() above — collapsing the
    // toolbar can grow the canvas (while expanded, chart-wrap is flex:1).
    if (redraw) requestAnimationFrame(() => requestAnimationFrame(render));
  }
  // The view toggle's right-edge fade (the class more-right) while, on the phone, more of its buttons lie to the right.
  function syncGroupFade() {
    const t = document.getElementById('chartGroupToggle');
    t.classList.toggle('more-right', isPhone() && t.scrollLeft + t.clientWidth < t.scrollWidth - 1);
  }
  export function wireDollarModeDropdown() {
    (function setupDollarModeDropdown() {
      const dd = document.getElementById('dollarModeDd'),
        btn = document.getElementById('dollarModeBtn'),
        panel = document.getElementById('dollarModePanel');
      function closePanel() {
        panel.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      }
      btn.addEventListener('click', () => {
        const willOpen = panel.hidden;
        panel.hidden = !willOpen;
        btn.setAttribute('aria-expanded', String(willOpen));
      });
      document.addEventListener('click', (e) => {
        if (!dd.contains(e.target)) closePanel();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closePanel();
      });
      document.getElementById('realBtn').addEventListener('click', closePanel);
      document.getElementById('nominalBtn').addEventListener('click', closePanel);
    })();
  }
  export function wireChartToolbar() {
    document.getElementById('mcPaths500Btn').addEventListener('click', () => setMcPathCount(500));
    document.getElementById('mcPaths1000Btn').addEventListener('click', () => setMcPathCount(1000));
    document.getElementById('mcPaths2000Btn').addEventListener('click', () => setMcPathCount(2000));
    document.getElementById('logScaleToggle').addEventListener('change', (e) => {
      assignLogScale(e.target.checked);
      render();
    });
    document.getElementById('chartExpandBtn').addEventListener('click', () => setChartExpanded(true));
    document.getElementById('chartCollapseBtn').addEventListener('click', () => setChartExpanded(false));
    document.getElementById('chartToolbarToggleBtn').addEventListener('click', () => setChartToolbarCollapsed(!chartToolbarCollapsed));
    document.getElementById('chartOptionsBtn').addEventListener('click', () => setChartToolbarCollapsed(!chartToolbarCollapsed));
    // The phone's default: folded behind Chart options (never saved; chart-prefs.js's default stays false). Crossing 820 px gives
    // each side its default; the expanded view keeps its options showing.
    if (isPhone()) setChartToolbarCollapsed(true, { redraw: false });
    // The subtitle is one line on the phone; a tap shows it in full (chart-sub-open), a second folds it.
    const sub = document.getElementById('chartSub');
    phoneToggle(sub);
    sub.addEventListener('click', () => {
      if (!isPhone()) return;
      setToggleExpanded(sub, sub.classList.toggle('chart-sub-open'));
    });
    onPhoneChange((phone) => {
      setChartToolbarCollapsed(phone && !chartExpanded);
      sub.classList.remove('chart-sub-open');
      syncGroupFade();
    });
    // The view toggle scrolls sideways on a narrow phone: the fade says there is more, and a clicked view scrolls into sight.
    const group = document.getElementById('chartGroupToggle');
    group.addEventListener('scroll', syncGroupFade, { passive: true });
    window.addEventListener('resize', syncGroupFade);
    // The toggle's own size too: it has none while its card is hidden, and the fade follows once it is shown.
    if (window.ResizeObserver) new ResizeObserver(syncGroupFade).observe(group);
    group.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && isPhone()) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    syncGroupFade();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && chartExpanded) setChartExpanded(false);
    });
    // If the browser's real Fullscreen mode (entered opportunistically by
    // tryEnterLandscapeFullscreen above) is exited some other way — the
    // system back gesture, a hardware Escape outside this page's own
    // listener, browser chrome — bring the CSS overlay state back in sync
    // rather than leaving a "collapsed fullscreen but still expanded
    // overlay" mismatch.
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && chartExpanded) setChartExpanded(false);
    });
  }
