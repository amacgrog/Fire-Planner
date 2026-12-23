// The ACA settlement's re-check (US, docs/superpowers/plans/2026-12-23-aca-settlement.md, Task 3): the engine without the
// under-the-line try (ctx.test.acaRetryMode 'off') against the engine with it, in one process. Not part of `npm test`.
//
//   node tests/aca_settlement_scan.mjs --part plain|plans|inputs|paths|reach [--shard K/N] [--state xx]
//     plain   the 768 grid households' plan-free runs (also 'dry', which must equal 'off')
//     plans   the 768 grid households' automatic plans, applied; a plan down by over 0.1% also shows the old plan on the new engine
//     inputs  the four validation households under 11 input sets: the plans, and the first year's conversion before and after
//     paths   history (success, worst-10% end value) and Monte Carlo (success), planned, for the four and a grid sample
//     reach   what the try does not cover: the guard off (the try forced on there), and two-return years near a line (an upper bound)
// Values are after-tax end values in today's dollars. A depletion or home-draw age that comes earlier is marked EARLIER.
import { createRequire } from 'node:module';
import { ensureUsConditions, loadEngine } from './helpers/engine-node.mjs';
import { GAP_CASES, legacyToAccounts, scanHouseholds } from './unit/helpers/scan-grid.mjs';
ensureUsConditions();
const { PRE_STEP6_BOND } = createRequire(import.meta.url)('./helpers/pre-step6-bond.js');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const PART = opt('--part', 'plain'), [K, N] = opt('--shard', '0/1').split('/').map(Number), STATE = opt('--state', null);
const OFF = await loadEngine({ acaRetryMode: 'off' }), ON = await loadEngine();

const late = (a) => (a === null || a === undefined ? Infinity : a);
const money = (v) => Math.round(v).toLocaleString('en-US');
const pctOf = (a, b) => (a === 0 ? (b === 0 ? 0 : Infinity) : (b / a - 1) * 100);
const show = (p) => (p >= 0 ? '+' : '') + p.toFixed(3) + '%';
const mine = (list) => list.filter((_, i) => i % N === K);
const applied = (E, I, plan) => { const sim = E.run(E.ctxOf(I, plan ? { planMode: 'apply', plan } : {})); return { sim, ...E.measure(I, sim) }; };
const ages = (a, b) => (late(b.depletedAge) < late(a.depletedAge) || late(b.homeDrawAge) < late(a.homeDrawAge) ? 'EARLIER' : late(b.depletedAge) > late(a.depletedAge) || late(b.homeDrawAge) > late(a.homeDrawAge) ? 'later' : '');
function table() {
  const rows = [];
  let n = 0;
  return {
    add(name, a, b, note = '') { n++; const p = pctOf(a.real, b.real), g = ages(a, b); if (p !== 0 || g) rows.push({ name, p, g, note, a, b }); },
    print(what) {
      const up = rows.filter((r) => r.p > 0).length, down = rows.filter((r) => r.p < 0).length;
      for (const r of rows.sort((x, y) => x.p - y.p)) console.log(`  ${show(r.p)} ${money(r.a.real)} -> ${money(r.b.real)} ${r.g ? `${r.g} [${r.a.depletedAge}/${r.a.homeDrawAge} -> ${r.b.depletedAge}/${r.b.homeDrawAge}]` : ''} ${r.name} ${r.note}`);
      console.log(`${what}: ${n} compared, ${rows.length} moved (${up} up, ${down} down), earlier ${rows.filter((r) => r.g === 'EARLIER').length}, later ${rows.filter((r) => r.g === 'later').length}`);
    },
  };
}
const life = (g) => g.patch(90, 90);
const HH4 = { singlePerson: false, ageA: 57, ageB: 57, retireAgeA: 57, retireAgeB: 57, acaEnabled: true, stateTax: 'ma', spending: 80000, taxable: 300000 };
const FOUR = [GAP_CASES[0], GAP_CASES[2], GAP_CASES[1]].map((g) => [g.name, life(g)]).concat([['couple 57 (MA)', { ...PRE_STEP6_BOND, ...HH4, lifeExpectancyA: 90, lifeExpectancyB: 90,
  rothConvEnabled: true, rothConvStartAge: 57, rothConvEndAge: 74, ...legacyToAccounts({ traditional: 1400000, roth: 100000 }, HH4), withdrawalTiming: 'end', bondYears: 5 }]]).map(([n, p]) => [n, { ...p, acaEnhanced: false }]);
const SETS = [['as entered', (I) => I]];
for (const [k, f] of [['spending', 0.05], ['taxable', 0.1]]) for (const s of [-1, 1]) SETS.push([`${k} ${s > 0 ? '+' : '-'}${f * 100}%`, (I) => ({ ...I, [k]: I[k] * (1 + s * f) })]);
for (const k of ['returnRate', 'bondReturn', 'inflation']) for (const s of [-0.5, 0.5]) SETS.push([`${k} ${s > 0 ? '+' : ''}${s}`, (I) => ({ ...I, [k]: I[k] + s })]);
const self = { ...FOUR[0][1], incomeSources: [{ amount: 12000, startAge: 55, endAge: 64, followGrowth: false, growth: 0, owner: 'A', kind: 'self', contribute: false,
  deferralType: 'traditional', deferralPct: 0, matchPct: 0, afterTaxPct: 0, personalPct: 0, profitSharingPct: 0, healthPremium: 0 }] };
const EXTRA = [['self-employed single (TX)', self], ['order lever single (TX)', { ...FOUR[0][1], withdrawalMixEnabled: true }]];
const grid = () => scanHouseholds().map((h) => [h.name, STATE ? { ...h.patch, stateTax: STATE } : h.patch]);

if (PART === 'plain') {
  const DRY = await loadEngine({ acaRetryMode: 'dry' }), t = table();
  let dryDiff = 0;
  for (const [name, patch] of mine([...grid(), ...FOUR, ...EXTRA])) {
    const I = OFF.inputsOf(patch), a = applied(OFF, I, null), b = applied(ON, I, null), d = applied(DRY, I, null);
    if (JSON.stringify(a.sim.rows) !== JSON.stringify(d.sim.rows)) dryDiff++;
    t.add(name, a, b);
  }
  t.print('plain runs');
  console.log(`dry differs from off: ${dryDiff}`);
}
const planPair = (I) => {
  const po = OFF.autoPlan(I).plan, pn = ON.autoPlan(I).plan, a = applied(OFF, I, po), b = applied(ON, I, pn), p = pctOf(a.real, b.real);
  let note = '';
  if (p < -0.1) {
    const x = applied(ON, I, po), q = pctOf(a.real, x.real);
    note = `| old plan, new engine: ${show(q)} (${q >= -0.1 ? 'search miss' : 'the rule'})`;
  }
  return { a, b, note };
};
if (PART === 'plans') {
  const t = table();
  for (const [name, patch] of mine([...grid(), ...EXTRA])) { const I = OFF.inputsOf(patch), r = planPair(I); t.add(name, r.a, r.b, r.note); }
  t.print('plans');
}
if (PART === 'inputs') {
  const t = table();
  for (const [name, patch] of mine(FOUR)) {
    const conv = [[], []];
    for (const [set, f] of SETS) {
      const I = f(OFF.inputsOf(patch)), r = planPair(I);
      t.add(`${name}, ${set}`, r.a, r.b, r.note);
      conv[0].push(r.a.sim.rows[0].conversionAmount); conv[1].push(r.b.sim.rows[0].conversionAmount);
    }
    console.log(`${name}: first-year conversion across the ${SETS.length} input sets\n    before ${conv[0].map(money).join(' | ')}\n    after  ${conv[1].map(money).join(' | ')}`);
  }
  t.print('plans under 11 input sets');
}
if (PART === 'paths') {
  const sample = grid().filter((_, i) => i % 48 === 1);
  for (const [name, patch] of mine([...FOUR, ...EXTRA, ...sample])) {
    const I = OFF.inputsOf(patch), out = [];
    for (const E of [OFF, ON]) {
      const plan = E.autoPlan(I).plan, ctx = E.ctxOf(I, plan ? { planMode: 'apply', plan } : {}), cyc = E.historical(ctx), mc = E.monteCarlo(ctx, 500);
      out.push({ cyc, mc });
    }
    const stat = ({ cyc, mc }) => {
      const list = cyc.cycles || cyc, ok = list.filter((r) => (r.depletedAge ?? null) === null).length;
      const ends = list.map((r) => { const l = r.rows[r.rows.length - 1]; return l.total / (l.cumFactor || 1); }).sort((x, y) => x - y);
      return { ok: `${ok}/${list.length}`, okN: ok, low: ends[Math.floor(ends.length * 0.1)], mc: mc.successRate ?? mc.success ?? NaN };
    };
    const a = stat(out[0]), b = stat(out[1]);
    console.log(`${b.okN < a.okN ? 'WORSE ' : ''}${name}: history ${a.ok} -> ${b.ok}, worst-10% end ${money(a.low)} -> ${money(b.low)}, Monte Carlo ${a.mc} -> ${b.mc}`);
  }
}
if (PART === 'reach') {
  const G = await loadEngine({ patches: [['us/core/projection/run-projection.js', 'acaRetryOn = !acaBrake && !probeOff', 'acaRetryOn = !probeOff']] }), t = table();
  let years = 0, near = 0, homes = 0;
  const { fplForHousehold } = await ON.src('us/core/healthcare/aca.js');
  for (const h of mine(scanHouseholds())) {
    const I = ON.inputsOf(h.patch);
    if (h.g.filing === 'single-couple') {
      const plan = ON.autoPlan(I).plan, ctx = ON.ctxOf(I, plan ? { planMode: 'apply', plan } : {}), rows = ON.run(ctx).rows;
      let hit = 0;
      for (let i = 0; i < rows.length && rows[i].age < 65; i++) {
        years++;
        const line = fplForHousehold(ctx, 1, i) * 4, m = [rows[i].magiA, rows[i].magiB];
        if (!(rows[i].conversionAmount > 0) && m.some((x) => x > line && x - line < rows[i].healthcare / 2)) hit++;
      }
      near += hit;
      if (hit) homes++;
    } else {
      const off = { ...I, cliffGuardEnabled: false };
      t.add(h.name, applied(ON, off, null), applied(G, off, null));
    }
  }
  t.print('guard off, the try forced on (plan-free runs)');
  console.log(`two returns: ${near} of ${years} marketplace years converting nothing sit over a return's line by less than half the premium (${homes} households)`);
}
