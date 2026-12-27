// The shared state modules (plain Node): importable without a DOM, live bindings, assign* setters.
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

const load = (rel) => import(pathToFileURL(path.join(__dirname, '..', rel)).href);

(async () => {
  // store.js: state, mode, scenarios, compareIds
  const store = await load('src/shared/core/store.js');
  assert.strictEqual(store.state, null, 'state is null until main.js assigns it at startup');
  assert.strictEqual(store.mode, 'real');
  assert.deepStrictEqual(store.scenarios, []);
  assert.ok(store.compareIds instanceof Set);
  const next = { retireAgeA: 50 };
  store.assignState(next);
  assert.strictEqual(store.state, next, 'the live binding follows assignState');
  store.assignMode('nominal');
  assert.strictEqual(store.mode, 'nominal');
  const list = [{ id: 1 }];
  store.assignScenarios(list);
  assert.strictEqual(store.scenarios, list);

  // chart-prefs.js: defaults, live bindings, setters
  const prefs = await load('src/shared/core/chart-prefs.js');
  assert.deepStrictEqual(
    [prefs.chartView, prefs.chartShiftMode, prefs.chartGapPartner, prefs.chartXAxisMode, prefs.logScale,
      prefs.chartExpanded, prefs.chartToolbarCollapsed, prefs.mcPathCount, prefs.lastProjectionView, prefs.cashFlowStyle],
    ['3yr', 'together', null, 'ageA', false, false, false, 1000, '3yr', 'bars'],
  );
  prefs.assignChartView('mc');
  prefs.assignChartShiftMode('gap');
  prefs.assignChartGapPartner('B');
  prefs.assignChartXAxisMode('year');
  prefs.assignLogScale(true);
  prefs.assignChartExpanded(true);
  prefs.assignChartToolbarCollapsed(true);
  prefs.assignMcPathCount(250);
  prefs.assignLastProjectionView('cagr');
  prefs.assignCashFlowStyle('inout');
  assert.deepStrictEqual(
    [prefs.chartView, prefs.chartShiftMode, prefs.chartGapPartner, prefs.chartXAxisMode, prefs.logScale,
      prefs.chartExpanded, prefs.chartToolbarCollapsed, prefs.mcPathCount, prefs.lastProjectionView, prefs.cashFlowStyle],
    ['mc', 'gap', 'B', 'year', true, true, true, 250, 'cagr', 'inout'],
  );

  // edits.js: the edit module (undo history) loads in plain Node and records an applyEdit on the store's state
  const edits = await load('src/shared/core/edits.js');
  assert.strictEqual(edits.HISTORY_LIMIT, 50);
  assert.deepStrictEqual(edits.history(), []);
  store.assignState({ a: 1 });
  edits.applyEdit('A', (s) => { s.a = 2; });
  assert.strictEqual(store.state.a, 2);
  assert.deepStrictEqual(edits.history().map((h) => h.label), ['A']);

  // US-only modules
  const taxYear = await load('src/us/core/tax-year.js');
  assert.strictEqual(taxYear.currentYear, new Date().getFullYear());
  taxYear.assignCurrentYear(2031);
  assert.strictEqual(taxYear.currentYear, 2031);

  const { cliffPlanStore } = await load('src/us/core/cliff-plan-store.js');
  assert.deepStrictEqual(cliffPlanStore, {
    plan: null, key: null, report: null, forState: null, year: null, overrides: null, computed: false, searched: false, searchPending: false, computes: 0, stateComputes: 0,
  });

  const { optimizerState } = await load('src/us/core/optimizer-state.js');
  assert.deepStrictEqual(optimizerState, {
    rothBracketByAge: null, withdrawalMixByAge: null,
  });

  const { testHooks } = await load('src/us/core/test-hooks.js');
  assert.deepStrictEqual(testHooks, {
    irmaaInYearCalls: 0, inhTakeCount: 0, testInhForce: null, testInhNoNeedAdj: false, inhNoDrawCalls: 0, testSeCarryAt: null,
    testSeNoSettle: false, testBracketSearchOff: false, testConvSizingOff: false, sizedTrials: null, splitCheckCalls: 0, bucketPenaltyAwareCalls: 0, heldFills: 0,
    testReplayCheck: false, testIrmaaHoldOff: false, testAcaProbeOff: false, testAcaBrakeOff: false, testAcaRetryMode: null, testIraPhaseoutOff: false, testRothLimitOff: false, testRetireNowBuild: false, testWorkingYearBonds: false, replayMismatch: 0, replayCheckedForced: 0, replayCheckedCapPick: 0, replayCheckedR2: 0, replayCheckedR3: 0,
    replayCheckedR4: 0, replayCheckedR5: 0, replayCheckedR6: 0, replayCheckedSeedP1: 0, replayCheckedSeedP2: 0, replayCheckedSeedP3: 0,
    replayCheckedSeedP4: 0, replayCheckedSeedP5: 0, replayCheckedSeedS1: 0, replayMismatchLast: null,
  });

  console.log('state_modules OK');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
