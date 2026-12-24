// Plan for heirs, the re-check (US, docs/superpowers/plans/2026-12-24-heirs.md, Task 4): the automatic plan made with the box on against
// the one made with it off, both valued at the heirs' rate, on 160 random households. Not part of `npm test`.
//
//   node tests/heirs_scan.mjs --shard K/N [--guardrails] [--rates 0,12,22,24,32] > out.K     one JSON line per household
//   node tests/heirs_scan.mjs --sum out.0 out.1 ...                                          the table
// "Better" and "worse" are by over 0.1% of the end value, or a later / earlier run-out or first home draw. Dollars are today's.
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
const three = (l) => [0.5, 0.9, 1].map((p) => Math.round(at(l, p))).join(' / ');

function summary(files) {
  const rows = files.flatMap((f) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
  const earlier = (a, b) => late(a.dep) < late(b.dep) || late(a.home) < late(b.home);
  const ok = rows.filter((r) => !r.err);
  console.log(`${rows.length} households, ${rows.length - ok.length} errors`);
  for (const q of Object.keys(ok[0].q)) {
    let better = 0, worse = 0, early = 0, dollar = 0, used = 0, less = 0, more = 0, betterLess = 0;
    const gains = [], pcts = [], cuts = [];
    for (const r of ok) {
      const { on: b, off: a } = r.q[q],
        g = b.real - a.real,
        tol = 0.001 * Math.abs(a.real),
        s = b.spend / a.spend - 1,
        isEarlier = earlier(b, a),
        up = !isEarlier && (earlier(a, b) || g > tol);
      if (isEarlier) early++;
      else if (!up && g < -tol) worse++;
      if (!isEarlier && !earlier(a, b) && g < -1) dollar++;
      if (up) {
        better++;
        gains.push(g);
        pcts.push(a.real === 0 ? 0 : g / Math.abs(a.real));
        if (s < -0.001) {
          betterLess++;
          cuts.push(s);
        }
      }
      if (s < -0.001) less++;
      else if (s > 0.001) more++;
      if (b.used) used++;
    }
    const sum = (f) => ok.reduce((t, r) => t + f(r.q[q]), 0);
    console.log(`${q}%: better ${better}, worse ${worse}, earlier ${early}, lower by over $1 ${dollar}; check stepped in ${used}; typical gain $${Math.round(at(gains, 0.5))} (${(at(pcts, 0.5) * 100).toFixed(2)}%), most ${(at(pcts, 1) * 100).toFixed(1)}%`);
    console.log(`    spends less ${less} / more ${more}; of the better, less ${betterLess} (typical ${(at(cuts, 0.5) * 100).toFixed(1)}%); converted $${(sum((x) => x.on.conv) / 1e6).toFixed(1)}M against $${(sum((x) => x.off.conv) / 1e6).toFixed(1)}M`);
  }
  for (const [name, set] of [['all', ok], ['not converting', ok.filter((r) => !r.conv)]])
    console.log(`planning ms, ${name}: off ${three(set.map((r) => r.tOff))}, on ${three(set.flatMap((r) => Object.values(r.q).map((x) => x.t)))} (median / 90th percentile / most)`);
  console.log(`not converting, the light pass alone: ${three(ok.filter((r) => !r.conv).map((r) => r.tLight))}`);
}

async function scan() {
  ensureUsConditions();
  const E = await loadEngine();
  const { normalizeState } = await E.src('us/ui/inputs/normalize-state.js');
  const [K, N] = opt('--shard', '0/1').split('/').map(Number),
    RATES = opt('--rates', '0,12,22,24,32').split(',').map(Number),
    G = args.includes('--guardrails');
  const timed = (f) => {
    const t = performance.now(),
      v = f();
    return [v, performance.now() - t];
  };
  for (let i = K; i < 160; i += N) {
    const seed = 300000 + i;
    try {
      // the shipped bond defaults: normalizeState itself, not inputsOf, which pins the ones before Step 6
      const I = normalizeState({ ...household(seed).p, guardrailsEnabled: G }),
        rec = { seed, conv: I.rothConvEnabled, q: {} };
      E.autoPlan(I); // warm what both sides share
      const [off, tOff] = timed(() => E.autoPlan(I).plan);
      rec.tOff = tOff;
      rec.tLight = timed(() => E.autoPlan(I, { search: false }))[1];
      for (const q of RATES) {
        const H = { ...I, heirsEnabled: true, heirsTaxPct: q };
        const m = (plan) => {
          const sim = E.run(E.ctxOf(H, { planMode: 'apply', plan })),
            x = E.measure(H, sim),
            real = (f) => sim.rows.reduce((t, r) => t + (r[f] || 0) / Math.pow(1 + I.inflation / 100, r.year), 0);
          return { real: x.real, dep: x.depletedAge, home: x.homeDrawAge, cost: x.cost, spend: real('baseSpend'), conv: real('conversionAmount') };
        };
        const [on, t] = timed(() => E.autoPlan(H));
        rec.q[q] = { on: { ...m(on.plan), used: !!on.report.heirsCheck }, off: m(off), t };
      }
      console.log(JSON.stringify(rec));
    } catch (e) {
      console.log(JSON.stringify({ seed, err: String(e.stack).slice(0, 300) }));
    }
  }
}

if (args[0] === '--sum') summary(args.slice(1));
else await scan();
