// The planner's own answers against trying the choices one by one, on the planner's own engine (level C: an engine error does not show).
// Usage: node --conditions=canada best-choice.mjs room|retire|claim|plan|guardrails [first seed] [last seed + 1]   (TAX_YEAR=2026 or 2027, the default)
import { L, contextFor, household, run } from './random-plans.mjs';
const [what, N0, N1] = [process.argv[2], +(process.argv[3] || 0), +(process.argv[4] || 100)];
const { projectionVerdict } = await L('shared/core/analysis/projection-verdict.js'), { spendingVariant, drainSteps } = await L('shared/core/analysis/spending-room.js');
const { retireAnswerSteps } = await L('shared/core/analysis/goal-answers.js'), { retireShift } = await L('shared/core/analysis/moves.js');
const { claimSearchSteps } = await L('canada/core/optimizer/claim-search.js'), S = await L('canada/core/optimizer/plan-search.js');
const lasts = (i) => !run(i).depletedAge, note = [], count = { plans: 0, runs: 0 }, add = (k, n = 1) => { count[k] = (count[k] || 0) + n; };
const real = (i, a, b) => Math.round(S.planGain(i, a, b));
const why = (m, b) => (m.depletedAge !== b.depletedAge ? `runs out ${b.depletedAge} -> ${m.depletedAge}` : m.homeDrawAge !== b.homeDrawAge ? `home ${b.homeDrawAge} -> ${m.homeDrawAge}` : Math.abs(m.spend - b.spend) > 1 ? `spends +${Math.round(m.spend - b.spend)}` : 'estate');

const checks = {
  // The room to spare or the cut needed: every tenth of the way to it lasts, and more does not.
  room(i, s, tags) {
    i = { ...i, guardrailsEnabled: false };
    const v = projectionVerdict(i, contextFor);
    if (v.unfixable) { add('nothing lasts'); return; }
    add(v.depletedAge ? 'cut needed' : v.atCap ? 'at the cap' : 'room to spare');
    const from = v.depletedAge ? -Math.max(i.spending, 0) : 0, under = [], over = [];
    for (let k = 0; k <= 10; k++) under.push(from + Math.round(((v.room - from) * k) / 1000) * 100);
    const bad = under.filter((d) => d <= v.room && !lasts(spendingVariant(i, d)));
    if (!v.atCap) for (const x of [100, 200, 500, 1000, 2000, 4000, 8000, 15000, 30000]) if (v.room + x < 0 || !v.depletedAge) if (lasts(spendingVariant(i, v.room + x))) over.push(x);
    if (bad.length || over.length) note.push({ s, tags, spending: i.spending, room: v.room, shown: v.shown, failsUnder: bad, lastsOver: over });
  },
  // The earliest retirement: every shift of the ages, one by one, with the full verdict.
  retire(i, s, tags) {
    const base = projectionVerdict(i, contextFor), a = drainSteps(retireAnswerSteps(i, contextFor, base));
    if (a.empty) return false;
    const word = [];
    for (let k = a.lo; k <= a.hi; k++) word.push([k, projectionVerdict({ ...i, ...retireShift(i, k) }, contextFor).word]);
    const first = (ok) => { const x = word.find(([, w]) => ok(w)); return x ? x[0] : null; }, l = first((w) => w !== 'short'), c = first((w) => w === 'comfortable');
    if (l !== a.lastsFrom || c !== a.comfortableFrom) note.push({ s, tags, said: [a.lastsFrom, a.comfortableFrom], found: [l, c], words: word.map(([k, w]) => k + w[0]).join(' ') });
  },
  // The CPP and OAS start ages: every CPP age by every OAS age, for both partners at once.
  claim(i, s, tags) {
    const r = drainSteps(claimSearchSteps(i, contextFor));
    if (r.status !== 'ok') { add(r.status); return false; }
    let combos = [{}];
    for (const x of r.axes) for (const a of [x.cpp, x.oas]) if (a.fixed === null) combos = combos.flatMap((c) => a.ages.map((v) => ({ ...c, [a.key]: v })));
    if (combos.length > 5000) return false;
    const said = S.measureInputs(contextFor, { ...i, ...r.best.ages });
    let best = said, ages = null;
    for (const c of combos) { const m = S.measureInputs(contextFor, { ...i, ...c }); if (S.planBeats(m, best, r.now.spend)) [best, ages] = [m, c]; }
    add('runs', combos.length);
    if (ages) note.push({ s, tags, how: why(best, said), more: real(i, best, said), gainShown: Math.round(r.gain), said: r.best.ages, found: ages });
  },
  // The plan search: every single choice for the whole retirement, every one with a change at any age, then 400 random changes to the plan it found.
  plan(i, s, tags) {
    i = { ...i, drawPlan: null };
    const out = drainSteps(S.searchPlanSteps(i, contextFor, { deep: process.env.DEEP === '1' }));
    const first = i.singlePerson ? i.retireAgeA : Math.min(i.retireAgeA, i.ageA + i.retireAgeB - i.ageB), ages = [];
    for (let a = Math.max(i.ageA, Math.floor(first)); a <= out.now.sim.rows.at(-1).age; a++) ages.push(a);
    if (ages.length === 0) return false;
    const lines = ['none', 'zero', 'basic', 'age', 'b14', 'oas', 'b20', 'b26'], all = [];
    for (const order of i.smoothWithdrawals ? ['taxable'] : ['taxable', 'rrsp']) for (const line of lines) for (const melt of lines.filter((x) => x !== 'zero')) all.push({ order, line, melt });
    const floor = out.now.spend; // (guardrails: no less spending than today)
    let best = out.best, found = null;
    const M = (years) => S.measureInputs(contextFor, { ...i, drawPlan: { years } }), tryIt = (years, name) => { const m = M(years); add('runs'); if (S.planBeats(m, best, floor)) [best, found] = [m, name]; return m; };
    if (S.planBeats(out.now, out.best, floor)) note.push({ s, tags, worseThanNow: true });
    const whole = all.map((c) => ({ c, m: tryIt(Object.fromEntries(ages.map((a) => [a, c])), 'one choice') })).sort((x, y) => (S.planBeats(x.m, y.m, floor) ? -1 : S.planBeats(y.m, x.m, floor) ? 1 : 0)).slice(0, 8).map((x) => x.c);
    for (const at of ages.slice(1).filter((_, k) => k % 3 === 0)) for (const x of whole) for (const y of whole) if (x !== y) tryIt(Object.fromEntries(ages.map((a) => [a, a < at ? x : y])), 'two choices');
    let seed = s * 7919 + 13;
    const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % n; };
    let cur = { ...(out.years || Object.fromEntries(ages.map((a) => [a, {}]))) }, curM = out.best;
    for (let k = 0; k < 400; k++) {
      const from = rnd(ages.length), len = 1 + rnd(8), c = all[rnd(all.length)], years = { ...cur };
      for (const a of ages.slice(from, from + len)) years[a] = rnd(2) ? c : { ...years[a], melt: c.melt };
      const m = M(years); add('runs');
      if (S.planBeats(m, curM, floor)) [cur, curM] = [years, m];
    }
    if (S.planBeats(curM, best, floor)) [best, found] = [curM, 'random changes'];
    const total = real(i, out.best, { value: 0 });
    note.push({ s, tags, winner: out.winner, gain: Math.round(out.gain), found, how: found && why(best, out.best), more: found ? real(i, best, out.best) : 0, estate: total });
  },
  // Plans with guardrails: what the found plan gives up for what it gains (before V190 13 of 33 left a smaller estate).
  guardrails(i, s, tags) {
    if (!i.guardrailsEnabled) return false;
    const r = drainSteps(S.searchPlanSteps(i, contextFor)), estate = Math.round(r.gain), spend = Math.round(r.best.spend - r.now.spend);
    if (!S.planBeats(r.best, r.now, r.now.spend)) return;
    add('a plan offered');
    if (estate < -1) add('smaller estate');
    if (spend < -1) add('less spending');
    if (estate < -1 || spend < -1) note.push({ s, estateNow: real(i, r.now, { value: 0 }), estate, spendNow: Math.round(r.now.spend), spend, years: r.now.sim.rows.length, runsOut: [r.now.depletedAge, r.best.depletedAge], home: [r.now.homeDrawAge, r.best.homeDrawAge] });
  },
};
const clock = performance.now();
for (let s = N0; s < N1; s++) { const { inputs, tags } = household(s, { simple: !(s % 2 && (what === 'room' || what === 'retire')) }); if (checks[what](inputs, s, tags.join()) !== false) add('plans'); }

console.log(what, `seeds ${N0}-${N1 - 1}`, JSON.stringify(count), `noted ${note.length}, ${Math.round((performance.now() - clock) / 1000)} s`);
for (const x of note) console.log(JSON.stringify(x));
