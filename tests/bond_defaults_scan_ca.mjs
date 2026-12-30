// The Canada bond reserve defaults scan: 96 made-up Canadian households at each reserve shape, over every historical start year and Monte Carlo. Measurement only: not in `npm test`.
// Plain Node, no browser. Re-runs itself under `node --conditions=canada`.
//
//   node tests/bond_defaults_scan_ca.mjs [--jobs N] [--mc-paths N] [--only <name substring>] [--json OUT]
//
// The households follow the US scan's grid (tests/unit/helpers/draw-households.mjs): 3.5 / 4 / 4.5 / 5% drawn, renting or owning, retiring
// now / in 3 / in 5 years, single or a couple; Ontario; savings 60% RRSP, 20% TFSA, 20% non-registered. Two sets: 'draw' (the rate is the
// first retired year's draw; a single person has no CPP or OAS) and 'income' (everyone has them, the rate is the draw left once all are
// paid). Each household's savings are solved for its rate on the normal projection, without bonds. Both withdrawal timings.
// A key "<years>g<glide>t<trigger>c<cap>" pins every reserve setting, so it means the same whatever the defaults are.
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2),
  opt = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
if (!process.execArgv.includes('--conditions=canada')) {
  process.exit(spawnSync(process.execPath, ['--conditions=canada', ...process.argv.slice(1)], { stdio: 'inherit' }).status ?? 1);
}
const Real = Date,
  PIN = Real.UTC(2026, 5, 15, 12);
globalThis.Date = class extends Real {
  constructor(...a) {
    if (a.length) super(...a);
    else super(PIN);
  }
  static now() {
    return PIN;
  }
};
const src = (rel) => import(pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', rel)).href);
const JOBS = Number(opt('--jobs', 4)),
  PATHS = Number(opt('--mc-paths', 300)),
  ONLY = opt('--only', '');

const KEYS = ['0g0t0c0', '5g0t0c0', '2g0t0c0', '5g0t10c20', '4g0t10c20', '2g0t10c20'];
for (const g of [3, 5]) for (const y of [1, 2, 3, 4, 5]) KEYS.push(`${y}g${g}t10c20`);
const settingsOf = (key) => {
  const [, y, g, t, c] = key.match(/^(\d+)g(\d+)t(\d+)c(\d+)$/).map(Number);
  return { bondYears: y, bondGlideYears: g, bondDrawdownPct: t, bondCapPct: c, bondSizing: 'gross', bondStart: 'build', bondBuyStart: 'retire', bondBuyYears: 0 };
};

const specs = [];
for (const set of ['draw', 'income'])
  for (const rate of [0.035, 0.04, 0.045, 0.05])
    for (const housing of ['rent', 'own'])
      for (const wait of [0, 3, 5])
        for (const type of ['single', 'couple'])
          specs.push({ set, rate, housing, wait, type, name: `${set} ${(rate * 100).toFixed(1)}% ${housing} in ${wait} ${type}` });
const list = specs.map((g, i) => ({ g, i })).filter(({ g }) => g.name.includes(ONLY));

function templateOf(g) {
  const couple = g.type === 'couple',
    retire = couple ? 62 : 65,
    benefits = couple || g.set === 'income';
  return {
    singlePerson: !couple, province: 'on', tenure: g.housing, spending: couple ? 70000 : 45000,
    ageA: retire - g.wait, ageB: retire - g.wait, retireAgeA: retire, retireAgeB: retire, lifeExpectancyA: 95, lifeExpectancyB: 95,
    incomeA: 90000, incomeB: couple ? 60000 : 0, rrspPctA: 0, rrspPctB: 0, cash: 50000, cashReserve: 30000,
    propertyTax: 3500, homeInsurance: 1600, maintenance: 1700, rent: 2000,
    cppMonthlyA: benefits ? 1000 : 0, cppMonthlyB: couple ? 700 : 0, oasMonthlyA: benefits ? 742.31 : 0, oasMonthlyB: couple ? 742.31 : 0,
    cppStartAgeA: 65, cppStartAgeB: 65, oasStartAgeA: 65, oasStartAgeB: 65,
  };
}
const withSavings = (g, total) => {
  const n = g.type === 'couple' ? 2 : 1,
    r = (x) => Math.round(x / 1000) * 1000,
    half = (share, on) => (on ? r((share * total) / n) : 0);
  return { ...templateOf(g), rrspA: half(0.6, true), rrspB: half(0.6, n === 2), tfsaA: half(0.2, true), tfsaB: half(0.2, n === 2), taxable: r(0.2 * total) };
};

async function measure(indices) {
  const [{ normalizeState }, { newRunContext }, { simulateWith }, hist, { monteCarloSummaryWith }] = await Promise.all([
    src('canada/core/inputs/normalize-state.js'), src('shared/core/projection/run-context.js'), src('shared/core/projection/runs.js'),
    src('shared/core/analysis/history-rank.js'), src('shared/core/projection/simulate.js'),
  ]);
  const ctxOf = (inputs) => newRunContext({ inputs, taxYear: 2026 });
  const inputsOf = (g, total, key, timing) => normalizeState({ ...withSavings(g, total), ...settingsOf(key), withdrawalTiming: timing });
  const savingsOf = (r) => r.traditional + r.roth + r.taxable + r.cash;
  // The share of the savings at the start of a retired year that the year draws: the first one, or (income) the first with every benefit.
  const rateAt = (g, total) => {
    const rows = simulateWith(ctxOf(inputsOf(g, total, '0g0t0c0', 'end'))).rows,
      at = rows.findIndex((r) => !r.working && (g.set === 'draw' || r.age >= 66)),
      drawn = (r) => r.traditionalWithdrawn + r.rothWithdrawn + r.taxableWithdrawn + (r.cashWithdrawn || 0),
      start = at > 0 ? savingsOf(rows[at - 1]) : total + 50000;
    return drawn(rows[at]) / start;
  };
  const out = [];
  for (const i of indices) {
    const g = specs[i];
    let lo = 100000,
      hi = 8000000;
    while (hi - lo > 1000) {
      const mid = (lo + hi) / 2;
      if (rateAt(g, mid) > g.rate) lo = mid;
      else hi = mid;
    }
    const rec = { name: g.name, set: g.set, total: Math.round(hi), rate: rateAt(g, hi), keys: {} };
    for (const key of KEYS) {
      const k = (rec.keys[key] = {});
      for (const timing of ['mid', 'end']) {
        const inputs = inputsOf(g, hi, key, timing),
          gen = hist.historyOutcomeSteps(ctxOf(inputs), inputs, null);
        let r = gen.next();
        while (!r.done) r = gen.next();
        const s = hist.statsOf(r.value.outcomes, r.value.survived, r.value.failedYears);
        k[timing] = { failed: s.n - s.survived, n: s.n, failedYears: s.failedYears, worst10: s.worst10, median: s.median };
      }
      k.mc = 1 - monteCarloSummaryWith(ctxOf(inputsOf(g, hi, key, 'mid')), PATHS, 1000 + i).successRate;
    }
    out.push(rec);
  }
  return out;
}

if (args.includes('--worker')) {
  process.send(await measure(opt('--worker').split(',').map(Number)), () => process.exit(0));
} else {
  const parts = Array.from({ length: Math.min(JOBS, list.length) }, (_, j) => list.filter((_, k) => k % JOBS === j).map((x) => x.i));
  const recs = (await Promise.all(parts.map((p) => new Promise((ok, fail) => {
    const child = spawn(process.execPath, ['--conditions=canada', fileURLToPath(import.meta.url), '--worker', p.join(','), '--mc-paths', String(PATHS)], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    let got = null;
    child.on('message', (m) => (got = m));
    child.on('exit', () => (got ? ok(got) : fail(new Error('a worker stopped without a result'))));
  })))).flat();
  if (args.includes('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(recs));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  for (const set of ['draw', 'income']) {
    const rs = recs.filter((r) => r.set === set);
    if (!rs.length) continue;
    // A household's best worst-10% over the keys; one whose best is 0 has no share.
    const share = (key, t) => {
      const v = rs.map((r) => [r.keys[key][t].worst10, Math.max(...KEYS.map((k) => r.keys[k][t].worst10))]).filter(([, b]) => b > 0);
      return v.length ? (100 * sum(v.map(([a, b]) => a / b))) / v.length : NaN;
    };
    console.log(`\n${set}: ${rs.length} households, ${sum(rs.map((r) => r.keys[KEYS[0]].mid.n))} histories; failed / failed years / worst-10% share, 'mid' then 'end'; Monte Carlo failure; median against none`);
    for (const key of KEYS) {
      const of = (t) => `${sum(rs.map((r) => r.keys[key][t].failed))} / ${sum(rs.map((r) => r.keys[key][t].failedYears))} / ${share(key, t).toFixed(1)}`;
      const med = (k) => sum(rs.map((r) => r.keys[k].mid.median));
      const vs = rs.map((r) => Math.sign(r.keys[KEYS[0]].mid.failed - r.keys[key].mid.failed));
      console.log(`${key.padEnd(10)} ${of('mid').padEnd(22)} ${of('end').padEnd(22)} ${((100 * sum(rs.map((r) => r.keys[key].mc))) / rs.length).toFixed(2)}%  ${((100 * med(key)) / med(KEYS[0]) - 100).toFixed(1)}%  better ${vs.filter((x) => x > 0).length} worse ${vs.filter((x) => x < 0).length}`);
    }
  }
}
