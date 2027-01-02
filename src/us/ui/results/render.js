// The render() function: redraws every result from the current state

import { mortgageEndsAtSale } from '../../../shared/core/inputs/home-move-fields.js';
import { renderHomeMoves } from '../../../shared/ui/inputs/home-move-notes.js';
import { retireLine } from '../../../shared/core/format/retire-text.js';
import { compact, money } from '../../../shared/core/format/numbers.js';
import { simulate } from '../../../shared/core/projection/simulate.js';
import { monthYear } from '../../../shared/core/format/stub-label.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { dynApplyVisibility } from '../../../shared/ui/inputs/dynamic-lists.js';
import { balanceValue } from '../../../shared/core/format/charts.js';
import { dollarCaption } from '../../../shared/core/format/year-text.js';
import { tableYearFor } from '../../core/tax/year-tables.js';
import { mode, state } from '../../../shared/core/store.js';
import { getBondCapPct, getBondDrawdownPct, getBondGlideYears, getBondYears, getBridgeYears } from '../../../shared/core/projection/year-factors.js';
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
import { cliffPlanStore } from '../../core/cliff-plan-store.js';
import { cliffPlanSummary, refreshCliffPlan } from '../../core/cliff-plan/planning.js';
import { STATE_TAX_NOT_MODELED_NOTE, stateTaxTipText } from '../../core/tax/state-rules.js';
import { openingAccounts, retirementTotal, sumSlots } from '../../core/accounts/account-ledger.js';
import { annotateAppealRows, annotateInheritedRows, annotateSolverRows } from './table-annotations.js';
import { renderChartView } from '../charts/chart-view.js';
import { bondBuyYearsText } from '../../../shared/core/inputs/bond-fields.js';
import { syncBondDefaultsNote } from '../inputs/bond-defaults-note.js';
import { reserveReadoutYear } from '../../../shared/core/withdrawals/bond-ladder.js';
import { investmentsEnd } from '../../../shared/core/format/answer-text.js';
import { retirementDay } from '../../../shared/core/projection/retirement-row.js';
import { renderGroupSummaries } from '../inputs/render-group-summaries.js';
import { hsaToday } from '../../core/inputs/hsa-inputs.js';
import { renderPremiumByAge } from '../inputs/premium-by-age-table.js';
import { renderHsaNote } from '../inputs/hsa-note.js';
import { renderRothIraLimitNotes } from '../inputs/roth-ira-limit-notes.js';
import { renderSsBasisNotes } from '../inputs/ss-basis-notes.js';
import { renderBenefitEstimate } from '../../../shared/ui/inputs/benefit-estimate-button.js';
import { renderSsSurvivorNotes } from '../inputs/ss-survivor-inputs.js';
import { annotateRothOptimizer, renderConversionSchedule } from './roth-optimizer.js';
import { guardrailNoteText } from './guardrail-note.js';
import { renderPlanOptimizerStatus } from './plan-optimizer.js';
import { claimingCardVisibility, renderClaimingCard, scheduleClaimSearch } from './claiming-card.js';
import { stateTaxTreatmentNote } from '../inputs/state-tax-treatment-note.js';
import { updateChartXAxisButtons } from '../charts/chart-controls.js';
import { renderNestEggTiles } from '../../../shared/ui/results/nest-egg-tiles.js';
import { renderTotalCosts } from '../../../shared/ui/results/total-costs-line.js';
import { storeContext } from '../../core/projection/store-context.js';
import { checkStateWrites } from '../../../shared/core/edits.js';
import { cancelDeferredRender, clearStale, isDeferredChartView, markDeferredStale } from '../../../shared/ui/results/render-scheduler.js';
import { renderSetupMarks } from '../../../shared/ui/inputs/setup-marks.js';
import { renderMatchNotes, renderMonthlyNotes, renderSavingNotes } from '../../../shared/ui/inputs/match-note.js';
import { paintBasisLines } from '../../../shared/ui/results/plan-basis-lines.js';
import { planReady } from '../../../shared/ui/plans/plan-ready.js';
import { comesReady, gateResults } from '../../../shared/ui/plans/setup-panel.js';
import { refreshShelfLines } from '../../../shared/ui/layout/card-layout.js';

  // The JSON of the cliff plan the rows on screen were drawn with (renderBody), so the deferred pass redraws them when the
  // kept plan differs from it, also when a full refresh ran in between (a test hook's ensureTestPlan).
  let drawnPlanJson = null;
  // `light` (a field input, through scheduleRender): skips the deferred panels and marks them stale.
  export function render(opts) {
    checkStateWrites();
    const light = !!(opts && opts.light) && !comesReady();
    if (!light) cancelDeferredRender();
    if (!planReady()) {
      renderInputs();
      return;
    }
    // The cliff plan for this state, before anything projects (every run below applies it). The light render keeps the
    // user's-bracket plan and leaves the bracket search to the deferred pass (spec A7).
    refreshCliffPlan({ light });
    document.body.classList.toggle('single-person', !!state.singlePerson);
    markDefaultFields();
    paintExampleNote();
    renderGroupSummaries();
    renderSsBasisNotes();
    renderSsSurvivorNotes();
    const countedEstimateIds = computeCountedEstimateIds();
    renderEstimateBadges(countedEstimateIds);
    renderGuidance(countedEstimateIds);
    renderEstimateReview();
    renderSetupMarks();
    renderMatchNotes();
    renderSavingNotes();
    renderMonthlyNotes();
    renderBenefitEstimate();
    gateResults();
    paintBasisLines();
    renderBody(simulate(), { light });
    renderHomeMoves(simulate().rows);
    if (!light) {
      scheduleFieldImpacts();
      scheduleGuidanceAnswers();
      scheduleClaimSearch();
    }
  }
  // The sidebar's part of a render, for a plan that still needs answers: the panel stands in for the results, and nothing is projected.
  function renderInputs() {
    document.body.classList.toggle('single-person', !!state.singlePerson);
    markDefaultFields();
    paintExampleNote();
    renderGroupSummaries();
    renderSsBasisNotes();
    renderSsSurvivorNotes();
    renderEstimateBadges(computeCountedEstimateIds());
    renderEstimateReview();
    renderSetupMarks();
    renderMatchNotes();
    renderSavingNotes();
    renderMonthlyNotes();
    renderBenefitEstimate();
    gateResults();
    renderHomeMoves(null);
  }
  // Everything render() draws from the selected run: the tiles, the chart, the table, the plan summary and headline, the
  // banners, window.fireProjection(Rows), the scenario comparison and the status bar. `deferredPass` (renderDeferred,
  // after the bracket search changed the plan): the light panels again, with nothing marked stale.
  function renderBody(selected, { light = false, deferredPass = false } = {}) {
    drawnPlanJson = JSON.stringify(cliffPlanStore.plan);
    const retirement =
        retirementDay(selected.rows, selected.retirementYear),
      end = selected.rows.at(-1);
    document.getElementById('retireAssets').textContent = compact(
      balanceValue(retirement.investable, retirement),
    );
    // Shown while the verdict is collapsed (CSS): its text, which names the ages, is hidden then.
    document.getElementById('planVerdictRetire').textContent = retireLine(state);
    document.getElementById('retireNW').textContent = compact(
      balanceValue(retirement.total, retirement),
    );
    // PR 8: the net worth includes the other assets' values when there are any.
    document.getElementById('retireNWSub').textContent = state.otherAssets.length > 0 ? 'Includes home equity and other assets' : 'Includes home equity';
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
    // The build's last year (reserveReadoutYear: rows carry whole years, so a fractional retirementYear never matches R - 1).
    const bondRowYear = reserveReadoutYear(selected.retirementYear),
      bondRow = selected.rows.find((r) => r.year === bondRowYear) || retirement,
      // The bridge's bonds are not the retirement reserve: the funded-years readout counts the retirement reserve alone.
      bondAtRetirement = selected.bridgeAtRetirement > 0 ? bondRow.bonds - selected.bridgeAtRetirement : bondRow.bonds;
    document.getElementById('bondLadder').textContent = compact(
      balanceValue(bondAtRetirement, bondRow),
    );
    // A plan that retires this year with the default build buys its reserve on day one inside the retirement accounts (a swap, no
    // tax); the note says what the accounts could not hold and what the bridge got. Held is opt-in and has no note.
    const bondNote = document.getElementById('bondStartNote'),
      bondYearsNow = getBondYears(state),
      // A bridge already over at retirement is not bought (the run reports the size it used).
      bridgeYearsNow = selected.bridgeYearsEff ?? getBridgeYears(state),
      retireNowBuild = selected.retirementYear < 1 && state.bondStart === 'build' && (bondYearsNow > 0 || bridgeYearsNow > 0);
    bondNote.hidden = !retireNowBuild;
    if (retireNowBuild) {
      const parts = [];
      if (bondYearsNow > 0) {
        // What the owned bonds already held (the reserve held less the day-one purchase; within a dollar of the rounding).
        const bought = selected.reserveBoughtNow ?? 0,
          already = Math.round(selected.ladderTarget - selected.reserveShortNow - bought);
        if (already > 1 && bought > 0)
          parts.push(`You retire this year: ${money(already)} of the reserve is already in bonds, and ${money(bought)} is bought today inside your retirement accounts (a swap, no tax).`);
        else if (already > 1 && selected.reserveShortNow > 0) parts.push(`You retire this year: ${money(already)} of the reserve is already in bonds.`);
        else if (already > 1) parts.push('You retire this year, and the reserve is already in bonds.');
        else if (bought <= 0 && selected.reserveShortNow > 0) parts.push('You retire this year: no retirement-account money could buy the reserve.');
        else parts.push('You retire this year, so the reserve is bought today inside your retirement accounts (a swap, no tax).');
        if (selected.reserveShortNow > 0)
          parts.push(`The reserve holds ${money(selected.ladderTarget - selected.reserveShortNow)} of ${money(selected.ladderTarget)}; the planner does not sell brokerage stocks to buy the rest, now or later.`);
      }
      if (bridgeYearsNow > 0) {
        const fromCash = selected.bridgeFromCash > 0 ? `${money(selected.bridgeFromCash)} of spare cash went into bridge bonds` : '',
          notBought = selected.bridgeShortfall > 0 ? `${fromCash ? 'the other ' : ''}${money(selected.bridgeShortfall)} is not bought: the planner does not sell brokerage stocks for it` : '';
        if (fromCash || notBought) parts.push(`${[fromCash, notBought].filter(Boolean).join('; ')}.`.replace(/^./, (c) => c.toUpperCase()));
      }
      if (getBondGlideYears(state) > 0 && bondYearsNow > 0) parts.push(`The bought reserve then moves to stocks over ${getBondGlideYears(state)} years.`);
      bondNote.textContent = parts.join(' ');
      bondNote.hidden = parts.length === 0;
    }
    renderRothIraLimitNotes(selected.rows);
    renderHsaNote(selected.rows);
    renderPremiumByAge(selected.rows);
    // The note offering an old save the new bond reserve defaults (Step 6; hidden during a market scenario or a move preview).
    syncBondDefaultsNote(state);
    // "Bonds you own now": shown with Build and a reserve or a bridge (with a bridge and no reserve, the brokerage slider alone: the
    // bridge is brokerage only). Each readout: the slider's dollars (the opened balances, single-aware), the years of the reserve they
    // equal (reserveYearToday: one reserve year in today's dollars, the cap's unit, so a slider at the reserve's years shows exactly
    // that many and no above line) and what lies above the reserve's target (counted as stocks).
    const nowGroup = document.getElementById('bondNowGroup'),
      nowShown = state.bondStart === 'build' && (bondYearsNow > 0 || bridgeYearsNow > 0);
    nowGroup.hidden = !nowShown;
    if (nowShown) {
      const opened = openingAccounts(state),
        totals = { trad: sumSlots(opened.trad), roth: sumSlots(opened.roth), taxable: state.taxable },
        above = selected.ownedAbove,
        glideN = bondYearsNow > 0 ? getBondGlideYears(state) : 0,
        // above the bridge's target when there is no retirement reserve
        target = bondYearsNow > 0 ? 'reserve' : 'bridge';
      for (const [kind, key] of [['trad', 'bondNowTradPct'], ['roth', 'bondNowRothPct'], ['taxable', 'bondNowTaxablePct']]) {
        const field = document.getElementById(key).closest('.range-field'),
          show = kind === 'taxable' || bondYearsNow > 0;
        field.hidden = !show;
        if (!show) continue;
        const dollars = Math.round(totals[kind] * (state[key] / 100)),
          years = selected.reserveYearToday > 0 ? dollars / selected.reserveYearToday : 0,
          over = above ? above[kind] : 0,
          // Net sizing with a net reserve of 0 (benefits cover the spending in every reserve year): when the engine counts all of this
          // kind's owned bonds as stocks (over), say so; owned brokerage bonds held by a bridge keep the ordinary wording.
          noReserve = bondYearsNow > 0 && selected.reserveYearToday === 0 && over > 0 && over >= dollars;
        // The glide sentence only on the retirement accounts' readouts (brokerage bonds may sit in the bridge, which does not glide);
        // with bonds above the reserve it follows the above line and names the rest (the part above is counted as stocks already).
        const glides = glideN > 0 && kind !== 'taxable';
        document.getElementById(key + 'Readout').textContent = dollars > 0
          ? noReserve
            ? `${money(dollars)} in bonds, counted as stocks: your Social Security and pensions cover your spending in the reserve's years, so the reserve is 0.`
          : over > 0
            ? `${money(dollars)} in bonds (about ${years.toFixed(1)} years of your ${target}). ${money(over)} of it above your ${target}, counted as stocks. Lower the stock return or raise the ${target} years to reflect it.${glides ? ` The rest moves to stocks over ${glideN} years.` : ''}`
            : `${money(dollars)} in bonds (about ${years.toFixed(1)} years of your ${target})${glides ? `; it moves to stocks over ${glideN} years` : ''}`
          : '';
      }
    }
    // Step 4 (H14): when a Build plan buys, shown with Build and a reserve or a bridge for a plan retiring later (the engine's own
    // test, retirementYear < 1 after the death clamp: a plan retiring now buys on day one and ignores both fields).
    const buyShown = nowShown && selected.retirementYear >= 1;
    document.getElementById('bondBuyGroup').hidden = !buyShown;
    if (buyShown) document.getElementById('bondBuyYearsOut').textContent = bondBuyYearsText(state.bondBuyYears, bridgeYearsNow, Math.floor(selected.retirementYear));
    // The glide's method-panel paragraph and clauses show only while it is on (a reserve of 0 years has nothing to move).
    const glideNow = bondYearsNow > 0 ? getBondGlideYears(state) : 0,
      glideNote = document.getElementById('bondGlideMethodNote');
    glideNote.hidden = glideNow === 0;
    glideNote.textContent = glideNow > 0 ? `Your retirement bonds move into stocks over ${glideNow} years after the reserve is complete (an exception to the "no glide path" note above; see Retirement bonds).` : '';
    for (const el of document.querySelectorAll('.bond-glide-clause, .bond-held-glide-clause')) el.hidden = glideNow === 0;
    // The cap's clause on the shared "kept at that size" statement (a reserve of 0 years has nothing to cap).
    for (const el of document.querySelectorAll('.bond-held-cap-clause')) el.hidden = !(bondYearsNow > 0 && getBondCapPct(state) > 0);
    // Step 3: the method panel's down-market clause shows only while the trigger is set (read through the getter: a typed value stays raw in the state).
    for (const el of document.querySelectorAll('.bond-drawdown-clause')) el.hidden = getBondDrawdownPct(state) === 0;
    const netSized = state.bondSizing === 'net' && bondYearsNow > 0,
      fundedYears = selected.ladderTarget
        ? bondAtRetirement / (selected.ladderTarget / getBondYears(state))
        : 0,
      // Step 5: the cap lowers the first maintained year's target below the fill: the capped size in the same unit (that year's
      // target, nominal, taken to today's dollars at the plan's inflation, over one reserve year in today's dollars).
      cappedYears = selected.reserveCappedToday !== null && selected.reserveCappedToday !== undefined && selected.reserveYearToday > 0
        ? selected.reserveCappedToday / selected.reserveYearToday
        : null,
      unit = netSized ? 'projected net costs' : 'projected costs';
    // The split the reserve held at the fill, when it is off the slider: the bonds owned now put one account past its share
    // (splitFromOwned), or the accounts could not meet the slider (the one that fell short is named).
    const heldPct = selected.bondSplitHeld,
      splitOff = heldPct !== null && heldPct !== undefined && Math.abs(heldPct - state.bondTradPct) >= 1;
    document.getElementById('bondSplitNote').textContent = !splitOff
      ? ''
      : selected.splitFromOwned
        ? `Held ${heldPct}/${100 - heldPct} at retirement: the split reflects where you hold your bonds now.`
        : `Held ${heldPct}/${100 - heldPct} at retirement: not enough in ${heldPct > state.bondTradPct ? 'Roth' : 'traditional'}.`;
    // The bridge's shortfall at the fill (the brokerage account was too small for the target), hidden at 0.
    const bridgeShortNote = document.getElementById('bridgeShortNote'),
      bridgeShort = selected.bridgeShortfall > 0 ? selected.bridgeShortfall : 0;
    // (a retire-now Build plan says it in #bondStartNote, so this note hides for it)
    bridgeShortNote.hidden = bridgeShort === 0 || retireNowBuild;
    bridgeShortNote.textContent = bridgeShort > 0 && !retireNowBuild ? `Bridge short by ${money(bridgeShort)}: the brokerage account is too small.` : '';
    const capBinds = !(netSized && !selected.ladderTarget) && selected.reserveCappedAt !== null && selected.reserveCappedAt !== undefined && cappedYears !== null,
      // The build before retirement (a later retiree on Build); a retire-now Build plan has none, and a held reserve is held, not built.
      hasBuild = selected.retirementYear >= 1 && state.bondStart !== 'held',
      heldLater = selected.retirementYear >= 1 && state.bondStart === 'held',
      // The cap's first year as the engine takes it (capFirstYear, the first maintained year): the first fully retired row (`working`
      // is the same age < retireAge test the engine's retiredFrom counts): the retirement year for a plan retiring later at a whole
      // age, 6 at 5.5 (year 5 still works), year 0 for a plan retiring now (the day-one reserve is already capped), 1 within the year.
      capRow = capBinds ? selected.rows.find((r) => !r.working) ?? selected.rows[0] : undefined;
    // Owner's choice (O1 a): when the cap binds, the figure is what the reserve holds once capped (the capped target, nominal at that
    // year, shown in the display's dollars) and the line names the reserve held before retirement.
    if (capRow) document.getElementById('bondLadder').textContent = compact(balanceValue(selected.reserveCappedAt, capRow));
    const preRetireFig = () => compact(balanceValue(bondAtRetirement, bondRow));
    document.getElementById('bondLadderSub').textContent =
      netSized && !selected.ladderTarget
        ? "Your Social Security and pensions cover your spending in the reserve's years from retirement: no reserve is bought at retirement (a later rise in spending or fall in benefits can still bring one)."
        : capBinds
          ? `Capped at ${getBondCapPct(state)}% of savings: ${cappedYears.toFixed(1)} of ${bondYearsNow} years${netSized ? ' of net costs' : ''} funded${hasBuild ? `; ${preRetireFig()} is built before retirement and the rest moves to stocks at retirement` : heldLater ? `; ${preRetireFig()} is held until retirement and the rest moves to stocks at retirement` : ''}`
          : `${fundedYears.toFixed(1)} years of ${unit} funded`;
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
    const currentInvestable = state.taxable + retirementTotal(state) + state.cash + hsaToday(state);
    renderNestEggTiles(storeContext({ withPlan: false }), selected, currentInvestable);
    renderTotalCosts(selected.rows);
    const stateTip = document.querySelector('label[for="stateTax"] .info-tip');
    if (stateTip) stateTip.dataset.tip = stateTaxTipText(state.stateTax);
    document.getElementById('stateTaxNote').innerHTML =
      stateTaxTreatmentNote() + ' ' + STATE_TAX_NOT_MODELED_NOTE;
    document.getElementById('viewCaption').textContent = dollarCaption(mode, tableYearFor(CURRENT_YEAR));
    updateChartXAxisButtons();
    if (!light || !isDeferredChartView()) renderChartView(selected);
    renderTable(selected);
    annotateSolverRows(selected);
    annotateInheritedRows(selected);
    annotateAppealRows(selected);
    renderPlanSummary(selected, light && !deferredPass);
    if (!light) renderPlanVerdict(selected);
    renderMarketScenarioBanner();
    renderMovePreviewBanner();
    renderMarketScenarioCardState();
    renderGuidanceAnswers();
    renderUnusualAssumptions(selected);
    document.getElementById('rothOptimizerCard').hidden = !state.rothConvEnabled;
    claimingCardVisibility();
    renderPlanOptimizerStatus();
    if (light) {
      if (!deferredPass) markDeferredStale();
    } else {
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
  }
  // The cliff plan's summary line. The "More results" card is inside a shared markup region, so the line is added here, not in
  // the markup, with the guardrails note under it. The note runs a projection, so the light render (`noteLater`) leaves its text to the
  // deferred pass.
  function renderPlanSummary(selected, noteLater = false) {
    let planLine = document.getElementById('cliffPlanSummary');
    if (!planLine) {
      planLine = document.createElement('p');
      planLine.id = 'cliffPlanSummary';
      planLine.className = 'hint';
      planLine.style.margin = '12px 0 0';
      document.querySelector('#moreResultsCard > summary').after(planLine);
    }
    planLine.textContent = cliffPlanSummary(cliffPlanStore.plan, cliffPlanStore.report, selected);
    let note = document.getElementById('cliffPlanGuardrailNote');
    if (!note) {
      note = document.createElement('p');
      note.id = 'cliffPlanGuardrailNote';
      note.className = 'hint';
      note.style.margin = '6px 0 0';
      planLine.after(note);
    }
    if (!noteLater) note.textContent = guardrailNoteText(state, cliffPlanStore.plan, selected);
    note.hidden = !state.guardrailsEnabled || !cliffPlanStore.plan || !note.textContent;
  }
  // The analysis cards, each only while open (a matching `toggle` listener renders on open).
  function renderOpenCards(selected) {
    if (state.rothConvEnabled && document.getElementById('rothOptimizerCard').open) {
      renderRothOptimizer(selected);
      annotateRothOptimizer();
      renderConversionSchedule(selected);
    }
    if (document.getElementById('sankeyCard').open) renderSankey(selected);
    if (document.getElementById('marketScenarioCard').open) renderMarketScenarioPreview(cardSettings);
    if (document.getElementById('claimingCard').open) renderClaimingCard();
  }
  // The deferred pass of a field input (scheduleRender): the cliff plan's bracket search (a full refresh; when the kept plan
  // differs from the one the rows were drawn with, the light panels are drawn again with it; otherwise the summary line
  // still gains its conversion clause), then the panels the light render skipped.
  export function renderDeferred() {
    checkStateWrites();
    if (!planReady()) return;
    refreshCliffPlan();
    const selected = simulate();
    if (JSON.stringify(cliffPlanStore.plan) !== drawnPlanJson) renderBody(selected, { light: true, deferredPass: true });
    else {
      renderPlanSummary(selected);
      renderPlanOptimizerStatus();
    }
    if (isDeferredChartView()) renderChartView(selected);
    renderOpenCards(selected);
    refreshShelfLines();
    renderPlanVerdict(selected);
    clearStale();
    scheduleFieldImpacts();
    scheduleGuidanceAnswers();
    scheduleClaimSearch();
  }
