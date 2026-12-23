// Withdrawal-order on vs off. usage: node --conditions=us wo.mjs <kind rand|grid|def> <K> <N> <count> <outfile> [pre6]
import fs from 'node:fs';
import { loadEngine } from '/home/user/Fire-Planner/tests/helpers/engine-node.mjs';
import { household } from '../review2/lib.mjs';
import { scanHouseholds } from '/home/user/Fire-Planner/tests/unit/helpers/scan-grid.mjs';
const [kind, K0, N0, C0, out, pre6] = process.argv.slice(2);
const K = +K0, N = +N0, C = +C0;
const E = await loadEngine();
const { normalizeState } = await E.src('us/ui/inputs/normalize-state.js');
const HR = await E.src('us/core/optimizer/history-rank.js');
const norm = pre6 === 'pre6' ? E.inputsOf : normalizeState;
export function patchOf(seed) {
  const h = household(seed), p = h.p, tags = h.tags.slice();
  if ('withdrawalMixEnabled' in p) throw new Error('generator sets the field');
  p.guardrailsEnabled = seed % 2 === 0;
  p.acaEnabled = seed % 3 !== 0;
  if (seed % 5 === 4) { const d = 8; p.ageA += d; p.ageB += d; p.retireAgeA = p.ageA; p.retireAgeB = p.ageB; p.rothConvStartAge = p.ageA; p.rothConvEndAge = Math.max(p.rothConvEndAge, p.ageA + 5); p.ssStartAgeA = Math.max(p.ssStartAgeA, Math.min(70, p.ageA)); p.ssStartAgeB = Math.max(p.ssStartAgeB, Math.min(70, p.ageB));
    for (const s of p.incomeSources) { s.startAge += d; s.endAge = Math.max(s.endAge, s.startAge); } for (const o of p.oneTimeIncome) o.age += d; if (p.survivorEnabled) p.survivorDeathAge += d; if (p.marryLater) p.marriageAgeA += d; if (p.lumpExpenses) p.lumpExpenses[0].age += d; if (p.pensionStartAgeA) p.pensionStartAgeA = Math.max(p.pensionStartAgeA, 55); tags.push('old'); }
  return { p, tags };
}
let items = [];
if (kind === 'rand') for (let i = 0; i < C; i++) { const seed = 1000 + K + i * N; const h = patchOf(seed); items.push({ id: seed, name: h.tags.join(','), p: h.p }); }
else if (kind === 'grid') { const g = scanHouseholds(); for (let i = K; i < g.length && items.length < C; i += N) items.push({ id: i, name: g[i].name, p: g[i].patch }); }
else if (kind === 'def') { const v = [['default', {}], ['default+aca', { acaEnabled: true }], ['default+conv', { rothConvEnabled: true }], ['default+aca+conv', { acaEnabled: true, rothConvEnabled: true }], ['default+guard', { guardrailsEnabled: true }], ['default+conv+guard', { rothConvEnabled: true, guardrailsEnabled: true }], ['default single', { singlePerson: true }], ['default single+conv', { singlePerson: true, rothConvEnabled: true }]]; items = v.map(([name, p], i) => ({ id: i, name, p })); }
const late = (a) => a ?? null;
const hist = (I, plan) => { const g = HR.historyOutcomeSteps(E.ctxOf(I), I, plan); let r; while (!(r = g.next()).done); const { outcomes, survived, failedYears } = r.value; const s = HR.statsOf(outcomes, survived, failedYears); const mean = outcomes.reduce((a, b) => a + b, 0) / (outcomes.length || 1); return { ...s, mean, min: Math.min(...outcomes), outcomes }; };
const fd = fs.openSync(out, 'w');
for (const it of items) {
  try {
    const I = { off: norm({ ...it.p, withdrawalMixEnabled: false }), on: norm({ ...it.p, withdrawalMixEnabled: true }) };
    const r = {}, order = it.id % 2 ? ['on', 'off'] : ['off', 'on'];
    for (const m of order) { const t = performance.now(); const { plan, report } = E.autoPlan(I[m]); const dt = performance.now() - t; const sim = E.run(E.ctxOf(I[m], plan ? { planMode: 'apply', plan } : {})); const ms = E.measure(I[m], sim);
      r[m] = { plan, dt, real: ms.real, value: ms.value, cost: ms.cost, dep: late(sim.depletedAge), home: late(sim.homeDrawAge), est: { T: sim.estate.traditional, R: sim.estate.roth, X: sim.estate.taxable, C: sim.estate.cash }, track: report && report.leverTrack || null, rows: JSON.stringify(sim.rows) }; }
    const strip = (p) => p && JSON.stringify({ ...p, levers: null });
    const same = r.off.rows === r.on.rows;
    const rec = { id: it.id, name: it.name, single: !!I.off.singlePerson, conv: !!I.off.rothConvEnabled, guard: !!I.off.guardrailsEnabled, aca: !!I.off.acaEnabled, smooth: !!I.off.smoothWithdrawals, st: I.off.stateTax, ageA: I.off.ageA, same, samePlan: strip(r.off.plan) === strip(r.on.plan) };
    for (const m of ['off', 'on']) { const x = r[m], p = x.plan; rec[m] = { dt: Math.round(x.dt), real: x.real, value: x.value, cost: x.cost, dep: x.dep, home: x.home, est: x.est, bracket: p && p.bracket, nOrd: p && p.orders ? Object.keys(p.orders).length : 0, ordKinds: p && p.orders ? [...new Set(Object.values(p.orders))].join('/') : '', ordAges: p && p.orders ? Object.keys(p.orders).join(' ') : '', nSpl: p && p.splits ? Object.keys(p.splits).length : 0, nInt: p && p.intents ? Object.keys(p.intents).length : 0, nConv: p && p.conv ? Object.keys(p.conv).length : 0, track: x.track }; }
    if (!same) for (const m of ['off', 'on']) { const h = hist(I[m], r[m].plan); rec[m].h = { survived: h.survived, n: h.n, failedYears: h.failedYears, worst10: h.worst10, median: h.median, mean: h.mean, min: h.min }; rec[m].ho = h.outcomes.map(Math.round); }
    if (!same) { let w = 0, l = 0; rec.on.ho.forEach((v, i) => { if (v > rec.off.ho[i] + 1) w++; else if (v < rec.off.ho[i] - 1) l++; }); rec.pathsUp = w; rec.pathsDown = l; delete rec.on.ho; delete rec.off.ho; }
    fs.writeSync(fd, JSON.stringify(rec) + '\n');
  } catch (e) { fs.writeSync(fd, JSON.stringify({ id: it.id, name: it.name, error: String(e && e.stack || e).slice(0, 400) }) + '\n'); }
}
