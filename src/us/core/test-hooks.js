// testHooks: test-only counters and switches the US engine reads or bumps

// Test-only counters and switches the engine reads or bumps; the window.__test_* hooks that set and read them are
// installed by src/us/ui/install-test-hooks.js. Kept in one object so the engine does not own test state. No DOM access.
export const testHooks = {
  irmaaInYearCalls: 0, // how many times healthcareCost priced an in-year appeal candidate
  inhTakeCount: 0, // takeInherited calls that get past the null gate
  testInhForce: null, // add x to ledger slot `slot`'s scheduled draw in projection year `year` (the identity tests)
  testInhNoNeedAdj: false, // switch off the need-without-the-draw step (the exact-restore test)
  inhNoDrawCalls: 0, // evaluations of that step
  testSeCarryAt: null, // { year, amount }: add amount to year `year`'s outgoing 162(l) carry (next year's cash, or the estate)
  testSeNoSettle: false, // switch off the 162(l) settlement (the comparison runs)
  testBracketSearchOff: false, // switch off the cliff plan's bracket search (Batch 5 step 3a)
  testConvSizingOff: false, // switch off the cliff plan's per-year conversion sizing (Batch 5 step 5b piece 3; ships on since V148)
  sizedTrials: null, // Optimize's sized trials, k (null: SIZED_TRIALS of src/us/core/optimizer/plan-search.js; Batch 5 step 5, Task 4)
  splitCheckCalls: 0, // evaluations of the split lever's eligibility (wd.splittable; Batch 5 step 4d)
  bucketPenaltyAwareCalls: 0, // bond reserve Step 4 (Task 4a): the bucket strategy's penalty-aware draws (runWithdraw; H11's test)
  heldFills: 0, // S4 Task 10: the held-kind test's fill calls (one per gated pass at most; run-projection.js, the row's convHeldBy)
  // Batch 5 follow-ups S1, Task 2f: the replay check (ctx.test.replayCheck; tests/replay_check.js) and the IRMAA holds off
  // (ctx.test.irmaaHoldOff, the gate test), read into storeRunContext's test literal; set through the assign functions below.
  testReplayCheck: false,
  testIrmaaHoldOff: false,
  // S3 Task 8d: the ACA probe off (ctx.test.acaProbeOff): the conversion ceiling always gets acaShown 3, S3's behaviour (the
  // exactness test, Task 9's on/off counts)
  testAcaProbeOff: false,
  // S3 Task 8f: the planless brake off (ctx.test.acaBrakeOff): with the cliff guard off the ceiling is S3's planless run (the run the
  // planning makes at the user's bracket), not the brake (the guard-off cases that test S3's over-the-line behaviour)
  testAcaBrakeOff: false,
  // The ACA retry (ctx.test.acaRetryMode; the under-the-line try of run-projection.js): null as shipped, 'off' (never tries), 'dry'
  // (every try runs, then is failed: the rows must be the off run's, which checks the restore)
  testAcaRetryMode: null,
  // PR 2 (IRC 219(g)): the IRA deduction phase-out off (ctx.test.iraPhaseoutOff): the deduction is never limited (the comparison run)
  testIraPhaseoutOff: false,
  // The Roth IRA income limit off (ctx.test.rothLimitOff, IRC 408A(c)(3)): the whole Roth contribution at any income, as before V307
  // (the suites whose household was picked before it)
  testRothLimitOff: false,
  // Bond reserve Step 4: the pre-Step 4 retire-now build (ctx.test.retireNowBuild): a 'build' plan retiring in year 0 ramps its
  // reserve over its first retired years again, as before the day-one purchase (the suites whose household was picked at it)
  testRetireNowBuild: false,
  // First-time user fixes: the bucket strategy's old rule (ctx.test.workingYearBonds): a working year's surplus and refill buy
  // retirement bonds outside the build window too (the comparison runs)
  testWorkingYearBonds: false,
  // The replay check's counters: a replayed or forced pass (or a seeded phase's first pass) that did not repeat its source exactly,
  // and the passes checked per kind (the forced pass, the replays R2-R6, the seeds P1-P5, S1 and P4 of the site table).
  replayMismatch: 0,
  replayCheckedForced: 0,
  replayCheckedCapPick: 0, // Task 4b: the cap pick's pass (compared with its logged pass, as the forced one)
  replayCheckedR2: 0,
  replayCheckedR3: 0,
  replayCheckedR4: 0,
  replayCheckedR5: 0,
  replayCheckedR6: 0,
  replayCheckedSeedP1: 0,
  replayCheckedSeedP2: 0,
  replayCheckedSeedP3: 0,
  replayCheckedSeedP4: 0,
  replayCheckedSeedP5: 0,
  replayCheckedSeedS1: 0,
  replayMismatchLast: null, // the last mismatch ({ kind, year, what, got, want }), for a report
};
// The replay check on or off (testHooks.testReplayCheck).
export function assignReplayCheck(on) {
  testHooks.testReplayCheck = on === true;
}
// The IRMAA holds off (testHooks.testIrmaaHoldOff): the conversion ceiling as before Task 2f (the gate test).
export function assignIrmaaHoldOff(on) {
  testHooks.testIrmaaHoldOff = on === true;
}
// The ACA probe off (testHooks.testAcaProbeOff; S3 Task 8d): the ceiling as S3 left it (acaShown 3 on every pass).
export function assignAcaProbeOff(on) {
  testHooks.testAcaProbeOff = on === true;
}
// The planless brake off (testHooks.testAcaBrakeOff; S3 Task 8f): with the guard off, S3's planless run instead of the brake.
export function assignAcaBrakeOff(on) {
  testHooks.testAcaBrakeOff = on === true;
}
// The ACA retry's mode (testHooks.testAcaRetryMode): null, 'off' or 'dry'.
export function assignAcaRetryMode(mode) {
  testHooks.testAcaRetryMode = mode === 'off' || mode === 'dry' ? mode : null;
}
// The IRA deduction phase-out off (testHooks.testIraPhaseoutOff; PR 2): every traditional IRA dollar deducted, as before IRC 219(g).
export function assignIraPhaseoutOff(on) {
  testHooks.testIraPhaseoutOff = on === true;
}
// The pre-Step 4 retire-now build (testHooks.testRetireNowBuild; bond reserve Step 4): a retire-now 'build' plan ramps over its first
// retired years, as before the day-one purchase.
export function assignRetireNowBuild(on) {
  testHooks.testRetireNowBuild = on === true;
}
// Bonds bought in working years (testHooks.testWorkingYearBonds): the bucket strategy's rule before the first-time user fixes.
export function assignWorkingYearBonds(on) {
  testHooks.testWorkingYearBonds = on === true;
}
