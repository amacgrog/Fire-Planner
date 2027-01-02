// The plan fingerprint: what a stored plan was made for. planFingerprintJson is the end-value plan's (the card's saved plans), historyPlanFingerprint the history plan's.

import { withoutInertListKeys } from '../../../shared/core/inputs/lists.js';
import { fnv1a32 } from '../../../shared/core/format/hash.js';
import { movesChangePlan, statesLivedIn } from '../tax/resident-state.js';
import { activeHomeMoves } from '../../../shared/core/income/home-moves.js';
import { workingYearBondsChanged } from '../../../shared/core/projection/year-factors.js';

// The JSON a stored plan's fingerprint hashes: normalizeState(s) without the stored plan, the two dismissal lists, the guidance goals, the setup record
// and the start-age switch (feedback B1: the ages carry its whole effect, and the new key would make every saved plan stale).
// The benefit cut's two keys (feedback B2) count only while the cut is on, appended after the rest: with no cut the JSON is
// the one saved plans were made for, and a plan applied without a cut reads stale once one is set (the cliff plan reads it).
// A fixed-term loan's revolving keys (feedback B3) are left out too (withoutInertListKeys), so a saved plan with a loan stays fresh.
// The Social Security basis and collecting keys (SS claiming optimizer PR 1) count only away from their defaults ('atClaim',
// false), each appended after the rest, so no saved plan goes stale when they ship (spec 9's rule for every new key). The widowed
// keys (PR 2) count only for a widowed single person (the engine reads them only then), each away from its default. The
// federal rate change's three keys (feedback C2) count only while its percent is not 0, appended after the rest.
// Withdrawal timing counts only away from 'end' (the convention every plan before the setting was made for). Its default became
// 'mid' (2026-11-28), so the default is in the hash: a deliberate break from spec 9's rule, because the numbers moved. A plan
// applied before the flip reads "computed for different inputs" (the guard still compares it), and fresh again at 'end'.
function fingerprintBody(inputs, history) {
  const { storedPlan, healthcareMode, k401ModeA, k401ModeB, k401PayPctA, k401PayPctB, iraModeA, iraModeB, iraYearlyA, iraYearlyB, dismissedEstimates, dismissedUnusualAssumptions, guidanceGoals, setupRecord, ssLateStartEnabled, ssBenefitCutPct, ssBenefitCutStartYear, ssBenefitBasisA, ssBenefitBasisB, ssCollectingA, ssCollectingB, ssWidowed, ssSurvivorMonthlyFra, ssSurvivorQuoteMonthly, ssSurvivorQuoteAge, ssSurvivorStartAge, ssSurvivorCollecting, ssSurvivorCoupleStartAge, pensionSurvivorPctA, pensionSurvivorPctB, fedRateChangePct, fedRateChangeYear, fedRateChangeGains, bondStart, buyPriceBasis, bondTradPct, bridgeBondYears, bondGlideYears, bondNowTradPct, bondNowRothPct, bondNowTaxablePct, bondBuyStart, bondBuyYears, bondDrawdownPct, bondSizing, bondCapPct, withdrawalTiming, incomeChanges, otherAssets, heirsEnabled, heirsTaxPct, medicalCare, medicalChanges, stateMoves, homeMoves, homePaid, hsaEnabled, hsaBalanceA, hsaBalanceB, hsaContribA, hsaContribB, hsaEmployerA, hsaEmployerB, hsaCoverage, hsaUse, ...rest } = withoutInertListKeys(inputs);
  const out = ssBenefitCutPct > 0 ? { ...rest, ssBenefitCutPct, ssBenefitCutStartYear } : rest;
  if (ssBenefitBasisA !== 'atClaim') out.ssBenefitBasisA = ssBenefitBasisA;
  if (ssBenefitBasisB !== 'atClaim') out.ssBenefitBasisB = ssBenefitBasisB;
  if (ssCollectingA) out.ssCollectingA = true;
  if (ssCollectingB) out.ssCollectingB = true;
  if (rest.singlePerson && ssWidowed) {
    out.ssWidowed = true;
    if (ssSurvivorMonthlyFra !== 0) out.ssSurvivorMonthlyFra = ssSurvivorMonthlyFra;
    if (ssSurvivorQuoteMonthly !== 0) out.ssSurvivorQuoteMonthly = ssSurvivorQuoteMonthly;
    if (ssSurvivorQuoteAge !== 60) out.ssSurvivorQuoteAge = ssSurvivorQuoteAge;
    if (ssSurvivorStartAge !== null) out.ssSurvivorStartAge = ssSurvivorStartAge;
    if (ssSurvivorCollecting) out.ssSurvivorCollecting = true;
  }
  // SS couple-survivor view PR B: the couple's survivor start counts only for a couple with survivor modeling, away from null.
  if (!rest.singlePerson && rest.survivorEnabled && ssSurvivorCoupleStartAge !== null) out.ssSurvivorCoupleStartAge = ssSurvivorCoupleStartAge;
  // Feedback C2: the federal rate change counts only while its percent is not 0 (the year and the gains box do nothing then).
  if (fedRateChangePct !== 0) {
    out.fedRateChangePct = fedRateChangePct;
    out.fedRateChangeYear = fedRateChangeYear;
    out.fedRateChangeGains = fedRateChangeGains;
  }
  // Bond reserve split PR 1: the start counts only away from its default ('build'), appended last, so no saved plan goes stale.
  if (bondStart !== 'build') out.bondStart = bondStart;
  // PR 2: the traditional share counts only away from its default (100), appended after bondStart.
  if (bondTradPct !== 100) out.bondTradPct = bondTradPct;
  // PR 3: the bridge size counts only away from its default (0), appended after bondTradPct.
  if (bridgeBondYears !== 0) out.bridgeBondYears = bridgeBondYears;
  // Step 2: the glide counts only away from 0 and with a reserve (the engine ignores it at 0 years), appended after bridgeBondYears.
  if (bondGlideYears !== 0 && rest.bondYears > 0) out.bondGlideYears = bondGlideYears;
  // Step 4: the bonds owned now count only away from 0 and only under 'build' with a reserve or a bridge (the engine reads them only
  // then: sliders left behind under 'held' stale nothing), appended after bondGlideYears, so no saved plan goes stale.
  if (bondStart === 'build' && (rest.bondYears > 0 || bridgeBondYears > 0)) {
    if (bondNowTradPct !== 0) out.bondNowTradPct = bondNowTradPct;
    if (bondNowRothPct !== 0) out.bondNowRothPct = bondNowRothPct;
    if (bondNowTaxablePct !== 0) out.bondNowTaxablePct = bondNowTaxablePct;
    // Step 4 (H14): when the Build plan buys, each only away from its default, appended after the sliders (no saved plan goes stale).
    if (bondBuyStart !== 'retire') out.bondBuyStart = bondBuyStart;
    if (bondBuyYears !== 0) out.bondBuyYears = bondBuyYears;
  }
  // Withdrawal timing: counts only away from 'end' (the pre-setting convention; the default is 'mid'), appended last.
  if (withdrawalTiming !== 'end') out.withdrawalTiming = withdrawalTiming;
  // Home growth PR 2: the price basis counts only away from its default ('market') and only for rent then buy (the engine reads it
  // only then), appended last, so no saved plan goes stale.
  if (buyPriceBasis !== 'market' && rest.tenure === 'rentThenBuy') out.buyPriceBasis = buyPriceBasis;
  // PR 5: the income changes count only when the list holds a row (the empty default keeps every saved plan fresh), appended last.
  if (incomeChanges !== undefined && incomeChanges.length > 0) out.incomeChanges = incomeChanges;
  // PR 7: the other assets count only when the list holds a row, appended after the income changes.
  if (otherAssets !== undefined && otherAssets.length > 0) out.otherAssets = otherAssets;
  // Step 3: the down-market threshold counts only away from 0, with no reserve gate (it also decides when cash goes first): always in
  // the history fingerprint (the history runs read it), and in the end-value plan's only under a market scenario in the bucket order
  // (the only standard-side run that reads it), so setting it stales no saved plan it cannot change. Appended after otherAssets.
  const bucketOrderRuns = history || (rest.marketScenario && rest.marketScenario.order !== 'standard');
  if (bondDrawdownPct !== 0 && bucketOrderRuns) out.bondDrawdownPct = bondDrawdownPct;
  // Step 5: the reserve's sizing and cap count only away from their defaults and only with a retirement reserve, in both fingerprints
  // (every run mode reads them). Appended after bondDrawdownPct, so no saved plan goes stale.
  if (bondSizing === 'net' && rest.bondYears > 0) out.bondSizing = bondSizing;
  if (bondCapPct !== 0 && rest.bondYears > 0) out.bondCapPct = bondCapPct;
  // Plan for heirs: the two keys count only while the box is on (the engine reads the rate only then), in both fingerprints, so no saved
  // plan goes stale. Appended after the reserve's.
  if (heirsEnabled) {
    out.heirsEnabled = true;
    out.heirsTaxPct = heirsTaxPct;
  }
  // The pension that goes on to a survivor counts only away from 0, for a couple with survivor modeling, and for the partner who dies (the engine reads no other).
  if (!rest.singlePerson && rest.survivorEnabled) {
    if (pensionSurvivorPctA > 0 && rest.survivorPartner === 'A') out.pensionSurvivorPctA = pensionSurvivorPctA;
    if (pensionSurvivorPctB > 0 && rest.survivorPartner === 'B') out.pensionSurvivorPctB = pensionSurvivorPctB;
  }
  // Medical care and the HSA (2026-12-26): the yearly cost counts only above 0, its changes only with a row, and the hsa keys only while
  // the box is on, so no saved plan goes stale.
  if (medicalCare > 0) out.medicalCare = medicalCare;
  if (medicalChanges !== undefined && medicalChanges.length > 0) out.medicalChanges = medicalChanges;
  if (hsaEnabled) Object.assign(out, { hsaEnabled, hsaBalanceA, hsaBalanceB, hsaContribA, hsaContribB, hsaEmployerA, hsaEmployerB, hsaCoverage, hsaUse });
  // A 401(k) set as a percent of pay and an IRA set in dollars count only while set that way, so no saved plan goes stale.
  if (k401ModeA === 'pay') Object.assign(out, { k401ModeA, k401PayPctA });
  if (k401ModeB === 'pay') Object.assign(out, { k401ModeB, k401PayPctB });
  if (iraModeA === 'dollars') Object.assign(out, { iraModeA, iraYearlyA });
  if (iraModeB === 'dollars') Object.assign(out, { iraModeB, iraYearlyB });
  // Moves to another state count by the states they lead to, so neither the new key nor a row that changes nothing (unfinished, past the
  // plan's end, to the state already lived in) stales a saved plan.
  if (stateMoves !== undefined && stateMoves.length > 0 && movesChangePlan(inputs)) out.statesLivedIn = statesLivedIn(inputs);
  // Home moves count only when one happens; what today's home cost only when one sells it.
  const moving = activeHomeMoves(inputs);
  if (moving.length > 0) {
    out.homeMoves = moving;
    if (rest.tenure === 'own' && homePaid !== null) out.homePaid = homePaid;
  }
  // The premium estimated by state and age counts only while it is on.
  if (healthcareMode === 'state') out.healthcareMode = healthcareMode;
  // historyPlanFingerprint only: the start-age switch counts (D27), appended after the rest.
  if (history && ssLateStartEnabled !== undefined) out.ssLateStartEnabled = ssLateStartEnabled;
  // First-time user fixes (2026-12-27): the bucket strategy buys no reserve bonds while somebody still works. No input changed, but the runs
  // did, so a plan made before the rule must go stale where it runs in the bucket order (bondDrawdownPct's test) and the rule changed its
  // runs (workingYearBondsChanged). A retired household's plan, and an end-value plan outside such a scenario, stay fresh. Appended last.
  if (bucketOrderRuns && workingYearBondsChanged(inputs)) out.bondsFromRetirement = true;
  return out;
}

// planFingerprintJson(inputs) takes inputs already through normalizeState (the card calls it on normalizeState(s)): the JSON a stored
// plan's fingerprint hashes.
export function planFingerprintJson(inputs) {
  return JSON.stringify(fingerprintBody(inputs, false));
}

// A history plan's fingerprint (spec D2, D27): the hash of the same body plus ssLateStartEnabled, serialized with sorted keys at
// every depth (the canonical replacer of monteCarloSeed), on the inputs as the engine sees them, not normalized: a typed box
// writes an unrounded value and a UI-added list row has another key order than a normalized one. Apply and the engine both call
// it on the same object, so what Apply stores is what the engine compares.
export function historyPlanFingerprint(inputs) {
  const canonical = JSON.stringify(fingerprintBody(inputs, true), (k, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v
  );
  return String(fnv1a32(canonical));
}
