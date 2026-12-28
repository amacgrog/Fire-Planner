// Legacy / invalid saved-state corpus (Phase 2, step 3). normalizeState() must turn any old, partial
// or hand-edited autosave into the same complete state it always has: enum fallbacks, "true unless
// explicitly false" flags, retirement/life-expectancy clamps, legacy-field migrations, unknown-key
// handling. Each case is injected as the browser's autosave before the planner loads; the resulting
// state (keys sorted) is hashed and compared to tests/snapshots/legacy_state.json, which was
// generated from the code BEFORE the field registry replaced the hand-written guards.
//   node tests/legacy_state.js            check
//   node tests/legacy_state.js --update   rewrite the baseline (only for an intended behavior change)
//   LEGACY_ROOT=<dir> node tests/legacy_state.js ...   load the planners from another checkout

require('./helpers/example-start');
const { chromium } = require('playwright');
const { plannerPath } = require('./helpers/planner-path');
const { PRE_STEP6_BOND } = require('./helpers/pre-step6-bond.js');
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.env.LEGACY_ROOT || path.resolve(__dirname, '..'));
const BASELINE = path.join(__dirname, 'snapshots', 'legacy_state.json');

const COMMON = {
  empty: {},
  'invalid enums': { tenure: 'x', payFrequency: 'daily', survivorPartner: 'C' },
  'valid non-default enums': { tenure: 'rentThenBuy', payFrequency: 'weekly', survivorPartner: 'B' },
  'age clamps': { ageA: 60, ageB: 58, retireAgeA: 50, retireAgeB: 40, lifeExpectancyA: 55, lifeExpectancyB: 200 },
  'old retireAge field': { ageA: 40, ageB: 38, retireAge: 55 },
  'unknown and retired keys': { notAField: 1, otherLoansEnabled: false, otherIncomeEnabled: false, bridgeEnabled: false },
  'legacy bridge plan': { bridgeEnabled: true, bridgeIncomeA: 40000, bridgeStartAgeA: 50, bridgeEndAgeA: 60, ageA: 45, ageB: 43, retireAgeA: 50, retireAgeB: 48 },
  'legacy loans and income': {
    otherLoansEnabled: true, loans: [{ principal: 10000, balance: 8000, rate: 5, term: 5, extra: 0 }, { principal: 0, balance: 0, rate: 0, term: 0, extra: 0 }],
    otherIncomeEnabled: true, incomeSources: [{ enabled: true, amount: 5000, startAge: 60, endAge: 70 }, { enabled: false, amount: 9, startAge: 1, endAge: 2 }],
  },
  'string numbers and junk': { spending: '70000', taxable: 'abc', fiWithdrawalRate: 99 },
  // Batch 5 step 5: the old optimizer's applied schedules are retired fields (a valid key and a garbage one in each). The US load deletes
  // both (asserted below); Canada never had them, so its state keeps them as unknown keys, as before.
  'retired schedules': { appliedMixSchedule: { 60: 'nonsense', 61: 'taxable' }, appliedRothSchedule: { 60: 7, 61: 22 } },
  'dismissed arrays wrong type': { dismissedEstimates: 'x', dismissedUnusualAssumptions: 5 },
  // Batch 7A: the children list (exact values are asserted in tests/child_dependents.js).
  'children valid': { children: [{ birthYear: 2015, student: false }, { birthYear: 2030, student: true }] },
  'children junk': { children: [{ birthYear: 'x' }, { birthYear: 1900, student: 'yes' }, { birthYear: 2500 }, { student: true }, null, 7, { birthYear: '2012.6', student: true }, { birthYear: null }, { birthYear: '' }] },
  'children wrong type': { children: 'two' },
  'children over the cap': { children: Array.from({ length: 14 }, (_, i) => ({ birthYear: 2000 + i })) },
  // E2: the optional join year (exact values are asserted in tests/child_dependents.js).
  'children join year': { children: [{ birthYear: 2027, joinYear: 2032 }, { birthYear: 2015, joinYear: 2015 }, { birthYear: 2010, joinYear: 'x' }] },
  'children join year junk': { children: [{ birthYear: 2027, joinYear: 1900 }, { birthYear: 2027, joinYear: 2500 }, { birthYear: 2020, joinYear: null, student: true }] },
};
// The grid's two-returns couple, 62 (tests/unit/us/plan-search.test.js COUPLE62: 750,000 + 750,000 traditional, 2,000,000 taxable, spending
// 130,000, conversions on, no elections), the household the stored plan below was applied on.
const COUPLE62 = JSON.parse('{"singlePerson":false,"filingStatus":"single","children":[],"ageA":62,"ageB":62,"retireAgeA":62,"retireAgeB":62,"lifeExpectancyA":95,"lifeExpectancyB":95,"acaEnabled":true,"acaEnhanced":false,"stateTax":"tx","taxable":2000000,"spending":130000,"smoothWithdrawals":false,"withdrawalMixEnabled":false,"rothConvEnabled":true,"rothConvStartAge":62,"rothConvEndAge":72,"rothConvBracket":22,"ruleOf55A":false,"ruleOf55B":false,"sepp72tK401A":false,"cliffGuardEnabled":true,"tradIraA":0,"tradIraB":0,"trad401kA":750000,"trad401kB":750000,"rothIraA":100000,"rothIraB":100000,"roth401kA":0,"roth401kB":0,"rothIraBasisA":0,"rothIraBasisB":0,"bondYears":5}');
// bondYears 5: picked and recorded at the old default of 5 reserve years (bond reserve Step 0b); the stored plans below were fingerprinted at it.
// The step-5 save's stored plan (below), as a JSON string so the withdrawal timing cases can reuse it with another madeFor.
const STEP5_PLAN = '{"v":1,"plan":{"intents":{"62":{"kind":"under","line":"aca400","ret":"A"},"63":{"kind":"under","line":"aca400","ret":"A"},"64":{"kind":"under","line":"aca400","ret":"A"}},"family":"all","bracket":10,"bracketFrom":22,"orders":{"62":"traditional","63":"traditional","64":"traditional"},"splits":null,"levers":{"order":true,"split":true},"mult":null,"orderPhases":[0],"conv":null},"objective":"endValue","mult":[1,1,1],"madeFor":"212821551","taxYear":2026,"summary":{"gain":66633.81419937058,"success":{"hist":[0.9692307692307692,0.9692307692307692],"mc":[0.981,0.981]}}}';
// '1106041688': COUPLE62's stored-plan fingerprint on the build before the withdrawal timing default became 'mid' (2026-11-28;
// the same with no timing key or with 'end'), i.e. the madeFor a fresh Apply on that build stored.
const PRE_FLIP_PLAN = JSON.stringify({ ...JSON.parse(STEP5_PLAN), madeFor: '1106041688' });
const US = {
  ...COMMON,
  'us invalid enums': { filingStatus: 'y', stateTax: 'zz', k401TypeA: 'bogus', k401TypeB: 'bogus', iraTypeA: 'bogus', iraTypeB: 'bogus', pensionCoverage: 'weird' },
  'employer flags': { employerCoversSpouseA: false, employerCoversSpouseB: 0 },
  // Batch 7O O1: a default-true flag (missing or junk reads as on, only a literal false turns it off).
  'medicaid flag false': { medicaidWhenEligible: false },
  'medicaid flag junk': { medicaidWhenEligible: 0 },
  'employer flags absent': { acaEnabled: true },
  'legacy sepp72t both': { sepp72tEnabled: true },
  'sepp72t already split': { sepp72tEnabled: true, sepp72tEnabledA: true, sepp72tEnabledB: false },
  // Batch 3B: 72(t) is elected per account; the household-wide flags above are retired and dropped (no migration).
  'sepp72t per account valid': { sepp72tK401A: true, sepp72tK401AgeA: 55, sepp72tIraB: true, sepp72tIraAgeB: 52 },
  'sepp72t per account junk': { sepp72tIraA: 'yes', sepp72tIraAgeA: -4, sepp72tK401AgeB: 500, sepp72tK401AgeA: 'x' },
  // 3C PR 1: Rule of 55 is elected per partner; an old household box ticks both, and the old key is dropped.
  'legacy household rule of 55': { ruleOf55Enabled: true },
  'legacy rule of 55 off': { ruleOf55Enabled: false },
  // PR 1 of the IRA deduction work: the contribution types are per partner; an old household k401Type / iraType copies to both and is dropped.
  'us legacy household contribution types': { k401Type: 'roth', iraType: 'roth' },
  // 3C: the cliff guard defaults on (an old save without the key reads as on); only a literal false turns it off.
  'cliff guard explicitly off': { cliffGuardEnabled: false },
  // Batch 3A: the pooled retirement fields are retired and NOT migrated (owner decision); an old
  // save opens with empty/default accounts and the retired keys are dropped.
  'retired pooled retirement fields': { traditional: 500000, roth: 100000, traditionalSharePctA: 70, rothBasisPct: 40 },
  'account balances valid': { trad401kA: 250000, tradIraB: 80000, roth401kA: 20000, rothIraB: 30000, rothIraBasisB: 12000, roth401kBasisPctA: 60 },
  'account balances junk': { trad401kA: -5, tradIraA: 'x', rothIraB: null, rothIraBasisA: -1, roth401kBasisPctA: 250, roth401kBasisPctB: -3 },
  // E1a: employer profit sharing, clamped 0 to 25 (exact values asserted in tests/unit/us/contribution-limits.test.js).
  'profit sharing junk': { profitSharingPctA: 'x', profitSharingPctB: 400 },
  'profit sharing negative': { profitSharingPctA: -5 },
  'income above the old slider cap': { incomeA: 500000 },
  // E1b: income stream owner, kind and contribution panel.
  'stream owner kind': { incomeSources: [{ amount: 10000, startAge: 60, endAge: 70, owner: 'B', kind: 'wages', contribute: true, deferralType: 'roth', deferralPct: 50, matchPct: 4, afterTaxPct: 0, personalPct: 100 }] },
  'stream junk': { incomeSources: [{ amount: 10000, startAge: 60, endAge: 70, owner: 'C', kind: 'self', contribute: 'yes', deferralType: 'x', deferralPct: 400, matchPct: -3, afterTaxPct: 'q' }] },
  'stream no keys': { incomeSources: [{ amount: 10000, startAge: 60, endAge: 70 }] },
  'stream stored B single': { singlePerson: true, incomeSources: [{ amount: 10000, startAge: 60, endAge: 70, owner: 'B' }] },
  // E1c: income type and the self-employment stream kind.
  'income kind self': { incomeKindA: 'self', incomeKindB: 'wages' },
  'income kind junk': { incomeKindA: 'freelance', incomeKindB: 7 },
  'stream self': { incomeSources: [{ amount: 30000, startAge: 50, endAge: 60, kind: 'self', contribute: true, profitSharingPct: 20, deferralPct: 100 }] },
  'stream self junk': { incomeSources: [{ amount: 30000, startAge: 50, endAge: 60, kind: 'self', profitSharingPct: 99, healthPremium: -1 }, { amount: 5000, startAge: 50, endAge: 60, kind: 'wages', healthPremium: '4000' }] },
  // E1d: one-time income tax treatment and owner (exact rows asserted in test_lump_income.js).
  'lump kinds': { oneTimeIncome: [
    { amount: 50000, age: 60, flat: true, kind: 'wages', owner: 'B' },
    { amount: 20000, age: 61, flat: false, kind: 'ordinary', owner: 'A' },
    { amount: 300000, age: 62, flat: true, kind: 'gain', owner: 'B', gainPct: 40, activeBusiness: true },
  ] },
  'lump junk': { oneTimeIncome: [
    { amount: 1000, age: 60, kind: 'inherited', owner: 'b', gainPct: -5, activeBusiness: 'yes' },
    { amount: 1000, age: 61, kind: 'gain', gainPct: 250 },
    { amount: 1000, age: 62, kind: 'gain', gainPct: 'x' },
    { amount: 1000, age: 63 },
  ] },
  // E1e: the two inherited kinds survive normalization (the select offers them from Task 4); a past row keeps its age.
  'inherited kinds': { oneTimeIncome: [
    { amount: 400000, age: 60, flat: false, kind: 'inheritedTrad', owner: 'B' },
    { amount: 100000, age: 52, flat: true, kind: 'inheritedRoth' },
    { amount: 1000, age: 61, kind: 'inherited' },
    { amount: 1000, age: 62, kind: 'inheritedTrad', owner: 'b' },
    { amount: 50000, age: 40, kind: 'inheritedTrad', owner: 'A' }, // a past row (spec 7); normalization ignores the age
  ] },
  // Batch 5 step 4a: the saved cliff plan (kept as is when valid, else null) and the bracket guard (a value off the menu reads 22).
  'stored plan: valid': { storedPlan: { v: 1, plan: { intents: { 60: { kind: 'under', line: 'aca400', ret: 'H' } }, family: 'all', bracket: 22, bracketFrom: 24, orders: null, splits: null, levers: null, mult: null, orderPhases: null }, objective: 'endValue', mult: null, madeFor: 'x', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } } },
  'stored plan: malformed': { storedPlan: { v: 2, plan: { intents: {} }, objective: 'x' } },
  // Batch 5 step 4c: the toggle keeps its saved value and now means the order lever (Q2); a stored plan may carry orders, levers and orderPhases.
  'live mix toggle on (legacy)': { withdrawalMixEnabled: true },
  'stored plan: 4c levers and orders': { storedPlan: { v: 1, plan: { intents: {}, family: 'none', bracket: 22, bracketFrom: 22, orders: { 65: 'traditional', 66: 'traditional' }, splits: null, levers: { order: true, split: false }, mult: null, orderPhases: [1] }, objective: 'endValue', mult: null, madeFor: 'x4c', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } } },
  'stored plan: V141 levers null': { storedPlan: { v: 1, plan: { intents: { 66: { kind: 'under', line: 'aca400', ret: 'H' } }, family: 'all', bracket: 22, bracketFrom: 22, orders: null, splits: null, levers: null, mult: null, orderPhases: null }, objective: 'endValue', mult: null, madeFor: 'x141', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } } },
  'stored plan: bad levers': { storedPlan: { v: 1, plan: { intents: {}, family: 'none', bracket: 22, bracketFrom: 22, orders: null, splits: null, levers: { order: 'yes', split: false }, mult: null, orderPhases: null }, objective: 'endValue', mult: null, madeFor: 'xbad', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } } },
  'stored plan: orderPhases without orders': { storedPlan: { v: 1, plan: { intents: {}, family: 'none', bracket: 22, bracketFrom: 22, orders: null, splits: null, levers: { order: true, split: false }, mult: null, orderPhases: [1] }, objective: 'endValue', mult: null, madeFor: 'xph', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } } },
  // Batch 5 step 4d: a stored plan may carry splits (the split lever); a bad partner letter drops the plan.
  'stored plan: 4d splits': { storedPlan: { v: 1, plan: { intents: {}, family: 'none', bracket: 22, bracketFrom: 22, orders: null, splits: { 60: 'A', 61: 'B' }, levers: { order: true, split: true }, mult: null, orderPhases: null }, objective: 'endValue', mult: null, madeFor: 'x4d', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } } },
  'stored plan: bad split': { storedPlan: { v: 1, plan: { intents: {}, family: 'none', bracket: 22, bracketFrom: 22, orders: null, splits: { 60: 'C' }, levers: { order: true, split: true }, mult: null, orderPhases: null }, objective: 'endValue', mult: null, madeFor: 'x4dbad', taxYear: 2026, summary: { gain: 100, success: { hist: [0.9, null], mc: [0.8, 0.85] } } } },
  // Batch 5 step 5 (Review Focus 2): a stored plan saved before step 5. This literal is `state.storedPlan` as a 7a7df54 build (pre step 5)
  // produced it: COUPLE62, Search on endValue with the shipped sizing, "Apply this plan" through the card (its `madeFor` is the fingerprint
  // that build took over a state still holding the two retired keys). On that build a fresh load of this very save reads "Applied plan in
  // use."; here it loads valid and the guard still compares it, but the fingerprint no longer matches (the keys are gone from the state),
  // so the card says "computed for different inputs" until it is re-applied (owner decision 2026-10-29: no fingerprint compatibility code).
  'stored plan across step 5': { ...COUPLE62, storedPlan: JSON.parse(STEP5_PLAN) },
  // Withdrawal timing default 'mid' (2026-11-28): a plan applied fresh before the flip (no timing key in the save) loads at 'mid'
  // and reads "computed for different inputs"; the same save with End of year picked reads fresh (the pre-flip fingerprint).
  'stored plan before the timing flip': { ...COUPLE62, storedPlan: JSON.parse(PRE_FLIP_PLAN) },
  'stored plan before the timing flip, end picked': { ...COUPLE62, withdrawalTiming: 'end', storedPlan: JSON.parse(PRE_FLIP_PLAN) },
  'withdrawal timing end kept': { withdrawalTiming: 'end' },
  'withdrawal timing junk': { withdrawalTiming: 'later' },
  'rothConvBracket invalid': { rothConvBracket: 23 },
  // Conversion start search (plan 2026-11-08-conversion-start-search.md): a value off the menu reads 'quick' (the default).
  'rothConvStartSearch invalid': { rothConvStartSearch: 'fast' },
  // Feedback B1: a save from before the start-age switch with an age past 70 opens with the switch on (72 kept; 80 to the new 75
  // limit); a save with the switch off clamps to 70.
  'ss start past 70, no switch key': { ssStartAgeA: 72 },
  'ss start 80, no switch key': { ssStartAgeB: 80 },
  'ss start past 70, switch off': { ssLateStartEnabled: false, ssStartAgeA: 72 },
  // Feedback B2: a save from before the benefit cut opens with no cut (0, 2033); an out-of-range cut is clamped, its year rounded up.
  'ss benefit cut out of range': { ssBenefitCutPct: 150, ssBenefitCutStartYear: 2034.4 },
  // Feedback C2: a save from before the rate what-if opens with no change (0, 2030, gains ticked); out of range is clamped.
  'fed rate change out of range': { fedRateChangePct: -80, fedRateChangeYear: 2031.4, fedRateChangeGains: false },
  // Plan for heirs: a save from before it opens with the box off at 24%; a junk rate reads the default, an out-of-range one is clamped.
  'heirs junk': { heirsEnabled: 'yes', heirsTaxPct: 'x' },
  'heirs out of range': { heirsEnabled: true, heirsTaxPct: 72.5 },
  // SS claiming optimizer PR 1: a save from before the basis opens on 'atClaim', not collecting; a basis off the list reads
  // 'atClaim' and a collecting box is true only when true.
  'ss basis': { ssBenefitBasisA: 'x', ssBenefitBasisB: 'pia', ssCollectingA: 'yes' },
  'ss widowed': { ssWidowed: 'yes', ssSurvivorStartAge: '64', ssSurvivorQuoteAge: 99 },
  // SS couple-survivor view PR B: the couple's survivor start (null, or a whole age 60..67); a value off the list reads null.
  'ss couple start 64': { ssSurvivorCoupleStartAge: '64' },
  'ss couple start 59': { ssSurvivorCoupleStartAge: '59' },
  'ss couple start abc': { ssSurvivorCoupleStartAge: 'abc' },
  'ss couple start 70': { ssSurvivorCoupleStartAge: 70 },
  'lump legacy flag': { otherIncomeEnabled: true, oneTimeIncome: [
    { enabled: true, amount: 5000, age: 60, kind: 'wages', owner: 'B' },
    { enabled: false, amount: 9, age: 61 },
  ] },
};
const CA = {
  ...COMMON,
  'ca invalid province': { province: 'xx' },
  'ca valid province': { province: 'qc' },
  // Parity roadmap PR 1: a save without the keys opens on today's meaning (asserted below); the new kinds are kept, junk is not.
  'ca timing mid kept': { withdrawalTiming: 'mid' },
  'ca timing junk': { withdrawalTiming: 'later' },
  'ca benefit basis': { cppBenefitBasisA: 'at65', cppBenefitBasisB: 'x', oasBenefitBasisB: 'at65' },
  'ca life events': {
    incomeSources: [{ amount: 9000, startAge: 50, endAge: 60, kind: 'wages', owner: 'B' }, { amount: 1, startAge: 50, endAge: 60, kind: 'self' }],
    oneTimeIncome: [{ amount: 50000, age: 60, kind: 'gain', owner: 'B', gainPct: 40 }, { amount: 1, age: 61, kind: 'inheritedTrad' }],
    incomeChanges: [{ unemployed: true, benefitWeekly: 600, weeks: 90, startAge: 52.4, endAge: '' }], otherAssets: [{ type: 'boat', owned: 'yes', price: -4 }],
  },
};
const PLANNERS = [
  { key: 'US', file: 'Planner_US.html', storage: 'fireCouplePlanner.massachusettsOffline.v1', cases: US },
  { key: 'Canada', file: 'Planner_Canada.html', storage: 'fireCouplePlanner.canadaOffline.v1', cases: CA },
];
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
// Batch 5 step 5b piece 3: a stored plan saved before `conv` loads with `conv: null` appended to its plan (the saved fixtures above
// are such plans).
const withConv = (sp) => ({ ...sp, plan: { ...sp.plan, conv: null } });
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

(async () => {
  const update = process.argv.includes('--update');
  const browser = await chromium.launch();
  const got = {};
  try {
    for (const p of PLANNERS) {
      got[p.key] = {};
      for (const [name, raw] of Object.entries(p.cases)) {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [p.storage, JSON.stringify({ state: raw, mode: 'real' })]);
        await page.goto('file://' + plannerPath(p.file, ROOT));
        await page.waitForTimeout(150);
        const state = await page.evaluate(() => JSON.stringify(window.__test_getState()));
        if (errors.length) throw new Error(`${p.key} "${name}": page errors ${errors}`);
        if (p.key === 'US' && name === 'retired schedules') {
          const st = JSON.parse(state);
          assert.ok(!('appliedMixSchedule' in st) && !('appliedRothSchedule' in st), 'retired schedules: neither key is in the loaded state');
          // the dashboard runs the automatic plan: the same save loaded without the two keys (replaced in the same page) gives the same run.
          // The bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6): the autosave load
          // migrates the save's missing bond keys to them, __test_replaceState does not, so `clean` carries them.
          const runs = await page.evaluate((clean) => {
            window.__test_flushRender();
            const rowsOf = () => JSON.stringify(window.__test_simulate().rows);
            const loaded = rowsOf();
            window.__test_replaceState(clean);
            return { n: window.fireProjectionRows.length, same: loaded === rowsOf(), len: loaded.length };
          }, { ...PRE_STEP6_BOND, ...Object.fromEntries(Object.entries(raw).filter(([k]) => k !== 'appliedMixSchedule' && k !== 'appliedRothSchedule')) });
          assert.ok(runs.n > 0 && runs.len > 2, 'retired schedules: the dashboard runs');
          assert.ok(runs.same, 'retired schedules: the rows equal those of the same save without the two keys');
        }
        if (p.key === 'US' && name === 'us legacy household contribution types') {
          const got = JSON.parse(state);
          assert.deepStrictEqual([got.k401TypeA, got.k401TypeB, got.iraTypeA, got.iraTypeB], ['roth', 'roth', 'roth', 'roth'], 'legacy contribution types: copied to both partners');
          assert.ok(!('k401Type' in got) && !('iraType' in got), 'legacy contribution types: the household keys are dropped');
        }
        if (p.key === 'US' && name === 'stored plan across step 5') {
          assert.deepStrictEqual(JSON.parse(state).storedPlan, raw.storedPlan, 'stored plan across step 5: loads valid and unchanged');
          const card = await page.evaluate(() => (window.__test_flushRender(), window.__test_planOptimizerCard()));
          assert.ok(!card.statusHidden, 'stored plan across step 5: the card shows a status line');
          assert.ok(/computed for different inputs/.test(card.status) && card.status !== 'Applied plan in use.', 'stored plan across step 5: the card says "computed for different inputs", got: ' + card.status);
          assert.ok(card.status.startsWith('Applied plan in use. It was computed for different inputs;') || card.status.startsWith('Your applied plan was computed for different inputs and no longer beats the automatic plan'), 'stored plan across step 5: the guard still compared it: ' + card.status);
          console.log('stored plan across step 5: card line: ' + card.status);
        }
        if (p.key === 'US' && name.startsWith('stored plan before the timing flip')) {
          const endPicked = name.endsWith('end picked');
          assert.strictEqual(JSON.parse(state).withdrawalTiming, endPicked ? 'end' : 'mid', name + ': the timing');
          const card = await page.evaluate(() => (window.__test_flushRender(), window.__test_planOptimizerCard()));
          assert.ok(!card.statusHidden, name + ': the card shows a status line');
          assert.strictEqual(/computed for different inputs/.test(card.status), !endPicked, name + ': stale only at the new default, got: ' + card.status);
          console.log(name + ': card line: ' + card.status);
        }
        if (p.key === 'Canada') {
          const st = JSON.parse(state),
            timing = name === 'ca timing mid kept' ? 'mid' : 'end';
          assert.strictEqual(st.withdrawalTiming, timing, 'Canada ' + name + ': the timing');
          const basis = [st.cppBenefitBasisA, st.cppBenefitBasisB, st.oasBenefitBasisA, st.oasBenefitBasisB];
          assert.deepStrictEqual(basis, name === 'ca benefit basis' ? ['at65', 'atClaim', 'atClaim', 'at65'] : ['atClaim', 'atClaim', 'atClaim', 'atClaim'], 'Canada ' + name + ': the benefit basis');
        }
        if (p.key === 'US' && name === 'withdrawal timing end kept') assert.strictEqual(JSON.parse(state).withdrawalTiming, 'end', 'a saved end loads as end');
        if (p.key === 'US' && name === 'withdrawal timing junk') assert.strictEqual(JSON.parse(state).withdrawalTiming, 'mid', 'a junk timing loads as the default mid');
        if (p.key === 'US' && name === 'inherited kinds') {
          const rows = JSON.parse(state).oneTimeIncome;
          assert.deepStrictEqual(rows.map((r) => r.kind), ['inheritedTrad', 'inheritedRoth', 'free', 'inheritedTrad', 'inheritedTrad'], 'inherited kinds: kinds');
          assert.deepStrictEqual(rows.map((r) => r.owner), ['B', 'A', 'A', 'A', 'A'], 'inherited kinds: owners');
        }
        if (p.key === 'US' && name === 'live mix toggle on (legacy)') assert.strictEqual(JSON.parse(state).withdrawalMixEnabled, true, 'a saved withdrawalMixEnabled: true loads as true (Q2)');
        if (p.key === 'US' && name === 'stored plan: 4c levers and orders') assert.deepStrictEqual(JSON.parse(state).storedPlan, withConv(raw.storedPlan), '4c plan round-trips unchanged (migrated: conv null)');
        if (p.key === 'US' && name === 'stored plan: V141 levers null') assert.deepStrictEqual(JSON.parse(state).storedPlan, withConv(raw.storedPlan), 'V141 plan (levers null) is kept (migrated: conv null)');
        if (p.key === 'US' && (name === 'stored plan: bad levers' || name === 'stored plan: orderPhases without orders')) assert.strictEqual(JSON.parse(state).storedPlan, null, name + ': dropped to null');
        if (p.key === 'US' && name === 'stored plan: 4d splits') assert.deepStrictEqual(JSON.parse(state).storedPlan, withConv(raw.storedPlan), '4d plan (splits) round-trips unchanged (migrated: conv null)');
        if (p.key === 'US' && name === 'stored plan: bad split') assert.strictEqual(JSON.parse(state).storedPlan, null, name + ': dropped to null');
        if (p.key === 'US' && name === 'rothConvStartSearch invalid') assert.strictEqual(JSON.parse(state).rothConvStartSearch, 'quick', name + ': reads quick (the fallback)');
        if (p.key === 'US' && name.startsWith('ss start')) {
          const st = JSON.parse(state);
          const want = { 'ss start past 70, no switch key': [true, 72, 62], 'ss start 80, no switch key': [true, 62, 75], 'ss start past 70, switch off': [false, 70, 62] }[name];
          assert.deepStrictEqual([st.ssLateStartEnabled, st.ssStartAgeA, st.ssStartAgeB], want, name + ': the switch and the start ages');
        }
        if (p.key === 'US' && (name === 'ss start past 70, no switch key' || name === 'ss benefit cut out of range')) {
          const st = JSON.parse(state);
          const want = name === 'ss benefit cut out of range' ? [100, 2035] : [0, 2033];
          assert.deepStrictEqual([st.ssBenefitCutPct, st.ssBenefitCutStartYear], want, name + ': the benefit cut and its start year');
        }
        if (p.key === 'US' && (name === 'ss start past 70, no switch key' || name === 'fed rate change out of range')) {
          const st = JSON.parse(state);
          const want = name === 'fed rate change out of range' ? [-50, 2032, false] : [0, 2030, true];
          assert.deepStrictEqual([st.fedRateChangePct, st.fedRateChangeYear, st.fedRateChangeGains], want, name + ': the federal rate change');
        }
        if (p.key === 'US' && (name === 'empty' || name.startsWith('heirs '))) {
          const st = JSON.parse(state);
          assert.deepStrictEqual([st.heirsEnabled, st.heirsTaxPct], name === 'heirs out of range' ? [true, 50] : [false, 24], name + ': the heirs box and rate');
        }
        if (p.key === 'US' && (name === 'empty' || name === 'ss basis')) {
          const st = JSON.parse(state);
          const want = name === 'empty' ? ['atClaim', 'atClaim', false, false] : ['atClaim', 'pia', false, false];
          assert.deepStrictEqual([st.ssBenefitBasisA, st.ssBenefitBasisB, st.ssCollectingA, st.ssCollectingB], want, name + ': the Social Security basis and collecting keys');
        }
        if (p.key === 'US' && (name === 'empty' || name === 'ss widowed')) {
          const st = JSON.parse(state);
          const want = name === 'empty' ? [false, null, 60] : [false, 64, 67];
          assert.deepStrictEqual([st.ssWidowed, st.ssSurvivorStartAge, st.ssSurvivorQuoteAge], want, name + ': the widowed survivor keys');
        }
        if (p.key === 'US' && (name === 'empty' || name.startsWith('ss couple start'))) {
          const st = JSON.parse(state);
          assert.strictEqual(st.ssSurvivorCoupleStartAge, name === 'ss couple start 64' ? 64 : null, name + ': the couple survivor start key');
        }
        got[p.key][name] = sha(JSON.stringify(canon(JSON.parse(state))));
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
  }
  if (update) {
    fs.writeFileSync(BASELINE, JSON.stringify(got, null, 1) + '\n');
    console.log('wrote legacy-state baseline:', Object.entries(got).map(([k, v]) => `${k} ${Object.keys(v).length}`).join(', '));
    return;
  }
  const want = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  const bad = [];
  for (const k of Object.keys(got)) for (const n of new Set([...Object.keys(got[k]), ...Object.keys(want[k] || {})])) if (got[k][n] !== (want[k] || {})[n]) bad.push(`${k} "${n}": normalizeState result changed`);
  if (bad.length) {
    console.error('legacy-state corpus MISMATCH:\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  console.log(`legacy-state corpus passed (${Object.entries(got).map(([k, v]) => `${k} ${Object.keys(v).length}`).join(', ')} saves normalize unchanged)`);
})().catch((e) => {
  console.error(e.stack || e.message || e);
  process.exit(1);
});
