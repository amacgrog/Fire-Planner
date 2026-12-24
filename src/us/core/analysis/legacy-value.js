// The US legacy figure: the plan's end value in today's dollars, the home included, and the sentence that names it

import { displayValueOf } from '../../../shared/core/format/display-value.js';
import { compact } from '../../../shared/core/format/numbers.js';
import { pricingContextFor } from '../../../shared/core/projection/run-source.js';
import { endTaxUS } from '../cliff-plan/solver.js';

  // The last row's total, in today's dollars.
  export function legacyValue(ctx, sim) {
    const last = sim.rows[sim.rows.length - 1];
    return displayValueOf('real', ctx.inputs.inflation, last.total, last.year, last.cumFactor);
  }

  // Plan for heirs: the same figure less the heirs' income tax on the traditional money left, as a clause; '' while the box is off or no tax is due.
  export function legacyExtra(ctx, sim) {
    if (!ctx.inputs.heirsEnabled) return '';
    const tax = endTaxUS(pricingContextFor(ctx), sim);
    if (tax === 0) return '';
    const last = sim.rows[sim.rows.length - 1],
      left = displayValueOf('real', ctx.inputs.inflation, last.total - tax, last.year, last.cumFactor);
    return `, about ${compact(left)} after your heirs' income tax at ${ctx.inputs.heirsTaxPct}%`;
  }

  export const LEGACY_PHRASE = (x) => `the plan ends with about ${x} in today's dollars, the home included`;
