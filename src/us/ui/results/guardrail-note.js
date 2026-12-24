// The guardrails note beside a cliff plan: results differ with guardrails on, and how much less the plan spends than no plan

import { money } from '../../../shared/core/format/numbers.js';
import { simulateWith } from '../../../shared/core/projection/runs.js';
import { storeRunContext } from '../../core/cliff-plan/planning.js';
import { lifetimeSpending } from '../../core/optimizer/deep-search.js';

  const GUARDRAIL_NOTE =
    "Guardrails are on. They change your spending as the plan runs, so the best plan here can differ from the one you'd get with them off. A higher end value can partly come from spending less along the way.";
  // The spending figure shows from this share of the no-plan run's lifetime spending.
  const MIN_SHARE = 0.01;

  // The note for the plan whose projection is `sim`, made on `inputs`; '' with guardrails off or without a plan. One extra run (the same
  // inputs with no cliff plan), only when it is drawn.
  export function guardrailNoteText(inputs, plan, sim) {
    if (!inputs.guardrailsEnabled || !plan) return '';
    const without = lifetimeSpending(inputs, simulateWith(storeRunContext(inputs))),
      less = without - lifetimeSpending(inputs, sim);
    return less >= MIN_SHARE * without && less >= 1000
      ? `${GUARDRAIL_NOTE} This plan spends about ${money(Math.round(less / 1000) * 1000)} less over your lifetime than having no cliff plan (today's dollars).`
      : GUARDRAIL_NOTE;
  }
