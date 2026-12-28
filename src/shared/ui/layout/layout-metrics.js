// Measures the topbar, keyboard inset and plan status bar for layout

  // `#reviewNav` (the floating "Next →" pill) is `position:fixed;bottom:...`,
  // anchored to the bottom of the *layout* viewport. When the on-screen
  // keyboard opens for a focused text field, mobile browsers typically leave
  // the layout viewport's height alone and only shrink the *visual*
  // viewport -- so a plain fixed-bottom element ends up positioned behind
  // the keyboard, off the bottom of what's actually visible, which is
  // exactly the reported symptom ("covered up by the number pad ... can't
  // click it when editing a text field"). The fix is the standard one for
  // this class of bug: track `window.visualViewport` (widely supported on
  // mobile browsers) and feed the gap between the layout and visual
  // viewports into a CSS var the fixed element's `bottom` already reads, so
  // it rides up above the keyboard instead of staying pinned under it.
  export function syncKeyboardInset() {
    const vv = window.visualViewport;
    if (!vv) return;
    const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--keyboard-inset', inset + 'px');
  }
  // Whether the on-screen keyboard is up, wherever the page is scrolled. --keyboard-inset cannot say: scrolling with the keyboard
  // up pans the visual viewport down the layout viewport (offsetTop grows), and at its bottom the inset is 0. So this compares
  // the heights alone, with a pinch zoom (scale) taken out; 120 px is more than a browser's own bars and less than any keyboard.
  export function keyboardUp() {
    const vv = window.visualViewport;
    return !!vv && window.innerHeight - vv.height * vv.scale > 120;
  }
  // Above 820 px the rail is sticky under the top bar and as tall as the window below its live top edge: at scroll 0 the
  // disclaimer strip is above the top bar, so the rail is shorter and its bottom items are on screen before any scroll; once
  // stuck it is the window less the top bar. The docked panel (`.panel`, when a section is open) is position:sticky and
  // exactly as tall as the viewport below its current top edge (minus a 22px bottom gap), so it reaches the bottom of the
  // screen at every scroll position. Both tops move while the page scrolls, so this runs on scroll too
  // (wireLayoutListeners()). The panel's top is clamped to its sticky offset: once the page's end pushes the panel up,
  // growing it would only push it further. Also measures the panel title, whose height sets the search bar's sticky `top`.
  export function syncPanelMaxHeight() {
    if (window.innerWidth <= 820) return; // the phone: the rail is the grid and .panel is position:static, nothing to size
    const root = document.documentElement.style;
    const rail = document.getElementById('categoryRail');
    if (rail && rail.offsetParent !== null) {
      const topbarH = parseFloat(root.getPropertyValue('--topbar-h')) || parseFloat(getComputedStyle(rail).top) || 0,
        railH = Math.max(0, Math.round(window.innerHeight - Math.max(rail.getBoundingClientRect().top, topbarH))) + 'px';
      if (root.getPropertyValue('--rail-h') !== railH) root.setProperty('--rail-h', railH);
    }
    const panel = document.querySelector('.panel');
    if (!panel || panel.offsetParent === null) return; // the panel is closed
    const title = panel.querySelector('.panel-title');
    if (title) root.setProperty('--panel-title-h', title.offsetHeight + 'px');
    const stuckTop = parseFloat(getComputedStyle(panel).top) || 0,
      top = Math.max(panel.getBoundingClientRect().top, stuckTop),
      maxH = Math.max(240, Math.round(window.innerHeight - top - 22)) + 'px';
    if (root.getPropertyValue('--panel-max-h') !== maxH) root.setProperty('--panel-max-h', maxH);
  }
  // Where a field the panel scrolls to should land, in viewport pixels: on desktop, 30% of the way down the part of the panel
  // below its sticky header (the search bar is the header's last part); on mobile, 30% of the viewport, and on a short
  // screen just below the sticky stack (the status bar, the section's header and the search bar, by their heights: they may
  // not be stuck yet). The upper third rather than the center, so a field's own <small> descriptor (which can run several
  // lines) stays on screen.
  export function fieldLandingTop(panel) {
    if (!panel) {
      const stack = ['#planStatusBar', '.panel-title', '.field-search-wrap'].reduce((h, sel) => h + (document.querySelector(sel)?.offsetHeight ?? 0), 0);
      return Math.max(window.innerHeight * 0.3, stack + 10);
    }
    const search = panel.querySelector('.field-search-wrap'),
      headerBottom = search && search.offsetParent ? search.getBoundingClientRect().bottom : panel.getBoundingClientRect().top,
      panelBottom = panel.getBoundingClientRect().bottom;
    return headerBottom + (panelBottom - headerBottom) * 0.3;
  }
  // The plan status bar sticks to the top of the viewport (under the top bar above 820 px), and on the phone the section
  // screen's header (.panel-title) and search bar stick under it. `--plan-status-h` is the bar's own height;
  // `--mobile-sticky-h` is the same height, the offset of the phone's sticky stack (the section header's `top`, and the
  // scroll margin of the cards a goal answer's link scrolls to); `--panel-title-h` is the header's height (the search bar
  // sticks under it). All measured rather than guessed, so a copy or font change cannot silently reopen an overlap. The bar
  // keeps no gap below it: its breathing room is bottom padding inside its own opaque box, so content cannot show through.
  export function syncPlanStatusOffsets() {
    const bar = document.getElementById('planStatusBar'),
      panelTitle = document.querySelector('.panel-title');
    if (!bar) return;
    const barH = bar.offsetHeight;
    document.documentElement.style.setProperty('--plan-status-h', barH + 'px');
    document.documentElement.style.setProperty('--mobile-sticky-h', barH + 'px');
    if (panelTitle && panelTitle.offsetParent !== null) {
      document.documentElement.style.setProperty('--panel-title-h', panelTitle.offsetHeight + 'px');
    }
  }
  export function syncTopbarHeight() {
    const tb = document.querySelector('.topbar');
    if (tb) document.documentElement.style.setProperty('--topbar-h', tb.offsetHeight + 'px');
  }
