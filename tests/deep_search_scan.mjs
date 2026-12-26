// Search deeper, the measured gates (US, docs/superpowers/plans/2026-12-24-deep-search.md, Task 3): the deeper search against Optimize's
// plan on 160 random households. Not part of `npm test`.
//
//   node tests/deep_search_scan.mjs --shard K/N [--guardrails] [--rates now,24,12] > out.K     one JSON line per household and rate
//   node tests/deep_search_scan.mjs --sum out.0 out.1 ...                                      the table
// Rate 'now' is today's pricing (the heirs' rate box off), a number the heirs' rate. The households have the shipped bond defaults and
// Quick start ages. Dollars are today's. Every figure of an offered plan is measured here again, by its own runs.
import fs from 'node:fs';
import { ensureUsConditions, loadEngine } from './helpers/engine-node.mjs';
import { household } from './helpers/random-households.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const late = (a) => (a === null || a === undefined ? Infinity : a);
const at = (l, q) => (l.length ? l.slice().sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(q * l.length))] : 0);
const share = (a, b) => (a === 0 ? 0 : (b - a) / Math.abs(a));
const pc = (x) => (x * 100).toFixed(2) + '%';

function summary(files) {
  const all = files.flatMap((f) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
  for (const r of all) if (r.err) console.log('error', r.seed, r.rate, r.err);
  for (const rate of [...new Set(all.map((r) => r.rate))]) {
    const rows = all.filter((r) => r.rate === rate && !r.err),
      off = rows.filter((r) => r.outcome === 'better'),
      n = (l, f) => l.filter(f).length,
      gains = off.filter((r) => late(r.deep.dep) === late(r.opt.dep) && late(r.deep.home) === late(r.opt.home)).map((r) => share(r.opt.real, r.deep.real)),
      costs = off.map((r) => r.deep.cost - r.opt.cost);
    console.log(`\n${rate === 'now' ? "today's pricing" : `heirs' rate ${rate}%`}, ${rows.length} households`);
    console.log(`  the polish is better in ${off.length + n(rows, (r) => r.outcome === 'history')}; OFFERED (passes the history check) ${off.length}`);
    console.log(`  offered gain over Optimize: typical ${pc(at(gains, 0.5))}, 90th percentile ${pc(at(gains, 0.9))}, most ${pc(at(gains, 1))}; by over 0.5% ${n(gains, (g) => g > 0.005)}; later run-out or home draw ${off.length - gains.length}`);
    console.log(`  GATE offered but runs out or draws on the home earlier ${n(off, (r) => late(r.deep.dep) < late(r.opt.dep) || late(r.deep.home) < late(r.opt.home))}; GATE offered but spends less ${n(off, (r) => r.deep.spend < r.opt.spend)}; spends more ${n(off, (r) => r.deep.spend > r.opt.spend * 1.001)}`);
    console.log(`  offered plans naming a year they don't follow (Optimize's own misses aside) ${n(off, (r) => r.miss > 0)}; not valid to save ${n(off, (r) => !r.valid)}; gain figure wrong ${n(off, (r) => !(Math.abs(r.gain - (r.deep.real - r.today.real)) <= 1))}`);
    console.log(`  offered lifetime tax + healthcare against Optimize: typical ${Math.round(at(costs, 0.5))}, higher in ${n(costs, (c) => c > 1)}, lower in ${n(costs, (c) => c < -1)}`);
    const hist = (k) => off.map((r) => share(r.history.opt[k], r.history.deep[k]));
    for (const k of ['median', 'worst10']) console.log(`  offered, history ${k}: up by over 0.1% ${n(hist(k), (x) => x > 0.001)}, down by over 0.1% ${n(hist(k), (x) => x < -0.001)}, typical ${pc(at(hist(k), 0.5))}`);
    const three = (f) => [0.5, 0.9, 1].map((q) => at(rows.map(f), q));
    console.log(`  runs ${three((r) => r.runs).join(' / ')}; run budget hit ${n(rows, (r) => r.budgetHit)}; four passes used ${n(rows, (r) => r.passes === 4)} (median / 90th percentile / most)`);
    for (const [name, f] of [['Optimize', (r) => r.ms[0]], ['polish', (r) => r.ms[1]], ['history check', (r) => r.ms[2]], ['all', (r) => r.ms[0] + r.ms[1] + r.ms[2]]]) console.log(`  seconds, ${name}: ${three(f).map((x) => (x / 1000).toFixed(1)).join(' / ')}`);
  }
}

async function scan() {
  ensureUsConditions();
  const E = await loadEngine();
  const { normalizeState } = await E.src('us/ui/inputs/normalize-state.js'),
    { deepSearchSteps } = await E.src('us/core/optimizer/deep-search.js'),
    { lifetimeSpending } = await E.src('shared/core/analysis/spend-floor.js'),
    { isValidStoredPlan } = await E.src('us/core/cliff-plan/plan-shape.js');
  const [K, N] = opt('--shard', '0/1').split('/').map(Number),
    RATES = opt('--rates', 'now,24,12').split(','),
    G = args.includes('--guardrails');
  for (let i = K; i < 160; i += N) {
    const seed = 300000 + i;
    for (const rate of RATES) {
      try {
        // the shipped bond defaults: normalizeState itself, not inputsOf, which pins the ones before Step 6
        const I = normalizeState({ ...household(seed).p, guardrailsEnabled: G, ...(rate === 'now' ? {} : { heirsEnabled: true, heirsTaxPct: Number(rate) }) });
        const runOf = (plan) => {
          const sim = E.run(E.ctxOf(I, { planMode: 'apply', plan })),
            x = E.measure(I, sim);
          return { sim, fig: { real: x.real, dep: x.depletedAge, home: x.homeDrawAge, cost: x.cost, spend: lifetimeSpending(I, sim) } };
        };
        const ms = [0, 0, 0];
        let phase = 0,
          t = performance.now(),
          first = null;
        const lap = () => {
          const now = performance.now();
          ms[phase] += now - t;
          t = now;
        };
        const gen = deepSearchSteps(E.ctxOf(I));
        let x = gen.next();
        for (; !x.done; x = gen.next()) {
          const v = x.value;
          if (v.phase === 'history' && phase === 1) phase = 2;
          lap();
          if (v.kind === 'optimized') {
            phase = 1;
            first = v.result;
          }
        }
        lap();
        const r = x.value,
          rec = { seed, rate, conv: I.rothConvEnabled, outcome: r.deep.outcome, runs: r.deep.runs, passes: r.deep.passes, budgetHit: r.deep.budgetHit, history: r.deep.history, ms: ms.map(Math.round), opt: runOf(first.plan).fig };
        if (r.deep.outcome === 'better') {
          const { sim, fig } = runOf(r.plan),
            byAge = new Map(sim.rows.map((w) => [w.age, w])),
            before = new Map(runOf(first.plan).sim.rows.map((w) => [w.age, w])),
            eq = (a, b) => JSON.stringify(a) === JSON.stringify(b),
            p = r.plan;
          let miss = 0;
          for (const a in p.intents) if (!byAge.get(+a)?.cliffChoice && !(eq(first.plan.intents[a], p.intents[a]) && !before.get(+a)?.cliffChoice)) miss++;
          for (const a in p.orders) if (byAge.get(+a)?.drawOrder !== p.orders[a]) miss++;
          for (const a in p.splits) if (byAge.get(+a)?.drawSplit !== p.splits[a]) miss++;
          for (const a in p.conv) if (/not reachable/.test(byAge.get(+a)?.convChoice || '') && !(eq((first.plan.conv || {})[a], p.conv[a]) && /not reachable/.test(before.get(+a)?.convChoice || ''))) miss++;
          Object.assign(rec, {
            deep: fig, miss, gain: r.gain, today: runOf(r.current && r.current.inUse ? r.current.plan : r.base.plan).fig,
            valid: isValidStoredPlan({ v: 1, plan: p, objective: 'endValue', mult: r.mult, madeFor: 'x', taxYear: 2026, summary: { gain: r.gain, success: { hist: [null, null], mc: [null, null] } } }),
          });
        }
        console.log(JSON.stringify(rec));
      } catch (e) {
        console.log(JSON.stringify({ seed, rate, err: String(e.stack).slice(0, 300) }));
      }
    }
  }
}

if (args[0] === '--sum') summary(args.slice(1));
else await scan();
