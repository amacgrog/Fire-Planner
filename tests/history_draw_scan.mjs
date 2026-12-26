// The history draw scan (bond reserve Step 1): the 48 measuring households (tests/unit/helpers/draw-households.mjs) through the history search with the bond settings on, under both rankings. Measurement only: not in `npm test`.
// Plain Node (tests/helpers/engine-node.mjs), no browser. Re-runs itself under `node --conditions=us`.
//
//   node tests/history_draw_scan.mjs [--only <name substring>] [--jobs N] [--rankings histSurvive,histWorst] [--json OUT] [--at BASE.json]
//                                    [--glide 0,5] [--plain-only] [--retire-now-build]
//     --glide: the glide lengths (bondGlideYears) of the plain view, default 0; every bond reserve of 2 and 5 years runs at each, keyed "<bondYears>g<glide>"
//              (0g0 alone at size 0). --plain-only: only the plain view, no history search (the base run of a comparison).
//     --retire-now-build: every run with the test-only switch ctx.test.retireNowBuild (bond reserve Step 4: the pre-Step 4 retire-now ramp).
//   Bond reserve Step 4, Task 6 (the draw set's plain view; each adds keys beside the plain "<bondYears>g<glide>" ones, at 2 and 5 years):
//     --own-years 1,2: AC5, the bonds owned now. Key "<by>g<gl>o<Y>": the plain run with the sliders set so the household owns about Y
//              years of its reserve, traditional first: bondNowTradPct = round(100 x min(1, Y x reserveYearToday / traditional)), then
//              bondNowRothPct = round(100 x min(1, rest / Roth)) for what traditional cannot hold (reserveYearToday: the readout's unit,
//              from the standard run with the sliders at 0).
//     --buy-now 0,2,5: AC7, H14. Key "<by>g<gl>n<X>": bondBuyStart 'now', bondBuyYears X (0: the reserve's length). The plain key is
//              "before retirement" (the default). Loads a copy of src/ with a counting patch (BUY_PATCHES: the last-working-year
//              top-up's purchase on each row, figures unchanged) and implies --std-mc.
//     --std-mc: per plain key also the standard projection's real end value and depletion age and seeded Monte Carlo (--mc-paths,
//              default 500, seed 1000 + household index), and (with --buy-now) the top-up's purchases, real, std and summed over history.
//     --start held: every household with bondStart 'held' (the plain view and the searches; the Step 4 held glide coordinate).
//     The summary adds the groups "retires now" (16) and "retires later" (32), the sums of the medians, and each o/n key against its
//     plain key.
//   Bond reserve Step 5 (net sizing and the cap; the draw and income sets' plain view; each adds keys beside the plain ones, at 2 and 5 years):
//     --set income: the 48 income households (tests/unit/helpers/income-households.mjs: the draw grid with Social Security; the rates are
//              the draw NET of it; names "<rate> net <housing> ...", e.g. --only "4.5% net renter retires now"). Takes every draw-set flag.
//     --sizing gross,net: bondSizing of the plain keys (default gross). A key away from the default gets "-net" appended (after "t<X>").
//     --cap 0,25: bondCapPct of the plain keys (default 0). A key away from the default gets "-c<X>" appended ("2g0t10-net-c25").
//              The gross, uncapped keys keep their old names, so a base run and a head run compare. The summary compares each "-net" /
//              "-c<X>" key with its gross, uncapped twin (the same key with no suffix). Size 0 (no reserve) has no net or cap keys.
//     --search-sizing gross|net, --search-cap X: the history searches (and the --at re-run) run with bondSizing / bondCapPct, as --search-trigger does for
//              bondDrawdownPct (the plain keys take theirs from --sizing / --cap); with the searches on, a net --sizing or non-zero --cap needs them
//              (or --plain-only), or the scan stops. The early set takes --sizing and --cap too (keys "<by>g<gl>b<br>[t<X>][-net][-c<X>]").
//     With --std-mc: per key the standard end value, depletion age and seeded Monte Carlo (as for the draw set's other keys).
//   Bond reserve Step 6 (the defaults; spec 2026-12-14-bond-reserve-step-6-defaults-design.md, "The measuring tools"):
//     --sizes 1,2,3,4,5: the plain view's reserve sizes (default 0,2,5; the early set's default 2,5), on every set; 0 adds 0g0 (0g0b<br> on
//              the early set). Every key pins all five reserve settings (bondYears, bondGlideYears, bondDrawdownPct, bondSizing,
//              bondCapPct) on the household's inputs, so a key means the same whatever the defaults are; the searches pin the
//              trigger, sizing and cap they run at.
//     --keys 0g0,2g0,1g0t10-c25,...: exactly these plain keys instead of the sizes x glides x triggers x sizings x caps product (the early
//              set inserts "b<br>" after "<by>g<gl>" for each --bridge). Each key must have the plain grammar.
//     --mc-block N|random: the Monte Carlo chunk length of --std-mc and the early set (5 is the product's; random is the stationary
//              bootstrap, lengths geometric with mean 10, wrapping 2025 to 1928). Loads a copy of src/ with the MC patch (MC_PATCHES; the
//              value travels in SCAN_MC_BLOCK); without the option src/ is loaded as is. --mc-block 5 gives the unpatched figures.
//     --hist FILE: every history and Monte Carlo path reads HIST from FILE (a JSON array in HIST's row shape [year, stock %, inflation %,
//              bond %, yield %]) instead of the embedded series (HIST_PATCHES; the path travels in SCAN_HIST).
//     --summary-defaults [--summary-out FILE]: the population figures per key the Step 6 selection rule reads
//              (tests/step6_defaults_rule.mjs), one JSON block printed between SUMMARY-DEFAULTS-BEGIN / -END lines (and written to FILE).
//     Per key the record also carries mcSuccess and mcP10Real (the last year's real 10th percentile) with --std-mc and on the early
//     set, and the record's `timing` the seconds per key (history, standard + Monte Carlo).
//   node tests/history_draw_scan.mjs --calibrate [--set early-brokerage|income] [--jobs N] [--only <substring>]   (prints the balances literals for the helper;
//     the income set calibrates the net rate to 0.005 points, the others the gross rate)
//   node tests/history_draw_scan.mjs --compare BASE.json HEAD.json                 (households whose winner differs)
//
// Bond reserve Step 4, AC6 (H12): the 24 brokerage-heavy early retirees (tests/unit/helpers/early-brokerage-households.mjs), plain view only:
//   node tests/history_draw_scan.mjs --set early-brokerage --variant V0|V1|V1c|V2|V3|V5 [--only S] [--jobs N] [--json OUT]
//                                    [--glide 5] [--bridge 0,3,5] [--mc-paths 500] [--basis PCT] [--state XX]
//     Keys "<bondYears>g<glide>b<bridgeYears>": reserves of 2 and 5 years at each --glide (default 5 here) and each --bridge; V0 is
//     "0g0b0" alone. Variants: V0 no reserve and no bridge; V1 the engine as built; V1c V1 without the retire-now bridge's spare cash
//     (cashFree 0); V2 bondStart 'held'; V3 the test switch (as --retire-now-build); V5 V1 with the retire-now top-up's brokerage sale
//     on. V1c and V5 are scratch patches applied to a temp copy of src/ (engine-node.mjs `patches`; src/ is never written), and every
//     variant of this set runs on a copy with the counting patch (COUNT_PATCHES: the top-up's sale and gain on each row, figures
//     unchanged). Per key: the history view of the automatic plan (lasting / n, failed years, worst 10%, median, and the top-up sale
//     years and real gain summed over the start years), the standard projection with that plan (real after-tax end value, depletion
//     age, real lifetime tax + healthcare, the top-up sale years and nominal gain) and seeded Monte Carlo (--mc-paths paths, seed
//     1000 + household index, the same for every variant and key). --basis / --state: the sensitivity runs (balances as calibrated).
//
//   Bond reserve Step 3 (the drawdown trigger, bondDrawdownPct):
//     --trigger 10,20: every plain key also runs with bondDrawdownPct X (0-50), under the key plus "t<X>" ("0g0t10", "2g5t10", "2g5o1t10"),
//              beside the plain key (X 0 is the plain key itself, so 0 in the list adds nothing). With --std-mc a trigger key's standard
//              end value must equal its plain key's (the standard run has no drawdown: the scan throws otherwise). The early set takes it
//              too (keys "<by>g<gl>b<br>t<X>", V1 and the like; V0 has no reserve and ignores it). The summary compares each t key
//              with the same key at X 0 and with 0g0.
//     --timing end|mid|start: every household's withdrawalTiming (the balances as calibrated; the default is the engine's own).
//     --search-trigger X: the history searches (and the --at re-run of the base winner) run with bondDrawdownPct X (0-50, default 0),
//              so they rank plans with the trigger set (the trigger itself is not searched). --trigger sets only the plain keys: with a
//              non-zero --trigger and the searches on (no --plain-only), --search-trigger must be given, or the scan stops.
//     --search-bond <size>g<glide> (e.g. 4g5): the history searches (and the --at re-run) start from bondYears <size> and bondGlideYears <glide>
//              (searchPatch), because draw-households.mjs pins bondYears 5 and no glide: without it candidate 0 is 5g0 and a size such as 4 is
//              not in the search's pair list. The plain keys do not read it.
//     The search line also prints the owned-bonds floor, the near shapes (`near`, as <size>g<glide> keys), `next` (key and its stats) and
//              the winner's kind (auto, current, trial ...), and the near set's reference kind (`nearRef`: winner, or auto for the automatic
//              plan at the winner's settings); a base commit without those fields prints `-`. The JSON line also carries `budgetHit`,
//              `nearRefStats` (the reference's stats) and `nextDecide` ({ key, win }: historyDecidingKey(ranking, reference, next, true),
//              the key the card's next line reads).
//     --search-bonds-off: the history searches run with bonds: false (the bond settings are not searched: the default before Step 6 PR 2).
//
// It imports only modules that exist on the commit before the failed-years key (history-search.js, history-rank.js), so the same
// file runs on that base commit: a stats object without `failedYears` prints `-`. It also runs on a base without the glide field
// (bondGlideYears): that base's normalizeState keeps the unknown key and its engine ignores it, so every glide gives the same figures.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureUsConditions } from './helpers/engine-node.mjs';

const args = process.argv.slice(2);
const opt = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const JSON_OUT = opt('--json', null),
  ONLY = opt('--only', null),
  AT = opt('--at', null),
  JOBS = Number(opt('--jobs', 4)),
  RANKINGS = opt('--rankings', 'histSurvive,histWorst').split(','),
  ONE = opt('--one', null),
  GLIDES = opt('--glide', '0').split(',').map(Number),
  PLAIN_ONLY = args.includes('--plain-only'),
  CAL = args.includes('--calibrate'),
  COMPARE = args.includes('--compare'),
  SET = opt('--set', 'draw'),
  SIZINGS = [...new Set(opt('--sizing', 'gross').split(','))],
  CAPS = [...new Set(opt('--cap', '0').split(',').map(Number))],
  VARIANT = opt('--variant', null),
  RETIRE_NOW_BUILD = args.includes('--retire-now-build') || VARIANT === 'V3',
  BRIDGES = opt('--bridge', '0,3,5').split(',').map(Number),
  MC_PATHS = Number(opt('--mc-paths', 500)),
  BASIS = opt('--basis', null),
  STATE = opt('--state', null),
  OWN_YEARS = args.includes('--own-years') ? opt('--own-years').split(',').map(Number) : [],
  BUY_NOW = args.includes('--buy-now') ? opt('--buy-now').split(',').map(Number) : [],
  STD_MC = args.includes('--std-mc') || BUY_NOW.length > 0,
  START = opt('--start', null),
  TRIGGERS = [...new Set(opt('--trigger', '0').split(',').map(Number))].filter((x) => x !== 0),
  TIMING = opt('--timing', null),
  SEARCH_TRIGGER = Number(opt('--search-trigger', 0)),
  SEARCH_SIZING = opt('--search-sizing', null),
  SEARCH_CAP = Number(opt('--search-cap', 0)),
  SEARCH_BOND = opt('--search-bond', null),
  SEARCH_BONDS = !args.includes('--search-bonds-off'),
  SIZES = args.includes('--sizes') ? opt('--sizes').split(',').map(Number) : null,
  KEYS = args.includes('--keys') ? [...new Set(opt('--keys').split(','))] : null,
  MC_BLOCK = opt('--mc-block', null),
  HIST_FILE = args.includes('--hist') ? path.resolve(opt('--hist')) : null,
  SUMMARY = args.includes('--summary-defaults'),
  SUMMARY_OUT = opt('--summary-out', null);
if (SIZES && SIZES.some((b) => !Number.isInteger(b) || b < 0 || b > 15)) throw new Error('bad --sizes');
if (MC_BLOCK !== null && MC_BLOCK !== 'random' && !(Number.isInteger(Number(MC_BLOCK)) && Number(MC_BLOCK) >= 1 && Number(MC_BLOCK) <= 50)) throw new Error('bad --mc-block');
if (HIST_FILE !== null && !fs.existsSync(HIST_FILE)) throw new Error(`--hist: no file ${HIST_FILE}`);
// The patched copy reads these at load time (every process: the children inherit them and parse the same options).
if (MC_BLOCK !== null) process.env.SCAN_MC_BLOCK = MC_BLOCK;
if (HIST_FILE !== null) process.env.SCAN_HIST = HIST_FILE;
if (!opt('--trigger', '0').split(',').map(Number).every((x) => Number.isInteger(x) && x >= 0 && x <= 50)) throw new Error('bad --trigger');
if (TIMING !== null && !['end', 'mid', 'start'].includes(TIMING)) throw new Error('bad --timing');
if (!(Number.isInteger(SEARCH_TRIGGER) && SEARCH_TRIGGER >= 0 && SEARCH_TRIGGER <= 50)) throw new Error('bad --search-trigger');
if (SEARCH_BOND !== null && !(/^\d{1,2}g\d{1,2}$/.test(SEARCH_BOND) && SEARCH_BOND.split('g').every((x) => Number(x) <= 15))) throw new Error('bad --search-bond (<size>g<glide>, each 0-15, e.g. 4g5)');
if (SEARCH_SIZING !== null && !['gross', 'net'].includes(SEARCH_SIZING)) throw new Error('bad --search-sizing');
if (!(Number.isInteger(SEARCH_CAP) && SEARCH_CAP >= 0 && SEARCH_CAP <= 50)) throw new Error('bad --search-cap');
// --trigger reaches only the plain keys: a search run with it and no --search-trigger would rank at X 0 without saying so.
if (TRIGGERS.length && !args.includes('--plain-only') && !args.includes('--search-trigger') && !args.includes('--calibrate') && !args.includes('--compare') && opt('--set', 'draw') !== 'early-brokerage')
  throw new Error('--trigger sets only the plain keys; with the searches on, give --search-trigger X (the X the searches run at; 0 keeps the year-return rule) or --plain-only');
// Likewise --sizing net / --cap X reach only the plain keys: the searches rank at gross, uncapped unless --search-sizing / --search-cap say otherwise.
if (!args.includes('--plain-only') && !args.includes('--calibrate') && !args.includes('--compare') && opt('--set', 'draw') !== 'early-brokerage' &&
  ((SIZINGS.includes('net') && !args.includes('--search-sizing')) || (CAPS.some((c) => c > 0) && !args.includes('--search-cap'))))
  throw new Error('--sizing and --cap set only the plain keys; with the searches on, give --search-sizing gross|net and --search-cap X (what the searches run at) or --plain-only');
if (OWN_YEARS.some((y) => !(y > 0 && y <= 15))) throw new Error('bad --own-years');
if (BUY_NOW.some((x) => !Number.isInteger(x) || x < 0 || x > 15)) throw new Error('bad --buy-now');
if (START !== null && !['build', 'held'].includes(START)) throw new Error('bad --start');
if (GLIDES.some((g) => !Number.isInteger(g) || g < 0 || g > 15)) throw new Error('bad --glide');
if (!['draw', 'early-brokerage', 'income'].includes(SET)) throw new Error('bad --set');
if (!SIZINGS.every((x) => ['gross', 'net'].includes(x))) throw new Error('bad --sizing');
if (!CAPS.every((x) => Number.isInteger(x) && x >= 0 && x <= 50)) throw new Error('bad --cap');
const INCOME = SET === 'income';
const EARLY = SET === 'early-brokerage';
if (EARLY && !CAL && !['V0', 'V1', 'V1c', 'V2', 'V3', 'V5'].includes(VARIANT)) throw new Error('--set early-brokerage needs --variant V0|V1|V1c|V2|V3|V5');
if (!EARLY && (VARIANT || BASIS !== null || STATE !== null || args.includes('--bridge') || (args.includes('--mc-paths') && !STD_MC))) throw new Error('--variant, --bridge, --mc-paths, --basis and --state need --set early-brokerage (--mc-paths: or --std-mc)');
if (EARLY && (OWN_YEARS.length || BUY_NOW.length || STD_MC || START !== null)) throw new Error('--own-years, --buy-now, --std-mc and --start are for the draw set');
if (BRIDGES.some((b) => !Number.isInteger(b) || b < 0 || b > 15)) throw new Error('bad --bridge');
// The early set's glides: 5 unless --glide is given.
const EARLY_GLIDES = args.includes('--glide') ? GLIDES : [5];
const HOPTS = { ...(BASIS !== null ? { basisRatio: Number(BASIS) } : {}), ...(STATE !== null ? { stateTax: STATE } : {}) };
const self = fileURLToPath(import.meta.url);
const f2 = (v) => (v === undefined || v === null ? '-' : String(v));
const money = (v) => (v === undefined || v === null ? '-' : Math.round(v).toLocaleString('en-US'));
const sn = (s) => (s ? `${s.survived}/${s.n}` : '-');
const winLine = (r) => `${r.name} | ${r.ranking} | bond ${r.settings.bondYears}y trad ${r.settings.bondTradPct}% bridge ${r.settings.bridgeBondYears}y glide ${f2(r.settings.bondGlideYears)}y conv ${r.settings.rothConvEnabled ? 'on' : 'off'}`;
const PLAIN_BY = SIZES || [0, 2, 5];
// A plain key "<by>g<gl>", or with a Task 6 suffix "o<Y>" (owned years) / "n<X>" (buy now over X years).
const SUFFIXES = [...OWN_YEARS.map((y) => `o${y}`), ...BUY_NOW.map((x) => `n${x}`)];
// Step 3: each key also under every --trigger X as "<key>t<X>" (after its X 0 key, so a comparison finds that key done).
const withTriggers = (k) => [k, ...TRIGGERS.map((x) => `${k}t${x}`)];
// Step 5: each key also under every --sizing and --cap away from the defaults, as "<key>-net", "<key>-c<X>", "<key>-net-c<X>" (not at size 0).
const withSizing = (k) => (k.startsWith('0g') ? [k] : SIZINGS.flatMap((z) => CAPS.map((c) => k + (z === 'net' ? '-net' : '') + (c ? `-c${c}` : ''))));
const plainKeys = () => KEYS || PLAIN_BY.flatMap((by) => (by === 0 ? [0] : GLIDES).flatMap((gl) => [`${by}g${gl}`, ...(by === 0 ? [] : SUFFIXES.map((s) => `${by}g${gl}${s}`))])).flatMap(withTriggers).flatMap(withSizing);
const parseKey = (k) => {
  const m = /^(\d+)g(\d+)(?:([on])(\d+(?:\.\d+)?))?(?:t(\d+))?(-net)?(?:-c(\d+))?$/.exec(k);
  return {
    by: Number(m[1]), gl: Number(m[2]), kind: m[3] || '', v: m[4] === undefined ? -1 : Number(m[4]), trig: m[5] === undefined ? 0 : Number(m[5]), base: `${m[1]}g${m[2]}`,
    net: !!m[6], cap: m[7] === undefined ? 0 : Number(m[7]),
    // the same key with no trigger (the standard run has none), and its gross, uncapped twin (the same key with no sizing or cap suffix)
    atX0: k.replace(/t\d+(?=(-net)?(-c\d+)?$)/, ''), twin: k.replace(/(-net)?(-c\d+)?$/, ''),
  };
};
if (KEYS) for (const k of KEYS) if (!/^(\d+)g(\d+)(?:([on])(\d+(?:\.\d+)?))?(?:t(\d+))?(-net)?(?:-c(\d+))?$/.test(k)) throw new Error(`bad --keys entry ${k}`);
// Every key's five reserve settings, written on the household's inputs (Step 6: a key never inherits a default).
const pinFive = (by, gl, trig, net, cap) => ({ bondYears: by, bondGlideYears: gl, bondDrawdownPct: trig, bondSizing: net ? 'net' : 'gross', bondCapPct: cap });
const keyOrder = (a, b) => {
  const [x, y] = [parseKey(a), parseKey(b)];
  return x.by - y.by || x.gl - y.gl || x.kind.localeCompare(y.kind) || x.v - y.v || x.trig - y.trig || Number(x.net) - Number(y.net) || x.cap - y.cap;
};
const plainStr = (p) =>
  `${sn(p)} fy ${f2(p.failedYears)} worst10 ${money(p.worst10)} median ${money(p.median)}` +
  (p.stdReal !== undefined ? ` | std real ${money(p.stdReal)} depleted ${f2(p.stdDepletedAge)} | MC ${p.mcSurvived}/${p.mcN}` : '') +
  (p.histTopupBought ? ` | top-up bought std ${money(p.stdTopupBought)} hist ${money(p.histTopupBought)} (${p.histTopupBoughtPaths} paths)` : '') +
  (p.sliders ? ` | sliders trad ${p.sliders.bondNowTradPct}% roth ${p.sliders.bondNowRothPct}%` : '');

if (COMPARE) {
  const [a, b] = [args[args.indexOf('--compare') + 1], args[args.indexOf('--compare') + 2]].map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
  const key = (r) => `${r.name}|${r.ranking}`;
  const baseBy = new Map(a.lines.map((r) => [key(r), r]));
  const sets = (r) => `bond ${r.settings.bondYears}y trad ${r.settings.bondTradPct}% bridge ${r.settings.bridgeBondYears}y glide ${f2(r.settings.bondGlideYears)}y conv ${r.settings.rothConvEnabled ? 'on' : 'off'}`;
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
  // The plain figures per household, for every key both files hold.
  const baseHh = new Map((a.households || []).map((h) => [h.name, h]));
  let pdiff = 0,
    pcmp = 0;
  const compared = new Set(),
    missing = new Set();
  for (const h of b.households || []) {
    const bh = baseHh.get(h.name);
    if (!bh) continue;
    const lines = [];
    for (const k of Object.keys(bh.plain)) if (!(k in h.plain)) missing.add(k);
    for (const k of Object.keys(h.plain).filter((k) => k in bh.plain).sort(keyOrder)) {
      pcmp++;
      compared.add(k);
      const [x, y] = [plainStr(bh.plain[k]), plainStr(h.plain[k])];
      if (x !== y) lines.push(`  ${k}: base ${x}\n  ${' '.repeat(k.length)}  head ${y}`);
    }
    if (lines.length) {
      pdiff++;
      console.log(`${h.name} plain figures differ\n${lines.join('\n')}`);
    }
  }
  console.log(`${pdiff} of ${(b.households || []).length} households have different plain figures (${pcmp} figures compared)`);
  console.log(`plain keys compared: ${[...compared].sort(keyOrder).join(', ') || 'none'}`);
  if (missing.size) console.log(`WARNING: base plain keys missing from head, not compared: ${[...missing].sort(keyOrder).join(', ')}`);
  process.exit(0);
}

ensureUsConditions();
const { loadEngine } = await import('./helpers/engine-node.mjs');
const H = await import(EARLY ? './unit/helpers/early-brokerage-households.mjs' : INCOME ? './unit/helpers/income-households.mjs' : './unit/helpers/draw-households.mjs');
// The early set's scratch patches (measurement only, never shipped; each anchored replacement must match exactly once, so a change
// to these lines in src/ stops the scan). COUNT_PATCHES only add two row fields (the top-up's brokerage sale and its gain).
const RP = 'us/core/projection/run-projection.js';
const COUNT_PATCHES = [
  ['us/core/withdrawals/draws.js', 'saleForTax: 0,', 'saleForTax: 0, topupSold: 0, topupGain: 0,'],
  ['shared/core/withdrawals/bond-ladder.js', 'wd.saleForTax += d.taken - d.net;', 'wd.saleForTax += d.taken - d.net; wd.topupSold = (wd.topupSold || 0) + d.taken; wd.topupGain = (wd.topupGain || 0) + d.gain;'],
  [RP, 'taxableSaleForTax: cfLadderTax + wd.saleForTax,', 'taxableSaleForTax: cfLadderTax + wd.saleForTax, topupSold: wd.topupSold || 0, topupGain: wd.topupGain || 0,'],
];
const VARIANT_PATCHES = {
  V1c: [[RP, 'retirementOnly: retireNowBuy, cashFree: Math.max(0, inputs.cash - inputs.cashReserve) })', 'retirementOnly: retireNowBuy, cashFree: 0 })']],
  V5: [
    [RP, 'refillTaxable: !retireNowBuy }', 'refillTaxable: true }'],
    [RP, 'taxable: !retireNowBuy, tradShare });', 'taxable: true, tradShare });'],
  ],
};
// Task 6 (--buy-now): what the last-working-year top-up (H16) bought, on each row (row.topupBought, nominal; 0 in every other year).
// The bonds before and after rotateIntoBondLadder in that year, counted only when the year is past the buy window (X < R: with
// X >= R the window and the top-up meet and the year is the ramp's own last step); figures unchanged.
const BUY_PATCHES = [
  [RP, 'const buyStep = buyTopUp !== null && year === lastBuy ? buyTopUp : buyWindow;',
    'const buyStep = buyTopUp !== null && year === lastBuy ? buyTopUp : buyWindow; const scanPre = buyStep === buyTopUp && year > buyWindow.rotationEndYear ? bal.bondTaxable + bal.bondTraditional + bal.bondRoth : 0;'],
  [RP, 'cfLadderTax = placedNow ? 0 : LADDER_OUT.saleTax;',
    'cfLadderTax = placedNow ? 0 : LADDER_OUT.saleTax; const scanTopupBought = buyStep === buyTopUp && year > buyWindow.rotationEndYear ? bal.bondTaxable + bal.bondTraditional + bal.bondRoth - scanPre : 0;'],
  [RP, 'taxableSaleForTax: cfLadderTax + wd.saleForTax,', 'taxableSaleForTax: cfLadderTax + wd.saleForTax, topupBought: scanTopupBought,'],
];
// Step 6: the Monte Carlo chunk length (--mc-block) and another return series (--hist), read from the environment at load time.
const SIM = 'shared/core/projection/simulate.js',
  HD = 'shared/core/projection/historical-data.js';
const MC_PATCHES = [
  [SIM, 'maxStart = HIST.length - MC_BLOCK_SIZE;',
    "scanRandom = process.env.SCAN_MC_BLOCK === 'random', scanBlock = scanRandom ? 0 : Number(process.env.SCAN_MC_BLOCK), maxStart = scanRandom ? HIST.length - 1 : HIST.length - scanBlock;"],
  [SIM, 'for (let i = 0; i < MC_BLOCK_SIZE && series.length < length; i++) series.push(HIST[s + i]);',
    '{ const L = scanRandom ? 1 + Math.floor(Math.log(1 - rand()) / Math.log(1 - 1 / 10)) : scanBlock; for (let i = 0; i < L && series.length < length; i++) series.push(HIST[(s + i) % HIST.length]); }'],
];
const HIST_PATCHES = [
  [HD, '// HIST: embedded 1928-2025 stock, inflation and bond return dataset', "import { readFileSync as scanReadFile } from 'node:fs'; // HIST: embedded 1928-2025 stock, inflation and bond return dataset"],
  [HD, 'export const HIST = [', "export const HIST = process.env.SCAN_HIST ? JSON.parse(scanReadFile(process.env.SCAN_HIST, 'utf8')) : ["],
];
const STEP6_PATCHES = CAL ? [] : [...(MC_BLOCK !== null ? MC_PATCHES : []), ...(HIST_FILE !== null ? HIST_PATCHES : [])];
const BASE_PATCHES = EARLY && !CAL ? [...COUNT_PATCHES, ...(VARIANT_PATCHES[VARIANT] || [])] : BUY_NOW.length && !CAL ? BUY_PATCHES : [];
const eng = await loadEngine({
  retireNowBuild: RETIRE_NOW_BUILD,
  ...(BASE_PATCHES.length || STEP6_PATCHES.length ? { patches: [...BASE_PATCHES, ...STEP6_PATCHES] } : {}),
});
// The loaded tree's modules (a patched copy's own graph for the early set; src/ itself otherwise).
const imp = eng.src;
const { historySearchSteps } = await imp('us/core/optimizer/history-search.js');
const { historyOutcomeSteps, statsOf, projectionYearsOf, historyDecidingKey } = await imp('shared/core/analysis/history-rank.js');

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
  // The first year all Social Security is paid: the couple's start age 67, the single person's first retired year (the early set: its helper's).
  const j = H.firstSsYear ? H.firstSsYear(g, inputs) : g.type === 'couple' ? 67 - inputs.ageA : k;
  const netRate = g.type === 'couple' && !(rows[j].ss > 0) ? NaN : (rows[j].expenses - rows[j].ss) / P(j);
  return { rate, netRate };
}
function calibrate({ g, name }) {
  // The income set's rate is the net one (the draw net of Social Security); the others' the gross one.
  const which = INCOME ? 'netRate' : 'rate',
    tol = INCOME ? 0.00005 : 0.0001;
  const f = (s, round) => measureRate(g, H.balancesAt(g, s, round))[which] - g.rate;
  let lo = INCOME ? 0.1 : 0.2,
    hi = INCOME ? 6 : 5;
  if (!(f(lo, false) >= 0 && f(hi, false) <= 0)) return { name, error: `target ${g.rate} not bracketed: rate ${f(lo, false) + g.rate} at ${lo}, ${f(hi, false) + g.rate} at ${hi}` };
  let s = 1;
  for (let it = 0; it < 40; it++) {
    s = (lo + hi) / 2;
    const d = f(s, false);
    if (Math.abs(d) <= tol) break;
    if (d > 0) lo = s;
    else hi = s;
  }
  if (Math.abs(f(s, false)) > tol) return { name, error: `bisection ended ${f(s, false)} off at s=${s}` };
  const balances = H.balancesAt(g, s, true),
    { rate, netRate } = measureRate(g, balances);
  const got = INCOME ? netRate : rate;
  if (Math.abs(got - g.rate) > 0.0005) return { name, error: `rounded balances ${balances} give rate ${got}, ${got - g.rate} off` };
  return { name, s, balances, rate, netRate };
}

// --- the scan ----------------------------------------------------------------------------------------------------------------
function scanOne(idx, atBase) {
  const { name, g } = specs[idx];
  const hh0 = H.drawHouseholds()[idx];
  const hh = { ...hh0, patch: { ...hh0.patch, ...(START === null ? {} : { bondStart: START }), ...(TIMING === null ? {} : { withdrawalTiming: TIMING }) } };
  // --search-trigger: the searches and the --at re-run read bondDrawdownPct X; the plain keys take theirs from --trigger.
  // Step 6: the three settings the searches do not search are pinned (the trigger, the sizing, the cap), never inherited.
  const searchPatch = { ...hh.patch, bondDrawdownPct: SEARCH_TRIGGER, bondSizing: SEARCH_SIZING === 'net' ? 'net' : 'gross', bondCapPct: SEARCH_CAP };
  if (SEARCH_BOND !== null) {
    const [sz, gl] = SEARCH_BOND.split('g').map(Number);
    searchPatch.bondYears = sz;
    searchPatch.bondGlideYears = gl;
  }
  const inputs = eng.inputsOf(searchPatch);
  const out = { idx, name, g: hh.g, plain: {}, lines: [], timing: {} };
  let first = true;
  // The plain historical view of the household's own automatic plan at three bond reserves and each glide (no search), and the
  // Task 6 keys (owned years, buy now) beside each reserve.
  for (const key of plainKeys()) {
    const { by, gl, kind, v, trig, atX0, net, cap } = parseKey(key);
    let extra = {};
    if (kind === 'o') {
      // AC5: the sliders that own about v years of the reserve (traditional first, then Roth), in the readout's unit.
      const ins0 = eng.inputsOf({ ...hh.patch, ...pinFive(by, gl, 0, false, 0) }),
        ryt = eng.run(eng.ctxOf(ins0)).reserveYearToday,
        o = openingAccounts(ins0),
        trad = o.trad.reduce((a, x) => a + x, 0),
        roth = o.roth.reduce((a, x) => a + x, 0),
        want = v * ryt,
        rest = Math.max(0, want - trad);
      extra = { bondNowTradPct: trad > 0 ? Math.round(100 * Math.min(1, want / trad)) : 0, bondNowRothPct: roth > 0 && rest > 0 ? Math.round(100 * Math.min(1, rest / roth)) : 0 };
    } else if (kind === 'n') extra = { bondBuyStart: 'now', bondBuyYears: v };
    const tk = performance.now();
    const ins = eng.inputsOf({ ...hh.patch, ...pinFive(by, gl, trig, net, cap), ...extra }),
      plan = eng.autoPlan(ins).plan;
    if (!STD_MC) {
      const r = drain(historyOutcomeSteps(eng.ctxOf(ins), ins, plan)),
        st = statsOf(r.outcomes, r.survived, r.failedYears);
      out.plain[key] = { survived: r.survived, n: r.n, failedYears: r.failedYears, worst10: st.worst10, median: st.median, ...(kind === 'o' ? { sliders: extra } : {}) };
      out.timing[key] = { hist: (performance.now() - tk) / 1000 };
      continue;
    }
    // --std-mc: the counted history loop (checked against historyOutcomeSteps at the first key), the standard projection and Monte Carlo.
    const ctx = eng.ctxOf(ins, plan ? { planMode: 'apply', plan } : {}),
      h = earlyHistory(ctx, ins, plan),
      st = statsOf(h.outcomes, h.survived, h.failedYears);
    // (at the first key: 0g0 in the default key list)
    if (first) {
      first = false;
      const r = drain(historyOutcomeSteps(eng.ctxOf(ins), ins, plan)),
        ref = statsOf(r.outcomes, r.survived, r.failedYears);
      if (JSON.stringify(ref) !== JSON.stringify(st)) throw new Error(`${name} ${key}: the counted history ${JSON.stringify(st)} differs from historyOutcomeSteps ${JSON.stringify(ref)}`);
    }
    const th = performance.now();
    const sim = eng.run(ctx),
      m = eng.measure(ins, sim),
      infl = 1 + pct(ins.inflation);
    let stdTopupBought = 0;
    for (const r of sim.rows) if (r.topupBought > 0) stdTopupBought += r.topupBought / Math.pow(infl, r.year);
    const mc = monteCarloSummaryWith(ctx, MC_PATHS, 1000 + idx);
    out.plain[key] = {
      survived: h.survived, n: h.n, failedYears: h.failedYears, worst10: st.worst10, median: st.median, ...(kind === 'o' ? { sliders: extra } : {}),
      stdReal: m.real, stdDepletedAge: m.depletedAge, mcSurvived: mc.survived, mcN: mc.pathCount,
      stdTopupBought, histTopupBought: h.topupBought, histTopupBoughtPaths: h.topupBoughtPaths,
      mcSuccess: mc.successRate, mcP10Real: mc.bands.real[mc.bands.real.length - 1].p10,
    };
    out.timing[key] = { hist: (th - tk) / 1000, stdMc: (performance.now() - th) / 1000 };
    // AC2: the standard projection has no drawdown, so a trigger key's end value is its X 0 key's, to the bit.
    if (trig && atX0 in out.plain && !Object.is(out.plain[key].stdReal, out.plain[atX0].stdReal)) throw new Error(`${name} ${key}: the standard end value ${out.plain[key].stdReal} differs from ${atX0}'s ${out.plain[atX0].stdReal}`);
  }
  for (const ranking of PLAIN_ONLY ? [] : RANKINGS) {
    const t0 = performance.now();
    const res = drain(historySearchSteps(eng.ctxOf(inputs), { ranking, bonds: SEARCH_BONDS }));
    const line = { name, ranking, status: res.status, secs: (performance.now() - t0) / 1000, ranked: res.ranked, settings: res.settings, isNow: res.isNow };
    if (res.status === 'ok') {
      // Step 6 PR 2: the floor, the near shapes, `next` and the winner's kind (absent on an older base commit).
      const shapeKey = (s) => (s.bondYears === 0 ? '0g0' : `${s.bondYears}g${s.bondGlideYears}`);
      line.floor = res.floor;
      line.near = res.near ? res.near.map(shapeKey) : null;
      line.next = res.next ? { key: shapeKey(res.next), stats: res.next.stats } : null;
      line.winnerKind = res.winner;
      line.nearRef = res.nearRef ? res.nearRef.kind : null;
      line.budgetHit = res.budgetHit;
      line.nearRefStats = res.nearRef ? res.nearRef.stats : null;
      line.nextDecide = res.next && res.nearRef && historyDecidingKey ? historyDecidingKey(ranking, res.nearRef.stats, res.next.stats, true) : null;
      line.win = res.stats.winner;
      line.now = res.stats.now;
      const base = atBase && atBase.get(`${name}|${ranking}`);
      if (base && base.settings) {
        const ins = eng.inputsOf({ ...searchPatch, ...base.settings }),
          r = drain(historyOutcomeSteps(eng.ctxOf(ins), ins, eng.autoPlan(ins).plan));
        line.atBase = statsOf(r.outcomes, r.survived, r.failedYears);
      }
    }
    out.lines.push(line);
  }
  return out;
}
// --- the early set (AC6): one variant's plain figures --------------------------------------------------------------------------
const EARLY_SIZES = SIZES || [2, 5];
const earlyKeys = () =>
  VARIANT === 'V0'
    ? ['0g0b0']
    : KEYS
      ? KEYS.flatMap((k) => BRIDGES.map((b) => k.replace(/^(\d+g\d+)/, `$1b${b}`)))
      : EARLY_SIZES.flatMap((by) => (by === 0 ? BRIDGES.map((b) => `0g0b${b}`) : EARLY_GLIDES.flatMap((gl) => BRIDGES.flatMap((b) => withTriggers(`${by}g${gl}b${b}`).flatMap(withSizing)))));
if (EARLY && KEYS && KEYS.some((k) => /[on]\d/.test(k))) throw new Error('--keys: the early set takes no o / n keys');
const earlyKeyOrder = (a, b) => {
  // a key is "<by>g<gl>b<br>[t<X>][-net][-c<X>]": the suffixes come off before the split (the t of "-net" would split)
  const p = (k) => {
    const m = /^(.*?)(-net)?(?:-c(\d+))?$/.exec(k);
    const [by, gl, br, trig = 0] = m[1].split(/[gbt]/).map(Number);
    return [by, gl, br, trig, Number(!!m[2]), Number(m[3] || 0)];
  };
  const [x, y] = [p(a), p(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3] || x[4] - y[4] || x[5] - y[5];
};
const [{ HIST }, { simulateHistoricalWith }, { newRunContext }, { afterTaxEndValueUS }, { monteCarloSummaryWith }] = EARLY || STD_MC
  ? await Promise.all([
      imp('shared/core/projection/historical-data.js'),
      imp('shared/core/projection/runs.js'),
      imp('shared/core/projection/run-context.js'),
      imp('us/core/cliff-plan/solver.js'),
      imp('shared/core/projection/simulate.js'),
    ])
  : [{}, {}, {}, {}, {}];
const [{ openingAccounts }, { pct }] = await Promise.all([imp('us/core/accounts/account-ledger.js'), imp('shared/core/format/numbers.js')]);
// historyOutcomeSteps (history-rank.js) with the top-up counts: the same paths and the same outcome per path, plus each path's
// years with a top-up brokerage sale and its gain in the start year's dollars (row.topupSold / topupGain, the counting patch).
function earlyHistory(ctx, inputs, plan) {
  const lastStart = HIST.length - 1 - projectionYearsOf(inputs);
  const outcomes = [];
  let survived = 0,
    failedYears = 0,
    topupYears = 0,
    topupPaths = 0,
    topupGain = 0,
    topupBought = 0,
    topupBoughtPaths = 0;
  for (let i = 0; i <= lastStart; i++) {
    const pathCtx = newRunContext({
      inputs, taxYear: ctx.taxYear, taxFactors: [], plan, planMode: plan ? 'apply' : 'off', overrides: ctx.overrides, stats: ctx.stats, test: ctx.test,
    });
    const sim = simulateHistoricalWith(pathCtx, (y) => HIST[i + y]);
    const depleted = !!sim.depletedAge;
    if (!depleted) survived++;
    else failedYears += sim.rows.length - sim.rows.findIndex((r) => r.age === sim.depletedAge);
    const last = sim.rows[sim.rows.length - 1];
    outcomes.push(depleted ? 0 : Math.max(0, afterTaxEndValueUS(pathCtx, sim) / last.cumFactor));
    let t = 0;
    for (const r of sim.rows)
      if (r.topupSold > 0) {
        t++;
        topupGain += r.topupGain / r.cumFactor;
      }
    topupYears += t;
    if (t) topupPaths++;
    // Task 6 (--buy-now's counting patch): the last-working-year top-up's purchase, in the start year's dollars.
    let b = 0;
    for (const r of sim.rows) if (r.topupBought > 0) b += r.topupBought / r.cumFactor;
    topupBought += b;
    if (b > 0) topupBoughtPaths++;
  }
  return { outcomes, survived, failedYears, n: outcomes.length, topupYears, topupPaths, topupGain, topupBought, topupBoughtPaths };
}
function scanEarly(idx) {
  const hh = H.drawHouseholds(HOPTS)[idx];
  const out = { idx, name: hh.name, g: hh.g, variant: VARIANT, plain: {}, lines: [], timing: {} };
  earlyKeys().forEach((key, ki) => {
    const km = /^(.*?)(-net)?(?:-c(\d+))?$/.exec(key);
    const [by, gl, br, trig = 0] = km[1].split(/[gbt]/).map(Number);
    const tk = performance.now();
    const ins = eng.inputsOf({ ...hh.patch, ...(TIMING === null ? {} : { withdrawalTiming: TIMING }), ...pinFive(by, gl, trig, !!km[2], km[3] ? Number(km[3]) : 0), bridgeBondYears: br, ...(VARIANT === 'V2' ? { bondStart: 'held' } : {}) }),
      plan = eng.autoPlan(ins).plan,
      ctx = eng.ctxOf(ins, plan ? { planMode: 'apply', plan } : {});
    const h = earlyHistory(ctx, ins, plan),
      st = statsOf(h.outcomes, h.survived, h.failedYears);
    // The counted loop must give historyOutcomeSteps' figures (checked at each household's first key).
    if (ki === 0) {
      const r = drain(historyOutcomeSteps(eng.ctxOf(ins), ins, plan)),
        ref = statsOf(r.outcomes, r.survived, r.failedYears);
      if (JSON.stringify(ref) !== JSON.stringify(st)) throw new Error(`${hh.name} ${key}: the counted history ${JSON.stringify(st)} differs from historyOutcomeSteps ${JSON.stringify(ref)}`);
    }
    const th = performance.now();
    const sim = eng.run(ctx),
      m = eng.measure(ins, sim);
    let stdTopupYears = 0,
      stdTopupGain = 0;
    for (const r of sim.rows)
      if (r.topupSold > 0) {
        stdTopupYears++;
        stdTopupGain += r.topupGain;
      }
    const mc = monteCarloSummaryWith(ctx, MC_PATHS, 1000 + idx);
    out.plain[key] = {
      survived: h.survived, n: h.n, failedYears: h.failedYears, worst10: st.worst10, median: st.median,
      histTopupYears: h.topupYears, histTopupPaths: h.topupPaths, histTopupGain: h.topupGain,
      stdReal: m.real, stdDepletedAge: m.depletedAge, stdCost: m.cost, stdTopupYears, stdTopupGain,
      mcSurvived: mc.survived, mcN: mc.pathCount, mcSuccess: mc.successRate, mcP10Real: mc.bands.real[mc.bands.real.length - 1].p10,
    };
    out.timing[key] = { hist: (th - tk) / 1000, stdMc: (performance.now() - th) / 1000 };
  });
  return out;
}
const printEarly = (rec) => {
  console.log(`${rec.name} [${rec.variant}]`);
  for (const k of Object.keys(rec.plain).sort(earlyKeyOrder)) {
    const p = rec.plain[k];
    console.log(
      `  ${k}: ${sn(p)} fy ${p.failedYears} worst10 ${money(p.worst10)} median ${money(p.median)} | hist top-up years ${p.histTopupYears} (${p.histTopupPaths} paths) gain ${money(p.histTopupGain)}` +
        ` | std real ${money(p.stdReal)} depleted ${f2(p.stdDepletedAge)} cost ${money(p.stdCost)} top-up years ${p.stdTopupYears} gain ${money(p.stdTopupGain)} | MC ${p.mcSurvived}/${p.mcN}`,
    );
  }
};
const printRecord = (rec) => {
  const p = rec.plain;
  const plain = Object.keys(p).sort(keyOrder).map((k) => `${k} ${plainStr(p[k])}`).join('; ');
  console.log(`${rec.name}: plain auto plan: ${plain}`);
  for (const l of rec.lines)
    if (l.status !== 'ok') console.log(`  ${l.ranking}: status ${l.status}`);
    else
      console.log(
        `  ${l.ranking}: bond ${l.settings.bondYears}y trad ${l.settings.bondTradPct}% bridge ${l.settings.bridgeBondYears}y glide ${f2(l.settings.bondGlideYears)}y conv ${l.settings.rothConvEnabled ? 'on' : 'off'}` +
          ` | now ${sn(l.now)} win ${sn(l.win)} | failedYears now ${f2(l.now.failedYears)} win ${f2(l.win.failedYears)} | worst10 ${money(l.win.worst10)} median ${money(l.win.median)}` +
          ` | ranked ${l.ranked} | ${l.secs.toFixed(1)} s` +
          ` | winner ${l.winnerKind === undefined ? '-' : l.winnerKind} floor ${l.floor === undefined ? '-' : l.floor} near [${l.near ? l.near.join(' ') : '-'}] next ${l.next ? `${l.next.key} ${sn(l.next.stats)}` : '-'} ref ${l.nearRef ? l.nearRef : '-'}` +
          (l.atBase ? ` | base settings on head: ${sn(l.atBase)} fy ${f2(l.atBase.failedYears)}` : ''),
      );
};

if (ONE) {
  const [idx, out] = ONE.split(',');
  const atBase = AT ? new Map(JSON.parse(fs.readFileSync(AT, 'utf8')).lines.map((r) => [`${r.name}|${r.ranking}`, r])) : null;
  fs.writeFileSync(out, JSON.stringify(EARLY ? scanEarly(Number(idx)) : scanOne(Number(idx), atBase)));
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
    } else console.log(`  { balances: [${r.balances.join(', ')}], netRate: ${Number(r.netRate.toFixed(4))}${INCOME ? `, grossRate: ${Number(r.rate.toFixed(4))}` : ''} }, // ${r.name}: s ${r.s.toFixed(4)} rate ${r.rate.toFixed(4)} (picked ${picked[i][1]})`);
  });
  console.error(`calibrated ${results.length - bad} of ${results.length} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(bad ? 1 : 0);
}

const t0 = performance.now();
const atBase = AT ? new Map(JSON.parse(fs.readFileSync(AT, 'utf8')).lines.map((r) => [`${r.name}|${r.ranking}`, r])) : null;
const records = [];
if (JOBS <= 1) {
  for (const [, i] of picked) {
    const rec = EARLY ? scanEarly(i) : scanOne(i, atBase);
    records.push(rec);
    (EARLY ? printEarly : printRecord)(rec);
  }
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'draw-scan-'));
  await pool(picked, ([, i]) =>
    new Promise((res, rej) => {
      const out = path.join(dir, `h${i}.json`);
      const earlyArgs = EARLY
        ? ['--set', SET, '--variant', VARIANT, '--bridge', BRIDGES.join(','), '--mc-paths', String(MC_PATHS), ...(BASIS !== null ? ['--basis', BASIS] : []), ...(STATE !== null ? ['--state', STATE] : [])]
        : [];
      const step6Args = [
        ...(SIZES ? ['--sizes', SIZES.join(',')] : []),
        ...(KEYS ? ['--keys', KEYS.join(',')] : []),
        ...(MC_BLOCK !== null ? ['--mc-block', MC_BLOCK] : []),
        ...(HIST_FILE !== null ? ['--hist', HIST_FILE] : []),
      ];
      const drawArgs = [
        ...(INCOME ? ['--set', 'income'] : []),
        ...(args.includes('--sizing') ? ['--sizing', SIZINGS.join(',')] : []),
        ...(args.includes('--cap') ? ['--cap', CAPS.join(',')] : []),
        ...(OWN_YEARS.length ? ['--own-years', OWN_YEARS.join(',')] : []),
        ...(BUY_NOW.length ? ['--buy-now', BUY_NOW.join(',')] : []),
        ...(STD_MC ? ['--std-mc', '--mc-paths', String(MC_PATHS)] : []),
        ...(START !== null ? ['--start', START] : []),
        ...(TRIGGERS.length ? ['--trigger', TRIGGERS.join(',')] : []),
        ...(TIMING !== null ? ['--timing', TIMING] : []),
        ...(args.includes('--search-trigger') ? ['--search-trigger', String(SEARCH_TRIGGER)] : []),
        ...(SEARCH_BOND !== null ? ['--search-bond', SEARCH_BOND] : []),
        ...(SEARCH_BONDS ? [] : ['--search-bonds-off']),
        ...(SEARCH_SIZING !== null ? ['--search-sizing', SEARCH_SIZING] : []),
        ...(args.includes('--search-cap') ? ['--search-cap', String(SEARCH_CAP)] : []),
      ];
      const c = spawn(
        process.execPath,
        ['--conditions=us', self, '--one', `${i},${out}`, '--rankings', RANKINGS.join(','), '--glide', (EARLY ? EARLY_GLIDES : GLIDES).join(','), ...(PLAIN_ONLY ? ['--plain-only'] : []), ...(AT ? ['--at', AT] : []), ...(RETIRE_NOW_BUILD && VARIANT !== 'V3' ? ['--retire-now-build'] : []), ...earlyArgs, ...drawArgs, ...step6Args],
        { stdio: ['ignore', 'inherit', 'inherit'] },
      );
      c.on('exit', (code) => {
        if (code !== 0) return rej(new Error(`household ${i} exited ${code}`));
        const rec = JSON.parse(fs.readFileSync(out, 'utf8'));
        records.push(rec);
        (EARLY ? printEarly : printRecord)(rec);
        res();
      });
    }),
  );
  fs.rmSync(dir, { recursive: true, force: true });
}
records.sort((a, b) => a.idx - b.idx);

// --- Step 6: the population figures per key (--summary-defaults) and the seconds per key -------------------------------------------
function summaryDefaults() {
  const ks = Object.keys(records[0].plain).sort(EARLY ? earlyKeyOrder : keyOrder);
  const sum = (k, f) => records.reduce((t, r) => t + (r.plain[k][f] || 0), 0);
  const withMc = EARLY || STD_MC;
  const keys = {};
  for (const k of ks)
    keys[k] = {
      failedHist: sum(k, 'n') - sum(k, 'survived'),
      failedYears: sum(k, 'failedYears'),
      histN: sum(k, 'n'),
      worst10: records.map((r) => r.plain[k].worst10),
      medianSum: sum(k, 'median'),
      ...(withMc
        ? {
            stdRealSum: sum(k, 'stdReal'),
            mcFailMean: 1 - records.reduce((t, r) => t + r.plain[k].mcSuccess, 0) / records.length,
            mcFailedPaths: sum(k, 'mcN') - sum(k, 'mcSurvived'),
            mcN: sum(k, 'mcN'),
            mcP10: records.map((r) => r.plain[k].mcP10Real),
            mcP10Sum: sum(k, 'mcP10Real'),
          }
        : {}),
    };
  return {
    meta: {
      set: SET, variant: VARIANT, timing: TIMING, bridges: EARLY ? BRIDGES : null, stdMc: withMc, mcPaths: withMc ? MC_PATHS : null,
      mcBlock: withMc ? (MC_BLOCK === null ? '5' : MC_BLOCK) : null, hist: HIST_FILE === null ? null : path.basename(HIST_FILE, '.json'),
      only: ONLY, households: records.map((r) => r.name),
    },
    keys,
  };
}
{
  // Seconds per key, averaged over the households (each household runs in its own process).
  const ks = Object.keys(records[0].timing || {});
  if (ks.length) {
    const avg = (k, f) => records.reduce((t, r) => t + ((r.timing[k] && r.timing[k][f]) || 0), 0) / records.length;
    console.log(`
Seconds per key per household (mean): ${ks.map((k) => `${k} hist ${avg(k, 'hist').toFixed(2)}${STD_MC || EARLY ? ` std+MC ${avg(k, 'stdMc').toFixed(2)}` : ''}`).join('; ')}`);
  }
}
if (SUMMARY) {
  const sd = summaryDefaults(),
    text = JSON.stringify(sd);
  console.log(`SUMMARY-DEFAULTS-BEGIN
${text}
SUMMARY-DEFAULTS-END`);
  if (SUMMARY_OUT) fs.writeFileSync(SUMMARY_OUT, JSON.stringify(sd, null, 1));
}

if (EARLY) {
  // The plain figures summed over the households, per key.
  console.log(`\nVariant ${VARIANT}${BASIS !== null ? `, basis ${BASIS}%` : ''}${STATE !== null ? `, state ${STATE}` : ''}: sums over ${records.length} households`);
  for (const k of Object.keys(records[0].plain).sort(earlyKeyOrder)) {
    const sum = (f) => records.reduce((t, r) => t + (r.plain[k][f] || 0), 0);
    console.log(
      `  ${k}: ${sum('survived')}/${sum('n')} fy ${sum('failedYears')} median sum ${money(sum('median'))} | std real sum ${money(sum('stdReal'))}, depleted ${records.filter((r) => r.plain[k].stdDepletedAge).length}` +
        ` | cost sum ${money(sum('stdCost'))} | top-up years std ${sum('stdTopupYears')} hist ${sum('histTopupYears')} | MC ${sum('mcSurvived')}/${sum('mcN')}`,
    );
  }
  console.log(`Total ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ set: SET, variant: VARIANT, basis: BASIS, state: STATE, mcPaths: MC_PATHS, households: records.map(({ idx, name, g, variant, plain }) => ({ idx, name, g, variant, plain })) }, null, 1));
  process.exit(0);
}

// --- summary -----------------------------------------------------------------------------------------------------------------
if (!PLAIN_ONLY) {
  console.log('\nWinners by bondYears:');
  for (const ranking of RANKINGS) {
    const tally = {};
    for (const r of records) for (const l of r.lines) if (l.ranking === ranking && l.status === 'ok') tally[l.settings.bondYears] = (tally[l.settings.bondYears] || 0) + 1;
    console.log(`  ${ranking}: ${Object.keys(tally).sort((a, b) => a - b).map((k) => `${k}y x${tally[k]}`).join(', ') || 'none'}`);
  }
}
const keys = plainKeys();
const runsOut = records.filter((r) => keys.some((k) => r.plain[k].survived < r.plain[k].n));
console.log(`Households where some history runs out at the plain keys ${keys.join(', ')} (automatic plan): ${runsOut.length} of ${records.length}`);
// The plain figures summed over every household, the renters and the 4.5-5% renters.
const isRenter = (r) => r.name.includes('renter'),
  isHighRenter = (r) => isRenter(r) && /^(4\.5|5\.0)%/.test(r.name);
console.log('\nPlain figures (survived/n, failed years), summed:');
const isNow = (r) => r.name.includes('retires now');
const groups = [['all', () => true], ['renters', isRenter], ['4.5-5% renters', isHighRenter], ['retires now', isNow], ['retires later', (r) => !isNow(r)]];
for (const [label, pick] of groups) {
  const rs = records.filter(pick);
  if (!rs.length) continue;
  const sum = (k, f) => rs.reduce((t, r) => t + (r.plain[k][f] || 0), 0);
  console.log(`  ${label} (${rs.length} households): ` + keys.map((k) => `${k} ${sum(k, 'survived')}/${sum(k, 'n')} fy ${sum(k, 'failedYears')} median sum ${money(sum(k, 'median'))}` +
    (STD_MC ? ` std real sum ${money(sum(k, 'stdReal'))} depleted ${rs.filter((r) => r.plain[k].stdDepletedAge).length} MC ${sum(k, 'mcSurvived')}/${sum(k, 'mcN')}` : '') +
    (BUY_NOW.length ? ` top-up bought std ${money(sum(k, 'stdTopupBought'))} hist ${money(sum(k, 'histTopupBought'))} (${sum(k, 'histTopupBoughtPaths')} paths)` : '')).join(';\n    '));
}
// Per household: better / worse (lasting first, then failed years) of every glide key against the same size at glide 0 and against 0g0.
const cmpKeys = (x, y) => (x.survived !== y.survived ? Math.sign(x.survived - y.survived) : Math.sign((y.failedYears || 0) - (x.failedYears || 0)));
for (const k of keys.filter((k) => parseKey(k).kind !== '' || parseKey(k).trig > 0 || parseKey(k).net || parseKey(k).cap > 0 || !k.endsWith('g0'))) {
  const pk = parseKey(k);
  // Step 5: a net or capped key against its gross, uncapped twin (the same trigger and kind).
  for (const ref of (pk.net || pk.cap ? [pk.twin] : pk.trig ? [pk.atX0, '0g0'] : pk.kind ? [pk.base] : [`${pk.by}g0`, '0g0']).filter((v, i, a) => keys.includes(v) && a.indexOf(v) === i)) {
    const better = [],
      worse = [];
    for (const r of records) {
      const c = cmpKeys(r.plain[k], r.plain[ref]);
      if (c > 0) better.push(r.name);
      else if (c < 0) worse.push(r.name);
    }
    console.log(`  ${k} against ${ref}: better ${better.length}, worse ${worse.length}, same ${records.length - better.length - worse.length}` + (worse.length ? `\n    worse: ${worse.join('; ')}` : ''));
  }
}
console.log(`Total ${((performance.now() - t0) / 1000).toFixed(0)} s`);
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ households: records.map(({ idx, name, g, plain }) => ({ idx, name, g, plain })), lines: records.flatMap((r) => r.lines) }, null, 1));
