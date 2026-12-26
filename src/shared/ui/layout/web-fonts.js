// Redraws once the inlined typefaces are ready: a canvas drawn before that has the fallback font

import { render } from '#country/ui/seam-render';
import { syncPanelMaxHeight, syncTopbarHeight } from './layout-metrics.js';

  // The faces are data: URIs, so they decode a moment after the first draw; an HTML label swaps by itself, a canvas does not.
  export function wireWebFonts() {
    if (!document.fonts || document.fonts.check('12px "Libre Franklin"')) return;
    document.fonts.load('12px "Libre Franklin"').then(() => {
      render();
      syncTopbarHeight();
      syncPanelMaxHeight();
    }, () => {});
  }
