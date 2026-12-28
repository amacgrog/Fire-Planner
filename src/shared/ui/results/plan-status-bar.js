// The plan status bar: paints the text it is given and wires it

import { setMobileView } from '../layout/mobile-view.js';
import { syncPanelMaxHeight, syncPlanStatusOffsets, syncTopbarHeight } from '../layout/layout-metrics.js';
import { planReady } from '../plans/plan-ready.js';
import { openSetupPanel } from '../plans/setup-panel.js';
import { isPhone, onPhoneChange } from '../layout/phone-only.js';

  let planStatusLastText = null,
    planStatusUpdatedTimer = null,
    verdictObserver = null,
    observedMargin = null,
    observedEl = null;
  // What the bar repeats, so it is hidden while that is in view: the verdict, or the panel that stands in for it.
  const answerAnchor = () => document.getElementById(planReady() ? 'planVerdict' : 'setupPanel');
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
  // The bar is hidden (.verdict-in-view, CSS) while any of the verdict card shows below what is stuck at the window's top:
  // above 820px the top bar and the bar, on the phone (the top bar is position:relative there and scrolls away) the bar
  // alone. Where the class hides it (above 820px, and the phone's dashboard screen) the bar takes no flow space, so showing
  // it moves nothing and the observer cannot flip back and forth; on a phone section screen the verdict is not displayed and
  // the class has no effect. The root margin is rebuilt only when it changed (and on a crossing of 820px, below).
  export function syncStatusBarObserver() {
    const bar = document.getElementById('planStatusBar'),
      verdict = answerAnchor(),
      topbar = document.querySelector('.topbar');
    if (!bar || !verdict || !window.IntersectionObserver) return;
    const margin = (topbar && getComputedStyle(topbar).position === 'sticky' ? topbar.offsetHeight : 0) + bar.offsetHeight;
    if (margin === observedMargin && verdict === observedEl) return;
    observedMargin = margin;
    observedEl = verdict;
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
    // One line, how many answers to go: it stands in the middle of the phone's bar (CSS).
    document.getElementById('planStatusBar')?.classList.toggle('counting', !planReady());
    const updatedEl = document.getElementById('planStatusUpdated');
    if (updatedEl && !planReady()) updatedEl.classList.remove('show'); // nothing was worked out
    else if (updatedEl && text !== planStatusLastText && planStatusLastText !== null) {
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
    // The cache key is the margin alone, and crossing 820px changes what it counts (the stuck top bar or not).
    onPhoneChange(() => {
      observedMargin = null;
      syncStatusBarObserver();
    });
    // Back on the phone's dashboard (showPhoneScreen has scrolled to the top) the class is stale: the verdict was not
    // displayed, and an observer reports changes only (not displayed → displayed but out of view is no change). So set it
    // from the verdict's geometry with the transitions off for this frame (no flash of the bar over the verdict), then
    // rebuild the observer, whose first callback reports the real state (and catches a caller that scrolls to a card next).
    document.addEventListener('phone-screen-change', (e) => {
      if (e.detail.screen !== 'dashboard' || !isPhone()) return;
      const bar = document.getElementById('planStatusBar'),
        verdict = answerAnchor();
      if (!bar || !verdict) return;
      bar.style.transition = 'none';
      const r = verdict.getBoundingClientRect();
      bar.classList.toggle('verdict-in-view', r.bottom > bar.offsetHeight && r.top < window.innerHeight);
      void bar.offsetHeight; // one reflow: the class applies with the transitions off
      requestAnimationFrame(() => {
        bar.style.transition = '';
      });
      observedMargin = null;
      syncStatusBarObserver();
    });
    document.getElementById('planStatusBar').addEventListener('click', () => {
      const bar = document.getElementById('planStatusBar');
      if (document.getElementById('workspace').dataset.mobileView === 'inputs') {
        setMobileView('dashboard');
      }
      const metrics = document.querySelector('.metrics');
      if (!planReady()) openSetupPanel();
      else if (metrics) {
        metrics.scrollIntoView({ behavior: 'smooth', block: 'start' });
        metrics.classList.add('flash-highlight');
        setTimeout(() => metrics.classList.remove('flash-highlight'), 1200);
      }
      bar.setAttribute('aria-expanded', 'true');
      setTimeout(() => bar.setAttribute('aria-expanded', 'false'), 1200);
    });
  }
