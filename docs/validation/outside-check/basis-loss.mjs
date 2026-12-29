// What it costs that the planner lowers a brokerage account's cost basis to the market value after a fall, and never puts it back.
// node docs/validation/outside-check/basis-loss.mjs   (under a minute): the planner against a temporary copy that keeps the basis at cost, every
// start year of the market record, each household at the planner's own withdrawal timing. src/ is not touched.
import fs from 'node:fs';
import { householdInputs } from './whole-plans/inputs.mjs';
import { ensureUsConditions, loadEngine } from '../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
const cost = (b, k) => [`bal.${b}Basis = Math.min(bal.${b}, bal.${b}Basis${k});`, `bal.${b}Basis = bal.${b} > 0 ? bal.${b}Basis${k} : 0;`];
const BAL = 'us/core/projection/balances.js', LOSS = 'shared/core/withdrawals/timing-loss.js', at = (f, l) => l.map(([b, k]) => [f, ...cost(b, k)]);
const patches = [...at(BAL, [['taxable', ' + inv.divTotal'], ['bondTaxable', ' + inv.bondInterest'], ['taxable', ''], ['bondTaxable', '']]), ...at(LOSS, [['taxable', ''], ['bondTaxable', '']]),
  ...at('us/core/projection/run-projection.js', [['taxable', '']]), ['shared/core/withdrawals/draws.js', 'basisTaken: taken * basisRatio };', 'basisTaken: (taken * basis) / pool };']];
const { common, households } = JSON.parse(fs.readFileSync(new URL('./whole-plans/households.json', import.meta.url), 'utf8'));
const pick = (k, more = {}) => ({ ...households.find((h) => h.k === k), ...more });
// With marketplace insurance the error can also flatter a plan: the income it invents keeps the household above the Medicaid line, under which
// the planner charges the full premium.
const PLANS = [['ordinary couple, basis 60%, Texas', pick('couple', { basisPct: 60 }), 'tx'], ['the same, basis 100%', pick('couple', { basisPct: 100 }), 'tx'],
  ['$3.5 million brokerage, basis 40%, Texas', pick('broker'), 'tx'], ['the same, basis 100%', pick('broker', { basisPct: 100 }), 'tx'], ['the same, basis 100%, California', pick('broker', { basisPct: 100 }), 'ca'],
  ['the same, basis 100%, California, spending $224,000', pick('broker', { basisPct: 100, spend: 224000 }), 'ca'], ['ordinary couple, basis 100%, New York', pick('couple', { basisPct: 100 }), 'ny'], ['the same, spending $110,000', pick('couple', { basisPct: 100, spend: 110000 }), 'ny'],
  ['retired at 52 and 50 on marketplace insurance, basis 60%, Texas', pick('early'), 'tx'], ['the same, basis 100%', pick('early', { basisPct: 100 }), 'tx']];
const out = [];
for (const opt of [{}, { patches }]) {
  const E = await loadEngine(opt), { HIST } = await E.src('shared/core/projection/historical-data.js'), { simulateHistoricalWith } = await E.src('shared/core/projection/runs.js'),
    { newRunContext } = await E.src('shared/core/projection/run-context.js');
  out.push(PLANS.map(([, h, st]) => {
    const ctx = E.ctxOf(E.inputsOf({ ...householdInputs(h, common, st), withdrawalTiming: 'mid' })), n = Math.max(...h.end.map((e, i) => e - h.ages[i])) + 1, runs = [];
    for (let s = 0; s + n <= HIST.length; s++) {
      const r = simulateHistoricalWith(newRunContext({ ...ctx, taxFactors: [] }), (y) => HIST[s + y]);
      // in the prices of the first year
      let f = 1; const tax = r.rows.map((x, y) => { const v = x.tax / f; f *= 1 + HIST[s + y][2] / 100; return v; });
      const l = r.rows.at(-1); runs.push({ start: HIST[s][0], tax, dep: r.depletedAge, end: (l.taxable + l.traditional + l.roth + l.cash) / f });
    }
    return runs;
  }));
}
const $ = (v) => Math.round(v).toLocaleString('en-US'), mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
PLANS.forEach(([label], i) => {
  const A = out[0][i], B = out[1][i], d = A.map((a, j) => ({ start: a.start, sum: a.tax.reduce((t, v, y) => t + v - (B[j].tax[y] ?? 0), 0), top: Math.max(...a.tax.map((v, y) => v - (B[j].tax[y] ?? 0))), end: a.end - B[j].end, share: 100 * (a.end / B[j].end - 1) }));
  const hit = d.filter((x) => x.sum > 100), worst = d.reduce((p, x) => (x.sum > p.sum ? x : p));
  console.log(`${label}: ${A.length} start years, tax over $100 too high in ${hit.length}; over the plan median ${$(mid(d.map((x) => x.sum)))}, worst ${$(worst.sum)} (from ${worst.start}), most in one year ${$(Math.max(...d.map((x) => x.top)))}; `
    + `end balance up to ${$(-Math.min(...d.map((x) => x.end)))} lower and ${$(Math.max(...d.map((x) => x.end)))} higher (over $10,000 lower in ${d.filter((x) => x.end < -1e4).length}, higher in ${d.filter((x) => x.end > 1e4).length}); money lasts in ${A.filter((x) => x.dep == null).length} against ${B.filter((x) => x.dep == null).length}`);
});
