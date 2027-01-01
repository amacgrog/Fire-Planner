// normalizeState for Canada: merges a raw saved state over defaults with guards

import { normalizeHomeMoves } from '../../../shared/core/inputs/home-move-rows.js';
import { migrateSaveBondDefaults } from './bond-defaults-migration.js';
import { clampBenefitCutPct } from './benefit-cut.js';
import { defaults } from './defaults.js';
import { FIELDS } from './fields.js';
import { normalizeCaChildren, normalizeCaLumps, normalizeCaStreams } from './list-rules.js';
import { normalizeIncomeChanges, normalizeOtherAssets } from '../../../shared/core/inputs/life-event-lists.js';
import { normalizeGoals } from '../../../shared/core/inputs/guidance-scope.js';
import { normalizeLists } from '../../../shared/core/inputs/lists.js';
import { normalizeBondFields } from '../../../shared/core/inputs/bond-fields.js';
import { repairNumbers } from '../../../shared/core/inputs/field-limits.js';
import { prunePlanStartKeys, CANADA_PLAN_START_KEYS } from '../../../shared/core/inputs/plan-start-keys.js';
import { normalizeMarketScenario } from '../../../shared/core/inputs/market-scenario.js';
import { normalizeSetupRecord, reopenUnread } from '../../../shared/core/inputs/setup-record.js';
import { clampCppStartAges } from '../income/cpp-oas.js';
import { storedGains } from './cpp-estimate.js';
import { isValidDrawPlan } from '../withdrawals/draw-plan.js';
import { clampFedRateChangePct, fedRateYear } from '../../../shared/core/inputs/fed-rate-change.js';
import { wholeAge } from '../../../shared/core/inputs/clamps.js';

  // A save from before V152 holds one household RRSP and one TFSA balance (`traditional`, `roth`). Each becomes two equal halves, which is
  // how the tax read it; a single person's is all theirs.
  function splitPooledAccounts(s, raw, problems = []) {
    if (!raw || typeof raw !== 'object') return;
    for (const [old, keyA, keyB] of [['traditional', 'rrspA', 'rrspB'], ['roth', 'tfsaA', 'tfsaB']]) {
      if (!(old in raw)) continue;
      // Repaired as any stored amount is, before it is split (repairNumbers reads the new keys only).
      const pooled = { [old]: raw[old] };
      const found = repairNumbers(pooled, raw, { [old]: defaults[keyA] + defaults[keyB] });
      s[keyA] = raw.singlePerson ? pooled[old] : pooled[old] / 2;
      s[keyB] = raw.singlePerson ? 0 : pooled[old] / 2;
      delete s[old];
      // Told per partner, at the amount each one now holds.
      for (const p of found) for (const key of raw.singlePerson ? [keyA] : [keyA, keyB]) problems.push({ ...p, key, now: s[key] });
    }
  }

  // opts.problems: an array that collects what repairNumbers changed (a load tells the person); opts.save: `raw` is a stored
  // plan, so it reads the bond reserve keys it lacks at their old defaults (bond-defaults-migration.js); opts.plan is US only.
  export function normalizeState(raw, opts = {}) {
    if (opts?.save === true) raw = migrateSaveBondDefaults(raw);
    const s = { ...defaults, ...(raw || {}) };
    splitPooledAccounts(s, raw, opts?.problems);
    const repaired = repairNumbers(s, raw, defaults, []);
    opts?.problems?.push(...repaired);
    // A stored plan from before the choice existed keeps its amounts as typed; the default ('at65') is for a new plan.
    if (raw && typeof raw === 'object') for (const key of ['cppBenefitBasisA', 'cppBenefitBasisB', 'oasBenefitBasisA', 'oasBenefitBasisB']) if (!(key in raw)) s[key] = 'atClaim';
    // The same for the withdrawal timing: 'mid' is for a new plan, and a save without the key was worked out at the year's end.
    if (raw && typeof raw === 'object' && !('withdrawalTiming' in raw)) s.withdrawalTiming = 'end';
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
    clampCppStartAges(s);
    for (const key of ['cppEarlyA', 'cppEarlyB']) s[key] = storedGains(s[key]);
    s.cppWidowed = s.cppWidowed === true;
    clampBenefitCutPct(s);
    s.benefitCutYear = fedRateYear(s.benefitCutYear, defaults.benefitCutYear);
    clampFedRateChangePct(s);
    s.fedRateChangeYear = fedRateYear(s.fedRateChangeYear, defaults.fedRateChangeYear);
    normalizeBondFields(s, defaults);
    if (!isValidDrawPlan(s.drawPlan)) s.drawPlan = null;
    s.fiWithdrawalRate = Math.min(15, Math.max(0.5, Number(s.fiWithdrawalRate) || defaults.fiWithdrawalRate));
    normalizeLists(s, raw);
    normalizeCaStreams(s, raw);
    normalizeCaLumps(s, raw);
    normalizeCaChildren(s, raw);
    normalizeIncomeChanges(s, raw, 45);
    normalizeOtherAssets(s, raw);
    normalizeHomeMoves(s, raw, { paid: false, term: 25 });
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
    // The setup record (setup-record.js) is deleted when there is none, for the same reason: no key means a plan from before it.
    const setupRecord = normalizeSetupRecord(s.setupRecord);
    if (setupRecord) s.setupRecord = setupRecord;
    else delete s.setupRecord;
    reopenUnread(s, raw, repaired);
    return s;
  }
