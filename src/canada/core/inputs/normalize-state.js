// normalizeState for Canada: merges a raw saved state over defaults with guards

import { defaults } from './defaults.js';
import { FIELDS } from './fields.js';
import { normalizeCaLumps, normalizeCaStreams } from './list-rules.js';
import { normalizeIncomeChanges, normalizeOtherAssets } from '../../../shared/core/inputs/life-event-lists.js';
import { normalizeGoals } from '../../../shared/core/inputs/guidance-scope.js';
import { normalizeLists } from '../../../shared/core/inputs/lists.js';
import { repairNumbers } from '../../../shared/core/inputs/field-limits.js';
import { prunePlanStartKeys, CANADA_PLAN_START_KEYS } from '../../../shared/core/inputs/plan-start-keys.js';
import { normalizeMarketScenario } from '../../../shared/core/inputs/market-scenario.js';
import { wholeAge } from '../../../shared/core/inputs/clamps.js';

  // opts.problems: an array that collects what repairNumbers changed (a load tells the person); opts.save and opts.plan are US only.
  export function normalizeState(raw, opts = {}) {
    const s = { ...defaults, ...(raw || {}) };
    repairNumbers(s, raw, defaults, opts?.problems);
    FIELDS.forEach((field) => {
      if (field.fallback !== undefined && !field.values.includes(s[field.key])) s[field.key] = field.fallback;
      if (field.trueUnlessFalse) s[field.key] = s[field.key] !== false;
      // A whole age field (`int`; every age but the retirement ages) is rounded to the nearest, before the clamps below read it.
      if (field.int) s[field.key] = wholeAge(s[field.key]);
    });
    s.retireAgeA = Math.max(s.ageA, Number(s.retireAgeA ?? s.retireAge ?? s.ageA));
    s.retireAgeB = Math.max(s.ageB, Number(s.retireAgeB ?? s.retireAge ?? s.ageB));
    s.lifeExpectancyA = Math.min(110, Math.max(s.lifeExpectancyA, s.ageA + 1));
    s.lifeExpectancyB = Math.min(110, Math.max(s.lifeExpectancyB, s.ageB + 1));
    // The fourth federal bracket was saved as 29.29 before it was corrected to 29%; the old value matches no
    // bracket in federalBracketCeilingCA and would fall back to the 33% ceiling.
    if (Number(s.meltdownBracket) === 29.29) s.meltdownBracket = 29;
    s.fiWithdrawalRate = Math.min(15, Math.max(0.5, Number(s.fiWithdrawalRate) || defaults.fiWithdrawalRate));
    normalizeLists(s, raw);
    normalizeCaStreams(s, raw);
    normalizeCaLumps(s, raw);
    normalizeIncomeChanges(s, raw, 45);
    normalizeOtherAssets(s, raw);
    prunePlanStartKeys(s, CANADA_PLAN_START_KEYS);
    s.dismissedEstimates = Array.isArray(raw?.dismissedEstimates) ? raw.dismissedEstimates : [];
    s.guidanceGoals = normalizeGoals(raw?.guidanceGoals);
    s.dismissedUnusualAssumptions = Array.isArray(raw?.dismissedUnusualAssumptions)
      ? raw.dismissedUnusualAssumptions
      : [];
    // The market scenario is deleted when off, never set to null: the spread above carries unknown keys through, and a null key
    // would change every state's JSON, cache key and Monte Carlo seed.
    const ms = normalizeMarketScenario(s.marketScenario);
    if (ms) s.marketScenario = ms;
    else delete s.marketScenario;
    return s;
  }
