// Test hooks shared by both planners, exposed on window

import { flushLowerReturns } from './charts/lower-returns.js';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';
import { syncContributionControls } from './inputs/sync-contribution-controls.js';
import { assignExampleVisit } from './plans/example-snapshot.js';
import { neededItems } from '../core/inputs/setup-record.js';
import { SETUP_ITEMS } from '#country/core/seam-SETUP_ITEMS';
import { cashFlowParts } from '../core/format/cash-flow-parts.js';
import { displayValue } from '../core/format/charts.js';
import { HIST } from '../core/projection/historical-data.js';
import { assignFreezeResults, runHistoricalCyclesFresh, runMonteCarlo, simulate, simulateAtRealCagr, simulateFresh, simulateHistorical } from '../core/projection/simulate.js';
import { refillBondReserve, rotateIntoBondLadder } from '../core/withdrawals/bond-ladder.js';
import { assignMode, mode, state } from '../core/store.js';
import { applyEdit, clearHistory, history, redoList, swapState } from '../core/edits.js';
import { assignChartView, chartView } from '../core/chart-prefs.js';
import { UNUSUAL_RANGES, unusualAssumptionImpact } from '../core/inputs/estimates.js';
import { fieldImpact, impactSetup } from '../core/analysis/field-impact.js';
import { projectionVerdict } from '../core/analysis/projection-verdict.js';
import { renderUnusualAssumptions } from './results/unusual-warnings.js';
import { stateContextFor } from './results/state-context.js';
import { flushLightRender, flushRender } from './results/render-scheduler.js';
import { flushVerdictHistRate, lastVerdict } from './results/plan-verdict.js';
import { guidanceSnapshot, impactKey, runGuidanceJobToEnd } from './results/guidance.js';
import { evaluateMoves, guidanceAnswersSnapshot, runGuidanceAnswersToEnd } from './results/guidance-answers.js';
import { impactBounds, impactKind, isPartnerBId } from '../core/inputs/guidance-scope.js';
import { assignScenarioHistory, assignScenarioSnapshot, scenarioSnapshot } from './plans/market-scenario-snapshot.js';
import { assignMovePreview, movePreview } from './plans/move-preview-snapshot.js';
import { keepMove, revertMove, tryMove } from './plans/move-preview.js';
import { revertMarketScenario, runMarketScenario } from './plans/market-scenario-mode.js';
import { cardSettings } from './plans/market-scenario-card.js';
import { planStartKeys } from './inputs/plan-start-inputs.js';
import { normalizeState } from '#country/ui/seam-normalizeState';
import { BASIC_IDS, GOALS } from '#country/core/seam-GUIDANCE_FIELDS';
import { defaults } from '#country/core/seam-defaults';
import { computeRothOptimizer } from '#country/ui/seam-computeRothOptimizer';
import { storeContext } from '#country/core/seam-storeContext';
import { FIELDS } from '#country/ui/seam-FIELDS';
import { fieldName } from './inputs/field-edit.js';
import { revealField } from './inputs/reveal-field.js';
import { isPanelDocked, lastSection, openSection, setOpenSection, showAll } from './inputs/category-rail.js';
import { phoneScreen, setMobileView, showPhoneScreen } from './layout/mobile-view.js';
import { cardEntries, cardPrefs, moveCard, resetCardLayout, revealCard, setCardHidden, setCardPinned, setCardSize, columnsNow, dropCard, returnToShelf, setCardSpan, setColumns } from './layout/card-layout.js';
import { overlayDraws } from './plans/scenario-comparison.js';
import { lastChart } from './charts/projection-chart.js';
import { lastMcDraw } from './charts/monte-carlo-chart.js';
import { lastCashFlow } from './charts/cash-flow-chart.js';

  // The country's part of the analysis bundle, set by the country installer (assignCountryAnalysis):
  // { renderChartView, cagrSims() } and, US only, begin() and once().
  let countryAnalysis = null;
  export function assignCountryAnalysis(parts) {
    countryAnalysis = parts;
  }
  // A JSON-safe copy: Maps (entries sorted by key, so insertion order is not a difference) and Sets become arrays,
  // functions and undefined are dropped, NaN, the infinities and -0 become strings (JSON.stringify would turn them into
  // null and 0), object keys are sorted. Non-enumerable fields are not read.
  export function analysisCanon(v) {
    if (typeof v === 'number') return Object.is(v, -0) ? '-0' : Number.isFinite(v) ? v : String(v);
    if (v instanceof Map) return [...v.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(analysisCanon);
    if (v instanceof Set) return [...v].map(analysisCanon);
    if (Array.isArray(v)) return v.map(analysisCanon);
    if (v && typeof v === 'object') {
      const o = {};
      for (const k of Object.keys(v).sort()) if (v[k] !== undefined && typeof v[k] !== 'function') o[k] = analysisCanon(v[k]);
      return o;
    }
    return v;
  }
  function analysisHtml(id) {
    const el = document.getElementById(id);
    return el ? { html: el.innerHTML, hidden: el.hidden } : null;
  }
  const endOf = (sim) => ({ total: sim.rows.at(-1).total, depletedAge: sim.depletedAge });
  // Everything the analysis functions compute for the current state, in the store's current display mode.
  function analysisForMode() {
    const out = {};
    // The guidance list's figures: one room search, then a few fields (without `runs`, a count that is not an output).
    // The traditional balance is trad401kA in the US and rrspA in Canada: the one BASIC_IDS has.
    const setup = impactSetup(state, stateContextFor());
    out.impacts = setup === null ? null : {
      d0: setup.d0,
      m0: setup.m0,
      slope: setup.slope,
      fields: ['retireAgeA', 'taxable', BASIC_IDS.includes('trad401kA') ? 'trad401kA' : 'rrspA'].map((id) => ({
        id,
        impact: fieldImpact(state, id, impactKind(id), impactBounds(id), setup, stateContextFor()),
      })),
    };
    // The verdict and the moves, without `runs` and `selected` (counts and a run result are not outputs).
    const { runs, selected, ...verdict } = projectionVerdict(state, stateContextFor());
    out.verdict = verdict;
    out.moves = evaluateMoves(state, stateContextFor()).map((m) => ({ key: m.key, patch: m.patch, verdict: m.verdict }));
    out.realCagr = [2, 4, 6].map((c) => endOf(simulateAtRealCagr(state, stateContextFor(), c)));
    out.unusual = UNUSUAL_RANGES.filter((item) => item.id && item.min !== undefined && item.max !== undefined).map((item) => ({
      id: item.id,
      impact: unusualAssumptionImpact(item, simulate(), state, mode),
    }));
    out.rothOptimizer = computeRothOptimizer(simulate());
    // The UI entry points, called the way render() calls them.
    const ui = {};
    if (countryAnalysis) {
      const savedView = chartView;
      countryAnalysis.resetCagrSims();
      assignChartView('cagr');
      try {
        countryAnalysis.renderChartView(simulate());
      } finally {
        assignChartView(savedView);
      }
      ui.cagr = countryAnalysis.cagrSims();
    }
    renderUnusualAssumptions(simulate());
    const banner = document.getElementById('unusualAssumptionsBanner');
    ui.unusual = {
      list: analysisHtml('unusualAssumptionsList'),
      banner: banner ? { hidden: banner.hidden, display: banner.style.display } : null,
    };
    out.ui = ui;
    return out;
  }
  // tests/analysis_parity.js: the analysis functions' results for the current state, in both display modes. No Monte Carlo
  // (no random path). Leaves the state, the display mode and the chart view as it found them (throws if the state changed).
  function analysisBundle() {
    const before = JSON.stringify(state),
      stateObj = state,
      savedMode = mode;
    if (countryAnalysis && countryAnalysis.begin) countryAnalysis.begin();
    const per = {};
    let once = null;
    try {
      for (const m of ['real', 'nominal']) {
        assignMode(m);
        per[m] = analysisForMode();
      }
      assignMode('real');
      if (countryAnalysis && countryAnalysis.once) once = countryAnalysis.once();
    } finally {
      assignMode(savedMode);
    }
    if (state !== stateObj || JSON.stringify(state) !== before) throw new Error('__test_analysisBundle changed the state');
    const bundle = {};
    for (const k of Object.keys(per.real)) bundle[k] = { real: per.real[k], nominal: per.nominal[k] };
    if (once) bundle.us = { ...once };
    return analysisCanon(bundle);
  }

  export function installSharedTestHooks() {
    // Shows a field the way every jump link does (its section, its groups, the phone's inputs view, focus).
    window.__test_revealField = (id) => revealField(id);
    // Opens a section (null closes the panel); on the phone also shows its screen (or the dashboard for null).
    window.__test_openSection = (key) => {
      setOpenSection(key);
      if (!isPanelDocked()) setMobileView(key ? 'inputs' : 'dashboard');
    };
    window.__test_inputSection = () => ({ open: openSection, last: lastSection, showAll, phone: phoneScreen });
    window.__test_phoneScreen = (screen) => showPhoneScreen(screen);
    // The result cards: the registered ids present in this page (registry order), where they are in the page (`placed`, DOM
    // order) and each tool shelf's tiles.
    window.__test_cardLayout = () => {
      const ids = cardEntries().map((e) => e.id),
        known = new Set(ids);
      return {
        ids,
        placed: [...document.querySelectorAll('.content .result-card')].map((el) => el.id).filter((id) => known.has(id)),
        shelves: [...document.querySelectorAll('.content > .tool-shelf')].map((s) => [...s.children].map((el) => el.id)),
        // A copy of the card preferences (`hidden` as a sorted array), and how many times the scenario overlay was drawn.
        prefs: cardPrefs && {
          order: [...cardPrefs.order],
          pinned: [...cardPrefs.pinned],
          hidden: [...cardPrefs.hidden].sort(),
          size: JSON.parse(JSON.stringify(cardPrefs.size)),
        },
        // The columns: in use, asked for (null: two), the tools placed on the page, the ones reopened by a reload, and the stacks.
        columns: { now: columnsNow(), cols: cardPrefs?.cols ?? null, placed: [...(cardPrefs?.placed ?? [])].sort(), open: [...(cardPrefs?.open ?? [])] },
        bands: [...document.querySelectorAll('.content > .card-band')].map((b) => [...b.children].map((c) => ({ at: c.style.gridColumn, ids: [...c.children].map((el) => el.id) }))),
        overlayDraws,
        // Whether `.content.cards-wide` is set (a Half card takes one of two columns only then).
        wide: !!document.querySelector('.content')?.classList.contains('cards-wide'),
      };
    };
    // Calls a card preference setter by name, as the Layout list does (also the list's tests' set-up): setCardHidden,
    // setCardPinned, moveCard, setCardSize, resetCardLayout and the column ones. Returns the setter's result.
    const CARD_SETTERS = { setCardHidden, setCardPinned, moveCard, setCardSize, resetCardLayout, setColumns, setCardSpan, dropCard, returnToShelf };
    window.__test_cardLayoutSet = (name, ...args) => {
      if (!Object.hasOwn(CARD_SETTERS, name)) throw new Error('__test_cardLayoutSet: unknown setter ' + name);
      return CARD_SETTERS[name](...args);
    };
    // Shows a card as a link does (revealCard); whether there was one to show.
    window.__test_revealCard = (id) => !!revealCard(id);
    // Test-only exports for the Playwright scripts (the root test_*.js and
    // tests/*.js), which drive the engine and re-score runs in ways the DOM
    // alone cannot (they were added for the per-year optimizer's brute-force
    // cross-check, now the Vitest suite
    // tests/unit/us/roth-optimizer-per-year.test.js). They follow the same
    // window.fireProjectionRows-style precedent already used above for the
    // MCP tool hooks: a deliberate, narrow exposure of internal state for
    // tooling, not an accident to clean up. Harmless in production (no
    // user data, nothing network-reachable, purely references to functions
    // that already exist in this closure).
    window.__test_simulate = simulateFresh;
    window.__test_simulateHistorical = simulateHistorical;
    window.__test_runHistoricalCycles = runHistoricalCyclesFresh;
    window.__test_runMonteCarlo = runMonteCarlo;
    // Freezes every cached result a miss stores, so a write to a shared result throws.
    window.__test_freezeSimResults = assignFreezeResults;
    // Runs a field input's pending passes now: the light render, then the deferred one (the historical and Monte Carlo
    // views, the open analysis cards, the US bracket search). __test_flushLightRender runs only the light one.
    window.__test_flushRender = flushRender;
    // The undo label name of every registered field that has an element (tests check they are unique)
    window.__test_fieldNames = () => Object.fromEntries(FIELDS.filter((f) => document.getElementById(f.key)).map((f) => [f.key, fieldName(f.key)]));
    // Months PR 1: this planner's plan start keys (set-only, outside FIELDS), the month first.
    window.__test_planStartKeys = planStartKeys;
    window.__test_flushLightRender = flushLightRender;
    window.__test_planVerdict = () => lastVerdict;
    // Runs a pending historical backtest of the verdict now (its 500 ms pause skipped): the word, the line, the bar and the tile.
    window.__test_flushVerdictHist = flushVerdictHistRate;
    window.__test_guidance = () => guidanceSnapshot();
    // The memo key of the measuring jobs, for the plan with `patch` over it.
    window.__test_impactKey = (patch) => impactKey({ ...state, ...patch });
    // Runs both background jobs to their end: the guidance list's figures, then the goal answers and moves.
    // The lower-return rates under the Historical and Monte Carlo rates: run their job to its end.
    window.__test_flushLowerReturns = flushLowerReturns;
    window.__test_flushGuidance = () => {
      runGuidanceJobToEnd();
      runGuidanceAnswersToEnd();
    };
    window.__test_guidanceAnswers = () => guidanceAnswersSnapshot();
    // The projection verdict of the state (no historical rate), as the moves measure it: without runs and the selected run.
    window.__test_projectionVerdict = () => {
      const { runs, selected, ...rest } = projectionVerdict(state, stateContextFor(), simulate());
      return rest;
    };
    // The projection verdict of the state as the goal answers' job computes its base unit on its own (its own run, not the
    // dashboard's): without runs and the selected run. A reused verdict card result must equal it.
    window.__test_jobBaseVerdict = () => {
      const { runs, selected, ...rest } = projectionVerdict(state, stateContextFor());
      return rest;
    };
    // The goal tables, so a UI test reads the lists from one place.
    window.__test_guidanceTables = () => ({
      goals: GOALS.map((g) => ({ key: g.key, fields: [...g.fields], critical: [...g.critical] })),
      basicIds: [...BASIC_IDS],
      partnerBIds: Object.keys(defaults).filter(isPartnerBId),
    });
    // Old signatures: a withdrawal object without a run context gets one built from the store.
    window.__test_refillBondReserve = (wd, ...a) => {
      if (!wd.ctx) wd.ctx = storeContext({ withPlan: false });
      return refillBondReserve(wd, ...a);
    };
    window.__test_rotateIntoBondLadder = (...a) => rotateIntoBondLadder(storeContext({ withPlan: false }), ...a);
    window.__test_HIST = HIST;
    // Replaces state the way load / undo / reset do, without render() (the US installer redefines it the same way).
    window.__test_replaceState = (raw) => {
      assignScenarioSnapshot(null);
      assignScenarioHistory(null);
      assignMovePreview(null);
      assignExampleVisit(null);
      // A seeded state starts with an empty history and a fresh baseline (the dropped stashes go with the snapshots).
      swapState(normalizeState(raw));
      clearHistory();
    };
    // Every control and a full render, for a page whose state a test just replaced.
    window.__test_showState = () => {
      syncControls();
      syncContributionControls();
      render();
    };
    // The setup's items, in order: { id, keys, needed } for the plan on screen.
    window.__test_setupItems = () => SETUP_ITEMS.map((item) => ({ id: item.id, keys: item.keys, needed: neededItems(state).includes(item) }));
    // Test-only write to the live state without an entry: fn(s) writes it; inside an open entry it joins it, otherwise it records nothing and moves the baseline.
    window.__test_editState = (fn) => { applyEdit('Test edit', fn, { record: false }); };
    // Market scenario mode: Run and Revert (no render wait: they render themselves), and the revert snapshot as a JSON clone.
    window.__test_runMarketScenario = (raw) => runMarketScenario(raw);
    window.__test_revertMarketScenario = () => revertMarketScenario();
    // The market scenario card's settings (rows and all) as a JSON clone, or null before the card is wired.
    window.__test_marketScenarioCardSettings = () => (cardSettings ? JSON.parse(JSON.stringify(cardSettings)) : null);
    window.__test_marketScenarioSnapshot = () =>
      scenarioSnapshot ? JSON.parse(JSON.stringify(scenarioSnapshot)) : null;
    // The undo history and the redo list as labels, newest / next first.
    window.__test_undoHistory = () => ({ undo: history().map((e) => e.label), redo: redoList().map((e) => e.label) });
    // Try: a held preview of one move (they render themselves), and the preview snapshot as a JSON clone.
    window.__test_tryMove = (move) => tryMove(move);
    window.__test_keepMove = () => keepMove();
    window.__test_revertMove = () => revertMove();
    window.__test_movePreview = () => (movePreview ? JSON.parse(JSON.stringify(movePreview)) : null);
    window.__test_analysisBundle = () => analysisBundle();
    // The canvas charts' last plot pads (plot-pad.js) with the y labels drawn: the projection's (the historical view draws through
    // it too) with its logical width and the chart view it was drawn for, the Monte Carlo view's, the cash flow view's; null for a
    // chart not drawn yet.
    window.__test_chartPads = () => ({
      projection: lastChart && { ...lastChart.p, w: lastChart.w, labels: lastChart.labels, view: lastChart.view },
      mc: lastMcDraw && { ...lastMcDraw.p, labels: lastMcDraw.labels },
      cashFlow: lastCashFlow && { ...lastCashFlow.pad, labels: lastCashFlow.labels },
    });
    // What the last projection (or historical) and Monte Carlo draws put on the canvas besides the lines: the retirement markers
    // { label, x, left, top, width }, the plot's edges, and the projection's line-end labels, dash patterns and
    // each line's first draw on the home (homeDrawAge).
    window.__test_chartMarks = () => {
      const edges = (d) => ({ markers: d.markers, left: d.p.l, right: d.w - d.p.r });
      return {
        projection: lastChart && { ...edges(lastChart), view: lastChart.view, ends: lastChart.ends,
          lines: lastChart.series.map((s) => ({ label: s.label, dash: s.dash || null, highlight: !!s.highlight, homeDrawAge: s.sim.homeDrawAge ?? null })) },
        mc: lastMcDraw && edges(lastMcDraw),
      };
    };
    // The cash-flow chart's parts for row i of the dashboard's run: raw, and in display dollars (the in / out and spendingBands values, conversion,
    // excessRmd, bondReserve, saleForTax and sepp72 through displayValue; rate is a ratio and stays as is).
    window.__test_cashFlowParts = (i) => {
      const rows = window.fireProjectionRows,
        row = rows[i],
        raw = cashFlowParts(row, i ? rows[i - 1].investable : null),
        dv = (n) => displayValue(n, row.year, row.cumFactor);
      const display = {
        ...raw,
        in: raw.in.map((p) => ({ key: p.key, value: dv(p.value) })),
        out: raw.out.map((p) => ({ key: p.key, value: dv(p.value) })),
        spendingBands: raw.spendingBands.map((b) => ({ key: b.key, value: dv(b.value) })),
      };
      ['conversion', 'excessRmd', 'bondReserve', 'saleForTax', 'sepp72'].forEach((k) => (display[k] = dv(raw[k])));
      return { raw, display };
    };
  }
