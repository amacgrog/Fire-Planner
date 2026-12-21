// The render() function: redraws every result from the current state

import { provinceTaxTreatmentNote } from '../../core/tax/province-rules.js';
import { renderChartView } from '../charts/chart-view.js';
import { renderGroupSummaries } from '../inputs/render-group-summaries.js';
import { annotateRothOptimizer } from './roth-optimizer.js';
import { updateChartXAxisButtons } from '../charts/chart-controls.js';
import { compact } from '../../../shared/core/format/numbers.js';
import { simulate } from '../../../shared/core/projection/simulate.js';
import { monthYear } from '../../../shared/core/format/stub-label.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { dynApplyVisibility } from '../../../shared/ui/inputs/dynamic-lists.js';
import { displayValue } from '../../../shared/core/format/charts.js';
import { mode, state } from '../../../shared/core/store.js';
import { getBondYears } from '../../../shared/core/projection/year-factors.js';
import { reserveReadoutYear } from '../../../shared/core/withdrawals/bond-ladder.js';
import { retirementRow } from '../../../shared/core/projection/retirement-row.js';
import { renderTable } from '../../../shared/ui/results/projection-table.js';
import { computeCountedEstimateIds, markDefaultFields, renderEstimateBadges } from '../../../shared/ui/inputs/estimate-badges.js';
import { renderEstimateReview } from '../../../shared/ui/inputs/estimate-review.js';
import { renderGuidance, scheduleFieldImpacts } from '../../../shared/ui/results/guidance.js';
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
import { fiMultiple } from '../../../shared/core/analysis/decisions.js';
import { checkStateWrites } from '../../../shared/core/edits.js';
import { cancelDeferredRender, clearStale, isDeferredChartView, markDeferredStale } from '../../../shared/ui/results/render-scheduler.js';
import { refreshShelfLines } from '../../../shared/ui/layout/card-layout.js';

  // `light` (a field input, through scheduleRender): skips the deferred panels and marks them stale.
  export function render(opts) {
    checkStateWrites();
    const light = !!(opts && opts.light);
    if (!light) cancelDeferredRender();
    document.body.classList.toggle('single-person', !!state.singlePerson);
    markDefaultFields();
    renderGroupSummaries();
    const countedEstimateIds = computeCountedEstimateIds();
    renderEstimateBadges(countedEstimateIds);
    renderGuidance(countedEstimateIds);
    renderEstimateReview();
    const selected = simulate();
    const retirement =
        retirementRow(selected.rows, selected.retirementYear),
      end = selected.rows.at(-1);
    document.getElementById('retireAssets').textContent = compact(
      displayValue(retirement.investable, retirement.year, retirement.cumFactor),
    );
    document.getElementById('dashRetireAge').textContent = state.singlePerson
      ? `Age ${state.retireAgeA}`
      : `A ${state.retireAgeA} / B ${state.retireAgeB}`;
    // The phone shows the retire ages in the verdict (the chip is hidden there; CSS).
    document.getElementById('planVerdictRetire').textContent = state.singlePerson
      ? 'Retire at ' + state.retireAgeA
      : 'Retire at ' + state.retireAgeA + ' · ' + state.retireAgeB;
    document.getElementById('retireNW').textContent = compact(
      displayValue(retirement.total, retirement.year, retirement.cumFactor),
    );
    document.getElementById('retireAssetsSub').textContent = state.singlePerson
      ? `when retired at age ${retirement.age}`
      : `when both retire (A ${retirement.age} / B ${retirement.ageB})`;
    const lasts = document.getElementById('lastsTo');
    lasts.textContent = selected.depletedAge
      ? `Age ${selected.depletedAge}`
      : `Age ${Math.max(state.lifeExpectancyA, state.singlePerson ? 0 : state.lifeExpectancyB)}+`;
    lasts.className = selected.depletedAge ? 'negative' : 'positive';
    document.getElementById('lastsSub').textContent = selected.depletedAge
      ? 'Projected shortfall begins'
      : 'No projected depletion';
    // The build's last year (reserveReadoutYear: rows carry whole years, so a fractional retirementYear never matches R - 1).
    const bondRowYear = reserveReadoutYear(selected.retirementYear),
      bondRow = selected.rows.find((r) => r.year === bondRowYear) || retirement,
      bondAtRetirement = bondRow.bonds;
    document.getElementById('bondLadder').textContent = compact(
      displayValue(bondAtRetirement, bondRow.year, bondRow.cumFactor),
    );
    // A plan that retires this year with the default build: say the reserve is built over the first retired years, and that
    // held is the choice for someone who already owns the bonds (held is opt-in; the buttons follow state.bondStart).
    const bondNote = document.getElementById('bondStartNote'),
      bondYearsNow = getBondYears(state);
    bondNote.hidden = !(selected.retirementYear < 1 && state.bondStart === 'build' && bondYearsNow > 0);
    if (!bondNote.hidden) {
      const n = Math.ceil(bondYearsNow);
      bondNote.textContent = `You retire this year: the reserve is built over your first ${n === 1 ? 'year' : n + ' years'}. Choose held if you already own these bonds.`;
    }
    const fundedYears = selected.ladderTarget
      ? bondAtRetirement / (selected.ladderTarget / getBondYears(state))
      : 0;
    document.getElementById('bondLadderSub').textContent =
      `${fundedYears.toFixed(1)} years of projected costs funded`;
    // Months PR 3: the payoff's month and year come from the run (mortgageResultAges: payoffYearIdx / payoffCalMonth, null with no
    // payment and when still owed; with no payment the old payoffAge is today's age, or the buy age for a purchase).
    const payoffAt = () => `${monthYear(CURRENT_YEAR + selected.payoffYearIdx, selected.payoffCalMonth)} (age ${state.ageA + selected.payoffYearIdx})`;
    document.getElementById('payoffHint').textContent =
      state.tenure === 'own'
        ? selected.payoffYearIdx !== null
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
      state.taxable + state.traditional + state.roth + state.cash + state.fhsa;
    // Both "nest egg" numbers compare liquid assets only (taxable, retirement
    // accounts, cash — never home equity) against yearly spending divided by
    // the chosen safe withdrawal rate.
    const swrPct = state.fiWithdrawalRate,
      multiple = fiMultiple(state),
      multipleText = `${Number.isInteger(multiple) ? multiple : multiple.toFixed(1)}×`,
      fiNumber = selected.currentExpense * multiple,
      fireNumber = selected.retirementExpense * multiple;
    document.getElementById('fiNumber').textContent = compact(fiNumber);
    document.getElementById('fiNumberSub').textContent =
      `${fiNumber > 0 ? Math.min(999, (currentInvestable / fiNumber) * 100).toFixed(0) : 0}% funded · liquid assets only`;
    document.getElementById('fiNumberBasis').textContent =
      `FI number · ${compact(selected.currentExpense)}/yr × ${multipleText.slice(0, -1)}`;
    document.getElementById('fireNumber').textContent = compact(fireNumber);
    document.getElementById('fireNumberSub').textContent =
      `${fireNumber > 0 ? Math.min(999, (currentInvestable / fireNumber) * 100).toFixed(0) : 0}% funded · liquid assets only`;
    document.getElementById('fireNumberBasis').textContent =
      `FIRE number · ${compact(selected.retirementExpense)}/yr × ${multipleText.slice(0, -1)}`;
    const workForever = simulate(110, 110),
      crossing = workForever.rows.find((r) => r.investable >= fireNumber);
    document.getElementById('fiRetireAge').textContent = crossing
      ? `Age ${crossing.age}`
      : 'Beyond plan horizon';
    document.getElementById('fiRetireAgeSub').textContent = crossing
      ? 'first age liquid assets reach your retirement nest egg, at current savings rate'
      : 'Retirement nest egg not reached by your plan’s life expectancy at this savings rate';
    document.getElementById('stateTaxNote').innerHTML = provinceTaxTreatmentNote(state.province);
    document.getElementById('viewCaption').textContent =
      mode === 'real'
        ? 'Values shown in inflation-adjusted 2026 dollars.'
        : 'Future nominal dollars; expenses rise with inflation each year.';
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
      mortgagePayoffAge: selected.payoffAge,
      investableAtRetirement: displayValue(retirement.investable, retirement.year, retirement.cumFactor),
      netWorthAtRetirement: displayValue(retirement.total, retirement.year, retirement.cumFactor),
      depletedAge: selected.depletedAge,
      endAssets: displayValue(end.total, end.year, end.cumFactor),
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
    const selected = simulate();
    if (isDeferredChartView()) renderChartView(selected);
    renderOpenCards(selected);
    refreshShelfLines();
    renderPlanVerdict(selected);
    clearStale();
    scheduleFieldImpacts();
    scheduleGuidanceAnswers();
  }
