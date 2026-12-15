// Bond reserve Step 6: the selection rule on the scan's population figures (measurement only, not in `npm test`).
// Reads the --summary-defaults files of tests/history_draw_scan.mjs and applies the spec's rule
// (docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md, "The two measures at the population level" and
// "The selection rule (D1, D5)"):
//
//   node tests/step6_defaults_rule.mjs DIR_OR_FILES... [--json OUT]
//
// Sources, from each file's meta: US history (the draw and income sets at 'mid' and 'end', no --hist): the range; Monte Carlo
// (meta.stdMc, 'mid', each chunk length, the draw and income sets separately), the early set (bridge 0; bridges 3 and 5 are
// reported) and the countries (meta.hist, one stretch a file): the guards against 0g0; the medians and the standard end value on the
// draw and income sets at 'mid' against 2g0 (more than 3% below drops a key).
// Measures: survive = failed histories, then failed years (Monte Carlo: the households' mean failure rate); worst = per household the
// key's worst 10% (Monte Carlo: 10th percentile) as a share of the best over the 17 keys, averaged over the households whose best is
// above 0 (the count left out is printed). The margin per component: 10% of the reference, at least 1 on counts (on the Monte Carlo
// failure rate at least one path of the source's paths, mcN); 3 points on the worst share. Clearly behind: the reference beats the
// key by at least the margin on some component. The rule is run at 10% and reported at 5% and 15% (the share margin stays 3 points).
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const JSON_OUT = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const inputs = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--json'));
if (!inputs.length) throw new Error('usage: node tests/step6_defaults_rule.mjs DIR_OR_FILES... [--json OUT]');
const files = inputs.flatMap((p) => (fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter((f) => f.endsWith('.json')).map((f) => path.join(p, f)) : [p]));

const SIZES = [1, 2, 3, 4, 5],
  GLIDES = [0, 3, 5];
const GRID = GLIDES.flatMap((g) => SIZES.map((s) => `${s}g${g}t10-c25`));
const KEYS17 = ['0g0', '2g0', ...GRID];
const SHARE_MARGIN = 3;
const COST_DROP = 0.03;

// --- the sources ------------------------------------------------------------------------------------------------------------
const sources = []; // { id, kind: 'us' | 'mc' | 'early' | 'country', role, keys: { [gridKey]: fig }, house: n, mcN }
const histSeen = new Map(); // US history figures seen per set/timing (a --std-mc file per chunk length carries the same history)
const histFig = (f) => ({ survive: [f.failedHist, f.failedYears], worst: f.worst10, medianSum: f.medianSum, stdRealSum: f.stdRealSum });
const mcFig = (f) => ({ survive: [f.mcFailMean], worst: f.mcP10, mcN: f.mcN });
for (const file of files) {
  const sd = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!sd.meta || !sd.keys) continue;
  const m = sd.meta;
  if (m.only) console.log(`WARNING: ${path.basename(file)} ran on a subset (--only ${m.only})`);
  if (m.hist) {
    sources.push({ id: m.hist, kind: 'country', file, keys: pick(sd.keys, (k) => k, histFig), house: m.households.length });
    continue;
  }
  if (m.set === 'early-brokerage') {
    for (const b of m.bridges)
      sources.push({
        id: `early b${b}`, kind: 'early', bridge: b, file, house: m.households.length,
        keys: pick(sd.keys, (k) => (new RegExp(`^(\\d+g\\d+)b${b}(?=t|-|$)`).test(k) ? k.replace(/^(\d+g\d+)b\d+/, '$1') : null), histFig),
      });
    continue;
  }
  const hid = `${m.set} ${m.timing}`;
  const hk = pick(sd.keys, (k) => k, histFig);
  if (histSeen.has(hid)) {
    // the same history in every chunk-length file: a check that the files belong together
    const prev = histSeen.get(hid);
    for (const k of Object.keys(hk)) if (prev.keys[k] && JSON.stringify(prev.keys[k].survive) !== JSON.stringify(hk[k].survive)) throw new Error(`${file}: ${hid} ${k} history differs from ${prev.file}`);
    for (const k of Object.keys(hk)) if (!prev.keys[k]) prev.keys[k] = hk[k];
  } else {
    const src = { id: hid, kind: 'us', set: m.set, timing: m.timing, file, keys: hk, house: m.households.length };
    histSeen.set(hid, src);
    sources.push(src);
  }
  if (m.stdMc) sources.push({ id: `${m.set} MC ${m.mcBlock}`, kind: 'mc', set: m.set, file, keys: pick(sd.keys, (k) => k, mcFig), house: m.households.length });
}
function pick(keys, map, fig) {
  const out = {};
  for (const [k, f] of Object.entries(keys)) {
    const g = map(k);
    if (g !== null && KEYS17.includes(g)) out[g] = fig(f);
  }
  return out;
}
// The worst share per key (percent), over the households whose best worst-10% over the source's keys is above 0.
for (const s of sources) {
  const ks = KEYS17.filter((k) => s.keys[k]);
  const n = s.keys[ks[0]].worst.length;
  const best = Array.from({ length: n }, (_, h) => Math.max(...ks.map((k) => s.keys[k].worst[h])));
  const kept = best.map((b, h) => h).filter((h) => best[h] > 0);
  s.leftOut = n - kept.length;
  for (const k of ks) s.keys[k].share = kept.length ? (100 * kept.reduce((t, h) => t + s.keys[k].worst[h] / best[h], 0)) / kept.length : NaN;
  s.missing = KEYS17.filter((k) => !s.keys[k]);
}
const US_HIST = ['draw mid', 'draw end', 'income mid', 'income end'];
const MC_BLOCKS = ['5', '10', '15', '20', 'random'];
const want = [...US_HIST, ...['draw', 'income'].flatMap((st) => MC_BLOCKS.map((b) => `${st} MC ${b}`)), 'early b0'];
const have = new Set(sources.map((s) => s.id));
const missingSources = want.filter((w) => !have.has(w));
const countries = sources.filter((s) => s.kind === 'country').sort((a, b) => a.id.localeCompare(b.id));
console.log(`Sources: ${sources.map((s) => s.id).join(', ')}`);
if (missingSources.length) console.log(`WARNING: missing sources: ${missingSources.join(', ')}`);
if (countries.length !== 18) console.log(`WARNING: ${countries.length} country stretches, expected 18`);
for (const s of sources) {
  if (s.missing.length) console.log(`WARNING: ${s.id} lacks keys ${s.missing.join(', ')}`);
  if (s.leftOut) console.log(`  ${s.id}: worst share leaves out ${s.leftOut} of ${s.keys[KEYS17.find((k) => s.keys[k])].worst.length} households (best worst-10% is 0)`);
}

// --- the comparisons --------------------------------------------------------------------------------------------------------
// Is `key` clearly behind `ref` on a measure of source s at margin frac? Returns the components it is behind on (empty: within).
function behind(s, key, ref, measure, frac) {
  const a = s.keys[key],
    r = s.keys[ref];
  if (!a || !r) return null;
  if (measure === 'worst') return r.share - a.share >= SHARE_MARGIN ? [`share ${a.share.toFixed(1)} vs ${r.share.toFixed(1)}`] : [];
  const out = [];
  a.survive.forEach((v, c) => {
    const floor = s.kind === 'mc' ? 1 / r.mcN : 1,
      margin = Math.max(frac * r.survive[c], floor);
    if (v - r.survive[c] >= margin) out.push(`${componentName(s, c)} ${fmt(s, v)} vs ${fmt(s, r.survive[c])}`);
  });
  return out;
}
const componentName = (s, c) => (s.kind === 'mc' ? 'fail rate' : c === 0 ? 'failed histories' : 'failed years');
const fmt = (s, v) => (s.kind === 'mc' ? `${(100 * v).toFixed(2)}%` : String(v));
// The best key of a measure on a source: survive lexicographic (fewer), worst the highest share.
function bestKey(s, measure) {
  const ks = KEYS17.filter((k) => s.keys[k]);
  return ks.reduce((b, k) => {
    if (measure === 'worst') return s.keys[k].share > s.keys[b].share ? k : b;
    const [x, y] = [s.keys[k].survive, s.keys[b].survive];
    for (let c = 0; c < x.length; c++) if (x[c] !== y[c]) return x[c] < y[c] ? k : b;
    return b;
  });
}

function runRule(frac, verbose) {
  const usSrc = sources.filter((s) => s.kind === 'us');
  const range = {};
  const rangeWhy = {};
  for (const measure of ['survive', 'worst']) {
    range[measure] = new Set(GRID);
    for (const s of usSrc) {
      const b = bestKey(s, measure);
      if (verbose) console.log(`  ${measure} best on ${s.id}: ${b}`);
      for (const k of GRID) {
        const why = behind(s, k, b, measure, frac);
        if (why === null || why.length) {
          range[measure].delete(k);
          (rangeWhy[k] ||= []).push(`${measure} ${s.id} behind ${b}${why ? `: ${why.join(', ')}` : ' (missing)'}`);
        }
      }
    }
  }
  const inRange = GRID.filter((k) => range.survive.has(k) && range.worst.has(k));
  // The guards, on every grid key (so the report shows each key's failures).
  const guards = {};
  const ctryBehind = {};
  for (const k of GRID) {
    const g = [];
    for (const s of sources.filter((s) => s.kind === 'mc' || (s.kind === 'early' && s.bridge === 0)))
      for (const measure of ['survive', 'worst']) {
        const why = behind(s, k, '0g0', measure, frac);
        if (why === null) g.push(`${s.id}: no figures`);
        else if (why.length) g.push(`${s.id} ${measure} behind 0g0: ${why.join(', ')}`);
      }
    const cb = [];
    for (const s of countries) {
      const w = ['survive', 'worst'].map((m) => behind(s, k, '0g0', m, frac)).filter((x) => x === null || x.length);
      if (w.length) cb.push(`${s.id} (${w.map((x) => (x === null ? 'missing' : x.join(', '))).join('; ')})`);
    }
    ctryBehind[k] = cb;
    if (cb.length > 2) g.push(`countries: behind 0g0 in ${cb.length} of ${countries.length}`);
    for (const id of ['draw mid', 'income mid']) {
      const s = sources.find((x) => x.id === id);
      if (!s || !s.keys[k] || !s.keys['2g0']) {
        g.push(`${id}: no figures for the cost guard`);
        continue;
      }
      for (const f of ['medianSum', 'stdRealSum']) {
        const [a, r] = [s.keys[k][f], s.keys['2g0'][f]];
        if (a === undefined || r === undefined) g.push(`${id} ${f}: missing (run with --std-mc)`);
        else if (a < (1 - COST_DROP) * r) g.push(`${id} ${f} ${(100 * (a / r - 1)).toFixed(2)}% against 2g0`);
      }
    }
    guards[k] = g;
  }
  const left = inRange.filter((k) => guards[k].length === 0);
  const byGlide = GLIDES.map((gl) => ({ gl, sizes: left.filter((k) => Number(k.split('g')[1].split('t')[0]) === gl).map((k) => Number(k.split('g')[0])).sort((a, b) => a - b) }));
  const top = byGlide.reduce((b, x) => (x.sizes.length > b.sizes.length ? x : b));
  const pickKey = top.sizes.length ? `${top.sizes[Math.floor((top.sizes.length - 1) / 2)]}g${top.gl}t10-c25` : null;
  return { frac, rangeSurvive: [...range.survive], rangeWorst: [...range.worst], inRange, guards, ctryBehind, rangeWhy, left, byGlide, pick: pickKey };
}

const results = [0.1, 0.05, 0.15].map((f, i) => runRule(f, i === 0));
const main = results[0];
console.log(`\n=== The rule at 10% (share margin ${SHARE_MARGIN} points) ===`);
console.log(`Range, survive: ${main.rangeSurvive.join(', ') || 'none'}`);
console.log(`Range, worst:   ${main.rangeWorst.join(', ') || 'none'}`);
console.log(`Range (both):   ${main.inRange.join(', ') || 'none'}`);
console.log(`Left after the guards: ${main.left.join(', ') || 'none'}`);
console.log(`Per glide: ${main.byGlide.map((x) => `g${x.gl}: [${x.sizes.join(', ')}]`).join('; ')}`);
console.log(`PICK: ${main.pick || 'nothing left: the figures go to the owner'}`);
console.log('\nPer key (10%): range, guards failed, country stretches clearly behind 0g0');
for (const k of GRID) {
  const ex = (re) => main.ctryBehind[k].filter((x) => !re.test(x)).length;
  console.log(
    `  ${k}: ${main.inRange.includes(k) ? 'in range' : 'out of range'}` +
      (main.rangeWhy[k] ? `\n      range: ${main.rangeWhy[k].join('; ')}` : '') +
      (main.guards[k].length ? `\n      guards: ${main.guards[k].join('; ')}` : '\n      guards: none failed') +
      `\n      countries behind (${main.ctryBehind[k].length}; without France ${ex(/^France/)}, without Portugal ${ex(/^Portugal/)}, without both ${ex(/^(France|Portugal)/)}): ${main.ctryBehind[k].join('; ') || 'none'}`,
  );
}
for (const r of results.slice(1)) {
  console.log(`\n=== At ${Math.round(r.frac * 100)}% (reported; the rule does not loosen itself) ===`);
  console.log(`Range, survive: ${r.rangeSurvive.join(', ') || 'none'}; worst: ${r.rangeWorst.join(', ') || 'none'}; both: ${r.inRange.join(', ') || 'none'}`);
  console.log(`Left after the guards: ${r.left.join(', ') || 'none'}; pick: ${r.pick || 'none'}`);
}
// The figures per source and key, for the measurement section.
console.log('\nFigures (survive components / worst share %):');
for (const s of sources) {
  console.log(`  ${s.id}: ` + KEYS17.filter((k) => s.keys[k]).map((k) => `${k} ${s.keys[k].survive.map((v) => fmt(s, v)).join('/')} ${s.keys[k].share.toFixed(1)}%`).join('; '));
}
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ results, sources: sources.map(({ id, kind, keys, leftOut }) => ({ id, kind, keys, leftOut })) }, null, 1));
