// The canvas charts' plot pads: fixed above 820 px, sized to the y labels on the phone

import { isPhone } from '../layout/phone-only.js';

  // The plot's pads for ctx (its font already set) and the y labels the chart draws. Above 820 px today's fixed pads, so the
  // desktop draws the same pixels; on the phone the left pad fits the widest label (drawn right-aligned at p.l - 9, so 4 px
  // clear of the canvas edge) and the right pad is narrower, to give the plot the width.
  export function plotPad(ctx, labels) {
    if (!isPhone()) return { l: 66, r: 18, t: 16, b: 40 };
    return { l: Math.ceil(Math.max(0, ...labels.map((t) => ctx.measureText(t).width))) + 13, r: 10, t: 16, b: 40 };
  }
