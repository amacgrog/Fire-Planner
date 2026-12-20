// The plan status bar: paints the text it is given and wires it

import { setMobileView, showPhoneScreen } from '../layout/mobile-view.js';
import { syncPanelMaxHeight, syncPlanStatusOffsets, syncTopbarHeight } from '../layout/layout-metrics.js';

  let planStatusLastText = null,
    planStatusUpdatedTimer = null,
    verdictObserver = null,
    observedMargin = null;
  // Above 820px the bar sits over the content column only (CSS: margin-left / width from these two variables), so the
  // sidebar never needs to clear it. `.content` has a max-width, so its width is measured, not its grid track's.
  export function syncStatusBarPlace() {
    const content = document.querySelector('.content'),
      main = document.querySelector('main');
    if (!content || !main) return;
    const c = content.getBoundingClientRect(),
      left = main.getBoundingClientRect().left + (parseFloat(getComputedStyle(main).paddingLeft) || 0),
      root = document.documentElement.style;
    root.setProperty('--status-left', Math.max(0, Math.round(c.left - left)) + 'px');
    root.setProperty('--status-w', Math.round(c.width) + 'px');
  }
  // Above 820px the bar is hidden (.verdict-in-view, CSS) while any of the verdict card shows below the stuck top bar and
  // bar. The bar takes no flow space there, so showing it moves nothing and the observer cannot flip back and forth. The
  // root margin is the top bar's plus the bar's height: rebuilt only when that sum changed. At 820px and below the class
  // has no effect (the phone keeps the bar).
  export function syncStatusBarObserver() {
    const bar = document.getElementById('planStatusBar'),
      verdict = document.getElementById('planVerdict'),
      topbar = document.querySelector('.topbar');
    if (!bar || !verdict || !window.IntersectionObserver) return;
    const margin = (topbar ? topbar.offsetHeight : 0) + bar.offsetHeight;
    if (margin === observedMargin) return;
    observedMargin = margin;
    verdictObserver?.disconnect();
    verdictObserver = new IntersectionObserver(
      (entries) => bar.classList.toggle('verdict-in-view', entries[entries.length - 1].isIntersecting),
      { rootMargin: `-${margin}px 0px 0px 0px` },
    );
    verdictObserver.observe(verdict);
  }
  // Shows the text (built by plan-verdict.js from the verdict) and pulses "Updated just now" when it changed.
  export function paintPlanStatusBar(text) {
    const textEl = document.getElementById('planStatusText');
    if (textEl) textEl.textContent = text;
    const updatedEl = document.getElementById('planStatusUpdated');
    if (updatedEl && text !== planStatusLastText && planStatusLastText !== null) {
      updatedEl.textContent = 'Updated just now';
      updatedEl.classList.add('show');
      clearTimeout(planStatusUpdatedTimer);
      planStatusUpdatedTimer = setTimeout(() => {
        updatedEl.classList.remove('show');
        // On mobile, .show animates max-height in over .3s (see the
        // .plan-status-updated CSS) — its removal shrinks the bar back
        // down the same way, and the sticky Inputs/Dashboard tabs below
        // it need to know its real settled height once that finishes, not
        // the mid-transition one. See the matching comment below.
        setTimeout(syncPlanStatusOffsets, 320);
      }, 3000);
    }
    planStatusLastText = text;
    syncPlanStatusOffsets();
    syncStatusBarObserver();
    syncPanelMaxHeight();
    // The sync above runs synchronously right as `.show` is added (or the
    // text wraps to a new line), but on mobile `.plan-status-updated`'s
    // max-height animates in over .3s (see its CSS) rather than jumping
    // immediately — reading `offsetHeight` this instant catches the *pre*-
    // transition (collapsed) height, undercounting `--plan-status-h` by
    // the pulse's grown height for as long as it stays visible. Nothing
    // else re-measures once the transition finishes, so the tabs/search
    // bars below would stay pinned to a stale, too-small offset (and,
    // depending on scroll position, let a sliver of real content show
    // through under them) until some unrelated edit happened to trigger
    // another render() well after the animation settled. Re-sync once the
    // transition duration has actually elapsed to catch the real height.
    if (updatedEl && updatedEl.classList.contains('show')) setTimeout(syncPlanStatusOffsets, 320);
  }
  export function wirePlanStatusBar() {
    const content = document.querySelector('.content');
    // The panel's open and close transition resizes .content every frame; a pure move (main's padding) is caught on resize.
    if (content && window.ResizeObserver) new ResizeObserver(syncStatusBarPlace).observe(content);
    // The bar's own height moves while its "Updated just now" line animates and when its text rewraps (the content column
    // changes width as the panel opens or closes), and the top bar's height moves when its buttons wrap or unwrap (a window
    // near a wrap width, or a label that changes after start-up). Everything stuck under them reads those heights: the
    // panel's top and height (--topbar-h), the phone's sticky section header and search bar, the verdict observer's root
    // margin. So re-measure on every change of either, not on repaints alone.
    const barEl = document.getElementById('planStatusBar'),
      topbarEl = document.querySelector('.topbar');
    if (barEl && window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        syncTopbarHeight();
        syncPlanStatusOffsets();
        syncStatusBarObserver();
        syncPanelMaxHeight();
      });
      // The border box: what the offsets read (offsetHeight), padding included.
      ro.observe(barEl, { box: 'border-box' });
      if (topbarEl) ro.observe(topbarEl, { box: 'border-box' });
    }
    syncStatusBarObserver();
    document.getElementById('planStatusBar').addEventListener('click', () => {
      const bar = document.getElementById('planStatusBar');
      if (document.getElementById('workspace').dataset.mobileView === 'inputs') {
        setMobileView('dashboard');
      }
      const metrics = document.querySelector('.metrics');
      if (metrics) {
        metrics.scrollIntoView({ behavior: 'smooth', block: 'start' });
        metrics.classList.add('flash-highlight');
        setTimeout(() => metrics.classList.remove('flash-highlight'), 1200);
      }
      bar.setAttribute('aria-expanded', 'true');
      setTimeout(() => bar.setAttribute('aria-expanded', 'false'), 1200);
    });
    // Phone only (hidden via CSS above 820px): a path from the plan verdict to the inputs, beside the fixed "Edit inputs"
    // button. It opens the section grid, which scrolls to the top itself.
    document.getElementById('changeAssumptionsBtn').addEventListener('click', () => showPhoneScreen('grid'));
  }
