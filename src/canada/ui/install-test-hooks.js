// Test hooks this planner exposes on window

import { cppContribution, federalTaxCA, incomeTaxCA, medicalClaimToB, oasClawback, payrollItems, personTaxCA, provincialTaxCA, quebecHsf, quebecPoolAmount, quebecRamq, solvePensionSplit, taxFor, ontarioHealthPremium } from '../core/tax/tax.js';
import { FIELDS } from '../core/inputs/fields.js';
import { getBenefits, gisAnnual, gisEmploymentExemption, interpKnots, benefitsFor, gisIncomeRoom } from '../core/benefits/benefits.js';
import { housingForYear, homeBuyerAmounts } from '../core/income/year-stages.js';
import { cppAndOasIncome, oasAgeFactor } from '../core/income/cpp-oas.js';
import { probateFee, afterTaxEstate } from '../core/analysis/estate.js';
import { PROVINCE_RULES } from '../core/tax/province-rules.js';
import { flushCppClaiming } from './results/cpp-claiming.js';
import { applyPlanSearch, clearDrawPlan, flushPlanSearch, startPlanSearch } from './results/plan-optimizer.js';
import { computeRothOptimizer } from './results/roth-optimizer.js';
import { drawTaxable } from '../../shared/core/withdrawals/draws.js';
import { dependentsInYear, qualifyingChildCount } from '../../shared/core/inputs/lists.js';
import { displayValue } from '../../shared/core/format/charts.js';
import { state } from '../../shared/core/store.js';
import { taxIndexFactor } from '../../shared/core/projection/year-factors.js';
import { storeContext } from '../core/projection/store-context.js';
import { solveTraditionalForNet, solveTraditionalForNetFromNeed } from '../core/withdrawals/draws.js';
import { BENEFIT_RULES } from '../core/benefits/benefit-rules.js';
import { assignLastCagrSims, lastCagrSims, renderChartView } from './charts/chart-view.js';
import { assignCountryAnalysis } from '../../shared/ui/install-test-hooks.js';

  // A hook with the old signature of an engine function that now takes the run context first: the context is built from the
  // store at each call, so a test that patches the state between calls sees its patch.
  function withStoreCtx(fn) {
    return (...a) => fn(storeContext(), ...a);
  }
  export function installTestHooks() {
    // The Canada part of __test_analysisBundle (src/shared/ui/install-test-hooks.js): the CAGR lines.
    assignCountryAnalysis({ renderChartView, cagrSims: () => lastCagrSims, resetCagrSims: () => assignLastCagrSims(null) });
    window.__test_getState = () => state;
    window.__test_children = { dependentsInYear: (y) => dependentsInYear(state, y), qualifyingChildCount: (y) => qualifyingChildCount(state, y) };
    window.__test_FIELDS = FIELDS;
    window.__test_planSearch = { start: startPlanSearch, apply: applyPlanSearch, clear: clearDrawPlan };
    window.__test_flushPlanSearch = flushPlanSearch;
    window.__test_flushCppClaiming = flushCppClaiming;
    window.__test_tax = { displayValue, solveTraditionalForNet: withStoreCtx(solveTraditionalForNet), solveTraditionalForNetFromNeed: withStoreCtx(solveTraditionalForNetFromNeed), taxFor: withStoreCtx(taxFor), solvePensionSplit: withStoreCtx(solvePensionSplit), federalTaxCA: withStoreCtx(federalTaxCA), provincialTaxCA: withStoreCtx(provincialTaxCA), personTaxCA: withStoreCtx(personTaxCA), oasClawback: withStoreCtx(oasClawback), ontarioHealthPremium, PROVINCE_RULES, BENEFIT_RULES, interpKnots, gisAnnual, gisEmploymentExemption, oasAgeFactor, cppAndOasIncome: withStoreCtx(cppAndOasIncome), incomeTax: withStoreCtx(incomeTaxCA), benefitsFor: withStoreCtx(benefitsFor), getBenefits, gisIncomeRoom: withStoreCtx(gisIncomeRoom), housingForYear: withStoreCtx(housingForYear), drawTaxable: withStoreCtx(drawTaxable), cppContribution: withStoreCtx(cppContribution), quebecPoolAmount: withStoreCtx(quebecPoolAmount), taxIndexFactor: (y) => taxIndexFactor(storeContext(), y), payrollItems: (w, y) => ({ ...payrollItems(storeContext(), w, y) }), homeBuyerAmounts, medicalClaimToB: withStoreCtx(medicalClaimToB), quebecHsf: withStoreCtx(quebecHsf), quebecRamq: withStoreCtx(quebecRamq), probateFee, afterTaxEstate: withStoreCtx(afterTaxEstate), computeRothOptimizer };
  }
