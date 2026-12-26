// Cleans a raw or saved state into a valid one (normalizeState)

import { normalizeGoals } from '../../../shared/core/inputs/guidance-scope.js';
import { normalizeLists } from '../../../shared/core/inputs/lists.js';
import { wholeAge } from '../../../shared/core/inputs/clamps.js';
import { repairNumbers } from '../../../shared/core/inputs/field-limits.js';
import { prunePlanStartKeys, US_PLAN_START_KEYS } from '../../../shared/core/inputs/plan-start-keys.js';
import { normalizeMarketScenario } from '../../../shared/core/inputs/market-scenario.js';
import { isValidStoredPlan, migrateStoredPlan } from '../../core/cliff-plan/plan-shape.js';
import { defaults } from '../../core/inputs/defaults.js';
import { bondKeysLacking, migrateSaveBondDefaults } from '../../core/inputs/bond-defaults-migration.js';
import { normalizeUsLumps, normalizeUsStreams } from '../../core/inputs/list-rules.js';
import { normalizeIncomeChanges, normalizeOtherAssets } from '../../../shared/core/inputs/life-event-lists.js';
import { clampSsBenefitCutPct, ssBenefitCutYear } from '../../core/inputs/ss-benefit-cut.js';
import { clampFedRateChangePct, fedRateYear } from '../../core/inputs/fed-rate-change.js';
import { clampHeirsTaxPct } from '../../core/inputs/heirs.js';
import { clampSsStartAges } from '../../core/inputs/ss-start-age.js';
import { getBondYears } from '../../../shared/core/projection/year-factors.js';
import { FIELDS } from './fields.js';
import { assignBondOfferPending } from './bond-defaults-flag.js';

  // opts.problems: an array that collects what could not be read as stored (repairNumbers, the pooled balances), for the note a load shows.
  // opts.save: `raw` is a stored state (a save, a scenario, an imported file) becoming the plan or being simulated, so it first
  // reads the bond reserve keys it lacks at their pre-Step 6 values (bond-defaults-migration.js). opts.plan ('boot' or 'load')
  // names the plan-load site: there the offer of the new defaults (bond-defaults-flag.js) is set from what `raw` lacked, before the
  // migration, and only for a save with a reserve (the migrated years read above 0: a save at 0 years is never offered anything).
  // 'load' (a saved scenario opened) sets it either way; 'boot' (this browser's autosave) only sets it, since after the first
  // autosave the save is complete and the persisted flag keeps the offer (through a transient 0 in the years box too).
  export function normalizeState(raw, opts = {}) {
    let offer = null;
    if (opts?.save === true) {
      if (opts.plan === 'load' || opts.plan === 'boot') offer = bondKeysLacking(raw).length > 0;
      raw = migrateSaveBondDefaults(raw);
    }
    const s = { ...defaults, ...(raw || {}) };
    repairNumbers(s, raw, defaults, opts?.problems);
    if (offer !== null) {
      const on = offer && getBondYears(s) > 0;
      if (opts.plan === 'load' || on) assignBondOfferPending(on);
    }
    FIELDS.forEach((field) => {
      // A numeric field's finite numeric string (a hand-edited file, an old save: "24") is read as its number before the
      // values check, as the engine coerced it before the field had a fallback; anything else off the list falls back.
      if (field.fallback !== undefined && field.valueAs === 'number' && typeof s[field.key] === 'string' && s[field.key].trim() !== '' && Number.isFinite(Number(s[field.key])))
        s[field.key] = Number(s[field.key]);
      if (field.fallback !== undefined && !field.values.includes(s[field.key])) s[field.key] = field.fallback;
      if (field.trueUnlessFalse) s[field.key] = s[field.key] !== false;
      // A whole age field (`int`; every age but the retirement ages) is rounded to the nearest, before the clamps below read it.
      if (field.int) s[field.key] = wholeAge(s[field.key]);
    });
    s.retireAgeA = Math.max(s.ageA, Number(s.retireAgeA ?? s.retireAge ?? s.ageA));
    s.retireAgeB = Math.max(s.ageB, Number(s.retireAgeB ?? s.retireAge ?? s.ageB));
    s.lifeExpectancyA = Math.min(110, Math.max(s.lifeExpectancyA, s.ageA + 1));
    s.lifeExpectancyB = Math.min(110, Math.max(s.lifeExpectancyB, s.ageB + 1));
    // Feedback B1: a save from before the switch (no key) whose start age (whole: 70.4 is 70) is past 70 was paid from that age as entered, so it
    // opens with the switch on and keeps its projection; then the start ages are clamped to the limit (70, or 75 with it on).
    if (raw && raw.ssLateStartEnabled === undefined && (wholeAge(Number(raw.ssStartAgeA)) > 70 || wholeAge(Number(raw.ssStartAgeB)) > 70)) s.ssLateStartEnabled = true;
    s.ssLateStartEnabled = s.ssLateStartEnabled === true;
    clampSsStartAges(s);
    // Feedback B2: the benefit cut, 0-100, and its start year (a blank or non-number is the default; rounded up, in range).
    clampSsBenefitCutPct(s);
    s.ssBenefitCutStartYear = ssBenefitCutYear(s.ssBenefitCutStartYear, defaults.ssBenefitCutStartYear);
    // Feedback C2: the federal rate change, -50 to 50, and its start year (B2's rule); the gains box is a FIELDS trueUnlessFalse.
    clampFedRateChangePct(s);
    s.fedRateChangeYear = fedRateYear(s.fedRateChangeYear, defaults.fedRateChangeYear);
    // Plan for heirs: on only when true; the rate a whole percent 0-50 (a blank or non-number is the default).
    s.heirsEnabled = s.heirsEnabled === true;
    clampHeirsTaxPct(s, defaults.heirsTaxPct);
    // SS claiming optimizer PR 1: the "already collecting" boxes are true only when true (the bases are FIELDS choices).
    s.ssCollectingA = s.ssCollectingA === true;
    s.ssCollectingB = s.ssCollectingB === true;
    // SS claiming optimizer PR 2: the widowed inputs (the survivor start age is a FIELDS choice, null or 60-70).
    s.ssWidowed = s.ssWidowed === true;
    s.ssSurvivorCollecting = s.ssSurvivorCollecting === true;
    s.ssSurvivorMonthlyFra = Math.max(0, Number(s.ssSurvivorMonthlyFra) || 0);
    s.ssSurvivorQuoteMonthly = Math.max(0, Number(s.ssSurvivorQuoteMonthly) || 0);
    s.ssSurvivorQuoteAge = Math.min(67, Math.max(60, Math.round(Number(s.ssSurvivorQuoteAge)) || 60));
    // Bond reserve split PR 2: the retirement reserve's traditional share, a whole percent 0-100 (a blank, null or non-number is the default).
    s.bondTradPct = s.bondTradPct !== '' && s.bondTradPct !== null && Number.isFinite(Number(s.bondTradPct)) ? Math.min(100, Math.max(0, Math.round(Number(s.bondTradPct)))) : defaults.bondTradPct;
    // Bond reserve Step 2: the glide's length in whole years, 0 (off) to 15.
    s.bondGlideYears = s.bondGlideYears !== '' && s.bondGlideYears !== null && Number.isFinite(Number(s.bondGlideYears)) ? Math.min(15, Math.max(0, Math.round(Number(s.bondGlideYears)))) : defaults.bondGlideYears;
    // Bond reserve Step 3: the down-market threshold, whole percent drawdown 0 (off) to 50.
    s.bondDrawdownPct = s.bondDrawdownPct !== '' && s.bondDrawdownPct !== null && Number.isFinite(Number(s.bondDrawdownPct)) ? Math.min(50, Math.max(0, Math.round(Number(s.bondDrawdownPct)))) : defaults.bondDrawdownPct;
    // Bond reserve Step 5: the reserve's cap, whole percent 0 (off) to 50, and its sizing ('net' only when exactly that, else 'gross').
    s.bondCapPct = s.bondCapPct !== '' && s.bondCapPct !== null && Number.isFinite(Number(s.bondCapPct)) ? Math.min(50, Math.max(0, Math.round(Number(s.bondCapPct)))) : defaults.bondCapPct;
    // Bond reserve Step 4: the bonds owned now, whole percent of each account kind (0-100).
    s.bondNowTradPct = s.bondNowTradPct !== '' && s.bondNowTradPct !== null && Number.isFinite(Number(s.bondNowTradPct)) ? Math.min(100, Math.max(0, Math.round(Number(s.bondNowTradPct)))) : defaults.bondNowTradPct;
    s.bondNowRothPct = s.bondNowRothPct !== '' && s.bondNowRothPct !== null && Number.isFinite(Number(s.bondNowRothPct)) ? Math.min(100, Math.max(0, Math.round(Number(s.bondNowRothPct)))) : defaults.bondNowRothPct;
    s.bondNowTaxablePct = s.bondNowTaxablePct !== '' && s.bondNowTaxablePct !== null && Number.isFinite(Number(s.bondNowTaxablePct)) ? Math.min(100, Math.max(0, Math.round(Number(s.bondNowTaxablePct)))) : defaults.bondNowTaxablePct;
    // Step 4 (H14): the buy window's length in whole years, 0 (the reserve's length) to 15 (bondBuyStart is a FIELDS choice).
    s.bondBuyYears = s.bondBuyYears !== '' && s.bondBuyYears !== null && Number.isFinite(Number(s.bondBuyYears)) ? Math.min(15, Math.max(0, Math.round(Number(s.bondBuyYears)))) : defaults.bondBuyYears;
    s.fiWithdrawalRate = Math.min(15, Math.max(0.5, Number(s.fiWithdrawalRate) || defaults.fiWithdrawalRate));
    // Employer profit sharing, % of pay: 0 to 25 (the employer's deduction limit, and the usual ceiling for an owner).
    for (const k of ['profitSharingPctA', 'profitSharingPctB']) s[k] = Math.min(25, Math.max(0, Number(s[k]) || 0));
    normalizeLists(s, raw);
    normalizeUsStreams(s, raw);
    normalizeUsLumps(s, raw);
    normalizeIncomeChanges(s, raw);
    normalizeOtherAssets(s, raw);
    prunePlanStartKeys(s, US_PLAN_START_KEYS);
    s.dismissedEstimates = Array.isArray(raw?.dismissedEstimates) ? raw.dismissedEstimates : [];
    s.guidanceGoals = normalizeGoals(raw?.guidanceGoals);
    s.dismissedUnusualAssumptions = Array.isArray(raw?.dismissedUnusualAssumptions)
      ? raw.dismissedUnusualAssumptions
      : [];
    // Retired (Batch 5 step 5, owner decision 2026-10-29): the per-year applied schedules of the old optimizer, not migrated; deleted
    // here because the spread above carries unknown keys through (or a saved file re-migrates them on every load).
    delete s.appliedRothSchedule;
    delete s.appliedMixSchedule;
    // storedPlan (Batch 5 step 4a): the saved cliff plan, kept as the very object when it passes the guard, else null. A v1
    // plan saved before `conv` (Batch 5 step 5b piece 3) is first migrated to a copy ending with `conv: null` (the raw input is
    // never written); a plan that already has `conv` keeps its identity.
    s.storedPlan = migrateStoredPlan(s.storedPlan);
    s.storedPlan = isValidStoredPlan(s.storedPlan) ? s.storedPlan : null;
    // Retirement accounts (see the defaults): balances and Roth IRA basis are non-negative
    // dollars, the Roth 401(k) basis is 0-100 percent. The pooled fields of older saves
    // (traditional, roth, traditionalSharePctA, rothBasisPct) are retired and not migrated
    // (owner decision, Batch 3A): they are deleted here because the spread above carries
    // unknown keys through, and an old save opens with empty retirement accounts.
    // An old save has none of the account keys, which would otherwise read as the example's balances.
    const accounts = ['tradIra', 'trad401k', 'rothIra', 'roth401k'].flatMap((k) => [k + 'A', k + 'B']);
    const pooled = ['traditional', 'roth'].filter((k) => Number(raw?.[k]) > 0);
    if (pooled.length > 0 && !accounts.some((k) => Object.hasOwn(raw, k))) {
      accounts.forEach((k) => (s[k] = 0));
      opts?.problems?.push({ key: 'pooled', was: pooled.map((k) => Number(raw[k])), now: 0 });
    }
    ['traditional', 'roth', 'traditionalSharePctA', 'rothBasisPct'].forEach((k) => delete s[k]);
    ['A', 'B'].forEach((p) => {
      ['tradIra', 'trad401k', 'rothIra', 'roth401k', 'rothIraBasis'].forEach((k) => {
        const v = Number(s[k + p]);
        s[k + p] = Number.isFinite(v) ? Math.max(0, v) : defaults[k + p];
      });
      const pctV = Number(s['roth401kBasisPct' + p]);
      s['roth401kBasisPct' + p] = Number.isFinite(pctV) ? Math.min(100, Math.max(0, pctV)) : defaults['roth401kBasisPct' + p];
      const iraPctV = Number(s['tradIraBasisPct' + p]);
      s['tradIraBasisPct' + p] = Number.isFinite(iraPctV) ? Math.min(100, Math.max(0, iraPctV)) : defaults['tradIraBasisPct' + p];
    });
    // Rule of 55 was one household checkbox before it became a per-partner election: a ticked old box
    // ticks both partners (the engine already required each partner's own retirement age of 55 or more,
    // so the numbers do not move). Deleted because the spread above carries unknown keys through.
    if (raw && raw.ruleOf55Enabled === true && raw.ruleOf55A === undefined && raw.ruleOf55B === undefined) s.ruleOf55A = s.ruleOf55B = true;
    delete s.ruleOf55Enabled;
    // The 401(k) and IRA contribution types were one household choice each before they became per-partner:
    // an old choice is copied to both partners (the engine read the one value for both, so no number moves).
    // Deleted because the spread above carries unknown keys through.
    [['k401Type', 'k401Type'], ['iraType', 'iraType']].forEach(([old, base]) => {
      if (raw && (raw[old] === 'traditional' || raw[old] === 'roth') && raw[base + 'A'] === undefined) s[base + 'A'] = raw[old];
      if (raw && (raw[old] === 'traditional' || raw[old] === 'roth') && raw[base + 'B'] === undefined) s[base + 'B'] = raw[old];
      delete s[old];
    });
    // 72(t) SEPP is elected per account (sepp72tIra/K401 A/B, with a first-payment age; 0 means at the
    // owner's retirement age). The household-wide flags of older saves (sepp72tEnabled, and its A/B
    // split) are retired and not migrated (owner decision, Batch 3B): deleted here because the spread
    // above carries unknown keys through.
    ['sepp72tEnabled', 'sepp72tEnabledA', 'sepp72tEnabledB'].forEach((k) => delete s[k]);
    ['sepp72tIraAgeA', 'sepp72tK401AgeA', 'sepp72tIraAgeB', 'sepp72tK401AgeB'].forEach((k) => {
      const v = Number(s[k]);
      s[k] = Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : defaults[k];
    });
    // The market scenario is deleted when off, never set to null: the spread above carries unknown keys through, and a null key
    // would change every state's JSON, cache key and Monte Carlo seed.
    const ms = normalizeMarketScenario(s.marketScenario);
    if (ms) s.marketScenario = ms;
    else delete s.marketScenario;
    return s;
  }
