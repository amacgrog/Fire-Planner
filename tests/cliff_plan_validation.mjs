// Cliff plan validation (US; plan docs/superpowers/plans/2026-12-20-cliff-plan-validation.md, Task 2): the measuring script.
// Measurement only: not a gate, not in `npm test`. Plain Node (tests/helpers/engine-node.mjs), no browser; deterministic.
//
// Test 1: per household, the plan (computeCliffPlan, shipped options, then `apply`) and the plan with the conversion start search
// off (planNoStart) against fixed strategies: no conversions, FP's bracket fill at 10 / 12 / 22 / 24% (planMode 'off', FP's ACA and
// IRMAA ceilings on), and the naive fill at 12 / 22% (the same on a patched copy of src/ whose conversionMagiCeiling never caps a
// conversion at the ACA 400% line or an IRMAA tier: NAIVE_PATCHES, below). Measures: M1 (the after-tax end value, afterTaxEndValueUS
// through the helper's `measure`), M2 (the estate with the traditional balance at a flat discount r), M3 (real lifetime tax +
// healthcare), depletedAge, homeDrawAge, the summed earlyPenalty. The check (bracketCandidateBetter's order): no fixed strategy beats
// planNoStart (later depletion, later first home draw, or both equal and M1 higher by more than max($1, 0.1% of the plan's M1));
// a miss exits 1. The same check for `plan` is reported only; the naive fills are never checked.
// Test 2: the first aca400 stay-under age of household 4's plan (else household 2's), three rows at that age.
// Test 4: the plan's shape under nudged inputs, the flips and the cross-run M1 gaps.
// Test 3's sweep: FP's acaNetCost against Form 8962's method (line 5 truncated, line 7 at the whole percent to 4 decimals, 8a to the
// dollar), MAGI 21,150 to 84,600 in $50 steps, a household of 2, tax year 2026, TX.
//
//   node tests/cliff_plan_validation.mjs [--nudge-households 1,2,3,4]
// (re-runs itself under `node --conditions=us`.) Prints Markdown to stdout.
import { ensureUsConditions, loadEngine } from './helpers/engine-node.mjs';
import { GAP_CASES, legacyToAccounts } from './unit/helpers/scan-grid.mjs';
import { createRequire } from 'node:module';

ensureUsConditions();
const T0 = performance.now();
const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const NUDGE_HH = opt('--nudge-households', '1,2,3,4').split(',').map(Number);
const { PRE_STEP6_BOND } = createRequire(import.meta.url)('./helpers/pre-step6-bond.js');

// The naive fill: conversionMagiCeiling (src/us/core/withdrawals/roth-conversion.js) with every ACA and IRMAA condition false, so a
// plain fill converts to the bracket top whatever the year's MAGI. Each string must occur exactly once (the helper checks).
const RC = 'us/core/withdrawals/roth-conversion.js';
const NAIVE_PATCHES = [
  // two-return branch, the ACA lines (line 185)
  [RC, 'if (inputs.acaEnabled && !inputs.acaEnhanced) {', 'if (false) {'],
  // two-return branch, the IRMAA lines (lines 210, 218)
  [RC, 'if (!workingA && age >= 63) {', 'if (false) {'],
  [RC, 'if (!workingB && ageB >= 63) {', 'if (false) {'],
  // household branch, the ACA 400% line (line 241)
  [RC, 'if (inputs.acaEnabled && !inputs.acaEnhanced && (acaEligibleA || acaEligibleB)) {', 'if (false) {'],
  // household branch, the IRMAA tier (lines 259-262: the two operands of the `if`)
  [RC, '(!workingA && age >= 63 && !(isSurvivorPeriod && deceasedIsA)) ||', 'false ||'],
  [RC, '(!singlePerson && !workingB && ageB >= 63 && !(isSurvivorPeriod && deceasedIsB))', 'false'],
];

const E = await loadEngine();
const N = await loadEngine({ patches: NAIVE_PATCHES });
const aca = await E.src('us/core/healthcare/aca.js');
const yf = await E.src('shared/core/projection/year-factors.js');
const { standardYearSource } = await E.src('shared/core/projection/year-sources.js');
const rp = await E.src('us/core/projection/run-projection.js');
const { STANDARD_MODE } = await E.src('us/core/projection/year-modes.js');
const { taxFor } = await E.src('us/core/tax/federal-tax.js');

// Households: 1-3 from GAP_CASES with patch(90, 90), 4 the MA couple built the same way.
const MA = {
  name: 'couple 57, ACA (MA)',
  patch: (lifeA, lifeB, timing = 'end') => {
    const p = { singlePerson: false, ageA: 57, ageB: 57, retireAgeA: 57, retireAgeB: 57, acaEnabled: true, stateTax: 'ma', spending: 80000, taxable: 300000 };
    return { ...PRE_STEP6_BOND, ...p, lifeExpectancyA: lifeA, lifeExpectancyB: lifeB, rothConvEnabled: true, rothConvStartAge: 57, rothConvEndAge: 74, ...legacyToAccounts({ traditional: 1400000, roth: 100000 }, p), withdrawalTiming: timing, bondYears: 5 };
  },
};
const byName = (n) => GAP_CASES.find((c) => c.name === n);
const HH = [
  { id: 1, c: byName('early ACA single (TX)') },
  { id: 2, c: byName('couple 58, trad-heavy, ACA (NY)') },
  { id: 3, c: byName('couple 62, IRMAA (CA)') },
  { id: 4, c: MA },
];
for (const h of HH) {
  if (!h.c) throw new Error(`household ${h.id} not found in GAP_CASES`);
  h.name = h.c.name;
  h.patch = { ...h.c.patch(90, 90), acaEnhanced: false };
  h.inputs = E.inputsOf(h.patch);
  h.nInputs = N.inputsOf(h.patch);
}

const late = (x) => (x === null || x === undefined ? Infinity : x);
const fmt = (x) => (x === null || x === undefined ? '-' : Math.round(x).toLocaleString('en-US'));
const fmt2 = (x) => (x === null || x === undefined ? '-' : x.toFixed(2));
const age = (x) => (x === null || x === undefined ? 'never' : String(x));
const RATES = [0.15, 0.22, 0.27];
const m2 = (sim, r) => {
  const e = sim.estate;
  return e.roth + e.taxable + e.cash + e.homeEquity + (e.otherAssets || 0) - (e.loans || 0) + e.traditional * (1 - r);
};
// One run's record: the measures (priced with the shipped engine's plan-free context of the run's inputs), the penalties and the
// conversion total (nominal and in today's dollars).
function record(inputs, sim) {
  const m = E.measure(inputs, sim),
    infl = inputs.inflation / 100;
  let pen = 0,
    conv = 0,
    convReal = 0;
  for (const r of sim.rows) {
    pen += r.earlyPenalty || 0;
    conv += r.conversionAmount || 0;
    convReal += (r.conversionAmount || 0) / Math.pow(1 + infl, r.year);
  }
  return { sim, M1: m.value, M1real: m.real, M2: RATES.map((r) => m2(sim, r)), M3: m.cost, depletedAge: m.depletedAge, homeDrawAge: m.homeDrawAge, penalty: pen, conv, convReal };
}
const runOff = (Eng, inputs) => Eng.run(Eng.ctxOf(inputs));
const runPlan = (inputs, plan) => E.run(E.ctxOf(inputs, { planMode: 'apply', plan }));
// s beats the plan p (bracketCandidateBetter's order, the score M1, the tolerance max($1, 0.1% of the plan's M1))
function beats(s, p) {
  const sd = late(s.depletedAge),
    pd = late(p.depletedAge),
    sh = late(s.homeDrawAge),
    ph = late(p.homeDrawAge);
  if (sd < pd || sh < ph) return false;
  if (sd > pd || sh > ph) return true;
  return s.M1 > p.M1 + Math.max(1, 0.001 * Math.abs(p.M1));
}

const plannedAges = (plan) => new Set([...Object.keys(plan.intents || {}), ...Object.keys(plan.conv || {})].map(Number));
const describePlan = (plan) => {
  const parts = [];
  const ages = [...plannedAges(plan)].sort((a, b) => a - b);
  for (const a of ages) {
    const it = (plan.intents || {})[a],
      c = (plan.conv || {})[a];
    const s = [];
    if (it) s.push(`${it.kind} ${it.line}${it.ret !== 'H' ? ' ' + it.ret : ''}`);
    if (c !== undefined && c !== null) s.push(typeof c === 'object' ? `conv ${c.side} ${c.id}${c.ret !== 'H' ? ' ' + c.ret : ''}` : `conv ${c}`);
    parts.push(`${a}: ${s.join(', ')}`);
  }
  return parts.join('; ') || '(none)';
};
const out = [];
const say = (s = '') => out.push(s);
say('# Cliff plan validation: measuring script output');
say();
say(`Tax year ${E.currentYear} (clock pinned), deterministic standard runs, conversion sizing ${E.sizing ? 'on' : 'off'} (shipped switch).`);
say();
say('## Naive fill patch (a patched copy of src/, script only)');
say();
say('`conversionMagiCeiling` (`src/us/core/withdrawals/roth-conversion.js`) with each condition below replaced; each string occurs once (checked):');
say();
say('| replaced | with |');
say('|---|---|');
for (const [rel, from, to] of NAIVE_PATCHES) say(`| \`${rel}\`: \`${from}\` | \`${to}\` |`);
say();

// ---------- Test 1 ----------
const STRATS = ['none', 'fill10', 'fill12', 'fill22', 'fill24', 'naive12', 'naive22', 'plan', 'planNoStart'];
const CHECKED = ['none', 'fill10', 'fill12', 'fill22', 'fill24'];
let checkFail = false;
const t1 = performance.now();
for (const h of HH) {
  const I = h.inputs,
    R = {};
  R.none = record(I, runOff(E, { ...I, rothConvEnabled: false }));
  for (const b of [10, 12, 22, 24]) R['fill' + b] = record(I, runOff(E, { ...I, rothConvBracket: b }));
  for (const b of [12, 22]) R['naive' + b] = record(I, runOff(N, { ...h.nInputs, rothConvBracket: b }));
  const auto = E.autoPlan(I);
  h.plan = auto.plan;
  h.report = auto.report;
  // the apply run's plan counters (planStats deltas: intentYears, applied, skippedSide, fallback, absent, conv...)
  const s0 = { ...E.planStats };
  R.plan = record(I, runPlan(I, auto.plan));
  h.applyStats = {};
  for (const k in E.planStats) if (typeof E.planStats[k] === 'number' && E.planStats[k] !== s0[k] && k !== 'rothShift') h.applyStats[k] = E.planStats[k] - s0[k];
  const Ins = { ...I, rothConvStartSearch: 'off' };
  const autoNS = E.autoPlan(Ins);
  h.planNS = autoNS.plan;
  R.planNoStart = record(Ins, runPlan(Ins, autoNS.plan));
  h.R = R;
}
const t1s = (performance.now() - t1) / 1000;

say('## Test 1: the plan against fixed strategies');
say();
say('M1: after-tax end value (afterTaxEndValueUS, nominal; real in today\'s dollars beside it). M2: estate with traditional at (1 - r). M3: real lifetime tax + healthcare. Conv: nominal total converted (real beside it). Penalty: sum of row.earlyPenalty (nominal).');
for (const h of HH) {
  const I = h.inputs;
  say();
  say(`### Household ${h.id}: ${h.name}`);
  say();
  say(`Input start search \`${I.rothConvStartSearch}\`; plan bracket ${h.plan ? h.plan.bracket : '-'} (start search on), ${h.planNS ? h.planNS.bracket : '-'} (off); starts kept: ${h.report?.sized?.starts?.kept ?? 'none'} (tried ${JSON.stringify(h.report?.sized?.starts?.tried ?? [])}).`);
  say();
  say(`Plan: ${describePlan(h.plan)}. planNoStart identical to plan: ${JSON.stringify(h.plan) === JSON.stringify(h.planNS) ? 'yes' : 'no'}. The plan's apply run, planStats deltas: \`${JSON.stringify(h.applyStats)}\`; rows with cliffChoice: ${h.R.plan.sim.rows.filter((r) => r.cliffChoice).map((r) => `${r.age} (${r.cliffChoice})`).join(', ') || 'none'}; rows over an ACA line converting (convOverAca): ${h.R.plan.sim.rows.filter((r) => r.convOverAca).map((r) => r.age).join(', ') || 'none'}.`);
  say();
  say('| strategy | M1 | M1 real | M2 r=15% | M2 r=22% | M2 r=27% | M3 | depleted | home draw | conv | conv real | penalty |');
  say('|---|---:|---:|---:|---:|---:|---:|---|---|---:|---:|---:|');
  for (const s of STRATS) {
    const r = h.R[s];
    say(`| ${s} | ${fmt(r.M1)} | ${fmt(r.M1real)} | ${r.M2.map(fmt).join(' | ')} | ${fmt(r.M3)} | ${age(r.depletedAge)} | ${age(r.homeDrawAge)} | ${fmt(r.conv)} | ${fmt(r.convReal)} | ${fmt2(r.penalty)} |`);
  }
  say();
  say('| vs | planNoStart check (asserted) | M1 gap (s - planNoStart) | plan check (reported) | M1 gap (s - plan) |');
  say('|---|---|---:|---|---:|');
  for (const s of [...CHECKED, 'naive12', 'naive22']) {
    const okNS = !beats(h.R[s], h.R.planNoStart),
      okP = !beats(h.R[s], h.R.plan),
      asserted = CHECKED.includes(s);
    if (asserted && !okNS) checkFail = true;
    say(`| ${s} | ${asserted ? (okNS ? 'pass' : '**FAIL**') : okNS ? '(not checked) plan not beaten' : '(not checked) **beats plan**'} | ${fmt(h.R[s].M1 - h.R.planNoStart.M1)} | ${okP ? 'pass' : '**miss**'} | ${fmt(h.R[s].M1 - h.R.plan.M1)} |`);
  }
}
say();
say(`Test 1 check (planNoStart vs none, fill10..24, every household): **${checkFail ? 'FAILED' : 'passed'}**.`);
say();

// Naive-fill evidence: years where the shipped fill's conversion is held by a line and the naive fill goes over it.
say('### Naive fill evidence');
say();
say('Rows where the shipped fill (planMode off) is held below its bracket by a line (`row.convHeldBy`) and the naive fill (same bracket) converts more; `line` is the ACA 400% line (4 x fplForHousehold) for aca, the row MAGI is `row.magiProxy`.');
say();
say('| household | bracket | age | shipped conv | shipped MAGI | held by | ACA 400% line | naive conv | naive MAGI | naive over 400%? | shipped healthcare | naive healthcare |');
say('|---|---:|---:|---:|---:|---|---:|---:|---:|---|---:|---:|');
let evidenceOver400 = 0;
for (const h of HH) {
  for (const b of [12, 22]) {
    const S = h.R['fill' + b].sim.rows,
      Nv = h.R['naive' + b].sim.rows,
      ctx = E.ctxOf(h.inputs);
    let shown = 0;
    for (let i = 0; i < S.length && shown < 4; i++) {
      const s = S[i],
        n = Nv[i];
      if (!s.convHeldBy || !(n.conversionAmount > s.conversionAmount + 1)) continue;
      const size = aca.acaHouseholdSize(ctx, h.inputs.singlePerson, false, s.year),
        line = 4 * aca.fplForHousehold(ctx, size, s.year),
        over = s.age < 65 && n.magiProxy > line;
      if (over) evidenceOver400++;
      say(`| ${h.id} | ${b} | ${s.age} | ${fmt(s.conversionAmount)} | ${fmt(s.magiProxy)} | ${s.convHeldBy} | ${s.age < 65 ? fmt(line) : '-'} | ${fmt(n.conversionAmount)} | ${fmt(n.magiProxy)} | ${s.age < 65 ? (over ? 'yes' : 'no') : '-'} | ${fmt(s.healthcare)} | ${fmt(n.healthcare)} |`);
      shown++;
    }
  }
}
say();
say(`Years (shown above) where the naive fill's MAGI is over the 400% line while the shipped fill is held: ${evidenceOver400}.`);
say();

// ---------- Test 2 ----------
const t2 = performance.now();
const firstAca = (plan) => {
  const ages = [];
  for (const [a, it] of Object.entries(plan.intents || {})) if (it && it.line === 'aca400') ages.push(Number(a));
  for (const [a, t] of Object.entries(plan.conv || {})) if (t && typeof t === 'object' && t.id === 'aca400') ages.push(Number(a));
  return ages.length ? Math.min(...ages) : null;
};
let t2h = HH[3],
  t2age = firstAca(t2h.plan);
const t2note = [];
if (t2age === null) {
  t2note.push(`Household 4 (${t2h.name}) has no aca400 stay-under in plan.intents or plan.conv; household 2 used.`);
  t2h = HH[1];
  t2age = firstAca(t2h.plan);
}
say('## Test 2: one year\'s ACA trade-off (rows for the report)');
say();
for (const n of t2note) say(n), say();
say(`Household ${t2h.id} (${t2h.name}). Plan (start search on): intents ${JSON.stringify(t2h.plan.intents)}; conv ${JSON.stringify(t2h.plan.conv)}; bracket ${t2h.plan.bracket}.`);
say();
if (t2age === null) say('No aca400 stay-under in either household.');
else {
  const I = t2h.inputs,
    planBracket = t2h.plan.bracket;
  const offIns = { ...I, rothConvBracket: planBracket };
  const planRows = E.run(E.ctxOf(I, { planMode: 'apply', plan: t2h.plan })).rows;
  // the first aca400 age the plan run follows: an intent row labelled "stayed under ..." (cliffChoice), or a conv target row with
  // a convChoice that is not the fallen-line label
  const acaAges = [];
  for (const [a, it] of Object.entries(t2h.plan.intents || {})) if (it && it.line === 'aca400') acaAges.push(Number(a));
  for (const [a, t] of Object.entries(t2h.plan.conv || {})) if (t && typeof t === 'object' && t.id === 'aca400') acaAges.push(Number(a));
  acaAges.sort((x, y) => x - y);
  const appliedAge = acaAges.find((a) => {
    const r = planRows.find((x) => x.age === a);
    return r && ((r.cliffChoice && r.cliffChoice.includes('ACA 400%')) || (typeof (t2h.plan.conv || {})[a] === 'object' && r.convChoice && !/fell|plain/.test(r.convChoice)));
  });
  say(`aca400 ages in the plan: ${acaAges.join(', ')}. First: ${t2age} (intent: ${JSON.stringify((t2h.plan.intents || {})[t2age] ?? null)}; conv: ${JSON.stringify((t2h.plan.conv || {})[t2age] ?? null)}; plan row cliffChoice: ${planRows.find((x) => x.age === t2age)?.cliffChoice ?? 'none (the intent was not applied: see the stats in test 1)'}). First the plan run follows (cliffChoice set): ${appliedAge ?? 'none'}.`);
  say();
  // traced runs (the trace's kept-pass profile prices the federal / state split: state = taxFor(ctx) - taxFor(ctx with stateTax 'tx'))
  const NRP = await N.src('us/core/projection/run-projection.js'),
    NMODE = (await N.src('us/core/projection/year-modes.js')).STANDARD_MODE,
    NSRC = (await N.src('shared/core/projection/year-sources.js')).standardYearSource;
  const traced = (Eng, ctx) => {
    const tr = [],
      [R_, M_, S_] = Eng === E ? [rp, STANDARD_MODE, standardYearSource] : [NRP, NMODE, NSRC];
    const sim = R_.runProjection(ctx, { mode: M_, source: S_(ctx.inputs), retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB, trace: tr });
    return { sim, tr };
  };
  const rowsSpec = [
    ['plan (apply)', E, E.ctxOf(I, { planMode: 'apply', plan: t2h.plan }), I],
    [`off at the plan's bracket (${planBracket})`, E, E.ctxOf(offIns), offIns],
    ['naive12', N, N.ctxOf({ ...t2h.nInputs, rothConvBracket: 12 }), { ...I, rothConvBracket: 12 }],
  ];
  const runs = rowsSpec.map(([label, Eng, ctx, insE]) => ({ label, insE, ...traced(Eng, ctx) }));
  say('Fields: household size `acaHouseholdSize`; poverty line `fplForHousehold` (15,650 + 5,500 x (n-1), times `taxIndexFactor`); MAGI `row.magiProxy`; gross premium `healthcareCost(...).healthcareFull` on a copy of the inputs with `acaEnabled: false` (the engine\'s flat inflated premium, `inputs.healthcare` x CPI factor x `medicalGrowth`); `row.healthcare` (net, paid); `acaNetCost` at the row MAGI with that gross (in-year price); traditional drawn `row.traditionalWithdrawn` (conversion not included); Roth `row.rothWithdrawn`; taxable `row.taxableWithdrawn`; conversion `row.conversionAmount`; tax `row.tax` (all income tax + FICA + earlyPenalty), split federal / state from the traced kept-pass profile (`taxFor` on the trace\'s profile, the row\'s realized gains and traditional + conversion; federal = the same with `stateTax: \'tx\'`), the residual against `row.tax` shown.');
  say();
  for (const tAge of [...new Set([t2age, appliedAge].filter((x) => x !== null && x !== undefined))]) {
  const cols = [];
  for (const { label, insE, sim, tr } of runs) {
    const i = sim.rows.findIndex((r) => r.age === tAge),
      r = sim.rows[i];
    const ectx = E.ctxOf(insE),
      size = aca.acaHouseholdSize(ectx, insE.singlePerson, false, r.year),
      tif = yf.taxIndexFactor(ectx, r.year),
      fpl = aca.fplForHousehold(ectx, size, r.year),
      src = standardYearSource(insE),
      factor = src.yearInputs(r.year).factor,
      flat = E.ctxOf({ ...insE, acaEnabled: false }),
      hc = aca.healthcareCost(flat, { acaEligibleA: true, acaEligibleB: !insE.singlePerson, singlePerson: insE.singlePerson, isSurvivorPeriod: false, deceasedIsA: false, deceasedIsB: false, workingA: false, workingB: false, factor, year: r.year, age: r.age, ageB: r.ageB, magiProxy: 0, irmaaHistory: [], filing: 'mfj', share: 1 }),
      gross = hc.healthcareFull,
      net = aca.acaNetCost(ectx, r.magiProxy, size, gross, r.year);
    const t = tr[i],
      txc = E.ctxOf({ ...insE, stateTax: 'tx' }),
      all = taxFor(ectx, t.profile, t.gainRealized, r.traditionalWithdrawn + r.conversionAmount),
      fed = taxFor(txc, t.profile, t.gainRealized, r.traditionalWithdrawn + r.conversionAmount),
      resid = r.tax - (all + t.ficaTax + (r.earlyPenalty || 0)),
      st = all - fed;
    cols.push({ label, r, size, tif, fpl, gross, net, fed, st, resid });
  }
  const line = (name, f) => say(`| ${name} | ${cols.map(f).join(' | ')} |`);
  say(`| field (age ${tAge}) | ${cols.map((c) => c.label).join(' | ')} |`);
  say(`|---|${cols.map(() => '---:').join('|')}|`);
  line('year index', (c) => c.r.year);
  line('stub share (row.share)', (c) => c.r.share ?? 1);
  line('household size', (c) => c.size);
  line('tax index factor', (c) => c.tif.toFixed(6));
  line('poverty line', (c) => fmt2(c.fpl));
  line('400% line', (c) => fmt2(4 * c.fpl));
  line('MAGI (row.magiProxy)', (c) => fmt2(c.r.magiProxy));
  line('MAGI / poverty line', (c) => (c.r.magiProxy / c.fpl).toFixed(5));
  line('gross premium (engine)', (c) => fmt2(c.gross));
  line('row.healthcare', (c) => fmt2(c.r.healthcare));
  line('acaNetCost at row MAGI', (c) => fmt2(c.net));
  line('traditional drawn', (c) => fmt2(c.r.traditionalWithdrawn));
  line('Roth drawn', (c) => fmt2(c.r.rothWithdrawn));
  line('taxable drawn', (c) => fmt2(c.r.taxableWithdrawn));
  line('conversion', (c) => fmt2(c.r.conversionAmount));
  line('row.tax (total)', (c) => fmt2(c.r.tax));
  line('federal income tax', (c) => fmt2(c.fed));
  line('state income tax', (c) => fmt2(c.st));
  line('split residual (row.tax - fed - state - FICA - penalty)', (c) => fmt2(c.resid));
  line('earlyPenalty', (c) => fmt2(c.r.earlyPenalty || 0));
  line('cliffChoice / convChoice / convHeldBy', (c) => [c.r.cliffChoice, c.r.convChoice, c.r.convHeldBy].map((x) => x ?? '-').join(' / '));
  line('traditional balance (end of year)', (c) => fmt(c.r.traditional));
  line('Roth balance (end of year)', (c) => fmt(c.r.roth));
  line('taxable balance (end of year)', (c) => fmt(c.r.taxable));
  say();
  }
  // Later rows: the plan's own traditional draws, RMDs and tax in its RMD years, for the report's rate on the money left in place.
  const planSim = { rows: planRows };
  say('Plan run, later rows (for the rate on the traditional money left in place):');
  say();
  say('| age | MAGI | traditional drawn | RMD | conversion | tax | healthcare | traditional balance |');
  say('|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const r of planSim.rows) if (r.age >= t2age && (r.age <= t2age + 3 || r.age % 5 === 0 || (r.rmd > 0 && r.age <= 78))) say(`| ${r.age} | ${fmt(r.magiProxy)} | ${fmt(r.traditionalWithdrawn)} | ${fmt(r.rmd)} | ${fmt(r.conversionAmount)} | ${fmt(r.tax)} | ${fmt(r.healthcare)} | ${fmt(r.traditional)} |`);
  say();
}
const t2s = (performance.now() - t2) / 1000;

// ---------- Test 4: nudges ----------
const t4 = performance.now();
const NUDGES = [
  ['spending x0.95', (I) => ({ ...I, spending: I.spending * 0.95 })],
  ['spending x1.05', (I) => ({ ...I, spending: I.spending * 1.05 })],
  ['returnRate +0.5', (I) => ({ ...I, returnRate: I.returnRate + 0.5 })],
  ['returnRate -0.5', (I) => ({ ...I, returnRate: I.returnRate - 0.5 })],
  ['bondReturn +0.5', (I) => ({ ...I, bondReturn: I.bondReturn + 0.5 })],
  ['bondReturn -0.5', (I) => ({ ...I, bondReturn: I.bondReturn - 0.5 })],
  ['inflation +0.5', (I) => ({ ...I, inflation: I.inflation + 0.5 })],
  ['inflation -0.5', (I) => ({ ...I, inflation: I.inflation - 0.5 })],
  ['taxable x0.9', (I) => ({ ...I, taxable: I.taxable * 0.9 })],
  ['taxable x1.1', (I) => ({ ...I, taxable: I.taxable * 1.1 })],
];
const BRACKET_STEPS = [null, 10, 12, 22, 24, 32, 35];
const bStep = (b) => {
  const i = BRACKET_STEPS.indexOf(b === undefined || b === 0 || b === 'off' ? null : b);
  return i < 0 ? NaN : i;
};
const ageSig = (plan, a) => JSON.stringify([(plan.intents || {})[a] ?? null, (plan.conv || {})[a] ?? null]);
const firstConvAge = (sim) => {
  const r = sim.rows.find((x) => x.conversionAmount > 1);
  return r ? r.age : null;
};
const shape = (plan, report, sim, inputs) => ({
  bracket: plan.bracket,
  startKept: report?.sized?.starts?.kept ?? null,
  firstConv: firstConvAge(sim),
  orders: plan.orders ? Object.keys(plan.orders).length : 0,
  splits: plan.splits ? Object.keys(plan.splits).length : 0,
  convReal: record(inputs, sim).convReal,
});
say('## Test 4: stability under nudges');
say();
say('Shape: `plan.intents` and `plan.conv` per age, `plan.bracket`, the start (`report.sized.starts.kept`, null when the start search kept none, and the first age with `row.conversionAmount > 1` in the plan\'s run: "first conv"), `plan.orders` / `plan.splits` counts (the withdrawal toggle is off in every household: null), the real conversion total and M1. A flip: more than a third of the planned ages (the union of both plans\' intent and conv ages) changed, or the bracket moved two or more steps (off, 10, 12, 22, 24, 32, 35), or the first conversion age moved 3 years or more. For each flip, the cross-run M1 gap: each plan run on the other\'s inputs (`apply`); "gap @nudged" = M1(nudged plan) - M1(base plan) on the nudged inputs, "gap @base" = M1(base plan) - M1(nudged plan) on the base inputs (positive: each plan is better on its own inputs).');
say();
const flips = [];
for (const h of HH) {
  if (!NUDGE_HH.includes(h.id)) continue;
  const I = h.inputs,
    baseSim = h.R.plan.sim,
    base = shape(h.plan, h.report, baseSim, I);
  say(`### Household ${h.id}: ${h.name}`);
  say();
  say(`Base plan: ${describePlan(h.plan)}; bracket ${base.bracket}; start kept ${base.startKept ?? 'none'}; first conv ${base.firstConv ?? '-'}; conv real ${fmt(base.convReal)}; M1 ${fmt(h.R.plan.M1)}.`);
  say();
  say('| nudge | ages changed | changed / planned | bracket | start kept | first conv | conv real | M1 | flip |');
  say('|---|---|---:|---:|---:|---:|---:|---:|---|');
  for (const [name, f] of NUDGES) {
    const In = f(I);
    const a = E.autoPlan(In),
      sim = runPlan(In, a.plan),
      s = shape(a.plan, a.report, sim, In),
      M1 = record(In, sim).M1;
    const union = new Set([...plannedAges(h.plan), ...plannedAges(a.plan)]),
      changed = [...union].filter((x) => ageSig(h.plan, x) !== ageSig(a.plan, x)).sort((x, y) => x - y);
    const reasons = [];
    if (union.size > 0 && changed.length > union.size / 3) reasons.push('ages');
    if (Math.abs(bStep(s.bracket) - bStep(base.bracket)) >= 2) reasons.push('bracket');
    if (s.firstConv !== base.firstConv && (s.firstConv === null || base.firstConv === null || Math.abs(s.firstConv - base.firstConv) >= 3)) reasons.push('start');
    let flipTxt = '-';
    if (reasons.length) {
      const nOnBase = record(I, runPlan(I, a.plan)).M1,
        bOnNudged = record(In, runPlan(In, h.plan)).M1;
      const gapN = M1 - bOnNudged,
        gapB = h.R.plan.M1 - nOnBase;
      flipTxt = `**flip** (${reasons.join(', ')}); gap @nudged ${fmt(gapN)} (${((100 * gapN) / Math.abs(M1)).toFixed(3)}%), gap @base ${fmt(gapB)} (${((100 * gapB) / Math.abs(h.R.plan.M1)).toFixed(3)}%)`;
      flips.push({ h: h.id, name, reasons, gapN, gapB, plan: describePlan(a.plan), bracket: s.bracket });
    }
    say(`| ${name} | ${changed.join(', ') || '-'} | ${changed.length} / ${union.size} | ${s.bracket} | ${s.startKept ?? 'none'} | ${s.firstConv ?? '-'} | ${fmt(s.convReal)} | ${fmt(M1)} | ${flipTxt} |`);
  }
  say();
}
say(`Flips: ${flips.length}.`);
for (const f of flips) say(`- household ${f.h}, ${f.name}: ${f.reasons.join(', ')}; nudged plan ${f.plan} (bracket ${f.bracket}); gap @nudged ${fmt(f.gapN)}, gap @base ${fmt(f.gapB)}`);
say();
const t4s = (performance.now() - t4) / 1000;

// ---------- Penalties ----------
say('## Penalties: summed row.earlyPenalty (nominal) per strategy and household');
say();
say(`| strategy | ${HH.map((h) => 'HH ' + h.id).join(' | ')} |`);
say(`|---|${HH.map(() => '---:').join('|')}|`);
for (const s of STRATS) say(`| ${s} | ${HH.map((h) => fmt2(h.R[s].penalty)).join(' | ')} |`);
say();
for (const h of HH)
  for (const s of ['plan', 'planNoStart']) {
    const rows = h.R[s].sim.rows.filter((r) => r.earlyPenalty > 0);
    if (rows.length) say(`- HH ${h.id} ${s}: penalty years ${rows.map((r) => `${r.age} (${fmt2(r.earlyPenalty)}; trad drawn ${fmt(r.traditionalWithdrawn)}, Roth drawn ${fmt(r.rothWithdrawn)})`).join(', ')}`);
  }
say();

// ---------- Form 8962 sweep ----------
const t3 = performance.now();
say('## Test 3 sweep: FP acaNetCost vs Form 8962 (household of 2, tax year 2026, TX, gross premium 30,000)');
say();
const fctx = E.ctxOf(E.inputsOf({ stateTax: 'tx', acaEnabled: true, acaEnhanced: false, singlePerson: false, children: [] }));
const FPL2 = aca.fplForHousehold(fctx, 2, 0);
// 2026 applicable percentage table (Rev. Proc. 2025-25 section 3.01) in hundredths of a percent: [lo, hi, start, end]
const BANDS = [
  [0, 133, 210, 210],
  [133, 150, 314, 419],
  [150, 200, 419, 660],
  [200, 250, 660, 844],
  [250, 300, 844, 996],
  [300, 401, 996, 996],
];
const formNet = (magi, gross) => {
  const line5 = Math.floor((magi * 100) / FPL2);
  if (line5 > 400 || line5 < 100) return { line5, line7: null, l8a: null, net: gross };
  const b = BANDS.find(([lo, hi]) => line5 >= lo && line5 < hi);
  const bp = Math.round(b[2] + ((b[3] - b[2]) * (line5 - b[0])) / (b[1] - b[0]));
  const l8a = Math.round((magi * bp) / 10000);
  return { line5, line7: bp / 10000, l8a, net: Math.min(gross, l8a) };
};
let maxD = -1,
  maxAt = null,
  sumAbs = 0,
  n = 0,
  maxPos = { d: -Infinity },
  maxNeg = { d: Infinity };
const byBand = new Map();
for (let magi = 21150; magi <= 84600; magi += 50) {
  const fp = aca.acaNetCost(fctx, magi, 2, 30000, 0),
    f = formNet(magi, 30000),
    d = fp - f.net;
  n++;
  sumAbs += Math.abs(d);
  if (Math.abs(d) > maxD) (maxD = Math.abs(d)), (maxAt = { magi, fp, f, d });
  if (d > maxPos.d) maxPos = { d, magi };
  if (d < maxNeg.d) maxNeg = { d, magi };
  const band = BANDS.find(([lo, hi]) => f.line5 >= lo && f.line5 < hi);
  const key = band ? `${band[0]}-${band[1] === 401 ? 400 : band[1]}%` : 'other';
  const e = byBand.get(key) || { max: 0, at: null };
  if (Math.abs(d) > e.max) (e.max = Math.abs(d)), (e.at = magi);
  byBand.set(key, e);
}
say(`Poverty line for 2 (fplForHousehold, year 0): ${fmt2(FPL2)}. Points: ${n}. Mean |FP - Form|: ${fmt2(sumAbs / n)}.`);
say();
say(`Largest |FP - Form|: **$${fmt2(maxD)}** at MAGI ${maxAt.magi} (FP net ${fmt2(maxAt.fp)}; Form line 5 ${maxAt.f.line5}, line 7 ${maxAt.f.line7}, 8a ${maxAt.f.l8a}). FP above Form by at most ${fmt2(maxPos.d)} (MAGI ${maxPos.magi}); below by at most ${fmt2(-maxNeg.d)} (MAGI ${maxNeg.magi}).`);
say();
say('| band (line 5) | max abs diff | at MAGI |');
say('|---|---:|---:|');
for (const [k, e] of byBand) say(`| ${k} | ${fmt2(e.max)} | ${e.at} |`);
say();
for (const magi of [40000, 60000]) {
  const f = formNet(magi, 30000);
  say(`- MAGI ${magi}: Form line 5 ${f.line5}, line 7 ${f.line7}, 8a ${f.l8a}; FP ${fmt2(aca.acaNetCost(fctx, magi, 2, 30000, 0))}.`);
}
say();
const t3s = (performance.now() - t3) / 1000;

const total = (performance.now() - T0) / 1000;
say('## Run time');
say();
say(`Test 1 (incl. plans) ${t1s.toFixed(1)} s; test 2 ${t2s.toFixed(1)} s; test 4 nudges ${t4s.toFixed(1)} s (households ${NUDGE_HH.join(', ')}); Form sweep ${t3s.toFixed(1)} s; total ${total.toFixed(1)} s.`);
console.log(out.join('\n'));
if (checkFail) {
  console.error('cliff_plan_validation: the planNoStart check failed (see Test 1)');
  process.exit(1);
}
