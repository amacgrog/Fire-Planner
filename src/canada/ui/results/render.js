// The render() function: redraws every result from the current state

import { retireLine } from '../../../shared/core/format/retire-text.js';
import { lockedTotal } from '../../core/accounts/locked-in.js';
import { rrspTotal, tfsaTotal } from '../../core/accounts/partner-accounts.js';
import { provinceTaxTreatmentNote } from '../../core/tax/province-rules.js';
import { renderChartView } from '../charts/chart-view.js';
import { renderBenefitEstimate } from '../../../shared/ui/inputs/benefit-estimate-button.js';
import { renderGroupSummaries } from '../inputs/render-group-summaries.js';
import { annotateRothOptimizer } from './roth-optimizer.js';
import { updateChartXAxisButtons } from '../charts/chart-controls.js';
import { compact } from '../../../shared/core/format/numbers.js';
import { simulate } from '../../../shared/core/projection/simulate.js';
import { monthYear } from '../../../shared/core/format/stub-label.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { dynApplyVisibility } from '../../../shared/ui/inputs/dynamic-lists.js';
import { balanceValue } from '../../../shared/core/format/charts.js';
import { dollarCaption } from '../../../shared/core/format/year-text.js';
import { tableYearFor } from '../../core/tax/year-tables.js';
import { mode, state } from '../../../shared/core/store.js';
import { renderCppClaiming } from './cpp-claiming.js';
import { renderPlanOptimizer } from './plan-optimizer.js';
import { renderBondReserve } from './bond-reserve.js';
import { investmentsEnd } from '../../../shared/core/format/answer-text.js';
import { retirementDay } from '../../../shared/core/projection/retirement-row.js';
import { renderTable } from '../../../shared/ui/results/projection-table.js';
import { computeCountedEstimateIds, markDefaultFields, renderEstimateBadges } from '../../../shared/ui/inputs/estimate-badges.js';
import { renderEstimateReview } from '../../../shared/ui/inputs/estimate-review.js';
import { renderGuidance, scheduleFieldImpacts } from '../../../shared/ui/results/guidance.js';
import { paintExampleNote } from '../../../shared/ui/results/example-note.js';
import { refreshPlanStatusBar, renderPlanVerdict } from '../../../shared/ui/results/plan-verdict.js';
import { renderRothOptimizer } from '../../../shared/ui/results/roth-optimizer-card.js';
import { renderSankey } from '../../../shared/ui/charts/sankey.js';
import { renderMarketScenarioPreview } from '../../../shared/ui/results/market-scenario-preview.js';
import { renderScenarioComparison } from '../../../shared/ui/plans/scenario-comparison.js';
import { cardSettings, renderMarketScenarioCardState } from '../../../shared/ui/plans/market-scenario-card.js';
import { renderMarketScenarioBanner } from '../../../shared/ui/results/market-scenario-banner.js';
import { renderMovePreviewBanner } from '../../../shared/ui/plans/move-preview.js';
import { renderGuidanceAnswers, scheduleGuidanceAnswers } from '../../../shared/ui/results/guidance-answers.js';
import { renderUnusualAssumptions } from '../../../shared/ui/results/unusual-warnings.js';
import { renderNestEggTiles } from '../../../shared/ui/results/nest-egg-tiles.js';
import { renderTotalCosts } from '../../../shared/ui/results/total-costs-line.js';
import { storeContext } from '../../core/projection/store-context.js';
import { checkStateWrites } from '../../../shared/core/edits.js';
import { cancelDeferredRender, clearStale, isDeferredChartView, markDeferredStale } from '../../../shared/ui/results/render-scheduler.js';
import { renderSetupMarks } from '../../../shared/ui/inputs/setup-marks.js';
import { mortgageEndsAtSale } from '../../../shared/core/inputs/home-move-fields.js';
import { renderHomeMoves } from '../../../shared/ui/inputs/home-move-notes.js';
import { renderMatchNotes, renderMonthlyNotes, renderSavingNotes } from '../../../shared/ui/inputs/match-note.js';
import { paintBasisLines } from '../../../shared/ui/results/plan-basis-lines.js';
import { planReady } from '../../../shared/ui/plans/plan-ready.js';
import { comesReady, gateResults } from '../../../shared/ui/plans/setup-panel.js';
import { refreshShelfLines } from '../../../shared/ui/layout/card-layout.js';

  // `light` (a field input, through scheduleRender): skips the deferred panels and marks them stale.
  export function render(opts) {
    checkStateWrites();
    const light = !!(opts && opts.light) && !comesReady();
    if (!light) cancelDeferredRender();
    document.body.classList.toggle('single-person', !!state.singlePerson);
    markDefaultFields();
    paintExampleNote();
    renderGroupSummaries();
    renderSetupMarks();
    renderMatchNotes();
    renderSavingNotes();
    renderMonthlyNotes();
    renderBenefitEstimate();
    const countedEstimateIds = computeCountedEstimateIds();
    renderEstimateBadges(countedEstimateIds);
    if (planReady()) renderGuidance(countedEstimateIds);
    renderEstimateReview();
    // A plan that still needs answers stops here: the panel stands in for the results, and nothing is projected.
    if (gateResults()) return renderHomeMoves(null);
    paintBasisLines();
    const selected = simulate();
    renderHomeMoves(selected.rows);
    const retirement =
        retirementDay(selected.rows, selected.retirementYear),
      end = selected.rows.at(-1);
    document.getElementById('retireAssets').textContent = compact(
      balanceValue(retirement.investable, retirement),
    );
    // Shown while the verdict is collapsed (CSS): its text, which names the ages, is hidden then.
    document.getElementById('planVerdictRetire').textContent = retireLine(state);
    document.getElementById('retireNWSub').textContent = state.otherAssets.length > 0 ? 'Includes home equity and other assets' : 'Includes home equity';
    document.getElementById('retireNW').textContent = compact(
      balanceValue(retirement.total, retirement),
    );
    document.getElementById('retireAssetsSub').textContent = retirement.firstYearEnd
      ? 'at the end of your first retired year'
      : state.singlePerson
        ? `when you retire at age ${retirement.age}, before that year's costs`
        : `when both retire (A ${retirement.age} / B ${retirement.ageB}), before that year's costs`;
    const invest = investmentsEnd(selected, state),
      lasts = document.getElementById('lastsTo');
    lasts.textContent = invest.text;
    lasts.className = invest.age === null ? 'positive' : 'negative';
    document.getElementById('lastsLabel').textContent = invest.label;
    document.getElementById('lastsLabel').dataset.short = invest.age === null ? 'Lasts to' : 'Run out at';
    document.getElementById('lastsSub').textContent = invest.note;
    renderBondReserve(selected, retirement);
    // Months PR 3: the payoff's month and year come from the run (mortgageResultAges: payoffYearIdx / payoffCalMonth, null with no
    // payment and when still owed; with no payment the old payoffAge is today's age, or the buy age for a purchase).
    const payoffAt = () => `${monthYear(CURRENT_YEAR + selected.payoffYearIdx, selected.payoffCalMonth)} (age ${state.ageA + selected.payoffYearIdx})`;
    // A home move that sells the home before its mortgage ends pays it off then.
    const soldAt = mortgageEndsAtSale(state, selected);
    document.getElementById('payoffHint').textContent =
      state.tenure === 'own'
        ? soldAt !== null
          ? `Paid off when you sell at ${soldAt}`
          : selected.payoffYearIdx !== null
          ? `Paid off ${payoffAt()}`
          : selected.payoffAge === state.ageA
            ? 'No mortgage balance'
            : 'Mortgage remains after the projection'
        : '';
    if (state.tenure === 'rentThenBuy') {
      // The buy year and the purchase mortgage's first payment month, from the run (buyYearIdx, buyCalMonth).
      const buyYear = selected.buyYearIdx,
        buyAt = `${monthYear(CURRENT_YEAR + buyYear, selected.buyCalMonth)} (age ${state.ageA + buyYear})`;
      if (state.buyCash)
        document.getElementById('buyPayoffHint').textContent = `Purchased for cash in ${buyAt}`;
      else if (soldAt !== null)
        document.getElementById('buyPayoffHint').textContent = `Mortgage starts ${buyAt}; paid off when you sell at ${soldAt}`;
      else if (selected.payoffYearIdx !== null)
        document.getElementById('buyPayoffHint').textContent = `Mortgage starts ${buyAt}; paid off ${payoffAt()}`;
      else if (selected.payoffAge === state.ageA + buyYear)
        // Nothing borrowed (a 100% down payment): no payment, so no mortgage to start.
        document.getElementById('buyPayoffHint').textContent = `Purchased in ${buyAt}, no mortgage balance`;
      else
        document.getElementById('buyPayoffHint').textContent = `Mortgage starts ${buyAt}; remains after the projection`;
    } else {
      document.getElementById('buyPayoffHint').textContent = '';
    }
    // The loan rows' payoff lines follow the plan start month, Partner A's age, inflation and an asset's sale age.
    dynApplyVisibility('loans');
    const currentInvestable =
      state.taxable + rrspTotal(state) + lockedTotal(state) + tfsaTotal(state) + state.cash + state.fhsa;
    renderNestEggTiles(storeContext(), selected, currentInvestable);
    renderTotalCosts(selected.rows);
    document.getElementById('stateTaxNote').innerHTML = provinceTaxTreatmentNote(state.province, tableYearFor(CURRENT_YEAR));
    document.getElementById('viewCaption').textContent = dollarCaption(mode, tableYearFor(CURRENT_YEAR));
    updateChartXAxisButtons();
    if (!light || !isDeferredChartView()) renderChartView(selected);
    renderTable(selected);
    if (!light) renderPlanVerdict(selected);
    renderMarketScenarioBanner();
    renderMovePreviewBanner();
    renderMarketScenarioCardState();
    renderGuidanceAnswers();
    renderUnusualAssumptions(selected);
    document.getElementById('rothOptimizerCard').hidden = !state.meltdownEnabled;
    renderPlanOptimizer(light);
    renderCppClaiming(light);
    if (light) markDeferredStale();
    else {
      renderOpenCards(selected);
      refreshShelfLines();
      clearStale();
    }
    window.fireProjection = {
      mode,
      retirementAgeA: state.retireAgeA,
      retirementAgeB: state.retireAgeB,
      mortgagePayoffAge: soldAt ?? selected.payoffAge,
      investableAtRetirement: balanceValue(retirement.investable, retirement),
      netWorthAtRetirement: balanceValue(retirement.total, retirement),
      depletedAge: selected.depletedAge,
      endAssets: balanceValue(end.total, end),
    };
    window.fireProjectionRows = selected.rows;
    renderScenarioComparison();
    refreshPlanStatusBar();
    if (!light) {
      scheduleFieldImpacts();
      scheduleGuidanceAnswers();
    }
  }
  // The analysis cards, each only while open (a matching `toggle` listener renders on open).
  function renderOpenCards(selected) {
    if (state.meltdownEnabled && document.getElementById('rothOptimizerCard').open) {
      renderRothOptimizer(selected);
      annotateRothOptimizer();
    }
    if (document.getElementById('sankeyCard').open) renderSankey(selected);
    if (document.getElementById('marketScenarioCard').open) renderMarketScenarioPreview(cardSettings);
  }
  // The deferred pass of a field input (scheduleRender): the panels the light render skipped.
  export function renderDeferred() {
    checkStateWrites();
    if (!planReady()) return;
    const selected = simulate();
    if (isDeferredChartView()) renderChartView(selected);
    renderOpenCards(selected);
    refreshShelfLines();
    renderPlanOptimizer(false);
    renderCppClaiming(false);
    renderPlanVerdict(selected);
    clearStale();
    scheduleFieldImpacts();
    scheduleGuidanceAnswers();
  }
