// The chart toolbar: dollar mode dropdown, Monte Carlo path count, the expanded view with its Key, Notes and double-tap; on the phone, the folding key, Chart options, the subtitle's tap and the view toggle's fade

import { assignChartExpanded, assignChartToolbarCollapsed, assignLogScale, assignMcPathCount, chartExpanded, chartToolbarCollapsed } from '../../core/chart-prefs.js';
import { tryEnterLandscapeFullscreen, tryExitLandscapeFullscreen } from './landscape-fullscreen.js';
import { isPhoneViewport } from './sankey-fullscreen.js';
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
  // What the expanded view shows beside the chart: the key and the notes, each behind its button, and plain, which hides both and
  // the options (a double-tap). null: never opened, so the first opening decides the notes (hidden on a phone). Kept until reload, but for plain.
  let keyShown = true;
  let notesShown = null;
  let plain = false;
  function syncChartParts({ redraw = true } = {}) {
    const card = document.getElementById('mainChartCard');
    card.classList.toggle('chart-key-hidden', !keyShown);
    card.classList.toggle('chart-notes-hidden', !notesShown);
    card.classList.toggle('chart-plain', plain);
    document.getElementById('chartKeyBtn').setAttribute('aria-pressed', String(keyShown && !plain));
    document.getElementById('chartNotesBtn').setAttribute('aria-pressed', String(notesShown && !plain));
    syncChevron();
    if (redraw) requestAnimationFrame(() => requestAnimationFrame(render));
  }
  // The phone's normal view: the button Key ▾ / ▴ folds the key (chart-legend-folded; the CSS applies it at 820 px and under,
  // outside the expanded view, whose Key button and state are its own). The choice is kept in this browser.
  const LEGEND_KEY = 'fireCouplePlanner.chartKeyFolded.v1';
  function setLegendFolded(folded) {
    document.getElementById('mainChartCard').classList.toggle('chart-legend-folded', folded);
    const btn = document.getElementById('chartLegendBtn');
    btn.textContent = folded ? 'Key ▾' : 'Key ▴';
    btn.setAttribute('aria-expanded', String(!folded));
  }
  function wireLegendFold() {
    let folded = false;
    try {
      folded = localStorage.getItem(LEGEND_KEY) === '1';
    } catch {}
    setLegendFolded(folded);
    document.getElementById('chartLegendBtn').addEventListener('click', () => {
      folded = !folded;
      setLegendFolded(folded);
      try {
        localStorage.setItem(LEGEND_KEY, folded ? '1' : '0');
      } catch {}
    });
  }
  // Leaves plain with every part hidden, so a header button then brings back its own part only. False when not plain.
  function leavePlain() {
    if (!plain) return false;
    plain = false;
    keyShown = false;
    notesShown = false;
    setChartToolbarCollapsed(true, { redraw: false });
    return true;
  }
  function toggleChartPart(part) {
    leavePlain();
    if (part === 'key') keyShown = !keyShown;
    else notesShown = !notesShown;
    syncChartParts();
  }
  // Two quick taps in the same place on the chart, in the expanded view only, turn plain on or off.
  const TAP_MS = 250;
  const DOUBLE_TAP_MS = 350;
  const TAP_MOVE = 12;
  const DOUBLE_TAP_MOVE = 40;
  function wireDoubleTap(canvas) {
    let start = null;
    let last = null;
    const far = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) > d;
    canvas.addEventListener(
      'touchstart',
      (e) => {
        const p = e.touches[0];
        start = e.touches.length === 1 ? { x: p.clientX, y: p.clientY, t: performance.now() } : null;
        if (!start) last = null;
      },
      { passive: true },
    );
    canvas.addEventListener('touchcancel', () => {
      start = last = null;
    });
    canvas.addEventListener('touchend', (e) => {
      const p = e.changedTouches[0],
        tap = { x: p.clientX, y: p.clientY, t: performance.now() };
      const isTap = chartExpanded && start && tap.t - start.t <= TAP_MS && !far(start, tap, TAP_MOVE);
      start = null;
      if (!isTap) {
        last = null;
        return;
      }
      if (last && tap.t - last.t <= DOUBLE_TAP_MS && !far(last, tap, DOUBLE_TAP_MOVE)) {
        last = null;
        // No click from this tap: the options may come back under the finger, and it would press one of them.
        if (e.cancelable) e.preventDefault();
        plain = !plain;
        syncChartParts();
      } else last = tap;
    });
  }
  function setChartExpanded(next) {
    assignChartExpanded(next);
    plain = false;
    // Decided once: a tablet can count as a phone upright and not sideways.
    if (next) notesShown ??= !isPhoneViewport();
    syncChartParts({ redraw: false });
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
  // The expanded view's chevron says what a press does: the options are hidden when folded or when plain hides everything.
  function syncChevron() {
    const btn = document.getElementById('chartToolbarToggleBtn');
    btn.title = chartToolbarCollapsed || plain ? 'Show chart options' : 'Hide chart options';
    btn.setAttribute('aria-label', btn.title);
  }
  // Folds or unfolds the toolbar: the expanded view's chevron and, on the phone, Chart options (#chartOptionsBtn) show its state.
  // redraw false: the caller draws (setChartExpanded) or nothing moved the canvas (the phone's default at start-up).
  function setChartToolbarCollapsed(next, { redraw = true } = {}) {
    assignChartToolbarCollapsed(next);
    document.getElementById('mainChartCard').classList.toggle('chart-toolbar-collapsed', next);
    syncChevron();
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
    document.getElementById('chartToolbarToggleBtn').addEventListener('click', () => {
      const wasPlain = leavePlain();
      if (wasPlain) syncChartParts({ redraw: false });
      setChartToolbarCollapsed(wasPlain ? false : !chartToolbarCollapsed);
    });
    document.getElementById('chartKeyBtn').addEventListener('click', () => toggleChartPart('key'));
    document.getElementById('chartNotesBtn').addEventListener('click', () => toggleChartPart('notes'));
    wireLegendFold();
    wireDoubleTap(document.getElementById('chart'));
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
