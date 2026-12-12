// The history draw scan (bond reserve Step 1): the 48 measuring households (tests/unit/helpers/draw-households.mjs) through the history search with the bond settings on, under both rankings. Measurement only: not in `npm test`.
// Plain Node (tests/helpers/engine-node.mjs), no browser. Re-runs itself under `node --conditions=us`.
//
//   node tests/history_draw_scan.mjs [--only <name substring>] [--jobs N] [--rankings histSurvive,histWorst] [--json OUT] [--at BASE.json]
//   node tests/history_draw_scan.mjs --calibrate [--jobs N] [--only <substring>]   (prints the balances literals for the helper)
//   node tests/history_draw_scan.mjs --compare BASE.json HEAD.json                 (households whose winner differs)
//
// It imports only modules that exist on the commit before the failed-years key (history-search.js, history-rank.js), so the same
// file runs on that base commit: a stats object without `failedYears` prints `-`.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ensureUsConditions } from './helpers/engine-node.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const JSON_OUT = opt('--json', null),
  ONLY = opt('--only', null),
  AT = opt('--at', null),
  JOBS = Number(opt('--jobs', 4)),
  RANKINGS = opt('--rankings', 'histSurvive,histWorst').split(','),
  ONE = opt('--one', null),
  CAL = args.includes('--calibrate'),
  COMPARE = args.includes('--compare');
const self = fileURLToPath(import.meta.url);
const f2 = (v) => (v === undefined || v === null ? '-' : String(v));
const money = (v) => (v === undefined || v === null ? '-' : Math.round(v).toLocaleString('en-US'));
const sn = (s) => (s ? `${s.survived}/${s.n}` : '-');
const winLine = (r) => `${r.name} | ${r.ranking} | bond ${r.settings.bondYears}y trad ${r.settings.bondTradPct}% bridge ${r.settings.bridgeBondYears}y conv ${r.settings.rothConvEnabled ? 'on' : 'off'}`;

if (COMPARE) {
  const [a, b] = [args[args.indexOf('--compare') + 1], args[args.indexOf('--compare') + 2]].map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
  const key = (r) => `${r.name}|${r.ranking}`;
  const baseBy = new Map(a.lines.map((r) => [key(r), r]));
  const sets = (r) => `bond ${r.settings.bondYears}y trad ${r.settings.bondTradPct}% bridge ${r.settings.bridgeBondYears}y conv ${r.settings.rothConvEnabled ? 'on' : 'off'}`;
  const st = (r) => `survived ${sn(r.win)} failedYears ${f2(r.win.failedYears)} worst10 ${money(r.win.worst10)} median ${money(r.win.median)}`;
  let diff = 0;
  for (const h of b.lines) {
    const base = baseBy.get(key(h));
    if (!base || !base.win || !h.win) continue;
    if (sets(base) === sets(h)) continue;
    diff++;
    console.log(`${h.name} [${h.ranking}]\n  base: ${sets(base)}; ${st(base)}\n  head: ${sets(h)}; ${st(h)}`);
    if (h.atBase) console.log(`  base winner's settings, ranked on head: survived ${sn(h.atBase)} failedYears ${f2(h.atBase.failedYears)} worst10 ${money(h.atBase.worst10)} median ${money(h.atBase.median)}`);
  }
  const common = b.lines.filter((h) => baseBy.has(key(h))).length;
  console.log(`\n${diff} of ${common} common lines have a different winner (${a.lines.length} in base, ${b.lines.length} in head)`);
  process.exit(0);
}

ensureUsConditions();
const { loadEngine } = await import('./helpers/engine-node.mjs');
const H = await import('./unit/helpers/draw-households.mjs');
const eng = await loadEngine();
const root = path.resolve(path.dirname(self), '..');
const imp = (rel) => import(pathToFileURL(path.join(root, 'src', rel)).href);
const { historySearchSteps } = await imp('us/core/optimizer/history-search.js');
const { historyOutcomeSteps, statsOf } = await imp('us/core/optimizer/history-rank.js');

const drain = (gen) => {
  let r;
  while (!(r = gen.next()).done);
  return r.value;
};
const specs = H.drawSpecs();
const picked = specs.map((s, i) => [s, i]).filter(([s]) => !ONLY || s.name.includes(ONLY));

// --- calibration -------------------------------------------------------------------------------------------------------------
const startSum = (i) => i.taxable + i.cash + i.tradIraA + i.tradIraB + i.trad401kA + i.trad401kB + i.rothIraA + i.rothIraB + i.roth401kA + i.roth401kB;
function measureRate(g, b) {
  const inputs = eng.inputsOf(H.patchWith(g, b)),
    rows = eng.run(eng.ctxOf(inputs)).rows,
    k = inputs.retireAgeA - inputs.ageA,
    P = (j) => (j === 0 ? startSum(inputs) : rows[j - 1].investable);
  const rate = rows[k].expenses / P(k);
  // The first year all Social Security is paid: the couple's start age 67, the single person's first retired year.
  const j = g.type === 'couple' ? 67 - inputs.ageA : k;
  const netRate = g.type === 'couple' && !(rows[j].ss > 0) ? NaN : (rows[j].expenses - rows[j].ss) / P(j);
  return { rate, netRate };
}
function calibrate({ g, name }) {
  const f = (s, round) => measureRate(g, H.balancesAt(g, s, round)).rate - g.rate;
  let lo = 0.2,
    hi = 5;
  if (!(f(lo, false) >= 0 && f(hi, false) <= 0)) return { name, error: `target ${g.rate} not bracketed: rate ${f(lo, false) + g.rate} at 0.2, ${f(hi, false) + g.rate} at 5` };
  let s = 1;
  for (let it = 0; it < 40; it++) {
    s = (lo + hi) / 2;
    const d = f(s, false);
    if (Math.abs(d) <= 0.0001) break;
    if (d > 0) lo = s;
    else hi = s;
  }
  if (Math.abs(f(s, false)) > 0.0001) return { name, error: `bisection ended ${f(s, false)} off at s=${s}` };
  const balances = H.balancesAt(g, s, true),
    { rate, netRate } = measureRate(g, balances);
  if (Math.abs(rate - g.rate) > 0.0005) return { name, error: `rounded balances ${balances} give rate ${rate}, ${rate - g.rate} off` };
  return { name, s, balances, rate, netRate };
}

// --- the scan ----------------------------------------------------------------------------------------------------------------
function scanOne(idx, atBase) {
  const { name, g } = specs[idx];
  const hh = H.drawHouseholds()[idx];
  const inputs = eng.inputsOf(hh.patch);
  const out = { idx, name, g: hh.g, plain: {}, lines: [] };
  // The plain historical view of the household's own automatic plan at three bond reserves (no search).
  for (const by of [0, 2, 5]) {
    const ins = eng.inputsOf({ ...hh.patch, bondYears: by }),
      r = drain(historyOutcomeSteps(eng.ctxOf(ins), ins, eng.autoPlan(ins).plan));
    out.plain[by] = { survived: r.survived, n: r.n, failedYears: r.failedYears };
  }
  for (const ranking of RANKINGS) {
    const t0 = performance.now();
    const res = drain(historySearchSteps(eng.ctxOf(inputs), { ranking, bonds: true }));
    const line = { name, ranking, status: res.status, secs: (performance.now() - t0) / 1000, ranked: res.ranked, settings: res.settings, isNow: res.isNow };
    if (res.status === 'ok') {
      line.win = res.stats.winner;
      line.now = res.stats.now;
      const base = atBase && atBase.get(`${name}|${ranking}`);
      if (base && base.settings) {
        const ins = eng.inputsOf({ ...hh.patch, ...base.settings }),
          r = drain(historyOutcomeSteps(eng.ctxOf(ins), ins, eng.autoPlan(ins).plan));
        line.atBase = statsOf(r.outcomes, r.survived, r.failedYears);
      }
    }
    out.lines.push(line);
  }
  return out;
}
const printRecord = (rec) => {
  const p = rec.plain;
  const plain = [0, 2, 5].map((by) => `${by}y ${p[by].survived}/${p[by].n} fy ${f2(p[by].failedYears)}`).join('; ');
  console.log(`${rec.name}: plain auto plan: ${plain}`);
  for (const l of rec.lines)
    if (l.status !== 'ok') console.log(`  ${l.ranking}: status ${l.status}`);
    else
      console.log(
        `  ${l.ranking}: bond ${l.settings.bondYears}y trad ${l.settings.bondTradPct}% bridge ${l.settings.bridgeBondYears}y conv ${l.settings.rothConvEnabled ? 'on' : 'off'}` +
          ` | now ${sn(l.now)} win ${sn(l.win)} | failedYears now ${f2(l.now.failedYears)} win ${f2(l.win.failedYears)} | worst10 ${money(l.win.worst10)} median ${money(l.win.median)}` +
          ` | ranked ${l.ranked} | ${l.secs.toFixed(1)} s` +
          (l.atBase ? ` | base settings on head: ${sn(l.atBase)} fy ${f2(l.atBase.failedYears)}` : ''),
      );
};

if (ONE) {
  const [idx, out] = ONE.split(',');
  const atBase = AT ? new Map(JSON.parse(fs.readFileSync(AT, 'utf8')).lines.map((r) => [`${r.name}|${r.ranking}`, r])) : null;
  fs.writeFileSync(out, JSON.stringify(scanOne(Number(idx), atBase)));
  process.exit(0);
}

async function pool(items, work) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(JOBS, items.length)) }, async () => {
    while (next < items.length) await work(items[next++]);
  }));
}

if (CAL) {
  const t0 = performance.now(),
    results = new Array(picked.length);
  // Calibration is cheap (a few dozen plain projections per household): in-process, no children.
  picked.forEach(([s], i) => (results[i] = calibrate(s)));
  let bad = 0;
  console.log('// household | s | rate | netRate | balances [trad401kA, trad401kB, rothIraA, rothIraB, taxable]');
  results.forEach((r, i) => {
    if (r.error) {
      bad++;
      console.log(`// FAILED ${r.name}: ${r.error}`);
    } else console.log(`  { balances: [${r.balances.join(', ')}], netRate: ${Number(r.netRate.toFixed(4))} }, // ${r.name}: s ${r.s.toFixed(4)} rate ${r.rate.toFixed(4)} (picked ${picked[i][1]})`);
  });
  console.error(`calibrated ${results.length - bad} of ${results.length} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(bad ? 1 : 0);
}

const t0 = performance.now();
const atBase = AT ? new Map(JSON.parse(fs.readFileSync(AT, 'utf8')).lines.map((r) => [`${r.name}|${r.ranking}`, r])) : null;
const records = [];
if (JOBS <= 1) {
  for (const [, i] of picked) {
    const rec = scanOne(i, atBase);
    records.push(rec);
    printRecord(rec);
  }
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'draw-scan-'));
  await pool(picked, ([, i]) =>
    new Promise((res, rej) => {
      const out = path.join(dir, `h${i}.json`);
      const c = spawn(process.execPath, ['--conditions=us', self, '--one', `${i},${out}`, '--rankings', RANKINGS.join(','), ...(AT ? ['--at', AT] : [])], { stdio: ['ignore', 'inherit', 'inherit'] });
      c.on('exit', (code) => {
        if (code !== 0) return rej(new Error(`household ${i} exited ${code}`));
        const rec = JSON.parse(fs.readFileSync(out, 'utf8'));
        records.push(rec);
        printRecord(rec);
        res();
      });
    }),
  );
  fs.rmSync(dir, { recursive: true, force: true });
}
records.sort((a, b) => a.idx - b.idx);

// --- summary -----------------------------------------------------------------------------------------------------------------
console.log('\nWinners by bondYears:');
for (const ranking of RANKINGS) {
  const tally = {};
  for (const r of records) for (const l of r.lines) if (l.ranking === ranking && l.status === 'ok') tally[l.settings.bondYears] = (tally[l.settings.bondYears] || 0) + 1;
  console.log(`  ${ranking}: ${Object.keys(tally).sort((a, b) => a - b).map((k) => `${k}y x${tally[k]}`).join(', ') || 'none'}`);
}
const runsOut = records.filter((r) => [0, 2, 5].some((by) => r.plain[by].survived < r.plain[by].n));
console.log(`Households where some history runs out at 0, 2 or 5 bond years (automatic plan): ${runsOut.length} of ${records.length}`);
console.log(`Total ${((performance.now() - t0) / 1000).toFixed(0)} s`);
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ lines: records.flatMap((r) => r.lines.map((l) => ({ ...l, g: r.g, plain: r.plain }))) }, null, 1));
