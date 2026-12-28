// Layout listeners: the panel's open / close redraw, resize and viewport handlers

import { applySections, isPanelDocked } from '../inputs/category-rail.js';
import { expandedNow } from './card-layout.js';
import { phoneScreen, showPhoneScreen, syncPhoneBar } from './mobile-view.js';
import { syncKeyboardInset, syncPanelMaxHeight, syncTopbarHeight } from './layout-metrics.js';
import { syncStatusBarObserver, syncStatusBarPlace } from '../results/plan-status-bar.js';
import { render } from '#country/ui/seam-render';

  export function wireLayoutListeners() {
    // Charts measure their canvas via getBoundingClientRect(), which is only
    // correct once .workspace's grid-template-columns transition has
    // actually finished (same reasoning as the chart-expand feature's
    // double-rAF re-render) — re-render once that transition ends rather
    // than mid-animation, so the main/overlay/Sankey charts end up
    // sized to the panel's new (or restored) width, not its old one.
    document.getElementById('workspace').addEventListener('transitionend', (e) => {
      if (e.propertyName === 'grid-template-columns') {
        render();
        syncTopbarHeight();
        syncPanelMaxHeight();
      }
    });
    // Under prefers-reduced-motion the column does not animate, so no transitionend comes: the panel's open and close redraw
    // here. A switch between two sections changes no width and redraws nothing.
    document.addEventListener('input-section-change', (e) => {
      const { from, to } = e.detail || {};
      if ((from === null) === (to === null) || !isPanelDocked()) return;
      const workspace = document.getElementById('workspace');
      const animated = getComputedStyle(workspace).transitionDuration.split(',').some((d) => parseFloat(d) > 0);
      if (animated) return;
      render();
      syncTopbarHeight();
      syncPanelMaxHeight();
    });
    let wasDocked = isPanelDocked();
    window.addEventListener('resize', () => {
      render();
      syncTopbarHeight();
      syncPanelMaxHeight();
      syncStatusBarPlace();
      syncStatusBarObserver();
      syncKeyboardInset();
      // The open section is one value for both widths. Above 820 px the rail is always on screen; at 820 px and under groups
      // are hidden only on a section screen, whose header leads back to the grid. A window narrowed across 820 px lands on
      // the dashboard (the open section is kept, and is the panel's again when it widens), except under the test-only
      // show-all global, whose scripts narrow a desktop page to act on a field. A window widened across 820 px on the phone's
      // card screen leaves it (the card's class goes and a shelf card closes), so the desktop shows as it was. Neither happens
      // while a card is full screen (a phone turned with the cash-flow diagram open): its card must stay, or the diagram goes
      // with it. Closing the diagram catches up (sankey-fullscreen.js).
      applySections();
      const docked = isPanelDocked();
      const full = expandedNow();
      if (!full && wasDocked && !docked && globalThis.__testShowAllSections !== true) showPhoneScreen('dashboard', { push: false, focus: false });
      if (!full && !wasDocked && docked && phoneScreen === 'card') showPhoneScreen('dashboard', { push: false, focus: false });
      wasDocked = docked;
      syncPhoneBar();
    });
    // The sidebar's top edge moves until it sticks, so its height follows the
    // page's scroll (once a frame at most).
    let panelFrame = 0;
    window.addEventListener(
      'scroll',
      () => {
        if (panelFrame) return;
        panelFrame = requestAnimationFrame(() => {
          panelFrame = 0;
          syncPanelMaxHeight();
        });
      },
      { passive: true },
    );
    if (window.visualViewport) {
      const onViewport = () => {
        syncKeyboardInset();
        syncPhoneBar();
      };
      window.visualViewport.addEventListener('resize', onViewport);
      window.visualViewport.addEventListener('scroll', onViewport);
    }
  }
