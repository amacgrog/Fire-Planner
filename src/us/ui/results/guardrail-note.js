// The guardrails note beside a cliff plan: results differ with guardrails on, and how much less the plan spends than no plan

import { money } from '../../../shared/core/format/numbers.js';
import { simulateWith } from '../../../shared/core/projection/runs.js';
import { storeRunContext } from '../../core/cliff-plan/planning.js';
import { lifetimeSpending } from '../../../shared/core/analysis/spend-floor.js';

  const GUARDRAIL_NOTE =
    "Guardrails are on. They change your spending as the plan runs, so the best plan here can differ from the one you'd get with them off. A plan isn't picked if it spends less over your lifetime than having no cliff plan, unless it makes the money last longer.";
  // The spending figure shows from this share of the no-plan run's lifetime spending.
  const MIN_SHARE = 0.01;

  const late = (x) => (x === null ? Infinity : x);

  // The note for the plan whose projection is `sim`, made on `inputs`; '' with guardrails off or without a plan. One extra run (the same
  // inputs with no cliff plan), only when it is drawn.
  export function guardrailNoteText(inputs, plan, sim) {
    if (!inputs.guardrailsEnabled || !plan) return '';
    const off = simulateWith(storeRunContext(inputs)),
      without = lifetimeSpending(inputs, off),
      less = without - lifetimeSpending(inputs, sim);
    // why it was picked all the same; a plan picked on market history may have neither reason
    const why = late(sim.depletedAge) > late(off.depletedAge) ? ', but the money lasts longer' : late(sim.homeDrawAge) > late(off.homeDrawAge) ? ', but draws on the house later' : '';
    return less >= MIN_SHARE * without && less >= 1000
      ? `${GUARDRAIL_NOTE} This plan spends about ${money(Math.round(less / 1000) * 1000)} less over your lifetime than having no cliff plan (today's dollars)${why}.`
      : GUARDRAIL_NOTE;
  }
